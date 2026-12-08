"""Create a local source candidate from a reviewed include list. No network publication."""
import argparse
import io
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DENIED_PARTS = {'.git','.env','.venv','venv','node_modules','__pycache__','.DS_Store','outputs','dist'}
DENIED_EXTENSIONS = {'.db','.pem','.key','.p12','.pfx','.log','.pyc','.onnx','.safetensors','.pt','.mov','.mp4'}
CREDENTIALS = [
    re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----'),
    re.compile(rb"""(?:DASHSCOPE_API_KEY|SIEGE_TEACHER_KEY)["']?\s*[:=]\s*["'](?!unit-test-|qa-|example|placeholder)[A-Za-z0-9_/-]{10,}["']"""),
    re.compile(rb'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b'),
    re.compile(rb'\b(?:gh[pousr]_[0-9a-zA-Z]{32,}|github_pat_[0-9A-Za-z_]{40,}|sk-(?:proj-)?[0-9a-zA-Z_-]{24,})\b'),
]


def check_member(name, data):
    path = PurePosixPath(name)
    if (path.is_absolute() or '..' in path.parts or '\\' in name or DENIED_PARTS.intersection(path.parts)
            or (path.suffix.lower() in DENIED_EXTENSIONS and name != 'docs/media/gameplay.mp4')
            or '.sqlite' in path.name or path.name.startswith('.env.')
            or data.startswith(b'SQLite format 3\x00')):
        raise ValueError(f'不应导出此文件：{name}')
    if any(pattern.search(data) for pattern in CREDENTIALS):
        raise ValueError(f'疑似凭据，需核对文件：{name}')
    if path.suffix.lower() in ('.zip','.xlsx'):
        with zipfile.ZipFile(io.BytesIO(data)) as nested:
            for member in nested.infolist():
                if not member.is_dir():
                    check_member(member.filename, nested.read(member))


def source_files():
    selected = set()
    for line in (ROOT/'tools/source-files.txt').read_text().splitlines():
        pattern = line.strip()
        if not pattern or pattern.startswith('#'):
            continue
        matches = list(ROOT.glob(pattern))
        if not matches:
            raise ValueError(f'清单指定的文件不存在：{pattern}')
        for path in matches:
            if path.resolve() != path or not path.is_file():
                raise ValueError(f'清单需指向工作区内普通文件：{path.relative_to(ROOT)}')
            selected.add(path.relative_to(ROOT))
    return sorted(selected)


def verify(archive_path):
    # Build only from the bytes a recipient actually receives. Discard all runtime data.
    with tempfile.TemporaryDirectory(prefix='arena-source-check-') as tmp:
        checkout = Path(tmp)
        with zipfile.ZipFile(archive_path) as archive:
            archive.extractall(checkout)
        env = {'PATH':os.defpath,'ARENA_LAN_IP':'127.0.0.1','PYTHONDONTWRITEBYTECODE':'1','PYTHONUTF8':'1'}
        subprocess.run([sys.executable,'work/game/build.py'],cwd=checkout,env=env,check=True)
        outputs = checkout/'outputs'
        for name in ['游戏大厅.html','山海斗场.html','封神攻城.html','教师管理.html','角色工坊.html']:
            if (outputs/name).stat().st_size < 1000:
                raise ValueError(f'构建输出无效：{name}')
        service = outputs/'联机服务'
        smoke = """
import json,sqlite3,threading,urllib.request
import serve
assert not serve.DB.exists(), 'initial database already exists'
serve.initialize()
with sqlite3.connect(serve.DB) as db:
    for table in ('players','study_stats','study_mistakes','study_events','weekly_results'):
        assert db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0] == 0, table
assert len(serve.read_rows())>0
serve.room.refresh_counts()
with serve.ThreadingHTTPServer(('127.0.0.1',0),serve.Handler) as server:
    serve.PORT=server.server_port
    server_thread=threading.Thread(target=server.serve_forever,daemon=True)
    server_thread.start()
    try:
        for route in ['/','/arena.html','/siege.html','/teacher.html','/hero-workshop.html','/siege-teacher.html',
                      '/api/siege/media/templates/blank.zip','/api/siege/media/templates/example.zip']:
            with urllib.request.urlopen(f'http://127.0.0.1:{serve.PORT}'+route,timeout=5) as reply:
                assert reply.status==200 and len(reply.read())==int(reply.headers['Content-Length'])>0,route
    finally:
        server.shutdown()
        server_thread.join()
"""
        subprocess.run([sys.executable,'-c',smoke],cwd=service,env=env,check=True)
        env.pop('ARENA_LAN_IP')
        test_dir = checkout/'work/dev'
        tests = [*sorted(test_dir.glob('test_*.py')), test_dir/'player-records-test.py']
        for test in tests:
            subprocess.run([sys.executable,str(test)],cwd=checkout,env=env,check=True)


def export(target, verify_build):
    target = target.resolve()
    if target.exists():
        raise ValueError('目标已存在，请使用新文件名')
    files = source_files()
    target.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as stage:
        candidate = Path(stage)/'source.zip'
        with zipfile.ZipFile(candidate,'w') as archive:
            for path in files:
                name = path.as_posix()
                data = (ROOT/path).read_bytes()
                check_member(name,data)
                member = zipfile.ZipInfo(name)
                member.create_system = 3
                member.external_attr = (stat.S_IFREG | 0o644) << 16
                archive.writestr(member,data,compress_type=zipfile.ZIP_DEFLATED)
        with zipfile.ZipFile(candidate) as archive:
            if archive.testzip() or any((item.external_attr >> 16) != (stat.S_IFREG | 0o644) for item in archive.infolist()):
                raise ValueError('归档完整性或文件权限检查失败')
        if verify_build:
            verify(candidate)
        os.link(candidate,target)
    print(f'{target} · {len(files)} 个文件 · {target.stat().st_size:,} 字节')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--verify',action='store_true',help='从 ZIP 解压到空目录并实际构建、启动隔离服务、运行测试')
    args = parser.parse_args()
    try:
        export(args.output,args.verify)
    except (ValueError,OSError,zipfile.BadZipFile,subprocess.CalledProcessError) as err:
        parser.exit(1,f'导出失败：{err}\n')
