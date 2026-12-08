"""Check legacy bank compatibility and English multiple-choice play on the LAN."""
import os
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'game'))
os.environ['ARENA_LAN_IP']='arena.test'
from network import Room, RoomError, BattleDraw, battle_category, vocabulary_question, meaning_for, playable
from serve import valid


def spell(word, grade='七年级'):
    return dict(kind='spelling',id='word-'+word,q=word,options=[word],answer=0,subject='英语',unit='单词',grade=grade)


def mc(q,subject,unit):
    return dict(id=q,q=q,options=['one','two','three','four'],answer=2,subject=subject,unit=unit,grade='六年级')


words=[spell(w) for w in ('hello','hi','mother','mom','apple','April')]
rows=words[:]
assert valid(rows)
for change in (dict(subject='语文'),dict(answer=True),dict(answer=1),dict(options=['chair']),dict(q='two words',options=['two words'])):
    assert not valid([rows[0]|change])
assert valid([mc('test','语文','词语')])
for n in ('词组','句子','旧题'):
    rows.extend([mc(n+str(i),'英语',n) for i in range(3)])
for sub in ('语文','数学'):
    rows.extend([mc(sub+str(i),sub,'练习') for i in range(3)])
unknown=spell('unknowncustomword')
custom=dict(unknown,meaning='海边小屋')
assert not playable(unknown) and playable(custom)
draw=BattleDraw(rows)
for cycle in range(8):
    pairs=[draw.next_pair() for _ in rows]
    assert all(a['id']!=b['id'] for a,b in pairs)
    for side in (0,1):
        assert {p[side]['id'] for p in pairs}=={r['id'] for r in rows}
    first_half=pairs[:len(rows)//2]
    assert len({q['id'] for pair in first_half for q in pair})==2*len(first_half)
for tiny in ([rows[0]],[rows[0],rows[-1]],[rows[0],rows[6],rows[-1]]):
    deck=BattleDraw(tiny)
    for _ in range(30):
        a,b=deck.next_pair()
        assert (a['id']==b['id'])==(len(tiny)==1)

# Directions use actual bilingual entries and synonymous answers never appear together.
directions=set()
for source in words+[custom]:
    for _ in range(20):
        q=vocabulary_question(source,draw.vocabulary_by_grade[source['grade']])
        opts=q['options']
        assert len(opts)==len(set(opts))==4
        assert opts[q['answer']] in (source['q'],meaning_for(source))
        assert not {'hi','hello'}<=set(opts)
        assert not {'mother','mom'}<=set(opts)
        assert q['q'] in (source['q'],meaning_for(source))
        directions.add('中' if q['q']==source['q'] else '英')
assert directions=={'中','英'}

stamp=[0.]
room=Room(lambda:rows+[unknown],now=lambda:stamp[0])
tokens=[room.join(i,None)['token'] for i in range(2)]
def cmd(i,name,**kw):
    return room.command(tokens[i],dict(match=room.match,name=name,qid=room.qid,**kw))
room.refresh_counts()
assert room.grade_counts['七年级']['英语']==len(words)
cmd(0,'grade',grade='七年级');cmd(0,'start')
cmd(0,'ready');cmd(1,'ready');stamp[0]+=1
for side in (0,1):
    q=room.snapshot(side)['question']
    assert len(q['options'])==4 and 'tiles' not in q and 'mask' not in q and 'answer' not in q
for invalid in (dict(word='test'),dict(pos='0'),dict(pos=4),dict(pos=True)):
    try:cmd(0,'answer',**invalid)
    except RoomError as e:assert e.status==400
    else:raise AssertionError('invalid answer accepted')
assert room.choices==[None,None]
original=room.answers[:]
wrong=(original[0]+1)%4
cmd(0,'answer',pos=wrong)
assert room.snapshot(1)['choices']==[wrong,None] and room.snapshot(1)['action'] is None
cmd(0,'answer',pos=original[0]);assert room.phase=='question'
cmd(1,'answer',pos=original[1])
assert room.hp==[452,500] and room.phase=='resolving'
assert all(room.snapshot(i)['action']['answer']==original[i] for i in range(2))
stamp[0]+=3
with room.lock:room.tick()
cmd(0,'ready');cmd(1,'ready');stamp[0]+=1
for i in (0,1):cmd(i,'answer',pos=(room.answers[i]+1)%4)
assert room.action['winner'] is None
stamp[0]+=2
with room.lock:room.tick()
assert room.turn==3
print('LAN English passed: grade/subject rotation, vocabulary/phrase/sentence/choice, meanings, unknown imports, score and retries.')
