# 山海斗场 · 封神攻城

[![在线试玩](docs/play-online.svg)](https://willinzhang.github.io/shanhai-arena/)

直接在浏览器里玩山海斗场或封神攻城，支持单人挑战电脑和双人同屏。


一套在浏览器中玩的课堂答题游戏。山海斗场把答题变成擂台对战，封神攻城让学生用答题推进战场。大厅提供教师管理、普通题包、角色工坊与攻城媒体题入口。

### 大招实机截图

| 孙悟空 · 大圣擎天 | 关羽 · 青龙偃月 |
| --- | --- |
| [![孙悟空的大圣擎天](docs/media/wukong-super.webp)](docs/media/wukong-super.webp) | [![关羽的青龙偃月](docs/media/guanyu-super.webp)](docs/media/guanyu-super.webp) |

| 闻仲 · 九天神雷 | 哪吒 · 混天绫 |
| --- | --- |
| [![闻仲释放九天神雷](docs/media/wenzhong-super.webp)](docs/media/wenzhong-super.webp) | [![哪吒释放混天绫](docs/media/nezha-super.webp)](docs/media/nezha-super.webp) |

### 对战画面

| 山海斗场 · 答题出招 | 封神攻城 · 答题出兵 |
| --- | --- |
| ![山海斗场实机截图](docs/media/arena.webp) | ![封神攻城实机截图](docs/media/siege.webp) |

[▶ 播放 12 秒实机演示](https://willinzhang.github.io/shanhai-arena/#gameplay)

## 运行两款游戏

使用 Python 3.10 或以上版本，在源码根目录运行。构建和游戏服务仅使用 Python 标准库。

```sh
python3 work/game/build.py
python3 outputs/联机服务/serve.py
```

在主机打开 [游戏大厅](http://127.0.0.1:8196/)。同一局域网内的其他设备打开终端显示的 P2 地址。首次启动会从内置种子创建题库，玩家表为空。端口可通过 ARENA_PORT 配置。

离线体验可直接打开 outputs/游戏大厅.html。离线题包和角色保存在当前浏览器，换设备可通过包文件分享。联网对战与教师媒体题库由游戏服务提供。

## 制作内容

- 普通题包从「教师管理」开始。下载空模板或已填示例，将出题提示词交给 AI。先核对预览中的题干和答案，再决定在哪款游戏启用。项目内附[教师出题技能](.agents/skills/arena-question-author/SKILL.md)。
- 攻城媒体题从联机教师页打开。下载带两段英语 MP3 的[五题示例](work/game/siege-media-templates/example.zip)，可一次导入听力、口语、朗读和背诵。保存需要教师口令。听力题在服务本地判分，语音作答需配置评分服务。详见[媒体出题技能](.agents/skills/siege-media-author/SKILL.md)及[服务配置](work/game/siege-speech-vps.md)。
- 在「角色工坊」选择擂台英雄或攻城主将，用样例填写名称、招式和素材，再预览并保存。两种游戏分别附带[青岚](work/game/hero-templates/qinglan.json)和[云霁](work/game/hero-templates/yunji.json)示例。

## 验证

```sh
python3 work/dev/test_siege_media_batch.py
python3 work/dev/test_siege_speech.py
python3 work/dev/test_hero_packs.py
python3 work/dev/player-records-test.py
```

上述用例使用隔离数据或模拟评分。教师浏览器用例还需 Node.js 20+、Chrome 及 Playwright Core。浏览器不在 macOS 默认安装位置时，通过 CHROME_BIN 指定可执行文件。

```sh
npm ci --prefix work/dev
node work/dev/qa-siege-teacher.cjs
node work/dev/teacher-packs-test.cjs
```

## 构建静态试玩站

运行 `python3 tools/build_pages.py outputs/pages`，把生成的文件部署到静态服务器即可。GitHub Pages 使用本仓库的 `gh-pages` 分支。试玩站的题库和角色保存在访问者自己的浏览器中。

## 导出可独立构建的源码包

```sh
python3 tools/export_source.py outputs/山海斗场-源码.zip --verify
```

脚本只打包[文件清单](tools/source-files.txt)指定的构建输入、源码、测试和说明。它检查归档内容和文件权限，并将 ZIP 解压到新目录，构建两款游戏，检查服务首页、模板和新建玩家库。目标文件须为新文件。验证完成后临时构建会被移除。

## 许可证

本项目原创程序代码采用 [MIT 许可证](LICENSE)。随附第三方库、角色示例、图像、音频与题库的适用范围见[组件与内容授权说明](THIRD_PARTY.md)。
