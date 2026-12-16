"""Isolated browser checks. Run against the local preview with Python Playwright."""
import os
import re
import shutil
import time
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

BASE = 'http://127.0.0.1:' + str(int(os.getenv('PREVIEW_PORT', '3000')))
OWNER = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
USER = dict(id=OWNER, email='test@example.invalid', role='authenticated',
            user_metadata={}, app_metadata={})
PROFILE = dict(user_id=OWNER, username='tester', display_name='Test Member',
               is_username_set=True, is_public=True, skills=[])
ROUTES = re.findall(r'<Route path="([^"]+)"', Path('src/App.tsx').read_text())
TABS = {'/settings': ['account', 'notifications', 'privacy', 'appearance'],
        '/connections': ['connections', 'requests', 'sent', 'discover'],
        '/portfolio': ['projects', 'connections'],
        '/notifications': ['all', 'unread']}


def respond(route):
    request = route.request
    if request.url.startswith(BASE + '/'):
        return route.continue_()
    path = urlparse(request.url).path
    if path == '/auth/v1/token':
        return route.fulfill(json=dict(access_token='unit.test.token', token_type='bearer',
                                       expires_in=3600, expires_at=int(time.time()) + 3600,
                                       refresh_token='mock', user=USER))
    if path == '/auth/v1/user':
        return route.fulfill(json=USER)
    if path.startswith('/rest/v1/'):
        rows = [PROFILE] if path.endswith('/profiles') else []
        if 'vnd.pgrst.object' in request.headers.get('accept', ''):
            if not rows:
                return route.fulfill(status=406, json={'code': 'PGRST116', 'details': '0 rows'})
            return route.fulfill(json=rows[0])
        return route.fulfill(json=rows)
    return route.abort()


def account_emails(page):
    calls = []

    def deliver(route):
        req = route.request
        endpoint = urlparse(req.url)
        assert req.method == 'POST' and req.post_data_json['email'] == USER['email']
        calls.append(endpoint.path)
        target = parse_qs(endpoint.query)['redirect_to'][0]
        if endpoint.path == '/auth/v1/signup':
            assert target == BASE + '/auth?redirect=%2Fprojects'
            assert req.post_data_json['password'] == 'MockOnly123'
            return route.fulfill(json=USER)
        assert target == BASE + '/reset-password'
        if calls.count('/auth/v1/recover') == 1:
            return route.fulfill(status=429, json={'message': 'internal fixture details'})
        return route.fulfill(json={})

    page.route('**/auth/v1/signup*', deliver)
    page.route('**/auth/v1/recover*', deliver)
    page.goto(BASE + '/auth?mode=signup&redirect=%2Fprojects')
    page.locator('input[type=email]').fill(USER['email'])
    page.locator('#password').fill('weak')
    submit = page.locator('button[type=submit]')
    expect(submit).to_be_disabled()
    page.locator('#password').fill('MockOnly123')
    page.locator('#confirmPassword').fill('MockOnly123')
    submit.click()
    page.get_by_text('Account created!', exact=True).first.wait_for()
    page.goto(BASE + '/auth')
    page.get_by_role('button', name='Forgot password?').click()
    page.locator('input[type=email]').fill(USER['email'])
    submit.click()
    page.get_by_text('Could not send the reset email.', exact=False).first.wait_for()
    assert 'internal fixture details' not in page.locator('body').inner_text()
    submit.click()
    page.get_by_text('Check your email', exact=False).first.wait_for()
    assert calls == ['/auth/v1/signup', '/auth/v1/recover', '/auth/v1/recover']
    page.unroute('**/auth/v1/signup*')
    page.unroute('**/auth/v1/recover*')
    print('Signup, email destinations and reset retry passed', flush=True)


def login(page):
    page.goto(BASE + '/settings?tab=privacy&source=qa#details')
    page.locator('input[type=email]').first.fill(USER['email'])
    page.locator('input[type=password]').first.fill('MockOnly123')
    page.locator('button[type=submit]').first.click()
    page.wait_for_url(BASE + '/settings?tab=privacy&source=qa#details')
    expect(page.get_by_role('tab', name='Privacy')).to_have_attribute('aria-selected', 'true')
    page.get_by_role('tab', name='Appearance').click()
    assert parse_qs(urlparse(page.url).query) == {'tab': ['appearance'], 'source': ['qa']}
    assert page.url.endswith('#details')
    page.get_by_role('button', name='Light', exact=True).click()
    expect(page.locator('html')).to_have_class('light')
    page.get_by_role('button', name='Dark', exact=True).click()
    expect(page.locator('html')).to_have_class('dark')
    page.go_back()
    expect(page.get_by_role('tab', name='Privacy')).to_have_attribute('aria-selected', 'true')


