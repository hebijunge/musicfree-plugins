// @baka-provider 2
'use strict';

const PROVIDER_ID = 'org.hebijunge.bilibili';
const SOURCE_ID = 'bilibili.v1';
const API = 'https://api.bilibili.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
const TIMEOUT = 8000;
const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
];

const manifest = {
  apiVersion: 2,
  kind: 'provider',
  id: PROVIDER_ID,
  sourceId: SOURCE_ID,
  name: 'B站',
  author: 'hebijunge',
  version: '1.2.4',
  description: 'B站公开视频音频源，支持 WBI 搜索、分P集合、DASH 音频/视频、榜单、歌单广场、热搜、评论、登录后字幕歌词与链接解析。',
  capabilities: ["search","entities.get","collections.get","collections.members","discovery.charts","discovery.playlistTags","discovery.playlists","discovery.hotSearch","media.resolve","media.video","lyrics.get","comments.list","links.resolve","links.share","media.prepare"],
  supportedSearchType: ['music'],
  supportedQualities: ['64k', '96k', '192k', 'hires', 'dolby'],
  supportedVideoQualities: ['360p', '480p', '720p', '1080p', '4k'],
  primaryKey: ['bvid'],
  userVariables: [{
    key: 'biliCookie',
    name: 'B站 Cookie（可选）',
    hint: '登录 bilibili.com 后复制完整 Cookie；用于大会员音质与 AI 字幕歌词。',
    type: 'password'}],
  hints: {
    search: ['仅搜索公开视频，不保证存在字幕歌词。'],
    'media.resolve': ['按实际选中流带宽标注 64k/96k/192k；Hi-Res 与 Dolby 仅在实际返回时交付。'],
    'lyrics.get': ['匿名返回 null；登录后读取 AI 字幕并转换为 LRC。']}};

let wbiCache = { keys: null, at: 0, pending: null };

function str(value) {
  return value === undefined || value === null ? '' : String(value);
}

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

function cleanTitle(value) {
  return str(value).replace(/<\/?em[^>]*>/g, '').trim();
}

function picture(value) {
  const raw = str(value);
  if (!raw) return undefined;
  let result = raw.startsWith('//') ? 'https:' + raw : /^https?:\/\//.test(raw) ? raw : 'https://' + raw;
  // 剥离 B站 CDN 的图片处理后缀（@320w_180h_1c.webp 等），取原图
  if (/^https?:\/\/(?:[^/]+\.)?(?:hdslb|biliimg)\.com\/bfs\//i.test(result)) result = result.replace(/@[^/?#]*(?=[?#]|$)/, '');
  return result;
}

function durationSeconds(value) {
  if (typeof value === 'number') return num(value);
  const parts = str(value).split(':');
  let total = 0;
  for (const part of parts) total = total * 60 + (parseInt(part, 10) || 0);
  return total;
}

function accountScope(sdk) {
  const cookie = str(sdk.settings && sdk.settings.biliCookie).trim();
  return sdk.crypto.hash('sha256', sdk.bytes.encode(cookie)).slice(0, 16);
}

function headers(sdk, extra) {
  const result = Object.assign({ 'User-Agent': UA, Referer: 'https://www.bilibili.com/' }, extra || {});
  const cookie = str(sdk.settings && sdk.settings.biliCookie).trim();
  if (cookie) result.Cookie = cookie;
  return result;
}

function withQuery(url, params) {
  const target = new URL(url);
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== undefined && value !== null) target.searchParams.set(key, String(value));
  }
  return target.href;
}

async function request(sdk, url, options) {
  const opts = Object.assign({ url: String(url), method: 'GET', headers: headers(sdk), timeoutMs: TIMEOUT, responseType: 'json' }, options || {});
  const response = await sdk.http.request(opts);
  if (response.status < 200 || response.status >= 300) {
    throw Object.assign(new Error('B站请求失败：HTTP ' + response.status), { code: 'temporary_unavailable' });
  }
  return response.body;
}

function md5(sdk, value) {
  return sdk.crypto.hash('md5', sdk.bytes.encode(value));
}

function hmacSha256(sdk, key, value) {
  return sdk.crypto.hmacSha256(sdk.bytes.encode(key), sdk.bytes.encode(value));
}

async function ticketKeys(sdk) {
  const ts = Math.floor(Date.now() / 1000);
  const body = await request(sdk, withQuery(API + '/bapis/bilibili.api.ticket.v1.Ticket/GenWebTicket', {
    key_id: 'ec02',
    hexsign: hmacSha256(sdk, 'XgwSnGZ1p', 'ts' + ts),
    'context[ts]': ts,
    csrf: ''}), { method: 'POST' });
  const nav = body && body.data && body.data.nav || {};
  const img = str(nav.img);
  const sub = str(nav.sub);
  if (!img || !sub) throw new Error('B站 ticket 响应缺少 WBI 密钥');
  return {
    img: img.slice(img.lastIndexOf('/') + 1, img.lastIndexOf('.')),
    sub: sub.slice(sub.lastIndexOf('/') + 1, sub.lastIndexOf('.'))};
}

