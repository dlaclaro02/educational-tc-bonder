"""Publication plots from local FVM/Hex8 field exports and simulator time histories."""
from pathlib import Path
import argparse
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.collections import PatchCollection
from matplotlib.patches import Rectangle,Patch
from matplotlib.colors import ListedColormap

ROOT=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('--drawing',type=Path,default=ROOT/'CAD_D2.png',help='original 2D assembly drawing PNG')
args=parser.parse_args()
OUT=ROOT/'figures'; OUT.mkdir(exist_ok=True)
plt.rcParams.update({'font.size':10,'axes.spines.top':False,'axes.spines.right':False,'svg.fonttype':'none','pdf.fonttype':42})
def save(fig,name):
    for suffix in ('png','pdf','svg'):
        target=OUT/f'{name}.{suffix}'
        fig.savefig(target,dpi=240,facecolor='white')
        if suffix=='svg':
            target.write_text("\n".join(line.rstrip() for line in target.read_text().splitlines())+"\n")
    plt.close(fig)
def read(name):
    return pd.read_csv(ROOT/f'{name}.csv')
base, improved=[np.load(ROOT/f'fields_{k}.npz') for k in ('baseline','candidate')]
colors={'tool':'#df8f50','heater':'#c65343','insulator':'#e3e4eb','loadcell':'#a6bec8','mount':'#627787'}
labels={'tool':'Tool','heater':'Copper heater','insulator':'Alumina','loadcell':'Load cell body','mount':'Mount'}
def section(ax,d,field=None,clim=None,color='inferno',edges=False):
    rect=[Rectangle(xy-delta/2,*delta) for xy,delta in zip(d['xz'],d['dxz'],strict=True)]
    c=PatchCollection(rect,linewidths=.18 if edges else 0,edgecolor='#516271' if edges else 'none',cmap=color)
    if field:
        c.set_array(d[field]); c.set_clim(*clim)
    else:
        c.set_facecolor([colors[g] for g in d['body']])
    ax.add_collection(c)
    ax.set(xlim=(-23,23),ylim=(0,123),xlabel='X (mm)')
    ax.set_aspect('equal')
    return c
fig,axes=plt.subplots(1,3,figsize=(10.3,4.6),width_ratios=[2.7,1,1],layout='constrained')
axes[0].imshow(plt.imread(args.drawing))
axes[0].set_title('Original 2D assembly drawing (D2)'); axes[0].axis('off')
for a,d,title in zip(axes[1:],[base,improved],['10 mm / SS304','15 mm / CuCrZr']):
    section(a,d,edges=True); a.set_title(title+'\n2.5 mm cells')
axes[1].set_ylabel('Z (mm)')
fig.legend([Patch(facecolor=v) for v in colors.values()],labels.values(),loc='outside lower center',ncol=5)
save(fig,'CAD_to_Local_FVM_Hex8_Mesh')
fig,axes=plt.subplots(2,4,figsize=(11.1,6.5),layout='constrained')
fields=[
 ('temp_cut_c','Temperature at cutoff (°C)','inferno'),
 ('temp_steady_c','Unregulated DC (°C)','inferno'),
 ('vm_mpa','50 N von Mises (MPa)','viridis'),
 ('thermal_uz_um','Thermal Z at cutoff (µm)','coolwarm')
]
for j,(name,title,cmap) in enumerate(fields):
    clim=(min(base[name].min(),improved[name].min()),max(base[name].max(),improved[name].max()))
    for i,d in enumerate((base,improved)):
        a=axes[i,j]; current=section(a,d,name,clim,cmap)
        if j==0:a.set_ylabel(('Baseline 120 W' if i==0 else 'Candidate 150 W')+'\nZ (mm)')
        if i==0:a.set_title(title)
    fig.colorbar(current,ax=axes[:,j],shrink=.65)
save(fig,'Local_Thermal_Structural_Fields')
fig,ax=plt.subplots(figsize=(6.5,5.0),layout='constrained')
section(ax,improved,edges=True)
ax.set(xlim=(-26,77),ylim=(0,126),title='Local thermal and structural boundary conditions',ylabel='Z (mm)')
def tag(s, xy, text):
    ax.annotate(s,xy=xy,xytext=text,va='center',arrowprops={'arrowstyle':'->','color':'#52646e'},fontsize=9)