def release_flows(page):
    story = dict(id='story', title='First edition', content='Synthetic article body',
                 category='tech', source='Fixture', source_url='https://example.invalid/story',
                 created_at='2026-01-01T00:00:00Z', tags=[])
    def published(route):
        params = parse_qs(urlparse(route.request.url).query)
        assert params['published'] == ['eq.true']
        if 'id' in params:
            assert params['id'] == ['eq.story']
        return route.fulfill(json=[story], headers={'Content-Range': '0-0/1'})
    page.route('**/rest/v1/news?*', published)
    page.set_viewport_size({'width': 375, 'height': 810})
    page.goto(BASE + '/news')
    page.get_by_text('First edition', exact=True).wait_for()
    story['title'] = 'Updated edition'
    page.get_by_role('button', name='Refresh news articles').click()
    page.get_by_text('Updated edition', exact=True).wait_for()
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    page.get_by_role('article').first.press('Enter')
    page.wait_for_url(BASE + '/news/story')
    page.get_by_role('heading', name='Updated edition').wait_for()
    page.unroute('**/rest/v1/news?*')
    for width in [375, 1280]:
        page.set_viewport_size({'width': width, 'height': 810})
        page.goto(BASE + '/pricing')
        page.get_by_role('heading', name='AI usage during beta').wait_for()
        assert page.evaluate('document.body.scrollWidth <= innerWidth')
        assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
        expect(page.locator('input[autocomplete^="cc-"]')).to_have_count(0)
        expect(page.get_by_role('link', name='Open projects')).to_have_attribute('href', '/projects')
    page.get_by_role('link', name='Open projects').click()
    page.wait_for_url(BASE + '/projects')
    print('News refresh, keyboard article navigation and free beta layouts passed', flush=True)


def inspect(page):
    for template in ROUTES:
        path = re.sub(r':\w+', 'tester', template).replace('*', '/missing/path')
        if path == '/tester':
            path = '/@tester'
        if path == '/auth':
            continue
        assert page.goto(BASE + path).status == 200
        page.wait_for_function('''() => {
          const text = document.body.innerText.trim();
          return !document.querySelector("#tnc-boot,.tnc-loader") && text.length > 18 && !/^(Checking your session|Loading editor|The Night Club · Loading)/.test(text)
        }''')
        if template == '/dashboard':
            page.wait_for_url(BASE + '/home')
        if template == '/vibe-code':
            page.wait_for_url(BASE + '/collaborate')
        expected = {
            '/editor/:projectId': 'Could not open your project files.',
            '/collaborate/:roomId': 'Room not found',
            '/news/:id': 'Article not found',
            '/projects': 'No projects found',
            '/snippet/:shortCode': 'Snippet Not Found',
            '/pricing': 'Free during beta',
            '*': 'Page not found',
        }
        if template in expected:
            page.get_by_text(expected[template], exact=True).first.wait_for()
        if template in TABS:
            tabs = page.get_by_role('tab')
            tabs.first.wait_for()
            assert tabs.count() == len(TABS[template]), template
            for index, tab in enumerate(tabs.all()):
                tab.click()
                expect(tab).to_have_attribute('aria-selected', 'true')
                if index:
                    assert parse_qs(urlparse(page.url).query)['tab'] == [TABS[template][index]]
                panel = page.get_by_role('tabpanel').first
                panel.wait_for()
                if template == '/connections':
                    empty = ['No connections yet', 'No pending requests', 'No sent requests', 'People you may know']
                    panel.get_by_text(empty[index], exact=True).wait_for()
        print(template, urlparse(page.url).path, page.locator('body').inner_text()[:60].replace('\n',' '), flush=True)


