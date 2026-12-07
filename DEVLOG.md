# Gemini Token Lens 开发日志

## 2026-12-06 · 初始版本 0.1.0

共享契约、页面消息、存储键和后台消息的当前版本为 **v1**。共享契约以 `src/contracts/usage.ts` 为准。将来变更持久化结构时应提供迁移，并保留已存回合的计价结果。

### 构建与加载

本次使用 Node.js 26 验证。构建和测试也支持 Node.js 24。

```sh
npm ci
npm test
npm run build
```

在 Chrome 126 或更新版本打开 `chrome://extensions`，启用开发者模式并加载 `dist/` 目录。修改后重建，在扩展管理页重新加载扩展，再刷新 Gemini 页。`dist/` 由 Vite 生成，包含 Manifest V3 清单和三个独立脚本。

### 采集与状态

- `src/adapters/SiteAdapter.ts` 定义平台、端点匹配和解析三个成员。Gemini 是首个适配器。
- `src/content/main.ts` 在页面的 `MAIN` 世界拦截 `window.fetch`。网页立即拿到原 `Promise<Response>`，扩展异步读取 `response.clone()`。`GeminiAdapter` 解析 `wrb.fr` 嵌套 JSON、XSSI 前缀和分帧流，并以同一回合最后一份用量元数据计数。
- `src/content/bridge.ts` 在隔离世界检查消息的窗口、来源和严格 schema，再计算 API 等效价。页面消息只含计数、模型、标识、已知上下文上限和状态。提示词、回复原文与认证信息不进入消息或存储。
- `src/background/worker.ts` 串行写入 `chrome.storage.local`，按会话 ID 和回合 ID 去重。同一回合保留首次成功写入的数据。其他标签页通过存储变更更新统计。
- `idle` 表示当前页面还在等待有效采集。成功保存后切为 `live`。响应结构、计数或模型缺失会触发 `PARSE_FAILED`，已知端点改名、重定向或失效会触发 `ENDPOINT_CHANGED`，存储失败会触发 `STORAGE_ERROR`。各错误均附具体消息。

### 前端交接

`src/ui/mount.tsx` 提供 `mountWidget(shadowRoot, store)`，目前只渲染一个隐藏的 React 占位节点。`WidgetStore` 位于 `src/core/widgetStore.ts`，`store.subscribe` 和 `store.getSnapshot` 可直接传给 React 的 `useSyncExternalStore`。`store.setSubscriptionMonthlyUsd(number | null)` 保存月费，`null` 表示尚未配置，`0` 表示免费档。`calculateBreakEvenUsd` 返回距离回本尚差的美元金额，未配置月费时返回 `null`。

`conversation` 在当前路由没有已记录回合时为 `null`。`contextLimit` 仅在响应提供可验证的上限时有值。`timestamp` 是扩展收到响应的毫秒时间戳。会话累计为各回合报告计数之和，其中每轮输入可能包含历史上下文。`rolling5h` 使用五个 1 小时分桶，`rolling7d` 使用七个 24 小时分桶。窗口随当前时间移动，桶左闭右开，末桶包含当前时刻。月累计按浏览器本地时区的自然月计算。

### 数据覆盖与计价口径

