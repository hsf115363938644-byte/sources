(function () {
const CFG = {
  "key": "gayhubcom",
  "name": "GayHub.com",
  "language": "en",
  "color": "#1E88E5",
  "homepage": "https://gayhub.com",
  "description": "综合成人视频，支持最新、热门与搜索",
  "domains": [
    "gayhub.com"
  ],
  "BASE": "https://gayhub.com",
  "imageHeaders": {
    "Referer": "https://gayhub.com/"
  },
  "media": {
    "mode": "native",
    "origin": "https://gayhub.com",
    "scope": "session"
  },
  "cardPath": "/video/",
  "pathLatest": "/latest-updates/",
  "pathPopular": "/most-popular/",
  "pathTop": "/top-rated/",
  "searchMode": "path",
  "trailing": false,
  "linkPatterns": [
    "gayhub\\.com/video/(\\d{1,9})/([^/?#]+)"
  ],
  "idPattern": "^\\d{1,9}/[A-Za-z0-9_-]{1,240}$"
};
/* KVS（Kernel Video Sharing）模板站点：由 tools/gen.mjs 从 sites/*.json 生成，勿手改。 */
Park.register(Object.assign({}, CFG, {
  version: '0.1.0',
  minAppVersion: '0.15.6',
  type: 'video',
  category: 'adult',
  network: {mode: 'native', vpnHint: true},
  defaultFeed: 'latest',
  feeds: [{key: 'latest', label: '最新'}, {key: 'popular', label: '热门'}, {key: 'top', label: '最高评分'}],
  rankings: [
    {key: 'hot', label: '热门', category: 'adult', section: 'site', metric: 'views', feed: 'popular'},
    {key: 'top', label: '最高评分', category: 'adult', section: 'site', metric: 'score', feed: 'top'},
  ],

  idValue(value) {
    const raw = String(value).replace(/^\/+|\/+$/g, '');
    const m = /^(\d{1,9})(?:\/([A-Za-z0-9_-]{1,240}))?$/.exec(raw);
    if (!m || !m[2]) throw Park.error('NOT_FOUND', '影片编号无效');
    return m[1] + '/' + m[2];
  },
  siteUrl(value) { return Park.url.site(this, value); },
  mediaUrl(value) {
    try {
      const u = new URL(String(value || '').trim(), this.BASE);
      return Park.url.parse(u.href, this.BASE, [u.hostname])?.href || '';
    } catch (_) { return ''; }
  },
  coverUrl(value) {
    const raw = String(value || '').trim().replace(/^\/\//, 'https://');
    if (!raw) return '';
    try { const u = new URL(raw, this.BASE); return u.href; } catch (_) { return ''; }
  },
  workUrl(value) {
    const base = this.BASE + this.cardPath + this.idValue(value);
    return this.trailing ? base + '/' : base;
  },

  // 部分 KVS 站把标题写成 Unicode 小型大写字母做防抓取。
  plain(text) {
    const map = {'ᴀ': 'A', 'ʙ': 'B', 'ᴄ': 'C', 'ᴅ': 'D', 'ᴇ': 'E', 'ꜰ': 'F', 'ɢ': 'G', 'ʜ': 'H', 'ɪ': 'I',
      'ᴊ': 'J', 'ᴋ': 'K', 'ʟ': 'L', 'ᴍ': 'M', 'ɴ': 'N', 'ᴏ': 'O', 'ᴘ': 'P', 'ǫ': 'Q', 'ʀ': 'R', 'ꜱ': 'S',
      'ᴛ': 'T', 'ᴜ': 'U', 'ᴠ': 'V', 'ᴡ': 'W', 'ʏ': 'Y', 'ᴢ': 'Z'};
    return String(text || '').replace(/[ᴀ-ᴢ]/g, c => map[c] || c).replace(/[ \t\u00a0]+/g, ' ').trim();
  },

  async page(url) {
    if (!this.siteUrl(url)) throw Park.error('CONFIG', '页面地址无效');
    const res = await this.http.get(url);
    if (!res.ok) {
      if (res.status === 404) throw Park.error('NOT_FOUND', '内容不存在');
      throw Park.error('HTTP', '站点返回 HTTP {status}', {params: {status: res.status}, status: res.status});
    }
    Park.url.response(this, res, url);
    return {html: res.body, doc: Park.html.parse(res.body)};
  },

  cards(doc) {
    const items = [], seen = new Set();
    const re = new RegExp('^' + this.cardPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d{1,9})/([A-Za-z0-9_-]{1,240})/?$');
    for (const a of doc.querySelectorAll('a[href*="' + this.cardPath + '"]')) {
      const u = this.siteUrl(a.getAttribute('href'));
      const m = u && re.exec(u.pathname);
      if (!m || seen.has(m[1])) continue;
      const img = a.querySelector('img');
      const title = this.plain(img?.getAttribute('alt') || a.getAttribute('title') || Park.html.text(a));
      const raw = String(img?.getAttribute('data-original') || img?.getAttribute('data-src') || img?.getAttribute('data-webp') || img?.getAttribute('src') || '').replace(/^\/\//, 'https://');
      const cover = this.coverUrl(raw);
      if (!title || !cover) continue;
      seen.add(m[1]);
      items.push({id: m[1] + '/' + m[2], title, cover, coverAspect: 16 / 9, url: this.workUrl(m[1] + '/' + m[2])});
    }
    return items;
  },

  async listing(req, path) {
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const url = this.BASE + path + (page > 1 ? page + '/' : '');
    const {doc} = await this.page(url);
    const items = this.cards(doc);
    return {items, page, hasNext: items.length > 0};
  },

  async feed(key, req) {
    const path = key === 'popular' ? this.pathPopular : key === 'top' ? this.pathTop : this.pathLatest;
    return this.listing(req || {}, path);
  },

  async search(req) {
    const keyword = String(req.keyword || '').trim();
    if (!keyword) return {items: [], page: 1, hasNext: false};
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const url = this.searchMode === 'query'
      ? this.BASE + '/?s=' + encodeURIComponent(keyword) + (page > 1 ? '&p=' + page : '')
      : this.BASE + '/search/' + encodeURIComponent(keyword) + '/' + (page > 1 ? page + '/' : '');
    const {doc} = await this.page(url);
    const items = this.cards(doc);
    return {items, page, hasNext: items.length > 0};
  },

  async detail(value) {
    const id = this.idValue(value);
    let url = this.workUrl(id), got = await this.page(url), doc = got.doc;
    const titleOf = d => this.plain((Park.html.text(d.querySelector('h1, .video-title, h2')) || '').trim()
      || d.querySelector('meta[property="og:title"]')?.getAttribute('content')
      || d.querySelector('meta[name="twitter:title"]')?.getAttribute('content')
      || (Park.html.text(d.querySelector('title')) || '').split(/[|·—-]/)[0].trim());
    let title = titleOf(doc);
    if (!title && this.trailing) {
      url = this.BASE + this.cardPath + id;
      got = await this.page(url); doc = got.doc; title = titleOf(doc);
    }
    if (!title && !this.trailing) {
      url = this.BASE + this.cardPath + id + '/';
      got = await this.page(url); doc = got.doc; title = titleOf(doc);
    }
    if (!title) throw Park.error('NOT_FOUND', '影片不存在');
    const rawCover = doc.querySelector('meta[property="og:image"]')?.getAttribute('content')
      || doc.querySelector('img[src*="/contents/"]')?.getAttribute('src');
    const cover = this.coverUrl(String(rawCover || '').replace(/^\/\//, 'https://'));
    const desc = this.plain((Park.html.text(doc.querySelector('.video-description, .description, [itemprop="description"]')) || '').slice(0, 600));
    const tags = [];
    for (const a of doc.querySelectorAll('.video-tags a, .tags a, a[href*="/tags/"]')) {
      const name = Park.html.text(a).trim();
      if (name && name.length <= 64 && !tags.some(t => t.name === name)) tags.push({name, keyword: name});
    }
    const authors = [];
    for (const a of doc.querySelectorAll('.video-models a, a[href*="/models/"]')) {
      const name = Park.html.text(a).trim();
      if (name && name.length <= 64 && !authors.includes(name)) authors.push(name);
    }
    return {
      id, title, cover, coverAspect: 16 / 9, url, authors,
      description: desc || undefined,
      tags: tags.length ? [{namespace: 'tag', label: '标签', tags}] : [],
      chapters: null,
      related: this.cards(doc).filter(x => x.id !== id).slice(0, 12),
    };
  },

  // KVS 播放配置：video_url / video_alt_url / video_alt_url2，清晰度标签在 *_text。
  parseVideos(html, referer) {
    const start = html.indexOf('var flashvars');
    if (start < 0 || start > 2 * 1024 * 1024) return [];
    const block = html.slice(start, start + 64 * 1024);
    const field = name => {
      const q = new RegExp(name + "\\s*:\\s*'((?:[^'\\\\]|\\\\.)*)'").exec(block);
      if (q) return q[1];
      const d = new RegExp(name + '\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"').exec(block);
      return d ? d[1] : undefined;
    };
    const out = [], seen = new Set();
    for (const slot of ['', '_hd', '_alt', '_alt2', '_alt_hd']) {
      const raw = field('video_url' + slot), label = field('video_url' + slot + '_text');
      if (!raw) continue;
      const url = this.mediaUrl(Park.html.unescape(raw));
      if (!url || seen.has(url)) continue;
      seen.add(url);
      const quality = Number((/(\d{3,4})p/.exec(label || '') || [])[1]) || 0;
      out.push({quality, label: label || (quality ? quality + 'P' : '原画'), format: 'mp4', url, headers: {Referer: referer}});
    }
    out.sort((a, b) => b.quality - a.quality);
    if (out[0]) out[0].preferred = true;
    return out;
  },

  async videos(value) {
    const referer = this.workUrl(value), {html} = await this.page(referer);
    const out = this.parseVideos(html, referer);
    if (!out.length) throw Park.error('UNSUPPORTED', '此影片没有可用的 MP4 清晰度');
    return out;
  },
}));

})();
