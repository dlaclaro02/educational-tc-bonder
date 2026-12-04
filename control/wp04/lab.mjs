import {createMachine} from './machine.mjs';
import {squareScenario} from '../../models/wp03/solder.mjs';

const get = async url => {
  const response=await fetch(url);
  if(!response.ok) throw new Error('설정 파일을 열 수 없습니다.');
  return response.json();
};
const [defaults,hardware,specimenParameters]=await Promise.all([
  get('./controller_parameters.json'),get('../../hardware/wp02/hardware_parameters.json'),
  get('../../models/wp03/MATERIAL_AND_MODEL_PARAMETERS.json')
]);
const form=document.querySelector('#settings'), status=document.querySelector('#status');
const resultText=document.querySelector('#result');
const riskLabels={unmelted:'미용융',partial:'부분 용융',short_dwell:'용융 유지 부족',
  incomplete_contact:'일부 범프 미접촉',low_compression:'압축 부족',borderline_compression:'압축 경계',
  bridging:'브리지 위험',squeeze:'과잉 압출 위험'};
const scenario=squareScenario(6,1,specimenParameters.geometry.specimen.bump_pitch_m);
for(const loop of ['head','stage','force']) {
  for(const gain of ['kp','ki','kd']) {
    const label=document.createElement('label'), input=document.createElement('input');
    label.append(gain.toUpperCase(),input);
    Object.assign(input,{type:'number',min:0,max:loop==='force'?.001:200,step:'any',required:true,
      name:loop+'_'+gain,value:defaults.control[loop+'_pid'][gain]});
    document.querySelector('#'+loop).append(label);
  }
}
let previous=null,current=null;
function draw(id,key,target,{x0,x1,min,max,convert}) {
  const canvas=document.getElementById(id), ratio=devicePixelRatio||1;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  canvas.width=width*ratio;canvas.height=height*ratio;
  const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);
  ctx.font='11px system-ui';ctx.fillStyle='#425967';
  const left=39,right=width-11,top=8,bottom=height-30;
  const x=a=>left+(a-x0)*(right-left)/(x1-x0), y=a=>bottom-(a-min)*(bottom-top)/(max-min);
  for(let i=0;i<=4;i++) {
    const v=min+(max-min)*i/4,t=x0+(x1-x0)*i/4;
    ctx.strokeStyle='#dce5ec';ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke();
    ctx.fillText(v.toFixed(0),4,y(v)+3);ctx.fillText(t.toFixed(0),x(t)-8,bottom+15);
  }
  ctx.fillText('s',right-4,height-3);
  function line(rows,k,color,dashes=false) {
    if(!rows)return;
    ctx.save();ctx.beginPath();ctx.rect(left,top,right-left,bottom-top);ctx.clip();
    ctx.strokeStyle=color;ctx.lineWidth=1.7;ctx.setLineDash(dashes?[4,3]:[]);
    ctx.beginPath();let started=false;
    for(const row of rows) {
      const py=y(convert(row[k])),px=x(row.t_s);
      if(started)ctx.lineTo(px,py);else {ctx.moveTo(px,py);started=true;}
    }
    ctx.stroke();ctx.restore();
  }
  line(previous,key,'#bb632e');line(current,target,'#626970',true);line(current,key,'#137ca1');
}
function render() {
  draw('temperature','head_heater_k','head_set_k',{x0:0,x1:520,min:20,max:180,convert:k=>k-273.15});
  draw('stagePlot','stage_surface_k','stage_set_k',{x0:0,x1:520,min:20,max:100,convert:k=>k-273.15});
  draw('forcePlot','force_contact_n','force_set_n',{x0:439,x1:505,min:0,max:20,convert:n=>n});
}
window.addEventListener('resize',render);render();
form.elements.mode.addEventListener('change',()=>{
  form.elements.comp.disabled=form.elements.mode.value==='open_loop';
  if(form.elements.comp.disabled)form.elements.comp.checked=false;
});
form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=form.querySelector('button'), v=new FormData(form), n=key=>Number(v.get(key));
  button.disabled=true;status.textContent='응답을 계산하는 중입니다.';
  try {
    const parameters=structuredClone(defaults), {control,plant}=parameters;
    for(const loop of ['head','stage','force']) for(const gain of ['kp','ki','kd']) control[loop+'_pid'][gain]=n(loop+'_'+gain);
    control.approach_speed_m_s=n('speed')*1e-6;control.temperature_ramp_k_s=n('ramp');
    for(const key of ['head_sensor','stage_sensor','force_sensor']) plant[key].delay_s+=n('delay');
    const mode=v.get('comp')?'closed_loop_comp':v.get('mode');
    const machine=createMachine({hardware,specimenParameters,scenario,parameters,mode});
    const rows=[machine.snapshot()];
    let phase='IDLE';
    for(let i=0;i<52000;i++) {
      const t=i*machine.dt;
      const action=phase==='IDLE'?'start':phase==='PICKUP'?'pick':phase==='ALIGN'&&t>=440?'approach':phase==='PREPARE'?'hold':undefined;
      const row=machine.step({action,run_id:'control-lab',head_heat_draw_w:t>=335&&t<505?n('draw'):0});
      if(i%20===0||phase!==row.phase||(t>=440&&t<450))rows.push(row);
      phase=row.phase;
      if(i%1000===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    previous=current;current=rows;render();
    const result=machine.result(), last=rows.at(-1);
    status.textContent='계산 완료 · '+last.phase+(last.active_fault_code?' · '+last.active_fault_code:'');
    resultText.textContent=result?.peak_joint_k
      ? 'HOLD 접합부 최고 '+(result.peak_joint_k-273.15).toFixed(1)+' °C · 솔더 높이 '+(result.final_height_m*1e6).toFixed(2)+' µm · '+(result.reasons.map(code=>riskLabels[code]??code).join(', ')||'교육용 형상 후보')
      : 'HOLD 종료 데이터가 아직 없습니다.';
  } catch(error) {status.textContent=error.message;}
  finally {button.disabled=false;}
});
