"""In-memory two-seat siege rooms. Both browsers replay this ordered, clocked input log."""
from hero_packs import validate_packs
import math
import re
import secrets
import threading
import time

PREFIX = '/api/siege/room/'
MEDIA_TYPES = {'listenPicture', 'listenDialogue', 'oral', 'readAloud', 'recite'}
HEARTBEAT_GRACE = 6
ABANDON_AFTER = 90
LOBBY_LIFETIME = 15 * 60
MAX_ROOMS = 64
MAX_EVENTS = 12000
PAGE = 128
TICKS_PER_SECOND = 60


class RoomError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def integer(value, low, high):
    return type(value) is int and low <= value <= high


def settings(data):
    keys = {'duration', 'gateHp', 'answersPerSkill', 'subject', 'grade', 'types', 'mediaTypes', 'bankVersion'}
    keys.add('commanders')
    if not isinstance(data, dict) or set(data) - keys:
        raise RoomError(400, '房间设置无效。')
    config = dict(data)
    if not (integer(config.get('bankVersion',0), 0, 2**53-1)
            and integer(config.get('duration'), 30, 1800)
            and integer(config.get('gateHp'), 1, 9999)
            and integer(config.get('answersPerSkill'), 1, 99)
            and config.get('subject') in ('英语', '语文', '数学')
            and isinstance(config.get('grade'), str) and len(config['grade']) <= 20):
        raise RoomError(400, '请检查年级、科目和战斗设置。')
    types = config.setdefault('types', ['', ''])
    media = config.setdefault('mediaTypes', [])
    if not (isinstance(types, list) and len(types) == 2
            and all(isinstance(t, str) and re.fullmatch(r'[a-zA-Z0-9_-]{0,40}', t) for t in types)
            and isinstance(media, list) and len(media) <= len(MEDIA_TYPES)
            and all(isinstance(t, str) and t in MEDIA_TYPES for t in media)
            and len(set(media)) == len(media)):
        raise RoomError(400, '题型设置无效。')
    if 'commanders' in config:
        try:validate_packs(config['commanders'],'siege-commander')
        except ValueError as err:raise RoomError(400,str(err)) from err
    return config


class Seat:
    def __init__(self, now):
        self.token = secrets.token_urlsafe(32)
        self.seen = now
        self.ready = False
        self.holds = set()
        self.ack = 0
        self.retired = False


class Room:
    def __init__(self, config, now):
        self.config = config
        self.created = self.updated = now
        self.elapsed = 0.0
        self.seats = [Seat(now)]
        self.events = []

    @property
    def started(self):
        return len(self.seats) == 2 and all(s.ready for s in self.seats)

    @property
    def tick(self):
        return min(self.config['duration'] * TICKS_PER_SECOND,
                   math.floor(self.elapsed * TICKS_PER_SECOND + 1e-7))

    def advance(self, now):
        if self.started and not any(s.holds or s.retired for s in self.seats):
            # A missing heartbeat freezes both clocks at the exact same tick.
            live_until = min(s.seen + HEARTBEAT_GRACE for s in self.seats)
            self.elapsed += max(0, min(now, live_until) - self.updated)
        self.updated = now

    def expired(self, now):
        return (any(now - s.seen >= ABANDON_AFTER for s in self.seats)
                or (not self.started and now - self.created >= LOBBY_LIFETIME)
                or now - self.created >= 4 * 3600)

    def view(self, after, now):
        events = self.events[after:after + PAGE]
        end = after + len(events)
        return dict(started=self.started, joined=len(self.seats) == 2,
                    tick=self.events[end]['tick'] if end < len(self.events) else self.tick,
                    more=end < len(self.events), events=events,
                    absent=[i for i, s in enumerate(self.seats) if not s.retired and now-s.seen >= HEARTBEAT_GRACE],
                    manual=[i for i, s in enumerate(self.seats) if 'manual' in s.holds],
                    media=[i for i, s in enumerate(self.seats) if 'media' in s.holds])

    def command(self, side, cmd):
        seat = self.seats[side]
        if not isinstance(cmd, dict) or not integer(cmd.get('seq'), 1, 1000000):
            raise RoomError(400, '操作序号无效。')
        seq = cmd['seq']
        if seq <= seat.ack:
            return
        if seq != seat.ack + 1:
            raise RoomError(409, '操作顺序不一致，请重新进入房间。')
        kind = cmd.get('kind')
        if kind == 'hold':
            if (set(cmd) != {'kind', 'seq', 'reason', 'on'}
                    or cmd['reason'] not in ('manual', 'media') or type(cmd['on']) is not bool):
                raise RoomError(400, '暂停设置无效。')
            if cmd['on']:
                seat.holds.add(cmd['reason'])
            else:
                seat.holds.discard(cmd['reason'])
        elif kind in ('answer', 'skill'):
            if (kind == 'answer' and (set(cmd) != {'kind', 'seq', 'correct'} or type(cmd['correct']) is not bool)
                    or kind == 'skill' and set(cmd) != {'kind', 'seq'}):
                raise RoomError(400, '作答或施法操作无效。')
            if not self.started:
                raise RoomError(409, '等待两台设备准备就绪。')
            if len(self.events) >= MAX_EVENTS:
                raise RoomError(429, '本局已达到操作上限。')
            # side always comes from the credential, never from the submitted move.
            self.events.append(dict(id=len(self.events)+1, tick=self.tick, side=side, **cmd))
        else:
            raise RoomError(400, '未知的房间操作。')
        seat.ack = seq