def inbox(page):
    state = {'fail': True, 'reject': True}
    example = dict(id='n1', type='message', user_id=OWNER, title='Test message',
                 message='Synthetic inbox entry', read=False, created_at='2026-01-01T00:00:00Z')
    rows = [example.copy()]
    paused = []

    def notifications(route):
        request = route.request
        params = parse_qs(urlparse(request.url).query)
        assert params['user_id'] == ['eq.' + OWNER]
        if state.get('hold'):
            paused.append(route)
            return
        if state['fail']:
            return route.fulfill(status=403, json={'message': 'internal test details'})
        if request.method == 'GET':
            return route.fulfill(json=rows)
        if 'id' not in params:
            changed = [{'id': row['id']} for row in rows]
            if request.method == 'PATCH':
                assert params['read'] == ['eq.false']
                for row in rows:
                    row['read'] = True
            else:
                assert request.method == 'DELETE'
                rows.clear()
            return route.fulfill(json=changed)
        assert params['id'] == ['eq.n1']
        if state['reject']:
            return route.fulfill(json=[])
        if request.method == 'PATCH':
            assert request.post_data_json == {'read': True}
            rows[0]['read'] = True
        else:
            assert request.method == 'DELETE'
            rows.clear()
        return route.fulfill(json=[{'id': 'n1'}])

    page.route('**/rest/v1/notifications?*', notifications)
    page.set_viewport_size({'width': 375, 'height': 810})
    page.goto(BASE + '/notifications?tab=unread')
    page.get_by_text('Could not load notifications.').wait_for()
    assert 'internal test details' not in page.locator('body').inner_text()
    state['fail'] = False
    page.get_by_role('button', name='Try again').click()
    page.get_by_text('Test message', exact=True).wait_for()
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    rows.insert(0, dict(example, id='n2', title='Missed notification'))
    page.evaluate("window.dispatchEvent(new Event('online'))")
    missed = page.get_by_text('Missed notification', exact=True)
    missed.wait_for()
    page.get_by_role('tab', name='Unread (2)').wait_for()
    rows[0]['read'] = True
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    page.get_by_role('tab', name='Unread (1)').wait_for()
    expect(missed).to_have_count(0)
    rows.pop(0)
    page.evaluate("window.dispatchEvent(new Event('online'))")
    page.get_by_role('tab', name='All (1)').wait_for()
    button = page.get_by_role('button', name='Mark as read', exact=True)
    button.click()
    page.get_by_text('Could not update notifications.', exact=False).first.wait_for()
    expect(button).to_be_visible()
    page.goto(BASE + '/settings?tab=notifications')
    toggle = page.get_by_role('switch', name='Messages')
    toggle.click()
    page.reload()
    expect(toggle).to_have_attribute('aria-checked', 'false')
    page.get_by_role('button', name='Open inbox').click()
    page.get_by_text('Test message', exact=True).wait_for()
    bell = page.get_by_role('button', name='Notifications', exact=True)
    expect(bell).not_to_contain_text('1')
    state['reject'] = False
    page.get_by_role('tab', name='Unread (1)').click()
    button.click()
    page.get_by_text('No unread notifications', exact=True).wait_for()
    page.get_by_role('tab', name='All (1)').click()
    page.get_by_role('button', name='Delete notification').click()
    page.get_by_text('No notifications yet', exact=True).wait_for()
    assert not rows
    rows.extend([example.copy(), dict(example, id='n2', type='room_invite')])
    state['hold'] = True
    with page.expect_request('**/rest/v1/notifications?*'):
        page.reload(wait_until='domcontentloaded')
    page.get_by_role('status', name='Loading notifications').wait_for()
    state['hold'] = False
    for route in paused:
        route.fulfill(json=rows)
    expect(bell).to_contain_text('1')
    page.get_by_role('button', name='Mark all read').click()
    page.get_by_role('tab', name='Unread (0)').wait_for()
    clear = page.get_by_role('button', name='Clear all')
    page.once('dialog', lambda dialog: dialog.dismiss())
    clear.click()
    assert len(rows) == 2
    page.once('dialog', lambda dialog: dialog.accept())
    clear.click()
    page.get_by_text('No notifications yet', exact=True).wait_for()
    assert not rows
    print('Inbox loading, retry, rejected write, preferences, read, delete and bulk actions passed')


