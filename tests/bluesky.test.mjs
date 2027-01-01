import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, it } from "node:test";
import * as bluesky from "../plugins/channels/bluesky/0.3.8/plugin.js";

const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

function graphemeList(str) {
  return Array.from(segmenter.segment(String(str ?? "")), (s) => s.segment);
}

function makeFakeJwt(exp) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: "did:plc:alice123", exp })).toString("base64url");
  return `${header}.${payload}.sig`;
}

function createMockFc({ fetchHandler, imageHandler, nowSecs = 1_764_023_400, stateRef } = {}) {
  const box = stateRef || { value: null };
  return {
    fetch(req) {
      return fetchHandler(req);
    },
    fetchImageForUpload(url, opts) {
      if (!imageHandler) {
        throw new Error(`No image handler configured for ${url}`);
      }
      return imageHandler(url, opts);
    },
    accountState: {
      get() {
        return box.value ? JSON.parse(JSON.stringify(box.value)) : null;
      },
      set(val) {
        box.value = val ? JSON.parse(JSON.stringify(val)) : null;
      },
      delete() {
        box.value = null;
      },
    },
    sha256(str, enc = "hex") {
      return createHash("sha256").update(String(str), "utf8").digest(enc);
    },
    md5(str) {
      return createHash("md5").update(String(str), "utf8").digest("hex");
    },
    hmacSha256(msg, secret, enc = "hex") {
      return createHmac("sha256", String(secret)).update(String(msg), "utf8").digest(enc);
    },
    base64Encode(str) {
      return Buffer.from(String(str), "utf8").toString("base64");
    },
    base64Decode(str) {
      return Buffer.from(String(str), "base64").toString("utf8");
    },
    base64UrlEncode(str) {
      return Buffer.from(String(str), "utf8").toString("base64url");
    },
    utf8ByteLength(str) {
      return Buffer.byteLength(String(str), "utf8");
    },
    truncateUtf8Bytes(input, maxBytes) {
      const text = String(input ?? "");
      if (Buffer.byteLength(text, "utf8") <= maxBytes) return text;
      let out = "";
      let used = 0;
      for (const ch of text) {
        const b = Buffer.byteLength(ch, "utf8");
        if (used + b > maxBytes) break;
        out += ch;
        used += b;
      }
      return out;
    },
    graphemeLength(str) {
      return graphemeList(str).length;
    },
    truncateGraphemes(str, maxGraphemes, ellipsis = "") {
      const gs = graphemeList(str);
      if (gs.length <= maxGraphemes) return String(str ?? "");
      if (maxGraphemes <= 0) return "";
      const ellGs = graphemeList(ellipsis);
      if (ellGs.length > 0 && ellGs.length < maxGraphemes) {
        return gs.slice(0, maxGraphemes - ellGs.length).join("") + ellipsis;
      }
      return gs.slice(0, maxGraphemes).join("");
    },
    htmlToText(html) {
      return String(html ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    },
    unixNow() {
      return nowSecs;
    },
    uuid() {
      return randomUUID();
    },
  };
}

describe("bluesky single-file JS channel plugin (Plugin API v1, min_core 0.3.8)", () => {
  let originalFc;
  let nowSecs;
  let stateBox;
  let captured;
  let fetchRouter;
  let imageHandler;

  const baseAccount = {
    service_url: "https://bsky.social",
    identifier: "alice.bsky.social",
    app_password: "xxxx-yyyy-zzzz-wwww",
  };

  beforeEach(() => {
    originalFc = globalThis.fc;
    nowSecs = 1_764_023_400;
    stateBox = { value: null };
    captured = [];
    imageHandler = (url) => ({
      base64: Buffer.from(`img:${url}`).toString("base64"),
      mimeType: "image/jpeg",
      width: 1200,
      height: 800,
      byteLength: 1024,
    });
    fetchRouter = (req) => {
      captured.push(req);
      if (req.url.endsWith("/xrpc/com.atproto.server.createSession")) {
        return {
          status: 200,
          ok: true,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            did: "did:plc:alice123",
            handle: "alice.bsky.social",
            accessJwt: makeFakeJwt(nowSecs + 3600),
            refreshJwt: makeFakeJwt(nowSecs + 86400 * 30),
          }),
        };
      }
      if (req.url.endsWith("/xrpc/com.atproto.server.refreshSession")) {
        return {
          status: 200,
          ok: true,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            did: "did:plc:alice123",
            handle: "alice.bsky.social",
            accessJwt: makeFakeJwt(nowSecs + 7200),
            refreshJwt: makeFakeJwt(nowSecs + 86400 * 30),
          }),
        };
      }
      if (req.url.includes("/xrpc/app.bsky.actor.getProfile")) {
        return {
          status: 200,
          ok: true,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ did: "did:plc:alice123", handle: "alice.bsky.social" }),
        };
      }
      if (req.url.includes("/xrpc/com.atproto.identity.resolveHandle")) {
        if (req.url.includes("handle=bsky.app")) {
          return {
            status: 200,
            ok: true,
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ did: "did:plc:z72i7hdynmk6r22z27h6tvur" }),
          };
        }
        return { status: 400, ok: false, headers: {}, body: JSON.stringify({ error: "InvalidRequest" }) };
      }
      if (req.url.endsWith("/xrpc/com.atproto.repo.uploadBlob")) {
        return {
          status: 200,
          ok: true,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            blob: {
              $type: "blob",
              ref: { $link: `bafkrei${captured.length}` },
              mimeType: "image/jpeg",
              size: 1024,
            },
          }),
        };
      }
      if (req.url.endsWith("/xrpc/com.atproto.repo.createRecord")) {
        return {
          status: 200,
          ok: true,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            uri: `at://did:plc:alice123/app.bsky.feed.post/rkey${captured.length}`,
            cid: `bafycid${captured.length}`,
          }),
        };
      }
      throw new Error(`Unexpected URL: ${req.url}`);
    };
    globalThis.fc = createMockFc({
      fetchHandler: (req) => fetchRouter(req),
      imageHandler: (url, opts) => imageHandler(url, opts),
      nowSecs,
      stateRef: stateBox,
    });
    globalThis.fc.unixNow = () => nowSecs;
  });

  afterEach(() => {
    globalThis.fc = originalFc;
  });

  it("exports valid Plugin API v1 meta with safe default Bluesky rate limits", () => {
    assert.equal(bluesky.meta.id, "bluesky");
    assert.equal(bluesky.meta.version, "0.3.8");
    assert.equal(bluesky.meta.min_core, "0.3.8");
    assert.equal(bluesky.meta.kind, "channel");
    assert.deepEqual(bluesky.meta.allowed_hosts, ["bsky.social", "*.bsky.network"]);
    assert.equal(bluesky.meta.account_schema.properties.app_password.format, "password");
    assert.deepEqual(bluesky.meta.capabilities.default_rate_limit, {
      min_interval_secs: 2,
      jitter_max_secs: 1,
      hourly_quota: 1500,
      daily_quota: 10500,
    });
  });

  it("validates account and destination configs", () => {
    const okAcct = bluesky.validate({
      scope: "account",
      config: {
        service_url: "https://pds.example.com/",
        identifier: " @alice.example.com ",
        app_password: " abcd-efgh ",
      },
    });
    assert.equal(okAcct.ok, true);
    assert.deepEqual(okAcct.normalized_config, {
      service_url: "https://pds.example.com",
      identifier: "alice.example.com",
      app_password: "abcd-efgh",
    });

    assert.equal(
      bluesky.validate({
        scope: "account",
        config: {
          service_url: "https://user:pass@bsky.social",
          identifier: "alice.bsky.social",
          app_password: "pw",
        },
      }).ok,
      false,
    );

    const okDest = bluesky.validate({
      scope: "destination",
      config: {
        embed_mode: "external_card",
        default_hashtags: "rss #Tech #rss",
        langs_override: "en, zh-CN",
      },
    });
    assert.equal(okDest.ok, true);
    assert.deepEqual(okDest.normalized_config, {
      embed_mode: "external_card",
      resolve_mentions: true,
      append_link: true,
      default_hashtags: "#rss #Tech",
      langs_override: "en,zh-CN",
    });
  });

  it("reuses cached session across posts and proactively refreshes before expiry", () => {
    const ctx = {
      account: baseAccount,
      destination: { embed_mode: "none" },
      entry: { title: "Hello Bluesky", summary_text: "First post body" },
      feed: { title: "Blog" },
      route: { locale: "en" },
    };

    // 1. Cold start -> createSession + createRecord
    const r1 = bluesky.deliver(ctx);
    assert.equal(r1.outcome, "delivered");
    assert.equal(
      captured.filter((r) => r.url.endsWith(".createSession")).length,
      1,
    );

    // 2. Second post 10 minutes later -> ZERO auth calls!
    nowSecs += 600;
    const r2 = bluesky.deliver(ctx);
    assert.equal(r2.outcome, "delivered");
    assert.equal(
      captured.filter((r) => r.url.endsWith(".createSession")).length,
      1,
    );
    assert.equal(
      captured.filter((r) => r.url.endsWith(".refreshSession")).length,
      0,
    );

    // 3. Near expiry (<120s left) -> refreshSession (NOT createSession!)
    nowSecs += 2950;
    const r3 = bluesky.deliver(ctx);
    assert.equal(r3.outcome, "delivered");
    assert.equal(
      captured.filter((r) => r.url.endsWith(".createSession")).length,
      1,
    );
    assert.equal(
      captured.filter((r) => r.url.endsWith(".refreshSession")).length,
      1,
    );
  });

  it("warms session in test() so the following deliver() makes zero login calls", () => {
    const testRes = bluesky.test({ account: baseAccount });
    assert.equal(testRes.ok, true);
    assert.match(testRes.message, /@alice\.bsky\.social/);
    assert.equal(captured.filter((r) => r.url.endsWith(".createSession")).length, 1);

    const deliverRes = bluesky.deliver({
      account: baseAccount,
      destination: { embed_mode: "none" },
      entry: { title: "Post after test" },
      feed: { title: "Blog" },
      route: { locale: "zh-CN" },
    });
    assert.equal(deliverRes.outcome, "delivered");
    assert.equal(captured.filter((r) => r.url.endsWith(".createSession")).length, 1);
  });

  it("recovers automatically from 401 ExpiredToken on createRecord via refreshSession", () => {
    // Prime session
    const first = bluesky.deliver({
      account: baseAccount,
      destination: { embed_mode: "none" },
      entry: { title: "Initial post" },
      feed: {},
      route: {},
    });
    assert.equal(first.outcome, "delivered");

    // Force first createRecord to return 401 ExpiredToken, then succeed after refreshSession.
    let expiredOnce = false;
    const baseRouter = fetchRouter;
    fetchRouter = (req) => {
      if (req.url.endsWith(".createRecord") && !expiredOnce) {
        expiredOnce = true;
        captured.push(req);
        return {
          status: 401,
          ok: false,
          headers: {},
          body: JSON.stringify({ error: "ExpiredToken", message: "Token has expired" }),
        };
      }
      return baseRouter(req);
    };

    const recovered = bluesky.deliver({
      account: baseAccount,
      destination: { embed_mode: "none" },
      entry: { title: "Recovered post" },
      feed: {},
      route: {},
    });
    assert.equal(recovered.outcome, "delivered");
    assert.equal(captured.filter((r) => r.url.endsWith(".refreshSession")).length, 1);
    assert.equal(captured.filter((r) => r.url.endsWith(".createSession")).length, 1);
  });

  it("returns permanent_failure on invalid createSession credentials and cools down credential group on 429", () => {
    fetchRouter = (req) => {
      captured.push(req);
      return {
        status: 401,
        ok: false,
        headers: {},
        body: JSON.stringify({ error: "AuthenticationRequired", message: "Invalid identifier or password" }),
      };
    };
    const badAuth = bluesky.deliver({
      account: baseAccount,
      destination: { embed_mode: "none" },
      entry: { title: "Should fail permanently" },
      feed: {},
      route: {},
    });
    assert.equal(badAuth.outcome, "permanent_failure");
    assert.equal(badAuth.status_code, 401);

    // 429 rate-limit with ratelimit-reset epoch -> cooldown_credential_group = true
    fetchRouter = (req) => {
      captured.push(req);
      return {
        status: 429,
        ok: false,
        headers: { "ratelimit-reset": String(nowSecs + 180) },
        body: JSON.stringify({ error: "RateLimitExceeded", message: "Rate limit exceeded" }),
      };
    };
    const limited = bluesky.deliver({
      account: baseAccount,
      destination: { embed_mode: "none" },
      entry: { title: "Rate limited" },
      feed: {},
      route: {},
    });
    assert.equal(limited.outcome, "retry");
    assert.equal(limited.status_code, 429);
    assert.equal(limited.retry_after_secs, 180);
    assert.equal(limited.cooldown_credential_group, true);
  });

  it("generates exact UTF-8 byte-offset official RichText facets for CJK, emoji, links, hashtags, and mentions", () => {
    const res = bluesky.deliver({
      account: baseAccount,
      destination: {
        embed_mode: "none",
        resolve_mentions: true,
        append_link: true,
        default_hashtags: "#FeedCourier",
      },
      entry: {
        title: "🚀 发布通知",
        summary_text: "感谢 @bsky.app 与 @unknown.example 支持 #开源 与 $BSKY 更新！",
        url: "https://feedcourier.com/v0.3.8",
      },
      feed: { title: "News" },
      route: { locale: "zh-CN" },
    });
    assert.equal(res.outcome, "delivered");

    const createReq = captured.find((r) => r.url.endsWith(".createRecord"));
    const body = JSON.parse(createReq.body);
    const record = body.record;
    assert.deepEqual(record.langs, ["zh"]);
    assert.ok(Array.isArray(record.facets));

    const textBytes = Buffer.from(record.text, "utf8");
    const decodedFacets = record.facets.map((f) => ({
      slice: textBytes.subarray(f.index.byteStart, f.index.byteEnd).toString("utf8"),
      feature: f.features[0],
    }));

    assert.ok(
      decodedFacets.some(
        (d) =>
          d.slice === "@bsky.app" &&
          d.feature.$type === "app.bsky.richtext.facet#mention" &&
          d.feature.did === "did:plc:z72i7hdynmk6r22z27h6tvur",
      ),
      `expected @bsky.app mention facet: ${JSON.stringify(decodedFacets)}`,
    );
    assert.ok(
      !decodedFacets.some((d) => d.slice === "@unknown.example"),
      "unresolved handle must be dropped cleanly from facets",
    );
    assert.ok(
      decodedFacets.some(
        (d) => d.slice === "#开源" && d.feature.$type === "app.bsky.richtext.facet#tag" && d.feature.tag === "开源",
      ),
    );
    assert.ok(
      decodedFacets.some(
        (d) => d.slice === "$BSKY" && d.feature.$type === "app.bsky.richtext.facet#tag" && d.feature.tag === "$BSKY",
      ),
    );
    assert.ok(
      decodedFacets.some(
        (d) =>
          d.slice === "https://feedcourier.com/v0.3.8" &&
          d.feature.$type === "app.bsky.richtext.facet#link" &&
          d.feature.uri === "https://feedcourier.com/v0.3.8",
      ),
    );

    // Second delivery reuses cached @bsky.app DID without another resolveHandle call!
    const resolvesBefore = captured.filter((r) => r.url.includes(".resolveHandle")).length;
    bluesky.deliver({
      account: baseAccount,
      destination: { embed_mode: "none", resolve_mentions: true },
      entry: { title: "Hi @bsky.app again" },
      feed: {},
      route: {},
    });
    const resolvesAfter = captured.filter((r) => r.url.includes(".resolveHandle")).length;
    assert.equal(resolvesAfter, resolvesBefore);
  });

  it("switches auto embed between images (with aspectRatio + text link) and external card", () => {
    // 1. Entry with images -> app.bsky.embed.images + URL in post text
    const imgRes = bluesky.deliver({
      account: baseAccount,
      destination: { embed_mode: "auto", append_link: true },
      entry: {
        title: "Gallery Post",
        summary_text: "Two scenic photos",
        url: "https://example.com/gallery",
        media: [
          { kind: "image", url: "https://cdn.example.com/1.jpg", caption: "Photo 1" },
          { kind: "image", url: "https://cdn.example.com/2.jpg", caption: "Photo 2" },
        ],
      },
      feed: { title: "Photos" },
      route: { locale: "en" },
    });
    assert.equal(imgRes.outcome, "delivered");
    const imgCreate = JSON.parse(captured.find((r) => r.url.endsWith(".createRecord")).body);
    assert.equal(imgCreate.record.embed.$type, "app.bsky.embed.images");
    assert.equal(imgCreate.record.embed.images.length, 2);
    assert.deepEqual(imgCreate.record.embed.images[0].aspectRatio, { width: 1200, height: 800 });
    assert.ok(imgCreate.record.text.includes("https://example.com/gallery"));

    // 2. Entry with no images -> app.bsky.embed.external + favicon thumb, no duplicate raw URL
    captured.length = 0;
    const extRes = bluesky.deliver({
      account: baseAccount,
      destination: { embed_mode: "auto", append_link: true },
      entry: {
        title: "Article Link",
        summary_text: "Summary text for card",
        url: "https://example.com/article",
        media: [],
      },
      feed: { title: "News", favicon_url: "https://example.com/icon.png" },
      route: { locale: "en" },
    });
    assert.equal(extRes.outcome, "delivered");
    const extCreate = JSON.parse(captured.find((r) => r.url.endsWith(".createRecord")).body);
    assert.equal(extCreate.record.embed.$type, "app.bsky.embed.external");
    assert.equal(extCreate.record.embed.external.uri, "https://example.com/article");
    assert.ok(extCreate.record.embed.external.thumb);
    assert.ok(!extCreate.record.text.includes("https://example.com/article"));
  });

  it("enforces 300-grapheme ceiling and checkpoint idempotency", () => {
    const longBody = "👨‍👩‍👧‍👦中文测试内容".repeat(60);
    const res = bluesky.deliver({
      account: baseAccount,
      destination: { embed_mode: "none", append_link: true, default_hashtags: "#news" },
      entry: {
        title: "Long Entry",
        summary_text: longBody,
        url: "https://example.com/long",
      },
      feed: {},
      route: {},
    });
    assert.equal(res.outcome, "delivered");
    const rec = JSON.parse(captured.find((r) => r.url.endsWith(".createRecord")).body).record;
    assert.ok(graphemeList(rec.text).length <= 300);
    assert.ok(rec.text.includes("https://example.com/long"));
    assert.ok(rec.text.includes("#news"));

    // Replay with checkpoint -> 0 HTTP requests
    captured.length = 0;
    const replay = bluesky.deliver({
      account: baseAccount,
      destination: { embed_mode: "none" },
      entry: { title: "Long Entry" },
      checkpoint: res.checkpoint,
    });
    assert.equal(replay.outcome, "delivered");
    assert.equal(captured.length, 0);
  });
});
