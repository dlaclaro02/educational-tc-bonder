from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser(description='Re-run v4.7 offline browser regression')
parser.add_argument('--chromium',type=Path)
args=parser.parse_args()
page_url=(Path(__file__).resolve().parents[2]/'simulator/dist/index.html').as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=str(args.chromium.resolve()) if args.chromium else None,headless=True,args=['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    p = browser.new_page(viewport={'width':1280,'height':800})
    exceptions=[]
    p.on('pageerror',lambda e:exceptions.append(str(e)))
    p.route("http*://**/*", lambda route: route.abort())
    p.goto(page_url,wait_until='domcontentloaded')
    p.wait_for_function("typeof machine !== 'undefined' && machine && microRenderer && thermalSim",timeout=25000)
    assert p.locator('#world canvas').count()==1 and p.locator('#micro-canvas').is_visible()
    print('boot, two WebGL views, thermal preview OK')
    outcome=p.evaluate("""() => {
      const states=[state.step];
      const advance=()=>{if(!state.autoAdvanceTime)throw Error('missing pending transition');state.autoAdvanceTime=1;tickLogic(0);states.push(state.step);};
      el('btn-hmi').click();el('vac-on').click();advance();
      el('vision-on').click();
      for(let i=0;i<4;i++)document.querySelector('[data-jog="x-"]').click();
      for(let i=0;i<3;i++)document.querySelector('[data-jog="y+"]').click();
      for(let i=0;i<2;i++)document.querySelector('[data-jog="t-"]').click();
      advance();
      for(let i=0;i<7;i++)el('z-down').click();
      advance();
      el('z-down').click();
      for(let i=0;i<100&&state.approachActive;i++)tickLogic(.05);
      advance();
      el('apply-recipe').click();states.push(state.step);
      el('hold-start').click();
      tickLogic(.05);
      routeAction('estop');const t=state.holdElapsed;
      tickLogic(.05);
      if(!state.paused||state.holdElapsed!==t)throw Error('pause failed');
      routeAction('estop');
      if(state.paused)throw Error('resume failed');
      for(let i=0;i<500&&state.holdRunning;i++)tickLogic(.05);
      states.push(state.step);
      const frozen=state.frozenSolderShape?.hUm, risk=state.defectResult?.status;
      const modal = !el('defect-modal').classList.contains('hidden');
      el('defect-alert-close').click();
      el('cool-start').click();
      for(let i=0;i<120&&state.cooling;i++)tickLogic(.05);
      states.push(state.step);
      const postCool=state.frozenSolderShape?.hUm;
      el('vac-off').click();
      for(let i=0;i<4;i++)el('z-up').click();
      const complete=state.done;
      el('btn-reset').click();
      return {states, frozen,risk,modal,postCool,complete,reset:state.step,paused:state.paused};
    }""")
    assert outcome['states']==list(range(8)) and abs(outcome['frozen']-21.600766)<0.002 and outcome['frozen']==outcome['postCool'] and outcome['modal'] and outcome['risk']=='candidate' and outcome['complete'] and outcome['reset']==0 and not outcome['paused']
    assert not exceptions, exceptions
    print(outcome)
    browser.close()
