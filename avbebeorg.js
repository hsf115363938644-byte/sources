(function () {
const CFG = {
  "key": "avbebeorg",
  "name": "avbebe.org",
  "host": "https://avbebe.org",
  "domains": [
    "avbebe.org",
    "avbebe.com",
    "52cute.com"
  ],
  "listPath": "/",
  "searchPathTpl": "/?s=%s",
  "detailUrlTpl": "/archives/%s",
  "cardSplit": "class=\"elementor-cta\"",
  "cardHrefRe": "href=\"(https://avbebe\\.org/archives/\\d{3,})\"",
  "cardCoverRe": "data-bg=\"([^\"]+\\.(?:jpg|jpeg|png|webp)[^\"]*)\"",
  "cardTitleRe": "aria-label=\"([^\"]{2,300})\"",
  "detailTitle": "h1,meta[property='og:title'],title",
  "detailCover": "meta[property='og:image'],img",
  "playMode": "regex",
  "playRe": "(https://52cute\\.com/acg/[^\"'<>\\\\]+\\.m3u8)",
  "referer": true,
  "videoReferer": true,
  "category": "hentai",
  "feedLabel": "最新里番",
  "searchCardSplit": "class=\"jeg_post jeg_pl_",
  "searchCardHrefRe": "href=\"(https://avbebe\\.(?:com|org)/archives/\\d{3,})\"",
  "searchCardCoverRe": "data-src=\"(https://avbebe\\.com/wp-content/uploads/[^\"]+\\.(?:jpg|jpeg|png|webp))\"",
  "searchCardTitleRe": "alt=\"([^\"]{2,300})\""
};
// 中文/亚洲向视频站通用模板（非 KVS）：域名 / 路径 / 选择器 / 正则全部由 CFG 注入。
// 生成器：tools/gen-zhvideo.mjs，站点表：sites/zhvideo.json。
//
// CFG 关键字段
//   host           站点根，如 https://91porny.com
//   name           展示名
//   domains        站点域 + 图片 CDN + 视频 CDN（缺一个就 BLOCKED）
//   listPath       列表页路径（page>1 用 listPagePattern 里的 %d）
//   listPagePattern 分页模板，可空
//   searchPathTpl  搜索模板，%s 为 encodeURIComponent(关键词)
//   detailUrlTpl   详情模板，%s 为卡片 id
//   cardSplit      卡片切分锚点（字符串），默认 'class="video-elem"'
//   cardHrefRe / cardCoverRe / cardTitleRe / cardDurationRe  卡片内正则（capture 1）
//   detailTitle    详情标题选择器串，默认 "meta[property='og:title'],h1,title"
//   detailCover    详情封面选择器串，默认 "meta[property='og:image'],video"
//   playMode       'attr' | 'json' | 'next' | 'regex'（默认 attr）
//   playSel        attr 模式选择器，默认 'video,source'，读 data-src/src/data-url
//   playRe         regex/attr 兜底正则（capture 1 = 媒体 URL，capture 2 可选 = 画质）
//   playApiTpl     json 模式接口模板，%s = id
//   playDstPath    json/next 模式下取媒体的点号路径（数组或字符串）
//   referer        true/false：详情页与图片是否带 Referer（mhua5 类必须 false）
//   videoReferer   true/false：播放请求是否带详情页 Referer（默认 true）
//   category       清单分类，默认 jav

const MEDIA_RE = /https?:\/\/[^\s"'<>\\]+?\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?/i;

function splitSel(sel) {
  if (!sel) return [];
  return String(sel)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function qualityOf(url) {
  const s = String(url || '');
  const m = /(?:^|[^\d])(2160|1440|1080|720|540|480|360)p(?:[^\d]|$)/i.exec(s);
  if (m) {
    const n = Number(m[1]);
    return {quality: n >= 2160 ? '4K' : n + 'P', rank: n};
  }
  if (/\bhls\b|\.m3u8/i.test(s)) return {quality: 'HLS', rank: 0};
  return {quality: '标清', rank: 0};
}

function unescapeHtml(text) {
  return String(text || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/<[^>]{0,200}>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function digPath(obj, dotted) {
  if (!dotted) return undefined;
  let cur = obj;
  for (const key of String(dotted).split('.')) {
    if (cur === null || cur === undefined) return undefined;
    if (key === '[]') continue;
    if (Array.isArray(cur)) {
      const n = Number(key);
      if (Number.isInteger(n)) cur = cur[n];
      else return undefined;
      continue;
    }
    cur = cur[key];
  }
  return cur;
}

function flattenMedia(node, out, depth) {
  const d = depth || 0;
  if (d > 6 || node === null || node === undefined) return out;
  if (typeof node === 'string') {
    if (MEDIA_RE.test(node)) out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) flattenMedia(item, out, d + 1);
    return out;
  }
  if (typeof node === 'object') {
    for (const k of ['src', 'url', 'file', 'video', 'm3u8', 'link', 'playUrl', 'videoUrl']) {
      if (typeof node[k] === 'string') flattenMedia(node[k], out, d + 1);
    }
    for (const k of ['sources', 'source', 'videos', 'files', 'list', 'data', 'urls']) {
      if (node[k] !== undefined) flattenMedia(node[k], out, d + 1);
    }
  }
  return out;
}

Park.register(
  Object.assign({}, CFG, {
    version: '0.1.0',
    type: 'video',
    category: CFG.category || 'jav',
    minAppVersion: '0.15.6',
    network: {mode: 'native', vpnHint: true},
    defaultFeed: 'latest',
    feeds: [{key: 'latest', label: CFG.feedLabel || '最新更新'}],
    rankings: [],

    siteUrl(value) {
      return Park.url.site(this, value);
    },

    abs(raw) {
      if (!raw) return '';
      let u = unescapeHtml(String(raw).trim());
      if (!u || u.startsWith('data:') || u.startsWith('javascript')) return '';
      if (u.startsWith('//')) u = 'https:' + u;
      if (!/^https?:/i.test(u)) {
        try {
          u = new URL(u, this.host).href;
        } catch (_) {
          return '';
        }
      }
      if (u.startsWith('http:')) u = 'https:' + u.slice(5);
      return u;
    },

    textOf(el) {
      if (!el) return '';
      return unescapeHtml(el.textContent || '');
    },

    attrOf(el, names) {
      if (!el) return '';
      for (const n of names) {
        const v = el.getAttribute ? el.getAttribute(n) : '';
        if (v && !/^data:image\/(gif|svg)/i.test(v)) return v;
      }
      return '';
    },

    pageHeaders(url) {
      if (this.referer === false) return {};
      return {referer: url || this.host + '/'};
    },

    async page(url, opts) {
      const href = this.abs(url);
      if (!href || !this.siteUrl(href)) throw Park.error('CONFIG', '域名不在清单内: ' + href);
      const res = await this.http.get(href, Object.assign({headers: this.pageHeaders(href)}, opts || {}));
      if (!res || res.status === 0) throw Park.error('NETWORK', '请求失败: ' + href);
      if (res.status === 404) throw Park.error('NOT_FOUND', '页面不存在: ' + href);
      if (res.status >= 400) throw Park.error('HTTP', 'HTTP ' + res.status + ': ' + href);
      Park.url.response(this, res, href);
      const html = res.body || '';
      return {html, doc: Park.html.parse(html), url: res.url || href};
    },

    listUrlFor(page) {
      const n = Math.max(1, Math.floor(Number(page) || 1));
      if (n === 1 || !this.listPagePattern) return this.abs(this.listPath || '/');
      return this.abs(this.listPagePattern.replace('%d', String(n)));
    },

    searchUrlFor(keyword) {
      const kw = String(keyword || '').trim();
      if (!kw || !this.searchPathTpl) return '';
      return this.abs(this.searchPathTpl.replace('%s', encodeURIComponent(kw)));
    },

    detailUrlFor(value) {
      const v = String(value || '').trim();
      if (!v) return '';
      if (/^https?:/i.test(v)) return v;
      if (v.startsWith('/')) return this.abs(v);
      return this.abs((this.detailUrlTpl || '/%s').replace('%s', v));
    },

    idFromHref(href) {
      const raw = String(href || '').split('#')[0].split('?')[0].replace(/\/+$/, '');
      const seg = raw.split('/').filter(Boolean).pop() || '';
      return seg.replace(/\.html?$/i, '');
    },

    coverFromChunk(chunk, src) {
      const own = src || this;
      if (own.cardCoverRe || this.cardCoverRe) {
        const m = new RegExp(own.cardCoverRe || this.cardCoverRe, 'i').exec(chunk);
        if (m && m[1]) return this.abs(m[1]);
      }
      const m1 = /background-image:\s*url\(['"]?([^'")]{8,300})['"]?\)/i.exec(chunk);
      if (m1) return this.abs(m1[1]);
      const m2 = /<img[^>]+?(?:data-src|data-original|src)="([^"]{8,300})"/i.exec(chunk);
      if (m2) return this.abs(m2[1]);
      return '';
    },

    cardsFromHtml(html, limit, src) {
      const own = src || {};
      const split = own.cardSplit || this.cardSplit || 'class="video-elem"';
      const chunks = String(html || '').split(split);
      const out = [];
      const seen = new Set();
      for (let i = 1; i < chunks.length; i++) {
        const chunk = chunks[i].slice(0, 4000);
        const hm = new RegExp(
          own.cardHrefRe || this.cardHrefRe || 'href="([^"]*?/[^"]*?)"',
          'i'
        ).exec(chunk);
        if (!hm || !hm[1]) continue;
        const href = hm[1];
        if (/^(javascript|mailto|#)/i.test(href)) continue;
        let id = this.idFromHref(href);
        const idRe = own.cardIdRe || this.cardIdRe;
        if (idRe) {
          const im = new RegExp(idRe, 'i').exec(chunk);
          if (im && im[1]) id = im[1];
        }
        if (!id || seen.has(id)) continue;
        let title = '';
        const titleRe = own.cardTitleRe || this.cardTitleRe;
        if (titleRe) {
          const tm = new RegExp(titleRe, 'i').exec(chunk);
          if (tm) title = unescapeHtml(tm[1]);
        }
        if (!title) {
          const tm = /class="[^"]*title[^"]*"[^>]*>([\s\S]{1,300}?)<\/a>/i.exec(chunk);
          if (tm) title = unescapeHtml(tm[1]);
        }
        if (!title) {
          const tm = /<img[^>]+(?:alt|title)="([^"]{2,200})"/i.exec(chunk);
          if (tm) title = unescapeHtml(tm[1]);
        }
        const cover = this.coverFromChunk(chunk, own);
        if (!title || !cover) continue;
        let subtitle = '';
        if (this.cardDurationRe) {
          const dm = new RegExp(this.cardDurationRe, 'i').exec(chunk);
          if (dm) subtitle = unescapeHtml(dm[1]);
        }
        if (!subtitle) {
          const dm = /class="[^"]*(?:layer|duration|time)[^"]*"[^>]*>([^<]{2,24})</i.exec(chunk);
          if (dm) subtitle = unescapeHtml(dm[1]);
        }
        seen.add(id);
        out.push({id, title, cover, url: this.abs(href), subtitle});
        if (limit && out.length >= limit) break;
      }
      return out;
    },

    cardsFromDoc(doc, limit) {
      const sel = this.cardSelector;
      if (!sel) return [];
      const out = [];
      const seen = new Set();
      for (const row of doc.querySelectorAll(sel)) {
        const a = row.querySelector('a[href]');
        if (!a) continue;
        const href = a.getAttribute('href') || '';
        const id = this.idFromHref(href);
        if (!id || seen.has(id)) continue;
        const img = row.querySelector('img');
        const cover = this.abs(
          img ? this.attrOf(img, ['data-src', 'data-original', 'src']) : ''
        );
        const title = unescapeHtml(
          (row.querySelector(this.cardTitle || 'a[title], .title, h3, h2') || a).textContent ||
            a.getAttribute('title') ||
            (img && img.getAttribute('alt')) ||
            ''
        );
        if (!title || !cover) continue;
        seen.add(id);
        out.push({id, title, cover, url: this.abs(href), subtitle: ''});
        if (limit && out.length >= limit) break;
      }
      return out;
    },

    // 搜索页常常和首页不同模板（avbebe 首页是 elementor-cta，搜索页是 jeg_post），
    // 用 searchCard* 覆盖，缺省回落到首页那套。
    searchCardPatch() {
      if (!this.searchCardSplit && !this.searchCardHrefRe) return null;
      return {
        cardSplit: this.searchCardSplit,
        cardHrefRe: this.searchCardHrefRe,
        cardIdRe: this.searchCardIdRe,
        cardCoverRe: this.searchCardCoverRe,
        cardTitleRe: this.searchCardTitleRe,
      };
    },

    cards(html, doc, limit, src) {
      let items = this.cardsFromHtml(html, limit, src);
      if (!items.length) items = this.cardsFromDoc(doc, limit);
      return items;
    },

    detailTitleOf(doc) {
      for (const sel of splitSel(this.detailTitle || "meta[property='og:title'],h1,title")) {
        if (sel.startsWith('meta')) {
          const el = doc.querySelector(sel);
          const v = el ? unescapeHtml(el.getAttribute('content') || '') : '';
          if (v) return v;
        } else {
          const el = doc.querySelector(sel);
          const v = el ? this.textOf(el) : '';
          if (v) return v;
        }
      }
      return '';
    },

    detailCoverOf(doc) {
      for (const sel of splitSel(this.detailCover || "meta[property='og:image'],video")) {
        const el = doc.querySelector(sel);
        if (!el) continue;
        const raw = sel.startsWith('meta')
          ? el.getAttribute('content') || ''
          : this.attrOf(el, ['data-poster', 'poster', 'data-src', 'src']);
        const u = this.abs(raw);
        if (u) return u;
      }
      return '';
    },

    mediaFromHtml(html, doc) {
      // avbebe 这类站把播放列表塞进 JSON，URL 里的 / 被转义成 \/，先还原再扫。
      html = String(html || '').replace(/\\\//g, '/');
      const out = [];
      const push = (raw) => {
        const u = this.abs(raw);
        if (!u || !MEDIA_RE.test(u) || out.includes(u)) return;
        out.push(u);
      };
      if (this.playMode !== 'regex' && this.playMode !== 'json' && this.playMode !== 'next') {
        for (const sel of splitSel(this.playSel || 'video,source')) {
          for (const el of doc.querySelectorAll(sel)) {
            push(this.attrOf(el, ['data-src', 'src', 'data-url', 'data-video']));
          }
        }
      }
      if (this.playRe) {
        const re = new RegExp(this.playRe, 'gi');
        let m;
        while ((m = re.exec(html))) {
          if (m[1]) push(m[1]);
        }
      }
      if (!out.length) {
        const re = /https?:\/\/[^\s"'<>\\]+?\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?/gi;
        let m;
        while ((m = re.exec(html))) {
          const u = this.abs(m[0]);
          if (!u || out.includes(u)) continue;
          if (/\.(?:jpg|jpeg|png|webp|gif)$/i.test(u)) continue;
          out.push(u);
        }
      }
      return out;
    },

    toVideos(urls, detailUrl) {
      const headers = this.videoReferer === false ? {} : {referer: detailUrl || this.host + '/'};
      const seen = new Set();
      const list = [];
      for (const url of urls) {
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const q = qualityOf(url);
        const part = /\/(\d{1,3})\/(?:video|index|playlist)\.m3u8/i.exec(url);
        const label = part ? '第' + Number(part[1]) + '集' : q.quality;
        list.push({
          quality: label,
          label,
          url,
          format: /\.m3u8/i.test(url) ? 'hls' : 'mp4',
          headers,
          preferred: false,
          _rank: q.rank,
        });
      }
      list.sort((a, b) => b._rank - a._rank);
      if (list.length) list[0].preferred = true;
      return list.map(({_rank, ...rest}) => rest);
    },

    async feed(key, req) {
      const page = Math.max(1, Math.floor(Number(req && req.page) || 1));
      const url = this.listUrlFor(page);
      const {html, doc} = await this.page(url);
      const items = this.cards(html, doc, 60);
      if (!items.length) throw Park.error('PARSE', '列表页没有解析到条目: ' + url);
      return {items, page, hasNext: Boolean(this.listPagePattern)};
    },

    async search(req) {
      const keyword = String((req && req.keyword) || '').trim();
      const page = Math.max(1, Math.floor(Number((req && req.page) || 1)));
      const url = this.searchUrlFor(keyword);
      if (!url) return {items: [], page, hasNext: false};
      try {
        const {html, doc} = await this.page(url);
        return {items: this.cards(html, doc, 40, this.searchCardPatch()), page, hasNext: false};
      } catch (_) {
        return {items: [], page, hasNext: false};
      }
    },

    async detail(value) {
      const id = String(value || '').trim();
      const url = this.detailUrlFor(id);
      const {html, doc} = await this.page(url);
      const title = this.detailTitleOf(doc);
      if (!title) throw Park.error('PARSE', '详情页没有标题: ' + url);
      let cover = this.detailCoverOf(doc);
      if (!cover) {
        const first = this.cards(html, doc, 1)[0];
        cover = first ? first.cover : '';
      }
      const descEl =
        doc.querySelector("meta[property='og:description']") || doc.querySelector("meta[name='description']");
      const description = descEl ? unescapeHtml(descEl.getAttribute('content') || '').slice(0, 300) : '';
      const kwEl = doc.querySelector("meta[name='keywords']");
      const tags = (kwEl ? unescapeHtml(kwEl.getAttribute('content') || '') : '')
        .split(/[,，|]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8)
        .map((name) => ({name}));
      const related = this.cards(html, doc, 12).filter((x) => x.id !== id).slice(0, 10);
      return {id, title, cover, coverAspect: 16 / 9, url, description, tags, related};
    },

    async videos(value) {
      const id = String(value || '').trim();
      const detailUrl = this.detailUrlFor(id);
      const mode = this.playMode || 'attr';
      if (mode === 'json' || mode === 'next') {
        const apiUrl = this.abs(
          (this.playApiTpl || '').replace('%s', encodeURIComponent(this.idFromHref(detailUrl) || id))
        );
        if (!apiUrl) throw Park.error('CONFIG', 'playApiTpl 缺失');
        const {html} = await this.page(apiUrl);
        let payload = null;
        try {
          payload = JSON.parse(html);
        } catch (_) {
          const m = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
          if (m) {
            try {
              payload = JSON.parse(m[1]);
            } catch (_) {
              payload = null;
            }
          }
        }
        if (!payload) throw Park.error('PARSE', '接口没有返回 JSON: ' + apiUrl);
        let picked = this.playDstPath ? digPath(payload, this.playDstPath) : undefined;
        let urls = [];
        if (typeof picked === 'string') urls = [picked];
        else if (Array.isArray(picked)) urls = flattenMedia(picked, [], 0);
        if (!urls.length) urls = flattenMedia(payload, [], 0);
        const list = this.toVideos(urls.map((u) => this.abs(u)), apiUrl);
        if (!list.length) throw Park.error('PARSE', '接口里没有媒体地址: ' + apiUrl);
        return list;
      }
      const {html, doc, url} = await this.page(detailUrl);
      const urls = this.mediaFromHtml(html, doc);
      const list = this.toVideos(urls, url || detailUrl);
      if (!list.length) throw Park.error('PARSE', '详情页没有播放地址: ' + detailUrl);
      return list;
    },
  })
);

})();