def workspaces(page):
    mode = {'room': 'private', 'code': 'console.log("hello fixture")'}
    requests = []
    attempts = []
    history = [dict(id=f'm{n:03}', room_id='demo', user_id=OWNER, content=f'Entry {n}',
                    created_at='2026-01-01T00:00:00Z') for n in range(101, 0, -1)]
    file = dict(id='file1', name='sample.js', path='/sample.js',
                content='console.log(42)', language='javascript')

    def fixture(route):
        request = route.request
        table = urlparse(request.url).path.split('/')[-1]
        requests.append((table, request.method))
        room = mode['room']
        if table == 'room_messages' and request.method == 'GET':
            if mode.get('historyFail'):
                return route.fulfill(status=403, json={'message': 'history unavailable'})
            params = parse_qs(urlparse(request.url).query)
            assert params['order'] == ['created_at.desc,id.desc']
            start = int(params['offset'][0])
            return route.fulfill(json=history[start:start + int(params['limit'][0])])
        if table == 'room_messages' and request.method == 'POST':
            attempts.append(request.post_data_json)
            if len(attempts) == 1:
                return route.fulfill(status=403, json={'message': 'simulated rejection'})
            return route.fulfill(status=201, json=dict(request.post_data_json,
                id='reply', created_at='2026-02-01T00:00:00Z'))
        if table == 'room_invitations':
            return route.fulfill(json=[
                dict(invite_code='00001111', expires_at='2000-01-01T00:00:00Z', max_uses=None, used_count=0),
                dict(invite_code='00002222', expires_at=None, max_uses=1, used_count=1),
                dict(invite_code='00003333', expires_at=None, max_uses=2, used_count=1),
            ])
        if table == 'validate_and_use_invite_code':
            return route.fulfill(json=dict(success=True, room=dict(
                id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', name='Pending invitation', description='', is_private=True,
                max_participants=5, participant_count=1)))
        if table == 'join_room_with_invite_code':
            assert request.post_data_json == dict(invite_code_input='00003333', joining_user_id=OWNER)
            return route.fulfill(json=dict(success=False, error='Invite code has expired'))
        records = {
            'projects': [dict(id='demo', title='Demo project', user_id=OWNER)],
            'project_files': [dict(file, project_id='demo')],
            'collaboration_rooms': [dict(id='demo', name='Demo workspace',
                                         is_private=room != 'public', created_by='other')],
            'room_participants': [] if room in ('private', 'public') else [
                dict(id='p1', user_id=OWNER, room_id='demo', role='member')],
            'collaboration_files': [dict(file, room_id='demo')] + (
                [] if 'id' in parse_qs(urlparse(request.url).query) else [
                    dict(file, room_id='demo', id='file2', name='other.js', path='/other.js', content='const other = 2;')
                ]),
            'shared_snippets': [dict(id='s1', short_code='demo', title='Example snippet',
                                     code=mode['code'], language='javascript',
                                     created_at='2026-01-01T00:00:00Z', view_count=1)],
        }
        if table not in records:
            return respond(route)
        if (table == 'collaboration_files' and room == 'failed') or request.method == 'POST':
            return route.fulfill(status=403, json={'message': 'internal fixture error'})
        rows = records[table]
        if table == 'collaboration_files' and mode.get('delaySnapshot') and 'id' in parse_qs(urlparse(request.url).query):
            mode['snapshot'] = route
            return
        if 'vnd.pgrst.object' in request.headers.get('accept', ''):
            assert len(rows) == 1
            return route.fulfill(json=rows[0])
        return route.fulfill(json=rows)

    page.route('**/rest/v1/**', fixture)
    page.goto(BASE + '/editor/demo')
    page.get_by_text('Demo project', exact=True).first.wait_for()
    page.get_by_text('sample.js', exact=True).first.wait_for()
    page.locator('.monaco-editor .view-lines').first.wait_for()
    for scenario in ['private', 'public', 'failed']:
        mode['room'] = scenario
        requests.clear()
        page.goto(BASE + '/collaborate/demo')
        message = 'Join this private room' if scenario == 'private' else 'Could not open this room'
        page.get_by_text(message).first.wait_for()
        if scenario != 'failed':
            assert ('collaboration_files', 'GET') not in requests
        assert (('room_participants', 'POST') in requests) == (scenario == 'public')
        assert ('collaboration_files', 'POST') not in requests
        assert 'internal fixture error' not in page.locator('body').inner_text()
    mode['room'] = 'member'
    page.get_by_role('button', name='Try again').click()
    page.get_by_text('Demo workspace', exact=True).first.wait_for()
    page.get_by_text('sample.js', exact=True).first.wait_for()
    page.locator('.monaco-editor .view-lines').first.wait_for()
    page.goto(BASE + '/collaborate')
    page.get_by_role('button', name='Enter Room').first.click()
    page.wait_for_url(BASE + '/collaborate/demo')
    page.set_viewport_size({'width': 375, 'height': 810})
    files_button = page.get_by_role('button', name='Room files', exact=True)
    expect(files_button).to_have_attribute('aria-expanded', 'false')
    page.locator('.monaco-editor .view-lines').first.wait_for()
    for width in [320, 375, 430]:
        page.set_viewport_size({'width': width, 'height': 810})
        for control in ['Room files', 'Room members', 'Share room', 'Room chat', 'Quick open',
                        'Save file', 'Run code', 'Toggle terminal', 'Room settings']:
            button = page.get_by_role('button', name=control, exact=True)
            expect(button).to_be_in_viewport(ratio=0.99)
            assert button.bounding_box()['height'] >= 40, control
    page.set_viewport_size({'width': 375, 'height': 810})
    page.get_by_role('button',name='Room settings',exact=True).click()
    page.get_by_role('menuitem',name='Editor preferences').click()
    page.get_by_label('Indentation').select_option('4')
    page.get_by_role('switch',name='Wrap long lines').click()
    page.get_by_role('button',name='Done').click()
    page.keyboard.press('Control+,')
    expect(page.get_by_label('Indentation')).to_have_value('4')
    page.get_by_role('button',name='Reset defaults').click()
    expect(page.get_by_label('Indentation')).to_have_value('2')
    page.get_by_role('button',name='Done').click()
    page.get_by_role('button',name='Show problems',exact=True).click()
    page.get_by_role('dialog',name='Problems').wait_for()
    page.keyboard.press('Escape')
    page.get_by_role('dialog').wait_for(state='hidden')
    page.keyboard.press('Control+Shift+P')
    page.get_by_label('Commands', exact=True).fill('Search workspace')
    page.keyboard.press('Enter')
    search=page.get_by_role('dialog').get_by_label('Search', exact=True)
    search.fill('CONSOLE.LOG')
    page.get_by_role('button',name='Match case').click()
    page.get_by_text('0 matches',exact=True).wait_for()
    search.fill('console.log')
    page.get_by_role('dialog').get_by_text('/sample.js:1', exact=True).wait_for()
    page.keyboard.press('Enter')
    page.get_by_role('dialog').wait_for(state='hidden')
    files_button.click()
    expect(page.get_by_text('Explorer', exact=True)).to_be_visible()
    page.get_by_text('sample.js', exact=True).first.click()
    expect(files_button).to_have_attribute('aria-expanded', 'false')
    page.get_by_role('button', name='Share room', exact=True).click()
    expect(page.get_by_label('Invitation code', exact=True)).to_have_value('00003333')
    page.get_by_role('dialog').get_by_role('button', name='Close', exact=True).click()
    page.get_by_role('dialog').wait_for(state='hidden')
    mode['historyFail'] = True
    page.get_by_role('button', name='Room chat', exact=True).click()
    retry = page.get_by_role('button', name='Retry chat')
    retry.wait_for()
    mode['historyFail'] = False
    retry.click()
    page.get_by_text('Entry 101', exact=True).wait_for()
    expect(page.get_by_text('Entry 1', exact=True)).to_have_count(0)
    page.get_by_role('button', name='Load older messages').click()
    page.get_by_text('Entry 1', exact=True).wait_for()
    history.insert(0, dict(history[0], id='m102', content='Offline reply'))
    page.evaluate("window.dispatchEvent(new Event('online'))")
    page.get_by_text('Offline reply', exact=True).wait_for()
    expect(page.get_by_text('Entry 101', exact=True)).to_have_count(1)
    field = page.get_by_label('Room message', exact=True)
    expect(field).to_be_in_viewport(ratio=0.99)
    assert field.bounding_box()['width'] > 240
    field.fill('Room draft')
    field.press('Enter')
    page.get_by_text('Message not sent', exact=True).first.wait_for()
    expect(field).to_have_value('Room draft')
    field.press('Enter')
    expect(field).to_have_value('')
    expect(page.get_by_text('Room draft', exact=True)).to_have_count(1)
    assert attempts == [dict(user_id=OWNER, room_id='demo', content='Room draft')] * 2
    page.get_by_role('button', name='Room chat', exact=True).click()
    view = page.locator('.monaco-editor .view-lines').first
    files_button.click()
    page.get_by_text('other.js', exact=True).first.click()
    expect(view).to_contain_text('other')
    expect(files_button).to_have_attribute('aria-expanded', 'false')
    page.set_viewport_size({'width': 1280, 'height': 900})
    expect(files_button).to_have_attribute('aria-expanded', 'true')
    print('Mobile toolbar, files, room chat and desktop resize passed', flush=True)
    page.get_by_text('sample.js', exact=True).first.click()
    expect(view).to_contain_text('console')
    print('Active invitation, room chat retry and file round trip passed', flush=True)
    # A second writer commits while the browser still holds its original model.
    page.locator('.monaco-editor .view-lines').first.get_by_text('console', exact=False).first.wait_for()
    file.update(content='newer remote version', updated_at='2026-01-01T00:00:01Z')
    page.locator('.monaco-editor .view-lines').first.click()
    page.keyboard.press('Control+End')
    mode['delaySnapshot'] = True
    page.keyboard.insert_text(' // local edit')
    expect(view).to_contain_text('local edit')
    page.get_by_text('other.js', exact=True).first.click()
    for _ in range(100):
        if 'snapshot' in mode:
            break
        page.wait_for_timeout(50)
    assert 'snapshot' in mode
    page.get_by_role('button', name='Exit', exact=True).click()
    expect(view).to_contain_text('local edit')
    assert page.evaluate("!window.dispatchEvent(new Event('beforeunload', {cancelable:true}))")
    warnings = []
    def stay(dialog):
        warnings.append(dialog.message)
        dialog.dismiss()
    page.once('dialog', stay)
    page.evaluate('history.back()')
    for _ in range(100):
        if warnings and page.url == BASE + '/collaborate/demo':
            break
        page.wait_for_timeout(50)
    assert warnings and 'risk losing edits' in warnings[0]
    page.wait_for_url(BASE + '/collaborate/demo')
    expect(view).to_contain_text('local edit')
    mode['delaySnapshot'] = False
    mode.pop('snapshot').fulfill(json=[file])
    with page.expect_download() as download:
        page.get_by_role('button', name='Download my edits').click()
    recovered = download.value.path().read_text()
    assert 'local edit' in recovered and 'newer remote version' not in recovered
    assert ('collaboration_files', 'PATCH') not in requests
    print('Conflicting snapshot preserved and local edits downloaded', flush=True)
    mode['room'] = 'private'
    page.evaluate("window.dispatchEvent(new Event('online'))")
    page.get_by_text('Your room membership has ended.', exact=True).wait_for()
    expect(page.locator('.monaco-editor')).to_have_count(0)
    assert ('collaboration_files', 'PATCH') not in requests
    print('Project, revoked access, denied membership, failed file load and room retry passed', flush=True)
    page.goto(BASE + '/collaborate/join?code=00003333')
    page.get_by_role('button', name='Join Room', exact=True).click()
    page.get_by_text('Invite code has expired', exact=True).first.wait_for()
    expect(page.get_by_text('Pending invitation', exact=True)).to_have_count(0)
    assert urlparse(page.url).path == '/collaborate/join'
    print('Expired invitation between preview and join rejected', flush=True)
    for tab, code, result in [('Output', 'console.log("hello fixture")', 'hello fixture'),
                              ('Errors', 'throw new Error("fixture failure")', 'fixture failure')]:
        mode['code'] = code
        page.goto(BASE + '/snippet/demo')
        page.get_by_role('button', name='Run', exact=True).click()
        expect(page.get_by_role('tab', name=tab)).to_have_attribute('aria-selected', 'true')
        expect(page.get_by_role('tabpanel')).to_contain_text(result)
    page.unroute('**/rest/v1/**')
    print('Snippet output and error tabs passed', flush=True)


