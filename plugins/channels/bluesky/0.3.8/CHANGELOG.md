# 0.3.8

- Initial release of the official **Bluesky** single-file JS channel plugin (`Plugin API v1`, `min_core: "0.3.8"`).
- Adapts the official **`@atproto/api` (`0.34.3`) `RichText`** detection engine and IANA TLD list for exact UTF-8 byte-offset `app.bsky.richtext.facet` generation (URL links, `#hashtags`, `$cashtags`, and `@mentions` with cached `resolveHandle` DID lookup).
- Supports official `https://bsky.social` and self-hosted AT Protocol PDS endpoints via App Password authentication, with encrypted `fc.accountState` JWT session reuse and proactive `refreshSession` rotation to stay comfortably below Bluesky's `createSession` (`30 / 5min`, `300 / day`) limits.
- Declares recommended account rate limits (`min_interval_secs: 2`, `hourly_quota: 1500`, `daily_quota: 10500`) matching Bluesky's point-based write budget (`5,000 pts/hr`, `35,000 pts/day`, `3 pts/post`) and propagates `429` (`ratelimit-reset` / `retry-after`) into shared credential-group cooldowns.
- Supports `auto`, `images_only`, `external_card`, and `none` embed modes with up to 4 auto-compressed images (`<= 976 KB` + `aspectRatio`) via `fc.fetchImageForUpload` and `com.atproto.repo.uploadBlob`.
