"""Build STEP proxy envelopes and plots from WP02 solver outputs."""
import csv
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import PatchCollection
from matplotlib.patches import Rectangle
import numpy as np

from solve_wp02 import parts, CFG

HERE = Path(__file__).resolve().parent
FIG = HERE / "figures"
CAD = HERE / "cad"
CASES = (("baseline_10mm",10,"#00788A","Baseline · 10 mm"),
         ("candidate_15mm",15,"#AD4B2D","Candidate · 15 mm"))
COLORS = {"heater":"#C47B46","tool":"#657E92","insulator":"#E6C379","loadcell":"#59687C",
          "mount":"#BBC5CC","chuck":"#A6B3C1"}
plt.rcParams.update({"font.family":"DejaVu Sans","axes.spines.top":False,"axes.spines.right":False,
                     "axes.labelcolor":"#253545","text.color":"#142436","axes.titleweight":"bold",
                     "axes.grid":True,"grid.alpha":.2,"font.size":11})


def load(name, label):
    with (HERE/name).open() as handle:
        return [r for r in csv.DictReader(handle) if r["profile"]==label]


def v(rows,key):
    return np.array([float(r[key]) for r in rows])


def finish(fig,name):
    fig.savefig(FIG/name,dpi=170,bbox_inches="tight",facecolor="white")
    plt.close(fig)


