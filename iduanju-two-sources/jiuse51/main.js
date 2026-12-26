// iDuanJu idj1 长视频适配器；基于用户提供的原站解析配置。
const CFG = {
  "key": "jiuse51",
  "name": "九色视频 51",
  "host": "https://91pn51.com",
  "domains": [
    "91pn51.com",
    "int.ucloud165.xyz",
    "cdn2.jiuse3.cloud"
  ],
  "searchPathTpl": "/search?keywords=%s",
  "detailUrlTpl": "/video/view/%s",
  "cardSplit": "class=\"video-elem\"",
  "cardHrefRe": "href=\"(/video/view(?:hd)?/[0-9a-f]{8,})",
  "cardCoverRe": "url\\('([^']+\\.(?:webp|jpg|jpeg|png))'\\)",
  "cardTitleRe": "class=\"title[^\"]*\"[^>]*href=\"[^\"]*\"[^>]*>([^<]{2,300})<",
  "cardDurationRe": "class=\"layer\"[^>]*>([^<]{2,24})<",
  "detailTitle": "meta[property='og:title'],h1,title",
  "detailCover": "meta[property='og:image'],video",
  "playMode": "attr",
  "playSel": "video,source",
  "playRe": "data-src=\"(https://[^\"]+\\.m3u8[^\"]*)\"",
  "referer": true,
  "videoReferer": true,
  "idPattern": "^[0-9a-fA-F]{8,}$"
};
const LINE = '默认线路';
const MEDIA_EXT = /\.(m3u8|mp4)(?:[?#]|$)/i;
const VIDEO_INDEX = '/video';
const CATEGORY_ROOT = '/video/category/';
const DEFAULT_CATEGORY = 'latest';
const CATEGORY_ID = /^[a-z0-9][a-z0-9_-]*$/i;
const CATEGORY_NAMES = [
  '最近更新', '高清视频', '最近加精', '当前最热', '最近得分', '非付费', '91原创',
  '10分钟以上', '20分钟以上', '本月讨论', '本月收藏', '收藏最多', '本月最热', '上月最热'
];
const VERIFIED_CATEGORIES = [
  { id: DEFAULT_CATEGORY, name: '最近更新', isHome: true },
  { id: 'hd', name: '高清视频' },
  { id: 'recent-favorite', name: '最近加精' },
  { id: 'hot-list', name: '当前最热' },
  { id: 'recent-rating', name: '最近得分' },
  { id: 'ori', name: '91原创' },
  { id: 'long-list', name: '10分钟以上' },
  { id: 'longer-list', name: '20分钟以上' },
  { id: 'top-favorites', name: '本月收藏' },
  { id: 'most-favorite', name: '收藏最多' },
  { id: 'top-list', name: '本月最热' },
  { id: 'top-last', name: '上月最热' }
];

function decodeEntities(value) {
  return String(value || '').replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[0-9a-f]+);/gi, entity => {
    const names = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
    const key = entity.slice(1,-1).toLowerCase();
    if (key[0] !== '#') return names[key] || entity;
    const n = key[1] === 'x' ? parseInt(key.slice(2),16) : Number(key.slice(1));
    return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : entity;
  });
}
function cleanText(value) {
  return decodeEntities(String(value || '').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
}
function matchOne(pattern, input) {
  if (!pattern) return '';
  const match = new RegExp(pattern,'i').exec(input);
  return match && match[1] || '';
}
function urlParts(value) {
  const m = /^(https?):\/\/([a-z0-9.-]+)(?::(443|80))?([^\s]*)$/i.exec(value);
  if (!m || (m[3] && m[3] !== (m[1].toLowerCase()==='https'?'443':'80'))) return null;
  return {scheme:m[1].toLowerCase(),domain:m[2].toLowerCase(),origin:m[1].toLowerCase()+'://'+m[2].toLowerCase(),tail:m[4]||'/'};
}
function absolute(raw, base) {
  let input = decodeEntities(raw).trim().replace(/\\\//g,'/');
  if (!input || /[\x00-\x20<>"'\\]/.test(input) || /^(data|javascript|blob|file):/i.test(input)) return '';
  if (input.startsWith('//')) input = 'https:'+input;
  if (!/^https?:\/\//i.test(input)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(input)) return '';
    const b = urlParts(base || CFG.host);
    if (!b) return '';
    const basePath = b.tail.split(/[?#]/)[0] || '/';
    if (input.startsWith('?')) input = b.origin+basePath+input;
    else if (input.startsWith('#')) input = b.origin+b.tail.split('#')[0]+input;
    else input = b.origin+(input[0]==='/' ? input : basePath.slice(0,basePath.lastIndexOf('/')+1)+input);
  }
  const p = urlParts(input);
  if (!p) return '';
  // 仅解析相对路径中的点段，保留签名查询参数的原始顺序。
  const i = p.tail.search(/[?#]/);
  const path = i<0 ? p.tail : p.tail.slice(0,i);
  const suffix = i<0 ? '' : p.tail.slice(i);
  const seg = [];
  for (const part of path.split('/')) {
    if (part==='..') { if(seg.length>1) seg.pop(); }
    else if (part!=='.') seg.push(part);
  }
  let normalized = seg.join('/');
  if (!normalized.startsWith('/')) normalized='/'+normalized;
  return p.origin+normalized+suffix;
}
function permitted(url, media) {
  const p = urlParts(url);
  return !!p && (media ? CFG.domains.indexOf(p.domain)>=0 : p.domain===urlParts(CFG.host).domain);
}
function mediaUrl(raw, base) {
  const url = absolute(raw,base);
  return url && permitted(url,true) ? url : '';
}
function referer(url) { return CFG.referer===false ? {} : {Referer:url||CFG.host+'/'}; }
function failure(code, message) { throw host.error(code, CFG.name+'：'+message); }
function pageNumber(value) { return Math.max(1,Math.floor(Number(value)||1)); }
async function page(raw, allowMissing = false) {
  const url = absolute(raw,CFG.host);
  if (!url || !permitted(url,false)) failure('E_PERMISSION','网页地址不在 HTTP 权限清单中');
  const res = await host.http.request({url,method:'GET',headers:referer(url)});
  if (!res) failure('E_NETWORK','网页请求没有响应');
  const status = Number(res.status == null ? (res.statusCode == null ? 200 : res.statusCode) : res.status);
  if (!status) failure('E_NETWORK','网页请求失败');
  if (status===404 && allowMissing) return null;
  if (status===404) failure('E_NOT_FOUND','页面不存在');
  if (status===429) failure('E_RATE_LIMIT','站点暂时限流');
  if (status<200 || status>=300) failure('E_HTTP','HTTP '+status);
  const finalUrl = absolute(res.url || res.finalUrl || url,url);
  if (!finalUrl || !permitted(finalUrl,false)) failure('E_PERMISSION','网页重定向到未授权域名');
  const html = typeof res.body==='string' ? res.body : '';
  if (!html.trim()) failure('E_PARSE','网页响应为空');
  return {url:finalUrl,html};
}
function attrs(tag) {
  const out=Object.create(null);
  const re=/([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let m;
  while ((m=re.exec(tag))) out[m[1].toLowerCase()] = decodeEntities(m[2]===undefined?(m[3]===undefined?m[4]:m[3]):m[2]);
  return out;
}
function firstAttr(a, keys) {
  for (const key of keys) if (a[key] && !/^data:/i.test(a[key])) return a[key];
  return '';
}
function meta(html, key) {
  const tags = html.match(/<meta\b[^>]*>/gi)||[];
  for (const tag of tags) {
    const a=attrs(tag);
    if ((a.property||a.name||'').toLowerCase()===key.toLowerCase() && a.content) return a.content;
  }
  return '';
}
function firstTag(html, name) {
  return cleanText(matchOne('<'+name+'\\b[^>]*>([\\s\\S]*?)<\\/'+name+'\\s*>',html));
}
function detailId(href) {
  const path = String(href||'').split(/[?#]/)[0].replace(/\/+$/,'');
  const id = path.split('/').pop() || '';
  if (!validId(id)) return '';
  return path.startsWith('/video/viewhd/') ? 'hd:' + id : id;
}
function validId(id) { return new RegExp(CFG.idPattern).test(String(id||'')); }
function detailAddress(id) {
  const key = String(id || '');
  const hd = key.startsWith('hd:');
  const videoId = hd ? key.slice(3) : key;
  if (!validId(videoId)) failure('E_NOT_FOUND','无效的视频 ID');
  const path = hd ? '/video/viewhd/%s' : CFG.detailUrlTpl;
  return absolute(path.replace('%s',encodeURIComponent(videoId)),CFG.host);
}
function cardCover(chunk, config, base) {
  const configured = matchOne(config.cardCoverRe,chunk);
  const generic = matchOne("background-image:\\s*url\\(['\"]?([^'\")]+)",chunk);
  const tag = (chunk.match(/<img\b[^>]*>/i)||[])[0];
  return mediaUrl(configured||generic||(tag?firstAttr(attrs(tag),['data-src','data-original','src']):''),base);
}
function cards(html, base, search, limit) {
  const config = search && CFG.searchCardSplit ? {...CFG,cardSplit:CFG.searchCardSplit,cardHrefRe:CFG.searchCardHrefRe||CFG.cardHrefRe,cardCoverRe:CFG.searchCardCoverRe||CFG.cardCoverRe,cardTitleRe:CFG.searchCardTitleRe||CFG.cardTitleRe} : CFG;
  // 保留原站首页和搜索页各自的卡片定位规则。
  const chunks = String(html||'').split(config.cardSplit);
  const seen = new Set(), result=[];
  for(let i=1;i<chunks.length && result.length<limit;i++) {
    const chunk = chunks[i].slice(0,8000);
    const href = matchOne(config.cardHrefRe,chunk);
    const id = detailId(href);
    if (!id || seen.has(id)) continue;
    let title=cleanText(matchOne(config.cardTitleRe,chunk));
    if(!title) title=cleanText(matchOne('class="[^"]*title[^"]*"[^>]*>([\\s\\S]{1,300}?)<\\/a>',chunk));
    if(!title) title=cleanText(matchOne('<img[^>]+(?:alt|title)="([^"]{2,200})"',chunk));
    if(!title) continue;
    const cover=cardCover(chunk,config,base);
    const remarks=cleanText(matchOne(config.cardDurationRe,chunk)||matchOne('class="[^"]*(?:layer|duration|time)[^"]*"[^>]*>([^<]{2,24})<',chunk));
    const item={id,title};
    if(cover) {item.cover=cover;item.coverHeaders=referer(base);}
    if(remarks) item.remarks=remarks;
    seen.add(id); result.push(item);
  }
  return result;
}
function detailTitle(html) {
  for(const sel of CFG.detailTitle.split(',')) {
    const key = matchOne("meta\\[property='([^']+)'\\]",sel);
    const value = key ? cleanText(meta(html,key)) : firstTag(html,sel);
    if(value) return value;
  }
  return '';
}
function detailCover(html, base) {
  for(const sel of CFG.detailCover.split(',')) {
    const key=matchOne("meta\\[property='([^']+)'\\]",sel);
    const tag=key?'':(html.match(new RegExp('<'+sel+'\\b[^>]*>','i'))||[])[0];
    const value=key?meta(html,key):tag?firstAttr(attrs(tag),['data-poster','poster','data-src','data-original','src']):'';
    const url=mediaUrl(value,base);
    if(url && !MEDIA_EXT.test(url)) return url;
  }
  return '';
}
function quality(url) {
  const m=/(?:^|[^\d])(2160|1440|1080|720|540|480|360)p(?:[^\d]|$)/i.exec(url);
  return m ? {rank:Number(m[1]),name:Number(m[1])>=2160?'4K':m[1]+'P'} : {rank:0,name:/\.m3u8(?:[?#]|$)/i.test(url)?'HLS':'MP4'};
}
function streams(html, base) {
  const h=String(html).replace(/\\\//g,'/').replace(/\\u0026/gi,'&');
  const urls=[]; let denied=false;
  function put(raw) {
    const url=absolute(raw,base);
    if(!url || !MEDIA_EXT.test(url)) return;
    if(!permitted(url,true)) {denied=true;return;}
    if(!urls.includes(url)) urls.push(url);
  }
  if(CFG.playMode==='attr') {
    for(const tag of h.match(/<(?:video|source)\b[^>]*>/gi)||[]) {
      const a=attrs(tag);
      for(const key of ['data-src','src','data-url','data-video']) if(a[key]) put(a[key]);
    }
  }
  if(CFG.playRe) {
    const re=new RegExp(CFG.playRe,'gi');let m;
    while((m=re.exec(h))) if(m[1]) put(m[1]);
  }
  if(!urls.length) {
    const re=/https?:\/\/[^\s"'<>\\]+?\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?(?=[\s"'<>\\]|$)/gi;
    let m; while((m=re.exec(h))) put(m[0]);
  }
  if(!urls.length && denied) failure('E_PERMISSION','媒体域名不在权限清单中，需要更新插件');
  return urls.map(url=>({url,q:quality(url)})).sort((a,b)=>b.q.rank-a.q.rank).map((v,i)=>({
    name:v.q.name+(urls.length>1?' · '+(i+1):''),url:v.url,format:/\.m3u8(?:[?#]|$)/i.test(v.url)?'hls':'mp4',
    headers:CFG.videoReferer===false?{}:{Referer:base}
  }));
}
function groupStreams(list) {
  // 原脚本将 /数字/index.m3u8 一类 URL 标记为分集；仅当发现多个不同编号才视为多集。
  const numbered = new Map(); const other=[];
  for(const stream of list) {
    const m=/\/(\d{1,3})\/(?:video|index|playlist)\.m3u8(?:[?#]|$)/i.exec(stream.url);
    if(!m) {other.push(stream);continue;}
    const n=Number(m[1]);
    if(!numbered.has(n)) numbered.set(n,[]);
    numbered.get(n).push(stream);
  }
  if(numbered.size<2) return [{id:'main',name:'正片',streams:list}];
  const groups=Array.from(numbered.keys()).sort((a,b)=>a-b).map(n=>({id:'part-'+n,name:'第'+n+'集',streams:numbered.get(n)}));
  if(other.length) groups.push({id:'other',name:'其他版本',streams:other});
  return groups;
}
function categoryPath(id, number = 1) {
  return CATEGORY_ROOT + id + (number === 1 ? '' : '/' + number);
}
function categoryRoute(url) {
  if (!permitted(url, false)) return null;
  const path = urlParts(url).tail.split(/[?#]/)[0];
  if (!path.startsWith(CATEGORY_ROOT)) return null;
  const match = /^([a-z0-9][a-z0-9_-]*)(?:\/([1-9]\d*))?\/?$/i.exec(path.slice(CATEGORY_ROOT.length));
  return match ? { id: match[1], number: Number(match[2] || 1) } : null;
}
function categoryLinks(html, base) {
  const links = [];
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const a = attrs(match[1]);
    if (a['aria-disabled'] === 'true') continue;
    const route = categoryRoute(absolute(a.href, base));
    if (route) links.push({ ...route, label: cleanText(match[2]) });
  }
  return links;
}
function controlCategory(a, base, knownName) {
  const keys = ['href', 'data-href', 'data-url', 'data-path', 'data-link',
    'data-category', 'data-slug', 'data-value', 'data-id', 'value'];
  for (const key of keys) {
    const value = (a[key] || '').trim();
    if (!value || /^[?#]/.test(value)) continue;
    const url = value.startsWith('video/category/') ? '/' + value : value;
    const route = categoryRoute(absolute(url, base));
    if (route && route.number === 1) return route.id;
    if (knownName && key !== 'href' && CATEGORY_ID.test(value)) return value;
  }

  // Extract literal targets used by navigation controls without running page scripts.
  const action = (a.onclick || '') + ' ' + (a.href || '');
  for (const target of action.matchAll(/(['"])((?:https?:\/\/|\/|\.\.?\/)[^'"]+)\1/gi)) {
    const route = categoryRoute(absolute(target[2], base));
    if (route && route.number === 1) return route.id;
  }
  const slug = /\b\w*category\w*\s*\(\s*['"]([a-z0-9][a-z0-9_-]*)['"]/i.exec(action);
  return knownName && slug ? slug[1] : '';
}
function navigationCategories(html, base) {
  const categories = [];
  const controls = /<(a|button|label|option|li|div|span)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  const markup = html.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
  for (const match of markup.matchAll(controls)) {
    if (!/\b(?:href|onclick|value|data-[\w-]+)\s*=/i.test(match[2])) continue;
    const tag = match[1].toLowerCase();
    const a = attrs(match[2]);
    if (a['aria-disabled'] === 'true' || /(?:^|\s)disabled(?:\s|=|$)/i.test(match[2])) continue;
    const following = markup.slice(match.index + match[0].length, match.index + match[0].length + 1500);
    const end = tag === 'option' ? following.search(/<\/?(?:option|optgroup|select)\b/i)
      : following.search(new RegExp('<\\/' + tag + '\\s*>', 'i'));
    const name = (end === -1 ? '' : cleanText(following.slice(0, end))) || cleanText(a['aria-label'] || a.title);
    const knownName = CATEGORY_NAMES.includes(name.replace(/\s/g, ''));
    if (!knownName && (tag !== 'a' || !/\p{L}/u.test(name) || name.length > 40)) continue;
    const id = controlCategory(a, base, knownName);
    if (id) categories.push({ id, name });
  }
  return categories;
}
async function homeCategories() {
  const categories = [...VERIFIED_CATEGORIES];
  const ids = new Set(categories.map(category => category.id));
  const names = new Set(categories.map(category => category.name));
  for (const path of [VIDEO_INDEX, categoryPath(DEFAULT_CATEGORY)]) {
    let response;
    try {
      response = await page(path, true);
    } catch {
      // A category discovery page can fail independently of the known list routes.
      continue;
    }
    if (!response) continue;
    for (const category of navigationCategories(response.html, response.url)) {
      const name = category.name.replace(/\s/g, '');
      if (ids.has(category.id) || names.has(name)) continue;
      categories.push(category);
      ids.add(category.id);
      names.add(name);
    }
    if (CATEGORY_NAMES.every(name => names.has(name))) break;
  }
  const order = name => {
    const index = CATEGORY_NAMES.indexOf(name.replace(/\s/g, ''));
    return index === -1 ? CATEGORY_NAMES.length : index;
  };
  return categories.sort((a, b) => order(a.name) - order(b.name));
}
function activePage(html) {
  const markers = /<(li|span|a)\b([^>]*(?:aria-current|active)[^>]*)>/gi;
  const numbers = new Set();
  for (const match of html.matchAll(markers)) {
    const a = attrs(match[2]);
    const classes = (a.class || '').split(/\s+/);
    const activeItem = classes.includes('active') &&
      (classes.includes('page-item') || classes.includes('page-link'));
    if (a['aria-current'] !== 'page' && !activeItem) continue;
    const label = firstTag(html.slice(match.index), match[1]);
    if (/^[1-9]\d*$/.test(label)) numbers.add(Number(label));
  }
  return numbers.size === 1 ? numbers.values().next().value : null;
}

export default {
  async home() {
    return { categories: await homeCategories() };
  },
  async category({ id = DEFAULT_CATEGORY, page: requestedPage } = {}) {
    id = id || DEFAULT_CATEGORY;
    if (typeof id !== 'string' || !CATEGORY_ID.test(id)) failure('E_UNSUPPORTED', '无效的视频分类');
    const number = pageNumber(requestedPage);
    if (!Number.isSafeInteger(number)) failure('E_NOT_FOUND', '无效的页码');

    const response = await page(categoryPath(id, number), number > 1);
    const route = response && categoryRoute(response.url);
    if (!route || route.id !== id || route.number !== number) {
      if (number > 1) return { items: [], page: number, hasMore: false };
      if (id !== DEFAULT_CATEGORY) failure('E_NOT_FOUND', '原站未返回所选分类');
    }
    const current = number > 1 ? activePage(response.html) : null;
    if (current !== null && current !== number) {
      return { items: [], page: number, hasMore: false };
    }
    const items = cards(response.html, response.url, false, 60);
    if (!items.length) failure('E_PARSE', '分类页未解析到条目，请检查原站响应');
    const hasMore = categoryLinks(response.html, response.url)
      .some(link => link.id === id && link.number === number + 1);
    return { items, page: number, hasMore };
  },
  async search({keyword,page:requestedPage}={}) {
    const n=pageNumber(requestedPage), kw=String(keyword||'').trim();
    if(!kw||n>1) return {items:[],page:n,hasMore:false};
    const p=await page(CFG.searchPathTpl.replace('%s',encodeURIComponent(kw)));
    const items=cards(p.html,p.url,true,40);
    if(!items.length && !/没有找到|没有结果|无搜索结果|暂无搜索结果|找不到|未找到|暂无相关|没有相关|no\s+(?:search\s+)?results?/i.test(p.html)) {
      failure('E_PARSE','搜索页未解析到条目，也未发现明确的无结果提示');
    }
    return {items,page:n,hasMore:false};
  },
  async detail({id}={}) {
    const p=await page(detailAddress(id));
    const title=detailTitle(p.html);
    if(!title) failure('E_PARSE','详情页没有标题');
    const cover=detailCover(p.html,p.url);
    const desc=cleanText(meta(p.html,'og:description')||meta(p.html,'description')).slice(0,300);
    const groups=groupStreams(streams(p.html,p.url));
    const result={title,desc,lines:[{name:LINE,episodes:groups.map(g=>({id:g.id,name:g.name}))}]};
    if(cover) {result.cover=cover;result.coverHeaders=referer(p.url);}
    return result;
  },
  async play({id,episodeId}={}) {
    const p=await page(detailAddress(id));
    const list=streams(p.html,p.url);
    if(!list.length) failure('E_PARSE','详情页没有可用的 HLS 或 MP4 地址');
    const groups=groupStreams(list);
    const group=groups.find(g=>g.id===(episodeId||'main'));
    if(!group) failure('E_NOT_FOUND','播放分集已变化，请重新进入详情页');
    return {streams:group.streams};
  }
};
