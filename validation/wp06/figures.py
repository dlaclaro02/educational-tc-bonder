"""Build the ten reporting figures from the frozen or independently regenerated CSVs."""
from pathlib import Path
import csv
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap
from matplotlib.patches import Patch

ROOT=Path(__file__).resolve().parent
DATA=ROOT/"data"
FIG=ROOT/"figures"
FIG.mkdir(exist_ok=True)
BLUE,ORANGE,GREEN,PURPLE="#165775","#b35022","#2d7d6e","#70508e"
plt.rcParams.update({"figure.facecolor":"white","axes.facecolor":"white","axes.spines.top":False,
    "axes.spines.right":False,"font.size":10,"axes.axisbelow":True,"svg.fonttype":"none","pdf.fonttype":42,
    "grid.alpha":.24,"legend.frameon":False})

def read(path):
    with path.open(encoding="utf-8-sig",newline="") as src:return list(csv.DictReader(src))
def val(rows,key):
    return np.array([float(r[key]) if r.get(key) else float("nan") for r in rows])
def split(rows,key,value):
    return [r for r in rows if r[key]==value]
def plot(ax,rows,x,y,label,color,scale=1.,shift=0.,style="-"):
    ax.plot(val(rows,x),val(rows,y)*scale+shift,style,label=label,color=color,lw=1.65)
def setup(ax,x,y):
    ax.set(xlabel=x,ylabel=y);ax.grid()
def save(fig,no,caption):
    fig.text(.5,.006,caption,ha="center",fontsize=8,color="#435965")
    fig.get_layout_engine().set(rect=(0,.035,1,.96))
    for kind in ("png","svg","pdf"):
        target=FIG/f"{no}.{kind}"
        fig.savefig(target,dpi=300)
        if kind=="svg":
            target.write_text("\n".join(line.rstrip() for line in target.read_text().splitlines())+"\n")
    plt.close(fig)
def make(ncols=1,nrows=1):
    return plt.subplots(nrows,ncols,figsize=(6.3*ncols,3.35*nrows+0.25),layout="constrained",squeeze=False)
names=("baseline_10mm","candidate_15mm")
labels=("10 mm","15 mm")
colors=(BLUE,ORANGE)
th=read(DATA/"THERMAL_TRANSIENT_RESULTS.csv")
me=read(DATA/"STRUCTURAL_STIFFNESS_RESULTS.csv")
di=read(DATA/"THERMAL_DISPLACEMENT_RESULTS.csv")
ctrl=read(DATA/"CONTROL_TRACES.csv")
cm=read(DATA/"CONTROL_RECALCULATED.csv")
fig,axs=make(3)
for ax,(field,title) in zip(axs.flat,[("heater_mean_k","Heater"),("tool_face_mean_k","Tool face"),("loadcell_body_mean_k","Load-cell body")]):
    for p,l,c in zip(names,labels,colors):plot(ax,split(th,"profile",p),"time_s",field,l,c,shift=-273.15)
    ax.axvline(240,color="#555",ls="--",lw=1); ax.set_title(title);setup(ax,"Cycle time (s)","Temperature (°C)");ax.legend()
save(fig,"01_Transient_Thermal_Response","WP02 3D FVM block proxy. 120 W for 240 s; ambient and chuck reference 25 °C.")

fig,axs=make(2)
a,b=axs[0]
names_metric=["Heater","Tool face","Load cell"]
for i,(p,l,c) in enumerate(zip(names,labels,colors)):
    r=next(x for x in th if x["profile"]==p and x["time_s"]=="240")
    a.bar(np.arange(3)+(i-.5)*.32,[float(r[k])-273.15 for k in ("heater_mean_k","tool_face_mean_k","loadcell_body_mean_k")],.32,color=c,label=l)
    plot(b,split(me,"profile",p),"force_n","relative_gap_load_m",l,c,scale=1e6)
a.set_xticks(range(3),names_metric);setup(a,"Probe at power cutoff","Mean temperature (°C)")
setup(b,"Applied load (N)","Local relative gap opening (µm)");a.legend();b.legend()
save(fig,"02_Thermal_Structural_Comparison","WP02 FVM / linear Hex8 proxies. Mechanical panel excludes assumed frame compliance.")

