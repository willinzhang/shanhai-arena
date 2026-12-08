"""Check the siege room clock, input ordering, seat isolation and retries."""
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
import sys
from threading import Thread
import unittest

GAME = Path(__file__).resolve().parents[1] / 'game'
sys.path.insert(0, str(GAME))
import siege_rooms

CONFIG = dict(duration=30, gateHp=360, answersPerSkill=1, subject='数学', grade='七年级',
              types=['choice','choice'], mediaTypes=['oral', 'listenPicture'])


class RoomTests(unittest.TestCase):
    def setUp(self):
        self.now = 0.
        self.rooms = siege_rooms.Rooms(lambda: self.now)
        self.host = self.rooms.request('create', {'config':CONFIG})
        self.code = self.host['code']
        self.peer = self.rooms.request('join', {'code':self.code})
        self.people = (self.host, self.peer)
        self.sync(0, ready=True)
        self.sync(1, ready=True)

    def sync(self, side, **body):
        return self.rooms.request('sync', {'code':self.code, **body}, self.people[side]['token'])

    def test_simultaneous_inputs_dedup_ownership(self):
        def send(side):
            return self.sync(side, cmd=dict(seq=1,kind='answer',correct=True))
        with ThreadPoolExecutor(4) as pool:
            list(pool.map(send, [0,1,1,0]))
        actions = self.sync(0)['events']
        self.assertEqual([e['id'] for e in actions], [1,2])
        self.assertEqual({e['side'] for e in actions}, {0,1})
        self.assertEqual(self.sync(1)['events'],actions)
        self.assertEqual(self.sync(0,after=2)['events'],[])
        with self.assertRaises(siege_rooms.RoomError):
            self.sync(1,cmd=dict(seq=2,kind='skill',side=0))
        with self.assertRaises(siege_rooms.RoomError):
            self.sync(1,cmd=dict(seq=3,kind='skill'))
        self.assertEqual(self.sync(1,cmd=dict(seq=2,kind='skill'))['events'][-1]['side'],1)

    def test_holds_disconnect_and_expiry(self):
        self.now = 2.
        self.assertEqual(self.sync(0,cmd=dict(seq=1,kind='hold',reason='media',on=True))['tick'],120)
        self.now = 3.
        self.sync(1,cmd=dict(seq=1,kind='hold',reason='media',on=True))
        self.now = 4.
        self.assertEqual(self.sync(0,cmd=dict(seq=2,kind='hold',reason='media',on=False))['media'],[1])
        self.now = 5.
        self.assertEqual(self.sync(1,cmd=dict(seq=2,kind='hold',reason='media',on=False))['tick'],120)
        self.now = 7.
        self.assertEqual(self.sync(0)['tick'],240)
        self.now = 15.
        self.assertEqual(self.sync(0)['absent'],[1])
        self.assertEqual(self.sync(1)['tick'],480)
        self.now = 16.
        self.assertEqual(self.sync(1)['tick'],540)
        self.now = 105.
        with self.assertRaises(siege_rooms.RoomError) as gone:
            self.sync(1)
        self.assertEqual(gone.exception.status,410)

    def test_access_and_limits(self):
        with self.assertRaises(siege_rooms.RoomError):
            self.rooms.request('join', {'code':self.code})
        outsider = self.rooms.request('create',{'config':CONFIG})
        with self.assertRaises(siege_rooms.RoomError):
            self.rooms.request('leave', {'code':self.code}, outsider['token'])
        with self.assertRaises(siege_rooms.RoomError):
            self.rooms.request('create', {'config':{**CONFIG,'mediaTypes':['data:audio/base64,x']}})
        with self.assertRaises(siege_rooms.RoomError):
            self.sync(1,cmd=dict(seq=1,kind='answer',correct=True,audio='audio'))
        self.rooms.request('leave',{'code':self.code},self.host['token'])
        with self.assertRaises(siege_rooms.RoomError):
            self.sync(1)

    def test_paging_watermark(self):
        for i in range(135):
            self.now += .05
            self.sync(0, cmd=dict(seq=i+1,kind='answer',correct=False))
            self.sync(1)
        first = self.sync(0)
        rest = self.sync(0, after=first['events'][-1]['id'])
        self.assertTrue(first['more'])
        self.assertEqual(first['tick'],rest['events'][0]['tick'])
        self.assertEqual(rest['events'][-1]['id'],135)

    def test_two_browsers(self):
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                page = b'<meta charset="utf-8"><div id="card"></div>'
                self.send_response(200)
                self.send_header('Content-Type','text/html;charset=utf-8')
                self.end_headers()
                self.wfile.write(page)

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                siege_rooms.handle(self,self.path,body)

            def json_reply(self, status, body):
                self.send_response(status)
                self.send_header('Content-Type','application/json')
                self.end_headers()
                self.wfile.write(json.dumps(body).encode())

            def token(self):
                return self.headers.get('Authorization','').removeprefix('Bearer ')

            def log_message(self, *_):
                pass

        with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
            thread = Thread(target=server.serve_forever)
            thread.start()
            try:
                subprocess.run(['node', Path(__file__).with_name('qa-siege-online-room.cjs'),
                                f'http://127.0.0.1:{server.server_port}'],check=True,timeout=45)
            finally:
                server.shutdown()
                thread.join()


if __name__ == '__main__':
    unittest.main()
