"""Exercise the new plant option and validate real Worker/3D exports offline."""
import argparse
import csv
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
p=argparse.ArgumentParser()
p.add_argument('--chromium',type=Path,required=True)
a=p.parse_args()
root=Path(__file__).resolve().parents[2]
html=root/'simulator/dist/v5/TC_Bonder_Simulator_v5_0_Revised.html'
selection=json.loads((Path(__file__).parent/'recipe_selection.json').read_text())['selected']
with sync_playwright() as pl:
    browser=pl.chromium.launch(executable_path=str(a.chromium.resolve()),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.route('http*://**/*',lambda route:route.abort())
    page.goto(html.as_uri())
    expect(page.locator('#world canvas')).to_have_count(1,timeout=14000)
    page.get_by_role('button',name='Control Lab',exact=True).click()
    page.locator('select[name=profile]').select_option('candidate')
    for key in ('head','stage','force','hold','warmup'):
        assert float(page.locator(f'input[name={key}]').input_value())==selection[key]
    page.get_by_role('button',name='실행',exact=True).click()
    expect(page.locator('.v5-charts canvas')).to_have_count(6,timeout=90000)
    with page.expect_download() as pending:
        page.get_by_role('button',name='Run JSON',exact=True).click()
    result=json.loads(Path(pending.value.path()).read_text())
    assert result['manifest']['hardware_profile_id']=='candidate' and result['result']['risk_class']=='candidate',result['result']
    page.get_by_role('button',name='Process Window',exact=True).click()
    page.locator('select[name=profile]').select_option('candidate')
    page.locator('input[name=count]').fill('2')
    page.locator('input[name=ymin]').fill(str(selection['force']))
    page.get_by_role('button',name='스윕 실행',exact=True).click()
    expect(page.locator('.v5-map button:enabled')).to_have_count(4,timeout=90000)
    with page.expect_download() as pending:
        page.get_by_role('button',name='Sweep CSV',exact=True).click()
    rows=list(csv.DictReader(Path(pending.value.path()).open()))
    cell=next(r for r in rows if float(r['head'])==selection['head'] and float(r['force'])==selection['force'])
    assert cell['risk_class']=='candidate'
    assert abs(float(cell['peak_joint_k'])-result['result']['peak_joint_k'])<1e-9
    assert not errors,errors
    print('PASS Chromium',browser.version,'offline candidate profile, Control JSON and matched Worker cell')
    browser.close()
