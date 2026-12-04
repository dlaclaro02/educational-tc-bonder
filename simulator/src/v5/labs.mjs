import {runBatch,validateSettings,limits} from './run.mjs';

export const scenarios=[
 {id:'01',title:'Heater Output Degradation',patch:{efficiency:.55},fix:'heater',hint:'명령 전력과 실제 투입 전력의 차이 및 정상 구간 온도를 비교하세요.'},
 {id:'02',title:'Temperature Overshoot',patch:{head_kp:2.4,head_ki:.09,head_kd:0},fix:'pid',hint:'히터 목표 도달 후 실제 온도의 피크와 적분 이득을 확인하세요.'},
 {id:'03',title:'Excessive Contact Force',patch:{speed:100,delay:.30,warmup:1},fix:'approach',hint:'접촉 직전 속도와 실제 힘–로드셀 지연을 나란히 보세요.'},
 {id:'04',title:'Load Cell Zero Offset',patch:{offset:.65},fix:'tare',hint:'접촉 전 Z 위치·간극과 센서 영점을 함께 확인하세요.'},
 {id:'05',title:'Thermal Expansion-Induced Position Error',patch:{warmup:15,hold:65,mode:'closed_loop'},fix:'compensation',hint:'HOLD 후반의 열갭과 힘 추종 오차를 비교하세요.'},
 {id:'06',title:'Vacuum Loss',patch:{warmup:1,vacuumAt:9},fix:'vacuum',hint:'진공 명령, 확인 신호와 이벤트의 최초 발생 순서를 확인하세요.'},
 {id:'07',title:'Insufficient Solder Melting',patch:{profile:'boundary',head:250,stage:50,force:10,hold:20,warmup:0},fix:'boundary',hint:'장비 온도와 별개인 Joint 추정값, 액상분율과 유지시간을 확인하세요.'},
 {id:'08',title:'Excessive Solder Compression',patch:{profile:'boundary',head:320,stage:100,force:10,hold:20,warmup:0,holdSpeed:1.2},fix:'squeeze',hint:'액상 유지시간, HOLD 속도 상한과 범프 최종 여유를 확인하세요.'}
];
export const interventions={
 heater:{label:'히터 출력 효율 복원',patch:{efficiency:1}},
 pid:{label:'히터 PI 이득 낮추기',patch:{head_kp:4,head_ki:.025,head_kd:0}},
 approach:{label:'느린 접근과 센서 지연 복원',patch:{speed:20,delay:0}},
 tare:{label:'로드셀 영점 보정',patch:{offset:0}},
 compensation:{label:'열갭 피드포워드 활성화',patch:{mode:'closed_loop_comp'}},
 vacuum:{label:'흡착 경로 복원',patch:{vacuumAt:undefined}},
 boundary:{label:'시편 가열 경계 변경',patch:{head:320,stage:100}},
 squeeze:{label:'HOLD 압착 속도 상한 낮추기',patch:{holdSpeed:.6}}
};

export function makeSweep(settings, x, y, xr, yr, count) {
  const base=validateSettings(settings);
  if(!['head','stage','force','hold'].includes(x)||!['head','stage','force','hold'].includes(y)||x===y)
    throw new RangeError('서로 다른 두 변수를 선택하세요.');
  if(!Number.isInteger(count)||count<2||count>9)throw new RangeError('축별 2–9점');
  const range=limits[base.profile];
  for(const [key,points] of [[x,xr],[y,yr]]) {
    if(!points.every(Number.isFinite)||points[1]<=points[0]||points[0]<range[key][0]||points[1]>range[key][1])
      throw new RangeError(key+' 범위 · '+range[key].join('–'));
  }
  return Array.from({length:count**2},(_,i)=>{
    const col=i%count,row=Math.floor(i/count);
    const lerp=(r,k)=>r[0]+(r[1]-r[0])*k/(count-1);
    return {i,row,col,x:lerp(xr,col),y:lerp(yr,row),settings:{...base,[x]:lerp(xr,col),[y]:lerp(yr,row)}};
  });
}
export function evaluateCell(config, cell) {
  const r=runBatch(config,cell.settings,'sweep-'+cell.i).summary();
  const eligible=r.phase==='COMPLETE'&&r.risk_class==='candidate';
  // Qualification uses liquid dwell, compression and clearance via the same WP03 risk gates.
  return {...cell,...r,eligible};
}
export function timeMetrics(log) {
  const rows=log.timeseries, baseline=log.manifest.settings;
  const hold=rows.filter(r=>r.phase==='HOLD');
  const forceTarget=baseline.force;
  const peak=(records,key)=>records.reduce((best,r)=>Number.isFinite(r[key])?Math.max(best??-Infinity,r[key]):best,null);
  function metrics(records,key,target,band,origin) {
    if(!records.length)return {overshoot:null,settling_s:null,steady_error:null};
    const outside=records.findLastIndex(r=>Math.abs(r[key]-target)>band);
    const settled=records[outside+1], last=records.at(-1);
    const tail=records.filter(r=>r.t_s>=last.t_s-2);
    return {overshoot:Math.max(0,peak(records,key)-target),
      settling_s:settled&&last.t_s-settled.t_s>=1?settled.t_s-origin:null,
      steady_error:tail.reduce((sum,r)=>sum+target-r[key],0)/tail.length};
  }
  const hot=rows.filter(r=>['ALIGN','APPROACH','CONTACT','PREPARE','HOLD'].includes(r.phase));
  const plateau=hold.filter(r=>r.hold_elapsed_s>=8);
  return {
    head:metrics(hot,'head_heater_k',(baseline.profile==='plant'?baseline.head:140)+273.15,2,0),
    stage:metrics(hot,'stage_surface_k',(baseline.profile==='plant'?baseline.stage:80)+273.15,1,0),
    force:metrics(hold,'force_contact_n',forceTarget,.3,(hold[0]?.t_s??0)-(hold[0]?.hold_elapsed_s??0)),
    peakForce:log.result.peak_force_n??peak(rows,'force_contact_n'),
    approachPeak:log.result.approach_peak_n??peak(rows.filter(r=>['APPROACH','CONTACT','PREPARE'].includes(r.phase)),'force_contact_n'),
    plateauRMSE:plateau.length?Math.sqrt(plateau.reduce((v,r)=>v+(r.force_contact_n-r.force_set_n)**2,0)/plateau.length):null
  };
}
