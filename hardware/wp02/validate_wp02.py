"""Additional numerical checks and summaries for the delivered WP02 data."""
import csv
import json
import platform
from pathlib import Path

import numpy as np

from solve_wp02 import AMBIENT, CFG, Elastic, Grid, Thermal, element_B, options, parts

ROOT = Path(__file__).resolve().parent


def read_csv(name):
    return list(csv.DictReader((ROOT/name).open()))


def cross_after_peak(values, stop, target):
    peak = stop+int(np.argmax(values[stop:]))
    for i in range(peak, len(values)-1):
        if values[i] >= target > values[i+1]:
            return i-stop+(values[i]-target)/(values[i]-values[i+1])
    return None


def validate():
    # Engineering-strain patch test: affine displacement must give exact constant strain.
    step = np.array([.002, .003, .004])
    grads = np.array([[.003,.0009,-.0004],[.001,.002,-.001],[.0002,-.0003,.001]])
    coords = np.array(list(np.ndindex(2,2,2)))*step
    u = (coords@grads.T).ravel()
    expected = np.array([grads[0,0],grads[1,1],grads[2,2],
                         grads[0,1]+grads[1,0],grads[1,2]+grads[2,1],grads[0,2]+grads[2,0]])
    for r in (np.zeros(3), np.array([.3,-.58,.72])):
        assert np.allclose(element_B(step,r)@u,expected,atol=1e-14,rtol=0)
    # Independent analytic bar compression test with nu=0 to remove end constraints.
    bar = Grid.create([("chuck",10,0,10)],2)
    bar.props["poisson"][:]=0
    stiffness = Elastic(bar,False)
    disp, reaction = stiffness.solve(stiffness.force("chuck",1,-1))
    exact = -.01/(bar.props["e_pa"][0]*.01**2)
    calc = stiffness.measure(disp,"chuck",1)[0][2]
    assert np.isclose(calc,exact,rtol=1e-10,atol=0)
    thermal_displ,_ = stiffness.solve(T=np.full(len(bar.cells),AMBIENT+100))
    thermal_calc = stiffness.measure(thermal_displ,"chuck",1)[0][2]
    thermal_exact = bar.props["cte_per_k"][0]*100*.01
    assert np.isclose(thermal_calc,thermal_exact,rtol=1e-10,atol=0)
    assert abs(reaction-1) < 1e-10
    thermal = read_csv("THERMAL_TRANSIENT_RESULTS.csv")
    mechanical = read_csv("STRUCTURAL_STIFFNESS_RESULTS.csv")
    displacement = read_csv("THERMAL_DISPLACEMENT_RESULTS.csv")
    mesh = read_csv("NUMERICAL_MESH_CONVERGENCE.csv")
    sensitivity = read_csv("MODEL_SENSITIVITY.csv")
    summary = {"python":platform.python_version(),"patch_test":"pass",
               "analytic_compression_relative_error":abs(calc/exact-1),
               "analytic_thermal_expansion_relative_error":abs(thermal_calc/thermal_exact-1),"profiles":{}}
    for label, ins in (("baseline_10mm",10),("candidate_15mm",15)):
        th = [r for r in thermal if r["profile"]==label]
        me = [r for r in mechanical if r["profile"]==label]
        di = [r for r in displacement if r["profile"]==label]
        ch = [r for r in mesh if r["profile"]==label]
        se = [r for r in sensitivity if r["profile"]==label]
        assert len(th)==1001 and len(me)==7 and len(di)==402 and len(ch)==3 and len(se)==10
        assert all(int(r["time_s"])==i for i,r in enumerate(th))
        assert all(float(r["power_w"])==(120 if i<240 else 0) for i,r in enumerate(th))
        residual=max(abs(float(r["balance_residual_j"])) for r in th)
        assert residual/28800 < .001
        force=np.array([float(r["force_n"]) for r in me])
        gap=np.array([float(r["relative_gap_load_m"]) for r in me])
        assert np.allclose(gap*float(me[-1]["k_eff_local_n_m"]),force)
        assert max(abs(float(r["head_reaction_z_n"])+float(r["force_n"])) for r in me)<1e-7
        assert max(abs(float(r["chuck_reaction_z_n"])-float(r["force_n"])) for r in me)<1e-7
        assert max(abs(float(r["delta_gap_m"])-(float(r["tool_uz_m"])-float(r["chuck_uz_m"]))) for r in di)<1e-14
        fields=["k_local_n_m","delta_gap_50n_m","head_stress_50n_pa","tool_face_at_cut_k",
                "heater_at_cut_k","tool_uniformity_at_cut_k","delta_gap_thermal_at_cut_m"]
        ch_diff={key:float(ch[-1][key])-float(ch[-2][key]) for key in fields}
        support_sensitivity={str(k):1/(gap[-1]/force[-1]+1/k) for k in CFG["machine_support_sensitivity_n_m"]}
        grid=Grid.create(parts(ins),max(CFG["mesh_subdivisions_per_5mm"]))
        model=Thermal(grid,**options())
        assert np.allclose(model.steady(0),AMBIENT)
        steady=model.steady(CFG["power_w"])
        assert abs(sum(model.losses(steady))-CFG["power_w"]) < 1e-7
        values=np.array([float(r["tool_face_mean_k"]) for r in th])
        d25=[r for r in di if r["stage_case"]=="ambient_stage"]
        summary["profiles"][label] = dict(
            nominal_dc_heater_k=grid.mean(steady,"heater"),nominal_dc_tool_k=model.tool_face(steady)[0],
            nominal_dc_loadcell_k=grid.mean(steady,"loadcell"),
            tool_to_40_after_cut_s=cross_after_peak(values,240,313.15),
            tool_to_60_after_cut_s=cross_after_peak(values,240,333.15),
            tool_peak_k=values.max(), tool_peak_time_s=int(np.argmax(values)),
            mesh_fine_minus_medium=ch_diff,
            support_sensitivity_n_m=support_sensitivity,
            drift_at_cut_m=float(next(r for r in d25 if r["time_s"]=="240")["delta_gap_m"]),
            peak_abs_drift_m=max(abs(float(r["delta_gap_m"])) for r in d25),
            mesh_relative_k_change=ch_diff["k_local_n_m"]/float(ch[-1]["k_local_n_m"]),
            mesh_relative_stress_change=ch_diff["head_stress_50n_pa"]/float(ch[-1]["head_stress_50n_pa"]))
    section_path = ROOT/"thermal_sections.json"
    sections = json.loads(section_path.read_text())
    for section in sections.values():
        for key in ("x", "z", "dx", "dz"):
            if key+"_mm" in section:
                section[key+"_m"] = section.pop(key+"_mm")
    section_path.write_text(json.dumps(sections,indent=2,allow_nan=False)+"\n")

    config_path = ROOT/"hardware_parameters.json"
    config = json.loads(config_path.read_text())
    for profile in (config, config["comparison_profile"]):
        key = profile["profile_id"]
        info = summary["profiles"][key]
        thermal = profile["plant"]["thermal"]
        mechanical = profile["plant"]["z"]
        thermal.update(nominal_continuous_120w_dc_heater_k=info["nominal_dc_heater_k"],
                       validated_against_proxy_dynamic_power_w=[90,120],
                       calibration_400c_is_stationary_only=True)
        mechanical["k_system_support_sensitivity_n_m"] = info["support_sensitivity_n_m"]
        profile["provenance"]["/plant/thermal/nominal_continuous_120w_dc_heater_k"] = {
            "source_type":"new_FEA", "verification":"reproduced",
            "source_ref":"validate_wp02 stationary 120 W FVM, separated from nominal 240 s power pulse",
            "scope":"block proxy; no physical validation"}
    config_path.write_text(json.dumps(config,indent=2,allow_nan=False)+"\n")
    (ROOT/"verification_summary.json").write_text(json.dumps(summary,indent=2,allow_nan=False)+"\n")
    print(json.dumps(summary,indent=2))


if __name__=="__main__":
    validate()
