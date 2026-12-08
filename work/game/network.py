from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path
from player_records import RecordError, profile_id
import json
import random
import re
import unicodedata
import secrets
import threading
import time

from hero_packs import validate_packs, RULES as HERO_RULES

TIMING=json.loads(Path(__file__).with_name('combat-timing.json').read_text())
HEROES={h['id']:TIMING['super'][h['id']]['duration'] for h in HERO_RULES['arenaBuiltin']}


def move_total_ms(hero, spell, variant, counter=False, ko=False, compact=False):
    plan=TIMING['super'][hero] if spell else TIMING['normal'][variant]
    pace=TIMING['compact'] if compact else TIMING
    stops=([TIMING['superStop']]*(len(plan['times'])-1)+[TIMING['superFinal']]
           if spell else list(plan['stops']))
    tail=0
    if ko:
        stops[-1]=TIMING['superKO' if spell else 'normalKO']
        tail=min(TIMING['slowTail'],plan['duration']-plan['times'][-1])*(pace['slowFactor']-1)
    elif counter and not spell:
        stops[-1]+=TIMING['counterExtra']
    return plan['duration']+sum(stops)+tail+(pace['superFreeze'] if spell else 0)


MAX_HP=500
WINS_TO_MATCH=2
SUBJECTS = ['语文','数学','英语']

@lru_cache(maxsize=2)
def content(name):
    return json.loads(Path(__file__).with_name(name).read_text(encoding='utf-8'))


def meaning_for(row):
    own=row.get('meaning')
    if isinstance(own,str) and own.strip():
        return own.strip()
    return content('quiz-content.json').get(row['q'].strip().lower())


def playable(row):
    return row.get('kind')!='spelling' or bool(meaning_for(row))


def battle_category(row):
    if row['subject']!='英语':return 'choice'
    kind=row.get('kind')
    if kind in ('vocabulary','spelling'):return 'vocabulary'
    if kind=='phrase' or re.search('词组|短语',row['unit']):return 'phrase'
    if kind=='sentence' or re.search('句子|句型',row['unit']):return 'sentence'
    return 'choice'


# A word may belong to several groups. Exclude intersections in either quiz direction.
SYNONYM_GROUPS=(
    'hello hi', 'goodbye bye', 'mother mom', 'father dad', 'grandmother grandma',
    'grandfather grandpa', 'infant baby', 'small little tiny', 'big large', 'nice good',
    'see look watch observe', 'listen hear', 'speak say tell talk', 'like love enjoy',
    'get take receive', 'make create produce build', 'home house',
    'picture photo photograph image drawing painting', 'road street avenue highway path',
    'shop store market', 'forest wood jungle', 'pool pond', 'stone pebble rock', 'cup glass',
    'cap hat', 'blanket cover', 'scared afraid', 'glad happy pleased cheerful', 'present gift',
    'package parcel', 'bag backpack', 'gather collect', 'start begin', 'end finish complete',
    'reach arrive', 'below under', 'above over', 'beside near by', 'round circle',
    'line thread string', 'father dad parent', 'mother mom parent', 'sometimes occasionally',
    'silly stupid', 'clever wise', 'difficult hard', 'pretty cute beautiful',
    'nice kind friendly', 'large big huge', 'fast quick', 'strong powerful', 'almost nearly',
    'maybe perhaps probably', 'too also', 'and with', 'because since', 'very quite really',
    'usually often', 'choose select', 'argue debate discuss', 'attend join participate',
    'act behave', 'please satisfy', 'affect influence', 'check examine', 'reply answer',
    'country nation', 'visitor tourist guest', 'job profession occupation career',
    'duty responsibility', 'skill talent ability', 'newspaper magazine journal',
    'reporter journalist', 'cardboard board', 'college university', 'trouble difficulty',
    'region area district', 'luggage baggage suitcase', 'coast shore beach',
    'journey trip tour travel', 'holiday festival', 'internet network web',
    'tool device equipment', 'schedule timetable', 'detail fact', 'sunlight sunshine',
    'spirit ghost', 'victory success', 'tale story fiction', 'myth legend',
    'transportation traffic', 'suitable proper', 'ordinary common general', 'condition situation',
    'research study', 'careful cautious', 'funny comic', 'wonder guess', 'solution answer',
    'puzzle mystery', 'motivate encourage', 'result ending', 'offer provide',
    'task assignment homework', 'report record', 'activity action act', 'arrangement plan',
    'connect link', 'function purpose', 'value worth', 'rest break', 'nearby local',
    'international global', 'recommend suggest advise', 'important major', 'select choose choice',
    'hardly almost nearly', 'among between', 'sound audio', 'center middle', 'toward to',
    'far distant', 'ahead front', 'every each', 'several some', 'happy happiness', 'well healthy',
    'match competition game', 'picture painting drawing', 'society community',
    'test exam examination', 'food meal', 'arm hand', 'come arrive', 'out outside',
    'in inside into', 'on onto', 'them they their', 'us we our', 'he him his', 'she her',
    'you your yours', 'my mine me', 'it its', 'idea opinion', 'habit routine', 'problem question',
    'motion movement', 'honor respect admire', 'mother mom mum mommy mummy', 'father dad daddy',
    'autumn fall', 'bike bicycle', 'plane airplane aeroplane', 'movie film', 'pupil student',
    'sofa couch', 'rabbit bunny', 'soccer football', 'pants trousers', 'colour color',
    'grey gray',
)
FAMILIES=defaultdict(set)
for index,group in enumerate(SYNONYM_GROUPS):
    for word in group.split():
        FAMILIES[word].add(index)


