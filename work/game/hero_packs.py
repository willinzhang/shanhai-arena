"""Validate the bounded, declarative hero payload before attaching it to a room."""
import base64
import json
from pathlib import Path
import re
import struct
import zlib

RULES = json.loads((Path(__file__).parent / 'hero-templates/rules.json').read_text())


def check_png(url, width, height):
    if not isinstance(url, str) or not url.startswith('data:image/png;base64,'):
        return False
    try:
        raw = base64.b64decode(url[22:], validate=True)
        if not raw.startswith(b'\x89PNG\r\n\x1a\n') or raw[12:16] != b'IHDR' or raw[16:24] != struct.pack('>II', width, height):
            return False
        # Require ordinary non-interlaced RGB/RGBA PNG, a complete image stream and valid CRCs.
        bits, color, compression, filtering, interlace = raw[24:29]
        if bits != 8 or color not in (2, 6) or any((compression, filtering, interlace)):
            return False
        offset, chunks = 8, []
        while offset + 12 <= len(raw):
            length = int.from_bytes(raw[offset:offset+4], 'big')
            end = offset + 8 + length
            tag = raw[offset+4:offset+8]
            if end+4 > len(raw) or zlib.crc32(raw[offset+4:end]) != int.from_bytes(raw[end:end+4], 'big'):
                return False
            if tag == b'IDAT':
                chunks.append(raw[offset+8:end])
            if tag == b'IEND':
                if length or end+4 != len(raw):return False
                expected = height*(1+width*(4 if color == 6 else 3))
                decoder = zlib.decompressobj()
                pixels = decoder.decompress(b''.join(chunks), expected+1)
                return decoder.eof and not decoder.unused_data and len(pixels) == expected
            offset = end+4
    except (ValueError, zlib.error):
        pass
    return False


def validate_packs(packs, kind):
    if not isinstance(packs, list) or len(packs) > (2 if kind == 'siege-commander' else 12):
        raise ValueError('角色包数量无效')
    rule = RULES['types'][kind]
    fields = {'schemaVersion','id','version','game','type','name','author','license','weapon','spell','color','preset','images'}
    if kind == 'siege-commander':fields.add('side')
    ids, sides = set(), set()
    for i, pack in enumerate(packs, 1):
        prefix = f'角色包第 {i} 项'
        allowed=fields | ({'motion'} if kind=='arena-hero' else set())
        if not isinstance(pack, dict) or not fields.issubset(pack) or set(pack)-allowed:
            raise ValueError(f'{prefix} 字段缺失或包含未知字段')
        if type(pack['schemaVersion']) is not int or pack['schemaVersion'] != 1 or pack['type'] != kind or pack['game'] != rule['game']:
            raise ValueError(f'{prefix} 游戏或格式版本不兼容')
        if any(not isinstance(pack[k], str) or not re.fullmatch(pattern, pack[k]) for k,pattern in (
            ('id',r'[a-z][a-z0-9-]{1,39}'), ('version',r'[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}'), ('color',r'#[0-9a-fA-F]{6}'))):
            raise ValueError(f'{prefix} id、version 或 color 无效')
        for k in ('name','author','license','weapon','spell'):
            v = pack[k]
            if not isinstance(v, str) or not 0 < len(v) <= 60 or not v.strip() or re.search(r'[<>&"\x00-\x1f]', v):
                raise ValueError(f'{prefix} {k} 无效')
        if pack['id'] in (RULES['builtin'] + [h['id'] for h in RULES['arenaBuiltin']]) or pack['id'] in ids or pack['preset'] not in rule['presets']:
            raise ValueError(f'{prefix} id 冲突或 preset 不支持')
        ids.add(pack['id'])
        if kind == 'siege-commander':
            side = pack['side']
            if type(side) is not int or side not in (0,1) or side in sides:
                raise ValueError(f'{prefix} side 无效或重复')
            sides.add(side)
        if 'motion' in pack:
            motion=pack['motion']
            if not isinstance(motion,dict) or set(motion)-rule['defaults'].keys():
                raise ValueError(f'{prefix} motion 包含未知设置')
            for k,v in motion.items():
                if k in ('grip','tip') and not (isinstance(v,list) and len(v)==2 and all(type(n) is int and 0<=n<192 for n in v)):
                    raise ValueError(f'{prefix} motion.{k} 需要格内坐标 [x,y]')
                if k=='hitFrame' and not (type(v) is int and 0<=v<=3):
                    raise ValueError(f'{prefix} motion.hitFrame 应在 0 到 3 之间')
                if k=='sound' and v not in rule['sounds']:
                    raise ValueError(f'{prefix} motion.sound 不支持')
        imgs = pack['images']
        if not isinstance(imgs, dict) or set(imgs) - rule['slots'].keys() or len(json.dumps(pack,ensure_ascii=False,separators=(',',':'))) > RULES['maxChars']:
            raise ValueError(f'{prefix} 素材槽位或包大小无效')
        for slot, url in imgs.items():
            if not check_png(url, RULES['cell']*rule['slots'][slot], RULES['cell']):
                raise ValueError(f'{prefix} images.{slot} 需要规定尺寸的有效 RGB/RGBA PNG')
    if len(json.dumps(packs, ensure_ascii=False,separators=(',',':'))) > RULES['roomChars']:
        raise ValueError('本局角色素材超过容量，请压缩后重试')
    return packs
