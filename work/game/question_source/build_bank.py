"""Build the embedded/offline and server seed tables from curated text files."""
from collections import Counter
from pathlib import Path
import hashlib
import json
import re
import unicodedata

SRC = Path(__file__).resolve().parent
GAME = SRC.parent
DELIVERY = GAME.parents[1] / 'outputs' / '联机服务'


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def source(name):
    group = ''
    for line in (SRC / (name + '.txt')).read_text().splitlines():
        if line.startswith('# '):
            group = line[2:]
        elif line.strip():
            yield group, line.split('|')


def uid(prefix, text):
    return prefix + '-' + hashlib.sha256(text.encode()).hexdigest()[:12]


def choice(grade, subject, unit, stem, options, prefix='edu-choice'):
    item_id = uid(prefix, subject + '/' + stem)
    correct = int(item_id[-6:], 16) % 4
    return dict(id=item_id, kind='choice', grade=grade, subject=subject, unit=unit,
                q=stem, options=options[-correct:] + options[:-correct] if correct else options,
                answer=correct)


old = json.loads((SRC / 'legacy.json').read_text())
old_english = [r for r in old if r['subject'] == '英语']
rows = [r for r in old if r['subject'] != '英语']
old_word_ids = {}
for r in old_english:
    stem = r['q']
    word = None
    if re.fullmatch(r'[A-Za-z]+', stem):
        word = stem
    elif m := re.match(r'“([A-Za-z]+)”\s*是', stem):
        word = m[1]
    elif '用英语怎么说' in stem or stem.startswith('Which word means'):
        word = r['options'][r['answer']]
    if word:
        assert word.lower() not in old_word_ids
        old_word_ids[word.lower()] = r['id']
        continue
    overrides = {
        'b2-3': 'A chair is furniture. A ___ is a fruit.',
        'b2-6': 'We borrow books from the ___.',
        'b2-9': 'A ripe banana is usually ___.',
        'g35-2-9': 'One, two, ___, four.',
        'g35-8-10': 'The season after spring is ___.',
    }
    grade = r['grade'] if r['grade'] != '小学' else ('五年级' if r['id'] in ('b2-11', 'b2-12') else '三年级')
    q = overrides.get(r['id'], stem)
    rows.append(dict(r, kind='choice', grade=grade, unit='句子填空', q=q))

seen_words = set()
for grade, (theme, words) in source('words'):
    for word in words.split():
        key = word.lower()
        if key in seen_words:
            continue
        assert re.fullmatch('[a-z]{2,}', key), word
        seen_words.add(key)
        rows.append(dict(id=old_word_ids.get(key, 'edu-spell-' + key), kind='spelling',
                         subject='英语', grade=grade, unit='单词拼写 · ' + theme,
                         q=word, options=[word], answer=0))
assert set(old_word_ids) <= seen_words, set(old_word_ids) - seen_words

for grade, data in source('phrases'):
    assert len(data) == 8
    meanings, phrases = data[::2], data[1::2]
    for index, meaning in enumerate(meanings):
        options = [phrases[index], *(p for i, p in enumerate(phrases) if i != index)]
        rows.append(choice(grade, '英语', '常用词组', meaning, options))

for grade, (q, *options) in source('sentences'):
    rows.append(choice(grade, '英语', '句子填空', q, options))
for group, (q, *options) in source('extended'):
    grade, subject, unit = group.split('|')
    rows.append(choice(grade, subject, unit, q, options))

# Authored four-choice items use the first source option as the key.
# Rotate it in storage so both the bank editor and shuffled matches get a valid answer.
def stem_key(subject, stem):
    text=unicodedata.normalize('NFC',stem).casefold()
    # Ignore layout and sentence punctuation, but keep mathematical operators
    # (including minus and fraction bars) and the structure of equations.
    text=re.sub(r'[\s“”‘’「」『』，。？！、；：,?!;]+','',text)
    return subject,text

existing_stems={stem_key(r['subject'],r['q']) for r in rows}
additions=Counter()
for name in ('chinese-lower','chinese-upper','math-lower','math-upper'):
    for group, (q, correct, a, b, c) in source(name):
        grade,subject,unit=group.split('|')
        key=stem_key(subject,q)
        if key in existing_stems:
            raise ValueError(f'Duplicate stem in {name}: {q}')
        existing_stems.add(key)
        row=choice(grade,subject,unit,q,[correct,a,b,c],prefix='grade-core')
        assert row['options'][row['answer']]==correct
        rows.append(row)
        additions[grade,subject]+=1
for grade in ('三年级','四年级','五年级','六年级','七年级'):
    for subject in ('语文','数学'):
        assert additions[grade,subject] and sum(r['grade']==grade and r['subject']==subject for r in rows)>=100

assert len({r['id'] for r in rows}) == len(rows)
english = [r for r in rows if r['subject'] == '英语']
assert len({r['q'].casefold() for r in english}) == len(english)
for r in rows:
    if r.get('kind') == 'spelling':
        assert r['answer'] == 0 and r['options'] == [r['q']]
    else:
        assert len(r['options']) == len(set(r['options'])) == 4, r
        assert 0 <= r['answer'] < 4
        if r['subject'] == '英语':
            assert all(not re.search('[\u4e00-\u9fff]', s) for s in r['options']), r
            if '句子' in r['unit']:
                assert '___' in r['q'], r
print(Counter(r['grade'] for r in rows if r.get('kind') == 'spelling'))
print(Counter((r['grade'], r['subject'], r['unit']) for r in rows if r.get('kind') == 'choice' and '词组' in r['unit'] or '句子填空' == r['unit']))
print(len(rows), Counter(r['subject'] for r in rows))
for path in (GAME/'seed.json', DELIVERY/'seed.json'):
    path.write_text(compact(rows))
(GAME/'data.js').write_text(
    "const SUBJECTS=['语文','数学','英语'];\n"
    + 'const DEFAULT_QUESTIONS=' + compact(rows) + ';\n'
    + 'const PREVIOUS_BANK_IDS=new Set(' + compact([r['id'] for r in old]) + ');\n'
    + 'const PREVIOUS_ENGLISH=' + compact(old_english) + ';\n'
    + (SRC / 'upgrade.js').read_text())
