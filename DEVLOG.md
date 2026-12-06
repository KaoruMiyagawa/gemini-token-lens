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
