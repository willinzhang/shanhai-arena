# 组件与内容授权说明

项目维护者已确认，本版随附的角色美术、场景、音效、录音和题库可以随完整项目公开分发。根目录的 [MIT 许可证](LICENSE)适用于本项目的原创程序代码。对图像、音频和题库的单独提取、修改或再许可，请以各项明确的授权为准；需要额外授权时请联系维护者。

| 随源码交付的内容 | 可核实的来源 | 授权状态 |
|---|---|---|
| Excel 解析器 work/game/xlsx.js | 文件头注明 SheetJS，库内标明 0.18.5。构建将随附许可嵌入 HTML。 | 项目内附 [Apache License 2.0 原文](work/game/xlsx.LICENSE)。 |
| 早期 Word Arena 参考项目 | 工作区旧版 work/v1/README.md 指向 Finderchangchang/word-arena，旧版附 MIT 许可及作者署名。候选包保留[旧版许可原文](third-party/word-arena.LICENSE)。 | 此声明对应旧版。现版代码与素材需分别确定范围。 |
| 青岚和云霁样例 JSON | work/game/hero-templates 下两个清单分别标注作者“山海斗场示例”与 CC0-1.0。 | [样例授权声明](work/game/hero-templates/LICENSE.txt)涵盖这两个示例配置和 hero-packs.js 中 drawActor 绘制的原创通用角色动作。玩家上传的替换图按其自身许可处理。 |
| 媒体题模板、五题示例及两段示例英语 MP3 | work/game/siege-media-templates 含可编辑清单和音频。两段音频用 eSpeak NG 从清单原文生成。 | 示例声明、音源制作方式见[目录说明](work/game/siege-media-templates/README.md)。 |
| 其他游戏代码与教师工具 | work/game 的 HTML、JavaScript、Python、CSS 和 .agents/skills。 | 原创程序代码采用仓库根目录的 MIT 许可证。 |
| 擂台人物、背景、招式及胜利美术 | work/game 的 art.js、motions.js、arsenal.js、cutins、hurt-sheets、sparks-art.json，以及 work/victory/rigs、work/twin-supers。部分前端文件也内嵌了图片。 | 随本项目公开分发。 |
| 角色工坊演武场背景 | work/game/workshop-art/training-ground.webp，由图像生成工具按山间石台、远山松林和侧亭的场景描述生成。 | 随本项目公开分发。 |
| 攻城场景、角色与界面图 | work/game/siege-art、siege-ui-art；工作区制图脚本 work/dev/bake-siege-casts.py 记录了部分原图与切分方式。 | 随本项目公开分发。 |
| 内置题库、教师 Excel 示例、原有攻城媒体题和录音 | work/game/question_source、seed.json、data.js、quiz-content.json、question-templates、siege-media-bank.json 与 siege-media-assets。 | 随本项目公开分发。 |
| 战斗音效 | work/game/sfx-art.js、sfx.js 和其他战斗演出代码；工作区 build_sfx.py 提供合成及替换录音流程。 | 随本项目公开分发。 |
| 字体和表情图标 | 网页通过 CSS 的字体族和本机 emoji 显示文字，候选包的允许文件中没有独立字体文件。 | 用户设备按其安装字体渲染。已烘焙在图片里的文字与图片一并核对。 |
| 浏览器 QA 依赖 | work/dev/package.json 与锁文件声明 Playwright Core；运行浏览器测试时在本机安装。 | 候选包提供依赖声明；浏览器、node_modules 及测试设备数据由使用者本地准备。 |
