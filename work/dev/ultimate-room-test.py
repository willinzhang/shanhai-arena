"""Run the authoritative room regression with python3 work/dev/ultimate-room-test.py."""
import sys
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'game'))
from network import Room, RoomError


def question(label, subject='数学', grade='三年级'):
    return dict(id=label,subject=subject,grade=grade,unit='练习',q=label,options=['1','2','3','4'],answer=0)


class Game:
    def __init__(self, rows=None):
        self.clock=20.
        self.room=Room(lambda:rows if rows is not None else [question('甲'),question('乙')],lambda:self.clock)
        self.tokens=[self.room.join(i,None)['token'] for i in (0,1)]
        self.cmd(0,'grade',grade='三年级')
        self.cmd(0,'start')
        self.ready()

    def cmd(self,side,name,**data):
        return self.room.command(self.tokens[side],{'name':name,'match':self.room.match,'qid':self.room.snapshot(side)['qid'],**data})

    def ready(self):
        for i in (0,1):self.cmd(i,'ready')
        self.clock+=.4

    def tick(self,seconds):
        self.clock+=seconds
        with self.room.lock:self.room.tick()

    def normal(self,side,correct=True):
        pos=(self.room.answers[side]+int(not correct))%4
        return self.cmd(side,'answer',pos=pos)

    def win(self,side):
        st=self.normal(side)
        assert st['action']['spell'] is False
        self.tick((st['action']['duration']+160)/1000+.001)
        self.ready()

    def cast(self,side):
        return self.cmd(side,'ultimate')


class RoomTest(unittest.TestCase):
    def test_heavy_waits_for_defender_recovery(self):
        g=Game()
        g.win(0)
        g.win(0)
        action=g.normal(0)['action']
        self.assertEqual((action['variant'],action['duration']),(2,1615))
        g.tick(1.016)  # The attacker's guard has returned, the defender is still airborne.
        self.assertEqual(g.room.phase,'resolving')
        g.tick(.760)   # End of action plus the room's 160 ms transition.
        self.assertEqual(g.room.phase,'question')

    def test_streak_and_banked_charge(self):
        g=Game()
        g.win(0)
        g.win(0)
        g.win(1)
        self.assertEqual(g.room.charge,[2,1])
        g.normal(1,False)
        self.assertEqual(g.room.charge,[2,0])
        g.win(0)
        g.normal(0,False)
        self.assertEqual(g.room.charge,[3,0])
        g.win(1)
        self.assertEqual(g.room.charge,[3,1])
        self.assertEqual(g.cast(1)['phase'],'question')

    def test_wrong_answer_redeals_only_that_seat(self):
        g=Game([question(str(i)) for i in range(12)])
        for side in (0,1,1,0):
            before=[g.room.snapshot(i) for i in (0,1)]
            g.normal(side,False)
            g.tick(1)
            mine=g.room.snapshot(side)
            other=g.room.snapshot(1-side)
            self.assertNotEqual(mine['qid'],before[side]['qid'])
            self.assertNotEqual(mine['question']['id'],before[side]['question']['id'])
            self.assertEqual(other['question'],before[1-side]['question'])
            self.assertEqual(other['qid'],before[1-side]['qid'])
            self.assertEqual(mine['choices'],[None,None])
            stale=g.cmd(side,'answer',qid=before[side]['qid'],pos=g.room.answers[side])
            self.assertEqual(stale['phase'],'question')
        self.assertEqual(g.normal(0)['action']['winner'],0)

    def test_resume_without_disclosing_or_resetting_question(self):
        g=Game()
        r=g.room
        for _ in range(3):g.win(0)
        g.normal(0,False)
        saved=(r.qid,r.turn,r.questions[1],r.card_ids[1],r.ready[:],r.opens)
        missed=r.card_ids[0]
        initial_hp=r.hp[:]
        st=g.cast(0)
        self.assertEqual(st['phase'],'resolving')
        self.assertTrue(st['action']['resume'])
        self.assertTrue(st['action']['spell'])
        self.assertNotIn('answer',st['action'])
        self.assertNotIn('answer',r.snapshot(1)['action'])
        self.assertEqual(r.hp,[initial_hp[0],initial_hp[1]-75])
        self.assertAlmostEqual(r.ends-g.clock,(380+3184+3*65+320+160)/1000)
        self.assertEqual(g.cast(0)['version'],st['version'])
        g.tick(r.ends-g.clock-.005)
        self.assertEqual(r.phase,'resolving')
        g.tick(.01)
        self.assertEqual((r.qid,r.turn,r.questions[1],r.card_ids[1],r.ready,r.opens),saved)
        self.assertNotEqual(r.card_ids[0],missed)
        self.assertIsNone(r.choices[0])
        self.assertEqual(r.phase,'question')
        self.assertIsNone(r.action)
        self.assertEqual(g.normal(1)['phase'],'resolving')

    def test_simultaneous_request_and_ko(self):
        g=Game()
        g.room.charge=[3,3]
        g.room.hp=[45,45]
        gate=threading.Barrier(2)
        def cast(i):
            gate.wait()
            return g.cast(i)
        with ThreadPoolExecutor(max_workers=2) as ex:
            a,b=ex.map(cast,(0,1))
        self.assertEqual(a['action'],b['action'])
        self.assertEqual(sorted(g.room.charge),[0,3])
        side=a['action']['winner']
        self.assertEqual(a['action']['damage'],45)
        g.tick(g.room.ends-g.clock-.005)
        self.assertEqual(g.room.phase,'resolving')
        g.tick(.01)
        self.assertEqual(g.room.phase,'between')
        self.assertEqual(g.room.history[0]['winner'],side)
        g.cmd(0,'next',round=1)
        self.assertEqual(g.room.charge,[0,0])


if __name__=='__main__':
    unittest.main()
