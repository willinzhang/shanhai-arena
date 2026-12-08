"""Build the standalone single-player and shared-screen demo for GitHub Pages."""
import argparse
import base64
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PAGES = {
    '游戏大厅.html': 'index.html',
    '山海斗场.html': 'arena.html',
    '封神攻城.html': 'siege.html',
    '教师管理.html': 'teacher.html',
    '角色工坊.html': 'hero-workshop.html',
}
WEBP = re.compile(r'data:image/webp;base64,([A-Za-z0-9+/]+={0,2})')


def build(destination):
    destination.mkdir(parents=True, exist_ok=True)
    if any(destination.iterdir()):
        raise SystemExit('请指定空目录，以免将其他文件发布到试玩站。')
    assets = destination / 'assets'
    assets.mkdir()

    def image_url(match):
        data = base64.b64decode(match[1], validate=True)
        name = hashlib.sha256(data).hexdigest() + '.webp'
        path = assets / name
        if not path.exists():
            path.write_bytes(data)
        return 'assets/' + name

    with tempfile.TemporaryDirectory(prefix='arena-pages-') as temp:
        build_dir = Path(temp) / 'build'
        env = dict(os.environ, ARENA_BUILD_DIR=str(build_dir), ARENA_DIST_DIR=str(Path(temp) / 'dist'))
        subprocess.run([sys.executable, '-B', str(ROOT / 'work/game/build.py')], env=env, check=True)
        for source, target in PAGES.items():
            page = (build_dir / source).read_text()
            page = page.replace('<html ', '<html data-static-demo ', 1)
            for old_name, new_name in PAGES.items():
                page = page.replace(old_name, new_name)
            if target == 'index.html':
                page = page.replace('<!--DEMO_GALLERY-->', (ROOT / 'tools/pages-gallery.html').read_text())
            if target == 'siege.html':
                page = re.sub(r'<option value="online">[^<]+</option>', '', page)
            (destination / target).write_text(WEBP.sub(image_url, page))
    shutil.copytree(ROOT / 'docs/media', destination / 'media')
    (destination / '.nojekyll').touch()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination', type=Path)
    build(parser.parse_args().destination.resolve())