tag('Mount face sinks to 25 °C\nh = 1100 W/(m²·K)\nTop fixed in Hex8',(8,115),(30,112))
tag('Conducting interfaces\nhc = 3000 W/(m²·K)',(13,85),(30,87))
tag('Distributed heater input\n120 W / 150 W during 240 s',(10,62),(30,65))
tag('Exposed surfaces to 25 °C\nh = 10 W/(m²·K) + radiation',(10,43),(30,43))
tag('Tool face 10 × 10 mm patch\nLocal 50 N upward reaction load',(1,5),(30,17))
save(fig,'Local_Boundary_Conditions')
d=read('THERMAL_TRANSIENT_COMPARISON')
fig,axes=plt.subplots(1,3,figsize=(10.6,3.1),layout='constrained')
for ax,(key,label) in zip(axes,[('heater_c','Heater mean'),('tool_face_c','Tool face mean'),('loadcell_c','Load-cell envelope mean')]):
    for run,name in [('baseline','SS304, 10 mm, 120 W'),('candidate_120w','CuCrZr, 15 mm, 120 W'),('candidate','CuCrZr, 15 mm, 150 W')]:
        a=d[d.profile==run]
        ax.plot(a.time_s,a[key],label=name)
    ax.axvline(240,c='.5',ls='--',lw=.8); ax.set(xlabel='Time (s)',title=label)
    ax.grid(alpha=.25)
axes[0].set_ylabel('Temperature (°C)'); axes[-1].legend(fontsize=7,loc='best')
save(fig,'Thermal_Transient_Comparison')
d=read('CONTROL_IMPROVEMENT_TRACES')
fig,axes=plt.subplots(1,2,figsize=(9.0,3.2),layout='constrained')
for ax,case in zip(axes,['force_nominal','thermal_closed']):
    a=d[(d.case==case)&(d.controller=='baseline')]
    b=d[(d.case==case)&(d.controller=='filtered PD and integral')]
    if case=='force_nominal':
        first, last = a.loc[a.phase=='HOLD','t_s'].agg(['min','max'])
        ax.axvspan(last-.25*(last-first),last,color='#a5c8d6',alpha=.35,label='HOLD final 25%')
        ax.set_xlim(first-60,last+6)
    else:
        ax.axvspan(500,620,color='#a5c8d6',alpha=.35,label='18 W heat draw')
        ax.set_xlim(450,720)
    ax.plot(a.t_s,a.temperature_c,label='Original PI')
    ax.plot(b.t_s,b.temperature_c,label='Selected PID')
    ax.axhline(140,color='#5c6271',linestyle='--',lw=1,label='140 °C target')
    ax.set(xlabel='Cycle time (s)',ylabel='Heater (°C)'); ax.grid(alpha=.25); ax.legend(fontsize=7)
save(fig,'Head_Control_Comparison')

if not (ROOT/'PROCESS_WINDOW_IMPROVEMENT.csv').exists():
    raise SystemExit()
d=read('PROCESS_WINDOW_IMPROVEMENT')
fig,axes=plt.subplots(2,2,figsize=(8.8,6.4),layout='constrained',sharey=True)
for ax,(g,label) in zip(axes.flat,[('historical_plant','Original · historical scan'),('candidate_matched','Candidate · matched sweep conditions'),('baseline_extended','Original · extended heating'),('candidate_extended','Candidate · extended heating')]):
    sub=d[d.group==g]
    tab=sub.pivot(index='force_n',columns='head_c',values='peak_joint_c')
    ax.imshow(tab,origin='lower',aspect='auto',vmin=80,vmax=235,cmap='YlOrRd')
    for i,force in enumerate(tab.index):
        for j,head in enumerate(tab.columns):
            row=sub[(sub.head_c==head)&(sub.force_n==force)].iloc[0]
            if row.eligible: ax.add_patch(Rectangle((j-.48,i-.48),.96,.96,fill=False,ec='#218451',lw=2.5))
            val=tab.loc[force,head]
            ax.text(j,i,f'{val:.1f}' if np.isfinite(val) else 'trip',ha='center',va='center',fontsize=8,
                    color='white' if val>180 else 'black')
    ax.set(xticks=range(len(tab.columns)),xticklabels=tab.columns,yticks=range(len(tab.index)),yticklabels=tab.index,
           title=label,xlabel='Heater target (°C)',ylabel='Force target (N)')
fig.legend(handles=[Patch(ec='#218451',fc='white',lw=2,label='Complete and specimen candidate')],loc='outside lower center')
save(fig,'Process_Window_Before_After')
a=read('SELECTED_RECIPE_TRACES')
fig,axes=plt.subplots(1,2,figsize=(9,3.3),layout='constrained')
for ax,key,unit in zip(axes,['head_surface_k','joint_k'],['Tool surface (°C)','Joint estimate (°C)']):
    for run,label in [('selected','Candidate'),('selected_same_controls','Original, matched recipe'),('power_counterfactual','Candidate capped at 120 W')]:
        sub=a[(a.group==run)&(a.phase=='HOLD')]
        ax.plot(sub.hold_elapsed_s,sub[key]-273.15,label=label)
    ax.set(xlabel='HOLD time (s)',ylabel=unit); ax.grid(alpha=.25)
axes[1].axhline(226,color='#42444a',linestyle=':',label='Liquidus 226 °C')
axes[1].legend(fontsize=7)
save(fig,'Selected_Recipe_Comparison')
