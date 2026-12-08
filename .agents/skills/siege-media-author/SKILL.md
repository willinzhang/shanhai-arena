---
name: siege-media-author
description: 为封神攻城教师页创作或修订听词选图、听对话、英语口语、语文朗读和背诵的批量 ZIP 题包。适用于音频对应、审题和导入报错返工。
---

# 攻城媒体题制作

对照[可编辑的五题示例](../../../work/game/siege-media-templates/example/manifest.json)和[空清单](../../../work/game/siege-media-templates/blank/manifest.json)。先确认目标年级、题型、知识点和题量。沿用已有包的 packId 和题目 id。新题采用独立、可读的 ID；两种 ID 均以小写字母开头，仅用小写字母、数字和连字符，最多 64 个字符。

清单用 UTF-8 JSON，顶层 format 为 siege-media，version 为整数 1。questions 按题序排列，每题填 id、type、grade、prompt。grade 使用“三年级”至“七年级”。题干最多 500 字符，避免把答案写入提示。

| 题型 | 必填内容与审核 |
|---|---|
| listenPicture | choices 填四个不同且易辨认的图标，单项最多 80 字符。answerIndex 从 0 数，script 是实际音频逐字原文（最多 1500 字符），audio 填 audio/题目id.mp3。只听录音也能确定唯一正确项。 |
| listenDialogue | 使用同样的听力字段。四个选项只允许一个符合对话。听音逐句核对人物、数字、否定和时间。 |
| oral | answer 填一个自然参考回答（最多 800 字符），rubric 用一个最多 500 字符的字符串，每行一个可判断的语义要点，JSON 中用换行转义。允许合理同义表达。 |
| readAloud | answer 填须朗读的完整原文（最多 800 字符），游戏会将原文显示给学生。 |
| recite | answer 填已学过的完整原文（最多 800 字符）。题干给明确篇名或背诵范围，学生在作答前看不到原文。 |

听力题每题交一段真实 MP3，单文件不超过 3 MB。对照清单试听每段音频，并记录音频来源。缺少音频时先交付待录稿，注明缺件。语音作答题只交参考文本和要点。选择有权分发的原文与录音，在包级 author、license 中按实际情况注明授权。

把 manifest.json 与 audio/ 放入 ZIP，每包 1 至 50 题，压缩前后均在 12 MB 内；选择题答案、录音稿、评分细则保留在教师包。教师口令及学生录音单独保管。

交付 ZIP 和简短的教师核对单，核对单按题目 ID 说明判分依据、听力文件与参考答案。可用下列命令从仓库根目录验证文件结构及题目，命令只在内存读取 ZIP。

```sh
PYTHONPATH=work/game python3 -c 'import pathlib,sys,siege_media_library as m; print(len(m.unpack_batch(pathlib.Path(sys.argv[1]).read_bytes())), "题通过校验")' 题包.zip
```

老师在联机服务的「教师题库 → 批量导入媒体题」下载模板、选包、输入教师口令并预览，核对声音与答案后确认导入。相同包和题目 ID 重传相同内容会跳过，已有 ID 内容冲突会整包退回。看到逐题报错时定位到对应 ID，更正字段或重新命名并核对音频。导入到服务后，听力题可在游戏服务本地判分，口语、朗读和背诵依赖已配置的语音评分服务。
