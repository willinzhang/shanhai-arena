# 攻城媒体题模板

教师页提供两份下载。blank.zip 含待填写的空清单，example.zip 含五类题各一道和两段可直接播放的英语 MP3。旁边的同名目录为可编辑源。

示例题干、童谣、参考回答及评分要点均为本项目新作。两段音频由 eSpeak NG 美式英语合成，语速 145 词/分钟，按清单原文生成，编码为 64 kbps MP3。本示例清单和两段生成音频按 CC0-1.0 提供，可复制、改编和再分发。

对应后台入口为 /siege-teacher.html#batch。批量预览和确认导入均使用教师口令，服务端处理原始 ZIP。使用反向代理时，请为 /api/siege/media/batch/preview 和 /api/siege/media/batch/import 设置至少 12 MB 的上传上限。
