import {createRun,defaults,reference,candidateRecipe,tunedHead,limits,isFault,celsius,csv,runBatch} from './run.mjs';
import {scenarios,interventions,makeSweep,evaluateCell,timeMetrics} from './labs.mjs';

export {defaults,limits,isFault,celsius};
const config=globalThis.TCB5_CONFIG;
const $=id=>document.getElementById(id);
const f=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—';
const scale=(v,k)=>Number.isFinite(v)?v*k:null;
const phases=['learn','control','optimize','trouble'];
const names={head:'Head (°C)',stage:'Stage (°C)',force:'Force (N)',hold:'HOLD (s)',speed:'Approach (µm/s)',
  ramp:'Ramp (K/s)',delay:'추가 센서 지연 (s)',noise:'노이즈 배율',draw:'히터 열유출 (W)',warmup:'사전 가열 (s)',seed:'Seed',
  side:'정방 배열 한 변',share:'범프 하중 분담률',holdSpeed:'HOLD 속도 상한 (µm/s)'};
const labels={candidate:'형상 후보',borderline:'압축 경계',bonding_risk:'접합 위험',squeeze_out:'과잉 압출',
  bridging:'범프 간섭',unmelted:'미용융',partial:'부분 용융',short_dwell:'용융 유지시간 부족',
  incomplete_contact:'미접촉 범프',low_compression:'압축 부족',borderline_compression:'압축 경계',
  squeeze:'과잉 압출',not_evaluated:'판정 보류'};
export const riskLabel=key=>labels[key]??key;
const colors={candidate:'#adddce',borderline:'#ead294',bonding_risk:'#edb6a8',squeeze_out:'#cbaddf',bridging:'#ae91aa',not_evaluated:'#c6d3db'};
const hues=['#1c6b96','#a64b32','#108574','#684b8c','#657786'];
const chartSets=[
 ['Temperatures · °C',[['head_set_k','Head set',celsius],['head_heater_k','Heater plant',celsius],['head_meas_k','Heater sensor',celsius],
   ['head_surface_k','Tool',celsius],['joint_k','Joint estimate',celsius]]],
 ['Stage · °C',[['stage_set_k','Stage set',celsius],['stage_surface_k','Chuck plant',celsius],['stage_meas_k','Chuck sensor',celsius]]],
 ['Force · N',[['force_set_n','Target'],['force_contact_n','Contact'],['force_meas_n','Load Cell']]],
 ['Position · µm',[['z_down_m','Axis travel',x=>scale(x,1e6)],['gap_m','Gap',x=>scale(x,1e6)],['thermal_gap_m','Thermal gap',x=>scale(x,1e6)]]],
 ['Controller · W',[['p_head_w','Head command'],['p_head_actual_w','Head delivered'],['p_stage_w','Stage command']]],
 ['Joint · % / µm',[['liquid_fraction','Liquid %',x=>scale(x,100)],['solder_h_m','Height µm',x=>scale(x,1e6)]]]
];
export const make=(settings,id)=>createRun(config,settings,id);
export function worker() {
  self.onmessage=event=>{
    const {cells}=event.data;
    try {
      for(const cell of cells)self.postMessage({cell:evaluateCell(config,cell)});
      self.postMessage({done:true});
    }catch(error){self.postMessage({error:error.message});}
  };
}

