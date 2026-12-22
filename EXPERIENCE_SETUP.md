# 数字体验馆

在主站目录运行 `npm start`，打开终端显示的地址。登录后在首页导航选择“数字体验馆”。

| 入口 | 功能页面 |
| --- | --- |
| `/experience/game/` | `/experience/game/app/` |
| `/experience/video/` | `/experience/video/app/` |
| `/experience/diy/` | `/experience/diy/app/` |

主站按登录账号启动视频和 DIY 服务，浏览器通过主站路径访问。服务只监听回环地址。主站需 Node.js 22.13+，视频合成需要 FFmpeg。DIY 知识库检索使用 Node.js 内置 SQLite。

视频和 DIY 后端均在主站 `experience-server/`。两者共享 `data/artifacts/experience-knowledge.jsonl` 和现有的 `data/artifacts/images/`。知识库清单与向量库也保存在 `data/artifacts/`。线稿风格参考图使用已打包的 DIY 页面资源。运行时无需相邻项目目录。

在主站运行 `npm ci` 安装依赖。把 `.env.example` 复制为私有 `.env`，按需配置视频和 DIY 的模型名称、服务端密钥及 `AI_MODE`。视频生成需设为 `live`。已有 `.env` 可继续使用。Windows 用户环境变量中的模型密钥仍可使用。请勿提交真实密钥。视频合成需安装 FFmpeg，或通过 `FFMPEG_PATH` 指定其位置。

主站新增的项目数据写入 `storage/experiences/<账号 ID>/`，浏览器存档按账号和项目区分。原独立项目的数据与浏览器存档保持原位，尚未自动迁移到主站账号。

如需从独立项目重新同步前端，可从工作区运行 `python sanxingdui-explorer-site/scripts/integrate_experiences.py`。游戏需先在其目录执行 `npm run build`。该脚本保留主站的集成后端，后端更新需单独合并。旧展厅文件和修改前的主站文件备份在 `.work/experience-integration-backup/`。原背景图移出公开目录后，脚本从备份读取。

知识库含待核实的图录资料。公开分发图片和文本前，请确认相应授权。运行产生的账号数据和素材保存在 `storage/`，请单独备份。

DIY 检索默认支持关键词。需要图像向量索引时，可在配置百炼密钥后运行 `npm run experience:index -- --confirm-paid --limit=10`。该命令会向外部服务发送图片并产生费用。省略 `--limit` 会处理所有尚未建立该模型索引的图片。索引保存在 `data/artifacts/experience-vectors.sqlite3`，已完成的记录会跳过。
