# 更新日志 / Changelog

[简体中文首页](README.md) · [English README](README.en.md) · [开发日志](DEVLOG.md)

这里按时间倒序记录用户能感知的新增、改进和修复。早期记录根据开发日志和 Git 历史补录，版本名称沿用项目的里程碑称呼，时间按北京时间记录。

每次发版前，把本次用户可见的改动补到「待发布」。发版时，将这些内容移入带实际版本号和日期的新章节，保留旧记录与可追溯的提交链接。

## 待发布 / Unreleased

暂无。

## V1.2.0 · 2026-12-08

- 新增紫色像素猫扩展图标，在 Chrome 的扩展入口中更容易识别。
- 偏好设置新增本地账本 JSON 导出与导入合并。重复回合会跳过，官方记录可以替换本地估算并修正累计值。备份包含长期统计所需的已归档回合贡献。
- 面板支持简体中文、English 和跟随浏览器语言，偏好设置中可随时切换。
- 新增 GitHub Actions 检查与标签发版流程。推送到 `main` 或提交 PR 时验证类型、测试和构建，匹配的版本标签可自动打包发布。

## V1.1.2 · 2026-12-08

- 同步扩展与包版本号至 `1.1.2`，提供可直接解压加载的 GitHub Releases 预构建压缩包，并补充 MIT 开源协议（`LICENSE`）。
- 完善中英文首页（`README.md` / `README.en.md`），系统整理功能特性、数据精度口径、常见问题（FAQ）与源码目录结构。[57ee964](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/57ee964)
- 首页提供中英文双语入口与版本记录文档，补录从首个开发提交到目前为止的完整更新日志。[4eed8c1](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/4eed8c1)

### 包含的「总计」与首页更新

- 面板改用「今日 / 本月 / 总计」，默认打开「今日」。「总计」显示累计 Token、API 等效费用和起算日期，当前会话光谱与官方额度仍可在同一面板查看。[c2e641a](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/c2e641a)
- README 补充收起面板也会自动统计、刷新，以及总计在当前浏览器配置下跨月保留的说明。[7111aa8](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/7111aa8)
- 项目首页加入面板截图，整理快速安装、统计口径、隐私和本地预览说明。[c1450bb](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/c1450bb)
- 本次总计功能的后台支持于 12 月 7 日完成。更新后从现存本地记录回填总计，跨月或清理旧明细时继续保留总计。回合重试会去重，官方用量替换估算后按差值修正。[78c8e00](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/78c8e00)

## V1.1.1 · 2026-12-07

- 增加按本地自然月累计的 Token，供本月视图使用。[3f9945c](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/3f9945c)
- 「本月」改为以累计 Token 为主，美元等效费用移至副行。估算数据统一由底部轻注脚说明，移除数字前缀与估算徽标；滚动条隐藏，面板仍可用滚轮浏览。[04a3cfc](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/04a3cfc)
- 新增 README，说明在聊天页刷新官方额度、按可见文本估算 Token 的口径，以及从源码构建和安装的步骤。[c6ab907](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/c6ab907)

## V1.1 · 2026-12-07

- 支持在聊天页自动刷新官方额度，回复结束后后台触发。网页缺少逐轮 Token 明细时，新增本地可见文本估算。同一回合有官方计数时以官方为准。[8d24c0d](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/8d24c0d)
- 面板新增手动刷新、相对同步时间和上一轮实测额度增量 `ΔGXU`。当时用 `~` 和徽标区分估算值，官方额度与额度增量仍直接显示官方读数。[5b1d72b](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/5b1d72b)
- 展开诊断时将面板限制在视口内，内容可滚动，顶栏保持可用。修复同步后 45 至 59 秒会显示「0分钟前」的问题。[39cf4ac](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/39cf4ac)
- 修复从滚动区底部打开设置、上限弹层时内容被裁切的问题。同步时间按读数时刻刷新，保持打开面板时也会在满一分钟后切到「1分钟前」。[1a37640](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/1a37640)

## V1 · 2026-12-07

- 修复 Gemini 网页取消原请求时额度数据可能丢失的问题，有效的官方额度读取可恢复。[da23db5](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/da23db5)
- 缺少 Token 记录时可进入纯额度模式，5 小时和周弧表优先显示。小猫在有额度数据时也能活动，手动设置的上下文上限刷新后仍保留。[3848610](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/3848610)

## 开发预览 · 2026-12-06

- 初始 Chrome Manifest V3 扩展。开始记录 Gemini 网页提供的 Token 数据，支持本地用量日志、5 小时／7 天统计、月度 API 等效费用和源码安装。[743427c](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/743427c)
- 接入官方额度读取和预览。修正批量请求中普通页面操作被误判为用量采集失败的问题。[85ecb86](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/85ecb86)
- 改善额度重置时间在本机时钟有偏差时的处理，稳定聊天输入区附近的扩展挂载。[b6b5113](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/b6b5113)
- 新增第一版聊天面板。可查看上下文拆分、短期用量图，设置月费及上下文上限，并用独立预览页体验。[2d066e2](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/2d066e2)
- 缓存官方额度并在同一账号的标签页间更新。清理窗口外的旧用量明细，保留活跃会话记录。加入默认关闭的脱敏结构调试。[769b758](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/769b758)
- 扩展脱敏诊断的结构摘要，便于定位 Gemini 网页响应变化。[a3b6502](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/a3b6502)
- 面板改版为玻璃卡片，加入可拖动、会漫步的紫色像素猫，以及双额度弧表和用量光谱条。[f8a5de2](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/f8a5de2)
- 适配 Gemini 网页新版官方额度接口，读取 5 小时和周使用比例及重置时间。[2917d21](https://github.com/KaoruMiyagawa/gemini-token-lens/commit/2917d21)
