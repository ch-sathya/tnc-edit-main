"""Run against a feature-enabled isolated build, without real installations."""
import runpy
from pathlib import Path

# Use the standard browser fixtures without running the whole route suite.
fixtures = runpy.run_path(str(Path(__file__).with_name("check-routes.py")))
BASE = fixtures["BASE"]
actions = []
allowed = True
room='12345678-1234-4321-9876-123456789012'


def github(route):
    params = route.request.post_data_json
    action = params["action"]
    if params.get('room'):
        assert params['room']==room
        if action=='access':
            return route.fulfill(json={'verified':True}) if allowed else route.fulfill(status=403,json={'error':'Membership revoked'})
        if action in ('invite','revoke'):
            assert params['repo']=='1' and params['member']=='member'
            return route.fulfill(json={'updated':True})
        if action=='list':
            return route.fulfill(json={'repos':[dict(id=1,full_name='fixture/sample',default_branch='main',private=True)],'members':[dict(id='member',name='Taylor',invited=[])]})
    actions.append(action)
    if action == "list" and "cursor" in params:
        assert params["cursor"] == "1:1:1"
        return route.fulfill(json={"repos":[{"id":2,"full_name":"fixture/other","default_branch":"main","private":False}]})
    if action == "branches" and "page" in params:
        assert params["page"] == "2"
        return route.fulfill(json={"branches":[{"name":"second","head":"two"}]})
    if action == "commit":
        assert params["text"] == "const value = 2;"
        assert params["branch"] == "tnc/feature"
    if action == "pull":
        assert params["head"] == "updated"
    return route.fulfill(json={
        "issues":{"items":[{"id":9,"url":"https://github.com/fixture/sample/issues/9","title":"Example issue","status":"Issue"}]},
        "runs":{"items":[{"id":42,"url":"https://github.com/fixture/sample/actions/runs/42","title":"Build sample","status":"success"}]},
        "list": {"nextCursor":"1:1:1","repos": [{"id": 1, "full_name": "fixture/sample", "default_branch": "main", "private": True}]},
        "branches": {"nextPage":"2","branches": [{"name": "main", "head": "original"}]},
        "tree": {"files": ["src/demo.ts"]},
        "branch": {"name": "tnc/feature"},
        "read": {"text": "const value = 1;"},
        "commit": {"head": "updated"},
        "pull": {"url": "https://github.com/fixture/sample/pull/1"},
        "disconnect": {"connected": False},
    }[action])


with fixtures['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=fixtures['shutil'].which('chromium') or fixtures['shutil'].which('google-chrome'))
    page = browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(12000)
    page.route('**/*', fixtures['respond'])
    page.route('**/functions/v1/github-workspace', github)
    page.route_web_socket('**/*', lambda socket: None)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack or str(e)))
    page.goto(BASE + '/github')
    page.locator('input[type=email]').first.fill(fixtures['USER']['email'])
    page.locator('input[type=password]').first.fill('MockOnly123')
    page.locator('button[type=submit]').first.click()
    page.wait_for_url(BASE + '/github')
    page.get_by_label('Repository', exact=True).select_option('1')
    page.get_by_label('New branch name').fill('feature')
    def click(label):
        page.get_by_role('button', name=label, exact=True).click()
    click('Load more repositories')
    page.get_by_role('option',name='fixture/other').wait_for(state='attached')
    click('Load more branches')
    page.get_by_role('option',name='second').wait_for(state='attached')
    click('Issues and PRs')
    page.get_by_role('link',name='Example issue',exact=False).wait_for()
    click('Workflow runs')
    page.get_by_role('link',name='Build sample',exact=False).wait_for()
    click('Hide activity')
    click('Create branch')
    fixtures['expect'](page.get_by_label('Branch', exact=True)).to_have_value('tnc/feature')
    click('src/demo.ts')
    page.locator('.monaco-editor .view-lines').first.click()
    page.keyboard.press('Control+a')
    page.keyboard.insert_text('const value = 2;')
    page.get_by_text('src/demo.ts · Unsaved').wait_for()
    click('Review diff')
    # Wait for the computed change before committing and disposing the diff editor.
    diff = page.locator('.monaco-diff-editor').first
    diff.locator('.char-insert, .line-insert').first.wait_for(state='attached')
    fixtures['expect'](diff.locator('.modified .view-lines:not(.line-delete)')).to_contain_text('const value = 2;')
    page.get_by_label('Commit message').fill('Update demo')
    click('Commit and push')
    page.get_by_text('Pushed updated').wait_for()
    page.get_by_label('Pull request title').fill('Review change')
    click('Open pull request')
    page.get_by_role('link', name='View pull request').wait_for()
    click('Disconnect')
    page.get_by_text('GitHub disconnected.').wait_for()
    assert not errors, errors
    assert actions == ['list', 'branches', 'tree', 'list', 'branches', 'issues', 'runs', 'branch', 'read', 'commit', 'pull', 'disconnect'], actions
    page.goto(BASE+'/github?room='+room)
    page.get_by_label('Repository',exact=True).select_option('1')
    page.get_by_text('Manage repository invitations',exact=False).click()
    click('Invite member')
    click('Revoke access')
    page.get_by_text('Invitation revoked.',exact=True).wait_for()
    page.get_by_label('New branch name').fill('feature')
    click('Create branch')
    fixtures['expect'](page.get_by_label('Branch', exact=True)).to_have_value('tnc/feature')
    click('src/demo.ts')
    page.locator('.monaco-editor .view-lines').first.click()
    page.keyboard.press('Control+a')
    page.keyboard.insert_text('const draft = 42;')
    page.get_by_text('src/demo.ts · Unsaved').wait_for()
    allowed=False
    page.evaluate("window.dispatchEvent(new Event('visibilitychange'))")
    page.get_by_role('button',name='Retry verification').wait_for()
    assert not page.get_by_text('src/demo.ts',exact=True).count()
    allowed=True
    click('Retry verification')
    page.get_by_text('src/demo.ts · Unsaved').wait_for()
    fixtures['expect'](page.locator('.monaco-editor .view-lines').first).to_contain_text('const draft = 42;')
    assert not errors, errors
    print('GitHub workspace, activity, pagination and private room invitations passed with isolated fixtures')
    browser.close()
