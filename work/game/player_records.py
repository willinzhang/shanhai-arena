"""Host-local player records. Bearer profile keys never appear in room or board views."""
from contextlib import closing, contextmanager
from datetime import date, timedelta
import hashlib
import json
import re
import uuid


GRADES = ('三年级', '四年级', '五年级', '六年级', '七年级')
SUBJECTS = ('语文', '数学', '英语')


class RecordError(ValueError):
    pass


def text(value, limit, label):
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        raise RecordError(label + '无效')
    return value


def profile_id(key):
    if not isinstance(key, str) or not re.fullmatch(r'[0-9a-fA-F]{32,128}', key):
        raise RecordError('档案凭据无效')
    return hashlib.sha256(key.lower().encode('ascii')).hexdigest()


def rendered_row(row):
    if not isinstance(row, dict) or row.get('subject') not in SUBJECTS:
        raise RecordError('题目无效')
    clean = {k: text(row.get(k), 2000, '题目') for k in ('id', 'q', 'unit', 'grade')}
    opts = row.get('options')
    if not isinstance(opts, list) or len(opts) != 4:
        raise RecordError('选项无效')
    clean['options'] = [text(opt, 2000, '选项') for opt in opts]
    if len(set(opts)) != len(opts) or row.get('answer') not in opts:
        raise RecordError('答案无效')
    return dict(clean, subject=row['subject'], answer=row['answer'])


