"""Recompute thermal and elastic probes from archived WP02 inputs and check reported CSV invariants."""
import csv
import json
from pathlib import Path
import sys
import numpy as np

ROOT=Path(__file__).resolve().parent
WP02=ROOT.parents[1]/"hardware"/"wp02"
sys.path.insert(0,str(WP02))
from solve_wp02 import CFG, Grid, Thermal, Elastic, options, parts, solve_mechanics
sys.dont_write_bytecode=True

def read(name):
    with (ROOT/"data"/name).open() as f:return list(csv.DictReader(f))
def num(row,key):return float(row[key])
def pick(rows,key,value):return [r for r in rows if r[key]==value]

thermal=read("THERMAL_TRANSIENT_RESULTS.csv")
static=read("STRUCTURAL_STIFFNESS_RESULTS.csv")
drift=read("THERMAL_DISPLACEMENT_RESULTS.csv")
mesh=read("NUMERICAL_MESH_CONVERGENCE.csv")
hardware=json.loads((WP02/"hardware_parameters.json").read_text())
rows=[]
for profile,thickness in [("baseline_10mm",10),("candidate_15mm",15)]:
    th=pick(thermal,"profile",profile);st=pick(static,"profile",profile);dz=pick(pick(drift,"profile",profile),"stage_case","ambient_stage")
    assert len(th)==1001 and len(st)==7 and len(dz)==201
    cut=next(r for r in th if r["time_s"]=="240")
    last=next(r for r in st if r["force_n"]=="50")
    dcut=next(r for r in dz if r["time_s"]=="240")
    energy_resid=max(abs(num(r,"input_energy_j")-num(r,"stored_energy_j")-num(r,"cumulative_loss_j")) for r in th)
    force_resid=max(max(abs(num(r,"force_n")+num(r,"head_reaction_z_n")),abs(num(r,"force_n")-num(r,"chuck_reaction_z_n"))) for r in st)
    gap_resid=max(abs(num(r,"delta_gap_m")-num(r,"tool_uz_m")+num(r,"chuck_uz_m")) for r in dz)
    fit=max(abs(num(r,"rom_delta_gap_m")-num(r,"delta_gap_m")) for r in dz)
    k=num(last,"force_n")/num(last,"relative_gap_load_m")
    k_series=1/(1/k+1/CFG["nominal_machine_support_n_m"])
    assert energy_resid/28800<1e-5 and force_resid<1e-6 and gap_resid<1e-12
    assert abs(k_series/num(last,"k_eff_system_assumed_n_m")-1)<1e-10
    summary=pick(mesh,"profile",profile)
    steady_profile=hardware if thickness==10 else hardware["comparison_profile"]
    steady_csv=steady_profile["plant"]["thermal"]["nominal_continuous_120w_dc_heater_k"]
    # Medium grid is a repeatable audit case. Fine-grid output is checked by invariants and independent run evidence.
    grid=Grid.create(parts(thickness),2)
    chuck=Grid.create([("chuck",50,-10,0)],2)
    model=Thermal(grid,**options())
    series=model.transient(120)
    head,stage=Elastic(grid,True),Elastic(chuck,False)
    re=solve_mechanics(head,stage,profile,2)[-1]
    u,reaction=head.solve(T=series[240])
    mid=next(r for r in summary if r["subdivision"]=="2")
    computed=np.array([grid.mean(series[240],"heater"),model.tool_face(series[240])[0],
                       head.measure(u,"tool",-1)[0][2],re["relative_gap_load_m"],re["head_von_mises_cell_center_max_pa"]])
    archived=np.array([num(mid,k) for k in ("heater_at_cut_k","tool_face_at_cut_k","delta_gap_thermal_at_cut_m","delta_gap_50n_m","head_stress_50n_pa")])
    assert np.allclose(computed,archived,rtol=1e-7,atol=1e-10), (computed,archived)
    rows.append(dict(profile=profile,heater_240_c=num(cut,"heater_mean_k")-273.15,tool_240_c=num(cut,"tool_face_mean_k")-273.15,
        loadcell_240_c=num(cut,"loadcell_body_mean_k")-273.15,
        loadcell_body_mean_max_c=max(num(r,"loadcell_body_mean_k") for r in th)-273.15,
        steady_heater_c=steady_csv-273.15,head_von_mises_50_mpa=num(last,"head_von_mises_cell_center_max_pa")/1e6,
        relative_gap_at_50_um=num(last,"relative_gap_load_m")*1e6,thermal_gap_240_um=num(dcut,"delta_gap_m")*1e6,
        local_k_n_per_um=k/1e6,series_assumption_k_n_per_um=k_series/1e6,energy_residual_j=energy_resid,
        reaction_residual_n=force_resid,gap_sign_residual_m=gap_resid,rom_gap_max_abs_um=fit*1e6,
        fine_medium_k_difference_pct=100*(num(summary[-1],"k_local_n_m")/num(mid,"k_local_n_m")-1),
        medium_grid_repeat_rel_max=float(np.max(abs((computed-archived)/archived))),medium_grid_reaction_n=reaction))
    print(profile,"medium-grid FVM and 50 N / thermal-gap Hex8 rerun passes",flush=True)

with (ROOT/"data"/"HARDWARE_AUDIT.csv").open("w",newline="") as f:
    writer=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator="\n")
    writer.writeheader();writer.writerows(rows)
