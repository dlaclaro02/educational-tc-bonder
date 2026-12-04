"""Plot stored WP04 trajectories. Python uses Matplotlib 3.10.8."""
import csv
from collections import defaultdict
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

root = Path(__file__).resolve().parent
traces = defaultdict(list)
with (root / "CONTROL_TRACES.csv").open() as data:
    for row in csv.DictReader(data):
        traces[row["case_id"]].append(row)
plt.rcParams.update({"axes.spines.top": False, "axes.spines.right": False, "font.size": 10})
colors = ["#18597c", "#bd6440", "#408b78", "#7565a0"]

def series(ax, rows, field, label, color, scale=1, shift=0, time_ref=0, style="-"):
    ax.plot([float(r["t_s"])-time_ref for r in rows],
            [float(r[field])*scale+shift for r in rows], style, label=label, color=color)

def save(fig, name):
    fig.savefig(root / "figures" / (name+".png"), dpi=165)
    plt.close(fig)

fig, axes = plt.subplots(2, 2, figsize=(11, 6.1), layout="constrained")
for case, label, color in zip(("thermal_closed","thermal_open"), ("Closed loop","Open loop"), colors):
    for ax, field in zip(axes[:,0], ("head_heater_k","stage_surface_k")):
        series(ax,traces[case],field,label,color,shift=-273.15)
    name = "force_nominal" if case == "thermal_closed" else "force_open"
    for ax, field in zip(axes[:,1], ("force_contact_n","force_meas_n")):
        hold = [r for r in traces[name] if r["phase"]=="HOLD"]
        series(ax,hold,field,label,color,time_ref=float(hold[0]["t_s"])-.01)
for ax, field in zip(axes[:,0], ("head_set_k","stage_set_k")):
    series(ax,traces["thermal_closed"],field,"Ramp","#666666",shift=-273.15,style="--")
axes[0,0].axvspan(500,620,color="#b3bfc9",alpha=.28,label="18 W heat draw")
hold = [r for r in traces["force_nominal"] if r["phase"]=="HOLD"]
for ax in axes[:,1]:
    series(ax,hold,"force_set_n","Ramp","#666666",time_ref=float(hold[0]["t_s"])-.01,style="--")
for ax, label, xlabel in zip(axes.flat,("Heater temperature (°C)","Actual force (N)","Stage temperature (°C)","Load cell (N)"),
                            ("Time (s)","HOLD time (s)","Time (s)","HOLD time (s)")):
    ax.set(xlabel=xlabel,ylabel=label)
    ax.grid(alpha=.25)
    ax.legend(fontsize=8)
fig.suptitle("Open-loop and closed-loop response on the same virtual plant")
save(fig,"OPEN_CLOSED_LOOP")

fig, axes = plt.subplots(1, 2, figsize=(11,4),layout="constrained")
for case,label,color in zip(("force_slow","force_nominal","force_fast","force_delay"),
                           ("20 µm/s","50 µm/s","100 µm/s","50 µm/s, 120 ms delay"),colors):
    rows=[r for r in traces[case] if r["phase"] in {"APPROACH","CONTACT","PREPARE"}]
    actual=next(r for r in rows if float(r["force_contact_n"])>0)
    origin=float(actual["t_s"])
    rows=[r for r in rows if float(r["t_s"])<origin+.82]
    series(axes[0],rows,"force_contact_n",label,color,time_ref=origin)
    hold=[r for r in traces[case] if r["phase"]=="HOLD"]
    series(axes[1],hold,"force_contact_n",label,color,time_ref=float(hold[0]["t_s"])-.01)
axes[0].set(xlim=(-.08,.8),xlabel="Time from first logged loaded sample (s)",ylabel="Actual force (N)",title="Approach and contact capture")
axes[1].set(xlim=(0,7),xlabel="HOLD time (s)",ylabel="Actual force (N)",title="Ramp to 10 N")
for ax in axes:
    ax.legend(fontsize=8)
    ax.grid(alpha=.25)
save(fig,"FORCE_OVERSHOOT")

fig, axes=plt.subplots(3,1,figsize=(9,7), layout="constrained")
for case,label,color in zip(("drift_off","drift_on"),("Compensation OFF","Compensation ON"),colors):
    rows=[r for r in traces[case] if r["phase"]=="HOLD"]
    t=float(rows[0]["t_s"])-.01
    series(axes[0],rows,"thermal_gap_m",label,color,scale=1e6,time_ref=t)
    series(axes[1],rows,"z_compensation_m",label,color,scale=1e6,time_ref=t)
    for row in rows:
        row["error_mn"]=(float(row["force_contact_n"])-float(row["force_set_n"]))*1000
    series(axes[2],rows,"error_mn",label,color,time_ref=t)
for ax,y in zip(axes,("Thermal gap change (µm)","Feedforward position (µm)","Tracking error (mN)")):
    ax.set(xlabel="HOLD time (s)",ylabel=y)
    ax.legend(fontsize=8)
    ax.grid(alpha=.25)
axes[2].set(xlim=(8,65))
fig.suptitle("Thermal expansion compensation during warm-up")
save(fig,"THERMAL_COMPENSATION")
