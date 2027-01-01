# Bluesky

Official single-file JavaScript channel plugin (`Plugin API v1`, `runtime: "js"`, `min_core: "0.3.8"`) for publishing RSS articles to **[Bluesky](https://bsky.app/)** (official `https://bsky.social` or any self-hosted AT Protocol PDS).

**English** | [简体中文](./README.zh-CN.md) | [Plugin API v1](../../../docs/plugin-api/v1.md)

## Features

- **Official `@atproto/api` RichText Facet Parser**: Embeds the official `@atproto/api` (`0.34.3`) `RichText` detection rules and full IANA TLD list — automatically generating exact UTF-8 byte-offset facets for URLs, `#hashtags`, `$cashtags`, and `@mentions` (resolving up to 3 unique `@handle` mentions per post via `com.atproto.identity.resolveHandle` with 24-hour DID caching).
- **300-Grapheme Editorial Composition**: Formats title, condensed excerpt, optional default hashtags, and clickable article URL cleanly within Bluesky's 300-grapheme limit using Unicode-aware `fc.truncateGraphemes`.
- **Smart Embed Handling (`auto` / `images_only` / `external_card` / `none`)**:
  - Because AT Protocol posts support a single embed per post, `auto` mode uploads up to 4 body images (`app.bsky.embed.images`, auto-compressed to `<= 976 KB` with `aspectRatio`) while keeping the article link clickable in the post body; when an entry has no images, it generates a rich link card (`app.bsky.embed.external`) with an optional thumbnail.
- **Session Reuse & Proactive Token Refresh**: Caches encrypted `accessJwt` / `refreshJwt` in `fc.accountState` (shared across all destinations of the same Bluesky account), reuses active tokens with zero auth calls, proactively rotates via `com.atproto.server.refreshSession` before expiry, and falls back to `createSession` only when needed — staying well within Bluesky's `30/5min` & `300/day` `createSession` limits.
- **Rate-Limit Controls**: Declares safe default account quotas (`1,500 posts/hr`, `10,500 posts/day`, `min_interval_secs: 2` — staying comfortably under Bluesky's `5,000 points/hr` & `35,000 points/day` write budget at 3 points per post) and maps HTTP `429` (`ratelimit-reset` / `retry-after`) directly to shared credential-group cooldowns.

## Configuration

- **Account fields**:
  - `service_url` (required, default `https://bsky.social` — supports custom self-hosted PDS URLs)
  - `identifier` (required — Bluesky handle such as `alice.bsky.social` or DID `did:plc:...`)
  - `app_password` (required — create an App Password in Bluesky Settings → Privacy and Security → App Passwords; encrypted at rest)
- **Destination fields**:
  - `embed_mode` (`auto`, `images_only`, `external_card`, `none`; default `auto`)
  - `resolve_mentions` (boolean, default `true`)
  - `append_link` (boolean, default `true`)
  - `default_hashtags` (optional space-separated tags, e.g. `#rss #news`)
  - `langs_override` (optional comma-separated BCP-47 language codes; defaults to the route locale)

## Allowed Hosts

- Default allowed hosts: `bsky.social`, `*.bsky.network`
- Self-hosted AT Protocol PDS endpoints are allowed automatically when configured in `service_url`.
- Entry images are fetched and compressed exclusively through FeedCourier's SSRF-protected `fc.fetchImageForUpload` host helper without widening `allowed_hosts`.
