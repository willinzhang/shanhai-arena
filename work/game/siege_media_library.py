"""Private siege exercises and teacher uploads. Only public prompts go to browsers."""
import base64
import binascii
import hmac
import hashlib
import io
import json
import os
import re
import sqlite3
import uuid
import zipfile
import zlib
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TYPES = {'listenPicture':'英语','listenDialogue':'英语','oral':'英语','readAloud':'语文','recite':'语文'}
PUBLIC_FIELDS = ('id','type','subject','grade','unit','prompt','choices','choiceLabels','audio','passage')
MAX_AUDIO = 3 * 1024 * 1024


def connect():
    db = sqlite3.connect(os.getenv('SIEGE_MEDIA_DATABASE',str(ROOT/'siege-media.sqlite3')), timeout=5)
    db.execute('CREATE TABLE IF NOT EXISTS exercises (id TEXT PRIMARY KEY, row TEXT NOT NULL, audio BLOB)')
    return db


@lru_cache(maxsize=1)
def bundled():
    return {r['id']:r for r in json.loads((ROOT/'siege-media-bank.json').read_text())}


def find_question(qid):
    if not isinstance(qid,str):
        return None
    if qid in bundled():
        return bundled()[qid]
    with connect() as db:
        item=db.execute('SELECT row FROM exercises WHERE id=?',(qid,)).fetchone()
    return json.loads(item[0]) if item else None


def public_rows():
    with connect() as db:
        custom=[json.loads(r[0]) for r in db.execute('SELECT row FROM exercises ORDER BY rowid')]
    return [{k:r[k] for k in PUBLIC_FIELDS if k in r} for r in [*bundled().values(),*custom]]


def is_teacher(secret):
    key=os.getenv('SIEGE_TEACHER_KEY','')
    return bool(key and isinstance(secret,str) and hmac.compare_digest(key.encode(),secret.encode()))


def get_audio(qid):
    if not re.fullmatch(r'custom-[a-f0-9]{32}',qid):
        return None
    with connect() as db:
        item=db.execute('SELECT audio FROM exercises WHERE id=?',(qid,)).fetchone()
    return item[0] if item else None


def prepare(data, qid, audio=None):
    kind=data.get('type')
    if not isinstance(kind,str) or kind not in TYPES or data.get('grade') not in ('三年级','四年级','五年级','六年级','七年级'):
        raise ValueError('请选择题型和年级')
    def field(k,limit=500):
        v=data.get(k)
        if not isinstance(v,str) or not 0<len(v.strip())<=limit:
            raise ValueError(f'{k} 需填写 1 至 {limit} 个字符')
        return v.strip()
    row=dict(id=qid,type=kind,grade=data['grade'],subject=TYPES[kind],unit='教师题库',prompt=field('prompt'))
    if kind.startswith('listen'):
        choices=data.get('choices')
        if not isinstance(choices,list) or len(choices)!=4 or not all(isinstance(v,str) and 0<len(v.strip())<=80 for v in choices):
            raise ValueError('请填写四个不同选项')
        choices=[v.strip() for v in choices]
        if len(set(choices))!=4 or type(data.get('answerIndex'))!=int or not 0<=data['answerIndex']<4:
            raise ValueError('请检查正确选项和重复选项')
        if audio is None:
            try:
                audio=base64.b64decode(data.get('audioBase64',''),validate=True)
            except (ValueError,binascii.Error,TypeError):
                raise ValueError('请上传 MP3 文件') from None
        if not 4<=len(audio)<=MAX_AUDIO or not (audio.startswith(b'ID3') or (audio[0]==255 and audio[1]&224==224)):
            raise ValueError('请上传 3 MB 以内的 MP3')
        row.update(choices=choices,answerIndex=data['answerIndex'],answer=choices[data['answerIndex']],
                   audio='/api/siege/media/audio/'+qid,script=field('script',1500))
    else:
        row['answer']=field('answer',800)
        if kind=='oral':
            row['rubric']=[{'label':line.strip(),'terms':[]} for line in field('rubric').splitlines() if line.strip()]
        elif kind=='readAloud':
            row['passage']=row['answer']
    return row,audio


