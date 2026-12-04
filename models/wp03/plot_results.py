"""Plot the generated CSVs without recomputing any process model."""
import csv
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap
from matplotlib.patches import Patch
root=Path(__file__).resolve().parent
def read(name):
    with (root/(name+'.csv')).open() as fp:
        return list(csv.DictReader(fp))
def col(rows,key):
    return np.array([float(r[key]) for r in rows])
def save(fig,name):
    fig.savefig(root/'figures'/name,dpi=160,bbox_inches='tight')
    plt.close(fig)
plt.rcParams.update({'axes.spines.top':False,'axes.spines.right':False,'font.size':10,'axes.axisbelow':True})
hot=read('HOLD_COOL_TRACE'); cold=read('WP02_TRACE')
fig,axs=plt.subplots(2,2,figsize=(10,6),layout='constrained')
for ax,rows,title,bt in [(axs[0,0],hot,'Prescribed surfaces · simulated force ramp',20),(axs[0,1],cold,'WP02 tool-face replay · 120 W pulse',240)]:
    t=col(rows,'t_s')
    for key,label,color in [('head_surface_k','Tool surface','#cf663d'),('joint_k','Joint','#144d72'),('stage_surface_k','Chuck','#578671')]:
        ax.plot(t,col(rows,key)-273.15,label=label,color=color)
    ax.axvline(bt,ls='--',lw=.9,color='#666')
    ax.set(ylabel='Temperature (°C)',title=title); ax.grid(alpha=.25);ax.legend(fontsize=8)
axs[0,0].axhspan(221,226,color='#ae9c4b',alpha=.3)
for ax,rows in zip(axs[1],(hot,cold)):
    t=col(rows,'t_s')
    ax.plot(t,col(rows,'solder_h_m')*1e6,color='#144d72',label='Solder height')
    ax.set(xlabel='Time (s)',ylabel='Height (µm)',ylim=(18,32)); ax.grid(alpha=.25)
    sec=ax.twinx();sec.plot(t,col(rows,'force_contact_n'),color='#a74c3a',ls='--');sec.set(ylabel='Force (N)',ylim=(-1,12))
save(fig,'BOUNDARY_AND_RESPONSE.png')
rows=read('NUMERICAL_CONVERGENCE');fig,axs=plt.subplots(1,3,figsize=(11,3.7),layout='constrained')
for ax,key,scale,label in zip(axs,['first_full_melt_s','final_height_m','max_local_energy_residual_j'],[1e3,1e9,1],
                             ['Full-melt difference (ms)','Height difference (nm)','Max cell-network residual (J/step)']):
    y=col(rows,key);dt=col(rows,'dt_s');comp=key!='max_local_energy_residual_j'
    if comp:y,dt=np.abs(y[:-1]-y[-1]),dt[:-1]
    ax.loglog(dt,y*scale,'o-',color='#144d72');ax.grid(which='both',alpha=.25);ax.set(xlabel='Time step (s)',ylabel=label)
fig.suptitle('Numerical verification · differences relative to 3.125 ms run')
save(fig,'NUMERICAL_VERIFICATION.png')
r=read('SENSITIVITY_ANALYSIS');names=['bonding_risk','borderline','candidate','squeeze_out','bridging']
colors=['#cf6854','#edcb63','#84bcac','#b99ad0','#70536b']
fig,axs=plt.subplots(1,2,figsize=(11.2,4.8),layout='constrained')
for ax,group,x,y,xscale,yscale,xlabel,ylabel in [(axs[0],'head_speed','h_head_w_m2_k','hold_speed_max_m_s',1,1e6,'Tool contact coefficient (W/m²/K)','HOLD speed cap (µm/s)'),
    (axs[1],'count_share','load_share','bump_contact',1,1,'Fraction of total load on bumps','Occupied sites')]:
    data=[a for a in r if a['design']==group];xs=sorted(set(col(data,x)));ys=sorted(set(col(data,y)))
    grid=np.empty((len(ys),len(xs)))
    for a in data:grid[ys.index(float(a[y])),xs.index(float(a[x]))]=names.index(a['risk_class'])
    ax.imshow(grid,origin='lower',aspect='auto',cmap=ListedColormap(colors),vmin=-.5,vmax=4.5,interpolation='nearest')
    ax.set_xticks(range(len(xs)),[f'{v*xscale:g}' for v in xs],rotation=35,ha='right');ax.set_yticks(range(len(ys)),[f'{v*yscale:g}' for v in ys])
    ax.set(xlabel=xlabel,ylabel=ylabel)
fig.suptitle('Conditional risk classes at 320 / 100 °C, 10 N, 20 s')
fig.legend(handles=[Patch(facecolor=c,label=n.replace('_',' ')) for c,n in zip(colors,names)],loc='outside lower center',ncols=5)
save(fig,'SENSITIVITY_MAP.png')