OTHER = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'
stamp = '2026-01-01T00:00:00Z'
sent = []


def social(route):
    req = route.request
    parsed = urlparse(req.url)
    table = parsed.path.split('/')[-1]
    params = parse_qs(parsed.query)
    if table == 'community_groups':
        return route.fulfill(json=[dict(id='g1', name='Example Collective', description='Local fixture', created_by=OTHER, created_at=stamp, is_private=False)])
    if table == 'user_connections' and params.get('status') != ['eq.pending']:
        return route.fulfill(json=[dict(id='c1', requester_id=OWNER, addressee_id=OTHER, status='accepted', created_at=stamp)])
    if table == 'profiles' and OTHER in params.get('user_id', [''])[0]:
        return route.fulfill(json=[dict(PROFILE, user_id=OTHER, username='friend', display_name='Example Friend')])
    if table == 'direct_messages':
        if req.method == 'POST':
            assert req.post_data_json == dict(sender_id=OWNER, receiver_id=OTHER, content='Test reply')
            sent.append(req.post_data_json)
            if len(sent) == 1:
                return route.fulfill(status=403, json={'message': 'hidden'})
            return route.fulfill(json=dict(req.post_data_json, id='dm2', read=False, created_at=stamp))
        if req.method == 'PATCH':
            assert params['receiver_id'] == ['eq.'+OWNER] and params['sender_id'] == ['eq.'+OTHER]
            return route.fulfill(status=204)
        return route.fulfill(json=[dict(id='dm1', sender_id=OTHER, receiver_id=OWNER, content='Example greeting', read=True, created_at=stamp)])
    return respond(route)


