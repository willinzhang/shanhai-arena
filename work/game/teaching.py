"""Versioned teacher selections. Only the pack selected for a game is served to players."""
import json
import re

GAMES = ('arena', 'siege')
KINDS = ('choice', 'spelling')


def empty():
    return {'packs': [], 'games': {g: {'pack': '', 'only': False, 'types': list(KINDS)} for g in GAMES}}


def initialize(db):
    db.execute('CREATE TABLE IF NOT EXISTS teaching_versions (rev INTEGER PRIMARY KEY, content TEXT NOT NULL)')
    db.execute('INSERT OR IGNORE INTO teaching_versions VALUES(0,?)', (json.dumps(empty()),))


def load(db, version=None):
    if version is None:
        row = db.execute('SELECT rev,content FROM teaching_versions ORDER BY rev DESC LIMIT 1').fetchone()
    else:
        row = db.execute('SELECT rev,content FROM teaching_versions WHERE rev=?', (version,)).fetchone()
    if not row:
        raise ValueError('找不到这个题库版本')
    return row[0], json.loads(row[1])


def valid(state, valid_rows):
    if not isinstance(state, dict) or set(state) != {'packs', 'games'}:
        return False
    packs, games = state['packs'], state['games']
    if not isinstance(packs, list) or len(packs) > 200 or not isinstance(games, dict) or set(games) != set(GAMES):
        return False
    ids = set()
    for pack in packs:
        if not isinstance(pack, dict) or set(pack) != {'id','name','author','license','version','questions'}:
            return False
        if not all(isinstance(pack[k], str) and len(pack[k]) <= 120 for k in ('id','name','author','license')):
            return False
        if not re.fullmatch(r'[a-zA-Z0-9_-]{1,64}', pack['id']) or not pack['name'].strip() or pack['id'] in ids:
            return False
        if type(pack['version']) is not int or not 1 <= pack['version'] <= 1000000:
            return False
        rows = pack['questions']
        if not isinstance(rows, list) or not 1 <= len(rows) <= 10000 or not valid_rows(rows):
            return False
        ids.add(pack['id'])
        stems=set()
        for row in rows:
            stem=(row['grade'],row['subject'],row.get('kind','choice'),row['q'].strip().casefold())
            if stem in stems:return False
            stems.add(stem)
            if not re.fullmatch(r'[A-Za-z0-9_-]{1,80}',row['id']) or row.get('kind','choice') not in KINDS:
                return False
            if set(row) - {'id','q','kind','subject','grade','unit','options','answer','meaning','topic','difficulty','family','explanation'}:
                return False
            if any(not isinstance(row[k],str) or len(row[k])>2000 for k in ('topic','difficulty','family','explanation') if k in row):
                return False
    for game,cfg in games.items():
        if game=='siege' and isinstance(cfg,dict) and 'formats' in cfg:
            allowed={'choice','translation','context','missing','gap','pairs','chunks','spelling','phrase','error','classify','listenPicture','listenDialogue','oral','readAloud','recite'}
            formats=cfg['formats']
            if not isinstance(formats,list) or any(not isinstance(t,str) or t not in allowed for t in formats) or len(set(formats))!=len(formats):return False
        if not isinstance(cfg, dict) or set(cfg)-({'formats'} if game=='siege' else set()) != {'pack','only','types'} or not isinstance(cfg['pack'],str):
            return False
        if cfg['pack'] and cfg['pack'] not in ids or type(cfg['only']) is not bool:
            return False
        types = cfg['types']
        if not isinstance(types,list) or not types or any(k not in KINDS for k in types) or len(set(types))!=len(types):
            return False
    return True


def compatible_siege_formats(state):
    cfg=state['games']['siege']
    if not cfg.get('formats'):return True
    possible=set()
    if not cfg['only']:
        possible.update(('listenPicture','listenDialogue','oral','readAloud','recite'))
        if 'choice' in cfg['types']:possible.update(('choice','gap','phrase','chunks','error','spelling'))
        if 'spelling' in cfg['types']:possible.update(('spelling','missing','translation','pairs'))
        if 'choice' in cfg['types'] and 'spelling' in cfg['types']:possible.update(('context','classify'))
    else:
        pack=next((p for p in state['packs'] if p['id']==cfg['pack']),None)
        grades={}
        for row in pack['questions'] if pack else []:
            kind=row.get('kind','choice')
            if kind not in cfg['types']:continue
            if kind=='spelling':
                word=row['q'].strip().lower()
                grades.setdefault(row['grade'],set()).add(word)
                if re.fullmatch('[a-z]{1,24}',word):possible.add('spelling')
                if re.fullmatch('[a-z]{3,24}',word):possible.add('missing')
            elif row['subject']=='英语' and re.search('词组|短语',row['unit']) and ' ' in row['options'][row['answer']]:
                possible.add('phrase')
            elif row['subject']=='英语' and ('填空' in row['unit'] or '__' in row['q']):
                possible.add('gap')
            else:possible.add('choice')
        if any(len(words)>=2 for words in grades.values()):possible.update(('translation','pairs'))
    return bool(possible.intersection(cfg['formats']))


def policy(state, game, rev):
    cfg = state['games'][game]
    pack = next((p for p in state['packs'] if p['id']==cfg['pack']),None)
    rows = [dict(r,id='pack/'+pack['id']+'/'+r['id']) for r in pack['questions']] if pack else []
    return dict(version=rev, pack=cfg['pack'], name=pack['name'] if pack else '', only=bool(pack and cfg['only']),
                types=cfg['types'], formats=cfg.get('formats',[]), questions=rows)


def playable_rows(base, cfg):
    if not cfg['pack'] and len(cfg['types'])==2:
        yield from base
        return
    seen = set()
    for row in [*cfg['questions'], *([] if cfg['only'] else base)]:
        kind='spelling' if row.get('kind')=='spelling' else 'choice'
        key=(row['grade'],row['subject'],kind,row['q'].strip().casefold())
        if key not in seen and kind in cfg['types']:
            seen.add(key)
            yield row
