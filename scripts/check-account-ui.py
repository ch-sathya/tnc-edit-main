"""Isolated MFA and preference backup flows with synthetic accounts only."""
import base64
import json
import runpy
import time
from pathlib import Path
from urllib.parse import urlparse
f=runpy.run_path(str(Path(__file__).with_name("check-routes.py")))
base=f['BASE']
factors=[]
copies=[]
def session(level):
    def part(data):
        return base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip('=')
    token='.'.join([part({'alg':'HS256'}),part({'aal':level,'sub':f['OWNER'],'exp':int(time.time())+3600}),part('fixture')])
    return dict(access_token=token,token_type='bearer',expires_in=3600,refresh_token='fixture',
                user=dict(f['USER'],factors=factors))
def fixture(route):
    req=route.request
    path=urlparse(req.url).path
    if path=='/auth/v1/token':
        return route.fulfill(json=session('aal1'))
    if path=='/auth/v1/user':
        return route.fulfill(json=dict(f['USER'],factors=factors))
    if path=='/auth/v1/factors':
        factors.append(dict(id='fixture',factor_type='totp',status='unverified'))
        return route.fulfill(json=dict(id='fixture',type='totp',totp=dict(secret='fixture',qr_code='<svg xmlns="http://www.w3.org/2000/svg"/>')))
    if path.endswith('/fixture/challenge'):
        return route.fulfill(json=dict(id='challenge'))
    if path.endswith('/fixture/verify'):
        if req.post_data_json['code']!='123456':
            return route.fulfill(status=422,json=dict(message='Invalid code'))
        factors[0]['status']='verified'
        return route.fulfill(json=session('aal2'))
    if path=='/auth/v1/factors/fixture' and req.method=='DELETE':
        factors.clear()
        return route.fulfill(json={'id':'fixture'})
    if path=='/rest/v1/feed_backups':
        if req.method=='POST':
            copies.append(dict(req.post_data_json,revision='one',saved_at='2026-01-01T00:00:00Z'))
            return route.fulfill(status=201)
        if req.method=='DELETE':
            return route.fulfill(json=copies.pop())
        return route.fulfill(json=copies)
    return f['respond'](route)
with f['sync_playwright']() as pw:
    browser=pw.chromium.launch(executable_path=f['shutil'].which('chromium') or f['shutil'].which('google-chrome'))
    def login():
        page=browser.new_page(reduced_motion='reduce',viewport={'width':375,'height':812})
        page.set_default_timeout(10000)
        page.route('**/*',fixture)
        page.route_web_socket('**/*',lambda socket:None)
        page.goto(base+'/auth?redirect=%2Fsettings')
        page.locator('input[type=email]').first.fill(f['USER']['email'])
        page.locator('input[type=password]').first.fill('MockOnly123')
        page.locator('button[type=submit]').first.click()
        return page
    def press(name):
        page.get_by_role('button',name=name,exact=True).click()
    def code(number='123456',label='Verify code'):
        page.get_by_label('Authenticator code',exact=True).fill(number)
        press(label)
    page=login()
    press('Set up authenticator')
    code()
    page.get_by_text('Authenticator 1 · Verified').wait_for()
    page.goto(base+'/settings?tab=appearance')
    press('Back up now')
    page.get_by_role('button',name='Restore backup').wait_for()
    assert 'history' not in copies[0]['preferences']
    page.close()
    page=login()
    page.get_by_text('Verify your sign-in').wait_for()
    code('000000')
    page.get_by_text('Could not verify.',exact=False).wait_for()
    assert page.get_by_text('Account Information').count()==0
    code()
    press('Remove authenticator')
    code(label='Verify and remove')
    page.get_by_role('button',name='Set up authenticator').wait_for()
    page.goto(base+'/settings?tab=appearance')
    press('Restore backup')
    press('Apply preferences')
    page.on('dialog',lambda dialog:dialog.accept())
    press('Delete backup')
    page.get_by_text('No account backup yet').wait_for()
    assert not factors and not copies
    print('Enrollment, rejected challenge, verified return, removal and private backup passed')
    browser.close()
