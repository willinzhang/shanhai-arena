from pathlib import Path
import base64
import hashlib
import html
import json
import shutil
import os
p=Path(__file__).resolve().parent
hero_dir=p/'hero-templates'
hero_rules=(hero_dir/'rules.json').read_text()
hero_runtime='const HERO_RULES='+hero_rules+';\n'+(p/'hero-packs.js').read_text()+'\n'
hero_examples={game:json.loads((hero_dir/name).read_text()) for game,name in [('arena','qinglan.json'),('siege','yunji.json')]}
hero_workshop=(p/'hero-workshop.html').read_text().replace('/*HERO_RUNTIME*/',hero_runtime).replace('/*HERO_EXAMPLES*/','const HERO_EXAMPLES='+json.dumps(hero_examples)+';')
workshop_scene=base64.b64encode((p/'workshop-art/training-ground.webp').read_bytes()).decode()
workshop_fabric=base64.b64encode((p/'siege-art/map/magic-damask.webp').read_bytes()).decode()
workshop_cast='const SIEGE_ART={"magic-damask":"data:image/webp;base64,'+workshop_fabric+'"};\n'+'\n'.join((p/name).read_text() for name in ('siege-spell-vfx.js','siege-commander-preview.js'))
hero_workshop=hero_workshop.replace('{{WORKSHOP_SCENE}}','data:image/webp;base64,'+workshop_scene).replace('/*WORKSHOP_CAST*/',workshop_cast)
out=p.joinpath('layout.html').read_text()
teacher=(p/'teacher-hub.html').read_text()
for token, filename in [('BLANK_QUIZ_XLSX', '空白题目模板.xlsx'), ('SAMPLE_QUIZ_XLSX', '三科题目示例.xlsx')]:
 template_bytes=(p/'question-templates'/filename).read_bytes()
 uri='data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,'+base64.b64encode(template_bytes).decode()
 out=out.replace('{{'+token+'}}',uri)
 teacher=teacher.replace('{{'+token+'}}',uri)
guide=p.parents[1]/'.agents/skills/arena-question-author/references/AI出题与审题.md'
out=out.replace('{{QUIZ_AUTHOR_GUIDE}}', html.escape(guide.read_text()))

teacher=teacher.replace('{{QUIZ_AUTHOR_GUIDE}}',html.escape(guide.read_text()))
teacher_lib='/* SheetJS Community Edition\n'+(p/'xlsx.LICENSE').read_text()+'\n*/\n'+(p/'xlsx.js').read_text()
teacher=teacher.replace('/*XLSX_LIB*/',teacher_lib.replace('</script','<\\/script'))
teacher=teacher.replace('/*TEACHER_SCRIPT*/','\n'.join((p/n).read_text() for n in ('teaching-content.js','siege-type-policy.js','question-import.js','teacher-hub.js')).replace('</script','<\\/script'))
for token,name in [('STYLE','style.css'),('LIB','xlsx.js'),('ART','art.js'),('DATA','data.js'),('GAME','game.js')]:
 s=(p/name).read_text()
 if token=='STYLE':s+='\n'+(p/'spelling.css').read_text()+'\n'+(p/'cast.css').read_text()+'\n'+(p/'player-panel.css').read_text()
 if token=='DATA':s+='\nconst WORD_MEANINGS='+(p/'quiz-content.json').read_text()+';'
 if token=='ART':s+='\n'+(p/'motions.js').read_text()+'\n'+hero_runtime+(p/'roster.js').read_text()+'\n'+(p/'arsenal.js').read_text()+'\n'+'/*DUEL_CUTS*/\n/*VICTORY_ASSETS*/\n/*CINE_PAINT*/\n/*TWIN_ART*/\n/*HIT_FX_ASSETS*/'
 if token=='GAME':s=s.replace('/*QUIZ_COMMON*/',(p/'quiz-common.js').read_text()).replace('/*MOTION_CODE*/',(p/'hitfx.js').read_text()+'\n'+(p/'motion.js').read_text().replace('/*HURT_CODE*/',(p/'hurt.js').read_text()).replace('/*MONKEY_MOTION*/',(p/'wukong.js').read_text())).replace('/*ARCADE_HUD*/',(p/'arcade-hud.js').read_text()).replace('/*SELECTION_CODE*/',(p/'selection.js').read_text())
 if token=='GAME':s=s.replace('/*VICTORY_CODE*/',(p/'victory-weapon.js').read_text()+'\n'+(p/'victory-crests.js').read_text()+'\n'+(p/'victory.js').read_text()).replace('/*QUESTION_ADMIN*/','\n'.join((p/f).read_text() for f in ('teaching-content.js','question-import.js','library.js'))).replace('/*MATCH_CODE*/',(p/'spelling.js').read_text()+'\n'+(p/'player-study.js').read_text()+'\n'+(p/'match.js').read_text()+'\n'+(p/'multiplayer.js').read_text()+'\n'+(p/'cast.js').read_text()+'\n'+(p/'player-panel.js').read_text()).replace('/*HERO_FINISHERS*/','\n'.join((p/f).read_text() for f in ('finishers.js','cine-intros.js','river-cuts.js','monk-blades.js','spear-cuts.js')))
 if token=='GAME':s=s.replace('/*SFX_CODE*/',(p/'sfx-art.js').read_text()+'\n'+(p/'sfx.js').read_text())
 if token=='LIB':
  s='/* SheetJS Community Edition, Apache 2.0\n'+(p/'xlsx.LICENSE').read_text()+'\n*/\n'+s
 if token!='STYLE':s=s.replace('</script','<\\/script')
 out=out.replace('/*'+token+'*/',s)
