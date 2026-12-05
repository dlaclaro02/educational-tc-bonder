"""Re-solve unchanged local envelopes with catalog CuCrZr and two insulator lengths."""
import csv
import json
from pathlib import Path
import sys

import numpy as np
from scipy.optimize import brentq
from scipy.integrate import trapezoid

OUT = Path(__file__).resolve().parent
sys.path.insert(0, str(OUT.parents[1] / "hardware" / "wp02"))
import solve_wp02 as fe

PROFILES = {
    "baseline": (10, "ss304_proxy"),
    "insulation_only": (15, "ss304_proxy"),
    "tool_only": (10, "cucrzr"),
    "candidate_120w": (15, "cucrzr"),
    "candidate": (15, "cucrzr"),
}
AURUBIS = "https://www.aurubis.com/dam/jcr%3Aba140377-eb93-41fa-85d7-e6aa27fbc60e/PNA%20372_CuCrZr_C18150-De.pdf"
fe.MATERIAL["cucrzr"] = dict(rho_kg_m3=8940, cp_j_kg_k=383, k_w_m_k=323, e_pa=117e9,
                             poisson=.33, cte_per_k=17.1e-6, emissivity_used=.35)
# Keep baseline surface emissivity for a matched comparison. Poisson ratio is a proxy.
POWER = fe.CFG["power_w"]
NAMES = ["heater", "tool", "insulator", "loadcell", "mount"]

def csv_write(name, rows):
    keys = list(dict.fromkeys(k for row in rows for k in row))
    with (OUT/name).open("w", newline="") as f:
        writer = csv.DictWriter(f, keys, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)

def means(grid, T):
    return {p+'_c': float(grid.mean(T, p)-273.15) for p in NAMES}

def centered(grid):
    return np.abs(grid.centers[:,1]-np.min(np.abs(grid.centers[:,1])))<1e-8

def energy(grid, model, T):
    conv, mount, rad = model.losses(T)
    return np.array([conv, mount, rad])