fig,axs=make();a=axs[0,0]
for p,l,c in zip(names,labels,colors):
    r=split(split(di,"profile",p),"stage_case","ambient_stage")
    plot(a,r,"time_s","delta_gap_m",l+" Hex8",c,scale=1e6)
    plot(a,r,"time_s","rom_delta_gap_m",l+" ROM",c,scale=1e6,style="--")
a.axvline(240,color="#555",ls=":",label="Power cutoff");setup(a,"Cycle time (s)","Thermal gap change (µm)");a.legend(ncol=2)
save(fig,"03_Relative_Thermal_Displacement","WP02 120 W pulse, 25 °C chuck. Negative gap change means closure.")

fig,axs=make(2)
for id,label,c in [("thermal_open","Open loop",ORANGE),("thermal_closed","Closed loop",BLUE),("thermal_pid","Alternate PID",GREEN)]:
    rr=split(ctrl,"case_id",id)
    for ax,key in zip(axs.flat,["head_heater_k","stage_surface_k"]):plot(ax,rr,"t_s",key,label,c,shift=-273.15)
for ax,key,name in zip(axs.flat,["head_set_k","stage_set_k"],["Heater","Stage"]):
    plot(ax,split(ctrl,"case_id","thermal_closed"),"t_s",key,"Ramp","#555",shift=-273.15,style="--")
    setup(ax,"Cycle time (s)",name+" temperature (°C)");ax.legend()
axs[0,0].axvspan(500,620,color="#eddec4",alpha=.65)
save(fig,"04_Temperature_Control","WP04 reruns, shared plant. Shading marks 18 W heater loss; profile 140/80 °C.")

fig,axs=make(2)
for ax,key in zip(axs.flat,("force_contact_n","force_meas_n")):
    for id,label,c in [("force_open","Open loop",ORANGE),("force_nominal","Closed loop",BLUE),("force_offset","+0.25 N sensor bias",GREEN)]:
        rr=split(split(ctrl,"case_id",id),"phase","HOLD")
        plot(ax,rr,"hold_elapsed_s",key,label,c)
    plot(ax,split(split(ctrl,"case_id","force_nominal"),"phase","HOLD"),"hold_elapsed_s","force_set_n","Ramp","#555",style="--")
    setup(ax,"Time from HOLD (s)","Contact force (N)" if key=="force_contact_n" else "Load-cell readout (N)");ax.legend()
save(fig,"05_Force_Control","WP04 matched approach/capture and 10 N control. Plot data downsampled; reported peak uses every tick.")

fig,axs=make();a=axs[0,0]
rows=[next(x for x in cm if x["case_id"]==i) for i in ["force_slow","force_nominal","force_fast"]]
a.plot(val(rows,"approach_speed_um_s"),val(rows,"exact_tick_approach_peak_n"),"o-",color=BLUE,label="40 ms delay")
r=next(x for x in cm if x["case_id"]=="force_delay")
a.scatter(float(r["approach_speed_um_s"]),float(r["exact_tick_approach_peak_n"]),marker="s",color=ORANGE,label="120 ms delay")
a.axhline(20,color="#a43f3f",ls=":",label="Virtual force interlock");setup(a,"Approach speed (µm/s)","Peak approach force (N)");a.legend()
save(fig,"06_Approach_Peak","WP04 reruns, 10 ms control, virtual unilateral contact model.")

window=read(ROOT/"PROCESS_WINDOW_RESULTS.csv")
fig,axs=make(2)
palette={"bonding_risk":"#eab08e","borderline":"#e9cc76","candidate":"#8ecbbb","squeeze_out":"#b9aace","bridging":"#936585","not_evaluated":"#d3dce0"}
for ax,g,title in zip(axs.flat,["screen","plant_screen"],["Prescribed specimen boundary","WP02 model with control"]):
    group=split(window,"group",g); x=sorted(set(val(group,"head_c"))); y=sorted(set(val(group,"force_n"))); arr=np.zeros((len(y),len(x)))
    for r in group:arr[y.index(float(r["force_n"])),x.index(float(r["head_c"]))]=list(palette).index(r["risk_class"])
    ax.imshow(arr,origin="lower",aspect="auto",cmap=ListedColormap(list(palette.values())),vmin=-.5,vmax=len(palette)-.5,interpolation="nearest")
    ax.set(xticks=range(len(x)),xticklabels=[f"{v:g}" for v in x],yticks=range(len(y)),yticklabels=[f"{v:g}" for v in y],
           xlabel="Head setpoint (°C)",ylabel="Force setpoint (N)",title=title)
    ax.tick_params(axis="x",labelrotation=35)
