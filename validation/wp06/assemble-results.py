"""Consolidate observations from logs and restricted-scope engineering checks."""
import csv
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parent
def read(name):
    with (ROOT/name).open(newline="",encoding="utf-8") as f:return list(csv.DictReader(f))
def find(id,condition,actual,passed,evidence,notes=""):
    return dict(test_id=id,criterion=condition,actual=actual,status=passed,evidence=evidence,notes=notes)
rows=read("data/AUTOMATED_CHECKS.csv")
gain=json.loads((ROOT/"evidence/gain-10ms.log").read_text())
rows.append(find("C-08R",gain["criterion"],"2.04 s (nominal) / 2.00 s (alternate), peak 10.38 N (alternate)",
    "Pass" if gain["pass"] else "Fail","evidence/gain-10ms.log; data/CONTROL_GAIN_10MS.csv",
    "Retest retains initial 0.2 s C-08 failure as report-grid limitation."))
hw=read("data/HARDWARE_AUDIT.csv")
assert len(hw)==2
values=lambda key:" / ".join(f"{float(r[key]):.5g}" for r in hw)
rows.extend([
 find("H-01","Existing CAD-design bounding dimensions within 600×600 mm","500×450 mm CAD; 511×480 mm reported enclosure","Partial","HARDWARE_VERIFICATION.md","Native model assembly and physical envelope not measured."),
 find("H-02","120 W under the WP02 25°C conditions reaches 400°C","Continuous 120 W °C: "+values("steady_heater_c"),
      "Fail","data/HARDWARE_AUDIT.csv","Specified-temperature steady state from original report is a separate case."),
 find("H-03","Two medium-grid model replays match archived temperatures/relative deformation at stated tolerance",
      "Maximum relative differences: "+values("medium_grid_repeat_rel_max"),"Pass" if max(float(r["medium_grid_repeat_rel_max"]) for r in hw)<1e-7 else "Fail",
      "data/HARDWARE_AUDIT.csv; evidence/hardware-audit.log"),
 find("H-04","50 N local mechanical solution and sign/force balance","Local 50 N relative displacement µm: "+values("relative_gap_at_50_um"),
      "Pass" if max(float(r["reaction_residual_n"]) for r in hw)<1e-6 else "Fail","data/HARDWARE_AUDIT.csv","Linear local proxy; whole-machine safety and force capability unverified."),
 find("H-05","15 mm design change reduces load-cell mean at equal 240 s and power","Mean load-cell body °C: "+values("loadcell_240_c"),
      "Pass" if float(hw[1]["loadcell_240_c"])<float(hw[0]["loadcell_240_c"]) else "Fail","data/HARDWARE_AUDIT.csv","Model-only; sensor temperature rating unknown."),
 find("H-06","Actual optical alignment repeatability ≤±1 µm","RSS design estimate 0.748 µm","Not Tested","HARDWARE_VERIFICATION.md"),
 find("H-07","Physical load feedback up to 50 N","Independent virtual force trip 20 N; command target upper limit 18 N","Not Tested","HARDWARE_VERIFICATION.md; C-11"),
])
evid=ROOT/"evidence"
n=(evid/"node-regression.log").read_text()
v5=(evid/"browser-v5.log").read_text()
v47=(evid/"browser-v47.log").read_text()
rows.extend([
 find("SW-01","Source and numerical suites clean","30 Node + 2 ROM","Pass" if "ℹ pass 30" in n and "ℹ pass 2" in n else "Fail","evidence/node-regression.log"),
 find("SW-02","Offline v4.7 sequence returns completed and Reset","Eight phases and frozen solder; reset to 0","Pass" if "'complete': True" in v47 and "'reset': 0" in v47 else "Fail","evidence/browser-v47.log"),
 find("SW-03","Offline v5.0 browser workflows and faults","Chromium 131; Windows/browser engines outside tested set",
      "Pass" if "PASS Chromium" in v5 else "Fail","evidence/browser-v5.log"),
 find("SW-04","Native assembly, actual sensor alignment and protected motion validated","No instrumented equipment data","Not Tested","RELEASE_CHECKLIST.md"),
 find("F-04","Final narrated MP4 present and replayed","WP08 follow-up","Not Tested","HANDOFF_WP06.md"),
])
with (ROOT/"VALIDATION_RESULTS.csv").open("w",newline="",encoding="utf-8") as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator="\n");w.writeheader();w.writerows(rows)
print({x:sum(r['status']==x for r in rows) for x in ('Pass','Fail','Partial','Not Tested')})
