"""Check report submission and moderator decisions against synthetic responses."""
from pathlib import Path
from urllib.parse import urlparse
import runpy

f = runpy.run_path(str(Path(__file__).with_name('check-routes.py')))
stamp = '2026-01-02T00:00:00Z'
post = dict(id='topic', group_id='demo', title='Example topic', content='Body',
            created_at=stamp, user_id=f['OWNER'], upvotes=0, downvotes=0, comment_count=1)
comment = dict(post, id='comment', post_id='topic', content='Sample reply')
submitted = []
resolved = []
approved = []
published = []
ballots = []
queue = []
post.update(poll_choices=['Git','Other'],poll_ends='2030-01-01T00:00:00Z')


def fixture(route):
    req = route.request
    table = urlparse(req.url).path.split('/')[-1]
    if table == 'community_groups':
        return route.fulfill(json=dict(id='demo', name='Demo', created_by=f['OWNER'],
                                       group_memberships=[{'count': 7}], is_private=False))
    if table == 'group_memberships':
        return route.fulfill(json=dict(id='membership', role='owner'))
    if table == 'poll_results':
        return route.fulfill(json=[dict(option_number=i, votes=int(bool(ballots) and i == 1),
                                mine=bool(ballots) and i == 1, closed=False) for i in (1, 2)])
    if table == 'vote_poll':
        ballots.append(req.post_data_json)
        return route.fulfill(status=204)
    if table == 'scheduled_posts':
        if req.method == 'POST':
            queue.append(dict(req.post_data_json, id='scheduled'))
            return route.fulfill(status=201)
        if req.method == 'DELETE':
            return route.fulfill(json=queue.pop())
        return route.fulfill(json=queue)
    if table == 'community_posts':
        if req.method == 'POST':
            published.extend(req.post_data_json)
            return route.fulfill(json=post)
        return route.fulfill(json=[post])
    if table == 'post_comments':
        return route.fulfill(json=[comment])
    if table == 'community_join_requests':
        return route.fulfill(json=[] if approved else [dict(id='application',applicant='applicant',requested_at=stamp)])
    if table == 'review_join_request':
        approved.append(req.post_data_json)
        return route.fulfill(status=204)
    if table == 'report_discussion':
        submitted.append(req.post_data_json)
        return route.fulfill(status=204)
    if table == 'discussion_reports':
        report = dict(report_id='report', discussion_id='topic', headline='Example topic',
                      excerpt='Sample reply', reason='Spam', submitted_at=stamp,
                      reply_id='comment', decision='lock' if resolved else None)
        return route.fulfill(json=[report] if bool(resolved) == req.post_data_json['p_closed'] else [])
    if table == 'resolve_discussion_report':
        resolved.append(req.post_data_json)
        return route.fulfill(status=204)
    return f['respond'](route)


with f['sync_playwright']() as pw:
    browser = pw.chromium.launch(executable_path=f['shutil'].which('chromium') or f['shutil'].which('google-chrome'))
    page = browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(10000)
    page.route('**/*', fixture)
    page.route_web_socket('**/*', lambda socket: None)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f['BASE'] + '/auth')
    page.locator('input[type=email]').first.fill(f['USER']['email'])
    page.locator('input[type=password]').first.fill('MockOnly123')
    page.locator('button[type=submit]').first.click()
    page.wait_for_url(f['BASE'] + '/home')
    page.goto(f['BASE'] + '/community?group=demo&post=topic')
    page.set_viewport_size({'width': 375, 'height': 812})
    def click(name):
        page.get_by_role('button', name=name, exact=True).click()
    page.get_by_role('button',name='Git 0 · 0%').click()
    page.get_by_text('Git ✓').wait_for()
    assert ballots == [dict(p_post='topic',p_choice=1)]
    click('Report comment')
    page.get_by_label('Report details').fill('Sample report')
    click('Submit report')
    page.get_by_role('dialog').wait_for(state='hidden')
    assert submitted == [dict(p_post='topic', p_comment='comment', p_reason='Spam', p_detail='Sample report')]
    click('Reports')
    click('Approve')
    page.get_by_text('No pending requests', exact=True).wait_for()
    assert approved == [dict(p_request='application', p_approve=True)]
    page.on('dialog', lambda dialog: dialog.accept())
    click('Lock discussion')
    page.get_by_text('No reports here.', exact=True).wait_for()
    click('Resolved')
    page.get_by_text('Thread locked', exact=True).wait_for()
    assert resolved == [dict(p_report='report', p_decision='lock')]
    page.goto(f['BASE'] + '/community?group=demo')
    click('Create Post')
    page.get_by_label('Title',exact=True).fill('First draft')
    click('Save draft')
    click('Create Post')
    page.get_by_label('Saved drafts in this tab').select_option('')
    page.get_by_label('Title',exact=True).fill('Second draft')
    click('Save draft')
    click('Create Post')
    page.get_by_label('Saved drafts in this tab').select_option(index=2)
    assert page.get_by_label('Title',exact=True).input_value() == 'First draft'
    click('Poll')
    page.get_by_label('Option 1').fill('Git')
    page.get_by_label('Option 2').fill(' git ')
    assert page.get_by_role('button',name='Publish poll').is_disabled()
    page.get_by_label('Option 2').fill('Other')
    click('Preview')
    click('Publish poll')
    page.get_by_role('dialog').wait_for(state='hidden')
    assert published[0]['poll_choices']==['Git','Other'] and published[0]['poll_days']==3
    click('Create Post')
    assert page.get_by_label('Title',exact=True).input_value() == 'Second draft'
    click('Schedule')
    when=page.evaluate("new Date(Date.now()+86400000).toISOString().slice(0,16)")
    page.get_by_label('Publish at',exact=True).fill(when)
    click('Schedule post')
    page.get_by_text('Your scheduled posts').wait_for()
    assert queue[0]['title']=='Second draft'
    click('Cancel post')
    page.get_by_text('Your scheduled posts').wait_for(state='hidden')
    assert not queue
    print('Voting, switching drafts, creating polls and scheduling passed')
    assert not errors, errors
    print('Mobile report submission, review, lock and history passed')
    browser.close()
