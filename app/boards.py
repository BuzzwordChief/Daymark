"""Board defaults and reversible archiving. Lane numbers preserve older workspaces."""
from datetime import date

MAYBE, DONE, NOT_NOW = 0, 3, -1


def default_schedule(global_scope=False):
    return dict(id='default', title='Daily check-in' if global_scope else 'Project check-in',
                cadence='weekdays' if global_scope else 'manual', weekday=1, monthDay=1,
                start=date.today().isoformat(),
                questions=['What’s your focus today?', 'What moved forward?', 'Where are you stuck?'])


def new_project(key, name):
    return dict(id=key, name=name, cards=[], hills=[], docs=[], checks=[],
                schedules=[default_schedule()], history=[], columns=[], archiveDays=30, files=[], clips=[])


def workspace():
    return dict(pins=[], projects=[new_project('site', 'My project')], mail=[], next=1,
                checks=[], schedules=[default_schedule(True)], theme='system')


def without_project(data, project_id):
    """Keep shared messages, but don't recover deliberately deleted mail."""
    projects = [p for p in data['projects'] if p['id'] != project_id]
    mail = []
    for message in data['mail']:
        owners = message.get('projects', [])
        if project_id not in owners:
            mail.append(message)
            continue
        remaining = [key for key in owners if key != project_id]
        if remaining:
            mail.append(dict(message, projects=remaining))
    # maintain() prunes pins against the remaining card IDs.
    return dict(data, projects=projects, mail=mail)


def validate_checkins(owner):
    schedules = owner.get('schedules', [])
    if not isinstance(schedules, list) or not isinstance(owner.get('checks', []), list):
        raise ValueError('Invalid check-in collections')
    seen = set()
    for schedule in schedules:
        if (not isinstance(schedule['id'], str) or not schedule['id'] or schedule['id'] in seen
                or not schedule['title'].strip()
                or schedule['cadence'] not in ('manual', 'daily', 'weekdays', 'weekly', 'monthly', 'paused')
                or type(schedule['weekday']) is not int or not 0 <= schedule['weekday'] <= 6
                or type(schedule['monthDay']) is not int or not 1 <= schedule['monthDay'] <= 31):
            raise ValueError('Invalid check-in schedule')
        seen.add(schedule['id'])
        if schedule.get('start'):
            date.fromisoformat(schedule['start'])
        questions = schedule['questions']
        if not isinstance(questions, list) or not questions or not all(q.strip() for q in questions):
            raise ValueError('Missing check-in questions')
    for entry in owner.get('checks', []):
        date.fromisoformat(entry['date'])
        if 'questions' in entry and (not isinstance(entry['questions'], list)
                                     or not all(isinstance(q, str) for q in entry['questions'])):
            raise ValueError('Invalid check-in questions')


def maintain(data, today=None):
    today = today or date.today()
    stamp = today.isoformat()
    data.pop('name', None)
    data.setdefault('checks', [])
    data.setdefault('schedules', [default_schedule(True)])
    data.setdefault('theme', 'system')
    card_ids = {c['id'] for p in data['projects'] for c in p['cards']}
    data['pins'] = list(dict.fromkeys(i for i in data.get('pins', []) if i in card_ids))
    # Keep every previously unassigned message. Never guess its intended project.
    pids = {p['id'] for p in data['projects']}
    recovered = None
    references = {}
    for p in data['projects']:
        for c in p['cards']:
            if c.get('mail'):
                references.setdefault(c['mail'], set()).add(p['id'])
    for message in data['mail']:
        ids = (set(message.get('projects', [])) | references.get(message['id'], set())) & pids
        if not ids:
            if recovered is None:
                recovered = next((p for p in data['projects'] if p['id']=='recovered-mail'), None)
                if recovered is None:
                    recovered = new_project('recovered-mail', 'Recovered mail')
                    data['projects'].append(recovered)
                pids.add(recovered['id'])
            ids.add(recovered['id'])
        message.update(projects=sorted(ids))
        message.pop('filed', None)
    for project in data['projects']:
        project.setdefault('schedules', [default_schedule()])
        cards = project['cards']
        if 'columns' not in project:
            # Empty legacy columns carry no user work. Preserve every occupied stage.
            project['columns'] = [
                dict(id=n, name=name, color=color)
                for n, name, color in [(1, 'In progress', 'doing'), (2, 'Waiting', 'waiting')]
                if any(c['lane'] == n for c in cards)
            ]
        project.setdefault('files', [])
        project.setdefault('clips', [])
        days = project.setdefault('archiveDays', 30)
        for card in cards:
            if card.get('mark') == 'Priority':
                card.setdefault('golden', True)
            # Give old cards a fresh grace period. Do not invent a filing date.
            card.setdefault('active', stamp)
            if project.get('status') != 'Complete' and days and card['lane'] not in (NOT_NOW, DONE):
                if (today - date.fromisoformat(card['active'])).days >= days:
                    card.update(lane=NOT_NOW, archived=stamp, active=stamp, automatic=True)
    return data
