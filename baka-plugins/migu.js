// @baka-provider 2
'use strict';

const PROVIDER_ID = 'org.hebijunge.migu';
const SOURCE_ID = 'migu.v1';
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const TIMEOUT = 12000;

const manifest = {
  apiVersion: 2,
  kind: 'provider',
  id: PROVIDER_ID,
  sourceId: SOURCE_ID,
  name: '咪咕音乐',
  author: 'hebijunge',
  version: '1.2.6',
  description: '咪咕音乐搜索、歌单、榜单、热搜、MV、歌词、评论与整曲播放 provider。',
  capabilities: ['search', 'entities.get', 'collections.get', 'collections.members', 'discovery.charts', 'discovery.playlistTags', 'discovery.playlists', 'discovery.hotSearch', 'media.prepare', 'media.resolve', 'media.video', 'lyrics.get', 'comments.list', 'links.resolve', 'links.share'],
  supportedSearchType: ['music', 'album', 'artist', 'sheet', 'lyric'],
  supportedQualities: ['mgg', '128k', '320k', 'flac', 'flac24bit', 'hires', 'atmos', 'atmos_plus'],
  supportedVideoQualities: ['480p', '720p', '1080p', '4k'],
  primaryKey: ['id', 'contentId', 'copyrightId'],
  hints: {
    'media.resolve': [
      'mgg/128k/320k/flac/flac24bit 走咪咕 v2.0 基链派生并做 Range 魔数与位深校验；失败由酷我同曲兜底。',
      'hires/atmos/atmos_plus 等高档走酷我加密 mflac + 宿主可解 ekey，非咪咕原生 WAV 流。',
      'atmos/atmos_plus 档酷我兜底为母带流，非真实全景声。']}};

// 酷我 ekey（952字符）= base64(酷我自定义DES密文)，解出文本尾部704字符才是宿主可消费的 QQ V1 ekey。
// 算法来源：MusicFree kuwo-source.plugin.js（ylzsxkwm 密钥，非标准DES，子密钥逆序解密）。
function u32(x) { return x | 0; }

// UTF-8 编码（手写，等价 unescape(encodeURIComponent(s))，不依赖 Annex B 的 unescape，安卓宿主安全）
function utf8Bytes(s) {
  var out = [];
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c < 0x80) { out.push(c); }
    else if (c < 0x800) { out.push(0xC0 | (c >> 6), 0x80 | (c & 63)); }
    else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
      var c2 = s.charCodeAt(i + 1);
      var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00); i++;
      out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    } else { out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
  }
  return out;
}

// 64 位整数用 [lo, hi] 两个 32 位字表示（位序与 Python 参考实现一致：bit i = i<32 ? lo>>>i : hi>>>(i-32)）
function bt64(sel, lo, hi) {
  var rlo = 0, rhi = 0;
  for (var i = 0; i < sel.length; i++) {
    var idx = sel[i];
    if (idx >= 0) {
      var bit = idx < 32 ? ((lo >>> idx) & 1) : ((hi >>> (idx - 32)) & 1);
      if (bit) { if (i < 32) rlo |= (1 << i); else rhi |= (1 << (i - 32)); }
    }
  }
  return [rlo | 0, rhi | 0];
}

// ---------- 酷我自定义 DES（非标准 E 扩展表，密钥 ylzsxkwm） ----------
var KW_ARRAYLS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];
var KW_ARRAYLSMASK = [0, 0x100001, 0x300003];
var KW_ARRAYE = [31,0,1,2,3,4,-1,-1,3,4,5,6,7,8,-1,-1,7,8,9,10,11,12,-1,-1,11,12,13,14,15,16,-1,-1,15,16,17,18,19,20,-1,-1,19,20,21,22,23,24,-1,-1,23,24,25,26,27,28,-1,-1,27,28,29,30,31,30,-1,-1];
var KW_ARRAYIP1 = [39,7,47,15,55,23,63,31,38,6,46,14,54,22,62,30,37,5,45,13,53,21,61,29,36,4,44,12,52,20,60,28,35,3,43,11,51,19,59,27,34,2,42,10,50,18,58,26,33,1,41,9,49,17,57,25,32,0,40,8,48,16,56,24];
var KW_ARRAYIP2 = [57,49,41,33,25,17,9,1,59,51,43,35,27,19,11,3,61,53,45,37,29,21,13,5,63,55,47,39,31,23,15,7,56,48,40,32,24,16,8,0,58,50,42,34,26,18,10,2,60,52,44,36,28,20,12,4,62,54,46,38,30,22,14,6];
var KW_ARRAYP = [15,6,19,20,28,11,27,16,0,14,22,25,4,17,30,9,1,7,23,13,31,26,2,8,18,12,29,5,21,10,3,24];
var KW_ARRAYPC1 = [56,48,40,32,24,16,8,0,57,49,41,33,25,17,9,1,58,50,42,34,26,18,10,2,59,51,43,35,62,54,46,38,30,22,14,6,61,53,45,37,29,21,13,5,60,52,44,36,28,20,12,4,27,19,11,3];
var KW_ARRAYPC2 = [13,16,10,23,0,4,-1,-1,2,27,14,5,20,9,-1,-1,22,18,11,3,25,7,-1,-1,15,6,26,19,12,1,-1,-1,40,51,30,36,46,54,-1,-1,29,39,50,44,32,47,-1,-1,43,48,38,55,33,52,-1,-1,45,41,49,35,28,31,-1,-1];
var KW_SBOX = [
[14,4,3,15,2,13,5,3,13,14,6,9,11,2,0,5,4,1,10,12,15,6,9,10,1,8,12,7,8,11,7,0,0,15,10,5,14,4,9,10,7,8,12,3,13,1,3,6,15,12,6,11,2,9,5,0,4,2,11,14,1,7,8,13],
[15,0,9,5,6,10,12,9,8,7,2,12,3,13,5,2,1,14,7,8,11,4,0,3,14,11,13,6,4,1,10,15,3,13,12,11,15,3,6,0,4,10,1,7,8,4,11,14,13,8,0,6,2,15,9,5,7,1,10,12,14,2,5,9],
[10,13,1,11,6,8,11,5,9,4,12,2,15,3,2,14,0,6,13,1,3,15,4,10,14,9,7,12,5,0,8,7,13,1,2,4,3,6,12,11,0,13,5,14,6,8,15,2,7,10,8,15,4,9,11,5,9,0,14,3,10,7,1,12],
[7,10,1,15,0,12,11,5,14,9,8,3,9,7,4,8,13,6,2,1,6,11,12,2,3,0,5,14,10,13,15,4,13,3,4,9,6,10,1,12,11,0,2,5,0,13,14,2,8,15,7,4,15,1,10,7,5,6,12,11,3,8,9,14],
[2,4,8,15,7,10,13,6,4,1,3,12,11,7,14,0,12,2,5,9,10,13,0,3,1,11,15,5,6,8,9,14,14,11,5,6,4,1,3,10,2,12,15,0,13,2,8,5,11,8,0,15,7,14,9,4,12,7,10,9,1,13,6,3],
[12,9,0,7,9,2,14,1,10,15,3,4,6,12,5,11,1,14,13,0,2,8,7,13,15,5,4,10,8,3,11,6,10,4,6,11,7,9,0,6,4,2,13,1,9,15,3,8,15,3,1,14,12,5,11,0,2,12,14,7,5,10,8,13],
[4,1,3,10,15,12,5,0,2,11,9,6,8,7,6,9,11,4,12,15,0,3,10,5,14,13,7,8,13,14,1,2,13,6,14,9,4,1,2,14,11,13,5,0,1,10,8,3,0,11,3,5,9,4,15,2,7,8,12,15,10,7,6,12],
[13,7,10,0,6,9,5,15,8,4,3,10,11,14,12,5,2,11,9,6,15,12,0,3,4,1,14,13,1,2,7,8,1,2,12,15,10,4,0,3,13,14,6,9,7,8,9,6,15,1,5,12,3,10,14,5,8,7,11,0,4,13,2,11]
];

// （56 位旋转逻辑内联在 kwSubkeys 中，值 < 2^53 用 Number 运算安全）