def community(page):
    page.route('**/rest/v1/**', social)
    page.goto(BASE + '/community')
    group = page.get_by_role('button', name='Join group Example Collective')
    group.wait_for()
    search = page.get_by_placeholder('Search communities')
    search.fill('Unrelated')
    expect(group).to_have_count(0)
    search.fill('Collective')
    group.wait_for()
    print('Community filtering passed', flush=True)
    page.goto(BASE + '/connections')
    page.get_by_role('button', name='Message', exact=True).click()
    page.get_by_text('Example greeting', exact=True).wait_for()
    field = page.get_by_placeholder('Type a message...')
    field.fill('Test reply')
    field.press('Enter')
    page.get_by_text('Failed to send message', exact=True).first.wait_for()
    expect(field).to_have_value('Test reply')
    field.press('Enter')
    expect(field).to_have_value('')
    expect(page.get_by_text('Test reply', exact=True)).to_have_count(1)
    assert len(sent) == 2
    page.unroute('**/rest/v1/**')
    print('Group search and rejected message retry passed', flush=True)



def discovery(page):
    invitations = []
    def fixture(route):
        req = route.request
        url = urlparse(req.url)
        params = parse_qs(url.query)
        if url.path.endswith('/profiles') and 'is_public' in params:
            return route.fulfill(json=[dict(PROFILE, user_id=OTHER, display_name='Robin West',
                headline='Building developer tools', skills=['Rust'], location='Portland')])
        if url.path.endswith('/user_connections'):
            if req.method == 'POST':
                assert req.post_data_json == dict(requester_id=OWNER, addressee_id=OTHER, status='pending')
                invitations.append(dict(req.post_data_json, id='request', created_at=stamp))
                return route.fulfill(status=201)
            return route.fulfill(json=invitations)
        if url.path.endswith('/news'):
            return route.fulfill(json=[dict(id=str(i), title='New release '+str(i), source=name,
                created_at=stamp, category='tech', content='Sample', tags=[]) for i, name in enumerate(['DEV','Lobsters'])])
        return home_fixture(route)
    page.route('**/rest/v1/**', fixture)
    page.goto(BASE+'/connections?tab=discover')
    page.get_by_text('Robin West').wait_for()
    page.get_by_label('Filter suggestions').fill('rust')
    page.get_by_role('button', name='Connect', exact=True).click()
    page.get_by_text('Invitation sent', exact=True).first.wait_for()
    expect(page.get_by_text('Robin West')).to_have_count(0)
    assert len(invitations) == 1
    page.goto(BASE+'/community')
    page.get_by_text('How do you keep shared types in sync?').wait_for()
    page.get_by_label('Search recent discussions').fill('absent')
    page.get_by_text('No matching discussions. Clear filters').click()
    page.get_by_text('How do you keep shared types in sync?').wait_for()
    page.goto(BASE+'/news')
    page.get_by_label('Filter by publisher').select_option('Lobsters')
    expect(page.get_by_role('feed').get_by_role('article')).to_have_count(1)
    page.get_by_text('New release 1').wait_for()
    page.unroute('**/rest/v1/**', fixture)
    print('Skill search, invitations, discussion search and exact publisher passed', flush=True)


