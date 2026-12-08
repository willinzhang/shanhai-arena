# 攻城语音评分 VPS 配置

1. 在阿里云百炼控制台选择地域，取得该地域的 API Key 和业务空间 ID。在运行 `serve.py` 的服务账户环境中配置以下变量。使用 systemd 时可放在权限为 `0600` 的服务端 `EnvironmentFile` 中，修改后重启游戏服务。

   ```ini
   DASHSCOPE_API_KEY=<该地域的百炼密钥>
   DASHSCOPE_WORKSPACE_ID=<业务空间 ID，例如 llm-xxx>
   DASHSCOPE_REGION=cn-beijing
   SIEGE_SPEECH_DAILY_LIMIT=300
   SIEGE_PUBLIC_ORIGIN=https://arena.example.com
   ```

2. 将示例域名换成实际域名，反向代理保留原始 Host。让浏览器通过 HTTPS 访问游戏，并将同源的游戏页面、`/api/info` 和 `/api/siege/`（含房间同步、题库和评分）转给同一个游戏服务进程。网页使用麦克风需要 HTTPS 或 localhost。反向代理需允许评分请求体达到 1.3 MB，读取上游响应的超时至少 25 秒。学生录音只在内存中处理，VPS 通过 HTTPS 发给百炼。保持代理请求体日志关闭，并在需要避免代理临时落盘时采用请求流转发（Nginx 可设置 `proxy_request_buffering off` 并使用 HTTP/1.1 转发）。
3. 打开 `/api/siege/media/status`，配置生效时应显示 `{"configured":true,"model":"qwen3.8-omni-flash"}`。此检查仅读取配置。实际鉴权、模型可用性及识别效果以一次明确同意上传的录音作答为准。听力选择题在游戏服务本地判分。

首次测试只配置北京地域密钥时，服务使用百炼北京试用域名。正式运行请填写业务空间 ID。新加坡、中国香港也支持试用域名，其他地域需要填写业务空间 ID。地域取值及域名见[地域及接入域名](https://help.aliyun.com/zh/model-studio/regions/)。

评分使用 `qwen3.8-omni-flash`，通过 `/compatible-mode/v1/chat/completions` 上传原始语音的 WAV 音频数据，返回 JSON。单次最多 30 秒，接收 16 kHz 单声道 PCM16，调用百炼的网络超时为 20 秒。接口每进程最多并发 3 次，同一连接来源 IP 每分钟最多 12 次，全进程默认滚动 24 小时最多 300 次上游调用。重启后计数清零。反向代理下，同一代理后面的学生共享该来源限额。达到限额或判分服务出错时，学生可以稍后重试，本题不扣分。[百炼音频输入与 JSON 输出示例](https://help.aliyun.com/zh/model-studio/qwen-omni) · [模型说明](https://help.aliyun.com/zh/model-studio/qwen3-8-omni-flash)

## 教师添加题目

在游戏服务的环境文件中配置 `SIEGE_TEACHER_KEY` 为独立的随机 ASCII 口令，仅交给教师。服务重启后，教师用浏览器打开 `/siege-teacher.html`，选择三至七年级、题型，填完内容并输入教师口令，再点击「保存到题库」。教师页面只在本次打开期间保留输入的口令。该口令与百炼密钥用途不同，表单只需教师口令。

听力题需填四个选项、正确选项和原文，并上传最大 3 MB 的 MP3。听词选图可在选项中输入图标。英语口语题填写参考回答和评分要点，每行一个要点。语文朗读的原文会显示给学生，背诵原文在作答前隐藏。

新增题目与教师上传的 MP3 默认保存在服务目录的 `siege-media.sqlite3`。可用 `SIEGE_MEDIA_DATABASE` 指定持久化卷中的文件路径，服务账户需要写权限。反向代理应允许教师上传接口 `/api/siege/media/add` 接收 5 MB 请求体，以容纳 Base64 编码后的音频。

## 进入对战

在「封神攻城」选择单人或双人联网，展开「听力、口语与朗读」勾选题型。「题型与布局」可将某一方固定为已勾选的题型。联网时房主留空房间号创建房间，另一台设备输入六位房间号加入，各自播放、录音和作答。双人同屏只抽普通题。直接打开单文件版也可在单人模式做内置听力题。