当前只处理经由 `fetch` 且匹配已知 Gemini RPC 的响应。Gemini 网页协议未公开，并可能省略 Token 元数据。当前解析器接受明确报告的 `promptTokenCount`、`thoughtsTokenCount` 和 `candidatesTokenCount`。只有总数能证实零思考用量时，才允许省略 `thoughtsTokenCount`。含独立工具输入计数的响应会报告解析错误，以保持三种计数和计价口径明确。 [Gemini API 字段](https://ai.google.dev/api/generate-content) · [社区记录的网页端用量限制](https://github.com/ntthanh2603/gemini-web-to-api#token-usage-reporting) · [Google RPC 分帧格式示例](https://github.com/pndurette/pybatchexecute/blob/main/docs/response-formats.md)

等效价按 Gemini Developer API Standard 付费文本档计算，思考用量按输出费率计价。只使用表中已确认的模型费率和长提示词阶梯。Gemini 3.8 Flash 的已公布调价日期按 UTC 切换。该金额未计缓存折扣、音频费率、工具调用费或税费。 [Google 官方 API 定价](https://ai.google.dev/gemini-api/docs/pricing)

Chrome 烟测使用隔离浏览器和拦截的 RPC 测试响应，覆盖扩展加载、响应旁路、用量写入、错误状态和输入框重建。真实登录会话的用量字段可用性仍需实测。

## 2026-12-06 · 批处理与额度采集

- `batchexecute` 的空响应行及已知历史 RPC 跳过用量解析。已确认的生成或额度响应结构损坏时仍报告错误。
- v1 新增可选的 `WidgetSnapshot.quota`。扩展旁听网页发出的 `qpEbW` 请求，读取计算额度行的 `percentUsed`（0–100）和 `resetAt`（Unix 毫秒），按窗口枚举区分 5 小时和每周额度。缺少读数、窗口未识别或读数已到重置时间时，对应窗口不显示。未获得可用窗口时，`quota` 为 `null`。额度跟随当前标签页的账号，读取错误由该账号的下一次成功响应清除。 [网页 RPC 响应格式](https://github.com/SelectorsHub/Gemini-Usage-Meter#where-the-numbers-come-from)
- `npm run dev` 启动普通 Vite 网页。打开 `http://localhost:5173/src/ui/preview.html` 即可挂载现有组件。如果前端在该路径添加自己的 HTML，Vite 会直接提供该文件。当前的预览入口为项目根 `index.html`，预览以空日志和 `quota: null` 启动，月费修改保留在预览内存。
- 扩展将宿主放在 Gemini 输入区上方，避开负责布置编辑器与发送按钮的横向 flex 容器。Chrome 测试页验证了插入前后的编辑器宽度和额度错误恢复。真实登录账号下的窗口枚举和响应覆盖仍需核对。

## 2026-12-06 · 额度缓存、日志保留和结构调试

- 额度使用独立的 `gemini-token-lens:v1:quota:<account>` 存储键。`account` 是 Gemini URL 中的账号槽位，未指定时使用 `0`。后台按窗口串行写入最新的有效额度读数，部分响应可补齐另一个窗口。标签页启动时读取缓存，并通过 `chrome.storage.onChanged` 更新同账号的视图。窗口只在 `resetAt > now` 时显示。临时解析和写入错误留在当前标签页内存，刷新页面即可清除。账号槽位由 Gemini 分配，账号登录顺序变化后由新的有效读数更新相应槽位。
- 写入用量回合时清理历史日志。待清理回合必须同时早于浏览器本地自然月的月初和当前时刻前 168 小时，两条边界上的事件均保留。后台在删除前查找已打开的 Gemini 会话并保留其历史，按原来的会话 ID 和回合 ID 去重。无法确认活跃会话时跳过本次删除，并继续尝试保存新回合。用量键和 v1 契约沿用原结构。
- Manifest 的 API 权限只有 `storage`，主机权限和内容脚本范围均为 `https://gemini.google.com/*`。后台需要该主机权限来保护已打开的 Gemini 会话历史。 [Chrome 标签页权限说明](https://developer.chrome.com/docs/extensions/reference/api/tabs#permissions)

- 新版额度来自「设置 → 用量限额」页面触发的同源 `GEMINI_WEB_GRAPHQL/executeQuery`。只有 `variables.includeUsageLimits` 为 `true` 的请求才要求额度响应。解析器在 `data.viewer.if_can_see_usage_limits.rpcs.getUsageInfo.pools` 中按窗口枚举读取 5 小时和每周额度，将使用比率换算为百分比，将 `gxu.windowRefreshesAt` 换算为 Unix 毫秒。旧版 `qpEbW` 读数继续进入同一个账号缓存。

### 在 Gemini 页面核对 RPC 结构

默认关闭。打开 Gemini 页面开发者工具，在页面的 Console 执行以下代码后刷新页面，然后触发正常对话或打开额度视图。

```js
localStorage.setItem('gemini-token-lens:debug', '1');
location.reload();
```

在 Console 中启用 Verbose 日志，筛选 `RPC response structure`。每个匹配的 `StreamGenerate`、`qpEbW` 或 `executeQuery` 额度响应最多产生一条 `console.debug` 摘要。`StreamGenerate` 的标量只显示类型。`qpEbW` 额外保留已知槽位中有效的窗口枚举、使用百分比及重置时间的秒和纳秒数值，字符串只显示类型。`executeQuery` 只显示额度池数组长度，以及 `poolType`、`percentageUsed`、`windowRefreshesAt` 的类型。范围和采样数量均有限，复用正常采集已解码的响应。解析错误仍走常规状态通道。

关闭时执行 `localStorage.removeItem('gemini-token-lens:debug')`。已开启页面会立即停止输出，刷新后也会停用探测器。默认关闭的页面只在启动时检查一次开关。

## 2026-12-07 · V1.1 后端

- Gemini 聊天页可调用 `store.refreshQuota()`。隔离世界向同源 MAIN 世界发送专用刷新消息，MAIN 使用原始 `fetch` 发出只读同源 GET，超时 8 秒并拒绝重定向。请求使用真机验证的公开查询签名和完整查询变量，包含 `includeUsageLimits`、`g1Request` 和 `workspaceRequest`。无需先打开用量页，也无需缓存会话参数或请求头。官方请求或解析失败时，界面状态保留具体错误，已缓存的有效额度照常显示到重置时间。
- `processSession` 的成功 POST 完成用于提示检查。回复正文的 `aria-busy` 和输入区的停止按钮确认流式生成是否已结束。等回复稳定后，约在结束 2.5 秒时刷新官方额度。后台按账号在各标签页间协调请求，同一账号只允许一个进行中的请求，自动刷新最短间隔 15 秒，手动刷新冷却 6 秒。
- `quota.observedAt` 是最近一次仍有效的官方读数时间。`quota.lastTurnDelta` 以百分点记录前后两次可比较的官方观测，周窗口必须递增且重置时间相差不超过 60 秒。有可比较且未下降的 5 小时读数时，同时记录其差值。周读数持平时保留上一笔正增量，跨周期或下降时清空。多标签页或其他设备在两个观测之间产生的消耗也会反映在差值中。
- 已观察到生成结束且缺少官方 Token 的回合使用 `estimated: true`。估算器按字符类别和符号密度估计当前已加载的可见历史提问及回复、本轮提问、回复和可见思考摘要。等效费用使用 Gemini 2.5 Flash 标准文本费率。仅保存计数、模型标签、时间、稳定会话与回合 ID 和估算标记。刷新或切换会话不会按当前时间重新记入历史回合。官方计数与估算共享同一 `r_…` 回合键，迟到的官方记录覆盖估算。含估算记录的会话和滚动窗口也带 `estimated: true`，所有新增字段均可选。

## 2026-12-07 · V1.1.1 月度 Token

- `WidgetSnapshot` 新增可选的 `monthToDateTokens`。它与 `monthToDateCostUsd` 共用浏览器本地自然月边界，统计从月初到当前时刻的输入、思考和输出 Token，包含官方记录和估算记录。

## 2026-12-07 · 总计 Token 与等效费用

- `WidgetSnapshot` 提供可选的 `allTimeTokens`、`allTimeCostUsd` 和 `trackingSince`。后台使用 `gemini-token-lens:v1:allTime` 保存总计，并在首次读取或追加时从仍存的历史记录回填。空日志的 `trackingSince` 为 `null`。
- 清理过期明细时保留回合键及其 Token 合计、费用、时间和估算标记。保留的贡献记录用于跨清理周期去重和修正；会话、滚动和月度统计继续读取明细。官方记录覆盖估算时，后台在同一次写入中提交回合更新和总计差值，`trackingSince` 保留最早计入时间。
