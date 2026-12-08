"""Room-side contract and default-art timing regression tests; no database needed."""
import base64
import json
from pathlib import Path
import struct
import sys
import unittest
import zlib

GAME=Path(__file__).resolve().parents[1]/'game'
sys.path.insert(0,str(GAME))
import hero_packs
from network import Room, RoomError, HEROES, TIMING, move_total_ms
from siege_rooms import settings, RoomError as SiegeError


def sample(name):
    return json.loads((GAME/'hero-templates'/f'{name}.json').read_text())


def png(width,height):
    def chunk(tag,data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    head=chunk(b'IHDR',struct.pack('>IIBBBBB',width,height,8,6,0,0,0))
    body=chunk(b'IDAT',zlib.compress(bytes((width*4+1)*height)))+chunk(b'IEND',b'')
    return 'data:image/png;base64,'+base64.b64encode(b'\x89PNG\r\n\x1a\n'+head+body).decode()


class HeroTests(unittest.TestCase):
    def test_examples_images_motion_and_rejections(self):
        p=sample('qinglan')
        p.update(motion={'tip':[172,92],'hitFrame':3,'sound':'hit_pierce'},images={'portrait':png(192,192),'attack':png(768,192)})
        self.assertEqual(hero_packs.validate_packs([p],'arena-hero'),[p])
        for bad in ({'id':'wukong'},{'schemaVersion':2},{'preset':'unsupported'},{'script':'x'},
                    {'images':{'attack':png(192,192)}},{'images':{'idle':'portrait.png'}},
                    {'motion':{'tip':[-1,6]}},{'motion':{'sound':'unknown'}}):
            with self.subTest(bad=list(bad)), self.assertRaises(ValueError):
                hero_packs.validate_packs([{**p,**bad}],'arena-hero')

    def test_host_installs_guest_selects_and_timer_is_shared(self):
        room=Room(lambda:[]);host=room.join(0,'')['token'];peer=room.join(1,'')['token']
        data={'name':'hero-packs','packs':[sample('qinglan')],'match':room.match}
        with self.assertRaises(RoomError):room.command(peer,data)
        state=room.command(host,data)
        self.assertEqual(state['heroPacks'],data['packs'])
        self.assertEqual(room.command(peer,{'name':'hero','hero':'qinglan','match':room.match})['heroes'][1],'qinglan')
        self.assertEqual(set(HEROES),{h['id'] for h in hero_packs.RULES['arenaBuiltin']})
        self.assertTrue(all(TIMING['super'][h]['times'] for h in HEROES))
        self.assertEqual(move_total_ms(room.custom_rigs['qinglan'],True,0),move_total_ms('shaseng',True,0))
        room.phase='question'
        with self.assertRaises(RoomError):room.command(host,{**data,'packs':[]})

    def test_siege_slots_are_unique(self):
        q=sample('yunji')
        config=dict(duration=90,gateHp=360,answersPerSkill=6,subject='数学',grade='',commanders=[q])
        self.assertEqual(settings(config)['commanders'],[q])
        for changed in ([q,{**q,'id':'duplicate-seat'}],[{**q,'side':2}],[{**q,'preset':'bad'}]):
            with self.subTest(), self.assertRaises(SiegeError):settings({**config,'commanders':changed})


if __name__=='__main__':unittest.main()
