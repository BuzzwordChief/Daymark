"""A fictional project to explore on first launch."""
from datetime import date, timedelta


def day(n=0):
    return (date.today() + timedelta(days=n)).isoformat()


def project(key, name):
    return dict(id=key, name=name, cards=[], hills=[], docs=[], checks=[], history=[], columns=[], archiveDays=30, files=[])


def workspace(blank, sample_size=0):
    p = project('site', 'My project' if blank else 'Website Redesign')
    data = dict(pins=[], projects=[p], mail=[], next=1)
    if blank:
        return data

    p['status'] = 'On track'
    if sample_size:
        p['files'].append(dict(id='website-study', title='Homepage studies.pdf',
                               size=sample_size, date=day()))

    def card(n, lane, label, title, summary='', due=None, steps=(), done=0, **extra):
        scope = {'Content': '1', 'Development': '2', 'Research': '3', 'Design': '0', 'Feedback': '4'}.get(label, '')
        if n == 18:
            scope = '4'
        p['cards'].append(dict(id=n, lane=lane, scope=scope, label=label, title=title, body=summary,
                               due=day(due) if due is not None else '',
                               steps=[dict(text=t, done=i < done) for i, t in enumerate(steps)],
                               **extra))

    card(24, 0, 'Research', 'Review competitor websites',
         'Compare pricing pages and how they introduce key features.', 2,
         ['Collect five examples', 'Review pricing', 'Compare feature pages', 'Summarize findings'], 1)
    card(23, 0, 'Content', 'Draft copy for the About page', due=4, doc='brief')
    card(21, 0, 'Design', 'Explore dark mode options', 'Check contrast across the new color palette.')
    card(19, 0, 'Development', 'Set up staging environment', due=7)
    card(20, 1, 'Design', 'Design homepage hero', due=0, cover=True,
         steps=['Choose a direction', 'Draw artwork', 'Test mobile layout', 'Review typography', 'Export assets'], done=3)
    card(18, 1, 'Development', 'Build navigation component', 'Include the mobile menu and keyboard shortcuts.', 1,
         ['Desktop navigation', 'Mobile drawer', 'Keyboard support'], 1)
    card(16, 1, 'Content', 'Write product page headlines', due=3)
    card(17, 2, 'Feedback', 'Get feedback on wireframes', 'Waiting on notes from the product team.', 1, mail='sam')
    card(14, 2, 'Content', 'Collect customer testimonials', due=5,
         steps=['Gather quotes', 'Contact customers', 'Get approvals'], done=2)
    card(12, 3, 'Research', 'Audit existing site', completed=day(-1),
         steps=['Content inventory', 'Analytics', 'Interviews', 'Accessibility', 'Share audit'], done=5)
    card(11, 3, 'Design', 'Define color palette and type scale', completed=day(-2))
    card(9, 3, 'Planning', 'Write project brief', doc='brief', completed=day(-4))
    # A mix of new ideas, work put aside, and completed cards.
    for c in p['cards']:
        n = c['id']
        c['lane'] = -1 if n in (21, 14) else 3 if c['lane'] == 3 else 0
        filed = day(-32 if n in (21, 19) else -6 if n < 16 else -2)
        c['active'] = day(-28) if n == 19 else c.get('completed', filed)
        c['stamps'] = [dict(event='Filed', date=filed)]
        if c['lane'] < 0:
            c.update(archived=day(-2), automatic=n==21)
            c['stamps'].append(dict(event='Auto-archived' if n == 21 else 'Not now',
                                    date=day(-2)))
        if c['lane'] == 3:
            c['stamps'].append(dict(event='Done', date=c['completed']))
        if n == 17:
            c['mark'] = 'Blocked'
        if n == 20:
            c['mark'] = 'Priority'
    p['cards'].sort(key=lambda c: [20, 24, 17, 18, 19, 16, 23, 21, 14, 12, 11, 9].index(c['id']))
    p['docs'] = [
        dict(id='brief', title='Website redesign brief', date=day(-4),
             body='## What needs to change?\nVisitors understand our product after a demo. The homepage should do that job in the first minute.\n\n## Success looks like\n- A clear example above the fold\n- One obvious next step on every page\n- Navigation that works on a small screen\n\n**First milestone** — test the new homepage with five customers.'),
        dict(id='notes', title='Research notes', date=day(-1),
             body='## Site audit\nThree of our five most visited pages have no link to pricing.\n\n## Next interview\nAsk what people expect to find on the product page.')]
    p['hills'] = [dict(id=str(n), name=name, pos=pos, color=n) for n, (name, pos) in enumerate(
        [('Visual design', 59), ('Page copy', 32), ('Development', 14), ('Research', 89), ('Navigation', 73)])]
    p['history'] = [dict(date=day(-1), note='The team picked a homepage concept. Next up, the mobile layout.', hills=p['hills']),
                    dict(date=day(-3), note='The design direction is clear. Copy still needs a few customer interviews.',
                         hills=[dict(h, pos=h['pos']-10) for h in p['hills']])]
    p['checks'] = [dict(id='first', date=day(-1), focus='Finish the site audit and settle on a visual direction.',
                        wins='Completed the audit and narrowed the concepts down to two.',
                        blockers='Still waiting for the product team to review the wireframes.')]
    data['projects'].extend([project('app', 'Mobile app'), project('ops', 'Operations')])
    data['projects'][1].update(status='At risk', hills=[dict(id='ios', name='Beta launch', pos=27, color=1),
                                                       dict(id='android', name='Prototyping', pos=68, color=3)])
    data['projects'][2]['status'] = 'On hold'
    data['projects'][1]['cards'].append(dict(id=25, scope='ios', lane=0, label='Planning', title='Plan beta rollout',
                                            body='Invite a small group of early testers.', due=day(1), steps=[], active=day(),
                                            stamps=[dict(event='Filed', date=day())]))
    ops = data['projects'][2]
    ops['hills'] = [dict(id='ops1',name='Planning',pos=36,color=2),dict(id='ops2',name='Reporting',pos=81,color=4)]
    ops['cards'].append(dict(id=26,scope='ops2',lane=0,label='Planning',title='Prepare the monthly report',body='Review the figures before sharing.',due=day(2),steps=[],active=day(-1),stamps=[dict(event='Filed',date=day(-1))]))
    data['pins'] = [20, 25]
    data['next'] = 27
    data['mail'] = [
        dict(id='jo', title='New photos for the About page', sender='Jo Ellis', projects=['site'], date=day(),
             body='I’ll have the new team photos on Thursday. Could you send me the image sizes you need for the new layout?'),
        dict(id='dan', title='Mobile beta timeline', sender='Daniel Chen', projects=['app'], date=day(-1),
             body='Can we review the invite list for the mobile beta this week? I have a few more names to add.'),
        dict(id='sam', title='Re: Homepage wireframes', sender='Sam Rivera', date=day(-2), projects=['site'],
             body='I’ll share your wireframes with the product team today. We should have a consolidated set of comments for you by Monday.')]
    return data