def figures():
    sections = json.loads((HERE/"thermal_sections.json").read_text())
    fig, ax = plt.subplots(1,2,figsize=(12,4.2),layout="constrained")
    for label, _, color, name in CASES:
        r = load("THERMAL_TRANSIENT_RESULTS.csv",label)
        t = v(r,"time_s")
        for key, style in (("heater_mean_k","-"),("tool_face_mean_k","--"),("loadcell_body_mean_k",":")):
            ax[0].plot(t,v(r,key)-273.15,style,color=color,label=name if style=="-" else None,lw=2)
        ax[1].plot(t,v(r,"tool_face_uniformity_pv_k"),color=color,label=name,lw=2)
    for a in ax:
        a.axvline(CFG["heat_s"],color="#788995",linewidth=1)
        a.set_xlabel("Time (s)")
        a.legend(loc="upper right",fontsize=9)
    ax[0].set(title="Component temperatures",ylabel="Temperature (°C)")
    ax[0].text(.97,.58,"Solid: heater   Dashed: tool face\nDotted: load-cell body",ha="right",transform=ax[0].transAxes,fontsize=9)
    ax[1].set(title="Tool face temperature uniformity",ylabel="Peak to peak (K)")
    fig.suptitle("120 W for 240 s, then passive cooling  |  Block-model FVM", fontweight="bold")
    finish(fig,"01_THERMAL_BEFORE_AFTER.png")

    fig, ax = plt.subplots(1,2,figsize=(12,4.2),layout="constrained")
    for label, _, color, name in CASES:
        rows = load("THERMAL_DISPLACEMENT_RESULTS.csv",label)
        for stage, ls in (("ambient_stage","-"),("100c_stage_independent","--")):
            rs=[r for r in rows if r["stage_case"]==stage]
            ax[0].plot(v(rs,"time_s"),v(rs,"delta_gap_m")*1e6,ls,color=color,lw=2,label=name if ls=="-" else None)
            if ls=="-":
                ax[1].plot(v(rs,"heater_mean_k")-273.15,v(rs,"delta_gap_m")*1e6,color=color,lw=2,label=name)
    ax[0].axvline(CFG["heat_s"],color="#788995",linewidth=1)
    ax[0].set(title="Drift over heating and cooling",xlabel="Time (s)",ylabel="Change in gap (µm)")
    ax[0].text(.57,.78,"Solid: chuck at 25°C\nDashed: chuck at 100°C",transform=ax[0].transAxes,ha="right",fontsize=9)
    ax[1].set(title="Gap versus heater temperature",xlabel="Heater mean (°C)",ylabel="Change in gap (µm)")
    for a in ax: a.legend(loc="upper right",fontsize=9)
    fig.suptitle("Relative thermal displacement  |  One-way FVM → Hex8",fontweight="bold")
    finish(fig,"02_THERMAL_DRIFT_BEFORE_AFTER.png")

    fig, ax = plt.subplots(1,2,figsize=(12,4.2),layout="constrained")
    for label, _, color, name in CASES:
        rows = load("STRUCTURAL_STIFFNESS_RESULTS.csv",label)
        F=v(rows,"force_n")
        ax[0].plot(F,v(rows,"relative_gap_load_m")*1e6,"o-",color=color,label=name)
        ax[1].plot(F,v(rows,"head_von_mises_cell_center_max_pa")/1e6,"o-",color=color,label=name)
        ax[1].plot(F,v(rows,"chuck_von_mises_cell_center_max_pa")/1e6,"--",color=color,lw=1.6)
    ax[0].set(title="Tool–chuck elastic retreat",ylabel="Local relative displacement (µm)")
    ax[1].set(title="Cell-center stress maximum",ylabel="von Mises stress (MPa)")
    ax[1].text(.03,.8,"Solid: head  ·  Dashed: chuck",transform=ax[1].transAxes,fontsize=9)
    for a in ax:
        a.set_xlabel("Bonding force (N)")
        a.legend(loc="lower right",fontsize=9)
    fig.suptitle("Local bonded-block mechanics  |  Frame and solder compliance excluded",fontweight="bold")
    finish(fig,"03_STRUCTURAL_BEFORE_AFTER.png")

    fig, ax = plt.subplots(2,2,figsize=(8,9),layout="constrained",sharex=True,sharey=True)
    col = None
    vals = [t for s in sections.values() for case in ("cut_k","steady_k") for t in s[case]]
    for j,(label,_,_,name) in enumerate(CASES):
        s = sections[label]
        for i,key in enumerate(("cut_k","steady_k")):
            rects = [Rectangle(((x-dx/2)*1000,(z-dz/2)*1000),dx*1000,dz*1000)
                     for x,z,dx,dz in zip(s["x_m"],s["z_m"],s["dx_m"],s["dz_m"],strict=True)]
            col = PatchCollection(rects,cmap="inferno",edgecolor="none")
            col.set_array(np.array(s[key])-273.15)
            col.set_clim(min(vals)-273.15,max(vals)-273.15)
            ax[i,j].add_collection(col)
            ax[i,j].set(xlim=(-22,22),ylim=(0,118),aspect="equal",
                        title=name if i==0 else ("Baseline · steady" if j==0 else "Candidate · steady"))
            ax[i,j].grid(False)
        ax[1,j].set_xlabel("X (mm)")
    ax[0,0].set_ylabel("Z (mm) · at power cutoff")
    ax[1,0].set_ylabel("Z (mm) · Heater mean 400°C")
    fig.colorbar(col,ax=ax,label="Temperature (°C)",shrink=.8)
    fig.suptitle("Head temperature section  |  First positive Y cell plane",fontweight="bold")
    finish(fig,"04_TEMPERATURE_SECTIONS.png")

    fig, ax = plt.subplots(1,2,figsize=(9,6),layout="constrained",sharey=True)
    for a,(_,ins,_,name) in zip(ax,CASES,strict=True):
        for part,width,z0,z1 in parts(ins)+[("chuck",50,-10,0)]:
            a.add_patch(Rectangle((-width/2,z0),width,z1-z0,facecolor=COLORS[part],edgecolor="white"))
            a.text(0,(z0+z1)/2,part.capitalize(),ha="center",va="center",color="#142436",fontsize=10)
        a.axhline(0,color="#607686",ls="--",lw=1)
        a.set(title=name,xlabel="X (mm)",xlim=(-28,28),ylim=(-13,119),aspect="equal")
    ax[0].set_ylabel("Z (mm)")
    fig.suptitle("Center section of CAD proxy  |  Mount datum held at Z = 115 mm",fontweight="bold")
    finish(fig,"05_INSULATOR_GEOMETRY.png")


def step():
    import cadquery as cq
    for label, ins, _, _ in CASES:
        assy = cq.Assembly(name=label)
        for part,width,z0,z1 in parts(ins)+[("chuck",50,-10,0)]:
            box = cq.Workplane("XY").box(width,width,z1-z0).translate((0,0,(z0+z1)/2))
            assy.add(box,name=part,color=cq.Color(COLORS[part]))
        path = CAD / f"HEAD_{ins}mm_PROXY.step"
        assy.export(str(path))
        path.write_text("\n".join(line.rstrip() for line in path.read_text().splitlines())+"\n")
        restored = cq.importers.importStep(str(path))
        assert len(restored.solids().vals())==6
        volumes = sorted(round(s.Volume()) for s in restored.solids().vals())
        assert volumes == sorted(width**2*(z1-z0) for _,width,z0,z1 in parts(ins)+[("chuck",50,-10,0)])


if __name__=="__main__":
    FIG.mkdir(exist_ok=True)
    CAD.mkdir(exist_ok=True)
    step()
    figures()
