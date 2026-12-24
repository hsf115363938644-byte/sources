(function () {
const CFG = {
  "key": "manhwa18txcom",
  "name": "Manhwa18TX",
  "language": "en",
  "color": "#8E44AD",
  "homepage": "https://manhwa18tx.com",
  "description": "在线漫画，支持最新、热门与搜索",
  "domains": [
    "manhwa18tx.com"
  ],
  "BASE": "https://manhwa18tx.com",
  "imageHeaders": {
    "Referer": "https://manhwa18tx.com/"
  },
  "media": {
    "mode": "native",
    "origin": "https://manhwa18tx.com",
    "scope": "session"
  },
  "mangaPath": "/",
  "itemPath": "/manhwa/",
  "pathRe": "",
  "linkPatterns": [
    "manhwa18tx\\.com/(?:manga|comic|manhua|series|serie|oeuvre)/([^/?#]+)"
  ],
  "idPattern": "^[A-Za-z0-9_\\-%.]{1,200}$"
};
/* Madara / WordPress 漫画模板站点：由 tools/gen.mjs 从 sites/manga.json 生成，勿手改。 */
// 列表卡片：老选择器（Madara 官方）优先；命中不足 8 条时退回「锚点+封面」通用采集，
// 以覆盖 .manga__item / .item-thumb / .mp-grid / .agrid / .ori-card 等主题化结构。
const MP_SKIP = /^(?:page|tag|tags|genre|genres|category|cat|categoria|genero|the-loai|author|artist|artists|search|user|users|feed|comment|comments|ajax|api|wp-json|wp-admin|wp-content|wp-includes|login|register|lost-password|cart|checkout|chapters|chapter|latest|new|popular|adult|language|languages|images|image|assets|static|baca|collections|collection|manga-genre|manga-tag|manga-author|manga-artist|manga-status|manhwa-genre|manhua-genre|comic-genre|comic-author|book-genre|publication-genre|webtoon-genre|tag-manhwa|manhua-tag|raw-manga|manga-raw)$/i;
const MP_TAXON = /(?:^|-)(?:genre|genres|tags?|author|artist|status|language|categor(?:y|ia)|cat)$/i;
const MP_JUNK = 'img,svg,picture,source,script,style,.mp-metarow,.mp-dot,.ac-status,.ac-ch,.ac-views,.chapter,.chapter-item,.post-on,.latest-chap,.manga-title-badges,.badge,.ori-card-note,.ori-card-sub,.rating,.rate,.status,.c-tabs-item__content .meta';
const MP_STATUS = /^(?:en curso|on[\s-]?going|ongoing|completed|completo|finalizado|em curso|en cours|hiatus|en hiatus|dropped|dropado|en pausa|pausado|em andamento)\s*[:\-·|]?\s*/i;
const MP_BAD = /^(?:top|new|hot|up|novo|18\+|adult|mature|smut|ecchi|nuevo|nouveau)$/i;

Park.register(Object.assign({}, CFG, {
  version: '0.2.0',
  minAppVersion: '0.15.6',
  type: 'comic',
  category: 'doujin',
  network: {mode: 'native', vpnHint: true},
  defaultFeed: 'latest',
  feeds: [{key: 'latest', label: '最新更新'}, {key: 'popular', label: '热门'}, {key: 'new', label: '新上架'}],
  rankings: [
    {key: 'hot', label: '热门', category: 'doujin', section: 'site', metric: 'views', feed: 'popular'},
    {key: 'fresh', label: '新上架', category: 'doujin', section: 'site', metric: 'date', feed: 'new'},
  ],

  siteUrl(value) { return Park.url.site(this, value); },
  abs(value) {
    const raw = String(value || '').trim();
    if (!raw || /^data:/.test(raw)) return '';
    try {
      const u = new URL(raw.replace(/^\/\//, 'https://'), this.BASE);
      return Park.url.parse(u.href, this.BASE, [u.hostname])?.href || '';
    } catch (_) { return ''; }
  },
  slugOf(href) {
    const u = this.siteUrl(href);
    if (!u) return '';
    const m = this.pathRe ? new RegExp(this.pathRe).exec(u.pathname) : /^\/(?:manga|comic|manhua|series)\/([^/]+)/.exec(u.pathname);
    return m ? decodeURIComponent(m[1]) : '';
  },
  idValue(value) {
    const raw = String(value).trim().replace(/^\/+|\/+$/g, '').replace(/^.*\/(?:manga|comic|manhua|series)\//, '');
    const slug = raw.split('/')[0].split('?')[0];
    if (!slug || slug.length > 200) throw Park.error('NOT_FOUND', '作品编号无效');
    return slug;
  },
  workUrl(value) { return this.BASE + (this.itemPath || this.mangaPath || '/manga/') + this.idValue(value) + '/'; },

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

  coverIn(el) {
    const img = el.querySelector('img');
    if (!img) return '';
    return this.abs(this.imgSrc(img));
  },

  imgSrc(img) {
    return img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original')
      || img.getAttribute('data-srcset') || img.getAttribute('src') || '';
  },

  // 两段式作品路径（/manga/<slug>/、/serie/<slug>/、/oeuvre/<slug>/ …）的首段。
  cardLike(a) {
    if (a.querySelector('img')) return true;
    if (a.getAttribute('title')) return true;
    return !!a.querySelector('h1,h2,h3,h4,h5');
  },
  itemPrefix(doc) {
    const raw = String(this.itemPath || this.mangaPath || '/manga/').replace(/^\/+|\/+$/g, '');
    const prefer = raw && !MP_SKIP.test(raw.split('/')[0]) ? raw : '';
    const tally = new Map();
    for (const a of doc.querySelectorAll('a[href]')) {
      const u = this.siteUrl(a.getAttribute('href'));
      if (!u) continue;
      const segs = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
      if (segs.length !== 2 || !segs[1] || segs[1].length > 200) continue;
      if (MP_SKIP.test(segs[0]) || MP_TAXON.test(segs[0])) continue;
      if (!this.cardLike(a)) continue;
      tally.set(segs[0], (tally.get(segs[0]) || 0) + 1);
    }
    if (prefer && (tally.get(prefer) || 0) >= 3) return prefer;
    let best = '', n = 0;
    for (const [k, v] of tally) if (v > n) { best = k; n = v; }
    return n >= 3 ? best : '';
  },

  // 标题优先级：页内标题节点 > title 属性 > 去掉状态/分类后的锚文本。
  titleOf(a) {
    const head = a.querySelector('h1,h2,h3,h4,h5,.post-title,.ac-t,.ori-card-title,.ori-spot-titre,.manga-title,.h4');
    const headText = head ? Park.html.text(head) : '';
    const attr = String(a.getAttribute('title') || '').trim();
    const clone = a.cloneNode(true);
    for (const junk of clone.querySelectorAll(MP_JUNK)) junk.remove();
    const text = Park.html.text(clone).replace(MP_STATUS, '').replace(/\s+/g, ' ').trim();
    const pick = [[headText, 3], [attr, 2], [text, 1]]
      .filter(([v, s]) => v && v.length >= 2 && !MP_BAD.test(v) && !/^(?:chapter|cap[ií]tulo|ch\.|chap\.)\s*\d/i.test(v))
      .sort((x, y) => y[1] - x[1] || y[0].length - x[0].length)[0];
    return pick ? {title: pick[0], score: pick[1]} : {title: '', score: 0};
  },

  // 封面：优先锚点内部图片；否则在同层兄弟里找「未被别的锚点占用」的第一张图。
  coverOf(a) {
    const own = a.querySelector('img');
    if (own) { const u = this.abs(this.imgSrc(own)); if (u) return u; }
    let node = a.parentNode;
    for (let i = 0; i < 3 && node && node.querySelectorAll; i++) {
      for (const img of node.querySelectorAll('img')) {
        let owner = img, anchor = null;
        while (owner && owner !== node) { if (owner.tagName === 'A') { anchor = owner; break; } owner = owner.parentNode; }
        if (anchor && anchor !== a) continue;
        const u = this.abs(this.imgSrc(img));
        if (u) return u;
      }
      node = node.parentNode;
    }
    return '';
  },

  chapterOf(a) {
    const el = (a.querySelector('.chapter, .ac-ch, .latest-chap, .chapter-item, .post-on')
      || a.parentNode?.querySelector?.('.chapter, .ac-ch, .latest-chap, .post-on'));
    const text = el ? Park.html.text(el) : '';
    return text && text.length <= 48 ? text : '';
  },

  cardsLegacy(doc) {
    const items = [], seen = new Set();
    const rows = doc.querySelectorAll('div.page-item-detail, div.c-tabs-item__content, .manga__item, .page-listing-item, .row.c-tabs-item__content, article');
    const scan = rows.length ? rows : doc.querySelectorAll('a[href*="/manga/"]');
    for (const row of scan) {
      const a = row.querySelector('h3 a, .post-title a, .h4 a, a[href*="/manga/"], a[href*="/comic/"], a[href*="/manhua/"]');
      if (!a) continue;
      const slug = this.slugOf(a.getAttribute('href'));
      if (!slug || seen.has(slug)) continue;
      const title = Park.html.text(a).trim() || a.getAttribute('title') || '';
      const cover = this.coverIn(row);
      if (!title || !cover) continue;
      seen.add(slug);
      const chapter = Park.html.text(row.querySelector('.chapter, .latest-chap, .chapter-item')).trim();
      items.push({id: slug, title, subtitle: chapter || undefined, cover, coverAspect: 3 / 4, url: this.workUrl(slug)});
    }
    return items;
  },

  cardsGeneric(doc) {
    const prefix = this.itemPrefix(doc);
    if (!prefix) return [];
    const bySlug = new Map();
    for (const a of doc.querySelectorAll('a[href]')) {
      const u = this.siteUrl(a.getAttribute('href'));
      if (!u) continue;
      const segs = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
      if (segs.length !== 2 || segs[0] !== prefix) continue;
      let slug = '';
      try { slug = decodeURIComponent(segs[1]); } catch (_) { slug = segs[1]; }
      if (!slug || slug.length > 200) continue;
      const {title, score} = this.titleOf(a);
      const cover = this.coverOf(a);
      const chapter = this.chapterOf(a);
      const cur = bySlug.get(slug);
      if (!cur) { bySlug.set(slug, {id: slug, title, score, cover, chapter}); continue; }
      if (score > cur.score || (score === cur.score && title.length > cur.title.length)) { cur.title = title; cur.score = score; }
      if (!cur.cover && cover) cur.cover = cover;
      if (!cur.chapter && chapter) cur.chapter = chapter;
    }
    const items = [];
    for (const x of bySlug.values()) {
      if (!x.title || !x.cover) continue;
      items.push({id: x.id, title: x.title, subtitle: x.chapter || undefined, cover: x.cover, coverAspect: 3 / 4, url: this.workUrl(x.id)});
    }
    return items;
  },

  cards(doc) {
    const legacy = this.cardsLegacy(doc);
    if (legacy.length >= 8) return legacy;
    const seen = new Set(legacy.map(x => x.id));
    const merged = legacy.slice();
    for (const item of this.cardsGeneric(doc)) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
    }
    return merged;
  },

  async listing(req, query) {
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const base = this.mangaPath || '/manga/';
    const q = query || '';
    const tail = q ? q.replace(/^\?/, '&') : '';
    const urls = page > 1
      ? [this.BASE + base + 'page/' + page + '/' + q, this.BASE + '/page/' + page + '/' + q,
         this.BASE + base + '?page=' + page + tail, this.BASE + '/?page=' + page + tail]
      : [this.BASE + base + 'page/1/' + q, this.BASE + base + q, this.BASE + base + '?page=1' + tail];
    let items = [];
    for (const url of urls) {
      try {
        const {doc} = await this.page(url);
        items = this.cards(doc);
      } catch (_) { continue; }
      if (items.length) break;
    }
    return {items, page, hasNext: items.length >= 8};
  },

  async feed(key, req) {
    if (key === 'popular') return this.listing(req, '?m_orderby=views');
    if (key === 'new') return this.listing(req, '?m_orderby=new-manga');
    return this.listing(req, '?m_orderby=latest');
  },

  async search(req) {
    const keyword = String(req.keyword || '').trim();
    if (!keyword) return {items: [], page: 1, hasNext: false};
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const url = this.BASE + (page > 1 ? '/page/' + page + '/' : '/') + '?s=' + encodeURIComponent(keyword) + '&post_type=wp-manga';
    const {doc} = await this.page(url);
    const items = this.cards(doc);
    return {items, page, hasNext: items.length >= 8};
  },

  // 有些主题把章节列表懒加载，详情页里 li.wp-manga-chapter 为空，需 POST ajax/chapters/。
  async remoteChapters(url) {
    try {
      const res = await this.http.post(url.replace(/\/+$/, '') + '/ajax/chapters/', {
        headers: {Referer: url, 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'},
        body: '',
      });
      if (!res.ok || !res.body) return [];
      return [...Park.html.parse(res.body).querySelectorAll('li.wp-manga-chapter a, .chapter-item a')];
    } catch (_) { return []; }
  },

  async detail(value) {
    const id = this.idValue(value), url = this.workUrl(id), {doc} = await this.page(url);
    const title = (Park.html.text(doc.querySelector('.post-title h1, h1.entry-title, h1')) || '').trim()
      || doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || '';
    if (!title) throw Park.error('NOT_FOUND', '作品不存在');
    const cover = this.abs(doc.querySelector('.summary_image img, .tab-summary img, meta[property="og:image"]')?.getAttribute('content')
      || doc.querySelector('.summary_image img, .tab-summary img')?.getAttribute('src'));
    const desc = (Park.html.text(doc.querySelector('.description-summary, .summary__content, .manga-excerpt')) || '').slice(0, 800);
    const authors = [];
    for (const a of doc.querySelectorAll('.author-content a, .manga-authors a')) {
      const name = Park.html.text(a).trim();
      if (name && !authors.includes(name)) authors.push(name);
    }
    const genres = [];
    for (const a of doc.querySelectorAll('.genres-content a, .wp-manga-tags-list a')) {
      const name = Park.html.text(a).trim();
      if (name && name.length <= 32 && !genres.some(g => g.name === name)) genres.push({name, keyword: name});
    }
    const anchors = [...doc.querySelectorAll('li.wp-manga-chapter a, .chapter-item a, .listing-chapters_wrap a')];
    if (!anchors.length) anchors.push(...await this.remoteChapters(url));
    const chapters = [];
    for (const a of anchors) {
      const cu = this.siteUrl(a.getAttribute('href'));
      if (!cu) continue;
      const cslug = decodeURIComponent(cu.pathname.replace(/\/+$/, '').split('/').pop() || '');
      if (!cslug || chapters.some(c => c.id === cslug)) continue;
      chapters.push({id: cslug, title: Park.html.text(a).trim() || cslug, count: 1});
    }
    return {
      id, title, cover, coverAspect: 3 / 4, url, authors,
      description: desc || undefined,
      tags: genres.length ? [{namespace: 'genre', label: '分类', tags: genres}] : [],
      pages: chapters.length || undefined,
      chapters: chapters.length ? chapters : [{id: '_', title: '开始阅读', count: 1}],
      singleChapterId: chapters.length ? undefined : '_',
      related: this.cards(doc).filter(x => x.id !== id).slice(0, 12),
    };
  },

  chapterUrl(value, chapterId) {
    const id = this.idValue(value);
    const cid = String(chapterId || '').replace(/^\/+|\/+$/g, '');
    if (!cid || cid === '_') return this.workUrl(id);
    if (/^https?:/.test(cid)) return cid;
    return this.workUrl(id) + encodeURIComponent(cid) + '/';
  },

  async chapter(value, chapterId) {
    const url = this.chapterUrl(value, chapterId);
    const {doc} = await this.page(url);
    const pages = [];
    const seen = new Set();
    for (const img of doc.querySelectorAll('div.reading-content img, .reading-content img, #chapter-content img, .entry-content img')) {
      const u = this.abs(this.imgSrc(img));
      if (!u || seen.has(u)) continue;
      seen.add(u);
      pages.push({url: u, headers: {Referer: url}});
    }
    if (!pages.length) {
      for (const img of doc.querySelectorAll('img')) {
        const u = this.abs(this.imgSrc(img));
        if (!u || seen.has(u) || !/\.(jpe?g|png|webp|gif|avif)/i.test(u)) continue;
        seen.add(u);
        pages.push({url: u, headers: {Referer: url}});
      }
    }
    if (!pages.length) throw Park.error('PARSE', '没有解析到章节图片');
    return {pages};
  },
}));

})();
