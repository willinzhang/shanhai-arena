"""Exercise durable learning and scoring using disposable player identities and databases."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'game'))
os.environ.setdefault('ARENA_LAN_IP', 'arena.test')
from network import Room, RoomError
from player_records import PlayerRecords, RecordError, profile_id


GRADE = '三年级'
def profile(n):
    return dict(key=f'{n:032x}',name=f'玩家{n}',avatar='🐲')

def row(n):
    return dict(id=f'q{n}',grade=GRADE,subject='数学',unit='加法',q=f'{n} 加一',options=['甲','乙','丙','丁'],answer=0)

def snapshot(row):
    return dict(row,answer=row['options'][row['answer']])


class RecordsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db_path = Path(self.tmp.name)/'study.sqlite3'
        self.day = date(2026,12,7)
        self.store = PlayerRecords(lambda:sqlite3.connect(self.db_path),lambda:self.day)
        self.store.initialize()
        self.p = [profile(i) for i in (1,2)]
        self.ids = [self.store.identify(p)[0] for p in self.p]

    def local(self, n, value, event, round_id='round-previous',side=0):
        return self.store.request(dict(self.p[side],op='localAnswer',round=round_id,
                                       row=snapshot(row(n)),value=value,event=event,correct=value!='甲'))

    def practice(self,value,event):
        return self.store.request(dict(self.p[0],op='practice',id='q1',value=value,event=event,
                                       row={'answer':value},correct=True))

    def test_daily_mastery_reopening_stats_and_idempotency(self):
        with ThreadPoolExecutor(6) as threads:
            list(threads.map(lambda _:self.local(1,'乙','original'),range(6)))
        result = self.practice('甲','retry-1')
        self.assertEqual(result['previousRound'],'round-previous')
        self.assertEqual(result['mistakes'][0]['days'],['2026-12-07'])
        self.practice('甲','retry-1')
        self.practice('甲','another')
        self.assertFalse(self.store.read(self.ids[0])['mistakes'][0]['mastered'])
        self.day = date(2026,12,8)
        with self.assertRaises(RecordError):
            self.practice('不存在','bad')
        result = self.practice('甲','tomorrow')
        m = result['mistakes'][0]
        self.assertEqual((m['mastered'],m['masteredOn'],m['count'],m['wrong']), (True,'2026-12-08',1,'乙'))
        self.assertEqual(result['stats']['数学'],dict(total=4,correct=3))
        result = self.local(1,'丁','later')
        m = result['mistakes'][0]
        self.assertEqual((m['days'],m['mastered'],m['count'],m['wrong'],m['answer']),([],False,2,'丁','甲'))
        self.assertEqual(m['options'],row(1)['options'])
        self.assertEqual(PlayerRecords(self.store.connect).read(self.ids[0]),result)
        self.assertEqual(self.store.read(self.ids[1])['mistakes'],[])

    def test_board_week_best_five_grade_ties_own_and_concurrency(self):
        with ThreadPoolExecutor(5) as threads:
            receipts = list(threads.map(lambda _:self.store.award('race',self.ids,GRADE,0),range(5)))
        self.assertTrue(all(r==receipts[0] for r in receipts))
        for i in range(4):
            self.store.award(f'loss{i}',self.ids,GRADE,1)
        result = self.store.award('fifth-win',self.ids,GRADE,0)
        self.assertEqual((result[0]['before'],result[0]['after'],result[0]['points']),(22,29,10))
        self.assertEqual((result[1]['before'],result[1]['after'],result[1]['points']),(43,43,3))
        self.assertEqual(self.store.award('wrong-grade',self.ids,'',0),[None,None])
        self.assertEqual(self.store.award('guest',[self.ids[0],None],GRADE,0),[None,None])
        self.assertEqual(self.store.award('same',[self.ids[0]]*2,GRADE,0),[None,None])
        self.assertEqual(self.store.board(None,'四年级')['rows'],[])
        for i in range(3,14):
            other=self.store.identify(profile(i))[0]
            self.store.award(f'tie{i}',[self.ids[0],other],GRADE,1)
        low=self.store.identify(profile(14))[0]
        self.store.award('low',[self.ids[0],low],GRADE,0)
        board=self.store.board(low,GRADE)
        self.assertEqual(len(board['rows']),13)
        self.assertEqual({r['rank'] for r in board['rows']},{1,2,3})
        self.assertEqual(board['own']['rank'],14)
        self.assertTrue(board['own']['mine'])
        self.assertTrue(all(not r['mine'] for r in board['rows']))
        self.assertNotIn(self.p[0]['key'],json.dumps(board))
        self.day=date(2026,12,13)
        self.assertEqual(self.store.board(None,GRADE)['week'],'2026-12-07')
        self.day=date(2026,12,14)
        self.assertEqual(self.store.request(dict(op='board',key=None,grade=GRADE)),dict(week='2026-12-14',own=None,rows=[]))

    def test_http_record_routes_private_profiles_and_guest_board(self):
        import serve
        from http.client import HTTPConnection
        from threading import Thread
        from unittest.mock import patch
        class QuietHandler(serve.Handler):
            def log_message(self,*args):
                pass
        with serve.ThreadingHTTPServer(('127.0.0.1',0),QuietHandler) as http:
            port=http.server_address[1]
            with patch.object(serve,'PORT',port), patch.object(serve,'records',self.store):
                thread=Thread(target=http.serve_forever,daemon=True)
                thread.start()
                def request(data,host='arena.test',origin=None):
                    conn=HTTPConnection('127.0.0.1',port,timeout=5)
                    headers={'Content-Type':'application/json','Host':f'{host}:{port}'}
                    if origin:
                        headers['Origin']=origin
                    conn.request('POST','/api/records',body=json.dumps(data).encode(),headers=headers)
                    response=conn.getresponse()
                    raw=response.read()
                    conn.close()
                    return response.status, json.loads(raw) if response.headers.get_content_type()=='application/json' else None
                try:
                    data=dict(self.p[1],op='localAnswer',round='local1',row=snapshot(row(2)),value='丁',event='e1')
                    self.assertEqual(request(data,host='localhost')[0],200)
                    self.assertEqual(request(dict(self.p[1],op='read'))[1]['mistakes'][0]['wrong'],'丁')
                    self.assertEqual(request(dict(self.p[0],op='read'))[1]['mistakes'],[])
                    self.assertEqual(request(dict(self.p[1],op='practice',id='q2',value='丙',event='e2'))[1]['mistakes'][0]['count'],2)
                    self.assertEqual(request(dict(op='board',key=None,grade=GRADE))[1]['own'],None)
                    self.assertEqual(request(dict(self.p[0],op='read',key='bad'))[0],400)
                    self.assertEqual(request(data,origin='https://other.invalid')[0],403)
                    self.assertEqual(request(dict(data,padding='x'*100000))[0],400)
                finally:
                    http.shutdown()
                    thread.join(2)

    def test_record_schema_preserves_old_bank(self):
        import serve
        from unittest.mock import patch
        with sqlite3.connect(self.db_path) as db:
            db.execute('CREATE TABLE bank(id INTEGER PRIMARY KEY,revision INTEGER,questions TEXT)')
            db.execute('INSERT INTO bank VALUES(1,93,?)',(json.dumps([row(1)]),))
            db.execute('CREATE TABLE bank_packs(name TEXT PRIMARY KEY)')
            db.execute("INSERT INTO bank_packs VALUES ('grade-core-1')")
        with patch.object(serve,'DB',self.db_path):
            serve.initialize()
            serve.initialize()
        with sqlite3.connect(self.db_path) as db:
            self.assertEqual(db.execute('SELECT * FROM bank').fetchall(),[(1,93,json.dumps([row(1)]))])

    def room(self,rows):
        self.now=100.
        self.game=Room(lambda:rows,now=lambda:self.now,records=self.store)
        self.tokens=[self.game.join(i,None)['token'] for i in (0,1)]
        for side in (0,1):
            self.cmd(side,'profile',profile=self.p[side])
        self.cmd(0,'grade',grade=GRADE)

    def cmd(self,side,name,**data):
        return self.game.command(self.tokens[side],dict(name=name,match=self.game.match,qid=self.game.qid,**data))

    def answer_side(self,side,right):
        for i in (0,1):
            self.cmd(i,'ready')
        self.now+=.5
        return self.cmd(side,'answer',pos=(self.game.answers[side]+int(not right))%4)

    def tick(self):
        self.now=self.game.ends+.01
        with self.game.lock:
            self.game.tick()

    def test_authoritative_rounds_private_ids_identity_and_match_awards(self):
        self.room([row(i) for i in range(20)])
        with self.assertRaises(RoomError):
            self.cmd(1,'profile',profile=self.p[0])
        self.assertEqual(self.game.profiles[1]['name'],self.p[1]['name'])
        self.cmd(0,'start')
        self.assertEqual(self.game.join(0,self.tokens[0])['state']['profiles'][0]['name'],self.p[0]['name'])
        with self.assertRaises(RoomError):
            self.cmd(1,'profile',profile={'key':None})
        self.now+=19
        with self.assertRaises(RoomError):
            self.game.join(1,None)
        for s in (0,1):
            self.game.join(s,self.tokens[s])
        self.game.hp[1]=1
        first=self.game.questions[1]['id']
        self.answer_side(1,False)
        self.assertEqual(self.game.snapshot(0)['learningRound'][1],dict(wrongCount=1,reviewed=0,correct=0))
        self.cmd(1,'answer',pos=self.game.answers[1])
        self.assertEqual(self.store.read(self.ids[1])['stats']['数学'],dict(total=1,correct=0))
        self.cmd(0,'answer',pos=self.game.answers[0])
        self.tick()
        self.assertEqual(self.game.phase,'between')
        self.assertEqual(self.store.board(self.ids[0],GRADE)['own'],None)
        self.cmd(0,'next',round=1)
        self.assertEqual(self.game.snapshot(1)['learningRound'][1]['wrongIds'],[])
        self.game.hp[1]=1
        self.answer_side(0,True)
        self.tick()
        self.assertEqual(self.game.phase,'finished')
        st=self.game.snapshot(1)
        self.assertEqual(st['learningRound'][1]['wrongIds'],[first])
        self.assertEqual(st['award'][1]['points'],3)
        self.assertEqual(self.store.board(self.ids[0],GRADE)['own']['score'],10)
        self.assertEqual(self.store.read(self.ids[1])['stats']['数学']['total'],1)
        self.assertNotIn(self.p[0]['key'],json.dumps(st))
        self.assertNotIn(profile_id(self.p[1]['key']),json.dumps(st))
        self.now+=19
        self.game.join(0,None,True)
        self.assertEqual(self.game.phase,'lobby')
        self.assertIsNone(self.game.profiles[0])

    def test_review_turns_private_pools_priority_and_stable_vocabulary(self):
        word = dict(id='english',subject='英语',grade=GRADE,unit='单词',q='apple',kind='spelling',options=['apple'],answer=0)
        self.room([row(i) for i in range(20)]+[word])
        special = dict(word,q='苹果',options=['apple','pear','cat','dog'],answer='apple')
        for side in (0,1):
            for n in range(3):
                self.local(8,'丁',f'high{n}','older',side)
            self.local(7,'丁','latest','last',side)
            self.store.request(dict(self.p[side],op='localAnswer',row=special,value='dog',event='special',round='last'))
            self.local(70,'丁','out-of-scope','last',side)
        self.cmd(0,'start')
        for turn in range(1,11):
            pair=self.game.questions
            self.assertNotEqual(pair[0]['id'],pair[1]['id'])
            for side,q in enumerate(pair):
                if turn in (2,5):
                    self.assertIn(q['id'],('q7','english'))
                    self.assertTrue(self.game.current_review[side])
                    if q['id']=='english':
                        self.assertEqual((q['q'],q['unit'],q['grade']),('苹果','单词',GRADE))
                        self.assertEqual(set(q['options']),set(special['options']))
                        self.assertEqual(q['options'][self.game.answers[side]],'apple')
                else:
                    self.assertNotIn(q['id'],('q7','english','q8','q70'))
            self.game.draw()
        self.assertNotIn('q70',self.game.review_rows[0])

    def test_generated_vocabulary_wrong_from_lan_survives_next_match(self):
        words = [dict(id=w,subject='英语',grade=GRADE,unit='单词',q=w,kind='spelling',options=[w],answer=0)
                 for w in ('apple','pear','cat','dog','tree','rain','blue','red')]
        self.room(words)
        self.cmd(0,'start')
        q=self.game.questions[1]
        correct=q['options'][self.game.answers[1]]
        wrong=q['options'][(self.game.answers[1]+1)%4]
        self.answer_side(1,False)
        persisted=self.store.read(self.ids[1])['mistakes'][0]
        self.assertEqual((persisted['id'],persisted['q'],persisted['options'],persisted['answer'],persisted['wrong']),
                         (q['id'],q['q'],q['options'],correct,wrong))
        self.cmd(0,'reset')
        self.cmd(0,'start')
        self.assertNotEqual(self.game.questions[1]['id'],q['id'])
        self.answer_side(0,True)
        self.tick()
        repeated=self.game.questions[1]
        self.assertEqual((repeated['id'],repeated['q'],set(repeated['options'])),(q['id'],q['q'],set(q['options'])))
        st=self.answer_side(1,True)
        self.assertEqual((st['learningRound'][1]['reviewed'],st['learningRound'][1]['correct']),(1,1))

    def test_both_seats_need_only_same_card(self):
        for side in (0,1):
            self.local(1,'丁','same',side=side)
        self.room([row(i) for i in range(5)])
        self.cmd(0,'start')
        seen=[]
        for turn in range(1,8):
            q=[r['id'] for r in self.game.questions]
            self.assertNotEqual(q[0],q[1])
            seen.extend((turn,s) for s in (0,1) if q[s]=='q1')
            self.game.draw()
        self.assertEqual(seen,[(2,0),(5,1)])


if __name__=='__main__':
    unittest.main()