def add(data):
    qid='custom-'+uuid.uuid4().hex
    row,audio=prepare(data,qid)
    with connect() as db:
        db.execute('INSERT INTO exercises VALUES (?,?,?)',(qid,json.dumps(row,ensure_ascii=False),audio))
    return {'id':qid}


MAX_BATCH = 12 * 1024 * 1024
MAX_MANIFEST = 512 * 1024
MAX_QUESTIONS = 50
IDENTIFIER = re.compile(r'[a-z][a-z0-9-]{0,63}')
BATCH_FIELDS = {
    'oral': {'answer', 'rubric'},
    'recite': {'answer'},
    'readAloud': {'answer'},
    'listenPicture': {'audio', 'script', 'answerIndex', 'choices'},
    'listenDialogue': {'audio', 'script', 'answerIndex', 'choices'},
}


def valid_id(value):
    return isinstance(value, str) and IDENTIFIER.fullmatch(value)


def batch_entries(package):
    # Read only named entries in memory. Support ZIPs made from the containing folder.
    members = package.infolist()
    if len(members) > 2 * MAX_QUESTIONS + 10:
        raise ValueError('ZIP 内文件过多')
    files = {}
    for member in members:
        path = member.filename
        if path.startswith(('/', '\\')) or '\\' in path or '..' in path.split('/'):
            raise ValueError(f'ZIP 路径无效：{path}')
        if member.is_dir() or '__MACOSX' in path.split('/') or path.split('/')[-1] == '.DS_Store':
            continue
        if member.flag_bits & 1 or member.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
            raise ValueError(f'请使用常规、未加密的 ZIP：{path}')
        if path in files:
            raise ValueError(f'ZIP 文件名重复：{path}')
        files[path] = member
    manifests = [path for path in files if path.split('/')[-1] == 'manifest.json']
    if len(manifests) != 1:
        raise ValueError('ZIP 内需要一份 manifest.json')
    prefix = manifests[0][:-len('manifest.json')]
    if any(not path.startswith(prefix) for path in files):
        raise ValueError('所有题目和音频应放在 manifest.json 所在目录内')
    files = {path[len(prefix):]: entry for path,entry in files.items()}
    if files['manifest.json'].file_size > MAX_MANIFEST or sum(f.file_size for f in files.values()) > MAX_BATCH:
        raise ValueError('题包解压后须在 12 MB 以内，清单最大 512 KB')
    return files


def unpack_batch(raw):
    if len(raw) > MAX_BATCH:
        raise ValueError('ZIP 最大 12 MB')
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as package:
            files = batch_entries(package)
            try:
                manifest = json.loads(package.read(files.pop('manifest.json')).decode('utf-8-sig'))
                json.dumps(manifest,ensure_ascii=False).encode('utf-8')
            except (ValueError, UnicodeError, RecursionError):
                raise ValueError('manifest.json 需要是 UTF-8 编码的有效 JSON') from None
            if not isinstance(manifest, dict) or manifest.get('format') != 'siege-media' or type(manifest.get('version')) is not int or manifest['version'] != 1:
                raise ValueError('manifest.json 请使用 siege-media 格式、版本 1')
            pack_id = manifest.get('packId')
            if not valid_id(pack_id):
                raise ValueError('packId 需以小写字母开头，限 1 至 64 个小写字母、数字或连字符')
            questions = manifest.get('questions')
            if not isinstance(questions, list) or not 1 <= len(questions) <= MAX_QUESTIONS:
                raise ValueError('questions 需要包含 1 至 50 道题目')
            prepared = []
            seen = set()
            for index, item in enumerate(questions, 1):
                ref = item.get('id') if isinstance(item, dict) else None
                if not valid_id(ref):
                    raise ValueError(f'第 {index} 题：id 需以小写字母开头，限 1 至 64 个小写字母、数字或连字符')
                try:
                    if ref in seen:
                        raise ValueError('题目 ID 在本包内重复')
                    seen.add(ref)
                    kind = item.get('type')
                    if not isinstance(kind, str) or kind not in BATCH_FIELDS:
                        raise ValueError('未知题型')
                    extra = item.keys() - ({'id','type','grade','prompt'} | BATCH_FIELDS[kind])
                    if extra:
                        raise ValueError('此题型不支持字段 ' + ', '.join(sorted(extra)))
                    audio = None
                    if kind.startswith('listen'):
                        path = f'audio/{ref}.mp3'
                        if item.get('audio') != path:
                            raise ValueError(f'audio 应填写 {path}')
                        if path not in files:
                            raise ValueError(f'缺少 {path}')
                        entry = files.pop(path)
                        if entry.file_size > MAX_AUDIO:
                            raise ValueError(f'{path} 超过 3 MB')
                        audio = package.read(entry)
                        if not mp3_frame(audio):
                            raise ValueError(f'{path} 没有完整的 MP3 音频帧')
                    qid = 'custom-' + hashlib.sha256(f'{pack_id}/{ref}'.encode()).hexdigest()[:32]
                    row,audio = prepare(item, qid, audio)
                    prepared.append((ref,row,audio))
                except ValueError as err:
                    raise ValueError(f'第 {index} 题（{ref}）：{err}') from None
            if files:
                raise ValueError('ZIP 含未匹配的文件：' + ', '.join(sorted(files)[:3]))
            return prepared
    except (zipfile.BadZipFile, EOFError, zlib.error):
        raise ValueError('ZIP 文件损坏，请重新打包') from None


