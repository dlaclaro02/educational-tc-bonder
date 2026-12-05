"""Steady-state sensitivity of the 120 W cases, independent of recipe selection."""
import thermal as t
f=t.fe
rows=[]
for name,(ins,mat) in list(t.PROFILES.items()):
    if name not in ('baseline','candidate_120w'):
        continue
    f.WITH_MATERIAL["tool"]=mat
    grid=f.Grid.create(f.parts(ins),2)
    for parameter,vals in [('contact',[1000,3000,10000]),('sink',[550,1100,2200]),('h',[5,10,15])]:
        for value in vals:
            model=f.Thermal(grid,**f.options(**{parameter:value}))
            field=model.steady(120.)
            rows.append(dict(profile=name,parameter=parameter,value_w_m2_k=value,
                heater_c=grid.mean(field,'heater')-273.15,tool_face_c=model.tool_face(field)[0]-273.15,
                loadcell_c=grid.mean(field,'loadcell')-273.15,mount_loss_w=model.losses(field)[1]))
t.csv_write('THERMAL_SENSITIVITY.csv', rows)
