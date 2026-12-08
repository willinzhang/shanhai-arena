"""Serve the self-contained arena and its local shared question bank."""
import json
import os
import re
import sqlite3
import socket
import subprocess
import siege_media_library as media_library
import teaching
import siege_rooms
import siege_speech
from network import Room, RoomError
from player_records import PlayerRecords, RecordError
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copyfileobj
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parent
DB = Path(os.environ.get('ARENA_DATABASE', ROOT / 'questions.sqlite3'))
PORT = int(os.environ.get('ARENA_PORT', '8196'))
SIEGE_ORIGIN=os.getenv('SIEGE_PUBLIC_ORIGIN','').rstrip('/')

def connect():
    return sqlite3.connect(DB, timeout=8)

def initialize():
    records.initialize()
    with connect() as db:
        db.execute('BEGIN IMMEDIATE')
        teaching.initialize(db)
        db.execute('CREATE TABLE IF NOT EXISTS draw_progress (scope TEXT PRIMARY KEY, progress TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS bank (id INTEGER PRIMARY KEY, revision INTEGER, questions TEXT)')
        seed = (ROOT / 'seed.json').read_text()
        db.execute('INSERT OR IGNORE INTO bank VALUES (1, 0, ?)', (seed,))
        db.execute('CREATE TABLE IF NOT EXISTS bank_packs (name TEXT PRIMARY KEY)')
        installed = db.execute("INSERT OR IGNORE INTO bank_packs VALUES ('grade-core-1')").rowcount
        if installed:
            rows = json.loads(db.execute('SELECT questions FROM bank WHERE id=1').fetchone()[0])
            additions = grade_core_additions(rows, json.loads(seed))
            if additions:
                db.execute('UPDATE bank SET revision=revision+1,questions=? WHERE id=1',
                           (json.dumps(rows+additions,ensure_ascii=False,separators=(',',':')),))


def grade_core_additions(rows, seed):
    ids = {r['id'] for r in rows}
    stems = {(r['grade'],r['subject'],r['q'].strip().lower()) for r in rows}
    return [r for r in seed if r['id'].startswith('grade-core-') and r['id'] not in ids
            and (r['grade'],r['subject'],r['q'].strip().lower()) not in stems]


def valid(rows):
    if not isinstance(rows, list) or len(rows) > 100000:
        return False
    ids = set()
    for r in rows:
        if not isinstance(r, dict) or r.get('subject') not in ('语文','数学','英语'):
            return False
        if not all(isinstance(r.get(k),str) and 0 < len(r[k].strip()) <= 2000 for k in ('id','grade','unit','q')):
            return False
        opts,answer = r.get('options'),r.get('answer')
        if r['id'] in ids or type(answer) is not int:
            return False
        if r.get('kind')=='spelling':
            meaning=r.get('meaning','')
            if not isinstance(meaning,str) or len(meaning)>80 or (meaning and not re.search('[\u3400-\u9fff]',meaning)):
                return False
            word=r['q'].strip()
            if r['subject']!='英语' or not re.fullmatch('[a-zA-Z]{1,64}',word) or opts!=[r['q']] or answer!=0:
                return False
        else:
            if not isinstance(opts,list) or len(opts)!=4 or not all(isinstance(v,str) and 0<len(v.strip())<=2000 for v in opts):
                return False
            if len(set(opts))!=4 or answer not in range(4):
                return False
        ids.add(r['id'])
    return True

def read_rows():
    with connect() as db:
        return json.loads(db.execute('SELECT questions FROM bank WHERE id=1').fetchone()[0])

def lan_address():
    if os.getenv('ARENA_LAN_IP'):return os.environ['ARENA_LAN_IP']
    try:
        route=subprocess.check_output(['route','-n','get','default'],text=True)
        nic=next(line.split(':',1)[1].strip() for line in route.splitlines() if 'interface:' in line)
        return subprocess.check_output(['ipconfig','getifaddr',nic],text=True).strip()
    except (OSError,StopIteration,subprocess.SubprocessError):
        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as s:
            s.connect(('192.168.1.1',9))
            return s.getsockname()[0]