delivery=Path(os.environ.get('ARENA_BUILD_DIR',p.parent.parent/'outputs'))
(delivery/'联机服务').mkdir(parents=True,exist_ok=True)
rig_dir=p.parent/'victory'/'rigs'
heroes=[h['id'] for h in json.loads(hero_rules)['arenaBuiltin']]
assets={hero:json.loads((rig_dir/(hero+'.json')).read_text()) for hero in heroes}
assets['seal']='data:image/webp;base64,'+base64.b64encode((rig_dir/'seal.webp').read_bytes()).decode()
embedded='const VICTORY_ART='+json.dumps(assets)+';'
cuts_dir=p.parent/'twin-supers/cuts'
cuts=json.loads((cuts_dir/'manifest.json').read_text())
for cut in cuts.values():
 cut['pages']=['data:image/webp;base64,'+base64.b64encode((cuts_dir/f).read_bytes()).decode() for f in cut['pages']]
portraits={id:'data:image/webp;base64,'+base64.b64encode((p/'cutins'/(id+'.webp')).read_bytes()).decode() for id in heroes}
twin_dir=p.parent/'twin-supers'
props={k:'data:image/webp;base64,'+base64.b64encode((twin_dir/(k+'.webp')).read_bytes()).decode() for k in ('wukong','guanyu','ghosts','dragon')}
ghosts=json.loads((twin_dir/'ghosts.json').read_text())
sparks=json.loads((p/'sparks-art.json').read_text())
combat=(p/'combat-timing.json').read_text()
layout=json.loads((p/'hurt-sheets/layout.json').read_text())
hurt={hero:dict(url='data:image/webp;base64,'+base64.b64encode((p/'hurt-sheets'/(hero+'.webp')).read_bytes()).decode(),cols=2,rows=2,**layout[hero])
      for hero in heroes}
def with_cuts(html):
 html=html.replace('/*HIT_FX_ASSETS*/','const HIT_SPARKS='+json.dumps(sparks)+';const HURT_ART='+json.dumps(hurt)+';const COMBAT_TIMING='+combat+';')
 html=html.replace('/*TWIN_ART*/','const TWIN_ART='+json.dumps(props)+';const STAFF_ECHOES='+json.dumps(ghosts)+';')
 html=html.replace('/*CINE_PAINT*/','const CINE_URLS='+json.dumps(portraits)+';')
 return html.replace('/*DUEL_CUTS*/','const DUEL_CUTS='+json.dumps(cuts,separators=(',',':'))+';')
(delivery/'山海斗场.html').write_text(with_cuts(out.replace('/*VICTORY_ASSETS*/',embedded)).replace('{{HOME_URL}}','游戏大厅.html').replace('{{TEACHER_URL}}','教师管理.html'))
roots=[Path(os.environ.get('ARENA_DIST_DIR',p/'dist')),delivery/'联机服务'/'dist']
for root in roots:(root/'victory').mkdir(parents=True,exist_ok=True)
def external(url):
 data=base64.b64decode(url.split(',',1)[1])
 name=hashlib.sha256(data).hexdigest()[:24]+'.webp'
 for root in roots:
  target=root/'victory'/name
  if not target.exists():target.write_bytes(data)
 return '/victory/'+name
for hero,asset in assets.items():
 if hero=='seal':continue
 if asset.get('sheet'):asset['sheet']=external(asset['sheet'])
 if asset.get('body'):asset['body']=external(asset['body'])
 for layer in ('hand','arm'):
  if asset.get(layer):asset[layer]=external(asset[layer])
 for arm in asset.get('arms',[]):
  arm['image']=external(arm['image'])
  if arm.get('hand'):arm['hand']=external(arm['hand'])
 for weapon in asset.get('weapons',[]):
  if weapon.get('image'):weapon['image']=external(weapon['image'])
assets['seal']=external(assets['seal'])
hosted=out.replace('/*VICTORY_ASSETS*/','const VICTORY_ART='+json.dumps(assets)+';')
for cut in cuts.values():cut['pages']=[external(uri) for uri in cut['pages']]
portraits={id:external(url) for id,url in portraits.items()}
props={key:external(url) for key,url in props.items()}
for sheet in hurt.values():sheet['url']=external(sheet['url'])
for spark in sparks.values():spark['url']=external(spark['url'])
hosted=with_cuts(hosted)
for root in roots:(root/'arena.html').write_text(hosted.replace('{{HOME_URL}}','./').replace('{{TEACHER_URL}}','teacher.html'))
media_templates_out=delivery/'联机服务'/'siege-media-templates'
media_templates_out.mkdir(exist_ok=True)
for filename in ('blank.zip','example.zip'):
 shutil.copyfile(p/'siege-media-templates'/filename,media_templates_out/filename)