def home_fixture(route):
    if '/rest/v1/' not in urlparse(route.request.url).path:
        return respond(route)
    name=urlparse(route.request.url).path.split('/')[-1]
    stamp='2026-12-01T12:00:00Z'
    tables = {
        'projects': [dict(id='project', title='Notes for the web', updated_at=stamp)],
        'community_groups': [
            dict(id='group', name='TypeScript', is_private=False, member_count=92),
            dict(id='secret', name='Members only', is_private=True, member_count=2)],
        'group_memberships': [dict(group_id='group'), dict(group_id='secret')],
        'community_posts': [dict(id='post', title='How do you keep shared types in sync?',
                                 content='What works best across packages?', group_id='group',
                                 created_at=stamp, upvotes=17, downvotes=1, comment_count=5)],
        'news': [dict(id='story', title='Meet the latest browser developer tools',
                      excerpt='What changed in developer tools this week.', content='Synthetic article',
                      source='Browser Weekly', category='tech', created_at=stamp)]
    }
    params = parse_qs(urlparse(route.request.url).query)
    if name=='community_groups' and 'name' in params:
        assert params['is_private']==['eq.false']
        return route.fulfill(json=[dict(id='group',name='Browser tools')])
    if name=='news' and 'title' in params:
        assert params['published']==['eq.true']
    if name == 'community_posts' and 'content' in params:
        assert params['group_id'] == ['in.(group)']
        return route.fulfill(json=[dict(id='reply', group_id='group', title='Public discussion', comment_count=2)])
    if name in tables:
        return route.fulfill(json=tables[name])
    return respond(route)

def check_home(browser):
    page=browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(15000)
    page.route('**/*',home_fixture)
    page.route_web_socket('**/*',lambda socket: None)
    page.goto(BASE+'/auth')
    page.locator('input[type=email]').first.fill(USER['email'])
    page.locator('input[type=password]').first.fill('MockOnly123')
    page.locator('button[type=submit]').first.click()
    page.wait_for_url(BASE+'/home')
    page.get_by_text('How do you keep shared types in sync?').wait_for()
    page.get_by_text('Meet the latest browser developer tools').wait_for()
    for width in [1280,375,320]:
        page.set_viewport_size(dict(width=width,height=840))
        page.get_by_role('heading', name='Welcome back, Test Member').wait_for()

        assert page.evaluate('document.body.scrollWidth<=innerWidth')
        expect(page.get_by_role('button', name='Hidden', exact=True)).to_be_in_viewport(ratio=0.99)
    page.get_by_role('button',name='Search The Night Club').click()
    dialog=page.get_by_role('dialog',name='Search The Night Club')
    dialog.get_by_role('combobox').fill('browser')
    dialog.get_by_text('Browser tools',exact=True).wait_for()
    dialog.get_by_text('Meet the latest browser developer tools',exact=True).wait_for()
    expect(dialog.get_by_text('Members only')).to_have_count(0)
    page.keyboard.press('Escape')
    dialog.wait_for(state='hidden')
    page.get_by_role('button',name='Save',exact=True).first.click()
    page.get_by_role('button',name='Saved',exact=True).first.click()
    expect(page.get_by_role('article')).to_have_count(1)
    def press(name):
        page.get_by_role('button', name=name, exact=True).first.click()
    press('For you')
    page.get_by_role('article').filter(has_text='shared types').get_by_role('button',name='Hide').click()
    expect(page.get_by_text('How do you keep shared types in sync?')).to_have_count(0)
    press('Hidden')
    press('Unhide')
    press('For you')
    page.get_by_text('How do you keep shared types in sync?').wait_for()
    press('History')
    press('Enable history')
    page.goto(BASE + '/news/story')
    page.get_by_role('heading',name='Community discussions').wait_for()
    page.goto(BASE + '/home')
    press('History')
    page.get_by_role('article').filter(has_text='Meet the latest browser developer tools').wait_for()
    press('Forget')
    press('Pause history')
    key = 'tnc:reading:v1:' + OWNER
    page.evaluate('''key => {
        const prefs=JSON.parse(localStorage.getItem(key));
        prefs.saved=['/community?group=secret&post=stale','/news/old'];
        localStorage.setItem(key,JSON.stringify(prefs))
    }''',key)
    page.route('**/rest/v1/group_memberships?*',lambda route:route.fulfill(json=[]))
    def archived(route):
        if 'id' in parse_qs(urlparse(route.request.url).query):
            return route.fulfill(json=[dict(id='old',title='Archived article',source='Archive')])
        return route.fallback()
    page.route('**/rest/v1/news?*',archived)
    page.goto(BASE+'/home')
    press('Saved')
    page.get_by_text('Unavailable or no longer accessible').wait_for()
    page.get_by_text('Archived article').wait_for()
    assert page.evaluate('document.body.scrollWidth<=innerWidth')
    page.unroute('**/rest/v1/group_memberships?*')
    page.unroute('**/rest/v1/news?*')
    print('Hide, restore, history, older bookmarks and restricted groups passed')
    for name, title in [('Start a room', 'Create a Collaborative Workspace'), ('Add project', 'Create New Project')]:
        page.goto(BASE + '/home')
        page.get_by_role('link', name=name, exact=True).click()
        page.get_by_role('dialog', name=title).wait_for()
    page.goto(BASE + '/news/story')
    page.get_by_role('link', name='TypeScript · Public discussion (2)').wait_for()
    page.get_by_label('Post to community').select_option('secret')
    page.get_by_label('Discussion text').fill('A private draft')
    expect(page.get_by_role('button', name='Post to community')).to_be_enabled()
    page.goto(BASE + '/settings?tab=appearance')
    with page.expect_download() as downloaded:
        press('Export preferences')
    exported=downloaded.value.path()
    import json
    contents=json.loads(exported.read_text())
    assert 'history' not in contents and 'saved' not in contents
    contents.update(compact=True,keywords=['test phrase'])
    page.get_by_label('Preference file').set_input_files(dict(name='feed.json',mimeType='application/json',buffer=json.dumps(contents).encode()))
    press('Apply preferences')
    press('Unmute test phrase')
    assert page.evaluate("key=>JSON.parse(localStorage.getItem(key)).compact",key)
    page.get_by_label('Muted keywords', exact=True).fill('BROWSER Developer')
    press('Mute')
    page.get_by_role('button', name='Unmute browser developer').wait_for()
    page.goto(BASE + '/news')
    page.get_by_text('No matching stories', exact=False).wait_for()
    expect(page.get_by_text('Meet the latest browser developer tools')).to_have_count(0)
    page.goto(BASE + '/settings?tab=appearance')
    press('Unmute browser developer')
    page.goto(BASE + '/news?topic=tools')
    press('Follow topic')
    press('Following')
    page.get_by_text('Meet the latest browser developer tools').first.click()
    page.wait_for_url(BASE + '/news/story')
    press('Go back to news list')
    page.get_by_role('button', name='Unfollow topic').wait_for()
    assert parse_qs(urlparse(page.url).query) == {'topic':['tools'], 'view':['Following']}
    assert page.evaluate('document.body.scrollWidth<=innerWidth')
    print('Populated Home, login, bookmarks, public discussions, topic filters and keyword mutes passed')
    page.close()

