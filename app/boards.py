"""Board defaults and reversible archiving. Lane numbers preserve older workspaces."""
from datetime import date

MAYBE, DONE, NOT_NOW = 0, 3, -1


def new_project(key, name):
    return dict(id=key, name=name, cards=[], hills=[], docs=[], checks=[],
                history=[], columns=[], archiveDays=30, files=[])


def workspace():
    return dict(pins=[], projects=[new_project('site', 'My project')], mail=[], next=1)


def maintain(data, today=None):
    today = today or date.today()
    stamp = today.isoformat()
    data.pop('name', None)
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
        cards = project['cards']
        if 'columns' not in project:
            # Empty legacy columns carry no user work. Preserve every occupied stage.
            project['columns'] = [
                dict(id=n, name=name, color=color)
                for n, name, color in [(1, 'In progress', 'doing'), (2, 'Waiting', 'waiting')]
                if any(c['lane'] == n for c in cards)
            ]
        project.setdefault('files', [])
        days = project.setdefault('archiveDays', 30)
        for card in cards:
            # Give old cards a fresh grace period. Do not invent a filing date.
            card.setdefault('active', stamp)
            if days and card['lane'] not in (NOT_NOW, DONE):
                if (today - date.fromisoformat(card['active'])).days >= days:
                    card.update(lane=NOT_NOW, archived=stamp, active=stamp, automatic=True)
                    card.setdefault('stamps', []).append(dict(event='Auto-archived', date=stamp))
    return data