def mp3_frame(audio):
    # Locate a complete MPEG Layer III frame after an optional ID3v2 tag.
    offset = 0
    if audio.startswith(b'ID3'):
        size = audio[6:10]
        if len(size) != 4 or any(value & 128 for value in size):
            return False
        offset = 10 + sum(value << shift for value,shift in zip(size,(21,14,7,0)))
        if audio[3] == 4 and audio[5] & 16:
            offset += 10
    header = audio[offset:offset+4]
    if len(header) < 4 or header[0] != 255 or header[1] & 224 != 224 or header[1] & 6 != 2:
        return False
    version = (header[1] >> 3) & 3
    rate_index = (header[2] >> 2) & 3
    bitrate_index = header[2] >> 4
    if version == 1 or rate_index == 3 or bitrate_index in (0,15):
        return False
    if version == 3:
        bitrates = (0,32,40,48,56,64,80,96,112,128,160,192,224,256,320)
    else:
        bitrates = (0,8,16,24,32,40,48,56,64,80,96,112,128,144,160)
    samplerate = (44100,48000,32000)[rate_index] // {3:1, 2:2, 0:4}[version]
    length = (144000 if version == 3 else 72000) * bitrates[bitrate_index] // samplerate
    return offset + length + ((header[2] >> 1) & 1) <= len(audio)


def batch(raw, *, save):
    prepared = unpack_batch(raw)
    added = skipped = 0
    review = []
    with connect() as db:
        if save:
            db.execute('BEGIN IMMEDIATE')
        for index,(ref,row,audio) in enumerate(prepared, 1):
            old = db.execute('SELECT row,audio FROM exercises WHERE id=?', (row['id'],)).fetchone()
            if old and (json.loads(old[0]) != row or old[1] != audio):
                raise ValueError(f'第 {index} 题（{ref}）：已导入的同 ID 题目内容不同。请核对原题，新题请分配新 ID')
            if old:
                skipped += 1
            else:
                added += 1
                if save:
                    db.execute('INSERT INTO exercises VALUES (?,?,?)', (row['id'],json.dumps(row,ensure_ascii=False),audio))
            if not save:
                item = dict(ref=ref, type=row['type'], grade=row['grade'], prompt=row['prompt'], answer=row['answer'],
                            exists=bool(old))
                if audio:
                    item.update(script=row['script'], choices=row['choices'], audioBase64=base64.b64encode(audio).decode())
                if 'rubric' in row:
                    item['rubric'] = [rule['label'] for rule in row['rubric']]
                review.append(item)
    result = {'added':added,'skipped':skipped}
    if not save:
        result['questions'] = review
    return result
