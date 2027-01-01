# Bluesky

官方单文件 JavaScript 渠道插件（`Plugin API v1`，`runtime: "js"`，`min_core: "0.3.8"`），用于将 RSS 文章发布到 **[Bluesky](https://bsky.app/)**（支持官方 `https://bsky.social` 及任意自建 AT Protocol PDS）。

[English](./README.md) | **简体中文** | [Plugin API v1](../../../docs/plugin-api/v1.md)

## 核心特性

- **适配官方 `@atproto/api` 富文本解析引擎**：内置 `@atproto/api`（`0.34.3`）官方 `RichText` 词法检测规则与完整 IANA TLD 列表，按精确 UTF-8 字节偏移自动生成 URL 链接、`#标签`、`$股票标签` 与 `@提及` Facets（默认自动通过 `com.atproto.identity.resolveHandle` 解析每帖最多 3 个唯一 `@handle` 并缓存 DID 24 小时，解析失败平滑降级为纯文本）。
- **300 Grapheme 精炼单帖排版**：按 Unicode 扩展字素簇精确统计与截断（`fc.truncateGraphemes`），保留完整标题、摘要、可选默认标签与可点击原文链接。
- **智能 Embed 切换（`auto` / `images_only` / `external_card` / `none`）**：
  - 受 AT Protocol 协议约束单帖仅允许 1 个 Embed。`auto` 模式下正文含图片时自动上传最多 4 张正文图片（`app.bsky.embed.images`，自动压缩至 `<= 976 KB` 并附带 `aspectRatio` 比例）同时在文本末尾保留可点击原文链接；无图时自动生成外链预览卡片（`app.bsky.embed.external`，附可选缩略图）。
- **会话令牌复用与自动刷新**：通过加密账号级持久化状态 `fc.accountState` 跨投递任务与多 Destination 共享 `accessJwt` / `refreshJwt`，有效期内零认证请求、临近过期自动走 `com.atproto.server.refreshSession` 轮换令牌，仅冷启动或刷新令牌失效时才调用 `createSession`，彻底规避 `30 次 / 5 分钟`、`300 次 / 天` 的登录频次限制。
- **写入积分速率控制与 `429` 协同冷却**：默认预填保守渠道配额（每小时 `1,500` 帖、每天 `10,500` 帖、最小间隔 `2s`，为 Bluesky 单账号 `5,000 分/小时`、`35,000 分/天`、每帖 `3 分` 预留安全余量）；遇到 `429` 自动解析 `ratelimit-reset` / `retry-after` 并触发同账号全部 Destination 联合冷却。

## 配置说明

- **账号配置（Account）**：
  - `service_url`（必填，默认 `https://bsky.social`，支持填写自建 PDS 地址）
  - `identifier`（必填，Bluesky Handle 如 `alice.bsky.social` 或 DID `did:plc:...`）
  - `app_password`（必填，强烈建议在 Bluesky 设置中创建专用 App Password，入库全程加密）
- **目的地配置（Destination）**：
  - `embed_mode`（`auto` / `images_only` / `external_card` / `none`，默认 `auto`）
  - `resolve_mentions`（是否解析 `@handle` DID，默认开启）
  - `append_link`（非外链卡片模式下是否在正文附加原文链接，默认开启）
  - `default_hashtags`（可选默认追加标签，例如 `#rss #tech`）
  - `langs_override`（可选逗号分隔 BCP-47 语言代码，留空自动跟随路由语言）

## 允许访问域名（`allowed_hosts`）

- 默认放行：`bsky.social`、`*.bsky.network`
- 自建 PDS 域名通过账号 `service_url` 自动纳入受控白名单；正文图片全程经由核心 `fc.fetchImageForUpload`（SSRF 防护 + 自动压缩）抓取中转，无需放宽插件网络边界。
