"""Check revised file:// navigation and cancel/restart at a narrow desktop size."""
from pathlib import Path
import sys,json
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[2]
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=str(Path(sys.argv[1]).resolve()),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':900,'height':760});p.route('http*://**/*',lambda r:r.abort());p.goto((root/'simulator/dist/v5/TC_Bonder_Simulator_v5_0_Revised.html').as_uri());expect(p.locator('#loading')).to_have_count(0)
 for n in ('Learn','Control Lab','Process Window','Troubleshooting'):
  btn=p.get_by_role('button',name=n,exact=True);btn.click();box=btn.bounding_box();assert 0<=box['x']<900 and box['x']+box['width']<=900
  print(n,'document/viewport width',p.evaluate('[document.documentElement.scrollWidth,innerWidth]'),flush=True)
 p.get_by_role('button',name='Process Window',exact=True).click();p.locator('input[name=count]').fill('9');p.get_by_role('button',name='스윕 실행',exact=True).click();p.get_by_role('button',name='스윕 취소',exact=True).click();expect(p.get_by_text('취소 ·',exact=False)).to_be_visible()
 p.locator('input[name=count]').fill('2');p.get_by_role('button',name='스윕 실행',exact=True).click();expect(p.locator('.v5-map button:enabled')).to_have_count(4,timeout=90000)
 print('PASS offline mode navigation at 900×760, Worker cancel and restart',b.version)
 b.close()