function element(tag,text,className) {
  const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;
  return node;
}
function button(label,fn,primary=false) {
  const b=element('button',label,primary?'v5-primary':'');b.type='button';b.onclick=fn;return b;
}
function select(name,options,value) {
  const e=element('select');e.name=name;
  for(const [key,label] of options){const o=element('option',label);o.value=key;e.add(o);}
  e.value=value;return e;
}
function field(container,label,input) {
  const node=element('label',undefined,'v5-field');node.append(element('span',label),input);container.append(node);return input;
}
function inputNumber(container,key,value,range,step='any',label=names[key]??key) {
  const input=element('input');Object.assign(input,{name:key,type:'number',value,min:range[0],max:range[1],required:true,step});
  return field(container,label,input);
}
function download(name,type,body) {
  const object=URL.createObjectURL(new Blob([body],{type}));
  const link=element('a');link.href=object;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(object),1000);
}
function graph(canvas,rows,previous,series) {
  const bounds=canvas.getBoundingClientRect();
  const w=bounds.width||canvas.width||280,h=bounds.height||canvas.height||108,ratio=Math.max(1,devicePixelRatio||1);
  canvas.width=w*ratio;canvas.height=h*ratio;
  const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);
  const all=[rows??[],previous??[]], convert=(r,s)=>s[2]?s[2](r[s[0]]):r[s[0]];
  let xMin=Infinity,xMax=-Infinity,min=Infinity,max=-Infinity;
  for(const list of all) for(const row of list) {
    xMin=Math.min(xMin,row.t_s);xMax=Math.max(xMax,row.t_s);
    for(const s of series){const value=convert(row,s);if(Number.isFinite(value)){min=Math.min(min,value);max=Math.max(max,value);}}
  }
  ctx.font='10px system-ui';ctx.fillStyle='#426170';
  if(!Number.isFinite(min)){ctx.fillText('Run 데이터 대기',12,20);return;}
  if(max===min){min-=1;max+=1;}
  const l=36,t=10,r=w-9,b=h-22,xSpan=Math.max(.01,xMax-xMin),ySpan=max-min;
  const px=x=>l+(x-xMin)/xSpan*(r-l),py=y=>b-(y-min)/ySpan*(b-t);
  for(let i=0;i<=3;i++){
    const value=min+ySpan*i/3,y=py(value),sec=xMin+xSpan*i/3;
    ctx.strokeStyle='#e0e9ed';ctx.beginPath();ctx.moveTo(l,y);ctx.lineTo(r,y);ctx.stroke();
    ctx.fillText(f(value,1),1,y+3);ctx.fillText(f(sec,0),px(sec)-10,h-6);
  }
  all.forEach((rows,overlay)=>series.forEach((s,i)=>{
    ctx.setLineDash(overlay?[4,4]:[]);ctx.strokeStyle=hues[i];ctx.lineWidth=1.45;ctx.beginPath();
    let connected=false;
    for(const row of rows){
      const y=convert(row,s);
      if(!Number.isFinite(y)){connected=false;continue;}
      if(connected)ctx.lineTo(px(row.t_s),py(y));else ctx.moveTo(px(row.t_s),py(y));
      connected=true;
    }ctx.stroke();
  }));
  ctx.setLineDash([]);
}
function timeSeriesCards(target,log,previous=null) {
  target.replaceChildren();
  if(!log)return;
  if(previous)target.append(element('p','실선 현재 Run · 점선 비교 Run'));
  const chartGrid=element('div',undefined,'v5-charts');
  target.append(chartGrid);
  for(const [title,series] of chartSets) {
    const fig=element('figure'),c=element('canvas'),legend=element('div',undefined,'v5-chart-key');
    series.forEach((s,i)=>{const node=element('span',s[1]);node.style.setProperty('--series',hues[i]);legend.append(node);});
    c.setAttribute('role','img');c.setAttribute('aria-label',title);
    fig.append(element('figcaption',title),legend,c);chartGrid.append(fig);
    graph(c,log.timeseries,previous?.timeseries,series);
  }
}
function exportRun(log,container) {
  container.append(button('Run JSON',()=>download(log.manifest.run_id+'.json','application/json',JSON.stringify(log,null,2))),
    button('시계열 CSV',()=>download(log.manifest.run_id+'-trace.csv','text/csv',csv(log.timeseries))),
    button('이벤트 CSV',()=>download(log.manifest.run_id+'-events.csv','text/csv',csv(log.events))));
}
function metricsTable(log,previous=null) {
  const metrics=timeMetrics(log), table=element('table',undefined,'v5-table');
  const add=(row,head=false)=>{
    const tr=table.insertRow();for(const value of row)tr.append(element(head?'th':'td',value));
  };
  add(['채널','Overshoot','Settling (s)','Steady error'],true);
  for(const key of ['head','stage','force']){
    const m=metrics[key];add([key,f(m.overshoot),f(m.settling_s),f(m.steady_error)]);
  }
  add(['최대 접촉력',f(metrics.peakForce)+' N','접근 피크',f(metrics.approachPeak)+' N']);
  const r=log.result;
  add(['공정 결과',riskLabel(r.risk_class??r.phase),'Joint peak',f(celsius(r.peak_joint_k))+' °C']);
  if(previous){
    const old=timeMetrics(previous);add(['이전 접촉 피크',f(old.peakForce)+' N','이전 Joint peak',f(celsius(previous.result.peak_joint_k))+' °C']);
  }
  return table;
}
async function runCooperative(run,signal,onProgress) {
  for(let i=0;i<run.horizonTicks;i++) {
    if(signal.aborted)return null;
    const row=run.auto();
    if(row.phase==='COMPLETE'||isFault(row))return run.log();
    if(i%2000===0){onProgress(row);await new Promise(resolve=>setTimeout(resolve,0));}
  }
  throw new Error('모델 시간이 공정 상태별 실행 상한을 넘었습니다.');
}
function fields(form,seed,profileLock=false) {
  const choices=[['plant','기존 장비 열 모델'],['boundary','지정 시편 온도 경계']];
  if(config.candidateHardware)choices.splice(1,0,['candidate','개선 장비 열 모델 · 가상 시험']);
  const p=select('profile',choices,seed.profile);
  if(!profileLock)field(form,'온도 입력 방식',p);
  for(const key of ['head','stage','force','hold'])inputNumber(form,key,seed[key],limits[seed.profile][key]);
  const read=()=>({...seed,...Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,key==='profile'||key==='mode'?value:Number(value)]))});
  return {read,profile:p};
}