def sense_keys(meaning):
    base=re.sub(r'（[^）]*）|\([^)]*\)','',meaning)
    senses={re.sub(r'[\s…。的]','',s) for s in re.split(r'[，,；;、／/]',base)}
    return senses-{''} or {meaning}


def vocabulary_question(row,peers,word_prompt=False):
    word=row['q'].strip()
    meaning=meaning_for(row)
    translations=word_prompt or random.choice((True,False))
    options=[meaning if translations else word]
    words={word.lower()}
    families=set(FAMILIES.get(word.lower(),()))
    senses=sense_keys(meaning)

    def add_candidates(candidates):
        for other_word,other_meaning in random.sample(candidates,len(candidates)):
            key=other_word.lower()
            other_families=FAMILIES.get(key,())
            other_senses=sense_keys(other_meaning)
            if key in words or not senses.isdisjoint(other_senses) or not families.isdisjoint(other_families):continue
            options.append(other_meaning if translations else other_word)
            words.add(key)
            families.update(other_families)
            senses.update(other_senses)
            if len(options)==4:return

    for same_unit in (False,True):
        add_candidates([(w,m) for w,m,unit in peers if (unit==row['unit'])==same_unit])
        if len(options)==4:break
    if len(options)<4:add_candidates(list(content('quiz-content.json').items()))
    prompt=word if translations else meaning
    return dict(kind='vocabulary',q=prompt,options=options,answer=0,subject='英语')


def draw_family(row):
    if row.get('family'):return row['family']
    stem=unicodedata.normalize('NFKC',row['q'].strip())
    if row['subject']=='数学':return re.sub(r'\s+','',re.sub(r'\d+(?:\.\d+)?','#',stem))
    if row['subject']=='语文' and re.search('上一句|下一句',stem):return '诗句衔接'
    if row['subject']=='英语':
        word=r"[a-z]+(?:[-'][a-z]+)*"
        prompt=re.sub(r"^[“‘\"']?([A-Za-z][A-Za-z’' .-]*?)[”’\"']?\s*是(?:什么意思|什么)\s*[？?]?$",r'\1',stem).strip()
        if re.fullmatch(word,prompt,re.I):return 'word:'+prompt.lower()
        answer=row['options'][row['answer']]
        if re.search('[\u3400-\u9fff]',prompt) and re.fullmatch(word,answer,re.I):return 'word:'+answer.lower()
    return ''

