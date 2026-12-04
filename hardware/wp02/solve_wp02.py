"""3D block-envelope thermal FVM and small-strain Hex8 mechanics for WP02."""
from __future__ import annotations

import csv
import json
from dataclasses import dataclass
from itertools import product
from pathlib import Path

import numpy as np
import scipy
from scipy.integrate import solve_ivp, trapezoid
from scipy.optimize import brentq
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu, spsolve

ROOT = Path(__file__).resolve().parent
CFG = json.loads((ROOT / "inputs.json").read_text())
WITH_MATERIAL = {
    "tool": "ss304_proxy", "heater": "cu_c110_proxy",
    "insulator": "alumina_a479_proxy", "loadcell": "ss304_proxy",
    "mount": "al6061_proxy", "chuck": "al6061_proxy"
}
PROPS = ("rho_kg_m3", "cp_j_kg_k", "k_w_m_k", "e_pa", "poisson", "cte_per_k", "emissivity_used")
with (ROOT / "MATERIAL_PROPERTIES.csv").open() as file:
    MATERIAL = {row["material_id"]: {p: float(row[p]) for p in PROPS} for row in csv.DictReader(file)}
AMBIENT = CFG["ambient_k"]
SIGMA = 5.670374419e-8
VERTICES = np.array(list(product((0, 1), repeat=3)))
SIGNS = 2 * VERTICES - 1


def parts(insulator_mm):
    """Bottom-up blocks at fixed mount height, coordinates in mm."""
    tool_bottom = 10 - (insulator_mm - 10)
    blocks = [("tool", 20, 45), ("heater", 40, 20), ("insulator", 40, insulator_mm),
              ("loadcell", 30, 20), ("mount", 30, 10)]
    result = []
    z = tool_bottom
    for name, width, height in blocks:
        result.append((name, width, z, z + height))
        z += height
    return result