def check_loading(browser):
    for motion,width in [('reduce',320),('no-preference',1280)]:
        page=browser.new_page(reduced_motion=motion,viewport={'width':width,'height':800})
        page.set_default_timeout(12000)
        waiting=[]
        def hold(route):
            if re.search('/assets/(index|News)-[A-Za-z0-9_-]+[.]js$',route.request.url):
                waiting.append(route)
                return
            return respond(route)
        page.route('**/*',hold)
        page.route_web_socket('**/*',lambda socket:None)
        page.goto(BASE+'/news',wait_until='commit')
        page.locator('#tnc-boot').wait_for()
        def release(name):
            for _ in range(100):
                for req in waiting:
                    if '/assets/'+name+'-' in req.request.url:
                        req.continue_()
                        waiting.remove(req)
                        return
                page.wait_for_timeout(50)
            raise AssertionError(name+' bundle not requested')
        release('index')
        page.locator('.tnc-loader').wait_for()
        assert page.evaluate('document.body.scrollWidth<=innerWidth')
        animated=page.locator('.tnc-loader .tnc-progress').evaluate("el=>getComputedStyle(el,'::before').animationName!=='none'")
        assert animated==(motion=='no-preference')
        release('News')
        page.get_by_role('heading',name='Technology & AI News').wait_for()
        page.locator('.tnc-loader').wait_for(state='detached')
        if width==320:
            page.get_by_label('News category',exact=True).select_option('software')
            page.get_by_label('News topic',exact=True).select_option('tools')
            assert parse_qs(urlparse(page.url).query)=={'category':['software'],'topic':['tools']}
            assert page.evaluate('document.body.scrollWidth<=innerWidth')
        page.close()
    print('Boot, delayed route loading, reduced motion and compact news passed',flush=True)

def run_checks(pw):
    browser = pw.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'))
    page = browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(15000)
    page.route('**/*', respond)
    page.route_web_socket('**/*', lambda socket: None)
    errors = []
    page.on('pageerror', lambda error: errors.append((page.url, str(error))))

    account_emails(page)
    login(page)

    for path in ['/auth', '/', '/dashboard']:
        page.goto(BASE + path)
        page.wait_for_url(BASE + '/home')
        page.get_by_role('heading', name='Welcome back, Test Member').wait_for()
    for width in [320, 375, 1280]:
        page.set_viewport_size({'width': width, 'height': 850})
        assert page.evaluate('document.body.scrollWidth <= innerWidth'), width
    print('Home redirects and responsive layout passed', flush=True)
    inbox(page)
    page.set_viewport_size({'width': 1280, 'height': 900})
    page.unroute('**/rest/v1/notifications?*')
    community(page)
    discovery(page)
    workspaces(page)
    release_flows(page)
    inspect(page)
    assert not errors, errors
    check_loading(browser)
    check_home(browser)
    browser.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        run_checks(playwright)
