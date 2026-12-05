// Executed after the v4.7 declarations and before its DOMContentLoaded handler.
{
 const v47={tick:tickLogic,vacOn:turnVacuumOn,vacOff:turnVacuumOff,zJog,apply:applyReference,
   reset:resetAll,action:routeAction,hmi:renderHMI,enter:enterStep,chart:drawThermalChart};
 document.body.classList.add('v5-live');
 const ui=TCB5.launch();
 let run=null, settings=TCB5.defaults, automatic=false, stopped=false, motion=false, budget=0;
 function setTargets(s){
   settings=s;
   state.headTarget=s.head;state.stageTarget=s.stage;state.forceTarget=s.force;state.bondTime=s.hold;state.vZ=s.speed/1000;
   for(const [key,id] of [['head','head-slider'],['stage','stage-slider'],['force','force-slider'],['hold','time-slider']]) {
     const limits=TCB5.limits[s.profile][key];
     el(id).min=limits[0];el(id).max=limits[1];el(id).step=key==='force'?'0.1':'1';
   }
   updateUI();
 }
 function make(){
   run=TCB5.make({...settings,warmup:automatic?settings.warmup:0},ui.id());
   stopped=false;motion=false;budget=0;ui.active(run);
 }
 function paintRow(){
   if(!run)return;
   const row=run.row;
   state.paused=TCB5.isFault(row)||row.phase==='RECOVERY';
   state.temperature=TCB5.celsius(row.joint_k??row.stage_surface_k);
   state.headActual=TCB5.celsius(row.head_heater_k);state.stageActual=TCB5.celsius(row.stage_surface_k);
   state.liquidFraction=row.liquid_fraction??0;state.force=row.force_contact_n;
   state.holdElapsed=row.hold_elapsed_s;state.thermalCurrentTime=row.hold_elapsed_s;
   if(state.step>=3)state.gap=row.gap_m*1000;
   if(automatic||state.step>=3)state.vacuum=row.vacuum_command;
   if(machine?.estop)machine.estop.material.color.setHex(state.paused?0x840d17:0xd83d42);
   ui.status(row);
 }
 function step(cmd){run.step(cmd);paintRow();}
 function shape(row) {
   if(!row?.solder_h_m)return null;
   return {hUm:row.solder_h_m*1e6,diamUm:row.solder_dmax_m*1e6,reductionPct:(1-row.solder_h_m/30e-6)*100};
 }
 function projectedRisk(r){
   if(!r?.risk_class||r.risk_class==='not_evaluated')return null;
   return {status:r.risk_class.replace('bonding_risk','bonding-risk').replace('squeeze_out','squeeze'),
     label:TCB5.riskLabel(r.risk_class),level:r.risk_class==='candidate'?'ok':'warning',
     hUm:r.final_height_m*1e6,diameterMaxUm:r.max_diameter_final_m*1e6,reductionPct:r.compression*100,
     clearanceUm:r.clearance_final_m*1e6,peakJointC:TCB5.celsius(r.peak_joint_k),fullMeltS:r.first_full_melt_s,
     moltenDwellS:r.molten_time_s,peakBeta:r.peak_liquid_fraction,recipe:{head:settings.head,stage:settings.stage,force:settings.force,time:settings.hold},
     reasons:r.reasons.map(code=>({code,title:TCB5.riskLabel(code),description:TCB5.riskLabel(code),kind:
       code==='bridging'?'bridging':code==='squeeze'?'squeeze':code==='borderline_compression'?'borderline':'failure'}))};
 }
 // The v4.7 advance helper retains UI choreography and frozen Micro geometry.
 // Replace its two physics hooks; v4.7 calculations do not drive the v5 view.
 refreshThermalCalculation=()=>{thermalSim=null;physicalSim=null;state.defectPreview=null;
   if(microscope&&!microscope.refGroup)rebuildComparisonOverlay();
 };
 updateThermalState=paintRow;
 currentPhysicalShape=()=>shape(run?.row);
 setSolderSurfaceGeometry=(bump,hUm)=>{
   const bulge=(run?.row.bulge_m??0)*1e6;
   if(Math.abs((bump.renderHUm??Infinity)-hUm)<.025&&Math.abs((bump.renderBulge??Infinity)-bulge)<.025)return;
   const unit=P.visual.umToMicroWorld;
   const points=Array.from({length:29},(_,i)=>new THREE.Vector2(
     (37.5+bulge*Math.sin(Math.PI*i/28))*unit,hUm*(i/28-.5)*unit));
   bump.solder.geometry?.dispose();
   bump.solder.geometry=new THREE.LatheGeometry(points,40);
   bump.solder.scale.set(1,1,1);bump.renderHUm=hUm;bump.renderBulge=bulge;
 };
 drawThermalChart=()=>ui.smallChart(el('thermal-chart'),run?.samples);
 enterStep=next=>{
   if(next===6)state.defectPreview=projectedRisk(run?.summary());
   v47.enter(next);
 };
 renderHMI=()=>{
   v47.hmi();
   const row=run?.row,r=run?.summary(),current=shape(row);
   const fmt=(v,scale=1,digits=2)=>Number.isFinite(v)?(v*scale).toFixed(digits):'—';
   el('recipe-feedback').textContent=settings.profile==='plant'
      ?'WP02 장비 열 모델 · Heater/Chuck 센서와 Joint 계산값 구분'
      :settings.profile==='candidate'?'CuCrZr 툴 · 150 W 후보 장비 열 모델 · 가상 시험'
      :settings.profile==='reference'?'Reference 경계 재생 · 320/100°C, 10 N, 20 s · 가상 장비 센서와 별도'
      :'시편 지정 온도 경계 · 장비 과도응답은 별도 채널';
   el('overshoot-est').textContent=fmt(r?.approach_peak_n)+' N · 관측된 모델 접근 피크';
   el('melt-onset').textContent=fmt(r?.melt_onset_s)+' s';
   el('melt-full').textContent=fmt(r?.first_full_melt_s)+' s';
   el('peak-joint-prediction').textContent=fmt(TCB5.celsius(r?.peak_joint_k),1,1)+' °C';
   el('physical-final-h').textContent=fmt(r?.final_height_m,1e6)+' µm';
   el('physical-final-d').textContent=fmt(r?.compression,100,1)+'%';
   el('physical-final-w').textContent=fmt(r?.max_diameter_final_m,1e6)+' µm';
   el('physical-current-h').textContent=fmt(current?.hUm??30)+' µm';
   el('physical-eq').textContent='WP03 부피 보존 형상';
   el('physical-flow-time').textContent=fmt(r?.molten_time_s)+' s (완전 용융)';
   el('physical-reference-diff').textContent='Reference 최종 높이 '+ui.referenceHeight().toFixed(2)+' µm';
   el('physical-sensitivity').textContent='Process Window에서 독립 변수 및 수치 결과를 비교하세요.';
   el('physical-uncertainty').textContent='대응 범프 배열과 하중 분담률은 가상 시편 설정입니다.';
   if(automatic) for(const id of ['vac-on','vac-off','vision-on','z-down','z-up','apply-recipe','load-reference','cool-start','hold-start'])
     el(id).disabled=true;
 };
 function reset(s=TCB5.defaults){
   if(run && !['COMPLETE','IDLE'].includes(run.row.phase)) {
     ui.message('진행 중인 Run은 E-STOP → ACK → Recover → Reset으로 종료하세요.');
     return false;
   }
   run=null;automatic=false;stopped=false;motion=false;v47.reset();
   state.temperature=state.headActual=state.stageActual=25;setTargets({...s});
   ui.status({phase:'IDLE'});return true;
 }
 resetAll=()=>reset();
 turnVacuumOn=()=>{
   if(state.step!==0||state.paused||automatic)return;
   if(!run){make();run.start();}
   step({action:'pick'});
   if(run.row.phase==='ALIGN') {
     state.vacuum=false;
     v47.vacOn();
   }
 };
 turnVacuumOff=()=>{
   if(state.step!==7||state.paused||automatic)return;
   v47.vacOff(); // The original Vacuum OFF arms the simulated RELEASE.
 };
 zJog=dir=>{
   if(!run||automatic||state.paused)return;
   if(state.step===3&&dir<0){
     if(run.row.phase==='ALIGN'){
       run.configure({speed:state.vZ*1000});
       step({action:'approach',align_x_m:state.x*1e-6,align_y_m:state.y*1e-6,align_theta_rad:state.t*Math.PI/180});
     }
     motion=!motion;state.approachActive=motion;updateUI();return;
   }
   if(state.step===7&&dir>0&&state.released){
     motion=true;step({action:'release'});return;
   }
   v47.zJog(dir);
 };
 setRecipe=(key,value)=>{
   if(state.step!==4||state.paused)return;
   const name=key==='time'?'hold':key;
   settings={...settings,[name]:value};state.recipeApplied=false;setTargets(settings);
 };
 applyReference=()=>{
   if(state.step!==4||state.paused||automatic)return;
   try{run.configure(settings);v47.apply();}catch(error){ui.message(error.message);}
 };
 loadReference=()=>{
   if(state.step!==4||state.paused)return;
   try{setTargets(run.loadReference());state.recipeApplied=false;
     announce('Reference Recipe 불러옴','320/100°C 지정 시편 경계 · 10 N · 20 s. APPLY 후 HOLD를 시작하세요.');
   }catch(error){ui.message(error.message);}
 };
 startHold=()=>{
   if(state.step!==5||state.paused||state.holdRunning||automatic)return;
   step({action:'hold'});
   state.holdRunning=run.row.phase==='HOLD';
   if(state.holdRunning)announce('HOLD 시작','장비 제어와 WP03 시편 결과를 동시에 관찰하세요.');
 };
 startCool=()=>{
   if(state.step!==6||state.paused||automatic)return;
   state.cooling=true;updateUI();
 };
 routeAction=action=>action==='estop'?estop():v47.action(action);
 function estop(){
   if(!run){make();run.start();}
   stopped=true;step({estop:true});hideDefectModal();updateUI();
 }
 function draw(){
   if(!run)return;
   const phase=run.row.phase;
   if(TCB5.isFault(run.row)||phase==='RECOVERY')return;
   if(phase==='PREPARE'&&state.step===3){motion=false;state.approachActive=false;enterStep(4);}
   if(phase==='COOL'&&state.step===5){state.holdRunning=false;enterStep(6);}
   if(phase==='RELEASE'&&state.step===6){state.cooling=false;enterStep(7);}
   if(phase==='COMPLETE'&&!state.done){
     state.vacuum=false;state.released=true;automatic=false;finishLearn();ui.finished(run);
   }
 }
 tickLogic=dt=>{
   if(state.done)return;
   if(!automatic&&!state.paused&&state.autoAdvanceTime&&performance.now()>=state.autoAdvanceTime&&state.step<3) {
     const next=state.step+1;state.autoAdvanceTime=0;enterStep(next);
   }
   if(!run)return;
   const phase=run.row.phase;
   if(phase==='ALIGN'&&!automatic)return;
   if(phase==='PREPARE'&&!automatic)return;
   if(phase==='APPROACH'&&!motion&&!automatic)return;
   if(phase==='COOL'&&!state.cooling&&!automatic)return;
   if(phase==='RELEASE'&&!motion&&!automatic)return;
   if(phase==='IDLE'||phase==='COMPLETE')return;
   if(!automatic&&state.step<3&&!state.paused)return;
   const speed=automatic?ui.replaySpeed():ui.manualSpeed()??(state.demoFast?40:1);
   budget=Math.min(1400,budget+dt*speed/run.dt);
   const count=Math.floor(budget);budget-=count;
   for(let i=0;i<count;i++){
     const before=run.row.phase;
     if(automatic&&!stopped)run.auto();else run.step({estop:stopped});
     if(run.row.phase!==before) {
       paintRow();
       if(automatic&&!state.paused) {
         const index={PICKUP:0,ALIGN:1,APPROACH:3,CONTACT:3,PREPARE:4,HOLD:5,COOL:6,RELEASE:7,COMPLETE:7}[run.row.phase];
         if(index!==undefined)while(state.step<index)enterStep(state.step+1);
         if(run.row.phase==='COOL'){state.cooling=true;hideDefectModal();}
       }
       draw();break;
     }
   }
   paintRow();draw();
 };
 ui.connect({
   estop, ack(){stopped=false;run?.acknowledge();if(run)ui.status(run.row);},
   recover(){if(run){run.recover();paintRow();}},
   reset(){if(run?.row.phase==='RECOVERY'){run.reset();paintRow();}return reset();},
   manual(s){return reset(s);},
   replay(s){
     if(!reset(s))return false;
     automatic=true;make();run.auto();paintRow();return true;
   },
   get run(){return run;}
 });
 // Preserve original comparison outline with a height computed by the shared reference engine.
 referencePhysicalSim={final:{hUm:ui.referenceHeight()}};
 const baseGuide=updateGuide;
 updateGuide=()=>{
   baseGuide();
   if(state.step===5)speak('START HOLD를 누르세요.','히터·척, 툴 표면, 접합부 및 접촉력은 모델의 서로 다른 채널입니다.');
   if(state.step===4)speak('레시피를 적용하세요.','Head/Stage는 Heater/Chuck 설정입니다. Reference 재생의 시편 경계는 가상 장비 온도와 별개입니다.');
   if(state.step===6)speak('START COOL로 냉각을 시작하세요.','히터가 꺼지고 툴·척 및 접촉력이 릴리스 기준에 도달해야 다음 단계로 진행합니다.');
 };
 state.temperature=state.headActual=state.stageActual=25;
 setTargets({...settings});
}