export function launch() {
  let current='learn',bridge=null,counter=0,latest=null,job=null,mapWorker=null, referenceReplay=null,lastStatus='';
  let controlLog=null, previous=null, saved=new Map(), advanced=null;
  const msg=$('v5-message'),body=$('v5-lab-content'), statusNode=$('v5-status'), bar=$('v5-bar'),live=$('v5-live');
  const dropJob=()=>{job?.abort();job=null;mapWorker?.terminate();mapWorker=null;advanced=null;};
  function message(text){msg.textContent=text;msg.hidden=!text;if(text&&current==='learn'){live.textContent=text;live.dataset.notice='yes';setTimeout(()=>{delete live.dataset.notice;},5000);}}
  function runID(){return 'v5-'+String(++counter).padStart(4,'0');}
  function setStatus(row) {
    const key=[row.phase,row.active_fault_code??''].join('|');
    if(key!==lastStatus){statusNode.textContent=row.phase+(row.active_fault_code?' · '+row.active_fault_code:'');lastStatus=key;}
    if(current==='learn'&&row.tick!==undefined){
      const text='t '+f(row.t_s,1)+' s · F '+f(row.force_contact_n,2)+' N · Joint '+f(celsius(row.joint_k),1)+'°C';
      if(!live.dataset.notice) live.textContent=text;
    }
    const isAlarm=isFault(row);
    $('v5-ack').disabled=!isAlarm;
    $('v5-recover').disabled=!isAlarm;
    $('v5-reset').disabled=!['COMPLETE','RECOVERY','IDLE'].includes(row.phase);
    if(row.tick!==undefined&&row.tick%10===0||key!==setStatus.prev)updateEvents();
    setStatus.prev=key;
  }
  function updateEvents(){
    const list=$('v5-event-list'),events=bridge?.run?.recentEvents()??[];
    list.replaceChildren(...events.slice(-6).map(event=>element('li',f(event.t_s,2)+' s · '+event.code+' · '+event.phase_to)));
  }
  function service(title,subtitle){
    $('v5-title').textContent=title;$('v5-subtitle').textContent=subtitle;body.replaceChildren();
    const grid=element('div',undefined,'v5-grid'),left=element('aside',undefined,'v5-card'),right=element('section',undefined,'v5-card');
    grid.append(left,right);body.append(grid);return [left,right];
  }
  function changeMode(mode) {
    if(!phases.includes(mode))return;
    if(mode===current&&mode!=='learn')return;
    if(current==='learn'&&mode!=='learn'&&bridge?.run&&!['IDLE','COMPLETE'].includes(bridge.run.row.phase)){
      message('진행 중인 Run은 E-STOP → ACK → Recover → Reset으로 종료하세요.');return;
    }
    dropJob();message('');current=mode;$('v5-lab').hidden=mode==='learn';$('v5-tools').hidden=mode!=='learn';
    for(const button of bar.querySelectorAll('[data-v5-mode]'))button.setAttribute('aria-current',button.dataset.v5Mode===mode?'page':'false');
    if(mode==='control')control();
    if(mode==='optimize')optimize();
    if(mode==='trouble')trouble();
    if(mode==='learn') $('v5-stop').disabled=false;
  }
  function profileSettings(profile) {
    if(profile==='candidate')return {...candidateRecipe,stage_ki:config.candidateHardware.operating_envelope.stage_ki};
    return {profile,...(profile==='boundary'?{head:320,stage:100,hold:20,warmup:0}:{head:140,stage:80,hold:35,warmup:440}),
      ramp:defaults.ramp,head_kp:undefined,head_ki:undefined,head_kd:undefined,stage_ki:undefined};
  }
  function control(currentSettings={...defaults}) {
    const [left,right]=service('Control Lab','같은 가상 장비에서 PID, 센서 및 외란의 영향을 비교합니다.');
    const form=element('form');left.append(element('h2','제어 설정'),form);
    const {read,profile}=fields(form,currentSettings);
    profile.onchange=()=>control({...defaults,...read(),...profileSettings(profile.value)});
    if(config.candidateHardware && currentSettings.profile==='plant'){
      form.prepend(button('검증된 히터 PID 적용',()=>control({...read(),...tunedHead})));
    }
    for(const [key,range,step] of [['speed',[10,100],1],['ramp',[.03,5],.01],['delay',[0,2],.01],['noise',[0,3],.1],['draw',[0,50],1],['seed',[0,4294967295],1],['warmup',[0,currentSettings.profile==='candidate'?1200:850],1]])
      inputNumber(form,key,currentSettings[key],range,step);
    field(form,'제어 모드',select('mode',[['closed_loop','폐루프'],['open_loop','개루프'],['closed_loop_comp','폐루프 + 열팽창 보상']],currentSettings.mode));
    for(const loop of ['head','stage','force']){
      const box=element('fieldset');box.append(element('legend',loop.toUpperCase()+' PID'));form.append(box);
      for(const gain of ['kp','ki','kd']){
        const key=loop+'_'+gain;
        const candidateStageKi=currentSettings.profile==='candidate'&&key==='stage_ki'
          ? config.candidateHardware.operating_envelope.stage_ki:undefined;
        inputNumber(box,key,currentSettings[key]??candidateStageKi??config.controller.control[loop+'_pid'][gain],
          [0,loop==='force'?.001:200],'any',gain.toUpperCase());
      }
    }
    const go=element('button','실행','v5-primary');go.type='submit';form.append(go);
    const fixed=element('div',undefined,'v5-actions'), charts=element('div'), metricArea=element('div');
    right.append(element('h2','응답 및 지표'),fixed,metricArea,charts);
    function show() {
      if(!controlLog)return;
      metricArea.replaceChildren(metricsTable(controlLog,previous));fixed.replaceChildren();
      exportRun(controlLog,fixed);
      fixed.append(button('현재 설정 저장',()=>{
        saved.set(controlLog.manifest.run_id,controlLog);
        try{localStorage.setItem('tcb5-saved-settings',JSON.stringify([...saved].map(([id,log])=>[id,log.manifest.settings])));}catch{}
        show();
      }),button('같은 설정 3D 재실행',()=>replay(controlLog.manifest.settings)));
      const options=[['previous','직전 Run'],...[...saved.keys()].map(id=>[id,id])];
      const compare=select('compare',options,'previous');
      compare.onchange=()=>{const selected=saved.get(compare.value)??previous;
        metricArea.replaceChildren(metricsTable(controlLog,selected));timeSeriesCards(charts,controlLog,selected);};
      fixed.append(compare);timeSeriesCards(charts,controlLog,previous);
    }
    try {
      const stored=JSON.parse(localStorage.getItem('tcb5-saved-settings')??'[]');
      if(stored.length){
        const recall=select('recall',[['','저장한 설정 불러오기'],...stored.map(([id])=>[id,id])],'');
        recall.onchange=()=>{const s=stored.find(([id])=>id===recall.value)?.[1];if(s)control(s);};left.append(recall);
      }
    }catch{}
    show();
    form.onsubmit=async event=>{
      event.preventDefault();dropJob();const controller=new AbortController();job=controller;
      go.disabled=true;message('');
      try{
        const run=make(read(),runID());advanced=run;
        const log=await runCooperative(run,controller.signal,setStatus);
        if(log){previous=controlLog;controlLog=log;show();setStatus(run.row);}
      }catch(error){message(error.message);}finally{if(job===controller){job=null;advanced=null;}go.disabled=false;}
    };
  }
  function replay(s){
    changeMode('learn');if(current==='learn')bridge.replay(s);
  }
  function optimize(initial={...defaults,profile:'boundary',head:320,stage:100,hold:20,warmup:0}) {
    const [left,right]=service('Process Window','두 변수를 스윕하고 모델상 형태와 장비 조건을 함께 확인합니다.');
    const form=element('form');left.append(element('h2','스윕 설정'),form);
    const {read,profile}=fields(form,initial);
    const axes=Object.entries(names).filter(([key])=>['head','stage','force','hold'].includes(key));
    profile.onchange=()=>optimize({...defaults,...read(),...profileSettings(profile.value)});
    if(initial.profile==='candidate')inputNumber(form,'warmup',initial.warmup,[0,1200],1);
    inputNumber(form,'side',initial.side,[4,6],1);
    inputNumber(form,'share',initial.share,[0,1],.05);
    inputNumber(form,'holdSpeed',initial.holdSpeed,[.1,2],.1);
    const x=field(form,'X축',select('x',axes,'head')),y=field(form,'Y축',select('y',axes,'force'));
    const xr=[inputNumber(form,'xmin',250,[25,350],1,'X 최소'),inputNumber(form,'xmax',350,[25,350],1,'X 최대')];
    const yr=[inputNumber(form,'ymin',6,[1,180],.1,'Y 최소'),inputNumber(form,'ymax',14,[1,180],.1,'Y 최대')];
    function sync(axis,list){const [lo,hi]=limits[initial.profile][axis.value];
      list.forEach((input,i)=>{input.min=lo;input.max=hi;input.value=i?hi:lo;input.step='any';});}
    sync(x,xr);sync(y,yr);
    if(initial.profile==='candidate'){xr[0].value=255;yr[0].value=6;yr[1].value=14;}
    x.onchange=()=>sync(x,xr);y.onchange=()=>sync(y,yr);
    const count=inputNumber(form,'count',5,[2,9],1,'축당 점 수');
    const go=element('button','스윕 실행','v5-primary');go.type='submit';
    const stop=button('스윕 취소',()=>{mapWorker?.terminate();mapWorker=null;stop.disabled=true;go.disabled=false;progress.textContent='취소 · '+results.length+'개 계산 완료';});
    stop.disabled=true;form.append(go,stop);
    left.append(element('p','배열·하중 분담률·HOLD 속도 가정을 바꾸면 공정창이 달라집니다. 모델 판정의 실제 수율은 미검증입니다.'));
    const progress=element('p','스윕 범위를 설정하세요.'),map=element('div',undefined,'v5-map'),detail=element('div',undefined,'v5-detail');
    const rec=element('p'),legend=element('div',undefined,'v5-chart-key');
    for(const [code,color] of Object.entries(colors)){const span=element('span',riskLabel(code));span.style.setProperty('--series',color);legend.append(span);}
    const metric=select('metric',[['risk','위험 분류'],['temp','Peak Joint (°C)'],['height','Height (µm)'],
      ['clearance','Clearance (µm)'],['energy','Energy (J)']],'risk');
    let results=[],n=0,selected=-1,cells=[];
    const head=element('div',undefined,'v5-actions');
    head.append(element('h2','공정창'),metric,button('Sweep CSV',()=>{
      if(!results.length){message('계산한 셀이 없습니다.');return;}
      download('process-window.csv','text/csv',csv(results.map(({settings,...row})=>({...row,...settings}))));
    }));
    right.append(head,progress,legend,map,rec,detail);
    const value=(r,m)=>{
      if(m==='temp')return celsius(r?.peak_joint_k);
      if(m==='height')return scale(r?.final_height_m,1e6);
      if(m==='clearance')return scale(r?.clearance_final_m,1e6);
      if(m==='energy')return r?.heater_energy_j??null;
      return null;
    };
    function showCell(r){
      selected=r.i;drawMap();detail.replaceChildren(element('h2','선택 조건'),element('p',
        f(r.settings.head,1)+' / '+f(r.settings.stage,1)+' °C · '+f(r.settings.force,1)+' N · '+f(r.settings.hold,1)+' s · '+riskLabel(r.risk_class??r.phase)));
      const values=[
        ['최고 Joint',f(celsius(r.peak_joint_k))+' °C'],['용융 시작 / 완전 용융',f(r.melt_onset_s)+' / '+f(r.first_full_melt_s)+' s'],
        ['완전 용융 누적 / 최초 완전 용융 이후',f(r.molten_time_s)+' / '+f(r.time_after_full_melt_s)+' s'],['최종 높이 / 압축률',f(scale(r.final_height_m,1e6))+' µm / '+f(scale(r.compression,100))+'%'],
        ['최대 직경 / 남은 간격',f(scale(r.max_diameter_final_m,1e6))+' / '+f(scale(r.clearance_final_m,1e6))+' µm'],
        ['공정 시간 / 장비 히터 적산',f(r.cycle_s)+' s / '+f(r.heater_energy_j,0)+' J'],
        ['판정 이유',r.reasons?.map(riskLabel).join(' · ')||'—']
      ];
      const table=element('table',undefined,'v5-table');
      for(const row of values){const tr=table.insertRow();tr.append(...row.map(v=>element('td',v)));}
      detail.append(table,button('선택 조건 3D 재실행',()=>replay(r.settings),true));
    }
    function drawMap(){
      if(!cells.length)return;
      const computed=new Map(results.map(r=>[r.i,r]));
      const numerical=results.map(r=>value(r,metric.value)).filter(Number.isFinite);
      const lo=Math.min(...numerical),hi=Math.max(...numerical);
      map.style.gridTemplateColumns='46px repeat('+n+',minmax(0,1fr))';
      map.replaceChildren(element('label','Y / X'),...cells.slice(0,n).map(c=>element('label',f(c.x,1))));
      for(let row=n-1;row>=0;row--){
        map.append(element('label',f(cells[row*n].y,1)));
        for(let col=0;col<n;col++){
          const cell=cells[row*n+col],r=computed.get(cell.i),v=value(r,metric.value);
          const text=r?(metric.value==='risk'?riskLabel(r.risk_class??r.phase):f(v,1)):'—';
          const b=button(text,()=>showCell(r));b.disabled=!r;
          if(r)b.style.background=metric.value==='risk'?colors[r.risk_class]??'#c6d3db':
            Number.isFinite(v)?'hsl(194 58% '+(90-38*(v-lo)/(hi-lo||1))+'%)':'#e1e8ec';
          b.setAttribute('aria-pressed',String(cell.i===selected));
          b.setAttribute('aria-label',f(cell.x,1)+' / '+f(cell.y,1)+' · '+text);
          map.append(b);
        }
      }
    }
    metric.onchange=drawMap;
    form.onsubmit=event=>{
      event.preventDefault();dropJob();message('');
      try{
        n=Number(count.value);
        cells=makeSweep(read(),x.value,y.value,xr.map(e=>Number(e.value)),yr.map(e=>Number(e.value)),n);
        results=[];selected=-1;detail.replaceChildren();rec.textContent='';
        drawMap();progress.textContent='0 / '+cells.length;go.disabled=true;stop.disabled=false;
        const source=$('v5-bundle').textContent+'\nTCB5.worker();';
        const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
        const worker=new Worker(url);URL.revokeObjectURL(url);mapWorker=worker;
        worker.onerror=()=>{worker.terminate();mapWorker=null;go.disabled=false;stop.disabled=true;message('브라우저에서 Sweep Worker를 시작하지 못했습니다.');};
        worker.onmessage=event=>{
          if(mapWorker!==worker)return;
          const update=event.data;
          if(update.cell){results.push(update.cell);progress.textContent=results.length+' / '+cells.length;drawMap();}
          if(update.done||update.error){
            worker.terminate();mapWorker=null;go.disabled=false;stop.disabled=true;
            if(update.error){message(update.error);return;}
            for(const candidate of results.filter(r=>r.eligible).sort((a,b)=>a.cycle_s-b.cycle_s||a.heater_energy_j-b.heater_energy_j).slice(0,1)){
              rec.textContent='추천 후보 · '+f(candidate.settings.head,1)+'°C Head · '+f(candidate.settings.force,1)+' N · '+f(candidate.cycle_s,1)+' s';
            }
            if(!results.some(r=>r.eligible))rec.textContent='형상·안전 기준을 함께 만족한 조건이 없습니다.';
          }
        };worker.postMessage({cells});
      }catch(error){go.disabled=false;stop.disabled=true;message(error.message);}
    };
  }
  function trouble() {
    const [left,right]=service('Troubleshooting Lab','응답과 알람을 조사하고 설정을 바꿔 같은 조건에서 다시 실행하세요.');
    let run=null,before=null,after=null,recovered=false;
    const selector=select('case',scenarios.map(x=>[x.id,'Case '+x.id]),'01');
    const teaching=select('teaching',[['guided','Guided'],['challenge','Challenge']],'guided');
    const change=select('intervention',[['','조치 선택'],...Object.entries(interventions).map(([key,v])=>[key,v.label])],'');
    const hint=element('p'),notice=element('p'),events=element('ol',undefined,'v5-audit'),
      metrics=element('div'),charts=element('div'),buttons=element('div',undefined,'v5-actions');
    left.append(element('h2','진단 조건'));field(left,'시나리오',selector);field(left,'학습 방식',teaching);
    left.append(hint);field(left,'수정할 설정',change);
    const chosen=()=>scenarios.find(c=>c.id===selector.value);
    const explain=()=>{hint.textContent=teaching.value==='guided'?chosen().title+' · '+chosen().hint:'증상과 데이터를 비교해 원인을 가설로 제시하세요.';};
    teaching.onchange=explain;explain();
    const start=button('이상 조건 실행',()=>execute(false),true);
    const again=button('변경 후 재실행',()=>execute(true));
    const ack=button('Alarm ACK',()=>{run?.acknowledge();ack.disabled=true;recover.disabled=false;notice.textContent='알람을 확인했습니다. 조치 선택 후 복구를 실행하세요.';});
    const recover=button('안전 복구 / Reset',async()=>{
      if(!run||!change.value)return message('수정할 설정을 선택하세요.');
      if(chosen().fix!==change.value)return message('선택한 조치로 활성 오류가 해소되지 않았습니다. 센서와 이벤트를 재검토하세요.');
      recover.disabled=true;const token=new AbortController();job=token;
      const repaired={head_efficiency:1,force_offset_n:0,vacuum_loss:false};
      try{
        for(let i=0;i<150000&&!token.signal.aborted;i++){
          const row=isFault(run.row)?run.recover(repaired):run.row;
          if(row.phase==='RECOVERY'&&row.z_down_m===0)run.reset(repaired);
          if(run.row.phase==='IDLE'){recovered=true;again.disabled=false;notice.textContent='원점·온도·힘 조건 확인 후 Reset 완료. 변경 후 재실행하세요.';break;}
          run.step(repaired);
          if(i%2000===0)await new Promise(resolve=>setTimeout(resolve,0));
        }
        events.replaceChildren(...run.log().events.slice(-12).map(e=>element('li',f(e.t_s)+' s · '+e.code)));
        if(!recovered&&!token.signal.aborted)message('냉각 또는 원점 복귀 기준이 모의 제한 시간 안에 충족되지 않았습니다.');
      }finally{if(job===token)job=null;}
    });
    ack.disabled=true;recover.disabled=true;again.disabled=true;
    left.append(start,ack,recover,again);
    right.append(element('h2','진단 기록'),notice,buttons,metrics,events,charts);
    selector.onchange=()=>{dropJob();run=null;before=null;after=null;recovered=false;metrics.replaceChildren();charts.replaceChildren();
      events.replaceChildren();buttons.replaceChildren();ack.disabled=true;recover.disabled=true;again.disabled=true;notice.textContent='';explain();};
    async function execute(repair){
      if(repair&&(!before||!change.value||before.result.completion==='faulted'&&!recovered))return message('진단 조치와 안전 복구를 먼저 완료하세요.');
      dropJob();message('');const token=new AbortController();job=token;start.disabled=again.disabled=true;
      const s={...defaults,...chosen().patch,...(repair?interventions[change.value].patch:{})};
      notice.textContent='계산 중';
      try{
        const activeRun=make(s,runID());run=activeRun;advanced=run;
        const log=await runCooperative(run,token.signal,setStatus);
        if(!log)return;
        if(repair)after=log;else {before=log;after=null;recovered=log.result.completion!=='faulted';}
        const alarm=log.result.fault_codes?.[0];
        const symptom=chosen().id==='01'?'가열 추종 오차':chosen().id==='02'?'온도 오버슈트':chosen().id==='05'?'열갭 변화':'공정 위험';
        const scores=entry=>{
          const m=timeMetrics(entry);
          if(chosen().id==='01')return Math.abs(m.head.steady_error??0);
          if(chosen().id==='02')return m.head.overshoot;
          if(chosen().id==='03')return m.peakForce;
          if(chosen().id==='04')return Math.abs(entry.timeseries.at(-1).force_meas_n??0);
          if(chosen().id==='05')return m.plateauRMSE;
          if(chosen().id==='06')return entry.result.completion==='faulted'?1:0;
          if(chosen().id==='07')return -(entry.result.molten_time_s??0);
          return Math.max(0,30e-6-(entry.result.clearance_final_m??0))*1e6;
        };
        const feedback=repair?' · '+(scores(log)<scores(before)?'선택 지표 개선':'선택 지표의 개선은 확인되지 않음')+
          ' ('+f(scores(before),4)+' → '+f(scores(log),4)+'). 실제 장비에서는 같은 증상이 여러 원인에서 생길 수 있습니다.':'';
        notice.textContent=(alarm?'HMI ALARM · '+alarm:'HMI ADVISORY · '+symptom+' · '+riskLabel(log.result.risk_class??log.result.phase))+feedback;
        buttons.replaceChildren();exportRun(log,buttons);metrics.replaceChildren(metricsTable(log,repair?before:null));
        events.replaceChildren(...log.events.slice(-11).map(e=>element('li',f(e.t_s)+' s · '+e.code)));
        timeSeriesCards(charts,log,repair?before:null);
        ack.disabled=!alarm;recover.disabled=true;again.disabled=!!alarm;
        if(!alarm&&repair)recovered=true;
      }catch(error){notice.textContent=error.message;}
      finally{if(job===token){job=null;advanced=null;}start.disabled=false;if(before?.result.completion!=='faulted'||recovered)again.disabled=false;}
    }
  }

  for(const b of bar.querySelectorAll('[data-v5-mode]'))b.onclick=()=>changeMode(b.dataset.v5Mode);
  $('v5-show-learn').onclick=()=>changeMode('learn');
  $('v5-stop').onclick=()=>{
    if(current==='learn')bridge.estop();
    else if(advanced){
      advanced.step({estop:true});setStatus(advanced.row);
      const log=advanced.log();dropJob();message('E-STOP · 이벤트와 차단 출력을 저장했습니다.');
      const area=element('div',undefined,'v5-actions');exportRun(log,area);body.prepend(area);
      advanced=null;
    }else{dropJob();message('실행 중인 공정 명령이 없습니다.');}
  };
  $('v5-ack').onclick=()=>{bridge.ack();updateEvents();};
  $('v5-recover').onclick=()=>bridge.recover();
  $('v5-reset').onclick=()=>bridge.reset();
  $('v5-export').onclick=()=>{
    const run=bridge.run??latest;
    if(!run)return message('내보낼 Run이 없습니다.');
    let panel=$('v5-learn-export');
    if(panel){panel.remove();return;}
    panel=element('div',undefined,'v5-actions');panel.id='v5-learn-export';
    exportRun(run.log(),panel);$('v5-tools').append(panel);
  };
  const quick=element('div',undefined,'v5-tools-buttons');
  const speed=select('replay',[['default','3D 배속'],['40','3D ×40'],['250','3D ×250'],['1','3D ×1']],'default');
  speed.setAttribute('aria-label','3D 배속');
  quick.append(button('Reference 재생',()=>bridge.replay(reference)),button('Reference 실습',()=>bridge.manual(reference)),speed);
  $('v5-tools').append(quick);
  $('v5-tools').classList.add('v5-card');
  bar.querySelector('[data-v5-mode=learn]').setAttribute('aria-current','page');
  return {
    id:runID,
    active(run){latest=run;live.textContent='';setStatus(run.row);},
    status:setStatus,message,
    connect(api){bridge=api;},
    finished(run){latest=run;setStatus(run.row);},
    replaySpeed:()=>speed.value==='default'?40:Number(speed.value),
    manualSpeed:()=>speed.value==='default'?null:Number(speed.value),
    referenceHeight:()=>{
      if(referenceReplay===null)referenceReplay=runBatch(config,reference,'reference-outline').summary().final_height_m*1e6;
      return referenceReplay;
    },
    smallChart(c,rows){if(c&&rows?.length>1)graph(c,rows.slice(-350),null,
      [['head_heater_k','Heater',celsius],['stage_surface_k','Stage',celsius],['joint_k','Joint',celsius]]);}
  };
}