def main():
    results, transient, flows, meshes, profiles = [], [], [], [], {}
    for name, (ins, material) in PROFILES.items():
        fe.WITH_MATERIAL["tool"] = material
        power_input = 150. if name=="candidate" else POWER
        for n in ([1, 2] if name in ("baseline", "candidate") else [2]):
            gh = fe.Grid.create(fe.parts(ins), n)
            model = fe.Thermal(gh, **fe.options())
            st = model.steady(power_input)
            at400 = brentq(lambda power: gh.mean(model.steady(power), "heater")-673.15, 100, 300)
            losses = energy(gh, model, st)
            print(name, n, means(gh, st), model.tool_face(st)[0]-273.15, at400, losses, flush=True)
            meshes.append(dict(profile=name, mesh_mm=5/n, cells=len(gh.cells),
                               steady_heater_c=gh.mean(st,"heater")-273.15,
                               steady_tool_face_c=model.tool_face(st)[0]-273.15, power_for_400c_w=at400))
        T = model.transient(power_input)
        conv, mount, rad = model.losses(T)
        source_j = power_input*fe.CFG["heat_s"]
        residual = source_j - np.dot(model.capacity, T[-1]-fe.AMBIENT)-trapezoid(conv+mount+rad)
        tool, uniformity = model.tool_face(T)
        net = fe.reduced_thermal(model, model.steady(at400) if name=="baseline" else st)
        rom_t = fe.integrate_rom(net, power_input)
        h = fe.Elastic(gh, True)
        gs = fe.Grid.create([("chuck", 50, -10, 0)], n)
        stage = fe.Elastic(gs, False)
        m = fe.solve_mechanics(h,stage,name,n)[-1]
        u_load,_ = h.solve(h.force("tool",-1,1)*50)
        u_heat,_ = h.solve(T=T[240])
        s_thermal,_ = h.stress(u_heat, T[240])
        drift = {p:float(h.measure(h.solve(T=fe.AMBIENT+(gh.body==p).astype(float))[0],"tool",-1)[0][2]) for p in NAMES}
        stage_uz = stage.measure(stage.solve(T=np.full(len(gs.cells),fe.AMBIENT+1))[0],"chuck",1)[0][2]
        config = fe.hardware_config(net, drift, -stage_uz, dict(profile=name,mechanical=m,matched_400={"power_w": at400},
                            fixed_power={"heater_at_cut_k": gh.mean(T[240],"heater")}), ins)
        conf = config["plant"]["thermal"]
        conf["calibration_heater_mean_k"] = float(gh.mean(st,"heater"))
        conf["validated_against_proxy_dynamic_power_w"] = [power_input,power_input]
        conf["head_power_max_w"] = power_input
        conf["tool_face_to_body_rise_ratio"] = float((model.tool_face(st)[0]-fe.AMBIENT)/(gh.mean(st,"tool")-fe.AMBIENT))
        conf["head_r_k_w"] = (673.15-fe.AMBIENT)/at400
        config["model_version"] = "wp075-block-rom-1"
        config["provenance"]["/plant/thermal/links"]["source_ref"] = f"Local FVM {power_input:g} W steady fit"
        config["provenance"]["/plant/thermal/head_power_max_w"]["source_ref"] = ("Catalog 150 W Watlow E1J41-E12 model cap. Lead temperature, fit and delivered efficiency unverified." if name=="candidate" else "Unchanged baseline 120 W modeling assumption")
        config["provenance"]["/geometry/tool_m"] = {"source_type":"prior_report","source_ref":"D2 baseline envelope; retained"}
        if material=="cucrzr":
            config["provenance"]["/materials/cucrzr"] = {"source_type":"literature_proxy","source_ref": AURUBIS,
                "verification":"catalog inspected","scope":"Temperature-independent proxy; Poisson ratio and surface emissivity assumed."}
        profiles[name] = config
        assert abs(residual)/source_j < 1e-5 and abs(power_input-losses.sum()) < 1e-6
        assert abs(m['head_reaction_z_n']+50)<1e-6
        results.append(dict(profile=name, tool_material=material, insulation_mm=ins, mesh_mm=5/n, heater_input_w=power_input,
            heater_capacity_j_k=net[1][0], power_for_400c_w=at400, **{"steady_"+k:v for k,v in means(gh,st).items()},
            steady_tool_face_c=float(model.tool_face(st)[0]-273.15), steady_heater_to_face_k=float(gh.mean(st,"heater")-model.tool_face(st)[0]),
            ambient_convection_w=losses[0], mount_loss_w=losses[1], radiation_w=losses[2], energy_residual_j=residual,
            tool_at_cut_c=tool[240]-273.15, heater_at_cut_c=gh.mean(T[240],"heater")-273.15,
            loadcell_at_cut_c=gh.mean(T[240],"loadcell")-273.15, tool_pv_at_cut_k=uniformity[240],
            rom_tool_face_rmse_k=np.sqrt(np.mean((fe.AMBIENT+(rom_t[:,1]-fe.AMBIENT)*conf["tool_face_to_body_rise_ratio"]-tool)**2)),
            head_load_stress_mpa=m['head_von_mises_cell_center_max_pa']/1e6,
            relative_gap_50n_um=m['relative_gap_load_m']*1e6, relative_gap_thermal_at_cut_25c_um=h.measure(u_heat,'tool',-1)[0][2]*1e6))
        # One-way through each interface, evaluated with the actual assembled face conductance.
        pairs={}
        for i,j,ax,area in gh.adjacency:
            a,b=gh.body[[i,j]]
            if a==b: continue
            resistance=gh.step[i,ax]/(2*model.k[i])+gh.step[j,ax]/(2*model.k[j])+1/fe.CFG["heat_contact_w_m2_k"]
            q=area*(st[i]-st[j])/resistance
            if gh.centers[i,2]>gh.centers[j,2]: a,b,q=b,a,-q
            prior=pairs.setdefault((a,b),[0.,0.])
            prior[0]+=q
            prior[1]+=area
        for (a,b),(q,area) in pairs.items():
            delta=gh.mean(st,a)-gh.mean(st,b)
            flows.append(dict(profile=name,from_lower=a,to_upper=b,flux_up_w=q,delta_lower_minus_upper_k=delta,
                interface_area_mm2=area*1e6,effective_node_resistance_k_w=delta/q,contact_only_resistance_k_w=1/(area*fe.CFG["heat_contact_w_m2_k"])))
        for t in range(len(T)):
            transient.append(dict(profile=name,time_s=t,**means(gh,T[t]),tool_face_c=tool[t]-273.15,
                                   mount_loss_w=mount[t],convection_w=conv[t],radiation_w=rad[t]))
        if name in ("baseline","candidate"):
            idx=centered(gh)
            np.savez_compressed(OUT/f"fields_{name}.npz", xyz=gh.xyz, cells=gh.cells, section=idx,
                xz=gh.centers[idx][:,[0,2]]*1000, dxz=gh.step[idx][:,[0,2]]*1000, body=gh.body[idx],
                temp_cut_c=T[240,idx]-273.15,temp_steady_c=st[idx]-273.15, vm_mpa=h.stress(u_load)[0][idx]/1e6,
                thermal_vm_mpa=s_thermal[idx]/1e6, thermal_uz_um=u_heat.reshape(-1,3)[gh.cells[idx],2].mean(axis=1)*1e6)
    # WP02 baseline itself stays bit-for-bit identical in the original simulator modes.
    envelope = json.loads((OUT/"operating_envelope.json").read_text())
    profiles["candidate"]["operating_envelope"] = envelope
    profiles["candidate"]["park_gap_m"] = envelope["cold_park_gap_m"]
    profiles["candidate"]["plant"]["z"]["stroke_max_m"] = envelope["axis_stroke_m"]
    (OUT/"hardware_candidate.json").write_text(json.dumps(profiles["candidate"],indent=2)+"\n")
    csv_write("THERMAL_IMPROVEMENT_RESULTS.csv",results)
    csv_write("INTERFACE_HEAT_FLOW.csv",flows)
    csv_write("THERMAL_TRANSIENT_COMPARISON.csv",transient)
    csv_write("LOCAL_MESH_CHECK.csv",meshes)

if __name__=="__main__":
    main()