function kwDesBlock(subkeys, lo, hi) {
  var ip = bt64(KW_ARRAYIP2, lo, hi);
  var L = ip[0], R = ip[1];
  for (var i = 0; i < 16; i++) {
    var e = bt64(KW_ARRAYE, R, 0);
    var xlo = e[0] ^ subkeys[i][0], xhi = e[1] ^ subkeys[i][1];
    var sOut = 0;
    for (var sbi = 7; sbi >= 0; sbi--) {
      var b;
      if (sbi < 4) b = (xlo >>> (8 * sbi)) & 0xFF;
      else b = (xhi >>> (8 * (sbi - 4))) & 0xFF;
      sOut = ((sOut << 4) | KW_SBOX[sbi][b]) >>> 0;
    }
    var p = bt64(KW_ARRAYP, sOut, 0)[0];
    var newR = u32(L ^ p);
    L = R; R = newR;
  }
  var t = L; L = R; R = t; // reverse
  return bt64(KW_ARRAYIP1, L, R);
}

// 密钥 8 字节 → 16 个子密钥（各为 [lo,hi] 64 位稀疏值）；加密模式
// 注意：PC1 输出是 56 位稀疏值，可超过 2^53，必须全程用 [lo,hi] 双字运算，禁止合并成 Number
var KW_SUBKEY_CACHE = {};
function kwSubkeys(keyStr) {
  if (KW_SUBKEY_CACHE[keyStr]) return KW_SUBKEY_CACHE[keyStr];
  var klo = 0, khi = 0;
  for (var i = 0; i < 8; i++) {
    var b = keyStr.charCodeAt(i) & 0xFF;
    if (i < 4) klo |= b << (8 * i); else khi |= b << (8 * (i - 4));
  }
  var x = bt64(KW_ARRAYPC1, klo, khi); // 56 位稀疏值 [lo,hi]
  var keys = [];
  for (var r = 0; r < 16; r++) {
    var shift = KW_ARRAYLS[r];
    var mask = KW_ARRAYLSMASK[shift]; // < 2^23，全在低字
    var maskedLo = x[0] & mask;
    var restLo = (x[0] & ~mask) | 0, restHi = x[1]; // ~mask 只影响低字（mask < 2^32）
    var shrLo = (restLo >>> shift) | (restHi << (32 - shift));
    var shrHi = restHi >>> shift;
    var sl = 28 - shift; // maskedLo < 2^23，左移 26/27 会跨字
    var shlLo = maskedLo << sl;
    var shlHi = maskedLo >>> (32 - sl);
    var nxlo = (shlLo | shrLo) | 0, nxhi = (shlHi | shrHi) | 0;
    keys.push(bt64(KW_ARRAYPC2, nxlo, nxhi));
    x = [nxlo, nxhi]; // 状态链式更新：下一轮在当前旋转结果上继续旋转
  }
  KW_SUBKEY_CACHE[keyStr] = keys;
  return keys;
}

// 加密任意长度（NoPadding：8 字节对齐也补一个加密零块，与参考实现一致）
function kwDesEncryptBytes(bytes, keyStr) {
  var sub = kwSubkeys(keyStr);
  var j = Math.floor(bytes.length / 8);
  var out = [];
  var blocks = [];
  for (var m = 0; m < j; m++) {
    var lo = 0, hi = 0;
    for (var n = 0; n < 8; n++) {
      var b = bytes[m * 8 + n] & 0xFF;
      if (n < 4) lo |= b << (8 * n); else hi |= b << (8 * (n - 4));
    }
    blocks.push(kwDesBlock(sub, lo | 0, hi | 0));
  }
  var rem = bytes.length % 8;
  var rlo = 0, rhi = 0;
  for (var n2 = 0; n2 < rem; n2++) {
    var b2 = bytes[j * 8 + n2] & 0xFF;
    if (n2 < 4) rlo |= b2 << (8 * n2); else rhi |= b2 << (8 * (n2 - 4));
  }
  if (rem !== 0 || true) blocks.push(kwDesBlock(sub, rlo | 0, rhi | 0)); // mode==0 恒补块
  for (var k = 0; k < blocks.length; k++) {
    out.push(blocks[k][0] & 0xFF, (blocks[k][0] >>> 8) & 0xFF, (blocks[k][0] >>> 16) & 0xFF, (blocks[k][0] >>> 24) & 0xFF);
    out.push(blocks[k][1] & 0xFF, (blocks[k][1] >>> 8) & 0xFF, (blocks[k][1] >>> 16) & 0xFF, (blocks[k][1] >>> 24) & 0xFF);
  }
  return out;
}