fig.legend(handles=[Patch(color=v,label=k.replace("_"," ")) for k,v in palette.items()],loc="outside upper center",ncol=6)
save(fig,"07_Process_Window","Left: 100 °C stage. Right: 95 °C stage, 440 s preheat. Both: 20 s HOLD, 6 × 6, η=1, 0.6 µm/s.")

fig,axs=make(2)
trace=read(DATA/"RECIPE_TRACES.csv")
recipe=read(ROOT/"RECIPE_COMPARISON.csv")
for index,(id,label,c) in enumerate([("same_model_reference","Reference",BLUE),("optimized_candidate","Selected",ORANGE)]):
    rr=split(split(trace,"role",id),"phase","HOLD"); row=next(r for r in recipe if r["role"]==id)
    label+=f' {row["head_c"]} °C / {row["force_n"]} N / {row["hold_s"]} s'
    plot(axs[0,0],rr,"hold_elapsed_s","joint_k",label,c,shift=-273.15)
    plot(axs[0,1],rr,"hold_elapsed_s","solder_h_m",label,c,scale=1e6)
axs[0,0].axhspan(221,226,alpha=.35,color="#e9cc76")
for ax,y in zip(axs.flat,("Joint temperature (°C)","Solder height (µm)")):setup(ax,"HOLD time (s)",y);ax.legend()
save(fig,"08_Reference_Optimized","WP06 matched WP03/04, same prescribed-boundary model and 6 × 6 specimen assumptions.")

sens=read(DATA/"SENSITIVITY_ANALYSIS.csv")
fig,axs=make(2)
a,b=axs[0]
rows=[r for r in sens if r["design"]=="count_share" and float(r["load_share"])>0]
for n,c in zip(("16","25","36"),(BLUE,ORANGE,GREEN)):
    rr=sorted(split(rows,"bump_contact",n),key=lambda r:float(r["load_share"]))
    plot(a,rr,"load_share","final_height_m",n+" bumps",c,scale=1e6)
a.set_xscale("log");setup(a,"Load share η","Final solder height (µm)");a.legend()
rr=sorted(split(sens,"design","OAT_head"),key=lambda r:float(r["h_head_w_m2_k"]))
plot(b,rr,"h_head_w_m2_k","peak_joint_k","Peak joint",PURPLE,shift=-273.15)
b.axhspan(221,226,alpha=.35,color="#e9cc76");setup(b,"Head transfer coefficient (W m⁻² K⁻¹)","Peak joint temperature (°C)")
save(fig,"09_Physical_Sensitivity","WP03 numerical parameter study at 320/100 °C, 10 N, 20 s. Curves are sampled sensitivity results.")

fault=read(DATA/"FAULT_TRACES.csv")
fig,axs=make(2,2)
for ax,id,k,y in zip(axs.flat,["01","03","04","03"],["head_heater_k","force_contact_n","force_meas_n","z_cmd_m_s"],
                     ["Heater temperature (°C)","Contact force (N)","Unloaded readout (N)","Z command (µm/s)"]):
    rr=split(fault,"case_id",id)
    for role,label,c in [("injected","Injected",ORANGE),("retest","Retest",BLUE)]:
        r=split(rr,"role",role)
        if id=="04":r=r[:10]
        if id=="03":r=[d for d in r if float(d["t_s"])<=16]
        plot(ax,r,"t_s",k,label,c,scale=1e6 if k=="z_cmd_m_s" else 1,shift=-273.15 if k=="head_heater_k" else 0)
    if id=="03" and k=="z_cmd_m_s":
        r=split(rr,"role","recovered")
        plot(ax,[d for d in r if 3<=float(d["t_s"])<=8],"t_s",k,"Stopped and reset",GREEN,scale=1e6,style="--")
    setup(ax,"Time from run start (s)",y);ax.legend()
save(fig,"10_Fault_Recovery","WP05 shared model: 55% heater output, fast/delayed approach and +0.65 N unloaded offset. Retest is a new run.")