def pack(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


class PlayerRecords:
    def __init__(self, connect, today=date.today):
        self.connect = connect
        self.today = today

    @contextmanager
    def transaction(self):
        with closing(self.connect()) as db, db:
            db.execute('BEGIN IMMEDIATE')
            yield db

    def initialize(self):
        with self.transaction() as db:
            db.execute('CREATE TABLE IF NOT EXISTS players (player TEXT PRIMARY KEY, name TEXT, avatar TEXT, current_round TEXT)')
            db.execute('CREATE TABLE IF NOT EXISTS study_stats (player TEXT, subject TEXT, total INTEGER, correct INTEGER, PRIMARY KEY(player, subject))')
            db.execute('CREATE TABLE IF NOT EXISTS study_mistakes (player TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY(player, id))')
            db.execute('CREATE TABLE IF NOT EXISTS study_events (player TEXT, event TEXT, PRIMARY KEY(player, event))')
            db.execute('CREATE TABLE IF NOT EXISTS weekly_results (match TEXT, player TEXT, grade TEXT, week TEXT, points INTEGER, receipt TEXT NOT NULL, PRIMARY KEY(match,player))')
            db.execute('CREATE INDEX IF NOT EXISTS week_scores ON weekly_results(grade, week, player, points)')

    def identify(self, profile):
        if not isinstance(profile, dict):
            raise RecordError('档案无效')
        player = profile_id(profile.get('key'))
        name = text(profile.get('name'), 32, '昵称').strip()
        avatar = text(profile.get('avatar'), 64, '头像')
        with self.transaction() as db:
            db.execute("""INSERT INTO players(player,name,avatar) VALUES (?,?,?)
                ON CONFLICT(player) DO UPDATE SET name=excluded.name, avatar=excluded.avatar""",
                (player, name, avatar))
        return player, dict(name=name, avatar=avatar)

    def begin_round(self, player, round_id):
        with self.transaction() as db:
            (previous,) = db.execute('SELECT current_round FROM players WHERE player=?', (player,)).fetchone()
            db.execute('UPDATE players SET current_round=? WHERE player=?', (round_id, player))
            rows = [json.loads(raw) for (raw,) in db.execute('SELECT data FROM study_mistakes WHERE player=?', (player,))]
        unresolved = [r for r in rows if not r['mastered']]
        unresolved.sort(key=lambda r: (bool(previous and r['lastRound'] == previous), r['count'], r['lastWrong']), reverse=True)
        return unresolved

    def answer(self, player, row, value, event, round_id, practice=False):
        text(event, 256, '作答编号')
        if round_id is not None:
            text(round_id, 256, '小局编号')
        with self.transaction() as db:
            if db.execute('SELECT 1 FROM study_events WHERE player=? AND event=?', (player, event)).fetchone():
                return
            item_id = text(row.get('id'), 2000, '题目编号')
            found = db.execute('SELECT data FROM study_mistakes WHERE player=? AND id=?', (player,item_id)).fetchone()
            item = json.loads(found[0]) if found else None
            if practice:
                if not item:
                    raise RecordError('错题不存在')
                row = item
            if value not in row['options']:
                raise RecordError('所选答案无效')
            correct = value == row['answer']
            db.execute('INSERT INTO study_events VALUES (?,?)', (player,event))
            db.execute("""INSERT INTO study_stats VALUES (?,?,1,?)
                ON CONFLICT(player,subject) DO UPDATE SET total=total+1,correct=correct+excluded.correct""",
                (player,row['subject'],int(correct)))
            if round_id and not practice:
                db.execute('UPDATE players SET current_round=? WHERE player=?', (round_id,player))
            day = self.today().isoformat()
            if not correct:
                item = dict(row, wrong=value, count=(item['count'] if item else 0)+1, days=[], mastered=False,
                            lastRound=round_id, lastWrong=day, masteredOn=None)
            elif item and not item['mastered']:
                if day not in item['days']:
                    item['days'].append(day)
                if len(item['days']) >= 2:
                    item.update(mastered=True, masteredOn=day)
            if item:
                db.execute('INSERT OR REPLACE INTO study_mistakes VALUES (?,?,?)', (player,item_id,pack(item)))

    def read(self, player):
        with closing(self.connect()) as db, db:
            db.execute('BEGIN')
            (previous,) = db.execute('SELECT current_round FROM players WHERE player=?', (player,)).fetchone()
            mistakes = [json.loads(row[0]) for row in db.execute('SELECT data FROM study_mistakes WHERE player=?', (player,))]
            stats = {s:dict(total=0, correct=0) for s in SUBJECTS}
            for subject,total,correct in db.execute('SELECT subject,total,correct FROM study_stats WHERE player=?', (player,)):
                stats[subject] = dict(total=total, correct=correct)
        return dict(mistakes=mistakes, stats=stats, previousRound=previous)

    def week(self):
        day = self.today()
        return (day-timedelta(days=day.weekday())).isoformat()

    @staticmethod
    def standings(db, grade, week):
        return db.execute("""
            WITH games AS (SELECT player, points,
                ROW_NUMBER() OVER(PARTITION BY player ORDER BY points DESC, match) AS n
                FROM weekly_results WHERE grade=? AND week=?),
            totals AS (SELECT player, SUM(points) AS score FROM games WHERE n<=5 GROUP BY player)
            SELECT player,name,avatar,score,RANK() OVER(ORDER BY score DESC)
            FROM totals JOIN players USING(player) ORDER BY score DESC,name,player
            """, (grade,week)).fetchall()

    def board(self, player, grade):
        if grade not in GRADES:
            raise RecordError('请选择年级')
        week = self.week()
        with closing(self.connect()) as db:
            entries = self.standings(db, grade, week)
        rows = []
        own = None
        for ident,name,avatar,score,rank in entries:
            entry = dict(name=name,avatar=avatar,score=score,rank=rank,mine=player==ident)
            if rank<=10:
                rows.append(entry)
            if ident==player:
                own = entry
        return dict(rows=rows,own=own,week=week)

    def award(self, match, players, grade, winner):
        if grade not in GRADES or not all(players) or players[0]==players[1]:
            return [None,None]
        week = self.week()
        with self.transaction() as db:
            existing = dict(db.execute('SELECT player,receipt FROM weekly_results WHERE match=?', (match,)))
            if existing:
                return [json.loads(existing[p]) for p in players]
            before = {p:(s,r) for p,_,_,s,r in self.standings(db,grade,week)}
            points = [10 if side==winner else 3 for side in (0,1)]
            for player,score in zip(players,points):
                db.execute('INSERT INTO weekly_results VALUES (?,?,?,?,?,?)', (match,player,grade,week,score,'{}'))
            after = {p:(s,r) for p,_,_,s,r in self.standings(db,grade,week)}
            receipts = []
            for player,score in zip(players,points):
                prev,rank = before.get(player,(0,None))
                total,new_rank = after[player]
                receipt = dict(points=score,before=prev,after=total,rankBefore=rank,rankAfter=new_rank)
                receipts.append(receipt)
                db.execute('UPDATE weekly_results SET receipt=? WHERE match=? AND player=?', (pack(receipt),match,player))
            return receipts

    def request(self, data):
        op = data.get('op')
        if op=='board' and data.get('key') is None:
            return self.board(None,data.get('grade'))
        if op not in ('board','read','practice','localAnswer'):
            raise RecordError('操作无效')
        player,_ = self.identify(data)
        if op=='board':
            return self.board(player,data.get('grade'))
        if op=='practice':
            self.answer(player, {'id':data.get('id')}, data.get('value'),
                        'practice/'+text(data.get('event',uuid.uuid4().hex), 240, '作答编号'), None, practice=True)
        if op=='localAnswer':
            row = rendered_row(data.get('row'))
            self.answer(player,row,data.get('value'),'local/'+text(data.get('event'),240,'作答编号'),data.get('round'))
        return self.read(player)