function kwBase64(bytes) {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var out = '';
  for (var i = 0; i < bytes.length; i += 3) {
    var b0 = bytes[i], b1 = i + 1 < bytes.length ? bytes[i + 1] : 0, b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += chars[b0 >> 2];
    out += chars[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? chars[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? chars[b2 & 63] : '=';
  }
  return out;
}

function kuwoEncryptQuery(query, keyStr) {
  return kwBase64(kwDesEncryptBytes(utf8Bytes(query), keyStr));
}

// ---------- [v1.4.0] 酷我 QMC ekey 解链（官方接口直源，宿主零改动） ----------
// 酷我 mobi.s QMC 加密档（20201/20900kmflac 等）返回的 ekey（实测 972 字符）真实结构：
// ekey = base64( 酷我自定义DES( 文本 ) )，文本 = 前导段 + 【尾部 704 字符 QQ V1 信封 ekey】。
// 
// 恰好消费这个 704 字符 QQ ekey —— 插件侧解掉外层酷我 DES 即可直通，宿主零改动。
// 
// 端到端实测 fLaC。）
function kwBase64Decode(s) {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var map = {};
  for (var i = 0; i < chars.length; i++) map[chars.charAt(i)] = i;
  map['-'] = 62; map['_'] = 63; // URL-safe 变体兼容
  s = String(s || '').replace(/[^A-Za-z0-9+\/=\-_]/g, '');
  var out = [], buf = 0, bits = 0;
  for (var j = 0; j < s.length; j++) {
    var c = s.charAt(j);
    if (c === '=') break;
    var v = map[c];
    if (v === undefined) continue;
    buf = (buf << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 0xFF); }
  }
  return out;
}

// 酷我 DES 解密任意长度（输入须为 8 的倍数；与参考实现 kuwo_crypto mode=1 一致：
// 子密钥逆序、块独立 ECB、结果 rstrip 0x00 后按 ASCII 文本消费）
function kwDesDecryptBytes(bytes, keyStr) {
  var sub = kwSubkeys(keyStr).slice().reverse();
  var n = Math.floor(bytes.length / 8);
  if (n * 8 !== bytes.length) throw new Error('kw des decrypt: input not multiple of 8');
  var out = [];
  for (var m = 0; m < n; m++) {
    var lo = 0, hi = 0;
    for (var k = 0; k < 8; k++) {
      var b = bytes[m * 8 + k] & 0xFF;
      if (k < 4) lo |= b << (8 * k); else hi |= b << (8 * (k - 4));
    }
    var dec = kwDesBlock(sub, lo | 0, hi | 0);
    for (var t = 0; t < 8; t++) {
      out.push(t < 4 ? (dec[0] >>> (8 * t)) & 0xFF : (dec[1] >>> (8 * (t - 4))) & 0xFF);
    }
  }
  while (out.length && out[out.length - 1] === 0) out.pop(); // rstrip \x00
  return out;
}

// 酷我 ekey → QQ ekey（宿主原生可解）：外层 DES 解密得文本，尾部 704/364 字符过
// base64 字符集校验后返回（704=V1 信封→512B 密钥；364=V2 信封→宿主 decryptEKeyV2 路径）。
// 提取失败返回空串，由调用方拒收（宁缺毋滥）。
function extractQmcEkey(kwEkey) {
  var raw = kwBase64Decode(kwEkey);
  if (raw.length < 16 || raw.length % 8 !== 0) return '';
  var txt = kwDesDecryptBytes(raw, 'ylzsxkwm')
    .map(function (b) { return String.fromCharCode(b); }).join('');
  var cands = [704, 364]; // QMC_RAW_KEY_LENGTHS（QQ 侧 V1/V2 信封形态）
  for (var i = 0; i < cands.length; i++) {
    var L = cands[i];
    if (txt.length < L) continue;
    var tail = txt.slice(txt.length - L);
    if (!/^[A-Za-z0-9+\/]+={0,2}$/.test(tail)) continue; // 标准 base64 字符集校验
    return tail;
  }
  return '';
}


function str(value) {
  return value === undefined || value === null ? '' : String(value);
}

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function object(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function firstValue(...values) {
  for (const value of values) if (value !== undefined && value !== null && value !== '') return value;
  return undefined;
}

function makeError(code, message) {
  return Object.assign(new Error(message), { code });
}

function buildUrl(base, pathname, query) {
  const url = new URL(pathname, base);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  return url.href;
}

function headers(referer = 'https://music.migu.cn/') {
  const value = { 'User-Agent': UA, Referer: typeof referer === 'string' ? referer : 'https://music.migu.cn/', channel: '0140210' };
  if (referer && typeof referer === 'object') Object.assign(value, referer);
  return value;
}

async function httpRequest(sdk, url, options) {
  const response = await sdk.http.request(Object.assign({
    url: String(url), method: 'GET', headers: headers(), timeoutMs: TIMEOUT, responseType: 'json'}, options || {}));
  if (response.status < 200 || response.status >= 300) {
    const code = response.status === 401 ? 'authentication_required' : response.status === 403 ? 'permission_denied' : response.status === 429 ? 'rate_limited' : 'temporary_unavailable';
    throw Object.assign(new Error('咪咕请求失败：HTTP ' + response.status), { code });
  }
  return response;
}

function pageLimit(request) {
  return Math.max(1, Math.min(100, Math.trunc(Number(request.limit) || 30)));
}

function decodeCursor(cursor, query, kind) {
  if (cursor == null) return 1;
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('mg1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(4)));
    if (state.q !== query || state.k !== kind || !Number.isSafeInteger(state.page) || state.page < 1) throw new Error();
    return state.page;
  } catch (_error) {
    throw new Error('无效的咪咕分页游标');
  }
}

function encodeCursor(query, kind, page) {
  return 'mg1:' + encodeURIComponent(JSON.stringify({ q: query, k: kind, page }));
}

function parseQualities(item) {
  const qualities = {};
  const definitions = { LQ: ['mgg', 64000], PQ: ['128k', 128000], HQ: ['320k', 320000], SQ: ['flac', 1411000], ZQ: ['flac24bit', 2304000], ZQ24: ['flac24bit', 2304000], ZQ32: ['hires', 4608000], Z3D: ['atmos', 4608000], '3D60': ['atmos_plus', 4608000] };
  const formats = [].concat(Array.isArray(item.audioFormats) ? item.audioFormats : [], Array.isArray(item.newRateFormats) ? item.newRateFormats : [], Array.isArray(item.rateFormats) ? item.rateFormats : []);
  for (const format of formats) {
    const type = typeof format === 'string' ? format.split('|')[0] : str(firstValue(format && format.formatType, format && format.toneFlag));
    const definition = definitions[type];
    if (!definition) continue;
    const size = typeof format === 'string' ? num(format.split('|')[3]) : num(firstValue(format && format.asize, format && format.isize, format && format.size, format && format.androidSize, format && format.iosSize, format && format.fileSize));
    const bitrate = typeof format === 'string' ? num(format.split('|')[2]) : num(firstValue(format && format.bitRate, format && format.bitrate));
    qualities[definition[0]] = Object.assign({ bitrate: bitrate || definition[1] }, size > 0 ? { size } : {});
  }
  return Object.keys(qualities).length ? qualities : Object.fromEntries(manifest.supportedQualities.map(function (quality) { return [quality, {}]; }));
}

function mapTrack(raw) {
  const item = object(raw);
  const contentId = str(firstValue(item.contentId, item.id));
  if (!contentId) return null;
  const title = str(firstValue(item.name, item.title, item.songName));
  if (!title) return null;
  const singers = Array.isArray(item.singers) ? item.singers.map((singer) => str(singer && singer.name)).filter(Boolean) : [];
  const albums = Array.isArray(item.albums) ? item.albums : [];
  const images = Array.isArray(item.imgItems) ? item.imgItems : [];
  const image = images.find((entry) => entry && entry.imgSizeType === '03' && entry.img) || images[images.length - 1];
  return {
    id: contentId,
    type: 'music',
    title,
    artist: singers.join(' / ') || str(item.artist),
    album: str(albums[0] && albums[0].name || item.album) || undefined,
    artwork: str(firstValue(image && image.img, item.img, item.picUrl, item.cover)) || undefined,
    duration: num(firstValue(item.duration, item.sizeDuration)),
    qualities: parseQualities(item),
    providerData: {
      contentId,
      copyrightId: str(item.copyrightId),
      songId: str(item.songId),
      lyricUrl: str(item.lyricUrl || item.lrcUrl),
      mrcUrl: str(firstValue(item.mrcUrl, item.mrcurl)),
      trcUrl: str(firstValue(item.trcUrl, item.trcLyricUrl)),
      mvId: str(firstValue(item.mvId, item.mvid, item.mvCopyrightId))},
    mv: str(firstValue(item.mvId, item.mvid, item.mvCopyrightId)) || undefined};
}

function mapRankTrack(raw) {
  const row = object(raw);
  let song = row;
  if (row.songData) {
    try { song = Object.assign({}, JSON.parse(row.songData)); } catch (_error) { song = row; }
  } else if (row.song) song = object(row.song);
  const mapped = mapTrack(Object.assign({}, song, {
    contentId: firstValue(song.contentId, row.resId, row.contentId),
    name: firstValue(song.name, row.txt, row.title),
    artists: firstValue(song.artists, row.txt2 ? [{ name: row.txt2 }] : undefined),
    album: firstValue(song.album, row.txt3),
    img: firstValue(song.img, row.img),
    duration: firstValue(song.duration, row.duration),
  }));
  return mapped;
}

async function search(request, sdk) {
  const query = str(request.query).trim(), kind = str(request.kind || 'music');
  if (!query) return { items: [], nextCursor: null, total: 0 };
  const flag = kind === 'music' ? 'song' : kind === 'album' ? 'album' : kind === 'artist' ? 'singer' : kind === 'sheet' ? 'songlist' : kind === 'lyric' ? 'lyricSong' : '';
  if (!flag) return { items: [], nextCursor: null, total: 0 };
  return paginate(request, 'search:' + kind + ':' + query + ':' + str(request.sort || 'relevance') + ':mg:2026-11-28:public', async function (page) {
    const searchSwitch = { song: 0, album: 0, singer: 0, tagSong: 0, mvSong: 0, songlist: 0, bestShow: 0, lyricSong: 0 };
    searchSwitch[flag] = 1;
    const response = await httpRequest(sdk, buildUrl('https://pd.musicapp.migu.cn', '/MIGUM2.0/v1.0/content/search_all.do', { ua: 'Android_migu', version: '5.0.1', text: query, pageNo: page, pageSize: 100, searchSwitch: JSON.stringify(searchSwitch) }));
    const body = object(response.body), resultKey = kind === 'album' ? 'albumResultData' : kind === 'artist' ? 'singerResultData' : kind === 'sheet' ? 'songListResultData' : kind === 'lyric' ? 'lyricResultData' : 'songResultData', result = object(body[resultKey]);
    let rows = Array.isArray(result.result) ? result.result : [];
    if (kind === 'lyric') rows = rows.reduce(function (all, row) { return all.concat(Array.isArray(row) ? row : [row]); }, []);
    const items = rows.map(function (raw) { if (kind === 'album') return mapAlbum(raw); if (kind === 'artist') return mapArtist(raw); if (kind === 'sheet') return mapSheet(raw); const wrapper = object(raw.objectInfo || raw), song = object(wrapper.songInfo || wrapper.fullSong || wrapper.musicInfo || wrapper), track = mapTrack(song); if (track && wrapper.lyric) track.providerData.lyric = str(wrapper.lyric); return track; }).filter(Boolean);
    const total = num(result.totalCount);
    return { items, total: total || undefined, isEnd: total ? page * 100 >= total : rows.length < 100 };
  });
}

async function entitiesGet(request, sdk) {
  const entity = request.entity || {};
  if (entity.title && entity.providerData && entity.providerData.contentId) return entity;
  const contentId = str(entity.id || entity.providerData && entity.providerData.contentId);
  if (!contentId) return null;
  const response = await httpRequest(sdk, buildUrl('https://c.musicapp.migu.cn', '/MIGUM2.0/v2.0/content/listen-url', {
    netType: '00', resourceType: '2', toneFlag: 'PQ', contentId,
    copyrightId: str(entity.providerData && entity.providerData.copyrightId)}));
  const item = object(object(response.body).data).songItem;
  return item ? mapTrack(Object.assign({}, item, { contentId, name: firstValue(item.name, entity.title), singers: item.singers || [{ name: entity.artist }] })) : entity;
}

async function collectionsGet(request, sdk) {
  const entity = request && request.entity;
  if (!entity) return null;
  const type = str(entity.type || entity.kind), id = str(entity.id);
  if (type === 'sheet') {
    const body = object((await httpRequest(sdk, buildUrl('https://app.c.nf.migu.cn', '/MIGUM3.0/resource/playlist/v2.0', { playlistId: id, pageNo: 1, pageSize: 1 }), { headers: headers({ channel: '014X031', Referer: 'https://music.migu.cn/' }) })).body), data = object(body.data || body);
    return { id, type: 'sheet', kind: 'sheet', title: str(firstValue(data.title, data.name, data.playListName)) || entity.title || '未命名歌单', artist: str(firstValue(data.ownerName, data.userName, data.createUserName)) || undefined, artwork: str(firstValue(data.imgItem && data.imgItem.img, data.originalImgUrl, data.musicListPicUrl, data.img)) || undefined, description: str(data.summary || data.intro) || undefined, worksNum: num(firstValue(data.musicNum, data.songCount, data.contentCount)) || undefined, playCount: num(firstValue(data.playNum, data.playCount)) || undefined, providerData: { sheetId: id } };
  }
  if (type === 'album') {
    const body = object((await httpRequest(sdk, buildUrl('https://app.c.nf.migu.cn', '/MIGUM2.0/v1.0/content/queryAlbum', { albumId: id }), { headers: headers({ Referer: 'https://m.music.migu.cn/' }) })).body), data = object(body.data || body);
    return mapAlbum(data);
  }
  if (type === 'artist') {
    const body = object((await httpRequest(sdk, buildUrl('https://app.c.nf.migu.cn', '/MIGUM2.0/v1.0/content/querySinger', { singerId: id }), { headers: headers({ Referer: 'https://m.music.migu.cn/' }) })).body), data = object(body.data || body);
    return mapArtist(data);
  }
  if (type === 'chart') {
    const items = await rankDefinitions(sdk);
    return items.find(function (item) { return item.id === id; }) || entity;
  }
  return null;
}
function mapAlbum(raw) {
  const item = object(raw), id = str(firstValue(item.id, item.albumId));
  if (!id) return null;
  const images = Array.isArray(item.imgItems) ? item.imgItems : [];
  return { id, type: 'album', kind: 'album', title: str(firstValue(item.name, item.title)), artist: str(Array.isArray(item.singers) ? item.singers.map(function (row) { return row.name; }).join(' / ') : item.singer), artwork: str(firstValue(images[0] && images[0].img, item.img, item.albumPic)), worksNum: num(firstValue(item.songNum, item.songCount, item.fullSongTotal)), providerData: { albumId: id } };
}
function mapArtist(raw) {
  const item = object(raw), id = str(item.id);
  if (!id) return null;
  const name = str(firstValue(item.name, item.title));
  return { id, type: 'artist', kind: 'artist', title: name, name, artwork: str(firstValue(item.singerPicUrl && item.singerPicUrl[0] && item.singerPicUrl[0].img, item.img)), worksNum: num(firstValue(item.songCount, item.songNum, item.musicNum)), providerData: { artistId: id } };
}
function mapSheet(raw) {
  const item = object(raw), id = str(firstValue(item.id, item.playListId));
  if (!id) return null;
  return { id, type: 'sheet', kind: 'sheet', title: str(firstValue(item.name, item.title, item.playListName)), artist: str(firstValue(item.userName, item.ownerName, item.createUserName)), artwork: str(firstValue(item.musicListPicUrl, item.img, item.image)), description: str(item.intro || item.summary), worksNum: num(firstValue(item.musicNum, item.songCount, item.contentCount)), playCount: num(firstValue(item.playNum, item.playCount)) || undefined, providerData: { sheetId: id } };
}
function decodePageCursor(cursor, key, capability) {
  if (cursor == null) return { key, page: 1, offset: 0, cap: capability };
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('mgp1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(5)));
    if (!state || state.key !== key || state.cap !== capability || state.source !== '2026-11-28' || state.account !== 'public' || !Number.isSafeInteger(state.page) || state.page < 1 || !Number.isSafeInteger(state.offset) || state.offset < 0) throw new Error();
    return state;
  } catch (_error) { throw makeError('temporary_unavailable', '咪咕分页游标无效，请从第一页重试'); }
}
function encodePageCursor(key, page, offset, capability) { return 'mgp1:' + encodeURIComponent(JSON.stringify({ key, page, offset, cap: capability, source: '2026-11-28', account: 'public' })); }
async function paginate(request, key, fetchPage, capability) {
  const state = decodePageCursor(request && request.cursor, key, capability || key.split(':')[0]), limit = pageLimit(request), page = await fetchPage(state.page);
  const rows = Array.isArray(page.items) ? page.items : [], items = rows.slice(state.offset, state.offset + limit), nextOffset = state.offset + items.length;
  let nextCursor = null;
  if (nextOffset < rows.length) nextCursor = encodePageCursor(key, state.page, nextOffset, state.cap);
  else if (page.isEnd === false) { if (!items.length) throw makeError('temporary_unavailable', '咪咕上游分页未前进'); nextCursor = encodePageCursor(key, state.page + 1, 0, state.cap); }
  const result = { items, nextCursor };
  if (Number.isSafeInteger(page.total) && page.total >= 0) result.total = page.total;
  return result;
}
async function collectionsMembers(request, sdk) {
  const entity = request && request.entity || {}, data = object(entity.providerData), type = str(entity.type || entity.kind), id = str(entity.id), kind = str(request.kind || 'music');
  const result = await paginate(request, 'collection:' + type + ':' + id + ':' + kind, async function (page) {
    if (type === 'album') {
      const response = await httpRequest(sdk, buildUrl('https://app.c.nf.migu.cn', '/MIGUM2.0/v1.0/content/queryAlbumSong', { albumId: id, pageNo: page, pageSize: 100 }), { headers: headers({ channel: '014X031', Referer: 'https://music.migu.cn/' }) }), rows = Array.isArray(object(object(response.body).data).songList) ? object(response.body.data).songList : [];
      return { items: rows.map(function (row) { return mapTrack(object(row).song || row); }).filter(Boolean), isEnd: rows.length < 100};
    }
    if (type === 'artist' && kind !== 'album') {
      const response = await httpRequest(sdk, buildUrl('https://app.c.nf.migu.cn', '/bmw/singer/song/v1.0', { pageNo: page, singerId: id, type: 1 }), { headers: headers({ channel: '0146921', Referer: 'https://music.migu.cn/' }) }), groups = Array.isArray(object(object(response.body).data).contents) ? object(response.body.data).contents : [], rows = [];
      for (const group of groups) for (const row of Array.isArray(group.contents) ? group.contents : []) if (row && row.resId) { const song = object(row.songItem || row); song.contentId = str(song.contentId || row.resId); song.songId = str(song.songId || row.resId); song.name = str(song.name || row.txt); song.title = str(song.title || row.txt); if (!song.artists && !song.artist) song.artists = [{ name: entity.artist || entity.name }]; rows.push(song); }
      return { items: rows.map(mapTrack).filter(Boolean), isEnd: rows.length === 0};
    }
    if (type === 'artist' && kind === 'album') {
      const searchSwitch = JSON.stringify({ song: 0, album: 1, singer: 0, tagSong: 0, mvSong: 0, songlist: 0, bestShow: 0 }), response = await httpRequest(sdk, buildUrl('https://pd.musicapp.migu.cn', '/MIGUM2.0/v1.0/content/search_all.do', { ua: 'Android_migu', version: '5.0.1', text: str(entity.name || entity.artist), pageNo: page, pageSize: 100, searchSwitch })), result = object(object(response.body).albumResultData), rows = Array.isArray(result.result) ? result.result : [];
      return { items: rows.map(mapAlbum).filter(function (row) { return row && str(row.artist).indexOf(str(entity.name || entity.artist)) >= 0; }), isEnd: rows.length < 100, total: num(result.totalCount) || undefined };
    }
    if (type === 'sheet') {
      const response = await httpRequest(sdk, buildUrl('https://app.c.nf.migu.cn', '/MIGUM2.0/v1.0/user/queryMusicListSongs.do', { musicListId: id, pageNo: page, pageSize: 100 }), { headers: headers({ Referer: 'https://m.music.migu.cn/' }) }), body = object(response.body), rows = Array.isArray(body.list) ? body.list : [];
      return { items: rows.map(mapTrack).filter(Boolean), isEnd: rows.length < 100, total: num(body.totalCount) || undefined };
    }
    if (type === 'chart') {
      const response = await httpRequest(sdk, buildUrl('https://app.c.nf.migu.cn', '/pc/bmw/rank/rank-info/v1.0', { rankId: id, pageSize: 100, pageNum: page }), { headers: headers({ channel: '014X031', Referer: 'https://music.migu.cn/' }) }), data = object(object(response.body).data), rows = Array.isArray(data.contents) ? data.contents : Array.isArray(data.contentItemList) ? data.contentItemList : Array.isArray(data.songList) ? data.songList : [];
      return { items: rows.map(mapRankTrack).filter(Boolean), isEnd: rows.length < 100 };
    }
    throw makeError('track_unavailable', '咪咕不支持的集合类型');
  });
  result.entity = entity;
  return result;
}
const MIGU_RANK_DEFS = [['27186466','热歌榜'],['27553319','新歌榜'],['83048887','全网热歌榜'],['83049014','抖音热歌榜'],['83048867','免费热歌榜'],['83049056','收藏人气榜'],['76557745','会员臻爱榜'],['83176390','国风热歌榜'],['27553408','尖叫原创榜'],['75959118','音乐风向榜'],['76557036','彩铃分贝榜'],['23189800','港台榜'],['23189399','内地榜'],['19190036','欧美榜']];
async function rankDefinitions(sdk) {
  const response = await httpRequest(sdk, 'https://app.c.nf.migu.cn/pc/bmw/rank/rank-index/v1.0', { headers: headers({ channel: '014X031', Referer: 'https://music.migu.cn/' }) });
  const groups = Array.isArray(object(object(response.body).data).contents) ? object(response.body.data).contents : [], items = [];
  for (const group of groups) for (const row of Array.isArray(group.contents) ? group.contents : []) {
    const id = str(row.rankId);
    if (id) items.push({ id, type: 'chart', kind: 'chart', title: str(row.rankName || row.title) || id, artwork: str(row.imageUrl || row.img) || undefined, description: str(row.intro || row.subtitle) || undefined, group: str(group.style || group.title) || undefined, providerData: {} });
  }
  if (items.length) return items;
  return MIGU_RANK_DEFS.map(function (row) { return { id: row[0], type: 'chart', kind: 'chart', title: row[1], providerData: {} }; });
}
async function discoveryCharts(request, sdk) {
  return paginate(request, 'charts', async function () {
    let items;
    try { items = await rankDefinitions(sdk); } catch (_error) { items = MIGU_RANK_DEFS.map(function (row) { return { id: row[0], type: 'chart', kind: 'chart', title: row[1], providerData: {} }; }); }
    return { items, isEnd: true };
  });
}
async function discoveryPlaylistTags(request, sdk) {
  return paginate(request, 'playlist-tags', async function () {
    const response = await httpRequest(sdk, 'https://app.c.nf.migu.cn/pc/v1.0/template/musiclistplaza-taglist/release', { headers: headers({ Referer: 'https://m.music.migu.cn/' }) }), rawGroups = object(response.body).data, groups = Array.isArray(rawGroups) ? rawGroups : [], items = [];
    for (const group of groups) for (const row of Array.isArray(group.content) ? group.content : []) items.push({ id: str(firstValue(row.texts && row.texts[1], row.tagId)), title: str(firstValue(row.texts && row.texts[0], row.tagName, row.name)), group: str(group.header && group.header.title || group.name) });
    return { items, isEnd: true};
  });
}
function mapPlazaSheet(row) {
  const item = object(row), action = str(firstValue(item.actionUrl, item.action, item.url));
  const id = str(firstValue(item.playListId, item.playlistId, item.resId, item.id, item.logEvent && item.logEvent.contentId, /[?&]id=(\d+)/.exec(action) && /[?&]id=(\d+)/.exec(action)[1]));
  if (!id) return null;
  return { id, type: 'sheet', kind: 'sheet', title: str(firstValue(item.title, item.name, item.txt, item.logEvent && item.logEvent.contentName)) || '未命名歌单', artist: str(firstValue(item.creator, item.subTitle, item.txt2)), artwork: str(firstValue(item.imageUrl, item.img, item.pic)) || undefined, description: str(firstValue(item.description, item.intro, item.txt2)) || undefined, providerData: { sheetId: id } };
}
async function discoveryPlaylists(request, sdk) {
  const tag = str(request.tag && request.tag.id || request.tag || '');
  return paginate(request, 'playlists:' + tag, async function (page) {
    const url = tag ? buildUrl('https://app.c.nf.migu.cn', '/MIGUM3.0/v1.0/template/musiclistplaza-listbytag/release', { pageNumber: page, templateVersion: 2, tagId: tag }) : buildUrl('https://app.c.nf.migu.cn', '/pc/bmw/page-data/playlist-square-recommend/v1.0', { templateVersion: 2, pageNo: page });
    const response = await httpRequest(sdk, url, { headers: headers({ Referer: 'https://m.music.migu.cn/' }) }), data = object(object(response.body).data), rows = [];
    function walk(value) {
      if (Array.isArray(value)) { for (const item of value) walk(item); return; }
      const item = object(value);
      if (item.resType === '2021' || item.playListId || item.playlistId || /song-list-info\?id=\d+/.test(str(item.actionUrl || item.action))) {
        const sheet = mapPlazaSheet(item);
        if (sheet) rows.push(sheet);
      }
      for (const key of ['contents', 'contentItemList', 'itemList']) if (item[key]) walk(item[key]);
    }
    walk(data.contents || data.contentItemList || data);
    return { items: rows, isEnd: rows.length < 30 };
  });
}
async function discoveryHotSearch(request, sdk) {
  return paginate(request, 'hot-search', async function () {
    const response = await httpRequest(sdk, 'https://jadeite.migu.cn/music_search/v3/search/hotword'), groups = object(object(response.body).data).hotwords, rows = Array.isArray(groups) && groups[0] && Array.isArray(groups[0].hotwordList) ? groups[0].hotwordList : [], items = rows.filter(function (row) { return row.resourceType === 'song'; }).map(function (row) { return str(row.word); }).filter(Boolean);
    return { items: Array.from(new Set(items)).slice(0, 30), isEnd: true, total: Math.min(items.length, 30) };
  });
}
const MV_TYPE_QUALITY = { PQ: '480p', HQ: '720p', SQ: '1080p', UHD: '4k' };
const MV_QUALITY_HEIGHT = { '480p': 480, '720p': 720, '1080p': 1080, '4k': 2160 };
const MV_HOSTS = ['https://freevod.nf.migu.cn', 'https://freetyst.nf.migu.cn'];
function miguMvQuality(formatType) { return MV_TYPE_QUALITY[str(formatType).toUpperCase()] || ''; }
function miguMvUrls(path) {
  const value = str(path);
  if (!value) return [];
  if (/^\/\//.test(value)) return ['https:' + value];
  if (/^https?:\/\//i.test(value)) return [value.replace(/^http:\/\/freevod\.nf\.migu\.cn(?::8080)?/i, 'https://freevod.nf.migu.cn')];
  return MV_HOSTS.map(function (host) { return host + value; });
}
async function mediaVideo(request, sdk) {
  const entity = request && request.entity || {}, data = object(entity.providerData), id = str(firstValue(data.mvId, entity.mv, entity.mvId));
  if (!id) return null;
  const response = await httpRequest(sdk, buildUrl('https://c.musicapp.migu.cn', '/MIGUM2.0/v1.0/content/resourceinfo.do', { resourceType: 'D', resourceId: id }), { headers: headers({ Referer: 'https://m.music.migu.cn/' }) }), resources = Array.isArray(object(response.body).resource) ? object(response.body).resource : [], resource = resources[0], formats = Array.isArray(resource && resource.rateFormats) ? resource.rateFormats : [];
  const available = formats.map(function (row) { return { row: row, quality: miguMvQuality(row.formatType || row.ft) }; }).filter(function (item) { return item.quality && str(item.row.url); }).sort(function (a, b) { return MV_QUALITY_HEIGHT[a.quality] - MV_QUALITY_HEIGHT[b.quality]; });
  if (!available.length) return null;
  const quality = str(request.quality || '1080p').toLowerCase(), target = parseInt(quality, 10) || 1080;
  const selected = available.find(function (item) { return item.quality === quality; }) || available.filter(function (item) { return MV_QUALITY_HEIGHT[item.quality] <= target; }).pop() || available[available.length - 1];
  const urls = miguMvUrls(selected.row.url);
  if (!urls.length) return null;
  const dims = MV_QUALITY_HEIGHT[selected.quality] || 0;
  return { url: urls[0], headers: headers({ Referer: 'https://m.music.migu.cn/' }), videoQuality: selected.quality, actualQuality: selected.quality, mimeType: 'video/mp4', width: dims ? Math.round(dims * 16 / 9) : undefined, height: dims || undefined, size: num(selected.row.size) || undefined, backupUrls: urls.length > 1 ? urls.slice(1) : undefined, availableVideoQualities: available.map(function (item) { const h = MV_QUALITY_HEIGHT[item.quality] || 0; return { key: item.quality, label: item.quality, width: h ? Math.round(h * 16 / 9) : undefined, height: h || undefined, size: num(item.row.size) || undefined, mimeType: 'video/mp4' }; }) };
}
async function commentsList(request, sdk) {
  const entity = request && request.entity || {}, data = object(entity.providerData), copyrightId = str(data.copyrightId || entity.copyrightId), resourceId = str(data.songId || (str(entity.id) !== copyrightId ? entity.id : ''));
  return paginate(request, 'comments:' + str(entity.id) + ':' + str(request.sort || 'hot'), async function (page) {
    let id = resourceId;
    if (!id && copyrightId) { const response = await httpRequest(sdk, buildUrl('https://c.musicapp.migu.cn', '/MIGUM2.0/v1.0/content/resourceinfo.do', { resourceType: 2, copyrightId }), { headers: headers({ Referer: 'https://m.music.migu.cn/' }) }); const resources = Array.isArray(object(response.body).resource) ? object(response.body).resource : []; id = str(resources[0] && resources[0].songId); }
    if (!/^[1-9]\d*$/.test(id)) throw makeError('track_unavailable', '咪咕未找到评论身份');
    const hot = str(request.sort || 'hot') !== 'latest', response = await httpRequest(sdk, buildUrl('https://u.musicapp.migu.cn', '/MIGUM3.0/user/comment/stack/v1.0', { resourceId: id, resourceType: 2, pageSize: 20, hotCommentStart: (page - 1) * 20, platformType: 1, commentId: '0', queryType: hot ? 2 : 1 }), { headers: headers({ Referer: 'https://m.music.migu.cn/' }) }), body = object(response.body), data = object(body.data), rows = hot ? data.hotComments : data.comments;
    if (str(body.code) !== '000000' || !Array.isArray(rows)) throw makeError('temporary_unavailable', '咪咕评论请求失败');
    const items = rows.map(function (row) { return { id: str(row.commentId), nickName: str(row.user && row.user.nickName), avatar: str(row.user && (row.user.middleIcon || row.user.bigIcon || row.user.smallIcon)), comment: str(row.commentInfo), like: num(row.opNumItem && row.opNumItem.thumbNum), createAt: Date.parse(str(row.commentTime).replace(' ', 'T') + '+08:00') || null, replies: (Array.isArray(row.replyComments) ? row.replyComments : []).map(function (reply) { return { id: str(reply.replyId), nickName: str(reply.user && reply.user.nickName), avatar: str(reply.user && (reply.user.middleIcon || reply.user.bigIcon || reply.user.smallIcon)), comment: str(reply.replyInfo), like: num(reply.opNumItem && reply.opNumItem.thumbNum), createAt: Date.parse(str(reply.replyTime).replace(' ', 'T') + '+08:00') || null }; }) }; });
    const total = num(hot ? data.cfgHotCount : data.commentNums);
    return { items, isEnd: rows.length < 20 || (total ? page * 20 >= total : false), total: total || undefined };
  });
}

function requestedQuality(value) {
  if (value === undefined || value === null || value === '') return '128k';
  const quality = str(value).toLowerCase();
  if (quality === 'mgg') return 'mgg';
  if (quality === '128k' || quality === 'standard' || quality === 'low') return '128k';
  if (quality === '320k' || quality === 'high' || quality === 'highest') return '320k';
  if (quality === 'flac' || quality === 'lossless' || quality === 'super') return 'flac';
  if (quality === 'flac24bit' || quality === 'zq24') return 'flac24bit';
  if (quality === 'hires' || quality === 'zq32') return 'hires';
  if (quality === 'master') return 'master';
  if (quality === 'atmos' || quality === 'z3d') return 'atmos';
  if (quality === 'atmos_plus' || quality === '3d60') return 'atmos_plus';
  throw makeError('quality_unavailable', '咪咕 provider 仅支持 mgg/128k/320k/flac/flac24bit/hires/atmos/atmos_plus');
}

function bytesFromHex(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]+$/i.test(value) || value.length % 2 !== 0) return null;
  const output = new Uint8Array(value.length / 2);
  for (let i = 0; i < output.length; i++) output[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return output;
}

async function probeMedia(sdk, url) {
  const response = await sdk.http.request({
    url, method: 'GET', headers: Object.assign(headers('https://m.music.migu.cn/'), { Range: 'bytes=0-63', Accept: '*/*' }),
    timeoutMs: 10000, responseType: 'bytes'});
  const bytes = bytesFromHex(response.body);
  const flacBits = bytes && bytes.length >= 42 ? (((bytes[20] & 1) << 4) | (bytes[21] >> 4)) : 0;
  const range = /\/\s*(\d+)\s*$/.exec(str(response.headers && response.headers['content-range']));
  const total = range ? num(range[1]) : (response.status === 200 ? num(response.headers && response.headers['content-length']) : 0);
  return {
    total,
    isFlac: !!(bytes && bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43),
    isMp3: !!(bytes && ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0))),
    flacBits: flacBits + 1,
    flacSampleRate: bytes && bytes.length >= 42 ? ((bytes[18] << 12) | (bytes[19] << 4) | (bytes[20] >> 4)) : 0};
}

function swapSqDir(url) {
  return String(url)
    .replace(/%E6%A0%87%E6%B8%85%E9%AB%98%E6%B8%85/gi, '%E4%B8%8B%E8%BD%BD')
    .split('标清高清').join('下载');
}

function deriveUrl(base, quality) {
  if (quality === 'mgg' || quality === '128k') return base;
  if (quality === '320k') return base.replace('MP3_128_16_Stero', 'MP3_320_16_Stero');
  const token = quality === 'flac24bit' ? 'flac_24bit' : 'flac';
  return swapSqDir(base).replace(/MP3_128_16_Stero/i, token).replace(/\.mp3(\?|$)/i, '.flac$1');
}

async function validateMedia(sdk, url, quality, expectedDuration, source) {
  const probe = await probeMedia(sdk, url);
  if (quality === 'flac' || quality === 'flac24bit') {
    if (!probe.isFlac) throw makeError('quality_unavailable', source + ' FLAC 魔数不符合');
    if (quality === 'flac24bit' && probe.flacBits !== 24) throw makeError('quality_unavailable', source + ' STREAMINFO 位深不是 24bit');
  } else if (quality === 'mgg') {
    if (!probe.isMp3) throw makeError('quality_unavailable', source + ' mgg 格式不符合');
  } else if (!probe.isMp3 || probe.isFlac) {
    throw makeError('quality_unavailable', source + ' 有损档格式不符合');
  }
  const duration = expectedDuration;
  const size = probe.total;
  if (duration > 0 && size > 0 && quality === '320k' && (size * 8 / duration) < 200000) throw makeError('quality_unavailable', source + ' 320k 媒体体积符合低档');
  return { url, headers: headers('https://m.music.migu.cn/'), quality, actualQuality: quality, size: size || undefined, duration, source };
}

async function resolveMigu(sdk, entity, quality, expectedDuration) {
  if (quality === 'hires' || quality === 'master' || quality === 'atmos' || quality === 'atmos_plus') {
    throw makeError('quality_unavailable', '咪咕 v2.0 派生链不交付 ' + quality + '，转酷我加密兜底');
  }
  const data = object(entity.providerData);
  const contentId = str(firstValue(data.contentId, entity.id));
  if (!contentId) throw makeError('track_unavailable', '咪咕条目缺少 contentId');
  const response = await httpRequest(sdk, buildUrl('https://c.musicapp.migu.cn', '/MIGUM2.0/v2.0/content/listen-url', {
    netType: '00', resourceType: '2', toneFlag: 'PQ', contentId,
    copyrightId: str(data.copyrightId), songId: str(data.songId)}), { headers: headers('https://m.music.migu.cn/') });
  const body = object(response.body);
  const result = object(body.data);
  if (str(body.code) !== '000000' || !/^https?:\/\//.test(str(result.url))) throw makeError('track_unavailable', '咪咕 v2.0 未返回基链');
  return validateMedia(sdk, deriveUrl(str(result.url), quality), quality, expectedDuration, 'migu-v2.0');
}

function normalizedTitle(value) {
  const text = str(value);
  return typeof text.normalize === 'function' ? text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '') : text.toLowerCase().replace(/\s+/g, '');
}

function artistSet(value) {
  return str(value).split(/\s*(?:\/|\||、|&|;|,|，|；)\s*/).map(normalizedTitle).filter(Boolean);
}

function sameTrack(entity, candidate) {
  if (normalizedTitle(entity.title) !== normalizedTitle(candidate.title)) return false;
  const left = artistSet(entity.artist);
  const right = artistSet(candidate.artist);
  if (!left.some((artist) => right.includes(artist))) return false;
  const expected = num(entity.duration);
  const actual = num(candidate.duration);
  return expected > 0 && actual > 0 && Math.abs(expected - actual) <= expected * 0.1;
}

async function resolveKuwo(sdk, entity, quality, expectedDuration) {
  const encrypted = quality === 'flac24bit' || quality === 'hires' || quality === 'master' || quality === 'atmos' || quality === 'atmos_plus';
  const query = str(entity.title) + (entity.artist ? ' ' + str(entity.artist) : '');
  const searchResponse = await httpRequest(sdk, buildUrl('https://search.kuwo.cn', '/r.s', {
    all: query, ft: 'music', itemset: 'web', pn: 0, rn: 30, rformat: 'json', encoding: 'utf8', pcjson: 1,
    searchapi: 2, newver: 2, strategy: 2012, mobi: 1, vipver: 1, cluster: 0, issubtitle: 1, correct: 1,
    spPrivilege: 0, p2p: 1, notrace: 0, vermerge: 1}), { headers: headers('https://www.kuwo.cn/') });
  const rows = object(searchResponse.body).abslist || [];
  let rid = '';
  for (const row of rows) {
    if (sameTrack(entity, { title: firstValue(row.NAME, row.SONGNAME, row.name), artist: firstValue(row.ARTIST, row.artist), duration: num(firstValue(row.DURATION, row.duration)) })) {
      rid = str(firstValue(row.MUSICRID, row.RID, row.rid)).replace(/^MUSIC_/, '');
      if (rid) break;
    }
  }
  if (!rid) throw makeError('track_unavailable', '酷我没有严格匹配的同曲');
  const br = encrypted ? (quality === 'flac24bit' || quality === 'hires' ? '4000kflac' : '20900kmflac') : quality === 'flac' ? '2000kflac' : quality === '320k' ? '320kmp3' : '128kmp3';
  const response = await httpRequest(sdk, buildUrl('https://nmobi.kuwo.cn', '/mobi.s', {
    f: 'web', type: 'convert_url_with_sign', br, rid,
    user: 0, android_id: 0, prod: 'kwplayerhd_ar_4.3.0.8', corp: 'kuwo', vipver: '4.3.0.8',
    source: 'kwplayerhd_ar_4.3.0.8_tianbao_T1A_qirui.apk', notrace: 0, sig: 0,
    priority: 'bitrate', loginUid: 0, network: 'WIFI', loginSid: 0, mode: 'down'}), { headers: headers('https://www.kuwo.cn/') });
  const body = object(response.body);
  const data = object(body.data);
  if (num(body.code) !== 200 || !/^https?:\/\//.test(str(data.url))) throw makeError('track_unavailable', '酷我未返回可用直链');
  if (encrypted) {
    const ekey = extractQmcEkey(str(data.ekey));
    if (str(data.format).toLowerCase() !== 'mflac' || !ekey || ekey.length !== 704) throw makeError('quality_unavailable', '酷我加密档 ekey 未能解出宿主可消费的 704 字符 QQ ekey');
    const duration = num(data.duration);
    if (duration > 0 && duration < 60) throw makeError('track_unavailable', '酷我返回试听片段');
    return { url: str(data.url).replace(/^http:\/\//i, 'https://'), ekey, format: 'mflac', quality, actualQuality: quality, bitrate: num(data.bitrate) * 1000, duration: duration || undefined, source: 'kuwo' };
  }
  return validateMedia(sdk, str(data.url).replace(/^http:\/\//i, 'https://'), quality, expectedDuration, 'kuwo');
}

async function mediaResolve(request, sdk) {
  const entity = request.entity || {};
  const quality = requestedQuality(request.quality);
  const expectedDuration = num(entity.duration);
  try {
    return await resolveMigu(sdk, entity, quality, expectedDuration);
  } catch (error) {
    if (error && ['rate_limited', 'authentication_required', 'permission_denied'].includes(error.code)) throw error;
    if (error.code === 'quality_unavailable' && quality === 'flac24bit') throw error;
    return resolveKuwo(sdk, entity, quality, expectedDuration);
  }
}

const MRC_DELTA = 2654435769n;
const MRC_KEY = [27303562373562475n, 18014862372307051n, 22799692160172081n, 34058940340699235n, 30962724186095721n, 27303523720101991n, 27303523720101998n, 31244139033526382n, 28992395054481524n];
const MRC_MAX = 9223372036854775807n;
const MRC_MIN = -9223372036854775808n;

function mrcToLong(value) {
  const num = typeof value === 'string' ? BigInt('0x' + value) : value;
  if (num > MRC_MAX) return mrcToLong(num - (1n << 64n));
  if (num < MRC_MIN) return mrcToLong(num + (1n << 64n));
  return num;
}

function mrcLongBytes(value) {
  const bytes = new Uint8Array(8);
  for (let i = 0; i < 8; i++) { bytes[i] = Number(value & 0xffn); value >>= 8n; }
  return bytes;
}

function mrcTeaDecrypt(words, key) {
  const length = BigInt(words.length);
  if (!words.length) return words;
  let v = words[0], sum = mrcToLong((6n + 52n / length) * MRC_DELTA);
  while (sum !== 0n) {
    const delta = sum, e = mrcToLong(3n & mrcToLong(delta >> 2n));
    for (let i = length - 1n; i >= 0n; i--) {
      if (i > 0n) {
        const prev = words[i - 1n];
        v = mrcToLong(words[i] - (mrcToLong(mrcToLong(v ^ delta) + mrcToLong(prev ^ key[mrcToLong(mrcToLong(3n & i) ^ e)])) ^ mrcToLong(mrcToLong(prev >> 5n) ^ mrcToLong(v << 2n)) + mrcToLong(mrcToLong(v >> 3n) ^ mrcToLong(prev << 4n))));
        words[i] = v;
      } else {
        const last = words[length - 1n];
        v = mrcToLong(words[0] - (mrcToLong(mrcToLong(key[mrcToLong(mrcToLong(3n & i) ^ e)] ^ last) + mrcToLong(v ^ delta)) ^ mrcToLong(mrcToLong(last >> 5n) ^ mrcToLong(v << 2n)) + mrcToLong(mrcToLong(v >> 3n) ^ mrcToLong(last << 4n))));
        words[0] = v;
      }
    }
    sum = mrcToLong(sum - MRC_DELTA);
  }
  return words;
}

function decryptMrc(sdk, content) {
  try {
    const text = str(content).trim();
    if (text.length < 32 || text.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(text)) return null;
    const words = [];
    for (let i = 0; i < text.length; i += 16) words.push(mrcToLong(text.slice(i, i + 16)));
    const plain = mrcTeaDecrypt(words, MRC_KEY);
    let out = '';
    for (const word of plain) out += sdk.bytes.decode(Array.from(mrcLongBytes(word)).map((b) => b.toString(16).padStart(2, '0')).join(''), 'utf-16le');
    return out || null;
  } catch (_error) { return null; }
}

function mrcStamp(ms) {
  const mm = String(Math.floor(ms / 60000)).padStart(2, '0');
  const ss = String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  return '[' + mm + ':' + ss + '.' + String(ms % 1000) + ']';
}

function parseMrc(content) {
  const lines = str(content).split(/\r?\n/), lyric = [];
  for (const line of lines) {
    if (/^\[(?:ti|ar|al|by|offset):/i.test(line.trim())) { lyric.push(line.trim()); continue; }
    const match = /^\s*\[(\d+),\d+\](.*)$/.exec(line);
    if (!match) continue;
    const start = Number(match[1]), words = match[2];
    const plain = words.replace(/\((\d+),(\d+)\)/g, '');
    if (!plain.trim()) continue;
    const timed = words.replace(/([^(]+)\((\d+),(\d+)\)/g, function (_all, text, offset, duration) {
      return text + '(' + (start + Number(offset)) + ',' + duration + ')';
    });
    lyric.push(mrcStamp(start) + (timed !== plain ? timed : plain));
  }
  return lyric.length ? lyric.join('\n') : null;
}

async function miguLyricMeta(sdk, contentId) {
  if (!contentId) return {};
  try {
    const body = object((await httpRequest(sdk, buildUrl('https://c.musicapp.migu.cn', '/MIGUM3.0/resource/song/by-contentids/v2.0', { contentId }), { headers: headers({ Referer: 'https://music.migu.cn/' }) })).body);
    const it = object(Array.isArray(body.data) ? body.data[0] : body.data);
    return { mrcUrl: str(firstValue(it.mrcUrl, it.mrcurl)), trcUrl: str(firstValue(it.trcUrl, it.trcLyricUrl)), lyricUrl: str(firstValue(it.lrcUrl, it.lyricUrl)) };
  } catch (_error) { return {}; }
}
async function lyricsGet(request, sdk) {
  const entity = request.entity || {};
  const data = object(entity.providerData);
  const contentId = str(firstValue(data.contentId, entity.id));
  let mrcUrl = str(firstValue(data.mrcUrl, data.mrcurl));
  let trcUrl = str(firstValue(data.trcUrl, data.trcLyricUrl));
  if (!mrcUrl || !trcUrl) {
    const meta = await miguLyricMeta(sdk, contentId);
    mrcUrl = mrcUrl || meta.mrcUrl;
    trcUrl = trcUrl || meta.trcUrl;
  }
  let translation = '';
  if (trcUrl) {
    try {
      const trc = str((await httpRequest(sdk, trcUrl, { responseType: 'text', headers: headers('https://music.migu.cn/') })).body);
      if (/^\[[0-9]/.test(trc)) translation = trc;
    } catch (_error) { /* 翻译可选 */ }
  }
  if (mrcUrl) {
    try {
      const response = await httpRequest(sdk, mrcUrl, { responseType: 'text', headers: headers({ Referer: 'https://app.c.nf.migu.cn/', 'User-Agent': 'Mozilla/5.0 (Linux; Android 5.1.1; Nexus 6)' }) });
      const parsed = parseMrc(decryptMrc(sdk, response.body));
      if (parsed) return Object.assign({ rawLrc: parsed }, translation ? { translation } : {});
    } catch (_error) {}
  }
  const url = str(firstValue(data.lyricUrl, data.lrcUrl)) || str((await miguLyricMeta(sdk, contentId)).lyricUrl);
  if (!url) return null;
  const response = await httpRequest(sdk, url, { responseType: 'text', headers: headers('https://music.migu.cn/') });
  const text = str(response.body);
  return text ? Object.assign({ rawLrc: text }, translation ? { translation } : {}) : null;
}

async function linksResolve(request, sdk) {
  const text = str(request.url).trim();
  const song = text.match(/(?:contentId=|song\/)(\d+)/i);
  if (song) return { id: song[1], kind: 'music', type: 'music', providerData: { contentId: song[1] } };
  const sheet = text.match(/(?:music\.migu\.cn\/v3\/(?:my|music)\/playlist\/|h5\.nf\.migu\.cn\/app\/v4\/p\/share\/playlist\/index\.html\?[^#\s]*\bid=)(\d+)/i);
  if (sheet) return { id: sheet[1], kind: 'sheet', type: 'sheet', providerData: { sheetId: sheet[1] } };
  const shortLink = text.match(/https?:\/\/c\.migu\.cn\/[^\s"'<>]+/i);
  if (shortLink) {
    const response = await sdk.http.request({ url: shortLink[0], method: 'GET', headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', host: 'c.migu.cn' }, timeoutMs: TIMEOUT, responseType: 'text', maxRedirects: 0 });
    if (response.status < 300 || response.status >= 400) return null;
    const headers = response.headers || {};
    const locationEntry = Object.keys(headers).find(function (key) { return key.toLowerCase() === 'location'; });
    const location = str(locationEntry && headers[locationEntry]);
    const redirected = location.match(/[?&]id=(\d+)(?:[&#]|$)/) || location.match(/\/playlist\/(\d+)(?:[/?#]|$)/);
    if (redirected) return { id: redirected[1], kind: 'sheet', type: 'sheet', providerData: { sheetId: redirected[1] } };
    return null;
  }
  if (/^\d+$/.test(text)) return { id: text, kind: 'sheet', type: 'sheet', providerData: { sheetId: text } };
  return null;
}

async function linksShare(request, sdk) {
  const entity = request.entity || {};
  const id = str(entity.id || entity.providerData && entity.providerData.contentId);
  return id ? 'https://music.migu.cn/v3/music/song/' + id : null;
}

function mediaPrepare(request) {
  const entity = request && request.entity;
  if (!entity || entity.id === undefined || entity.id === '') throw Object.assign(new Error('条目缺少实体 ID'), { code: 'track_unavailable' });
  return { providerId: PROVIDER_ID, sourceId: SOURCE_ID, entity: entity, quality: requestedQuality(request && request.quality) };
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
  _test: { resolveKuwo, decryptMrc, parseMrc, mapRankTrack }};