LAN=lan_address()
def load_draw_progress(scope):
    with connect() as db:
        row=db.execute('SELECT progress FROM draw_progress WHERE scope=?',(scope,)).fetchone()
        return json.loads(row[0]) if row else {}

def save_draw_progress(scope,progress):
    with connect() as db:
        db.execute('INSERT OR REPLACE INTO draw_progress VALUES (?,?)',(scope,json.dumps(progress,separators=(',',':'))))

records=PlayerRecords(connect)
def published(game, version=None):
    with connect() as db:
        rev, state = teaching.load(db, version)
    return teaching.policy(state, game, rev)

def arena_match():
    with connect() as db:
        db.execute('BEGIN')
        rev,state=teaching.load(db)
        cfg=teaching.policy(state,'arena',rev)
        base=json.loads(db.execute('SELECT questions FROM bank WHERE id=1').fetchone()[0]) if not cfg['only'] else []
    scope=[cfg['pack'],cfg['only'],*cfg['types']] if cfg['pack'] or len(cfg['types'])!=2 else []
    return list(teaching.playable_rows(base,cfg)),scope

def arena_rows():
    return arena_match()[0]

room=Room(arena_rows,load_match=arena_match,records=records,load_progress=load_draw_progress,save_progress=save_draw_progress)

class Handler(BaseHTTPRequestHandler):
    def local_host(self):
        return self.client_address[0]=='127.0.0.1' and self.headers.get('Host') in (f'127.0.0.1:{PORT}',f'localhost:{PORT}')

    def trusted_host(self):
        return self.local_host() or self.headers.get('Host')==f'{LAN}:{PORT}'

    def public_siege(self,path):
        if not SIEGE_ORIGIN.startswith('https://') or self.headers.get('Host')!=urlsplit(SIEGE_ORIGIN).netloc:
            return False
        return path in ('/','/index.html','/siege.html','/hero-workshop.html','/siege-teacher.html','/api/info') or path.startswith('/api/siege/')

    def token(self):
        return self.headers.get('Authorization','').removeprefix('Bearer ')

    def read_body(self,limit):
        size=int(self.headers.get('Content-Length','0'))
        if not 0<size<=limit:raise ValueError()
        data=json.loads(self.rfile.read(size))
        if not isinstance(data,dict):raise ValueError()
        return data

    def do_POST(self):
        path=urlsplit(self.path).path
        public=self.public_siege(path)
        origin=SIEGE_ORIGIN if public else 'http://'+self.headers.get('Host','')
        if not (self.trusted_host() or public) or self.headers.get('Origin') not in (None,origin):
            return self.send_error(403)
        if path in ('/api/siege/media/batch/preview','/api/siege/media/batch/import'):
            if not media_library.is_teacher(self.token()):
                return self.json_reply(403,{'error':'教师口令未配置或不正确'})
            if self.headers.get_content_type()!='application/zip':
                return self.json_reply(415,{'error':'请选择 ZIP 题包'})
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 0<size<=media_library.MAX_BATCH:
                    return self.json_reply(413,{'error':'ZIP 需非空且最大 12 MB'})
                result=media_library.batch(self.rfile.read(size),save=path.endswith('/import'))
            except ValueError as err:
                return self.json_reply(400,{'error':str(err)})
            return self.json_reply(200,result)
        if self.headers.get_content_type()!='application/json':
            return self.send_error(415)
        try:
            if path=='/api/siege/media/add' and not media_library.is_teacher(self.token()):
                return self.json_reply(403,{'error':'教师口令未配置或不正确'})
            limits={'/api/play':1500000,'/api/siege/room/create':1500000,'/api/records':96*1024,'/api/siege/media/grade':siege_speech.MAX_REQUEST_BYTES,
                    '/api/siege/media/add':media_library.MAX_AUDIO*4//3+16000}
            data=self.read_body(limits.get(path,4096))
            if path=='/api/records':
                result=records.request(data)
            elif path=='/api/siege/room/bank':
                try:version=siege_rooms.rooms.request('bank',data,self.token())
                except siege_rooms.RoomError as err:return self.json_reply(err.status,{'error':str(err)})
                return self.json_reply(200,published('siege',version))
            elif path.startswith('/api/siege/room/'):
                if path.endswith('/create') and isinstance(data.get('config'),dict):
                    with connect() as db:
                        data['config']['bankVersion']=db.execute('SELECT MAX(rev) FROM teaching_versions').fetchone()[0]
                return siege_rooms.handle(self,path,data)
            elif path=='/api/siege/media/grade':
                result=siege_speech.grade(data,client_ip=self.client_address[0])
            elif path=='/api/siege/media/add':
                try:result=media_library.add(data)
                except ValueError as err:return self.json_reply(400,{'error':str(err)})
            elif path=='/api/join':
                result=room.join(0 if self.local_host() else 1,self.token(),self.local_host() and data.get('takeover') is True)
            elif path=='/api/play':
                result=room.command(self.token(),data)
            else:return self.send_error(404)
            self.json_reply(200,result)
        except RoomError as err:self.json_reply(err.status,{'error':str(err)})
        except RecordError as err:self.json_reply(400,{'error':str(err)})
        except (ValueError,TypeError):self.send_error(400)

    def json_reply(self, code, value):
        # Avoid retransmitting image data in each long-poll and answer response.
        if isinstance(value,dict):
            nested=isinstance(value.get('state'),dict)
            state=value['state'] if nested else value
            if 'heroPacks' in state and state.get('heroRevision')==self.headers.get('X-Hero-Revision'):
                state={k:v for k,v in state.items() if k!='heroPacks'}
                value={**value,'state':state} if nested else state
        data = json.dumps(value, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urlsplit(self.path).path
        if not (self.trusted_host() or self.public_siege(path)):return self.send_error(403)
        if path=='/api/siege/content':
            return self.json_reply(200,published('siege'))
        if path in ('/api/content/arena','/api/teacher/packs'):
            if not self.local_host():return self.send_error(403)
            if path=='/api/content/arena':return self.json_reply(200,published('arena'))
            with connect() as db:
                rev,state=teaching.load(db)
            return self.json_reply(200,dict(revision=rev,state=state))
        if path in ('/api/siege/media/templates/blank.zip','/api/siege/media/templates/example.zip'):
            template=ROOT/'siege-media-templates'/path.split('/')[-1]
            if not template.is_file():return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type','application/zip')
            self.send_header('Content-Disposition',f'attachment; filename="siege-media-{template.name}"')
            self.send_header('Content-Length',str(template.stat().st_size))
            self.end_headers()
            with template.open('rb') as f:copyfileobj(f,self.wfile)
            return
        if path=='/api/siege/media/status':
            return self.json_reply(200,siege_speech.status())
        if path=='/api/siege/media/catalog':
            return self.json_reply(200,{'questions':media_library.public_rows()})
        if path.startswith('/api/siege/media/audio/'):
            audio=media_library.get_audio(path.rsplit('/',1)[-1])
            if not audio:return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type','audio/mpeg')
            self.send_header('Content-Length',str(len(audio)))
            self.end_headers()
            self.wfile.write(audio)
            return
        if path=='/api/info':
            counts={s:0 for s in ('语文','数学','英语')}
            for q in read_rows():counts[q['subject']]+=1
            return self.json_reply(200,dict(host=self.local_host(),join=(SIEGE_ORIGIN+'/' if self.public_siege(path) else f'http://{LAN}:{PORT}/'),counts=counts))
        if path=='/api/state':
            try:
                version=int(parse_qs(urlsplit(self.path).query).get('since',['-1'])[0])
                return self.json_reply(200,room.poll(self.token(),version))
            except RoomError as err:return self.json_reply(err.status,{'error':str(err)})
            except ValueError:return self.send_error(400)
        if re.fullmatch(r'/victory/[a-f0-9]{24}\.webp',path):
            image=ROOT/'dist'/path[1:]
            if not image.is_file():return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type','image/webp')
            self.send_header('Content-Length',str(image.stat().st_size))
            self.send_header('Cache-Control','public, max-age=31536000, immutable')
            self.end_headers()
            with image.open('rb') as f:copyfileobj(f,self.wfile)
            return
        if path=='/teacher.html' and not self.local_host():return self.send_error(403)
        if path in ('/','/index.html','/teacher.html','/arena.html','/siege.html','/hero-workshop.html','/siege-teacher.html'):
            name = path.strip('/') or 'index.html'
            if name == 'index.html' and {'mode','demo','victory'} & parse_qs(urlsplit(self.path).query).keys():
                name = 'arena.html'
            page = ROOT / 'dist' / name
            if not page.is_file():return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Cache-Control','no-cache')
            self.send_header('Content-Length',str(page.stat().st_size))
            self.end_headers()
            with page.open('rb') as f:
                copyfileobj(f,self.wfile)
        elif path == '/api/questions':
            if not self.local_host():return self.send_error(403)
            with connect() as db:
                rev, data = db.execute('SELECT revision, questions FROM bank WHERE id=1').fetchone()
            self.json_reply(200,{'revision':rev,'questions':json.loads(data)})
        else:
            self.send_error(404)

    def do_PUT(self):
        path=urlsplit(self.path).path
        if path not in ('/api/questions','/api/teacher/packs'):
            return self.send_error(404)
        host = self.headers.get('Host','')
        origin = self.headers.get('Origin')
        if not self.local_host() or (origin and origin != 'http://'+host):
            return self.send_error(403)
        if self.headers.get_content_type() != 'application/json':
            return self.send_error(415)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=24*1024*1024:
                return self.send_error(413)
            record=json.loads(self.rfile.read(size))
            if path=='/api/teacher/packs':
                rev=record['revision']
                if type(rev) is not int:return self.send_error(400)
                with connect() as db:
                    db.execute('BEGIN IMMEDIATE')
                    current=db.execute('SELECT MAX(rev) FROM teaching_versions').fetchone()[0]
                    if current!=rev:return self.json_reply(409,{'error':'配置已更新，请重新载入'})
                    if 'restore' in record:
                        target=record['restore']
                        if type(target) is not int or not 0<=target<rev:return self.send_error(400)
                        _,state=teaching.load(db,target)
                    else:
                        state=record['state']
                        if not teaching.valid(state,valid):return self.json_reply(400,{'error':'题包内容或游戏配置无效'})
                        if not teaching.compatible_siege_formats(state):return self.json_reply(400,{'error':'所选题源无法生成已勾选的攻城题型，请调整题包或攻城题型范围。'})
                    db.execute('INSERT INTO teaching_versions VALUES(?,?)',(rev+1,json.dumps(state,ensure_ascii=False)))
                room.refresh_counts()
                return self.json_reply(200,dict(revision=rev+1))
            rows,rev=record['questions'],record['revision']
            if not valid(rows) or type(rev) is not int:
                raise ValueError()
        except (ValueError,TypeError,KeyError):
            return self.send_error(400)
        with connect() as db:
            changed=db.execute('UPDATE bank SET revision=revision+1,questions=? WHERE id=1 AND revision=?',
                               (json.dumps(rows,ensure_ascii=False),rev)).rowcount
        if changed:room.refresh_counts()
        self.json_reply(200 if changed else 409,{'revision':rev+1} if changed else {'error':'conflict'})

if __name__ == '__main__':
    initialize()
    room.refresh_counts()
    print(f'主机 P1  http://127.0.0.1:{PORT}/\n同一路由器 P2  http://{LAN}:{PORT}/',flush=True)
    ThreadingHTTPServer(('0.0.0.0',PORT),Handler).serve_forever()
