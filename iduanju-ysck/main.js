const HOME = 'https://agr.ysck6.casa/cn/home/web/';
const VOD = HOME + 'index.php/vod/';
const MEDIA_DOMAINS = new Set([
  '1028.slp261028.top', '1111.fhp261111.top', '1111.lbp261111.top',
  '155p261111.com', '2608.xbv2608.com', '2612.dadi2026.com',
  '2612.fhv2026.com', '2612.lajiao2026.com', '2612.lbsl2026.com',
  '2612.senlin2026.com', '2612.v155p.com', '98jpm3u8.vip',
  'agr.ysck6.casa', 'atukjhesk.com', 'bf3.qrtuv.com',
  'bfaskcdn.com', 'ergeirfmdfas.com', 'fb.lj261214.top',
  'fqjpg12.top', 'fqm3u8.cc', 'hsm3.fhu3hh.com',
  'hsm3.hwzcfz.com', 'img.omutf.com', 'img.tphsck.com',
  'img1.souavzyw.vip', 'iuqwkjawkdq.com', 'jp1009.vip',
  'jp98jpg5.bar', 'jpxjpg12.cyou', 'jpxjpg14.cyou',
  'jpxm3u8.com', 'ki.dadi260522.top', 'kumjnmajn.com',
  'lfwyxiwxwx.com', 'lsbbf11.com', 'lsbbf12.com',
  'm2.jipinvipplay.com', 'pic17.huangzhanefo.com', 'pic22.huangzhanefo.com',
  'pic26.xiangerwa.com', 'pic6.ufshuiyin.com', 'pp2.xbp261216.top',
  'sbzytpimg12.com', 'sghiwygwns.com', 'sryndbsfvd.com',
  't0.97img.com', 'thjpg19.cyou', 'thm3u8.co',
  'tuaskbgnekr.com', 'v.xbcdn12.com', 'video.bpzy1.com',
  'video.xsmzy2.com', 'video17.hav36.com', 'video23.balecao.com',
  'video28.hav36.com', 'video30.xsmzy2.com', 'video50.bpzy1.com',
  'vostrely.com', 'www.jkuntubrwjbe.com',
]);
const ORDERS = new Map([
  ['latest', ['最新更新', 'time_add']],
  ['hot', ['总排行榜', 'hits']],
  ['hot_day', ['日排行榜', 'hits_day']],
  ['hot_week', ['周排行榜', 'hits_week']],
  ['hot_month', ['月排行榜', 'hits_month']],
]);
const GENRES = new Map([
  ['type20', '亚洲情色'], ['type21', '制服师生'], ['type22', '卡通动漫'],
  ['type23', '三级伦理'], ['type24', '强奸乱伦'], ['type25', '偷拍自拍'],
  ['type26', '中文字幕'], ['type27', '欧美性爱'], ['type28', '人妻熟女'], ['type29', '无码专区'],
]);
const PLAY_PATH = /\/vod\/play\/id\/(\d+)\/sid\/(\d+)\/nid\/(\d+)\.html(?:[?#]|$)/;

function clean(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function pageNumber(value) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function playPage(ref) {
  return VOD + `play/id/${ref[1]}/sid/${ref[2] || '1'}/nid/${ref[3] || '1'}.html`;
}

function parseId(id) {
  const ref = /^(\d+)(?::(\d+):(\d+))?$/.exec(String(id ?? ''));
  if (!ref) throw host.error('E_NOT_FOUND', '影片或分集编号无效');
  return ref;
}

function mediaUrl(value, base) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const url = host.url.resolve(base, value.trim());
  const match = /^https:\/\/([a-z0-9.-]+)(?::443)?(?=\/|\?|#|$)/i.exec(url || '');
  return match ? { url, domain: match[1].toLowerCase() } : null;
}

function coverFields(value, base) {
  const cover = mediaUrl(value, base);
  return cover && MEDIA_DOMAINS.has(cover.domain)
    ? { cover: cover.url, coverHeaders: { Referer: HOME } }
    : {};
}

async function getPage(url) {
  const response = await host.http.get(url, { headers: { Referer: HOME }, responseType: 'text' });
  if (response.status === 404) throw host.error('E_NOT_FOUND', '原站没有这个页面');
  if (response.status < 200 || response.status >= 300) {
    throw host.error('E_HTTP', '原站返回 HTTP ' + response.status);
  }
  if (typeof response.body !== 'string' || !response.body.trim()) {
    throw host.error('E_PARSE', '原站返回了空页面');
  }
  const doc = host.html.parse(response.body, url);
  if (/^系统提示/.test(clean(doc.selectFirst('title')?.text())) && response.body.includes('非法请求')) {
    throw host.error('E_HTTP', '原站拒绝了页面请求');
  }
  return doc;
}

function playerData(doc) {
  for (const script of doc.select('script:not([src])')) {
    const declaration = /\b(?:var|let|const)\s+player_data\s*=\s*(\{[\s\S]*?\})\s*;?\s*$/.exec(script.html());
    if (!declaration) continue;
    try { return JSON.parse(declaration[1]); } catch (_) { continue; }
  }
  return null;
}

function imageSource(node) {
  return node?.attr('data-original') || node?.attr('data-src') || node?.attr('src');
}

function cards(doc, base) {
  const cards = doc.select('.video-card');
  const items = new Map();
  for (const card of cards) {
    const anchor = card.selectFirst('.video-title a[href*="/vod/play/id/"]') ||
      card.selectFirst('a[href*="/vod/play/id/"]');
    const ref = PLAY_PATH.exec(anchor?.attr('href') || '');
    const title = clean(card.selectFirst('.video-title a')?.text() || anchor?.text() || anchor?.attr('title'));
    if (!ref || !title || items.has(ref[1])) continue;
    const id = ref[2] === '1' && ref[3] === '1' ? ref[1] : ref.slice(1).join(':');
    items.set(ref[1], { id, title, ...coverFields(imageSource(card.selectFirst('img')), base) });
  }
  if (cards.length && !items.size) throw host.error('E_PARSE', '原站视频列表的格式已变化');
  return [...items.values()];
}

async function listing(url, page) {
  const doc = await getPage(url);
  const items = cards(doc, url);
  const hasMore = items.length > 0 && doc.select('a[href*="/page/"]').some(anchor => {
    const match = /\/page\/(\d+)(?:[/.?#]|$)/.exec(anchor.attr('href') || '');
    return match && Number(match[1]) > page;
  });
  return { items, page, hasMore };
}

function linesFor(doc, ref, hasPlayerData) {
  const entries = new Map();
  for (const anchor of doc.select('a[href*="/vod/play/id/"]')) {
    const link = PLAY_PATH.exec(anchor.attr('href') || '');
    if (link && link[1] === ref[1]) entries.set(link.slice(1).join(':'), link.slice(2));
  }
  if (hasPlayerData) {
    const sid = ref[2] || '1';
    const nid = ref[3] || '1';
    entries.set(`${ref[1]}:${sid}:${nid}`, [sid, nid]);
  }
  if (!entries.size) throw host.error('E_PARSE', '播放页没有提供可用分集');
  const lines = new Map();
  for (const [id, [sid, nid]] of entries) {
    if (!lines.has(sid)) lines.set(sid, []);
    lines.get(sid).push({ id, name: entries.size === 1 ? '正片' : `第 ${nid} 集`, number: Number(nid) });
  }
  return [...lines].sort(([a], [b]) => Number(a) - Number(b)).map(([sid, episodes]) => ({
    name: lines.size === 1 ? '原站线路' : `线路 ${sid}`,
    episodes: episodes.sort((a, b) => a.number - b.number).map(({ id, name }) => ({ id, name })),
  }));
}

export default {
  async home() {
    const categories = [...ORDERS].map(([id, [name]]) => ({ id, name, ...(id === 'latest' ? { isHome: true } : {}) }));
    categories.push(...[...GENRES].map(([id, name]) => ({ id, name })));
    const { items } = await listing(VOD + 'search/by/time_add/page/1.html', 1);
    return { categories, items };
  },

  async category({ id, page: requestedPage }) {
    const page = pageNumber(requestedPage);
    if (ORDERS.has(id)) return listing(VOD + `search/by/${ORDERS.get(id)[1]}/page/${page}.html`, page);
    if (GENRES.has(id)) return listing(VOD + `type/id/${id.slice(4)}/page/${page}.html`, page);
    throw host.error('E_UNSUPPORTED', '未知分类');
  },

  async search({ keyword, page: requestedPage }) {
    const page = pageNumber(requestedPage);
    const term = String(keyword ?? '').trim();
    if (!term) return { items: [], page, hasMore: false };
    return listing(VOD + `search/page/${page}/wd/${encodeURIComponent(term)}.html`, page);
  },

  async detail({ id }) {
    const ref = parseId(id);
    const url = playPage(ref);
    const doc = await getPage(url);
    const title = clean(doc.selectFirst('.single-video-title h2')?.text()) ||
      clean(doc.selectFirst('title')?.text()).replace(/\s*-\s*淫涩仓库\s*$/, '');
    if (!title || title === '淫涩仓库') throw host.error('E_NOT_FOUND', '找不到影片标题');
    const data = playerData(doc);
    const desc = clean(doc.selectFirst('meta[name="description"]')?.attr('content'))
      .replace(/\s*-\s*高清视频在线观看\s*-\s*淫涩仓库\s*$/, '');
    const cover = data?.pic || imageSource(doc.selectFirst('.single-video-author img'));
    return { title, desc: desc === title ? '' : desc, ...coverFields(cover, url), lines: linesFor(doc, ref, Boolean(data?.url)) };
  },

  async play({ id, episodeId }) {
    const ref = parseId(episodeId || id);
    if (id && ref[1] !== parseId(id)[1]) throw host.error('E_NOT_FOUND', '分集不属于当前影片');
    const page = playPage(ref);
    const doc = await getPage(page);
    const resource = mediaUrl(playerData(doc)?.url, page);
    if (!resource) throw host.error('E_PARSE', '播放页没有提供有效的 HTTPS 地址');
    if (!MEDIA_DOMAINS.has(resource.domain)) {
      throw host.error('E_PERMISSION', `视频域名 ${resource.domain} 尚未声明（影片 ${ref[1]}），需要更新插件权限`);
    }
    const path = resource.url.split(/[?#]/, 1)[0];
    const format = /\.m3u8$/i.test(path) ? 'hls' : /\.mp4$/i.test(path) ? 'mp4' : null;
    if (!format) throw host.error('E_UNSUPPORTED', '原站未提供可识别的 HLS 或 MP4 直链');
    return { streams: [{ name: '原画', url: resource.url, format, headers: { Referer: page } }] };
  },
};