@dataclass
class Grid:
    xyz: np.ndarray
    cells: np.ndarray
    centers: np.ndarray
    step: np.ndarray
    volume: np.ndarray
    body: np.ndarray
    props: dict
    adjacency: list
    boundary: list

    @classmethod
    def create(cls, blocks, resolution):
        span = max(width for _, width, *_ in blocks) // 2
        xy = np.linspace(-span, span, 2 * (span // 5) * resolution + 1) / 1000
        z = np.concatenate([np.linspace(lo, hi, (hi - lo) // 5 * resolution, endpoint=False)
                            for _, _, lo, hi in blocks] + [[blocks[-1][-1]]]) / 1000
        axes = (xy, xy, z)
        mid = tuple((axis[1:] + axis[:-1]) / 2 for axis in axes)
        lookup, node_map, xyz, cells, centers, steps, group = {}, {}, [], [], [], [], []
        for ix, iy, iz in product(*(range(len(a)) for a in mid)):
            x, y, cz = (mid[0][ix], mid[1][iy], mid[2][iz])
            body, width, *_ = next(b for b in blocks if b[2] / 1000 <= cz < b[3] / 1000)
            if max(abs(x), abs(y)) >= width / 2000:
                continue
            key = (ix, iy, iz)
            lookup[key] = len(cells)
            nodes = []
            for n in VERTICES + key:
                index = tuple(n)
                if index not in node_map:
                    node_map[index] = len(xyz)
                    xyz.append([a[k] for a, k in zip(axes, index, strict=True)])
                nodes.append(node_map[index])
            cells.append(nodes)
            centers.append((x, y, cz))
            steps.append([a[k+1] - a[k] for a, k in zip(axes, key, strict=True)])
            group.append(body)

        adjacency, boundary = [], []
        for key, i in lookup.items():
            for axis, direction in product(range(3), (-1, 1)):
                other = list(key)
                other[axis] += direction
                j = lookup.get(tuple(other))
                area = np.prod([steps[i][d] for d in range(3) if d != axis])
                if j is None:
                    index = np.flatnonzero(VERTICES[:, axis] == int(direction > 0))
                    boundary.append((i, axis, direction, area, np.array(cells[i])[index]))
                elif direction > 0:
                    adjacency.append((i, j, axis, area))
        props = {p: np.array([MATERIAL[WITH_MATERIAL[name]][p] for name in group]) for p in PROPS}
        return cls(np.asarray(xyz), np.asarray(cells), np.asarray(centers), np.asarray(steps),
                   np.prod(steps, axis=1), np.asarray(group), props, adjacency, boundary)

    def mean(self, values, body):
        ids = self.body == body
        return np.average(values[..., ids], weights=self.volume[ids], axis=-1)

    def surface(self, part, direction, patch=None):
        faces = [(i, area, nodes) for i, axis, d, area, nodes in self.boundary
                 if axis == 2 and d == direction and self.body[i] == part
                 and (patch is None or np.max(abs(self.centers[i, :2])) < patch/2)]
        return (np.array([i for i, _, _ in faces]), np.array([a for _, a, _ in faces]),
                np.array([n for _, _, n in faces]))


class Thermal:
    def __init__(self, grid, h, contact, sink, rad=True):
        self.grid = grid
        self.source = np.where(grid.body == "heater", grid.volume, 0.0)
        self.source /= self.source.sum()
        self.capacity = grid.volume * grid.props["rho_kg_m3"] * grid.props["cp_j_kg_k"]
        self.k = grid.props["k_w_m_k"]
        self.conv = np.zeros(len(grid.cells))
        self.mount = self.conv.copy()
        self.rad = self.conv.copy()
        self.face = {}
        for i, axis, d, area, _ in grid.boundary:
            is_mount = grid.body[i] == "mount" and axis == 2 and d == 1
            h_face = sink if is_mount else h
            distance = grid.step[i, axis]/2
            g = area/(1/h_face + distance/self.k[i])
            coeff_rad = 0 if is_mount or not rad else area * SIGMA * grid.props["emissivity_used"][i]
            self.face[i, axis, d] = (g/area, coeff_rad/area, distance)
            if is_mount:
                self.mount[i] += g
            else:
                self.conv[i] += g
                self.rad[i] += coeff_rad
        rows, cols, vals = [], [], []
        self.interfaces = {}
        for i, j, axis, a in grid.adjacency:
            pair = (grid.body[i], grid.body[j])
            resistance = grid.step[i, axis]/(2*self.k[i]) + grid.step[j, axis]/(2*self.k[j])
            if pair[0] != pair[1]:
                resistance += 1/contact
                self.interfaces[pair] = self.interfaces.get(pair, 0.0) + a/resistance
            rows.extend((i, j, i, j))
            cols.extend((i, j, j, i))
            vals.extend((a/resistance, a/resistance, -a/resistance, -a/resistance))
        self.laplace = coo_matrix((vals, (rows, cols)), shape=(len(grid.cells),)*2).tocsc()
        self.linear = self.laplace + diags(self.conv + self.mount)

    def conduct(self, T):
        return self.linear @ (T-AMBIENT) + self.rad*(T**4-AMBIENT**4)

    def steady(self, power):
        T = np.full(len(self.capacity), AMBIENT)
        for _ in range(35):
            residual = power*self.source - self.conduct(T)
            if np.max(abs(residual)) < 1e-10:
                return T
            step = spsolve(self.linear + diags(4*self.rad*T**3), residual)
            T += step * min(1, 80/max(80, np.max(abs(step))))
        raise RuntimeError("Nonlinear steady solve failed")

    def transient(self, power, rtol=1e-7):
        times = [(0, CFG["heat_s"], power), (CFG["heat_s"], CFG["end_s"], 0)]
        T0 = np.full(len(self.capacity), AMBIENT)
        slices = []
        base_jac = -diags(1/self.capacity) @ self.linear
        for start, end, p in times:
            dt = np.arange(start, end + 1)
            run = solve_ivp(lambda _, T: (p*self.source-self.conduct(T))/self.capacity,
                            (start, end), T0, t_eval=dt, method="BDF", rtol=rtol, atol=rtol/2,
                            jac=lambda _, T: base_jac-diags(4*self.rad*T**3/self.capacity))
            if not run.success:
                raise RuntimeError(run.message)
            T0 = run.y[:, -1]
            slices.append(run.y.T)
        return np.vstack((slices[0], slices[1][1:]))

    def losses(self, T):
        return ((T-AMBIENT)@self.conv, (T-AMBIENT)@self.mount, (T**4-AMBIENT**4)@self.rad)

    def tool_face(self, T):
        ids, area, _ = self.grid.surface("tool", -1)
        vals = T[..., ids]
        g, eps_sig, d = np.array([self.face[i, 2, -1] for i in ids]).T
        # First-order half-cell correction using the same external flux as the solve.
        flux = g*(vals-AMBIENT)+eps_sig*(vals**4-AMBIENT**4)
        vals = vals - flux*d/self.k[ids]
        return np.average(vals, weights=area, axis=-1), np.ptp(vals, axis=-1)


def element_B(step, r):
    derivative = np.empty((8, 3))
    for i in range(3):
        other = [j for j in range(3) if j != i]
        derivative[:, i] = SIGNS[:, i] * np.prod(1 + SIGNS[:, other]*r[other], axis=1) / (4*step[i])
    d = derivative
    B = np.zeros((6, 24))
    for i in range(3):
        B[i, i::3] = d[:, i]
    for row, (i, j) in enumerate(((0, 1), (1, 2), (0, 2)), 3):
        B[row, i::3] = d[:, j]
        B[row, j::3] = d[:, i]
    return B


def constitutive(E, nu):
    mu = E/(2*(1+nu))
    lam = E*nu/((1+nu)*(1-2*nu))
    D = np.diag([2*mu]*3 + [mu]*3)
    D[:3, :3] += lam
    return D


class Elastic:
    """Hex8, full 2x2x2 integration, engineering shear notation."""
    def __init__(self, grid, fixed_top):
        self.grid = grid
        self.ndof = 3 * len(grid.xyz)
        self.dof = (3*grid.cells[:, :, None]+np.arange(3)).reshape(-1, 24)
        element_matrices, thermal_loads, center_D_B, alpha_stress = [], [], [], []
        cached = {}
        for i, step in enumerate(grid.step):
            key = (*np.round(step, 12), grid.body[i])
            if key not in cached:
                D = constitutive(grid.props["e_pa"][i], grid.props["poisson"][i])
                initial = D @ (grid.props["cte_per_k"][i] * np.array([1, 1, 1, 0, 0, 0]))
                bs = np.array([element_B(step, r) for r in SIGNS/np.sqrt(3)])
                det = grid.volume[i]/8
                Ke = np.einsum("gai,ab,gbj->ij", bs, D, bs)*det
                Fe = np.sum(bs, axis=0).T @ initial * det
                cached[key] = (Ke, Fe, D @ element_B(step, np.zeros(3)), initial)
            K, F, DB, ds = cached[key]
            element_matrices.append(K)
            thermal_loads.append(F)
            center_D_B.append(DB)
            alpha_stress.append(ds)
        self.thermal_loads = np.asarray(thermal_loads)
        self.DB = np.asarray(center_D_B)
        self.alpha_stress = np.asarray(alpha_stress)
        rows = np.repeat(self.dof, 24, axis=1).ravel()
        cols = np.tile(self.dof, (1, 24)).ravel()
        self.K = coo_matrix((np.asarray(element_matrices).ravel(), (rows, cols)),
                           shape=(self.ndof,)*2).tocsc()
        fixed_z = (np.max if fixed_top else np.min)(grid.xyz[:, 2])
        self.fixed = (3*np.flatnonzero(np.isclose(grid.xyz[:, 2], fixed_z))[:, None]+np.arange(3)).ravel()
        self.free = np.setdiff1d(np.arange(self.ndof), self.fixed)
        self.factor = splu(self.K[self.free, :][:, self.free])

    def force(self, part, face_direction, z_sign):
        _, area, corners = self.grid.surface(part, face_direction, CFG["patch_width_mm"]/1000)
        # Uniform 1 N pressure over the 10x10 mm central footprint.
        assert np.isclose(area.sum(), (CFG["patch_width_mm"]/1000)**2)
        weights = np.repeat(area/(4*area.sum()), 4)
        return np.bincount(3*corners.ravel()+2, weights=z_sign*weights, minlength=self.ndof)

    def solve(self, force=None, T=None):
        if force is None:
            force = np.zeros(self.ndof)
        if T is not None:
            f_el = self.thermal_loads*(T-AMBIENT)[:, None]
            force = force+np.bincount(self.dof.ravel(), weights=f_el.ravel(), minlength=self.ndof)
        u = np.zeros(self.ndof)
        u[self.free] = self.factor.solve(force[self.free])
        reaction = self.K @ u-force
        return u, float(reaction[self.fixed[2::3]].sum())

    def stress(self, u, T=None):
        s = np.einsum("eji,ei->ej", self.DB, u[self.dof])
        if T is not None:
            s -= self.alpha_stress*(T-AMBIENT)[:, None]
        x, y, z, xy, yz, xz = s.T
        mises = np.sqrt(((x-y)**2+(y-z)**2+(z-x)**2)/2+3*(xy**2+yz**2+xz**2))
        principal = np.linalg.eigvalsh(np.array([[x, xy, xz], [xy, y, yz], [xz, yz, z]]).transpose(2, 0, 1))
        return mises, principal[:, -1]

    def measure(self, u, part, direction):
        _, a, faces = self.grid.surface(part, direction, CFG["patch_width_mm"]/1000)
        pts = np.unique(faces)
        displacement = u.reshape(-1, 3)
        avg = np.average(displacement[faces].mean(axis=1), axis=0, weights=a)
        fit = np.column_stack((self.grid.xyz[pts, :2], np.ones(len(pts))))
        coeff = np.linalg.lstsq(fit, displacement[pts, 2], rcond=None)[0]
        residual_pv = np.ptp(displacement[pts, 2] - fit @ coeff)
        return avg, float(residual_pv), coeff[:2]


def options(**updates):
    args = dict(h=CFG["convection_w_m2_k"], contact=CFG["heat_contact_w_m2_k"],
                sink=CFG["mount_sink_w_m2_k"])
    return args | updates


def csv_out(name, rows):
    with (ROOT / name).open("w", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def hit(time, signal, target, rising):
    sign = 1 if rising else -1
    for i in np.flatnonzero((sign*(signal[:-1]-target) < 0) & (sign*(signal[1:]-target) >= 0)):
        return float(time[i]+(target-signal[i])*(time[i+1]-time[i])/(signal[i+1]-signal[i]))
    return None


def thermal_run(model, power, rtol=1e-7):
    T = model.transient(power, rtol)
    time = np.arange(len(T))
    heat_s = CFG["heat_s"]
    energy = np.minimum(time, heat_s)*power
    env, mount, rad = model.losses(T)
    flux = env+mount+rad
    loss = np.concatenate(([0.], np.cumsum((flux[:-1]+flux[1:])/2)))
    storage = (T-AMBIENT) @ model.capacity
    mean = {part: model.grid.mean(T, part) for part in np.unique(model.grid.body)}
    tool, uniformity = model.tool_face(T)
    first = hit(time[:heat_s+1], mean["heater"][:heat_s+1], CFG["target_k"], True)
    cool = hit(time[heat_s:], tool[heat_s:], CFG["cool_target_k"], False)
    summary = dict(heater_at_cut_k=mean["heater"][heat_s], tool_at_cut_k=tool[heat_s],
                   loadcell_mean_at_cut_k=mean["loadcell"][heat_s],
                   loadcell_peak_k=float(T[:, model.grid.body=="loadcell"].max()),
                   tool_uniformity_at_cut_k=uniformity[heat_s],
                   t_to_400_head_s=first,
                   tool_to_80_after_cut_s=None if cool is None else cool-heat_s,
                   energy_j=energy[-1], maximum_energy_residual_j=float(np.max(abs(energy-storage-loss))))
    return T, mean, tool, uniformity, (energy, env, mount, rad, storage, loss), summary


def solve_mechanics(head, stage, label, n):
    tool_force = head.force("tool", -1, 1)
    chuck_force = stage.force("chuck", 1, -1)
    head_u, head_reac = head.solve(tool_force)
    stage_u, stage_reac = stage.solve(chuck_force)
    tool_u, tool_flat, tool_tilt = head.measure(head_u, "tool", -1)
    chuck_u, chuck_flat, chuck_tilt = stage.measure(stage_u, "chuck", 1)
    head_vm, head_p = head.stress(head_u)
    stage_vm, _ = stage.stress(stage_u)
    local = tool_u[2]-chuck_u[2]
    assert local > 0
    assert abs(head_reac+1) < 1e-8 and abs(stage_reac-1) < 1e-8
    result = []
    support = CFG["nominal_machine_support_n_m"]
    for load in CFG["force_cases_n"]:
        result.append(dict(profile=label, evidence="new_FEA_block_proxy", mesh_subdivision=n,
                           force_n=load, tool_uz_m=load*tool_u[2], chuck_uz_m=load*chuck_u[2],
                           relative_gap_load_m=load*local, frame_series_assumed_m=load/support,
                           overtravel_scenario_m=load*(local+1/support),
                           head_von_mises_cell_center_max_pa=load*head_vm.max(),
                           chuck_von_mises_cell_center_max_pa=load*stage_vm.max(),
                           alumina_max_principal_cell_center_pa=load*head_p[head.grid.body=="insulator"].max(),
                           tool_flatness_pv_m=load*tool_flat, chuck_flatness_pv_m=load*chuck_flat,
                           relative_tilt_rad=load*np.linalg.norm(tool_tilt-chuck_tilt),
                           head_reaction_z_n=load*head_reac, chuck_reaction_z_n=load*stage_reac,
                           k_eff_local_n_m=1/local, k_eff_local_n_per_um=1e-6/local,
                           k_eff_system_assumed_n_m=1/(local+1/support),
                           k_eff_system_assumed_n_per_um=1e-6/(local+1/support)))
    return result


def drift(head, stage, temperatures, label):
    stage_per_k, _ = stage.solve(T=np.full(len(stage.grid.cells), AMBIENT+1))
    a_stage = stage.measure(stage_per_k, "chuck", 1)[0][2]
    weights = {}
    for part in np.unique(head.grid.body):
        u, _ = head.solve(T=AMBIENT+(head.grid.body==part).astype(float))
        weights[part] = head.measure(u, "tool", -1)[0][2]
    rows = []
    for t in range(0, len(temperatures), 5):
        T = temperatures[t]
        u, reaction = head.solve(T=T)
        av, flat, tilt = head.measure(u, "tool", -1)
        hs = {name: head.grid.mean(T, name) for name in weights}
        for name, stage_k in (("ambient_stage", CFG["nominal_stage_k"]),
                              ("100c_stage_independent", CFG["secondary_stage_k"])):
            us = stage_per_k*(stage_k-AMBIENT)
            sv, sflat, stilt = stage.measure(us, "chuck", 1)
            relative_gap = av[2]-sv[2]
            estimate = sum(weights[p]*(hs[p]-AMBIENT) for p in weights)-a_stage*(stage_k-AMBIENT)
            # The two centered 10x10 mm patches share the XY sampling grid.
            paired = []
            for model, disp, body, direction in ((head, u, "tool", -1), (stage, us, "chuck", 1)):
                pts = np.unique(model.grid.surface(body, direction, CFG["patch_width_mm"]/1000)[2])
                xy = model.grid.xyz[pts, :2]
                order = np.lexsort((np.round(xy[:, 1], 10), np.round(xy[:, 0], 10)))
                paired.append((xy[order], disp.reshape(-1, 3)[pts[order], 2]))
            assert np.allclose(paired[0][0], paired[1][0])
            xy = paired[0][0]
            dz = paired[0][1]-paired[1][1]
            fit = np.column_stack((xy, np.ones(len(xy))))
            residual = dz-fit @ np.linalg.lstsq(fit, dz, rcond=None)[0]
            rows.append(dict(profile=label, stage_case=name, evidence="new_FEA_block_proxy",
                             time_s=t, stage_k=stage_k, heater_mean_k=hs["heater"],
                             tool_mean_k=hs["tool"], loadcell_mean_k=hs["loadcell"],
                             tool_uz_m=av[2], chuck_uz_m=sv[2], delta_gap_m=relative_gap,
                             rom_delta_gap_m=estimate, delta_x_m=av[0]-sv[0], delta_y_m=av[1]-sv[1],
                             tool_flatness_pv_m=flat, chuck_flatness_pv_m=sflat,
                             relative_flatness_pv_m=float(np.ptp(residual)),
                             relative_tilt_x_rad=tilt[0]-stilt[0], relative_tilt_y_rad=tilt[1]-stilt[1],
                             head_support_force_residual_n=reaction))
    return rows, weights, -a_stage


def reduced_thermal(model, steady):
    """Volume-lumped RC network, effective cross-body links from DC heat flux."""
    grid = model.grid
    names = ["heater", "tool", "insulator", "loadcell", "mount"]
    means = np.array([grid.mean(steady, p) for p in names])
    cond = np.zeros((len(names), len(names)))
    fluxes = {}
    for i, j, ax, a in grid.adjacency:
        pair = (grid.body[i], grid.body[j])
        if pair[0] != pair[1]:
            r = grid.step[i, ax]/(2*model.k[i])+grid.step[j, ax]/(2*model.k[j])
            r += 1/CFG["heat_contact_w_m2_k"]
            fluxes[pair] = fluxes.get(pair, 0.0)+a*(steady[i]-steady[j])/r
    links = []
    for (p1, p2), flux in fluxes.items():
        i, j = names.index(p1), names.index(p2)
        g = flux/(means[i]-means[j])
        assert g > 0
        cond[i, j] = cond[j, i] = g
        links.append(dict(a=p1, b=p2, conductance_w_k=g))
    by_body = lambda arr: np.array([arr[grid.body==p].sum() for p in names])
    C, g_env, rad = map(by_body, (model.capacity, model.conv, model.rad))
    g_mount = by_body(model.mount)
    mount_index = names.index("mount")
    g_mount[mount_index] = (model.mount @ (steady-AMBIENT))/(means[mount_index]-AMBIENT)
    laplace = np.diag(cond.sum(axis=1))-cond
    return names, C, g_env, g_mount, rad, links, laplace


def integrate_rom(net, power):
    _, C, env, mount, rad, _, laplace = net
    start = np.full(len(C), AMBIENT)
    parts = []
    for lo, hi, p in ((0, CFG["heat_s"], power), (CFG["heat_s"], CFG["end_s"], 0)):
        heat = np.zeros(len(C))
        heat[0] = p
        def ode(_, T):
            return (heat-laplace@(T-AMBIENT)-(env+mount)*(T-AMBIENT)
                    -rad*(T**4-AMBIENT**4))/C
        res = solve_ivp(ode, (lo, hi), start, method="BDF", t_eval=np.arange(lo, hi+1), rtol=1e-8, atol=1e-8)
        assert res.success
        parts.append(res.y.T)
        start = res.y[:, -1]
    return np.vstack((parts[0], parts[1][1:]))


def export_thermal_rows(rows, label, data, power):
    T, mean, tool, uniform, energies, _ = data
    energy, env, mount, rad, storage, loss = energies
    for i in range(len(tool)):
        rows.append(dict(profile=label, evidence="new_FVM_block_proxy", time_s=i,
                         phase="heat" if i<CFG["heat_s"] else "cool",
                         power_w=power if i<CFG["heat_s"] else 0.0, heater_mean_k=mean["heater"][i],
                         tool_face_mean_k=tool[i], tool_body_mean_k=mean["tool"][i],
                         loadcell_body_mean_k=mean["loadcell"][i], insulator_mean_k=mean["insulator"][i],
                         mount_mean_k=mean["mount"][i], tool_face_uniformity_pv_k=uniform[i],
                         convection_w=env[i], mount_loss_w=mount[i], radiation_w=rad[i],
                         input_energy_j=energy[i], stored_energy_j=storage[i], cumulative_loss_j=loss[i],
                         balance_residual_j=energy[i]-storage[i]-loss[i]))


def hardware_config(net, weight, stage_weight, summary, ins):
    names, C, env, mount, rad, links, _ = net
    mechanical = summary["mechanical"]
    max_force = max(CFG["force_cases_n"])
    steady = summary["matched_400"]
    sref = "WP02 SciPy block solve, inputs.json and MATERIAL_PROPERTIES.csv"
    info = {"source_type": "new_FEA", "verification": "reproduced", "source_ref": sref,
            "unit_system": "SI", "scope": "simplified engineering model"}
    provisional = {"source_type": "assumption", "verification": "unverified",
                   "source_ref": "inputs.json and WP02 validation", "scope": "simulation only"}
    return dict(
        schema_version="1.0", model_version="wp02-block-rom-1",
        profile_id=summary["profile"], specimen_id=None,
        use_mode="simulation_only_provisional_opt_in", physical_release=False,
        geometry=dict(heater_block_m=[.04,.04,.02], insulator_m=[.04,.04,ins/1000],
                      tool_m=[.02,.02,.045], loadcell_body_m=[.03,.03,.02], chuck_m=[.05,.05,.01]),
        materials={k: {p:v for p,v in mat.items() if p!="emissivity_used"} for k,mat in MATERIAL.items()},
        plant=dict(thermal=dict(ambient_k=AMBIENT, head_c_j_k=float(C[0]),
                    head_r_k_w=(CFG["target_k"]-AMBIENT)/steady["power_w"], head_power_max_w=CFG["power_w"],
                    stage_r_k_w=None, stage_c_j_k=None, stage_power_max_w=None,
                    h_head_w_m2_k=None, h_stage_w_m2_k=None, h_joint_w_m2_k=None,
                    ambient_heat_loss_coefficient_w_m2_k=CFG["convection_w_m2_k"],
                    nodes=names, node_c_j_k=C.tolist(), node_ambient_g_w_k=env.tolist(),
                    node_mount_g_w_k=mount.tolist(), node_rad_w_k4=rad.tolist(), links=links,
                    calibration_heater_mean_k=CFG["target_k"], stage_boundary="externally_specified",
                    simulated_heater_mean_range_k=[AMBIENT,max(summary["fixed_power"]["heater_at_cut_k"],CFG["target_k"])],
                    stage_scenario_range_k=[AMBIENT,CFG["secondary_stage_k"]],
                    validated_against_proxy_dynamic_power_w=[90,CFG["power_w"]],
                    calibration_400c_is_stationary_only=True),
                   z=dict(k_eff_n_m=mechanical["k_eff_system_assumed_n_m"],
                          k_local_bonded_n_m=mechanical["k_eff_local_n_m"],
                          k_support_assumed_n_m=CFG["nominal_machine_support_n_m"],
                          k_contact_n_m=None, force_range_n=[min(CFG["force_cases_n"]),max_force],
                          stroke_max_m=None, speed_max_m_s=None, hold_speed_max_m_s=None),
                   drift=dict(ref_k=AMBIENT,ref_gap_m=None, dgap_dhead_m_k=None,
                              dgap_dstage_m_k=stage_weight,
                              dgap_dnodes_m_k=weight,
                              valid_k=[AMBIENT,max(summary["fixed_power"]["heater_at_cut_k"],CFG["target_k"])],
                              formula="sum_i(weight_i*(mean_T_i-ref_k))+dgap_dstage_m_k*(T_stage-ref_k)",
                              heater_only_feedforward_allowed=False), sensors={}),
        control={}, safety={}, risk={},
        verified_hardware_values=dict(head_power_max_w=None, k_eff_n_m=None, thermal_coefficients=None),
        provenance={
            "/geometry/insulator_m": {"source_type":"prior_report" if ins==10 else "assumption",
                                      "source_ref":"D2 item 1.20 or WP02 CAD_IMPROVEMENT", "verification":"inspected" if ins==10 else "unverified"},
            "/plant/thermal/head_c_j_k": info | {"source_ref":"D2 heater volume × C11000 proxy density × cp"},
            "/plant/thermal/head_r_k_w": info | {"source_ref":"fixed mean 673.15 K / solved steady power point"},
            "/plant/thermal/head_power_max_w": provisional,
            "/plant/thermal/ambient_heat_loss_coefficient_w_m2_k": provisional,
            "/plant/thermal/links": info | {"scope":"FVM-derived DC heat flux reduction, tool/heater etc"},
            "/plant/thermal/nodes": info,
            "/plant/z/k_eff_n_m": provisional | {"source_ref":"series of FE local stiffness and assumed machine support"},
            "/plant/z/k_local_bonded_n_m": info,
            "/plant/drift/dgap_dnodes_m_k": info,
            "/plant/drift/dgap_dstage_m_k": info | {"source_ref":"isolated uniform-temperature chuck at fixed underside"},
            "/plant/drift/dgap_dhead_m_k": provisional | {"scope":"unidentified single-input coefficient; use all nodes"}
        })


def run():
    output = dict(solver=f"SciPy {scipy.__version__} BDF/SuperLU, NumPy {np.__version__}", profiles={})
    all_thermal, all_structural, all_drift, convergence, snapshots = [], [], [], [], {}
    all_hardware = {}
    for label, ins in (("baseline_10mm",CFG["baseline_insulator_mm"]),
                       ("candidate_15mm",CFG["candidate_insulator_mm"])):
        for n in CFG["mesh_subdivisions_per_5mm"]:
            gh = Grid.create(parts(ins),n)
            gs = Grid.create([("chuck",50,-10,0)], n)
            model = Thermal(gh, **options())
            head, stage = Elastic(gh, True), Elastic(gs, False)
            data = thermal_run(model, CFG["power_w"])
            T = data[0]
            mechanical = solve_mechanics(head, stage, label, n)
            it = CFG["heat_s"]
            heat_u, _ = head.solve(T=T[it])
            drift_at_cut = head.measure(heat_u,"tool",-1)[0][2]
            convergence.append(dict(profile=label, subdivision=n, head_cells=len(gh.cells), chuck_cells=len(gs.cells),
                                    k_local_n_m=mechanical[-1]["k_eff_local_n_m"], delta_gap_50n_m=mechanical[-1]["relative_gap_load_m"],
                                    head_stress_50n_pa=mechanical[-1]["head_von_mises_cell_center_max_pa"],
                                    tool_face_at_cut_k=data[2][it], heater_at_cut_k=data[1]["heater"][it],
                                    tool_uniformity_at_cut_k=data[3][it], delta_gap_thermal_at_cut_m=drift_at_cut))
            print(label,n,len(gh.cells),data[-1],flush=True)
        h = CFG["target_k"]
        power_match = brentq(lambda p: gh.mean(model.steady(p),"heater")-h, 1, 400, xtol=1e-8)
        Ts = model.steady(power_match)
        matched_tool, matched_uniform = model.tool_face(Ts)
        us, _ = head.solve(T=Ts)
        match = dict(power_w=power_match, head_k=gh.mean(Ts,"heater"), tool_face_k=matched_tool,
                     loadcell_mean_k=gh.mean(Ts,"loadcell"), loadcell_peak_k=float(Ts[gh.body=="loadcell"].max()),
                     delta_gap_m=head.measure(us,"tool",-1)[0][2], tool_uniformity_pp_k=matched_uniform,
                     total_loss_w=sum(model.losses(Ts)))
        rows, weights, stage_weight = drift(head, stage, T, label)
        all_drift.extend(rows)
        all_structural.extend(mechanical)
        export_thermal_rows(all_thermal, label, data, CFG["power_w"])
        net = reduced_thermal(model, Ts)
        rom_validation = {}
        for p in (CFG["power_w"], 90):
            sim = data[1] if p==CFG["power_w"] else thermal_run(model, p)[1]
            preds = integrate_rom(net, p)
            rom_validation[str(p)] = {name: dict(rmse_k=float(np.sqrt(np.mean((preds[:,k]-sim[name])**2))),
                                                max_abs_k=float(np.max(abs(preds[:,k]-sim[name]))))
                                      for k,name in enumerate(net[0])}
        profile_summary = dict(profile=label, fixed_power=data[-1], matched_400=match,
                               mechanical=mechanical[-1], thermal_rom_validation=rom_validation,
                               thermal_drift_rom_max_error_m=max(abs(x["delta_gap_m"]-x["rom_delta_gap_m"]) for x in rows))
        tighter = thermal_run(model, CFG["power_w"], 1e-9)[2]
        profile_summary["bdf_tolerance_check_max_tool_k"] = float(np.max(abs(data[2]-tighter)))
        output["profiles"][label] = profile_summary
        all_hardware[label] = hardware_config(net,weights,stage_weight,profile_summary,ins)
        cut_cells = np.isclose(gh.centers[:,1], min(gh.centers[gh.centers[:,1]>=0,1]))
        snapshots[label] = dict(x_m=gh.centers[cut_cells,0].tolist(), z_m=gh.centers[cut_cells,2].tolist(),
                                dx_m=gh.step[cut_cells,0].tolist(), dz_m=gh.step[cut_cells,2].tolist(),
                                cut_k=T[it,cut_cells].tolist(), steady_k=Ts[cut_cells].tolist())
    sensitivity = []
    for label, ins in (("baseline_10mm",10),("candidate_15mm",15)):
        gb = Grid.create(parts(ins),2)
        experiments = {"nominal":{}, "heatloss_low":{"h":5}, "heatloss_high":{"h":15},
                       "contact_low":{"contact":1000}, "contact_high":{"contact":10000},
                       "sink_low":{"sink":550}, "sink_high":{"sink":2200},
                       "no_radiation":{"rad":False}, "power_low":{}, "power_high":{}}
        for scenario, updates in experiments.items():
            p = {"power_low":90, "power_high":150}.get(scenario,CFG["power_w"])
            m = Thermal(gb,**options(**updates))
            d = thermal_run(m,p)[-1]
            p400 = brentq(lambda q: gb.mean(m.steady(q),"heater")-CFG["target_k"],1,450)
            t400 = m.steady(p400)
            sensitivity.append(dict(profile=label,scenario=scenario,power_w=p, mesh_subdivision=2,
                                    matched_400_power_w=p400, matched_400_loadcell_mean_k=gb.mean(t400,"loadcell"),**d))
    csv_out("THERMAL_TRANSIENT_RESULTS.csv",all_thermal)
    csv_out("STRUCTURAL_STIFFNESS_RESULTS.csv",all_structural)
    csv_out("THERMAL_DISPLACEMENT_RESULTS.csv",all_drift)
    csv_out("NUMERICAL_MESH_CONVERGENCE.csv",convergence)
    csv_out("MODEL_SENSITIVITY.csv",sensitivity)
    for filename,data in (("run_summary.json",output),("thermal_sections.json",snapshots),
                          ("hardware_parameters.json",all_hardware["baseline_10mm"] |
                           {"comparison_profile":all_hardware["candidate_15mm"]})):
        (ROOT/filename).write_text(json.dumps(data,indent=2,allow_nan=False)+"\n")


if __name__=="__main__":
    run()
