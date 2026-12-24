(function () {
const CFG = {
 "key": "4kupnet",
 "name": "4KUP 亚洲写真",
 "homepage": "https://4kup.net",
 "domains": [
  "4kup.net",
  "*.googleusercontent.com",
  "lh5.ggpht.com"
 ],
 "engine": "gallery",
 "type": "comic",
 "category": "gallery",
 "language": "zh",
 "list": {
  "path": "/",
  "page": "/page/{p}/",
  "itemRe": "^/([a-z0-9][a-z0-9-]{4,})/$",
  "coverSkip": "logo|avatar|icon|spinner|banner|/ad[-_]|loading|placeholder|nopic|default\\.(?:png|jpg)|qrcode|/emoji/",
  "maxPage": 20,
  "skip": "^(hot-of-week|most-view|category|tag|author|about|contact|dmca|privacy|terms|sitemap)",
  "allowNoExt": true
 },
 "detail": {
  "path": "/{id}/",
  "titleSel": [
   "h1.entry-title",
   "h1.post-title",
   "h1",
   "article h1"
  ],
  "introSel": [
   ".entry-content",
   ".post-content",
   "article"
  ]
 },
 "gallery": {
  "sel": [
   ".entry-content",
   ".post-content",
   "article",
   "#content",
   "main"
  ],
  "pageTpl": "",
  "maxPage": 15
 },
 "search": {
  "path": "/?s={q}",
  "alt": []
 },
 "BASE": "https://4kup.net",
 "color": "#111827",
 "description": "中文 cosplay/写真图集，支持最新与搜索",
 "imageHeaders": {
  "Referer": "https://4kup.net/"
 }
};
// 中文图集 + 中文小说通用模板：所有站点差异（路径/正则/选择器）由 CFG 注入。
// 生成器：tools/gen-zhlib.mjs。engine: gallery（type=comic/category=gallery）| novel（type=novel/category=novel）。
Park.register(Object.assign({}, CFG, {
  version: '0.1.0',
  minAppVersion: '0.15.6',
  network: {mode: 'native', vpnHint: true},
  defaultFeed: 'latest',
  feeds: [{key: 'latest', label: '最新'}],
  rankings: [{key: 'fresh', label: '最新', category: CFG.category, section: 'site', metric: 'date', feed: 'latest'}],

  siteUrl(value) { return Park.url.site(this, value); },

  abs(value) {
    const raw = this.normImg(String(value || '').trim());
    if (!raw || /^data:|^javascript:/i.test(raw)) return '';
    try {
      const fixed = raw.replace(/^\/\//, 'https://');
      const u = new URL(fixed, this.BASE);
      return Park.url.parse(u.href, this.BASE, [u.hostname])?.href || '';
    } catch (_) { return ''; }
  },

  fill(tpl, map) {
    return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (map[k] == null ? '' : String(map[k])));
  },

  pathOf(href) {
    return String(href || '').replace(/^[a-z]+:\/\/[^/]+/i, '').replace(/[?#].*$/, '') || '/';
  },

  idOf(href) {
    const path = this.pathOf(href);
    let m;
    try { m = new RegExp(CFG.list.itemRe).exec(path); } catch (_) { return ''; }
    if (!m) return '';
    const parts = m.slice(1).filter(v => v != null && v !== '');
    if (!parts.length) return '';
    try { return parts.map(decodeURIComponent).join('/'); } catch (_) { return parts.join('/'); }
  },

  detailPath(id) { return this.fill(CFG.detail.path, {id}); },

  textSelectors() {
    // 硬规则：这 7 个必须依次尝试；取文本最长者。后面追加站点评测出的补充容器。
    const base = ['#content', '#chaptercontent', '#booktxt', '.read-content', '.content', '#htmlContent', 'article'];
    const extra = ['.read_chapterDetail', '#nr1', '#txt', '.showtxt', '.text', '#booktext', '.neirong', '#article', '.article-content', '#booktxt'];
    const out = [];
    for (const sel of base.concat(extra, CFG.text.sel || [])) {
      if (sel && out.indexOf(sel) < 0) out.push(sel);
    }
    return out;
  },

  async page(url) {
    if (!this.siteUrl(url)) throw Park.error('CONFIG', '页面地址无效');
    const res = await this.http.get(url);
    if (!res.ok) {
      if (res.status === 404) throw Park.error('NOT_FOUND', '页面不存在');
      throw Park.error('HTTP', '站点返回 HTTP {status}', {params: {status: res.status}, status: res.status});
    }
    Park.url.response(this, res, url);
    return {html: res.body, doc: Park.html.parse(res.body)};
  },

  imgIn(node) {
    if (!node || !node.querySelector) return '';
    for (const img of node.querySelectorAll('img')) {
      const raw = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original')
        || img.getAttribute('data-echo') || img.getAttribute('src') || '';
      const u = this.abs(raw);
      if (u && this.keepImg(u)) return u;
    }
    return '';
  },

  normImg(u) {
    return String(u || '').replace(/^http:\/\//i, 'https://');
  },

  keepImg(u) {
    if (!u) return false;
    const typed = /\.(jpe?g|png|webp|gif|avif|bmp)([!?#]|$)/i.test(u);
    const bare = CFG.list.allowNoExt && !/\.(?:html?|php|css|js|json|xml|txt|apk|zip)([?#]|$)/i.test(u) && u.length > 32;
    if (!typed && !bare) return false;
    if (CFG.list.coverSkip && new RegExp(CFG.list.coverSkip, 'i').test(u)) return false;
    if (/^https?:\/\/(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|localhost)/i.test(u)) return false;
    return true;
  },

  coverFor(a) {
    let node = a, depth = 0;
    while (node && depth < 4) {
      const u = this.imgIn(node);
      if (u) return u;
      let sib = node.nextElementSibling;
      let hop = 0;
      while (sib && hop < 3) { const s = this.imgIn(sib); if (s) return s; sib = sib.nextElementSibling; hop += 1; }
      node = node.parentElement;
      depth += 1;
    }
    return '';
  },

  cards(doc) {
    const items = [], seen = new Set();
    for (const a of doc.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href') || '';
      const path = this.pathOf(this.abs(href) || href);
      if (CFG.list.skip && new RegExp(CFG.list.skip).test(path)) continue;
      const id = this.idOf(path);
      if (!id || seen.has(id)) continue;
      const title = (Park.html.text(a).trim() || a.getAttribute('title') || '').replace(/\s+/g, ' ');
      if (!title || title.length < 2 || title.length > 120) continue;
      const cover = this.coverFor(a);
      if (!cover && CFG.list.coverFrom !== 'detail') continue;
      seen.add(id);
      items.push({id, title, cover, coverAspect: 3 / 4, url: this.BASE + this.detailPath(id)});
      if (items.length >= 60) break;
    }
    return items;
  },

  async listing(req) {
    const page = Math.max(1, Math.floor(Number((req || {}).page) || 1));
    const tpl = page > 1 ? (CFG.list.page || CFG.list.path) : CFG.list.path;
    const url = this.BASE + this.fill(tpl, {p: page});
    const {doc} = await this.page(url);
    let items = this.cards(doc);
    if (CFG.list.coverFrom === 'detail' && items.length) {
      items = items.slice(0, 48);
      const need = Math.min(items.length, Number(CFG.list.coverHydrate) || 10);
      let got = 0;
      for (let i = 0; i < items.length && got < need && i < need + 8; i++) {
        const it = items[i];
        if (it.cover) { got += 1; continue; }
        try {
          const d = await this.page(this.BASE + this.detailPath(it.id));
          const c = this.abs(this.meta(d.doc, 'og:image')) || this.imgIn(d.doc.querySelector('h1')?.parentElement || d.doc);
          if (c) { it.cover = c; got += 1; }
        } catch (_) { /* 单个详情失败不影响列表 */ }
      }
      items = items.filter(x => x.cover);
    }
    return {items, page, hasNext: items.length > 0 && page < (CFG.list.maxPage || 30)};
  },

  async feed(key, req) { return this.listing(req || {}); },

  async search(req) {
    const keyword = String((req || {}).keyword || '').trim();
    if (!keyword) return {items: [], page: 1, hasNext: false};
    const page = Math.max(1, Math.floor(Number((req || {}).page) || 1));
    const urls = [this.fill(CFG.search.path, {q: encodeURIComponent(keyword), p: page})];
    for (const alt of (CFG.search.alt || [])) urls.push(this.fill(alt, {q: encodeURIComponent(keyword), p: page}));
    for (const path of urls) {
      try {
        const {doc} = await this.page(this.BASE + path);
        const items = this.cards(doc);
        if (items.length) return {items, page, hasNext: false};
      } catch (_) { /* 换下一个端点 */ }
    }
    return {items: [], page, hasNext: false};
  },

  titleOf(doc) {
    for (const sel of (CFG.detail.titleSel || [])) {
      const el = doc.querySelector(sel);
      const t = (Park.html.text(el) || '').replace(/\s+/g, ' ').trim();
      if (t && t.length >= 2) return t;
    }
    const og = doc.querySelector('meta[property="og:title"]');
    const meta = og ? String(og.getAttribute('content') || '').trim() : '';
    if (meta) return meta;
    const t = doc.querySelector('title');
    return (Park.html.text(t) || '').replace(/\s+/g, ' ').trim();
  },

  textOf(doc, sels) {
    let best = '', bestLen = 0;
    for (const sel of sels) {
      let nodes;
      try { nodes = doc.querySelectorAll(sel); } catch (_) { continue; }
      for (const n of nodes) {
        const t = Park.html.text(n) || '';
        if (t.length > bestLen) { best = t; bestLen = t.length; }
      }
      if (bestLen > 200) break;
    }
    return best;
  },

  meta(doc, name) {
    const el = doc.querySelector('meta[property="' + name + '"], meta[name="' + name + '"]');
    return el ? String(el.getAttribute('content') || '').trim() : '';
  },

  imgsFrom(scope) {
    const out = [], seen = new Set();
    for (const img of scope.querySelectorAll('img')) {
      const u = this.abs(img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original')
        || img.getAttribute('data-echo') || img.getAttribute('src') || '');
      if (!u || seen.has(u) || !this.keepImg(u)) continue;
      seen.add(u);
      out.push(u);
    }
    return out;
  },

  imgsIn(doc) {
    let best = this.imgsFrom(doc);
    for (const sel of (CFG.gallery && CFG.gallery.sel) || []) {
      let nodes;
      try { nodes = doc.querySelectorAll(sel); } catch (_) { continue; }
      for (const n of nodes) {
        const got = this.imgsFrom(n);
        if (got.length > best.length) best = got;
      }
    }
    return best;
  },

  async detail(value) {
    const id = String(value || '').trim();
    if (!id) throw Park.error('NOT_FOUND', '作品编号为空');
    const url = this.BASE + this.detailPath(id);
    const {doc} = await this.page(url);
    const title = this.titleOf(doc);
    if (!title) throw Park.error('NOT_FOUND', '作品不存在');

    const tags = [];
    for (const a of doc.querySelectorAll('a[rel="tag"], .tags a, .tag a')) {
      const name = (Park.html.text(a) || '').trim();
      if (name && name.length <= 24 && !tags.some(t => t.name === name)) tags.push({name, keyword: name});
    }
    const tagBlock = tags.length ? [{namespace: 'tag', label: '标签', tags}] : [];

    if (CFG.engine === 'gallery') {
      const imgs = this.imgsIn(doc);
      const cover = this.abs(this.meta(doc, 'og:image')) || imgs[0] || '';
      return {
        id, title, cover, coverAspect: 3 / 4, url,
        description: (this.textOf(doc, CFG.detail.introSel || []) || this.meta(doc, 'description') || '').slice(0, 600) || undefined,
        tags: tagBlock,
        pages: imgs.length,
        chapters: [{id: '_', title: '查看图集（' + imgs.length + ' 张）', count: Math.max(1, imgs.length)}],
        singleChapterId: '_',
        related: this.cards(doc).filter(x => x.id !== id).slice(0, 12),
      };
    }

    let cover = this.abs(this.meta(doc, 'og:image'));
    if (!cover) { for (const sel of (CFG.detail.coverSel || [])) { const el = doc.querySelector(sel); if (el) { cover = this.imgIn(el.parentElement || el) || ''; if (cover) break; } } }
    const author = (() => {
      for (const sel of (CFG.detail.authorSel || [])) { const t = Park.html.text(doc.querySelector(sel)) || ''; const v = t.replace(/^作\s*者[:：]?/, '').trim(); if (v) return v.slice(0, 40); }
      return '';
    })();
    const intro = this.textOf(doc, CFG.detail.introSel || []) || this.meta(doc, 'description') || '';
    const chapters = [], seen = new Set();
    for (const a of doc.querySelectorAll('a[href]')) {
      const path = this.pathOf(this.abs(a.getAttribute('href') || '') || (a.getAttribute('href') || ''));
      let m;
      try { m = new RegExp(CFG.chapter.re).exec(path); } catch (_) { continue; }
      if (!m || !m[1]) continue;
      const cid = m[1];
      if (seen.has(cid)) continue;
      const t = (Park.html.text(a) || '').replace(/\s+/g, ' ').trim();
      if (!t) continue;
      seen.add(cid);
      chapters.push({id: cid, title: t.slice(0, 60)});
      if (chapters.length >= 4000) break;
    }
    return {
      id, title, author: author || undefined, cover, coverAspect: 3 / 4, url,
      description: intro.slice(0, 600) || undefined,
      tags: tagBlock,
      mediaKind: 'novel', language: 'zh',
      chapters,
      singleChapterId: chapters[0] ? chapters[0].id : undefined,
      related: this.cards(doc).filter(x => x.id !== id).slice(0, 12),
    };
  },

  async chapter(value) {
    const id = String(value || '').trim();
    const url = this.BASE + this.detailPath(id);
    const {doc} = await this.page(url);
    const hdr = CFG.imageHeaders || {Referer: CFG.homepage || url};
    const pages = this.imgsIn(doc).map(u => ({url: u, headers: hdr}));
    if (!pages.length) throw Park.error('PARSE', '没有解析到图片');
    return {pages};
  },

  async textChapter(value, chapterId) {
    const id = String(value || '').trim();
    const cid = String(chapterId || '').trim();
    if (!cid) throw Park.error('NOT_FOUND', '章节为空');
    const url = this.BASE + this.fill(CFG.chapter.path, {id, cid});
    const {doc} = await this.page(url);
    const node = (() => {
      let best = null, bestLen = 0;
      for (const sel of this.textSelectors()) {
        let nodes;
        try { nodes = doc.querySelectorAll(sel); } catch (_) { continue; }
        for (const n of nodes) {
          const len = (Park.html.text(n) || '').length;
          if (len > bestLen) { best = n; bestLen = len; }
        }
      }
      return best;
    })();
    if (!node) throw Park.error('PARSE', '正文容器未找到');
    if ((Park.html.text(node) || '').length < 200) throw Park.error('PARSE', '正文过短');
    let paragraphs = [];
    if (Park.html.paragraphs) paragraphs = Park.html.paragraphs(node) || [];
    if (!paragraphs.length) paragraphs = String(Park.html.text(node) || '').split(/\n+/);
    const noise = CFG.text.noise ? new RegExp(CFG.text.noise) : null;
    paragraphs = paragraphs
      .map(s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim())
      .filter(s => s.length > 0 && s.length < 4000 && (!noise || !noise.test(s)));
    if (!paragraphs.length) throw Park.error('PARSE', '正文为空');
    const heading = this.titleOf(doc).slice(0, 80);
    return {title: heading || cid, paragraphs};
  },
}));
})();