class BattleDraw:
    def __init__(self,rows,progress=None):
        self.rows=rows
        self.progress=progress if progress is not None else {}
        ids={row['id'] for row in rows}
        self.seen=[set(keys)&ids for keys in self.progress.get('seen',[[],[]])]
        self.recent=[key for key in self.progress.get('recent',[]) if key in ids]
        self.subject_turn={}
        self.type_turn={}
        self.unit_turn={}
        self.difficulty_turn={}
        self.last=list(self.progress.get('last',[None,None]))
        self.turn=0
        self.by_id={r['id']:r for r in rows}
        self.families={r['id']:draw_family(r) for r in rows}
        self.vocabulary_by_grade=defaultdict(list)
        self.reserved_prompts={r['q'].strip().lower() for r in rows if r['subject']=='英语'}
        self.gloss_counts=Counter(meaning_for(r) for r in rows if r.get('kind')=='spelling')
        for row in rows:
            if row.get('kind')=='spelling':
                self.vocabulary_by_grade[row['grade']].append((row['q'].strip(),meaning_for(row),row['unit']))

    def pick(self,rows,other,partner=None):
        def prefer(candidates,test):
            return [r for r in candidates if test(r)] or candidates

        rows=prefer(rows,lambda r:r['id']!=self.last[1-other])
        rows=prefer(rows,lambda r:r['id'] not in self.seen[other])
        cooldown=min(12,len(self.rows)//2)
        recent=set(self.recent[-cooldown:]) if cooldown else set()
        rows=prefer(rows,lambda r:r['id'] not in recent)
        if partner:
            rows=prefer(rows,lambda r:r['q']!=partner['q'])
            rows=prefer(rows,lambda r:r['subject']==partner['subject'])
            rows=prefer(rows,lambda r:battle_category(r)==battle_category(partner))
        last_family=self.families.get(self.last[1-other])
        rows=prefer(rows,lambda r:not self.families[r['id']] or self.families[r['id']]!=last_family)
        recent_families={self.families[key] for key in self.recent[-4:]}
        if partner:recent_families.add(self.families[partner['id']])
        rows=prefer(rows,lambda r:not self.families[r['id']] or self.families[r['id']] not in recent_families)
        def rank(r):
            return (self.subject_turn.get(r['subject'],0),
                    self.type_turn.get((r['subject'],battle_category(r)),0),
                    self.unit_turn.get((r['subject'],r.get('topic') or r.get('unit')),0),
                    self.difficulty_turn.get(r.get('difficulty'),0))
        best=min(map(rank,rows))
        choices=[r for r in rows if rank(r)==best]
        return random.choice(choices)

    def next_pair(self, forced=None, avoid=None, protected=None):
        forced = forced or [None,None]
        avoid = avoid or [set(),set()]
        protected = protected or [set(),set()]
        available=[]
        for side,used in enumerate(self.seen):
            if len(used)==len(self.rows):used.clear()
            fresh = [r for r in self.rows if r['id'] not in used]
            if avoid[side] or forced[1-side]:
                viable = [r for r in self.rows if r['id'] != forced[1-side]] or self.rows
                acceptable = ([r for r in viable if r['id'] not in avoid[side]]
                              or [r for r in viable if r['id'] not in protected[side]] or viable)
                fresh = [r for r in acceptable if r['id'] not in used] or acceptable
            available.append(fresh)
        first=0 if len(available[0])==1 else 1 if len(available[1])==1 else self.turn%2
        if any(forced):
            first = 0 if forced[0] else 1
            for side in (0,1):
                if forced[side]:
                    available[side] = [self.by_id[forced[side]]]
        other=1-first
        pair=[None,None]
        pair[first]=self.pick(available[first],other)
        rest=[r for r in available[other] if r['id']!=pair[first]['id']]
        if not rest and len(self.rows)>1:
            choices=[r for r in available[first] if r['id']!=pair[first]['id']]
            if choices:
                pair[first]=self.pick(choices,other)
                rest=available[other]
            else:
                rest=[r for r in self.rows if r['id']!=pair[first]['id']]
                safe = [r for r in rest if r['id'] not in avoid[other]]
                # Both fresh lists can end on the same card. Try older safe cards on either seat.
                alt = [r for r in self.rows if r['id'] != pair[first]['id'] and r['id'] not in avoid[first]]
                if not safe and alt and not forced[first]:
                    pair[first]=self.pick(alt,other)
                    rest=available[other]
                else:
                    rest=safe or [r for r in rest if r['id'] not in protected[other]] or rest
        pair[other]=self.pick(rest or available[other],first,pair[first])
        self.remember(enumerate(pair))
        return pair

    def replacement(self,side,previous,opponent,avoid,protected):
        if len(self.seen[side])==len(self.rows):
            self.seen[side].clear()
        choices=[r for r in self.rows if r['id']!=previous] or self.rows
        choices=[r for r in choices if r['id']!=opponent] or choices
        choices=([r for r in choices if r['id'] not in avoid]
                 or [r for r in choices if r['id'] not in protected] or choices)
        row=self.pick([r for r in choices if r['id'] not in self.seen[side]] or choices,1-side)
        self.remember([(side,row)])
        return row

    def remember(self,picked):
        self.turn+=1
        for side,r in picked:
            self.last[side]=r['id']
            self.seen[side].add(r['id'])
            self.recent.append(r['id'])
            self.subject_turn[r['subject']]=self.turn
            self.type_turn[r['subject'],battle_category(r)]=self.turn
            self.unit_turn[r['subject'],r.get('topic') or r.get('unit')]=self.turn
            self.difficulty_turn[r.get('difficulty')]=self.turn
        self.recent=self.recent[-12:]
        self.progress.update(seen=[list(s) for s in self.seen],recent=self.recent,last=self.last)


def review_plan(candidates):
    # If both seats need the same card, give the other seat another card or a later turn.
    plan = {}
    queues = [list(rows) for rows in candidates]
    for turn in (2, 5):
        pair = [None,None]
        first = 1 if queues[1] and 0 < len(queues[1]) < len(queues[0]) else 0
        for side in (first, 1-first):
            pick = next((i for i in queues[side] if i != pair[1-side]), None)
            if pick is not None:
                queues[side].remove(pick)
                pair[side] = pick
        plan[turn] = pair
    return plan


def empty_learning():
    return [dict(wrongIds=[], reviewed=0, correct=0) for _ in (0,1)]


class RoomError(Exception):
    def __init__(self, message, status=409):
        super().__init__(message)
        self.status = status

class Room:
    def __init__(self, load, now=time.time, load_progress=None, save_progress=None, records=None, load_match=None):
        self.load, self.now = load, now
        self.load_match=load_match
        self.records = records
        self.players = [None,None]
        self.profiles = [None,None]
        self.lock = threading.Condition()
        self.version = 0
        self.counts = {}
        self.grade_counts = {}
        self.grade = ''
        self.compact = False
        self.tokens = [None,None]
        self.seen = [0,0]
        self.online = [False,False]
        self.heroes = ['wukong','guanyu']
        self.hero_packs = []
        self.hero_revision = secrets.token_hex(8)
        self.custom_rigs = {}
        self.subjects = SUBJECTS[:]
        self.draw_progress={}
        self.load_progress=load_progress
        self.save_progress=save_progress
        self.lobby()

    def bump(self):
        self.version += 1
        self.lock.notify_all()

    def lobby(self):
        self.phase='lobby'
        self.awards = [None,None]
        self.learning = empty_learning()
        self.match_learning = empty_learning()
        self.round=self.turn=0
        self.history=[]
        self.hp=[MAX_HP,MAX_HP]
        self.charge=[0,0]
        self.correct=[0,0]
        self.choices=[None,None]
        self.qid=''
        self.card_ids=['','']
        self.question_numbers=[0,0]
        self.retry_at=[None,None]
        self.questions=[None,None]
        self.action=None
        self.ready=[False,False]
        self.opens=None
        self.ends=None
        self.match=secrets.token_urlsafe(8)

    def join(self, side, token, takeover=False):
        with self.lock:
            current=self.tokens[side]
            if not takeover and current and current!=token and self.now()-self.seen[side]<18:
                raise RoomError('此席位已在另一浏览器使用，请回到原页面或稍后重试')
            if not current or token!=current:
                if self.phase != 'lobby' and self.players[side]:
                    if not takeover:
                        raise RoomError('原玩家请使用原页面重连，或请主机重新开局')
                    self.lobby()
                self.players[side] = self.profiles[side] = None
                self.tokens[side]=secrets.token_urlsafe(28)
            self.seen[side]=self.now()
            self.online[side]=True
            self.bump()
            self.tick()
            return {'token':self.tokens[side], 'side':side, 'state':self.snapshot(side)}

    def refresh_counts(self):
        with self.lock:
            self.counts={s:0 for s in SUBJECTS}
            self.grade_counts={}
            for row in self.load():
                if not playable(row):continue
                self.counts[row['subject']]+=1
                counts=self.grade_counts.setdefault(row['grade'],dict.fromkeys(SUBJECTS,0))
                counts[row['subject']]+=1
            self.bump()

    def authenticate(self,token):
        if not token or token not in self.tokens:
            raise RoomError('席位已失效，请重新加入',401)
        side=self.tokens.index(token)
        self.seen[side]=self.now()
        if not self.online[side]:
            self.online[side]=True
            self.bump()
        return side

    def tick(self):
        now=self.now()
        for i in (0,1):
            if self.online[i] and now-self.seen[i]>12:
                self.online[i]=False
                self.bump()
        if self.phase=='resolving' and self.ends<=now:
            if min(self.hp)==0:
                winner=int(self.hp[1]>self.hp[0])
                wins=1+sum(r['winner']==winner for r in self.history)
                if wins >= WINS_TO_MATCH and self.records:
                    self.awards = self.records.award(self.match,self.players,self.grade,winner)
                self.history.append(dict(winner=winner,turn=self.turn,hp=self.hp[:]))
                self.phase='finished' if wins>=WINS_TO_MATCH else 'between'
                self.ends=None
            elif self.action.get('resume'):
                self.phase='question'
                self.ends=self.action=None
            else:
                self.draw()
            self.bump()

        if self.phase=='question':
            for side,deadline in enumerate(self.retry_at):
                if deadline is not None and deadline<=now:
                    source=self.battle_draw.replacement(side,self.questions[side]['id'],self.questions[1-side]['id'],
                                                       self.avoid[side],self.protected[side])
                    self.deal_card(side,source,None)
                    self.choices[side]=self.retry_at[side]=None
                    self.card_ids[side]=secrets.token_urlsafe(10)
                    if self.save_progress:self.save_progress(self.draw_key,self.battle_draw.progress)
                    self.bump()

    def snapshot(self,side):
        action=self.action.copy() if self.action else None
        if action and not action.get('resume'):action['answer']=self.answers[side]
        learning = []
        for i,item in enumerate(self.match_learning if self.phase=='finished' else self.learning):
            visible = dict(wrongCount=len(item['wrongIds']), reviewed=item['reviewed'], correct=item['correct'])
            if i==side:
                visible['wrongIds'] = item['wrongIds'][:]
            learning.append(visible)
        return dict(version=self.version,phase=self.phase,round=self.round,turn=self.turn,
                    learningRound=learning, profiles=self.profiles[:], award=self.awards[:],
                    match=self.match,grade=self.grade,compact=self.compact,counts=(self.grade_counts.get(self.grade,dict.fromkeys(SUBJECTS,0)) if self.grade else self.counts).copy(),online=self.online[:],heroes=self.heroes[:],heroRevision=self.hero_revision,heroPacks=self.hero_packs,subjects=self.subjects[:],
                    hp=self.hp[:],charge=self.charge[:],correct=self.correct[:],history=self.history[:],
                    qid=self.card_ids[side],questionNumber=self.question_numbers[side],question=self.questions[side],choices=self.choices[:],
                    action=action,ready=self.ready[:],
                    opens=self.opens,now=self.now())

    def poll(self,token,version):
        with self.lock:
            side=self.authenticate(token)
            self.tick()
            deadline=time.monotonic()+3.2
            while self.version==version:
                wait=deadline-time.monotonic()
                if wait<=0:break
                if self.phase=='resolving':wait=min(wait,max(.001,self.ends-self.now()))
                if self.phase=='question':
                    for deadline_at in self.retry_at:
                        if deadline_at is not None:wait=min(wait,max(.001,deadline_at-self.now()))
                self.lock.wait(wait)
                self.tick()
            if token!=self.tokens[side]:raise RoomError('席位已失效，请重新加入',401)
            return self.snapshot(side)

    def begin(self):
        self.round+=1
        self.learning = empty_learning()
        self.round_id = self.match + '/' + str(self.round)
        self.review_rows = []
        for player in self.players:
            rows = self.records.begin_round(player,self.round_id) if self.records and player else []
            matching = {}
            for row in rows:
                source = self.battle_draw.by_id.get(row['id'])
                if source and (source['grade'],source['subject']) == (row['grade'],row['subject']):
                    matching[row['id']] = row
            self.review_rows.append(matching)
        self.avoid = [set(rows) for rows in self.review_rows]
        self.review_turns = review_plan(self.review_rows)
        self.protected = [{pair[side] for pair in self.review_turns.values() if pair[side]} for side in (0,1)]
        self.hp=[MAX_HP,MAX_HP]
        self.charge=[0,0]
        self.correct=[0,0]
        self.turn=0
        self.question_numbers=[0,0]
        self.draw()

    def deal_card(self,side,source,forced):
        row = source
        review = self.review_rows[side].get(source['id'])
        self.current_review[side] = forced == source['id']
        if review:
            self.protected[side].add(source['id'])
            row = dict(review, answer=review['options'].index(review['answer']))
        elif row.get('kind')=='spelling':
            gloss=meaning_for(row)
            word_prompt=self.battle_draw.gloss_counts[gloss]>1 or gloss.lower() in self.battle_draw.reserved_prompts
            row=vocabulary_question(row,self.battle_draw.vocabulary_by_grade[row['grade']],word_prompt)
        order=random.sample(range(len(row['options'])),len(row['options']))
        if review and order == list(range(len(order))):
            order = order[1:] + order[:1]
        self.answers[side]=order.index(row['answer'])
        self.questions[side]=dict(id=source['id'],studyReview=self.current_review[side],grade=source['grade'],unit=source['unit'],q=row['q'],subject=row['subject'],options=[row['options'][j] for j in order])
        self.question_numbers[side]+=1

    def draw(self):
        self.answers=[None,None]
        self.current_review=[False,False]
        self.questions=[None,None]
        forced = self.review_turns.get(self.turn+1, [None,None])
        for side,source in enumerate(self.battle_draw.next_pair(forced,self.avoid,self.protected)):
            self.deal_card(side,source,forced[side])
        self.turn+=1
        if self.save_progress:self.save_progress(self.draw_key,self.battle_draw.progress)
        self.qid=secrets.token_urlsafe(10)
        self.card_ids=[self.qid,self.qid]
        self.retry_at=[None,None]
        self.choices=[None,None]
        self.ready=[False,False]
        self.opens=self.ends=self.action=None
        self.phase='question'

    def command(self,token,data):
        with self.lock:
            side=self.authenticate(token)
            self.tick()
            name=data.get('name')
            if name in ('start','next','reset','subjects','grade','compact') and side!=0:
                raise RoomError('请由主机操作',403)
            if data.get('match')!=self.match:
                raise RoomError('对局已经更新')
            if name in ('hero','subjects','grade','compact','start','profile') and self.phase!='lobby':
                raise RoomError('请回到开局设置')
            if name=='profile':
                profile = data.get('profile')
                if not isinstance(profile,dict) or 'key' not in profile:
                    raise RoomError('档案无效',400)
                if profile['key'] is None:
                    self.players[side] = self.profiles[side] = None
                else:
                    try:
                        if profile_id(profile['key']) == self.players[1-side]:
                            raise RoomError('双方请选择不同档案')
                        if not self.records:
                            raise RoomError('档案服务未启用')
                        self.players[side],self.profiles[side] = self.records.identify(profile)
                    except RecordError as e:
                        raise RoomError(str(e),400) from e
            elif name=='compact':
                if not isinstance(data.get('compact'),bool):raise RoomError('演出设置无效',400)
                self.compact=data['compact']
            elif name=='grade':
                grade=data.get('grade')
                if grade not in ('','三年级','四年级','五年级','六年级','七年级'):raise RoomError('年级无效',400)
                self.grade=grade
            elif name=='subjects':
                subs=data.get('subjects')
                if not isinstance(subs,list) or any(s not in SUBJECTS for s in subs):
                    raise RoomError('学科无效',400)
                self.subjects=[s for s in SUBJECTS if s in subs]
            elif name=='hero-packs':
                if side!=0:raise RoomError('请由主机启用角色包',403)
                if self.phase!='lobby':raise RoomError('本局角色版本已经锁定')
                try:packs=validate_packs(data.get('packs'),'arena-hero')
                except ValueError as err:raise RoomError(str(err),400) from err
                if packs!=self.hero_packs:
                    self.hero_packs=packs
                    self.hero_revision=secrets.token_hex(8)
                    self.custom_rigs={p['id']:HERO_RULES['types']['arena-hero']['timingHero'] for p in packs}
                    self.heroes=[h if h in HEROES or h in self.custom_rigs else ['wukong','guanyu'][i] for i,h in enumerate(self.heroes)]
            elif name=='hero':
                hero=data.get('hero')
                if not isinstance(hero,str) or (hero not in HEROES and hero not in self.custom_rigs):raise RoomError('英雄无效',400)
                self.heroes[side]=hero
            elif name=='start':
                if not all(self.online):raise RoomError('等待另一位玩家加入')
                used=set()
                self.pool=[]
                candidates,scope=self.load_match() if self.load_match else (self.load(),[])
                for r in candidates:
                    key=(r['subject'],r.get('kind')=='spelling',r['q'].strip().lower())
                    if r['subject'] in self.subjects and (not self.grade or r['grade']==self.grade) and key not in used and playable(r):
                        self.pool.append(r);used.add(key)
                if not self.pool:raise RoomError('请选择有题目的学科')
                self.draw_key=json.dumps([self.grade,*sorted(self.subjects),*scope],ensure_ascii=False)
                if self.draw_key not in self.draw_progress:
                    self.draw_progress[self.draw_key]=self.load_progress(self.draw_key) if self.load_progress else {}
                self.battle_draw=BattleDraw(self.pool,self.draw_progress[self.draw_key])
                self.begin()
            elif name=='next':
                if self.phase!='between' or self.round!=data.get('round'):raise RoomError('回合已更新')
                self.begin()
            elif name=='leave':
                if self.phase!='lobby':raise RoomError('请先返回开局')
                self.online[side]=False;self.tokens[side]=None;self.seen[side]=0
                self.players[side]=self.profiles[side]=None
            elif name=='reset':
                self.lobby()
            elif name=='ultimate':
                if self.phase!='question' or data.get('qid')!=self.card_ids[side] or self.charge[side]<3:
                    return self.snapshot(side)
                if not all(self.online):raise RoomError('等待对手重新连接')
                if self.opens is None or self.now()<self.opens:return self.snapshot(side)
                self.charge[side]=0
                self.animate_hit(side,spell=True)
            elif name in ('ready','answer'):
                if self.phase!='question' or data.get('qid')!=self.card_ids[side]:return self.snapshot(side)
                if name=='ready':
                    if self.ready[side]:return self.snapshot(side)
                    self.ready[side]=True
                    if all(self.ready):self.opens=self.now()+.32
                else:
                    if not all(self.online):raise RoomError('等待对手重新连接')
                    if self.opens is None or self.now()<self.opens or self.choices[side] is not None:return self.snapshot(side)
                    pos=data.get('pos')
                    if type(pos) is not int or pos not in range(len(self.questions[side]['options'])):
                        raise RoomError('选项无效',400)
                    self.record_answer(side,pos)
                    self.choices[side]=pos
                    if pos==self.answers[side]:self.resolve(side)
                    else:
                        self.break_streak(side)
                        if self.choices[1-side] is not None:self.resolve(None)
                        else:self.retry_at[side]=self.now()+.8
            else:raise RoomError('操作无效',400)
            self.bump()
            return self.snapshot(side)

    def record_answer(self,side,pos):
        if not self.players[side] or not self.records:
            return
        q = self.questions[side]
        value = q['options'][pos]
        answer = q['options'][self.answers[side]]
        self.records.answer(self.players[side],dict(q,answer=answer),value,
                            'lan/'+self.match+'/'+self.card_ids[side]+'/'+str(side),self.round_id)
        if value != answer:
            self.avoid[side].add(q['id'])
        for learning in (self.learning[side], self.match_learning[side]):
            if value != answer and q['id'] not in learning['wrongIds']:
                learning['wrongIds'].append(q['id'])
            if self.current_review[side]:
                learning['reviewed'] += 1
                learning['correct'] += int(value==answer)

    def break_streak(self,side):
        if self.charge[side]<3:self.charge[side]=0

    def resolve(self,winner):
        if winner is not None:
            self.correct[winner]+=1
            self.charge[winner]=min(3,self.charge[winner]+1)
        self.animate_hit(winner,spell=False)

    def animate_hit(self,winner,spell):
        at=self.now()
        damage=0
        variant=0
        duration=850
        counter=ko=False
        first=self.hp==[MAX_HP,MAX_HP] and winner is not None
        if winner is not None:
            foe=1-winner
            variant=(self.correct[winner]-1)%3
            damage=min(self.hp[foe],75 if spell else 48)
            self.hp[foe]-=damage
            counter=not spell and self.choices[foe] is not None
            ko=self.hp[foe]==0
            duration=move_total_ms(self.custom_rigs.get(self.heroes[winner],self.heroes[winner]),spell,variant,counter,ko,self.compact)+160
        self.phase='resolving'
        self.action=dict(winner=winner,spell=spell,resume=spell,variant=variant,damage=damage,at=at,counter=counter,ko=ko,first=first,duration=duration-160 if winner is not None else 0)
        self.ends=at+duration/1000
