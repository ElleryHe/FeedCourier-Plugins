/**
 * FeedCourier Channel Plugin: Bluesky (Plugin API v1, min_core 0.3.8)
 * Pure ECMAScript (Boa sandbox safe) — zero imports, synchronous execution via globalThis.fc.
 *
 * Adapts the official @atproto/api (0.34.3) RichText facet detection rules and official IANA TLD
 * registry for exact UTF-8 byte-offset links, #hashtags, $cashtags, and @mentions.
 * Reuses and proactively refreshes encrypted AT Protocol sessions in fc.accountState to stay well
 * within Bluesky's createSession (30/5min, 300/day) and write-point (5,000/hr, 35,000/day) limits.
 */

const MAX_POST_GRAPHEMES = 300;
const MAX_EXTERNAL_TITLE_CHARS = 300;
const MAX_EXTERNAL_DESC_CHARS = 600;
const MAX_ALT_TEXT_CHARS = 1000;
const MAX_IMAGES_PER_POST = 4;
const MAX_IMAGE_BLOB_BYTES = 976_562;
const MAX_IMAGE_DIMENSION = 2048;
const MAX_MENTION_RESOLUTIONS = 3;
const ACCESS_TOKEN_REFRESH_MARGIN_SECS = 120;
const REFRESH_TOKEN_MIN_MARGIN_SECS = 30;
const DID_CACHE_TTL_SECS = 24 * 60 * 60;
const DID_CACHE_MAX_ENTRIES = 64;
const DEFAULT_SERVICE_URL = "https://bsky.social";
const VALID_EMBED_MODES = new Set(["auto", "images_only", "external_card", "none"]);