class Rooms:
    def __init__(self, clock=time.monotonic):
        self.rooms = {}
        self.clock = clock
        self.lock = threading.Lock()

    def request(self, op, data, token=''):
        if op not in ('create', 'join', 'sync', 'leave', 'bank'):
            raise RoomError(404, '房间接口不存在。')
        if not isinstance(data, dict):
            raise RoomError(400, '请求无效。')
        with self.lock:
            now = self.clock()
            for key, room in list(self.rooms.items()):
                if room.expired(now):
                    del self.rooms[key]
            if op == 'create':
                config = settings(data.get('config'))
                if len(self.rooms) >= MAX_ROOMS:
                    raise RoomError(503, '房间已满，请稍后重试。')
                while True:
                    code = f'{secrets.randbelow(1000000):06d}'
                    if code not in self.rooms:
                        break
                room = self.rooms[code] = Room(config, now)
                side = 0
            else:
                code = data.get('code')
                if not isinstance(code, str) or not re.fullmatch(r'[0-9]{6}', code):
                    raise RoomError(400, '请输入六位房间号。')
                room = self.rooms.get(code)
                if room is None:
                    raise RoomError(410, '房间已关闭或已过期。')
                room.advance(now)
                if op == 'join':
                    if len(room.seats) == 2:
                        raise RoomError(409, '房间已有两位玩家。')
                    room.seats.append(Seat(now))
                    side = 1
                else:
                    side = next((i for i, s in enumerate(room.seats)
                                 if isinstance(token, str) and token.isascii()
                                 and secrets.compare_digest(s.token, token)), None)
                    if side is None:
                        raise RoomError(403, '房间身份无效。')
                    seat = room.seats[side]
                    if op=='bank':return room.config.get('bankVersion',0)
                    if op == 'leave':
                        if data.get('finished') is True and room.started and not room.seats[1-side].retired:
                            # The first player may close the result before the peer's final poll.
                            # Retain the final watermark and log until the peer finishes or the room expires.
                            seat.retired = True
                            seat.seen = now
                            seat.holds.clear()
                        else:
                            del self.rooms[code]
                        return {'closed': True}
                    if seat.retired:
                        raise RoomError(410, '已离开房间。')
                    after = data.get('after', 0)
                    if not integer(after, 0, len(room.events)):
                        raise RoomError(400, '房间记录位置无效。')
                    if 'ready' in data and type(data['ready']) is not bool:
                        raise RoomError(400, '准备状态无效。')
                    seat.seen = now
                    if data.get('ready'):
                        seat.ready = True
                    if 'cmd' in data:
                        room.command(side, data['cmd'])
                    return dict(ack=seat.ack, **room.view(after, now))
            return dict(code=code, side=side, token=room.seats[side].token, config=room.config)


rooms = Rooms()


def handle(handler, path, data):
    try:
        value = rooms.request(path[len(PREFIX):], data, handler.token())
        return handler.json_reply(200, value)
    except RoomError as error:
        return handler.json_reply(error.status, {'error': str(error)})