async function wbiKeys(sdk) {
  if (wbiCache.keys && Date.now() - wbiCache.at < 30 * 60 * 1000) return wbiCache.keys;
  if (wbiCache.pending) return wbiCache.pending;
  wbiCache.pending = (async () => {
    let keys = null;
    try {
      const body = await request(sdk, API + '/x/web-interface/nav');
      const image = body && body.data && body.data.wbi_img || {};
      const img = str(image.img_url);
      const sub = str(image.sub_url);
      if (img && sub) keys = {
        img: img.slice(img.lastIndexOf('/') + 1, img.lastIndexOf('.')),
        sub: sub.slice(sub.lastIndexOf('/') + 1, sub.lastIndexOf('.'))};
    } catch (_error) {}
    if (!keys) keys = await ticketKeys(sdk);
    wbiCache = { keys, at: Date.now(), pending: null };
    return keys;
  })();
  return wbiCache.pending;
}

function mixinKey(value) {
  let output = '';
  for (let i = 0; i < 32; i++) output += value.charAt(MIXIN_KEY_ENC_TAB[i]) || '';
  return output;
}

async function wbiSign(sdk, params) {
  const keys = await wbiKeys(sdk);
  const signed = Object.assign({}, params, { wts: Math.floor(Date.now() / 1000) });
  const parts = [];
  for (const key of Object.keys(signed).sort()) {
    const value = str(signed[key]).replace(/[!'()*]/g, '');
    parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(value));
  }
  signed.w_rid = md5(sdk, parts.join('&') + mixinKey(keys.img + keys.sub));
  return signed;
}

async function wbiGet(sdk, endpoint, params) {
  let signed = await wbiSign(sdk, params);
  let body = await request(sdk, withQuery(API + endpoint, signed));
  if (body && [-403, -412, 412].includes(body.code)) {
    wbiCache = { keys: null, at: 0, pending: null };
    signed = await wbiSign(sdk, params);
    body = await request(sdk, withQuery(API + endpoint, signed));
  }
  if (!body || body.code !== 0) throw new Error('B站接口失败：' + str(body && body.message));
  return body.data || {};
}

function formatVideo(video) {
  const bvid = str(video.bvid);
  return {
    id: bvid,
    type: 'music',
    title: cleanTitle(video.title),
    artist: str(video.owner && video.owner.name || video.author),
    artwork: picture(video.pic),
    duration: durationSeconds(video.duration),
    qualities: Object.fromEntries(manifest.supportedQualities.map(function (quality) { return [quality, {}]; })),
    bvid,
    aid: video.aid,
    cid: video.cid,
    description: str(video.desc || video.description)};
}

function pageLimit(request) {
  return Math.max(1, Math.min(100, Math.trunc(Number(request.limit) || 30)));
}

function decodeCursor(cursor, query, kind) {
  if (cursor == null) return 1;
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('bili1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(6)));
    if (state.q !== query || state.kind !== kind || !Number.isSafeInteger(state.page) || state.page < 1) throw new Error();
    return state.page;
  } catch (_error) {
    throw new Error('无效的B站分页游标');
  }
}

function encodeCursor(query, kind, page) {
  return 'bili1:' + encodeURIComponent(JSON.stringify({ q: query, kind, page }));
}

async function search(request, sdk) {
  const query = str(request.query).trim();
  if (!query) return { items: [], nextCursor: null, total: 0 };
  const page = decodeCursor(request.cursor, query, request.kind);
  const limit = pageLimit(request);
  const data = await wbiGet(sdk, '/x/web-interface/wbi/search/type', {
    search_type: 'video', keyword: query, page, page_size: limit});
  const rows = Array.isArray(data.result) ? data.result : [];
  const total = num(data.numResults);
  const items = rows.map(formatVideo);
  const hasMore = total > 0 ? page * limit < total : rows.length >= limit;
  const nextCursor = hasMore ? encodeCursor(query, request.kind, page + 1) : null;
  return { items, nextCursor, total: total || undefined };
}

async function fetchView(sdk, entity) {
  const ident = str(entity.id);
  const bvid = str(entity.bvid) || (/^BV[0-9A-Za-z]{10}$/.test(ident) ? ident : '');
  const aid = entity.aid || (/^\d+$/.test(ident) ? ident : undefined);
  if (!bvid && !aid) throw new Error('B站条目缺少 bvid/aid');
  const body = await request(sdk, withQuery(API + '/x/web-interface/view', bvid ? { bvid } : { aid }));
  if (!body || body.code !== 0 || !body.data) throw new Error('B站视频详情失败');
  return body.data;
}

async function entitiesGet(request, sdk) {
  const source = request.entity || {};
  if (source.cid && source.title) return source;
  const view = await fetchView(sdk, source);
  const video = formatVideo(view);
  try {
    const play = await playUrl(sdk, str(view.bvid), num(view.cid));
    const qualities = collectQualities(play);
    video.qualities = Object.keys(qualities).length ? qualities : video.qualities;
  } catch (_error) {}
  return video;
}

async function collectionsGet(request, sdk) {
  const entity = request.entity || {};
  if (entity.type === 'sheet') {
    const favId = str(entity.providerData && entity.providerData.favId || entity.id).replace(/^fav_/, '');
    if (!/^\d+$/.test(favId)) return entity;
    try {
      const body = await request(sdk, withQuery(API + '/x/v3/fav/resource/list', { media_id: favId, platform: 'web', ps: 1, pn: 1 }));
      const info = object(body && body.data);
      if (body && body.code === 0 && info.id) {
        return Object.assign({}, entity, {
          id: 'fav_' + str(info.id),
          title: str(info.title) || entity.title,
          artwork: picture(info.cover) || entity.artwork,
          description: str(info.intro) || entity.description,
          worksNum: num(info.media_count || info.cnt) || entity.worksNum,
        });
      }
    } catch (_error) { /* 元数据补全失败不影响歌单可用性 */ }
    return entity;
  }
  if (entity.type === 'chart' || entity.type === 'album') return entity;
  if (entity.type === 'music' && (entity.bvid || entity.aid)) return { id: entity.id, type: 'album', title: entity.title, artist: entity.artist, artwork: entity.artwork, bvid: entity.bvid, aid: entity.aid, providerData: entity.providerData || {} };
  return null;
}

function decodeOffsetCursor(cursor, key) {
  if (cursor == null) return { key, offset: 0 };
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('bilio1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(7)));
    if (!state || state.key !== key || !Number.isSafeInteger(state.offset) || state.offset < 0) throw new Error();
    return state;
  } catch (_error) { throw Object.assign(new Error('B站分页游标无效'), { code: 'temporary_unavailable' }); }
}
function encodeOffsetCursor(key, offset, lastId) {
  const state = { key, offset };
  if (lastId !== undefined) state.lastId = lastId;
  return 'bilio1:' + encodeURIComponent(JSON.stringify(state));
}
function mapFavoriteMedia(media) {
  return { id: str(media.bvid), type: 'music', bvid: str(media.bvid), aid: media.aid, cid: media.cid,
    title: cleanTitle(media.title), artist: str(media.upper && media.upper.name) || 'B站UP主',
    artwork: picture(media.cover), duration: durationSeconds(media.duration), album: str(media.bvid),
    qualities: Object.fromEntries(manifest.supportedQualities.map(function (quality) { return [quality, {}]; })) };
}
async function collectionsMembers(req, sdk) {
  const entity = req.entity || {}, limit = pageLimit(req);
  if (entity.type === 'chart') {
    const chartId = str(entity.id);
    if (chartId === 'bili_precious' || chartId.indexOf('bili_series_') === 0) {
      const state = decodeOffsetCursor(req.cursor, 'chart:' + chartId), path = chartId === 'bili_precious' ? '/x/web-interface/popular/precious' : '/x/web-interface/popular/series/one';
      const body = await request(sdk, withQuery(API + path, chartId === 'bili_precious' ? { page_size: 100, page: 1 } : { number: chartId.slice(12) }));
      const rows = body && body.code === 0 && Array.isArray(body.data && body.data.list) ? body.data.list : [];
      const items = rows.slice(state.offset, state.offset + limit).map(formatVideo), nextOffset = state.offset + items.length;
      return { items, nextCursor: nextOffset < rows.length ? encodeOffsetCursor('chart:' + chartId, nextOffset) : null, entity };
    }
    const state = decodeOffsetCursor(req.cursor, 'chart:' + chartId);
    let body = await request(sdk, withQuery(API + '/x/web-interface/ranking/v2', { rid: 0, type: 'all' }));
    if (body && body.code === -352) body = { code: 0, data: await wbiGet(sdk, '/x/web-interface/ranking/v2', { rid: 0, type: 'all' }) };
    if (!body || body.code !== 0) throw new Error('B站榜单请求失败' + (body && body.code ? '：' + body.code : ''));
    const rows = Array.isArray(body.data && body.data.list) ? body.data.list : [];
    const items = rows.slice(state.offset, state.offset + limit).map(formatVideo), nextOffset = state.offset + items.length;
    const more = nextOffset < rows.length;
    if (more && !items.length) throw new Error('B站榜单分页未前进');
    return { items, nextCursor: more ? encodeOffsetCursor('chart:' + chartId, nextOffset) : null, entity };
  }
  if (entity.type === 'sheet') {
    const favId = str(entity.providerData && entity.providerData.favId || entity.id).replace(/^fav_/, '');
    if (!/^\d+$/.test(favId)) throw new Error('B站收藏夹缺少fid');
    const key = 'fav:' + accountScope(sdk) + ':' + favId + ':default';
    const state = decodeOffsetCursor(req.cursor, key), page = Math.floor(state.offset / 20) + 1, start = state.offset % 20;
    const body = await request(sdk, withQuery(API + '/x/v3/fav/resource/list', { media_id: favId, platform: 'web', ps: 20, pn: page }));
    if (!body || body.code !== 0 || !body.data) throw Object.assign(new Error('B站收藏夹不可用，请确认公开并配置Cookie'), { code: body && body.code === -404 ? 'track_unavailable' : body && body.code === -101 ? 'authentication_required' : 'temporary_unavailable' });
    const data = body.data, rows = Array.isArray(data.medias) ? data.medias : [], hasMore = data.has_more === true || data.has_more === 1 || data.has_more === '1';
    if (hasMore && !rows.length) throw new Error('B站收藏夹分页提前结束');
    const firstId = str(rows[0] && (rows[0].id || rows[0].bvid));
    if (state.lastId && start === 0 && firstId === state.lastId) throw new Error('B站收藏夹分页重复或未前进');
    const lastId = str(rows[rows.length - 1] && (rows[rows.length - 1].id || rows[rows.length - 1].bvid));
    const items = rows.slice(start, start + limit).map(mapFavoriteMedia), nextOffset = state.offset + items.length;
    let nextCursor = null;
    if (nextOffset < rows.length) nextCursor = encodeOffsetCursor(key, nextOffset, lastId);
    else if (hasMore) nextCursor = encodeOffsetCursor(key, page * 20, lastId);
    return { items, nextCursor, total: num(data.info && data.info.media_count) || undefined, entity };
  }
  if (entity.type !== 'album') return { items: [], nextCursor: null, total: 0 };
  const view = await fetchView(sdk, entity);
  const pages = Array.isArray(view.pages) && view.pages.length ? view.pages : [{ cid: view.cid, part: view.title, duration: view.duration }];
  const state = decodeOffsetCursor(req.cursor, 'album:' + str(view.bvid || entity.id));
  const start = state.offset;
  const items = pages.slice(start, start + limit).map((page, index) => ({
    id: str(view.bvid) + '~p' + (start + index + 1), type: 'music',
    title: str(page.part) || (str(view.title) + ' P' + (start + index + 1)),
    artist: str(view.owner && view.owner.name), artwork: picture(view.pic), duration: durationSeconds(page.duration),
    qualities: Object.fromEntries(manifest.supportedQualities.map(function (quality) { return [quality, {}]; })),
    bvid: str(view.bvid), aid: view.aid, cid: page.cid, _p: start + index + 1, album: str(view.bvid)}));
  const nextOffset = start + items.length;
  return { items, nextCursor: nextOffset < pages.length ? encodeOffsetCursor('album:' + str(view.bvid || entity.id), nextOffset) : null, total: pages.length, entity };
}

function qualityTier(quality) {
  const value = str(quality).toLowerCase();
  if (!value) return '192k';
  if (['hires', 'flac', 'flac24bit', 'master'].includes(value)) return 'hires';
  if (['dolby', 'atmos', 'atmos_plus'].includes(value)) return 'dolby';
  if (value === '64k') return '64k';
  if (value === '96k' || value === 'low') return '96k';
  if (value === '192k' || value === 'standard') return '192k';
  throw Object.assign(new Error('B站不支持所选音质'), { code: 'quality_unavailable' });
}

function actualQuality(bandwidth) {
  const value = num(bandwidth);
  if (value >= 150000) return '192k';
  if (value >= 70000) return '96k';
  return '64k';
}

function collectQualities(playData) {
  const qualities = {}, dash = playData && playData.dash || {};
  const add = function (quality, stream) {
    const size = num(stream && stream.size), item = { bitrate: num(stream && stream.bandwidth) || undefined, id: num(stream && stream.id) || undefined };
    if (size) item.size = size;
    qualities[quality] = item;
  };
  for (const audio of Array.isArray(dash.audio) ? dash.audio : []) add(actualQuality(audio.bandwidth), audio);
  const flac = dash.flac && Array.isArray(dash.flac.audio) ? dash.flac.audio[0] : null;
  if (flac) add('hires', flac);
  const dolby = dash.dolby && Array.isArray(dash.dolby.audio) ? dash.dolby.audio[0] : null;
  if (dolby) add('dolby', dolby);
  return qualities;
}

function selectAudio(dash, tier) {
  const audio = (dash && Array.isArray(dash.audio) ? dash.audio : []).slice().sort((a, b) => num(b.bandwidth) - num(a.bandwidth));
  const flac = dash && dash.flac && Array.isArray(dash.flac.audio) ? dash.flac.audio[0] : null;
  const dolby = dash && dash.dolby && Array.isArray(dash.dolby.audio) ? dash.dolby.audio[0] : null;
  if (tier === 'dolby') return dolby || flac;
  if (tier === 'hires') return flac;
  if (tier === '64k') return audio[audio.length - 1];
  if (tier === '96k') return audio.find((item) => num(item.bandwidth) <= 100000) || audio[audio.length - 1];
  return audio[0];
}

async function playUrl(sdk, bvid, cid) {
  const params = { bvid, cid, qn: 16, fnval: 16, fnver: 0, fourk: 1 };
  try {
    const body = await request(sdk, withQuery(API + '/x/player/playurl', params));
    if (body && body.code === 0 && body.data && body.data.dash) return body.data;
  } catch (_error) {}
  const signed = await wbiSign(sdk, params);
  const body = await request(sdk, withQuery(API + '/x/player/wbi/playurl', signed));
  if (!body || body.code !== 0 || !body.data || !body.data.dash) throw new Error('B站未返回可用 DASH 音频');
  return body.data;
}

async function mediaResolve(request, sdk) {
  const entity = request.entity || {};
  const tier = qualityTier(request.quality);
  const match = /^(BV[0-9A-Za-z]+)(?:~p(\d+))?$/.exec(str(entity.id));
  const bvid = str(entity.bvid) || (match && match[1]);
  if (!bvid) throw new Error('B站条目缺少 bvid');
  let cid = num(entity.cid);
  if (!cid || (match && match[2])) {
    const view = await fetchView(sdk, { bvid, aid: entity.aid });
    const part = match && match[2] ? Number(match[2]) : 1;
    const page = view.pages && view.pages[part - 1];
    cid = num(page && page.cid || view.cid);
  }
  const data = await playUrl(sdk, bvid, cid);
  const stream = selectAudio(data.dash, tier);
  if (!stream || !stream.baseUrl) {
    throw Object.assign(new Error('B站当前音质不可用'), { code: 'quality_unavailable' });
  }
  const quality = stream === (data.dash && data.dash.flac && data.dash.flac.audio && data.dash.flac.audio[0])
    ? 'hires'
    : stream === (data.dash && data.dash.dolby && data.dash.dolby.audio && data.dash.dolby.audio[0])
      ? 'dolby'
      : actualQuality(stream.bandwidth);
  return {
    url: stream.baseUrl,
    headers: { 'User-Agent': UA, Referer: 'https://www.bilibili.com/video/' + bvid },
    quality,
    size: num(stream.size) || undefined};
}

async function discoveryCharts(request) {
  decodeOffsetCursor(request && request.cursor, 'discovery.charts');
  return { items: [{ id: 'all', type: 'chart', kind: 'chart', title: '全站排行榜', providerData: {} }, { id: 'bili_precious', type: 'chart', kind: 'chart', title: '入站必刷', providerData: {} }], nextCursor: null, total: 2 };
}

const PLAYLIST_TAG_KEYS = [
  { id: 'popular', title: '热门', rid: 0 },
  { id: '3', title: '音乐', rid: 3 },
  { id: '1', title: '动画', rid: 1 },
  { id: '4', title: '游戏', rid: 4 },
  { id: '36', title: '知识', rid: 36 },
  { id: '188', title: '科技', rid: 188 },
];

async function discoveryPlaylistTags(request) {
  decodeOffsetCursor(request && request.cursor, 'discovery.playlistTags');
  return { items: PLAYLIST_TAG_KEYS.map(function (tag) { return { id: tag.id, type: 'playlistTag', title: tag.title, name: tag.title }; }), nextCursor: null, total: PLAYLIST_TAG_KEYS.length };
}

async function discoveryPlaylists(req, sdk) {
  const rawTag = req && req.tag;
  const tagId = str(rawTag && (rawTag.id !== undefined ? rawTag.id : rawTag));
  const tag = PLAYLIST_TAG_KEYS.find(function (item) { return item.id === tagId || item.title === tagId; }) || PLAYLIST_TAG_KEYS[0];
  const cursorKey = 'discovery.playlists:' + tag.id;
  const state = decodeOffsetCursor(req && req.cursor, cursorKey);
  const limit = pageLimit(req);
  const rid = tag.rid;
  let body = await request(sdk, withQuery(API + '/x/web-interface/ranking/v2', { rid: rid, type: 'all' }));
  if (body && body.code === -352) body = { code: 0, data: await wbiGet(sdk, '/x/web-interface/ranking/v2', { rid: rid, type: 'all' }) };
  if (!body || body.code !== 0) throw new Error('B站分区榜单请求失败' + (body && body.code ? '：' + body.code : ''));
  const rows = Array.isArray(body.data && body.data.list) ? body.data.list : [];
  const items = rows.slice(state.offset, state.offset + limit).map(function (video) {
    const track = formatVideo(video);
    return { id: track.id, type: 'sheet', title: track.title, artist: track.artist, artwork: track.artwork,
      description: 'B站视频歌单', worksNum: 1, bvid: track.bvid, aid: track.aid,
      providerData: { type: 'video', bvid: track.bvid, musicList: [track] } };
  });
  const nextOffset = state.offset + items.length;
  return { items, nextCursor: nextOffset < rows.length ? encodeOffsetCursor(cursorKey, nextOffset) : null, entity: { id: tag.id, type: 'playlistTag', title: tag.title } };
}
async function discoveryHotSearch(request, sdk) {
  const state = decodeOffsetCursor(request.cursor, 'hot-search'), limit = pageLimit(request);
  const data = await wbiGet(sdk, '/x/web-interface/wbi/search/square', { limit: 30 });
  const words = data.show && Array.isArray(data.show.keyword) ? data.show.keyword.map(function (row) { return str(row.keyword || row.word); }).filter(Boolean) : [];
  const items = words.slice(state.offset, state.offset + limit), nextOffset = state.offset + items.length;
  return { items, nextCursor: nextOffset < words.length ? encodeOffsetCursor('hot-search', nextOffset) : null, total: words.length };
}
function videoQuality(value) {
  const text = str(value).toLowerCase();
  if (text === '4k' || text === 'uhd') return 2160;
  const height = parseInt(text, 10);
  return [360, 480, 720, 1080, 2160].includes(height) ? height : 1080;
}
function streamMime(stream, fallback) {
  const mime = str(stream && stream.mimeType).toLowerCase();
  if (/^video\//.test(mime) || /^audio\//.test(mime)) return mime;
  const url = str(stream && (stream.baseUrl || stream.base_url));
  return /\.webm(?:[?#]|$)/i.test(url) ? fallback.replace('mp4', 'webm') : fallback;
}
async function playUrlMp4(sdk, bvid, cid, qn) {
  const params = { bvid, cid, qn, fnval: 1, fnver: 0, fourk: 0 };
  try {
    const body = await request(sdk, withQuery(API + '/x/player/playurl', params));
    if (body && body.code === 0 && body.data && Array.isArray(body.data.durl) && body.data.durl.length) return body.data;
  } catch (_error) {}
  try {
    const signed = await wbiSign(sdk, params);
    const body = await request(sdk, withQuery(API + '/x/player/wbi/playurl', signed));
    if (body && body.code === 0 && body.data && Array.isArray(body.data.durl) && body.data.durl.length) return body.data;
  } catch (_error) {}
  return null;
}
function biliVideoKey(height) {
  return height >= 2000 ? '4k' : height >= 1000 ? '1080p' : height >= 700 ? '720p' : height >= 450 ? '480p' : '360p';
}
async function mediaVideo(request, sdk) {
  const entity = request.entity || {}, match = /^(BV[0-9A-Za-z]+)(?:~p(\d+))?$/.exec(str(entity.id)), bvid = str(entity.bvid) || (match && match[1]);
  if (!bvid) return null;
  let cid = num(entity.cid);
  if (!cid || (match && match[2])) { const view = await fetchView(sdk, { bvid, aid: entity.aid }), part = match && match[2] ? Number(match[2]) : 1, page = view.pages && view.pages[part - 1]; cid = num(page && page.cid || view.cid); }
  const cookie = str(sdk.settings && sdk.settings.biliCookie).trim();
  if (!cookie) {
    // 匿名固定 fnval=1 渐进式 MP4（360/720）：DASH 匿名只有 360/480，菜单会随请求档漂移
    const mp4 = await playUrlMp4(sdk, bvid, cid, videoQuality(request.quality) <= 360 ? 16 : 64);
    const durl = mp4 && Array.isArray(mp4.durl) ? mp4.durl[0] : null;
    if (durl && /^https?:/i.test(str(durl.url))) {
      const key = num(mp4.quality) === 16 ? '360p' : '720p', dims = key === '360p' ? { width: 640, height: 360 } : { width: 1280, height: 720 };
      const urls = [str(durl.url)].concat(Array.isArray(durl.backup_url) ? durl.backup_url.map(str) : []).filter(function (url) { return /^https?:/i.test(url); });
      return { url: urls[0], headers: headers(sdk, { Referer: 'https://www.bilibili.com/video/' + bvid }), quality: key, videoQuality: key, actualQuality: key, mimeType: 'video/mp4', width: dims.width, height: dims.height, size: num(durl.size) || undefined, backupUrls: urls.length > 1 ? urls.slice(1) : undefined, availableVideoQualities: [{ key: '360p', label: '360p', width: 640, height: 360, mimeType: 'video/mp4' }, { key: '720p', label: '720p', width: 1280, height: 720, mimeType: 'video/mp4' }] };
    }
  }
  const data = await playUrl(sdk, bvid, cid), videos = data && data.dash && Array.isArray(data.dash.video) ? data.dash.video : [];
  if (!videos.length) return null;
  const target = videoQuality(request.quality), available = videos.filter(function (row) { return row.baseUrl; }).sort(function (a, b) { return Math.abs(num(a.height) - target) - Math.abs(num(b.height) - target); }), stream = available[0], audio = selectAudio(data.dash, '192k');
  if (!stream) return null;
  const key = biliVideoKey(num(stream.height));
  const vUrls = [str(stream.baseUrl)].concat(Array.isArray(stream.backupUrl) ? stream.backupUrl.map(str) : []).filter(function (url) { return /^https?:/i.test(url); });
  const aUrls = audio ? [str(audio.baseUrl)].concat(Array.isArray(audio.backupUrl) ? audio.backupUrl.map(str) : []).filter(function (url) { return /^https?:/i.test(url); }) : [];
  const seen = {};
  const qualities = videos.filter(function (row) { return row.baseUrl; }).map(function (row) {
    const qk = biliVideoKey(num(row.height));
    if (seen[qk]) return null;
    seen[qk] = 1;
    return { key: qk, label: qk, width: num(row.width) || undefined, height: num(row.height) || undefined, size: num(row.size) || undefined, mimeType: streamMime(row, 'video/mp4') };
  }).filter(Boolean);
  return { url: vUrls[0], audioUrl: aUrls[0] || undefined, backupUrls: vUrls.length > 1 ? vUrls.slice(1) : undefined, backupAudioUrls: aUrls.length > 1 ? aUrls.slice(1) : undefined, headers: headers(sdk, { Referer: 'https://www.bilibili.com/video/' + bvid }), quality: key, videoQuality: key, actualQuality: key, mimeType: streamMime(stream, 'video/mp4'), audioMimeType: audio ? streamMime(audio, 'audio/mp4') : undefined, size: num(stream.size) || undefined, width: num(stream.width) || undefined, height: num(stream.height) || undefined, dash: true, availableVideoQualities: qualities };
}
function decodeCommentCursor(cursor, key) {
  if (cursor == null) return { key, next: 0 };
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('bilic1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(7)));
    if (!state || state.key !== key || !Number.isSafeInteger(state.next) || state.next < 0) throw new Error();
    return state;
  } catch (_error) { throw Object.assign(new Error('B站评论游标无效'), { code: 'temporary_unavailable' }); }
}
function encodeCommentCursor(key, next) { return 'bilic1:' + encodeURIComponent(JSON.stringify({ key, next })); }
function commentImageUrl(value) {
  if (typeof value !== 'string') return '';
  const url = value.trim().replace(/^\/\//, 'https://');
  return /^https?:\/\/(?:\[[0-9a-f:]+\]|[^/?#\s:@]+)(?::\d+)?(?:[/?#][^\s]*)?$/i.test(url) ? url : '';
}
function commentImages(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((image) => {
    if (!image || typeof image !== 'object') return [];
    const url = commentImageUrl(image.url);
    if (!url) return [];
    const result = { url };
    const thumbnailUrl = commentImageUrl(image.thumbnailUrl);
    if (thumbnailUrl) result.thumbnailUrl = thumbnailUrl;
    for (const key of ['width', 'height']) {
      const size = image[key];
      if ((typeof size === 'number' || typeof size === 'string') && String(size).trim() && Number.isSafeInteger(Number(size)) && Number(size) > 0) result[key] = Number(size);
    }
    return [result];
  });
}
function biliCommentImages(pictures) {
  return commentImages((Array.isArray(pictures) ? pictures : []).filter((image) => image && typeof image === 'object').map((image) => ({ url: image.img_src, width: image.img_width, height: image.img_height })));
}

async function commentsList(req, sdk) {
  const entity = req.entity || {}, aid = num(entity.aid), sort = num(req.sort) || 3, key = 'comments:' + accountScope(sdk) + ':' + aid + ':' + sort, state = decodeCommentCursor(req.cursor, key), limit = pageLimit(req);
  if (!aid) throw new Error('B站条目缺少 aid');
  const body = await request(sdk, withQuery(API + '/x/v2/reply/main', { type: 1, oid: aid, mode: sort, next: state.next, size: limit, plat: 1, web_location: 1315875 }));
  if (!body || body.code !== 0 || !body.data) throw new Error('B站评论请求失败');
  const data = body.data, rows = Array.isArray(data.replies) ? data.replies : [];
  function format(row) {
    return { id: str(row.rpid), nickName: str(row.member && row.member.uname), avatar: str(row.member && row.member.avatar), comment: str(row.content && row.content.message), images: biliCommentImages(row.content && row.content.pictures), like: num(row.like), createAt: num(row.ctime) ? num(row.ctime) * 1000 : null, location: str(row.reply_control && row.reply_control.location) || undefined, replies: (Array.isArray(row.replies) ? row.replies : []).map(format) };
  }
  const items = rows.map(format);
  const next = data.cursor && num(data.cursor.next), nextCursor = next && !data.cursor.is_end ? encodeCommentCursor(key, next) : null;
  return { items, nextCursor, total: num(data.page && data.page.count) || undefined };
}

function subtitleToLrc(body) {
  if (!body || !Array.isArray(body.body)) return '';
  return body.body.map((line) => {
    const seconds = Math.max(0, Number(line.from) || 0);
    const minutes = Math.floor(seconds / 60);
    const rest = seconds - minutes * 60;
    return '[' + (minutes < 10 ? '0' : '') + minutes + ':' + (rest < 10 ? '0' : '') + rest.toFixed(2) + ']' + str(line.content).trim();
  }).filter(Boolean).join('\n');
}

async function lyricsGet(request, sdk) {
  const entity = request.entity || {};
  if (!str(sdk.settings && sdk.settings.biliCookie).trim()) return null;
  const bvid = str(entity.bvid);
  const cid = num(entity.cid);
  if (!bvid || !cid) return null;
  const body = await request(sdk, withQuery(API + '/x/player/wbi/v2', {
    bvid, cid, isGaiaAvoided: false, web_location: 1315873,
    dm_img_list: '[]',
    dm_img_str: 'V2ViR0wgMS4wIChPcGVuR0wgRVMgMi4wIENocm9taXVtKQ',
    dm_cover_img_str: 'QU5HTEUgKE5WSURJQSwgTlZJRElBIEdlRm9yY2UgR1RYIDE2NTAgKDB4MDAwMDFGOTEpIERpcmVjdDNEMTEgdnNfNV8wIHBzXzVfMCwgRDNEMTEpR29vZ2xlIEluYy4gKE5WSURJQ',
    dm_img_inter: '{"ds":[],"wh":[4564,4288,68],"of":[401,802,401]}'}), { headers: headers(sdk, { Referer: 'https://www.bilibili.com/video/' + bvid, Origin: 'https://www.bilibili.com' }) });
  const subtitles = body && body.data && body.data.subtitle && body.data.subtitle.subtitles || [];
  if (!subtitles.length) return null;
  const chosen = subtitles.find((item) => /zh|cn/i.test(str(item.lan))) || subtitles[0];
  let url = str(chosen.subtitle_url);
  if (url.startsWith('//')) url = 'https:' + url;
  else if (url && !/^https?:\/\//.test(url)) url = 'https://' + url;
  if (!url) return null;
  const subtitle = await request(sdk, url, { headers: headers(sdk, { Referer: 'https://www.bilibili.com/video/' + bvid }) });
  const rawLrc = subtitleToLrc(subtitle);
  return rawLrc ? { rawLrc } : null;
}

async function linksResolve(request, sdk) {
  const value = str(request.url).trim();
  // 对齐官方：支持 medialist/detail/ml<id>、media_id=/fid=、/ml|pl<id>、/fav(list|folder|resource)/<id>、纯数字收藏夹 ID
  let favId = '';
  if (/^\d+$/.test(value)) favId = value;
  else {
    for (const pattern of [/[?&](?:fid|media_id)=(\d+)/i, /\/(?:ml|pl)(\d+)/i, /\/fav(?:list|folder|resource)\/(\d+)/i, /bilibili\.com\/medialist\/detail\/ml(\d+)/i]) {
      const match = value.match(pattern);
      if (match) { favId = match[1]; break; }
    }
  }
  if (favId) return { id: 'fav_' + favId, kind: 'sheet', type: 'sheet', title: 'B站收藏夹 ' + favId, providerData: { favId } };
  if (/b23\.tv\//i.test(value)) {
    const response = await sdk.http.request({ url: value, method: 'GET', headers: headers(sdk), timeoutMs: 10000, responseType: 'text', maxRedirects: 0 });
    const location = str(response.headers && response.headers.location);
    if (response.status < 300 || response.status >= 400 || !location) return null;
    const resolved = await linksResolve({ url: location }, sdk);
    if (resolved && resolved.type === 'music' && resolved.bvid) {
      const view = await fetchView(sdk, resolved), part = Number(resolved._p) || 1;
      return Object.assign({}, resolved, { aid: view.aid, cid: view.pages && view.pages[part - 1] ? view.pages[part - 1].cid : view.cid, title: str(view.title), artist: str(view.owner && view.owner.name), artwork: picture(view.pic), duration: durationSeconds(view.pages && view.pages[part - 1] ? view.pages[part - 1].duration : view.duration) });
    }
    return resolved;
  }
  const aidMatch = value.match(/[?&]aid=(\d+)/i);
  if (aidMatch) {
    const view = await fetchView(sdk, { aid: aidMatch[1] });
    return { id: str(view.bvid), kind: 'music', type: 'music', bvid: str(view.bvid), aid: view.aid, cid: view.cid };
  }
  const match = value.match(/(BV[0-9A-Za-z]+|av\d+)(?:[?&]p=(\d+))?/i);
  if (!match) return null;
  const id = match[1];
  const part = match[2] ? Number(match[2]) : 1;
  if (/^av\d+$/i.test(id)) {
    const view = await fetchView(sdk, { aid: id.slice(2) });
    return { id: str(view.bvid) + (part > 1 ? '~p' + part : ''), kind: 'music', type: 'music', bvid: str(view.bvid), aid: view.aid, cid: part > 1 && view.pages && view.pages[part - 1] ? view.pages[part - 1].cid : view.cid };
  }
  return { id: id + (part > 1 ? '~p' + part : ''), kind: 'music', type: 'music', bvid: id, _p: part };
}

async function linksShare(request, sdk) {
  const entity = request.entity || {};
  const bvid = str(entity.bvid) || str(entity.id).split('~p')[0];
  if (!bvid) return null;
  const part = Number(entity._p) || (/(?:~p|p=)(\d+)/.exec(str(entity.id)) || [])[1];
  return 'https://www.bilibili.com/video/' + bvid + (part > 1 ? '?p=' + part : '');
}

function mediaPrepare(request) {
  const entity = request && request.entity;
  if (!entity || entity.id === undefined || entity.id === '') throw Object.assign(new Error('条目缺少实体 ID'), { code: 'track_unavailable' });
  return { providerId: PROVIDER_ID, sourceId: SOURCE_ID, entity: entity, quality: qualityTier(request && request.quality) };
}

module.exports = {
  manifest,
  handlers: {
    search,
    entities: { get: entitiesGet },
    collections: { get: collectionsGet, members: collectionsMembers },
    discovery: { charts: discoveryCharts, playlistTags: discoveryPlaylistTags, playlists: discoveryPlaylists, hotSearch: discoveryHotSearch },
    media: { prepare: mediaPrepare, resolve: mediaResolve, video: mediaVideo },
    lyrics: { get: lyricsGet },
    comments: { list: commentsList },
    links: { resolve: linksResolve, share: linksShare }},
  _test: { biliCommentImages, commentImages }};