const SERVER_URL_RE = /^(https?):\/\/([^/?#@\s]+)(\/[^?#\s]*)?(?:[?#].*)?$/i;
const IPV6_AUTHORITY_RE = /^\[[0-9a-fA-F:]+\](?::(\d{1,5}))?$/;
const HOST_AUTHORITY_RE =
  /^([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*)(?::(\d{1,5}))?$/;
const LANG_TAG_RE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const DEDUPE_STRIP_RE =
  /[\s.,!?;:'"`()[\]{}<>《》【】「」『』（）—–\-_·•…，。！？；：、~@#$%^&*+=|\\/]+/g;

// =============================================================================
// Official @atproto/api@0.34.3 RichText Detection & UnicodeString (Boa-adapted)
// =============================================================================

const OFFICIAL_TLDS = new Set("aaa aarp abb abbott abbvie abc able abogado abudhabi ac academy accenture accountant accountants aco actor ad ads adult ae aeg aero aetna af afl africa ag agakhan agency ai aig airbus airforce airtel akdn al alibaba alipay allfinanz allstate ally alsace alstom am amazon americanexpress americanfamily amex amfam amica amsterdam analytics android anquan anz ao aol apartments app apple aq aquarelle ar arab aramco archi army arpa art arte as asda asia associates at athleta attorney au auction audi audible audio auspost author auto autos aw aws ax axa az azure ba baby baidu banamex band bank bar barcelona barclaycard barclays barefoot bargains baseball basketball bauhaus bayern bb bbc bbt bbva bcg bcn bd be beats beauty beer berlin best bestbuy bet bf bg bh bharti bi bible bid bike bing bingo bio biz bj black blackfriday blockbuster blog bloomberg blue bm bms bmw bn bnpparibas bo boats boehringer bofa bom bond boo book booking bosch bostik boston bot boutique box br bradesco bridgestone broadway broker brother brussels bs bt build builders business buy buzz bv bw by bz bzh ca cab cafe cal call calvinklein cam camera camp canon capetown capital capitalone car caravan cards care career careers cars casa case cash casino cat catering catholic cba cbn cbre cc cd center ceo cern cf cfa cfd cg ch chanel channel charity chase chat cheap chintai christmas chrome church ci cipriani circle cisco citadel citi citic city ck cl claims cleaning click clinic clinique clothing cloud club clubmed cm cn co coach codes coffee college cologne com commbank community company compare computer comsec condos construction consulting contact contractors cooking cool coop corsica country coupon coupons courses cpa cr credit creditcard creditunion cricket crown crs cruise cruises cu cuisinella cv cw cx cy cymru cyou cz dad dance data date dating datsun day dclk dds de deal dealer deals degree delivery dell deloitte delta democrat dental dentist desi design dev dhl diamonds diet digital direct directory discount discover dish diy dj dk dm dnp do docs doctor dog domains dot download drive dtv dubai dupont durban dvag dvr dz earth eat ec eco edeka edu education ee eg email emerck energy engineer engineering enterprises epson equipment er ericsson erni es esq estate et eu eurovision eus events exchange expert exposed express extraspace fage fail fairwinds faith family fan fans farm farmers fashion fast fedex feedback ferrari ferrero fi fidelity fido film final finance financial fire firestone firmdale fish fishing fit fitness fj fk flickr flights flir florist flowers fly fm fo foo food football ford forex forsale forum foundation fox fr free fresenius frl frogans frontier ftr fujitsu fun fund furniture futbol fyi ga gal gallery gallo gallup game games gap garden gay gb gbiz gd gdn ge gea gent genting george gf gg ggee gh gi gift gifts gives giving gl glass gle global globo gm gmail gmbh gmo gmx gn godaddy gold goldpoint golf goo goodyear goog google gop got gov gp gq gr grainger graphics gratis green gripe grocery group gs gt gu gucci guge guide guitars guru gw gy hair hamburg hangout haus hbo hdfc hdfcbank health healthcare help helsinki here hermes hiphop hisamitsu hitachi hiv hk hkt hm hn hockey holdings holiday homedepot homegoods homes homesense honda horse hospital host hosting hot hotels hotmail house how hr hsbc ht hu hughes hyatt hyundai ibm icbc ice icu id ie ieee ifm ikano il im imamat imdb immo immobilien in inc industries infiniti info ing ink institute insurance insure int international intuit investments io ipiranga iq ir irish is ismaili ist istanbul it itau itv jaguar java jcb je jeep jetzt jewelry jio jll jm jmp jnj jo jobs joburg jot joy jp jpmorgan jprs juegos juniper kaufen kddi ke kerryhotels kerryproperties kfh kg kh ki kia kids kim kindle kitchen kiwi km kn koeln komatsu kosher kp kpmg kpn kr krd kred kuokgroup kw ky kyoto kz la lacaixa lamborghini lamer land landrover lanxess lasalle lat latino latrobe law lawyer lb lc lds lease leclerc lefrak legal lego lexus lgbt li lidl life lifeinsurance lifestyle lighting like lilly limited limo lincoln link live living lk llc llp loan loans locker locus lol london lotte lotto love lpl lplfinancial lr ls lt ltd ltda lu lundbeck luxe luxury lv ly ma madrid maif maison makeup man management mango map market marketing markets marriott marshalls mattel mba mc mckinsey md me med media meet melbourne meme memorial men menu merckmsd mg mh miami microsoft mil mini mint mit mitsubishi mk ml mlb mls mm mma mn mo mobi mobile moda moe moi mom monash money monster mormon mortgage moscow moto motorcycles mov movie mp mq mr ms msd mt mtn mtr mu museum music mv mw mx my mz na nab nagoya name navy nba nc ne nec net netbank netflix network neustar new news next nextdirect nexus nf nfl ng ngo nhk ni nico nike nikon ninja nissan nissay nl no nokia norton now nowruz nowtv np nr nra nrw ntt nu nyc nz obi observer office okinawa olayan olayangroup ollo om omega one ong onl online ooo open oracle orange org organic origins osaka otsuka ott ovh pa page panasonic paris pars partners parts party pay pccw pe pet pf pfizer pg ph pharmacy phd philips phone photo photography photos physio pics pictet pictures pid pin ping pink pioneer pizza pk pl place play playstation plumbing plus pm pn pnc pohl poker politie porn post pr praxi press prime pro prod productions prof progressive promo properties property protection pru prudential ps pt pub pw pwc py qa qpon quebec quest racing radio re read realestate realtor realty recipes red redumbrella rehab reise reisen reit reliance ren rent rentals repair report republican rest restaurant review reviews rexroth rich richardli ricoh ril rio rip ro rocks rodeo rogers room rs rsvp ru rugby ruhr run rw rwe ryukyu sa saarland safe safety sakura sale salon samsclub samsung sandvik sandvikcoromant sanofi sap sarl sas save saxo sb sbi sbs sc scb schaeffler schmidt scholarships school schule schwarz science scot sd se search seat secure security seek select sener services seven sew sex sexy sfr sg sh shangrila sharp shell shia shiksha shoes shop shopping shouji show si silk sina singles site sj sk ski skin sky skype sl sling sm smart smile sn sncf so soccer social softbank software sohu solar solutions song sony soy spa space sport spot sr srl ss st stada staples star statebank statefarm stc stcgroup stockholm storage store stream studio study style su sucks supplies supply support surf surgery suzuki sv swatch swiss sx sy sydney systems sz tab taipei talk taobao target tatamotors tatar tattoo tax taxi tc tci td tdk team tech technology tel temasek tennis teva tf tg th thd theater theatre tiaa tickets tienda tips tires tirol tj tjmaxx tjx tk tkmaxx tl tm tmall tn to today tokyo tools top toray toshiba total tours town toyota toys tr trade trading training travel travelers travelersinsurance trust trv tt tube tui tunes tushu tv tvs tw tz ua ubank ubs ug uk unicom university uno uol ups us uy uz va vacations vana vanguard vc ve vegas ventures verisign vermögensberater vermögensberatung versicherung vet vg vi viajes video vig viking villas vin vip virgin visa vision viva vivo vlaanderen vn vodka volvo vote voting voto voyage vu wales walmart walter wang wanggou watch watches weather weatherchannel webcam weber website wed wedding weibo weir wf whoswho wien wiki williamhill win windows wine winners wme wolterskluwer woodside work works world wow ws wtc wtf xbox xerox xihuan xin xxx xyz yachts yahoo yamaxun yandex ye yodobashi yoga yokohama you youtube yt yun za zappos zara zero zip zm zone zuerich zw ελ ευ бг бел дети ею католик ком мкд мон москва онлайн орг рус рф сайт срб укр қаз հայ ישראל קום ابوظبي ارامكو الاردن البحرين الجزائر السعودية العليان المغرب امارات ایران بارت بازار بيتك بھارت تونس سودان سورية شبكة عراق عرب عمان فلسطين قطر كاثوليك كوم مصر مليسيا موريتانيا موقع همراه پاکستان ڀارت कॉम नेट भारत भारतम् भारोत संगठन বাংলা ভারত ভাৰত ਭਾਰਤ ભારત ଭାରତ இந்தியா இலங்கை சிங்கப்பூர் భారత్ ಭಾರತ ഭാരതം ලංකා คอม ไทย ລາວ გე みんな アマゾン クラウド グーグル コム ストア セール ファッション ポイント 世界 中信 中国 中國 中文网 亚马逊 企业 佛山 信息 健康 八卦 公司 公益 台湾 台灣 商城 商店 商标 嘉里 嘉里大酒店 在线 大拿 天主教 娱乐 家電 广东 微博 慈善 我爱你 手机 招聘 政务 政府 新加坡 新闻 时尚 書籍 机构 淡马锡 游戏 澳門 点看 移动 组织机构 网址 网店 网站 网络 联通 谷歌 购物 通販 集团 電訊盈科 飞利浦 食品 餐厅 香格里拉 香港 닷넷 닷컴 삼성 한국".split(" "));

const MENTION_REGEX = /(^|\s|\()(@)([a-zA-Z0-9.-]+)(\b)/g;
const URL_REGEX =
  /(^|\s|\()((https?:\/\/[\S]+)|((?<domain>[a-z][a-z0-9]*(\.[a-z0-9]+)+)[\S]*))/gim;
const TRAILING_PUNCTUATION_REGEX = /\p{P}+$/gu;
const TAG_REGEX =
  /(^|\s)[#＃]((?!\ufe0f)[^\s\u00AD\u2060\u200A\u200B\u200C\u200D\u20e2]*[^\d\s\p{P}\u00AD\u2060\u200A\u200B\u200C\u200D\u20e2]+[^\s\u00AD\u2060\u200A\u200B\u200C\u200D\u20e2]*)?/gu;
const CASHTAG_REGEX =
  /(^|\s|\()\$([A-Za-z][A-Za-z0-9]{0,4})(?=\s|$|[.,;:!?)"'\u2019])/gu;
const EXCESS_SPACE_RE = /[\r\n]([\u00AD\u2060\u200D\u200C\u200B\s]*[\r\n]){2,}/g;

class UnicodeString {
  constructor(utf16) {
    this.utf16 = String(utf16 ?? "");
    this._graphemeLen = undefined;
  }

  get length() {
    return fc.utf8ByteLength(this.utf16);
  }

  get graphemeLength() {
    if (this._graphemeLen === undefined) {
      this._graphemeLen = fc.graphemeLength(this.utf16);
    }
    return this._graphemeLen;
  }

  utf16IndexToUtf8Index(index) {
    return fc.utf8ByteLength(this.utf16.slice(0, index));
  }

  toString() {
    return this.utf16;
  }
}

function isValidDomain(str) {
  const lower = String(str ?? "").toLowerCase();
  const dot = lower.lastIndexOf(".");
  if (dot <= 0 || dot === lower.length - 1) {
    return false;
  }
  return OFFICIAL_TLDS.has(lower.slice(dot + 1));
}

function detectFacets(unicodeText) {
  let match;
  const facets = [];
  const raw = unicodeText.utf16;

  // 1. Mentions (@handle.tld)
  MENTION_REGEX.lastIndex = 0;
  while ((match = MENTION_REGEX.exec(raw))) {
    const handle = match[3];
    if (!isValidDomain(handle) && !handle.endsWith(".test")) {
      continue;
    }
    const start = raw.indexOf(handle, match.index) - 1;
    facets.push({
      $type: "app.bsky.richtext.facet",
      index: {
        byteStart: unicodeText.utf16IndexToUtf8Index(start),
        byteEnd: unicodeText.utf16IndexToUtf8Index(start + handle.length + 1),
      },
      features: [
        {
          $type: "app.bsky.richtext.facet#mention",
          did: handle,
        },
      ],
    });
  }

  // 2. Links (explicit http(s):// URLs and bare valid-TLD domains)
  URL_REGEX.lastIndex = 0;
  while ((match = URL_REGEX.exec(raw))) {
    let uri = match[2];
    if (!/^https?:\/\//i.test(uri)) {
      const domain = match.groups ? match.groups.domain : undefined;
      if (!domain || !isValidDomain(domain)) {
        continue;
      }
      uri = `https://${uri}`;
    }
    const start = raw.indexOf(match[2], match.index);
    const index = { start, end: start + match[2].length };
    if (/[.,;:!?]$/.test(uri)) {
      uri = uri.slice(0, -1);
      index.end -= 1;
    }
    if (/[)]$/.test(uri) && !uri.includes("(")) {
      uri = uri.slice(0, -1);
      index.end -= 1;
    }
    facets.push({
      $type: "app.bsky.richtext.facet",
      index: {
        byteStart: unicodeText.utf16IndexToUtf8Index(index.start),
        byteEnd: unicodeText.utf16IndexToUtf8Index(index.end),
      },
      features: [
        {
          $type: "app.bsky.richtext.facet#link",
          uri,
        },
      ],
    });
  }

  // 3. Hashtags (#tag and full-width ＃tag)
  TAG_REGEX.lastIndex = 0;
  while ((match = TAG_REGEX.exec(raw))) {
    const leading = match[1];
    let tag = match[2];
    if (!tag) continue;
    tag = tag.trim().replace(TRAILING_PUNCTUATION_REGEX, "");
    if (tag.length === 0 || (tag.length > 64 && fc.graphemeLength(tag) > 64)) {
      continue;
    }
    const start = match.index + leading.length;
    facets.push({
      $type: "app.bsky.richtext.facet",
      index: {
        byteStart: unicodeText.utf16IndexToUtf8Index(start),
        byteEnd: unicodeText.utf16IndexToUtf8Index(start + 1 + tag.length),
      },
      features: [
        {
          $type: "app.bsky.richtext.facet#tag",
          tag,
        },
      ],
    });
  }

  // 4. Cashtags ($TICKER)
  CASHTAG_REGEX.lastIndex = 0;
  while ((match = CASHTAG_REGEX.exec(raw))) {
    const leading = match[1];
    let ticker = match[2];
    if (!ticker) continue;
    ticker = ticker.toUpperCase();
    const start = match.index + leading.length;
    facets.push({
      $type: "app.bsky.richtext.facet",
      index: {
        byteStart: unicodeText.utf16IndexToUtf8Index(start),
        byteEnd: unicodeText.utf16IndexToUtf8Index(start + 1 + ticker.length),
      },
      features: [
        {
          $type: "app.bsky.richtext.facet#tag",
          tag: `$${ticker}`,
        },
      ],
    });
  }

  return facets.length > 0 ? facets : undefined;
}

class RichText {
  constructor(props, opts) {
    let rawText = String(props && props.text !== undefined ? props.text : "");
    if (opts && opts.cleanNewlines) {
      rawText = rawText.replace(EXCESS_SPACE_RE, "\n\n");
    }
    this.unicodeText = new UnicodeString(rawText);
    this.facets = props && Array.isArray(props.facets) ? props.facets : undefined;
  }

  get text() {
    return this.unicodeText.toString();
  }

  get length() {
    return this.unicodeText.length;
  }

  get graphemeLength() {
    return this.unicodeText.graphemeLength;
  }

  detectFacetsSync(resolveHandleFn, options) {
    const resolveMentions = !options || options.resolveMentions !== false;
    const maxMentions =
      options && typeof options.maxMentions === "number"
        ? options.maxMentions
        : MAX_MENTION_RESOLUTIONS;

    const detected = detectFacets(this.unicodeText);
    if (!detected || detected.length === 0) {
      this.facets = undefined;
      return;
    }

    // Prefer link facets when a URL itself contains '#' or '@' substrings that also matched.
    const linkFacets = detected.filter(
      (f) => f.features[0] && f.features[0].$type === "app.bsky.richtext.facet#link",
    );
    const nonLinkFacets = detected.filter(
      (f) => !f.features[0] || f.features[0].$type !== "app.bsky.richtext.facet#link",
    );

    const accepted = [];
    const overlapsExisting = (cand) =>
      accepted.some(
        (ex) =>
          cand.index.byteStart < ex.index.byteEnd &&
          cand.index.byteEnd > ex.index.byteStart,
      );

    for (const lf of linkFacets) {
      if (lf.index.byteStart < lf.index.byteEnd && !overlapsExisting(lf)) {
        accepted.push(lf);
      }
    }

    let resolvedHandleLookups = 0;
    const perPostHandleMap = Object.create(null);

    for (const f of nonLinkFacets) {
      if (f.index.byteStart >= f.index.byteEnd || overlapsExisting(f)) {
        continue;
      }
      const feat = f.features[0];
      if (feat && feat.$type === "app.bsky.richtext.facet#mention") {
        if (!resolveMentions || typeof resolveHandleFn !== "function") {
          continue;
        }
        const handleLower = String(feat.did || "").toLowerCase();
        if (!handleLower) continue;

        let did;
        if (Object.prototype.hasOwnProperty.call(perPostHandleMap, handleLower)) {
          did = perPostHandleMap[handleLower];
        } else if (resolvedHandleLookups < maxMentions) {
          resolvedHandleLookups += 1;
          did = resolveHandleFn(handleLower);
          perPostHandleMap[handleLower] = did || "";
        } else {
          did = "";
        }

        if (did && did.startsWith("did:")) {
          accepted.push({
            $type: "app.bsky.richtext.facet",
            index: f.index,
            features: [
              {
                $type: "app.bsky.richtext.facet#mention",
                did,
              },
            ],
          });
        }
        continue;
      }

      accepted.push(f);
    }

    accepted.sort((a, b) => a.index.byteStart - b.index.byteStart);
    this.facets = accepted.length > 0 ? accepted : undefined;
  }
}

// =============================================================================
// Plugin Manifest (Plugin API v1)
// =============================================================================

export const meta = {
  id: "bluesky",
  name: "Bluesky",
  version: "0.3.8",
  api_version: "1",
  kind: "channel",
  min_core: "0.3.8",
  category: "delivery",
  icon: "cloud",
  description: {
    en: "Publish RSS entries to Bluesky (bsky.social or self-hosted PDS) with official @atproto/api RichText facets, smart image/link embeds, session token reuse, and point-budget rate limits.",
    zh: "将 RSS 文章发布到 Bluesky（官方 bsky.social 或自建 PDS），适配官方 @atproto/api 富文本解析、智能配图/外链卡片、会话令牌复用与积分速率控制。",
  },
  homepage: "https://feedcourier.ellery.me/plugins/js-plugins",
  repository: "https://github.com/ElleryHe/FeedCourier-Plugins/tree/main/plugins/channels/bluesky",
  allowed_hosts: ["bsky.social", "*.bsky.network"],
  hooks: [],
  permissions: ["network"],
  account_schema: {
    type: "object",
    required: ["service_url", "identifier", "app_password"],
    properties: {
      service_url: {
        type: "string",
        format: "uri",
        title: "PDS Service URL",
        default: DEFAULT_SERVICE_URL,
        placeholder: DEFAULT_SERVICE_URL,
        description:
          "Official https://bsky.social or your self-hosted AT Protocol PDS base URL.",
      },
      identifier: {
        type: "string",
        title: "Handle or DID",
        placeholder: "alice.bsky.social",
        description:
          "Bluesky account handle (without leading @) or DID (did:plc:...).",
      },
      app_password: {
        type: "string",
        format: "password",
        title: "App Password",
        description:
          "Create a dedicated App Password in Bluesky Settings → Privacy and Security → App Passwords (encrypted at rest).",
      },
    },
  },
  destination_schema: {
    type: "object",
    properties: {
      embed_mode: {
        type: "string",
        title: "Embed Mode",
        enum: ["auto", "images_only", "external_card", "none"],
        default: "auto",
        description:
          "auto uploads up to 4 body images (keeping article link in post text) or falls back to an external link preview card when no images exist.",
      },
      resolve_mentions: {
        type: "boolean",
        title: "Resolve @mentions to DIDs",
        default: true,
        description:
          "Resolve up to 3 unique @handle mentions per post via com.atproto.identity.resolveHandle (24h cached; unresolved mentions degrade to plain text).",
      },
      append_link: {
        type: "boolean",
        title: "Append Article Link in Text",
        default: true,
        description:
          "Append the clickable article URL to post text when posting images or without an external link card.",
      },
      default_hashtags: {
        type: "string",
        title: "Default Hashtags (Optional)",
        placeholder: "#rss #news",
        description:
          "Optional space-separated hashtags appended to each post (e.g. #rss #tech).",
      },
      langs_override: {
        type: "string",
        title: "Language Tags Override (Optional)",
        placeholder: "en,zh",
        description:
          "Optional comma-separated BCP-47 language codes (max 3). Leave blank to inherit the route delivery locale.",
      },
    },
  },
  capabilities: {
    supports_html: false,
    max_text_len: MAX_POST_GRAPHEMES,
    default_rate_limit: {
      min_interval_secs: 2,
      jitter_max_secs: 1,
      hourly_quota: 1500,
      daily_quota: 10500,
    },
  },
};

// =============================================================================
// URL, String & Header Utilities
// =============================================================================

function isValidAuthority(authority) {
  let match = IPV6_AUTHORITY_RE.exec(authority);
  let portStr;
  if (match) {
    portStr = match[1];
  } else {
    match = HOST_AUTHORITY_RE.exec(authority);
    if (!match) return false;
    portStr = match[2];
  }
  if (portStr !== undefined) {
    const port = Number.parseInt(portStr, 10);
    if (!Number.isFinite(port) || port < 1 || port > 65535) {
      return false;
    }
  }
  return true;
}

function normalizeServiceUrl(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed || /[\x00-\x1f\x7f]/.test(trimmed)) {
    return null;
  }
  const match = SERVER_URL_RE.exec(trimmed);
  if (!match) {
    return null;
  }
  const scheme = match[1].toLowerCase();
  const authority = match[2];
  if (authority.indexOf("@") !== -1 || !isValidAuthority(authority)) {
    return null;
  }
  const rawPath = match[3] || "";
  const cleanPath = rawPath.replace(/\/+$/, "");
  return `${scheme}://${authority.toLowerCase()}${cleanPath}`;
}

function normalizeHttpUrl(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed || trimmed.length > 2048 || /[\x00-\x1f\x7f\s]/.test(trimmed)) {
    return null;
  }
  const match = /^(https?):\/\/([^/?#@\s]+)(?:[/?#].*)?$/i.exec(trimmed);
  if (!match || !isValidAuthority(match[2])) {
    return null;
  }
  return trimmed;
}

function normalizeIdentifier(raw) {
  let s = String(raw ?? "").trim();
  if (s.startsWith("@")) {
    s = s.slice(1).trim();
  }
  if (!s || s.length > 256 || /[\x00-\x1f\x7f\s]/.test(s)) {
    return null;
  }
  return s;
}

function collapseSingleLine(raw) {
  return String(raw ?? "")
    .replace(/[\r\n\t\x00-\x1f\x7f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanMultilineText(raw) {
  const normalized = String(raw ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
  const lines = normalized.split("\n").map((line) => line.replace(/[ \t]+/g, " ").trim());
  const out = [];
  let blankStreak = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length === 0) {
      blankStreak += 1;
      if (out.length > 0 && blankStreak === 1) {
        out.push("");
      }
    } else {
      blankStreak = 0;
      out.push(lines[i]);
    }
  }
  while (out.length > 0 && out[out.length - 1] === "") {
    out.pop();
  }
  return out.join("\n").trim();
}

function normalizeForComparison(text) {
  return String(text ?? "").toLowerCase().replace(DEDUPE_STRIP_RE, "");
}

function stripDuplicateLeadingTitle(title, body) {
  if (!title || !body) return body;
  const normTitle = normalizeForComparison(title);
  if (!normTitle) return body;
  const paragraphs = body.split(/\n\s*\n/);
  if (paragraphs.length === 0) return body;
  const firstNorm = normalizeForComparison(paragraphs[0]);
  if (firstNorm === normTitle) {
    return paragraphs.slice(1).join("\n\n").trim();
  }
  if (paragraphs.length === 1 && firstNorm.startsWith(normTitle) && firstNorm.length <= normTitle.length + 6) {
    return "";
  }
  return body;
}

function normalizeHashtags(raw) {
  const trimmed = collapseSingleLine(raw);
  if (!trimmed) return "";
  const tokens = trimmed.split(/\s+/);
  const seen = new Set();
  const clean = [];
  for (let i = 0; i < tokens.length; i++) {
    let tok = tokens[i].replace(/^[#＃]+/, "").replace(TRAILING_PUNCTUATION_REGEX, "");
    if (!tok) continue;
    if (fc.graphemeLength(tok) > 64) {
      tok = fc.truncateGraphemes(tok, 64, "");
    }
    const key = tok.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(`#${tok}`);
    }
    if (clean.length >= 8) break;
  }
  return clean.join(" ");
}

function parseLangTags(overrideRaw, routeLocale) {
  const raw = collapseSingleLine(overrideRaw);
  const out = [];
  if (raw) {
    const parts = raw.split(/[,\s]+/);
    for (let i = 0; i < parts.length; i++) {
      const tag = parts[i].trim();
      if (tag && LANG_TAG_RE.test(tag) && out.indexOf(tag) === -1) {
        out.push(tag);
        if (out.length >= 3) break;
      }
    }
  }
  if (out.length > 0) {
    return out;
  }
  const loc = String(routeLocale ?? "").trim().toLowerCase();
  if (loc.startsWith("zh")) return ["zh"];
  if (loc.startsWith("en")) return ["en"];
  return undefined;
}

function getHeaderCaseInsensitive(headers, name) {
  if (!headers || typeof headers !== "object") return null;
  const target = name.toLowerCase();
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === target) {
      const val = headers[keys[i]];
      return val !== undefined && val !== null ? String(val) : null;
    }
  }
  return null;
}

function parseRateLimitRetryAfter(headers) {
  const retryAfterRaw = getHeaderCaseInsensitive(headers, "retry-after");
  if (retryAfterRaw) {
    const n = Number.parseInt(retryAfterRaw.trim(), 10);
    if (Number.isFinite(n) && n > 0) {
      return Math.min(n, 3600);
    }
  }
  const resetRaw = getHeaderCaseInsensitive(headers, "ratelimit-reset");
  if (resetRaw) {
    const resetEpoch = Number.parseInt(resetRaw.trim(), 10);
    if (Number.isFinite(resetEpoch) && resetEpoch > 0) {
      const delta = resetEpoch - fc.unixNow();
      if (delta > 0) {
        return Math.min(delta, 3600);
      }
      return 5;
    }
  }
  return 60;
}

function parseJsonSafe(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function decodeJwtExp(jwt) {
  if (typeof jwt !== "string") return null;
  const parts = jwt.split(".");
  if (parts.length < 2 || !parts[1]) return null;
  try {
    const decoded = fc.base64Decode(parts[1]);
    const payload = JSON.parse(decoded);
    if (payload && typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
      return Math.floor(payload.exp);
    }
  } catch {
    return null;
  }
  return null;
}

function isExpiredTokenError(status, parsedBody) {
  if (status !== 400 && status !== 401) return false;
  const errCode = parsedBody && typeof parsedBody.error === "string" ? parsedBody.error : "";
  return errCode === "ExpiredToken" || errCode === "InvalidToken";
}

function formatIsoNow() {
  return new Date(fc.unixNow() * 1000).toISOString();
}

// =============================================================================
// Encrypted Account State: Session Reuse/Refresh & 24h Handle->DID Cache
// =============================================================================

function loadAccountState() {
  try {
    const raw = fc.accountState ? fc.accountState.get() : null;
    if (raw && typeof raw === "object") {
      return {
        session: raw.session && typeof raw.session === "object" ? raw.session : null,
        didCache: raw.didCache && typeof raw.didCache === "object" ? raw.didCache : {},
      };
    }
  } catch {
    // Ignore if accountState is unavailable during validate()
  }
  return { session: null, didCache: {} };
}

function saveAccountState(state) {
  if (!fc.accountState) return;
  const now = fc.unixNow();
  const prunedCache = {};
  const entries = [];
  if (state.didCache && typeof state.didCache === "object") {
    const keys = Object.keys(state.didCache);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const item = state.didCache[k];
      if (item && typeof item.did === "string" && typeof item.exp === "number" && item.exp > now) {
        entries.push([k, item]);
      }
    }
  }
  entries.sort((a, b) => b[1].exp - a[1].exp);
  for (let i = 0; i < Math.min(entries.length, DID_CACHE_MAX_ENTRIES); i++) {
    prunedCache[entries[i][0]] = entries[i][1];
  }
  try {
    fc.accountState.set({
      session: state.session || null,
      didCache: prunedCache,
    });
  } catch {
    // Best-effort persistence
  }
}

function createSessionErrorOutcome(resp, parsedBody, actionLabel) {
  const errCode = parsedBody && parsedBody.error ? String(parsedBody.error) : "";
  const errMsg = parsedBody && parsedBody.message ? String(parsedBody.message) : "";
  const detail = errCode || errMsg ? `${errCode}${errCode && errMsg ? ": " : ""}${errMsg}` : `HTTP ${resp.status}`;

  if (resp.status === 429) {
    return {
      outcome: "retry",
      status_code: 429,
      retry_after_secs: parseRateLimitRetryAfter(resp.headers),
      cooldown_credential_group: true,
      diagnostic: `Bluesky ${actionLabel} rate-limited (429): ${detail}`,
    };
  }
  if (resp.status === 401 || resp.status === 403 || errCode === "AuthenticationRequired" || errCode === "AccountTakedown" || errCode === "AuthFactorTokenRequired") {
    return {
      outcome: "permanent_failure",
      status_code: resp.status,
      diagnostic: `Bluesky ${actionLabel} rejected credentials (${resp.status}): ${detail}`,
    };
  }
  if (resp.status >= 500 || resp.status === 408) {
    return {
      outcome: "retry",
      status_code: resp.status,
      diagnostic: `Bluesky ${actionLabel} temporary upstream error (${resp.status}): ${detail}`,
    };
  }
  return {
    outcome: "permanent_failure",
    status_code: resp.status,
    diagnostic: `Bluesky ${actionLabel} failed (${resp.status}): ${detail}`,
  };
}

function ensureSession(account, state, budget, forceRefresh) {
  const serviceUrl = normalizeServiceUrl(account.service_url || DEFAULT_SERVICE_URL);
  const identifier = normalizeIdentifier(account.identifier);
  const appPassword = String(account.app_password ?? "").trim();

  if (!serviceUrl || !identifier || !appPassword) {
    return {
      ok: false,
      errorOutcome: {
        outcome: "permanent_failure",
        diagnostic: "Bluesky account requires valid service_url, identifier, and app_password",
      },
    };
  }

  const now = fc.unixNow();
  const identKey = identifier.toLowerCase();
  const cached = state.session;
  const matchesAccount =
    cached &&
    cached.service_url === serviceUrl &&
    String(cached.identifier || "").toLowerCase() === identKey &&
    typeof cached.did === "string" &&
    cached.did.startsWith("did:");

  // 1. Reuse active accessJwt without making any auth request.
  if (
    !forceRefresh &&
    matchesAccount &&
    typeof cached.accessJwt === "string" &&
    cached.accessJwt.length > 0 &&
    typeof cached.accessExp === "number" &&
    cached.accessExp - now > ACCESS_TOKEN_REFRESH_MARGIN_SECS
  ) {
    return { ok: true, session: cached, authAction: "reused" };
  }

  // 2. Proactively refresh via com.atproto.server.refreshSession whenever refreshJwt is present.
  if (
    matchesAccount &&
    typeof cached.refreshJwt === "string" &&
    cached.refreshJwt.length > 0 &&
    (!cached.refreshExp || cached.refreshExp - now > REFRESH_TOKEN_MIN_MARGIN_SECS)
  ) {
    if (budget.remaining <= 0) {
      return {
        ok: false,
        errorOutcome: {
          outcome: "retry",
          diagnostic: "Bluesky plugin fetch budget exhausted before refreshSession",
        },
      };
    }
    budget.remaining -= 1;
    let resp;
    try {
      resp = fc.fetch({
        url: `${serviceUrl}/xrpc/com.atproto.server.refreshSession`,
        method: "POST",
        headers: {
          Authorization: `Bearer ${cached.refreshJwt}`,
          Accept: "application/json",
        },
        timeoutMs: 10000,
      });
    } catch (err) {
      return {
        ok: false,
        errorOutcome: {
          outcome: "retry",
          diagnostic: `Bluesky refreshSession network error: ${err && err.message ? err.message : String(err)}`,
        },
      };
    }

    const parsed = parseJsonSafe(resp.body);
    if (resp.ok && parsed && parsed.accessJwt && parsed.did) {
      const nextSession = {
        service_url: serviceUrl,
        identifier,
        did: String(parsed.did),
        handle: String(parsed.handle || cached.handle || identifier),
        accessJwt: String(parsed.accessJwt),
        refreshJwt: String(parsed.refreshJwt || cached.refreshJwt),
        accessExp: decodeJwtExp(parsed.accessJwt) || now + 3600,
        refreshExp: decodeJwtExp(parsed.refreshJwt || cached.refreshJwt) || now + 30 * 86400,
        updatedAt: now,
      };
      state.session = nextSession;
      saveAccountState(state);
      return { ok: true, session: nextSession, authAction: "refreshed" };
    }

    if (resp.status === 429) {
      return {
        ok: false,
        errorOutcome: createSessionErrorOutcome(resp, parsed, "refreshSession"),
      };
    }
    if (resp.status >= 500 || resp.status === 408) {
      return {
        ok: false,
        errorOutcome: createSessionErrorOutcome(resp, parsed, "refreshSession"),
      };
    }
    // ExpiredToken / InvalidToken on refreshJwt: clear stale session and fall through to createSession.
    state.session = null;
    saveAccountState(state);
  }

  // 3. Cold start or expired refreshJwt: call com.atproto.server.createSession.
  if (budget.remaining <= 0) {
    return {
      ok: false,
      errorOutcome: {
        outcome: "retry",
        diagnostic: "Bluesky plugin fetch budget exhausted before createSession",
      },
    };
  }
  budget.remaining -= 1;
  let createResp;
  try {
    createResp = fc.fetch({
      url: `${serviceUrl}/xrpc/com.atproto.server.createSession`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        identifier,
        password: appPassword,
      }),
      timeoutMs: 10000,
    });
  } catch (err) {
    return {
      ok: false,
      errorOutcome: {
        outcome: "retry",
        diagnostic: `Bluesky createSession network error: ${err && err.message ? err.message : String(err)}`,
      },
    };
  }

  const createParsed = parseJsonSafe(createResp.body);
  if (!createResp.ok || !createParsed || !createParsed.accessJwt || !createParsed.did) {
    state.session = null;
    saveAccountState(state);
    return {
      ok: false,
      errorOutcome: createSessionErrorOutcome(createResp, createParsed, "createSession"),
    };
  }

  const createdSession = {
    service_url: serviceUrl,
    identifier,
    did: String(createParsed.did),
    handle: String(createParsed.handle || identifier),
    accessJwt: String(createParsed.accessJwt),
    refreshJwt: String(createParsed.refreshJwt || ""),
    accessExp: decodeJwtExp(createParsed.accessJwt) || now + 3600,
    refreshExp: decodeJwtExp(createParsed.refreshJwt) || now + 30 * 86400,
    updatedAt: now,
  };
  state.session = createdSession;
  saveAccountState(state);
  return { ok: true, session: createdSession, authAction: "created" };
}

function callAuthenticatedXrpc(account, state, sessionBox, budget, reqBuilder) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (budget.remaining <= 0) {
      return {
        ok: false,
        errorOutcome: {
          outcome: "retry",
          diagnostic: "Bluesky plugin fetch budget exhausted",
        },
      };
    }
    budget.remaining -= 1;
    const req = reqBuilder(sessionBox.session);
    let resp;
    try {
      resp = fc.fetch(req);
    } catch (err) {
      return {
        ok: false,
        errorOutcome: {
          outcome: "retry",
          diagnostic: `Bluesky XRPC network error: ${err && err.message ? err.message : String(err)}`,
        },
      };
    }
    const parsed = parseJsonSafe(resp.body);
    if (resp.ok) {
      return { ok: true, resp, parsed };
    }
    if (attempt === 0 && isExpiredTokenError(resp.status, parsed) && budget.remaining >= 2) {
      const refreshed = ensureSession(account, state, budget, true);
      if (!refreshed.ok) {
        return refreshed;
      }
      sessionBox.session = refreshed.session;
      continue;
    }
    if (resp.status === 429) {
      return {
        ok: false,
        errorOutcome: {
          outcome: "retry",
          status_code: 429,
          retry_after_secs: parseRateLimitRetryAfter(resp.headers),
          cooldown_credential_group: true,
          diagnostic: `Bluesky rate-limited (429): ${parsed && parsed.message ? parsed.message : "Too Many Requests"}`,
        },
      };
    }
    if (resp.status >= 500 || resp.status === 408) {
      return {
        ok: false,
        errorOutcome: {
          outcome: "retry",
          status_code: resp.status,
          diagnostic: `Bluesky upstream error (${resp.status}): ${parsed && parsed.message ? parsed.message : "Upstream failure"}`,
        },
      };
    }
    return {
      ok: false,
      errorOutcome: {
        outcome: "permanent_failure",
        status_code: resp.status,
        diagnostic: `Bluesky API rejected request (${resp.status}): ${parsed && parsed.error ? parsed.error : ""}${parsed && parsed.message ? `: ${parsed.message}` : ""}`,
      },
    };
  }
  return {
    ok: false,
    errorOutcome: {
      outcome: "retry",
      diagnostic: "Bluesky XRPC failed after token refresh retry",
    },
  };
}

function resolveHandleCached(handle, serviceUrl, state, budget) {
  const key = String(handle ?? "").trim().toLowerCase();
  if (!key) return null;
  const now = fc.unixNow();
  const cached = state.didCache[key];
  if (cached && typeof cached.did === "string" && cached.exp > now) {
    return cached.did;
  }
  // Reserve >= 3 calls for createRecord + possible token refresh retry.
  if (budget.remaining <= 3) {
    return null;
  }
  budget.remaining -= 1;
  try {
    const resp = fc.fetch({
      url: `${serviceUrl}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(key)}`,
      method: "GET",
      headers: { Accept: "application/json" },
      timeoutMs: 6000,
    });
    if (!resp.ok) return null;
    const parsed = parseJsonSafe(resp.body);
    if (parsed && typeof parsed.did === "string" && parsed.did.startsWith("did:")) {
      state.didCache[key] = { did: parsed.did, exp: now + DID_CACHE_TTL_SECS };
      saveAccountState(state);
      return parsed.did;
    }
  } catch {
    return null;
  }
  return null;
}

// =============================================================================
// Media Upload & Embed Builders
// =============================================================================

function collectEntryImages(entry) {
  const list = Array.isArray(entry && entry.media) ? entry.media : [];
  const seen = new Set();
  const images = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || String(item.kind || "").toLowerCase() !== "image") continue;
    const url = normalizeHttpUrl(item.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    images.push({
      url,
      alt: collapseSingleLine(item.caption || ""),
    });
    if (images.length >= MAX_IMAGES_PER_POST) break;
  }
  return images;
}

function uploadImageBlob(url, account, state, sessionBox, budget, warnings) {
  // Always keep >= 3 calls reserved for createRecord + ExpiredToken recovery.
  if (budget.remaining < 5 || typeof fc.fetchImageForUpload !== "function") {
    return { blob: null, fatal: null };
  }
  budget.remaining -= 1;
  let img;
  try {
    img = fc.fetchImageForUpload(url, {
      maxBytes: MAX_IMAGE_BLOB_BYTES,
      maxDimension: MAX_IMAGE_DIMENSION,
      timeoutMs: 10000,
    });
  } catch (err) {
    warnings.push(`Skipped image ${url}: ${err && err.message ? err.message : String(err)}`);
    return { blob: null, fatal: null };
  }
  if (!img || !img.base64 || !img.mimeType) {
    return { blob: null, fatal: null };
  }

  const uploadRes = callAuthenticatedXrpc(account, state, sessionBox, budget, (sess) => ({
    url: `${sess.service_url}/xrpc/com.atproto.repo.uploadBlob`,
    method: "POST",
    headers: {
      Authorization: `Bearer ${sess.accessJwt}`,
      "Content-Type": img.mimeType,
      Accept: "application/json",
    },
    bodyBase64: img.base64,
    timeoutMs: 15000,
  }));

  if (!uploadRes.ok) {
    // Propagate 429 rate-limits or 401/403 account failures immediately; otherwise skip image.
    if (
      uploadRes.errorOutcome &&
      (uploadRes.errorOutcome.status_code === 429 ||
        uploadRes.errorOutcome.status_code === 401 ||
        uploadRes.errorOutcome.status_code === 403)
    ) {
      return { blob: null, fatal: uploadRes.errorOutcome };
    }
    warnings.push(
      `Skipped image upload for ${url}: ${uploadRes.errorOutcome ? uploadRes.errorOutcome.diagnostic : "upload failed"}`,
    );
    return { blob: null, fatal: null };
  }

  const blob = uploadRes.parsed && uploadRes.parsed.blob ? uploadRes.parsed.blob : null;
  if (!blob) {
    warnings.push(`Bluesky uploadBlob returned empty blob for ${url}`);
    return { blob: null, fatal: null };
  }

  return {
    blob,
    width: typeof img.width === "number" && img.width > 0 ? Math.floor(img.width) : undefined,
    height: typeof img.height === "number" && img.height > 0 ? Math.floor(img.height) : undefined,
    fatal: null,
  };
}

function buildEmbed(mode, entry, feed, articleUrl, title, excerpt, account, state, sessionBox, budget, warnings) {
  if (mode === "none") {
    return { embed: undefined, fatal: null };
  }

  const entryImages = collectEntryImages(entry);
  const wantsImages = mode === "images_only" || (mode === "auto" && entryImages.length > 0);

  if (wantsImages && entryImages.length > 0) {
    const uploadedImages = [];
    for (let i = 0; i < entryImages.length; i++) {
      const candidate = entryImages[i];
      const up = uploadImageBlob(candidate.url, account, state, sessionBox, budget, warnings);
      if (up.fatal) {
        return { embed: undefined, fatal: up.fatal };
      }
      if (up.blob) {
        const altRaw = candidate.alt || title || "";
        const imgRecord = {
          alt: fc.truncateGraphemes(altRaw, MAX_ALT_TEXT_CHARS, "…"),
          image: up.blob,
        };
        if (up.width && up.height) {
          imgRecord.aspectRatio = { width: up.width, height: up.height };
        }
        uploadedImages.push(imgRecord);
      }
    }
    if (uploadedImages.length > 0) {
      return {
        embed: {
          $type: "app.bsky.embed.images",
          images: uploadedImages,
        },
        fatal: null,
      };
    }
    if (mode === "images_only") {
      return { embed: undefined, fatal: null };
    }
  }

  if ((mode === "external_card" || mode === "auto") && articleUrl) {
    const external = {
      uri: articleUrl,
      title: fc.truncateGraphemes(title || (feed && feed.title) || articleUrl, MAX_EXTERNAL_TITLE_CHARS, "…"),
      description: fc.truncateGraphemes(excerpt || title || "", MAX_EXTERNAL_DESC_CHARS, "…"),
    };
    const thumbCandidate =
      (entryImages.length > 0 ? entryImages[0].url : null) ||
      normalizeHttpUrl(feed && feed.favicon_url);
    if (thumbCandidate) {
      const up = uploadImageBlob(thumbCandidate, account, state, sessionBox, budget, warnings);
      if (up.fatal) {
        return { embed: undefined, fatal: up.fatal };
      }
      if (up.blob) {
        external.thumb = up.blob;
      }
    }
    return {
      embed: {
        $type: "app.bsky.embed.external",
        external,
      },
      fatal: null,
    };
  }

  return { embed: undefined, fatal: null };
}

// =============================================================================
// 300-Grapheme Post Composition
// =============================================================================

function composePostText(entry, feed, articleUrl, hasExternalEmbed, destination) {
  const title = collapseSingleLine(entry && entry.title);
  const rawBody = cleanMultilineText(
    (entry && (entry.summary_text || entry.plain_text)) ||
      (entry && entry.content_html ? fc.htmlToText(entry.content_html) : ""),
  );
  const excerpt = stripDuplicateLeadingTitle(title, rawBody);
  const hashtags = normalizeHashtags(destination && destination.default_hashtags);
  const appendLink = !destination || destination.append_link !== false;
  const includeUrlInText = Boolean(articleUrl && appendLink && !hasExternalEmbed);

  const suffixParts = [];
  if (hashtags) {
    suffixParts.push(hashtags);
  }
  if (includeUrlInText) {
    suffixParts.push(articleUrl);
  }
  const suffix = suffixParts.join("\n");
  const suffixLen = suffix ? fc.graphemeLength(suffix) : 0;

  // Build primary editorial text (title + condensed excerpt).
  let primary = "";
  if (title && excerpt) {
    primary = `${title}\n\n${excerpt}`;
  } else if (title) {
    primary = title;
  } else if (excerpt) {
    primary = excerpt;
  } else if (feed && feed.title) {
    primary = collapseSingleLine(feed.title);
  }

  if (!primary && !suffix) {
    primary = articleUrl || "New RSS update";
  }

  if (!suffix) {
    return {
      text: fc.truncateGraphemes(primary, MAX_POST_GRAPHEMES, "…"),
      title,
      excerpt,
    };
  }

  if (suffixLen >= MAX_POST_GRAPHEMES) {
    return {
      text: fc.truncateGraphemes(suffix, MAX_POST_GRAPHEMES, ""),
      title,
      excerpt,
    };
  }

  if (!primary) {
    return { text: suffix, title, excerpt };
  }

  const sep = "\n\n";
  const sepLen = 2;
  const bodyBudget = MAX_POST_GRAPHEMES - suffixLen - sepLen;
  if (bodyBudget <= 0) {
    return { text: suffix, title, excerpt };
  }

  let clippedPrimary = primary;
  if (fc.graphemeLength(clippedPrimary) > bodyBudget) {
    clippedPrimary = fc.truncateGraphemes(clippedPrimary, bodyBudget, "…").trimEnd();
  }

  const combined = clippedPrimary ? `${clippedPrimary}${sep}${suffix}` : suffix;
  return {
    text: fc.truncateGraphemes(combined, MAX_POST_GRAPHEMES, "…"),
    title,
    excerpt,
  };
}

// =============================================================================
// Plugin API v1 Exported Hooks: validate, test, deliver
// =============================================================================

export function validate(ctx) {
  const scope = ctx && ctx.scope;
  const cfg = (ctx && ctx.config) || {};

  if (scope === "account") {
    const serviceUrl = normalizeServiceUrl(cfg.service_url || DEFAULT_SERVICE_URL);
    if (!serviceUrl) {
      return {
        ok: false,
        error: "service_url must be a valid http(s):// PDS URL without embedded credentials",
      };
    }
    const identifier = normalizeIdentifier(cfg.identifier);
    if (!identifier) {
      return {
        ok: false,
        error: "identifier must be a valid Bluesky handle (e.g. alice.bsky.social) or DID",
      };
    }
    const appPassword = String(cfg.app_password ?? "").trim();
    if (!appPassword) {
      return { ok: false, error: "app_password must not be empty" };
    }
    return {
      ok: true,
      normalized_config: {
        service_url: serviceUrl,
        identifier,
        app_password: appPassword,
      },
    };
  }

  if (scope === "destination") {
    const embedMode = String(cfg.embed_mode || "auto").trim();
    if (!VALID_EMBED_MODES.has(embedMode)) {
      return {
        ok: false,
        error: "embed_mode must be one of: auto, images_only, external_card, none",
      };
    }
    const normalized = {
      embed_mode: embedMode,
      resolve_mentions: cfg.resolve_mentions !== false,
      append_link: cfg.append_link !== false,
    };
    const defaultHashtags = normalizeHashtags(cfg.default_hashtags);
    if (defaultHashtags) {
      normalized.default_hashtags = defaultHashtags;
    }
    const langsRaw = collapseSingleLine(cfg.langs_override);
    if (langsRaw) {
      const langs = parseLangTags(langsRaw, null);
      if (!langs || langs.length === 0) {
        return {
          ok: false,
          error: "langs_override must contain valid BCP-47 language tags (e.g. en, zh)",
        };
      }
      normalized.langs_override = langs.join(",");
    }
    return { ok: true, normalized_config: normalized };
  }

  return { ok: true, normalized_config: cfg };
}

export function test(ctx) {
  const account = (ctx && ctx.account) || {};
  const state = loadAccountState();
  const budget = { remaining: 6 };

  const sessionRes = ensureSession(account, state, budget, false);
  if (!sessionRes.ok) {
    return {
      ok: false,
      error: sessionRes.errorOutcome
        ? sessionRes.errorOutcome.diagnostic
        : "Bluesky authentication failed",
    };
  }

  const sessionBox = { session: sessionRes.session };
  const profileRes = callAuthenticatedXrpc(account, state, sessionBox, budget, (sess) => ({
    url: `${sess.service_url}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(sess.did)}`,
    method: "GET",
    headers: {
      Authorization: `Bearer ${sess.accessJwt}`,
      Accept: "application/json",
    },
    timeoutMs: 8000,
  }));

  if (!profileRes.ok) {
    return {
      ok: false,
      error: profileRes.errorOutcome
        ? profileRes.errorOutcome.diagnostic
        : "Bluesky profile check failed",
    };
  }

  const handle =
    (profileRes.parsed && profileRes.parsed.handle) ||
    sessionBox.session.handle ||
    account.identifier;
  return {
    ok: true,
    message: `Bluesky connected as @${handle} (${sessionBox.session.did}, session ${sessionRes.authAction})`,
  };
}

export function deliver(ctx) {
  // Crash-safe idempotency: do not duplicate an already-created Bluesky post.
  if (ctx && ctx.checkpoint && ctx.checkpoint.post_uri) {
    return {
      outcome: "delivered",
      status_code: 200,
      external_id: String(ctx.checkpoint.post_uri),
      checkpoint: ctx.checkpoint,
      diagnostic: "Bluesky post already delivered (checkpoint hit)",
    };
  }

  const account = (ctx && ctx.account) || {};
  const destination = (ctx && ctx.destination) || {};
  const entry = (ctx && ctx.entry) || {};
  const feed = (ctx && ctx.feed) || {};
  const route = (ctx && ctx.route) || {};

  const state = loadAccountState();
  const budget = { remaining: 16 };
  const warnings = [];

  const sessionRes = ensureSession(account, state, budget, false);
  if (!sessionRes.ok) {
    return sessionRes.errorOutcome;
  }
  const sessionBox = { session: sessionRes.session };

  const embedMode = VALID_EMBED_MODES.has(destination.embed_mode)
    ? destination.embed_mode
    : "auto";
  const articleUrl = normalizeHttpUrl(entry.url);
  const titleSeed = collapseSingleLine(entry.title);
  const rawBodySeed = cleanMultilineText(
    entry.summary_text ||
      entry.plain_text ||
      (entry.content_html ? fc.htmlToText(entry.content_html) : ""),
  );
  const excerptSeed = stripDuplicateLeadingTitle(titleSeed, rawBodySeed);

  const embedResult = buildEmbed(
    embedMode,
    entry,
    feed,
    articleUrl,
    titleSeed,
    excerptSeed,
    account,
    state,
    sessionBox,
    budget,
    warnings,
  );
  if (embedResult.fatal) {
    return embedResult.fatal;
  }

  const hasExternalEmbed = Boolean(
    embedResult.embed && embedResult.embed.$type === "app.bsky.embed.external",
  );
  const composed = composePostText(entry, feed, articleUrl, hasExternalEmbed, destination);

  const rt = new RichText({ text: composed.text }, { cleanNewlines: true });
  rt.detectFacetsSync(
    (handle) => resolveHandleCached(handle, sessionBox.session.service_url, state, budget),
    {
      resolveMentions: destination.resolve_mentions !== false,
      maxMentions: MAX_MENTION_RESOLUTIONS,
    },
  );

  const record = {
    $type: "app.bsky.feed.post",
    text: rt.text,
    createdAt: formatIsoNow(),
  };
  if (rt.facets && rt.facets.length > 0) {
    record.facets = rt.facets;
  }
  if (embedResult.embed) {
    record.embed = embedResult.embed;
  }
  const langs = parseLangTags(destination.langs_override, route.locale);
  if (langs && langs.length > 0) {
    record.langs = langs;
  }

  const createRes = callAuthenticatedXrpc(account, state, sessionBox, budget, (sess) => ({
    url: `${sess.service_url}/xrpc/com.atproto.repo.createRecord`,
    method: "POST",
    headers: {
      Authorization: `Bearer ${sess.accessJwt}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      repo: sess.did,
      collection: "app.bsky.feed.post",
      record,
    }),
    timeoutMs: 12000,
  }));

  if (!createRes.ok) {
    return createRes.errorOutcome;
  }

  const postUri = createRes.parsed && createRes.parsed.uri ? String(createRes.parsed.uri) : "";
  const postCid = createRes.parsed && createRes.parsed.cid ? String(createRes.parsed.cid) : "";
  const diagParts = [
    `Bluesky posted (${sessionRes.authAction} session, ${rt.graphemeLength} graphemes${rt.facets ? `, ${rt.facets.length} facets` : ""}${embedResult.embed ? `, ${embedResult.embed.$type.split(".").pop()}` : ""})`,
  ];
  for (let i = 0; i < warnings.length; i++) {
    diagParts.push(`[warn] ${warnings[i]}`);
  }

  return {
    outcome: "delivered",
    status_code: 200,
    external_id: postUri || undefined,
    checkpoint: postUri ? { post_uri: postUri, post_cid: postCid } : undefined,
    diagnostic: diagParts.join(" | "),
  };
}