for name in ('teaching.py','serve.py','siege_rooms.py','siege_speech.py','siege_media_library.py','siege-media-bank.json','siege-speech-vps.md','network.py','player_records.py','combat-timing.json','quiz-content.json','seed.json'):
 shutil.copyfile(p/name,delivery/'联机服务'/name)

(delivery/'联机服务'/'hero-templates').mkdir(exist_ok=True)
for source in hero_dir.iterdir():
 if source.is_file():shutil.copyfile(source,delivery/'联机服务'/'hero-templates'/source.name)
shutil.copyfile(p/'hero_packs.py',delivery/'联机服务'/'hero_packs.py')
for root in roots:(root/'hero-workshop.html').write_text(hero_workshop)
(delivery/'角色工坊.html').write_text(hero_workshop)

# The launcher and siege game also run directly from disk, without a service.
import re
def siege_uri(path):
 return 'data:image/webp;base64,'+base64.b64encode(path.read_bytes()).decode()
def ui_assets(html):
 return re.sub(r'\{\{ASSET:([a-z0-9-]+\.webp)\}\}',lambda match:siege_uri(p/'siege-ui-art'/match[1]),html)
portal=ui_assets((p/'portal.html').read_text())
battle_art={f.stem:siege_uri(f) for f in sorted((p/'siege-art').rglob('*.webp'))}
siege_scripts=[hero_runtime,(p/'data.js').read_text(),'const WORD_MEANINGS='+(p/'quiz-content.json').read_text()+';',
               'const SIEGE_ART='+json.dumps(battle_art)+';',
               'const SIEGE_CAST_PIVOTS='+(p/'siege-cast-pivots.json').read_text()+';']
from siege_media_library import PUBLIC_FIELDS, bundled
public_bank=[{k:r[k] for k in PUBLIC_FIELDS if k in r} for r in bundled().values()]
audio_bank={f.name:'data:audio/mpeg;base64,'+base64.b64encode(f.read_bytes()).decode() for f in (p/'siege-media-assets').glob('*.mp3')}
siege_scripts += ['const SIEGE_MEDIA_BANK='+json.dumps(public_bank)+';', 'const SIEGE_MEDIA_AUDIO='+json.dumps(audio_bank)+';']
siege_scripts += [(p/name).read_text() for name in ('teaching-content.js','siege-type-policy.js','quiz-common.js','siege-engine.js','siege-online.js','siege-media.js','siege-quiz.js','siege-spell-vfx.js','siege-commander-preview.js','siege-magic.js','siege-render.js','siege-lobby.js','siege.js')]
siege=ui_assets((p/'siege-layout.html').read_text().replace('/*SIEGE_STYLE*/','\n'.join((p/f).read_text() for f in ('siege.css','siege-quiz.css','siege-surface.css','siege-magic.css','siege-board.css','siege-media.css'))))
siege=siege.replace('/*SIEGE_SCRIPT*/','\n'.join(siege_scripts).replace('</script','<\\/script'))
for root in roots:
 shutil.copyfile(p/'siege-teacher.html',root/'siege-teacher.html')
 (root/'teacher.html').write_text(teacher.replace('{{HOME_URL}}','./').replace('{{ARENA_URL}}','arena.html').replace('{{HERO_URL}}','hero-workshop.html'))
 (root/'index.html').write_text(portal.replace('{{HERO_URL}}','hero-workshop.html').replace('{{TEACHER_URL}}','teacher.html').replace('{{ARENA_URL}}','arena.html').replace('{{SIEGE_URL}}','siege.html'))
 (root/'siege.html').write_text(siege.replace('{{HOME_URL}}','./'))
(delivery/'教师管理.html').write_text(teacher.replace('{{HOME_URL}}','游戏大厅.html').replace('{{ARENA_URL}}','山海斗场.html').replace('{{HERO_URL}}','角色工坊.html'))
(delivery/'游戏大厅.html').write_text(portal.replace('{{HERO_URL}}','角色工坊.html').replace('{{TEACHER_URL}}','教师管理.html').replace('{{ARENA_URL}}','山海斗场.html').replace('{{SIEGE_URL}}','封神攻城.html'))
offline_listening={r['id']:{k:r[k] for k in ('answer','script')} for r in bundled().values() if r['type'].startswith('listen')}
offline_keys='const SIEGE_OFFLINE_LISTENING='+json.dumps(offline_listening)+';'
(delivery/'封神攻城.html').write_text(siege.replace('<script>','<script>'+offline_keys,1).replace('{{HOME_URL}}','游戏大厅.html').replace('{{TEACHER_URL}}','教师管理.html'))
