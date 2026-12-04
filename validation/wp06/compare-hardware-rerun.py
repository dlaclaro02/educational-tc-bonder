"""Compare a full, isolated WP02 FVM/FEA replay against the inputs audited by WP06."""
import csv
import sys
from pathlib import Path
import numpy as np

root=Path(__file__).resolve().parent
out=Path(sys.argv[1])
for name,fields,tol in [
    ("THERMAL_TRANSIENT_RESULTS.csv",("heater_mean_k","tool_face_mean_k","loadcell_body_mean_k"),1e-7),
    ("STRUCTURAL_STIFFNESS_RESULTS.csv",("relative_gap_load_m","head_von_mises_cell_center_max_pa"),1e-10),
    ("THERMAL_DISPLACEMENT_RESULTS.csv",("delta_gap_m","rom_delta_gap_m"),1e-10),
    ("NUMERICAL_MESH_CONVERGENCE.csv",("heater_at_cut_k","delta_gap_thermal_at_cut_m"),1e-7),
]:
    with (root/"data"/name).open() as f, (out/name).open() as g:
        before=list(csv.DictReader(f))
        after=list(csv.DictReader(g))
    assert len(before)==len(after)
    for key in ("profile","time_s","force_n","subdivision","stage_case"):
        if key in before[0]:assert [r[key] for r in before]==[r[key] for r in after]
    deltas={}
    for field in fields:
        a=np.array([float(r[field]) for r in before])
        b=np.array([float(r[field]) for r in after])
        deltas[field]=float(np.max(abs(a-b)))
        assert np.allclose(a,b,rtol=1e-8,atol=tol),(name,field,deltas[field])
    print(name,len(before),"rows; max differences",deltas)
