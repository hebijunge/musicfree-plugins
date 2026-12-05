// @baka-provider 2
'use strict';

const PROVIDER_ID = 'org.hebijunge.kugou';
const SOURCE_ID = 'kugou.v1';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
const TIMEOUT = 12000;

const manifest = {
  apiVersion: 2,
  kind: 'provider',
  id: PROVIDER_ID,
  sourceId: SOURCE_ID,
  name: '酷狗音乐',
  author: 'hebijunge',
  version: '1.3.14',
  description: '酷狗音乐搜索、歌单、榜单、热搜、每日推荐、MV、歌词、评论与第三方整曲播放 provider。',
  capabilities: ['search', 'entities.get', 'collections.get', 'collections.members', 'discovery.charts', 'discovery.chartTags', 'discovery.playlistTags', 'discovery.playlists', 'discovery.hotSearch', 'discovery.daily', 'media.prepare', 'media.resolve', 'media.video', 'lyrics.get', 'comments.list', 'recognition.identify', 'links.resolve', 'links.share'],
  supportedSearchType: ['music', 'album', 'artist', 'sheet', 'lyric'],  supportedQualities: ['128k', '320k', 'flac', 'flac24bit', 'hires', 'atmos', 'master'],
  supportedVideoQualities: ['270p', '720p', '1080p', '4k'],
  primaryKey: ['id', 'hash', 'album_id', 'album_audio_id'],
  userVariables: [
    { key: 'kg_user_id', name: '酷狗连接码', hint: '在 https://mc.vsaa.cn/connect 登录后，将 kg_ 开头的连接码填入此处，用于个人每日推荐。', defaultValue: '' },
    { key: 'kugouCookie', name: '酷狗 Cookie（可选）', hint: '登录酷狗网页后复制完整 Cookie，用于会员 MV 高档；不填按匿名档。', defaultValue: '' }],
  hints: {
    'media.resolve': [
      '播放走酷我同曲接力；低档与 flac 失败后依次试网易云同曲、animemusic 兜底，高档（flac24bit/hires/master/atmos）走酷我加密 mflac + 宿主可解 ekey。',
      'animemusic 对高档实际返回低码率 mp3，仅作最后兜底；flac24bit 必须通过 24bit 与有效位深守卫，不虚标。',
      'atmos 档酷我兜底为母带流，非真实全景声。']}};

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

function headers(referer = 'https://www.kugou.com/') {
  return { 'User-Agent': UA, Referer: referer };
}

async function httpRequest(sdk, url, options) {
  const response = await sdk.http.request(Object.assign({
    url: String(url), method: 'GET', headers: headers(), timeoutMs: TIMEOUT, responseType: 'json'}, options || {}));
  if (response.status < 200 || response.status >= 300) {
    const code = response.status === 401 ? 'authentication_required' : response.status === 403 ? 'permission_denied' : response.status === 429 ? 'rate_limited' : 'temporary_unavailable';
    throw Object.assign(new Error('酷狗请求失败：HTTP ' + response.status), { code });
  }
  return response;
}

async function postJson(sdk, url, payload, referer) {
  return httpRequest(sdk, url, {
    method: 'POST',
    headers: Object.assign(headers(referer), { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload)});
}

function pageLimit(request) {
  return Math.max(1, Math.min(100, Math.trunc(Number(request.limit) || 30)));
}

function decodeCursor(cursor, query, kind) {
  if (cursor == null) return 1;
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('kg1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(4)));
    if (state.q !== query || state.k !== kind || !Number.isSafeInteger(state.page) || state.page < 1) throw new Error();
    return state.page;
  } catch (_error) {
    throw new Error('无效的酷狗分页游标');
  }
}

function encodeCursor(query, kind, page) {
  return 'kg1:' + encodeURIComponent(JSON.stringify({ q: query, k: kind, page }));
}

function parseQualities(item) {
  const qualities = {};
  const rows = [
    ['128k', firstValue(item.FileSize, item.filesize_128), 128000, firstValue(item.FileHash, item.hash_128)],
    ['320k', firstValue(item.HQFileSize, item.filesize_320), 320000, firstValue(item.HQFileHash, item.hash_320)],
    ['flac', firstValue(item.SQFileSize, item.filesize_flac), 1411000, firstValue(item.SQFileHash, item.hash_flac)],
  ];
  for (const row of rows) {
    const size = num(row[1]);
    if (size > 0) qualities[row[0]] = Object.assign({ size, bitrate: row[2] }, row[3] ? { hash: str(row[3]) } : {});
  }
  return Object.keys(qualities).length ? qualities : Object.fromEntries(manifest.supportedQualities.map(function (quality) { return [quality, {}]; }));
}

// 榜单/歌单/歌手上游只给 hash 不给 size；用 get_res_privilege 按 hash 批量补真实大小与档位 hash。
// 只补 manifest 已声明的 128k/320k/flac，不扩大档位承诺；补全失败保留原条目不抛错。
const BATCH_QUALITY_MAP = { '128': '128k', '320': '320k', flac: 'flac', high: 'hires', viper_clear: 'master', viper_atmos: 'atmos', dolby: 'dolby', viper_tape: 'tape' };
const BATCH_BITRATE = { '128k': 128000, '320k': 320000, flac: 1411000, hires: 2304000, master: 2304000, atmos: 1411000, dolby: 640000, tape: 1411000 };
async function fetchBatchQualities(sdk, hashes) {
  const unique = Array.from(new Set(hashes.map((hash) => str(hash).toUpperCase()).filter((hash) => /^[A-F0-9]{32}$/.test(hash))));
  const details = {};
  for (let offset = 0; offset < unique.length; offset += 20) {
    const group = unique.slice(offset, offset + 20);
    try {
      const url = 'https://gateway.kugou.com/goodsmstore/v1/get_res_privilege?appid=1005&clientver=20049&clienttime=' + Date.now() + '&mid=NeZha';
      const response = await postJson(sdk, url, {
        behavior: 'play', clientver: '20049',
        resource: group.map((hash) => ({ id: 0, type: 'audio', hash })),
        area_code: '1', quality: '128',
        qualities: ['128', '320', 'flac', 'high', 'dolby', 'viper_atmos', 'viper_tape', 'viper_clear'],
      }, 'https://www.kugou.com/');
      const body = object(response.body);
      if (num(body.error_code) !== 0 || !Array.isArray(body.data)) continue;
      for (const song of body.data) {
        const hash = str(object(song).hash).toUpperCase();
        if (group.indexOf(hash) < 0) continue;
        const qualities = {};
        for (const goods of Array.isArray(object(song).relate_goods) ? object(song).relate_goods : []) {
          const key = BATCH_QUALITY_MAP[str(object(goods).quality).toLowerCase()];
          const size = num(object(object(goods).info).filesize);
          if (!key || !size) continue;
          qualities[key] = Object.assign({ size, bitrate: BATCH_BITRATE[key] }, str(object(goods).hash) ? { hash: str(object(goods).hash) } : {});
        }
        if (Object.keys(qualities).length) details[hash] = qualities;
      }
    } catch (_error) { /* 补全失败保留原条目 */ }
  }
  return details;
}

async function enrichQualities(sdk, items) {
  if (!Array.isArray(items) || !items.length) return items;
  const need = items.filter((item) => item && item.type === 'music' && /^[A-F0-9]{32}$/.test(str(item.id).toUpperCase())
    && !['128k', '320k', 'flac'].some((key) => num(item.qualities && item.qualities[key] && item.qualities[key].size) > 0));
  if (!need.length) return items;
  const details = await fetchBatchQualities(sdk, need.map((item) => item.id));
  return items.map(function (item) {
    const filled = details[str(item.id).toUpperCase()];
    if (!filled) return item;
    return Object.assign({}, item, { qualities: Object.assign({}, item.qualities, filled) });
  });
}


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
function kgCommentImages(value) {
  if (typeof value === 'string' && value.trim().charAt(0) === '[') {
    try { return commentImages(JSON.parse(value)); } catch (_error) { return []; }
  }
  return commentImages(value);
}

function mapTrack(raw) {
  const item = object(raw);
  const hash = str(firstValue(item.FileHash, item.hash, item.Hash));
  if (!hash) return null;
  const title = str(firstValue(item.SongName, item.OriSongName, item.title)).replace(/<[^>]+>/g, '');
  if (!title) return null;
  return {
    id: hash,
    type: 'music',
    title,
    artist: str(firstValue(item.SingerName, item.artist)),
    album: str(firstValue(item.AlbumName, item.album)) || undefined,
    artwork: kgCover(firstValue(item.Image, item.cover, item.img, item.imgurl, item.AlbumImage, item.album_sizable_cover, item.trans_param && item.trans_param.union_cover)) || undefined,
    duration: num(firstValue(item.Duration, item.duration)),
    qualities: parseQualities(item),
    providerData: {
      hash,
      hash320: str(firstValue(item.HQFileHash, item.hash320)),
      hashSq: str(firstValue(item.SQFileHash, item.hashSq)),
      mixsongid: str(firstValue(item.Audioid, item.MixSongID, item.mixsongid)),
      mvHash: str(firstValue(item.MvHash, item.MVHash, item.mvhash, item.mvHash))}};
}

async function search(request, sdk) {
  const query = str(request.query).trim(), kind = str(request.kind || 'music');
  if (!query) {
    decodeCursor(request.cursor, query, kind);
    return { items: [], nextCursor: null, total: 0 };
  }
  if (kind === 'lyric') return lyricSearch(request, sdk, query);
  if (!['music', 'album', 'artist', 'sheet'].includes(kind)) throw new Error('酷狗未实现该搜索类型');
  return paginate(request, 'search:' + kind + ':' + query + ':' + str(request.sort || 'relevance') + ':kg:2026-11-28:public', async function (page) {
    const limit = 100;
    if (kind === 'music') {
      const response = await httpRequest(sdk, buildUrl('https://songsearch.kugou.com', '/song_search_v2', { keyword: query, page, pagesize: limit, userid: 0, clientver: '', platform: 'WebFilter', filter: 2, iscorrection: 1, privilege_filter: 0, area_code: 1 }));
      const body = object(response.body);
      if (body.status !== undefined && body.status !== 1) throw makeError('temporary_unavailable', '酷狗搜索被风控');
      const data = object(body.data), rows = [], seen = new Set();
      for (const group of Array.isArray(data.lists) ? data.lists : []) for (const raw of [group].concat(Array.isArray(group.Grp) ? group.Grp : [])) { const mapped = mapTrack(raw); if (mapped && !seen.has(mapped.id)) { seen.add(mapped.id); rows.push(mapped); } }
      const total = num(data.total);
      await kgFillMissingImages(sdk, rows);
      return { items: rows, total: total || undefined, isEnd: total ? page * 100 >= total : rows.length < 100 };
    }
    let rows, total;
    if (kind === 'sheet') {
      const body = object((await httpRequest(sdk, buildUrl('https://msearchretry.kugou.com', '/api/v3/search/special', { format: 'json', keyword: query, page, pagesize: limit, showtype: 10, filter: 0, version: 7910, sver: 2 }))).body);
      const data = object(body.data); rows = Array.isArray(data.info) ? data.info : []; total = num(data.total);
    } else {
      const base = kind === 'artist' ? 'http://mobilecdn.kugou.com' : 'http://mobilecdn.kugou.com';
      const endpoint = kind === 'album' ? 'album' : 'singer';
      const body = object((await httpRequest(sdk, buildUrl(base, '/api/v3/search/' + endpoint, { format: 'json', keyword: query, page, pagesize: limit, plat: 0, area_code: 1 }))).body);
      const data = body.data; rows = Array.isArray(data) ? data : Array.isArray(data && data.lists) ? data.lists : Array.isArray(data && data.info) ? data.info : []; total = num(data && data.total);
    }
    const items = rows.map(function (raw) { return kind === 'album' ? mapAlbum(raw) : kind === 'artist' ? mapArtist(raw) : mapSheet(raw); }).filter(Boolean);
    if (kind === 'artist') await Promise.all(items.map(function (item) { return kgFillArtistImage(sdk, item); }));
    return { items, total: total || undefined, isEnd: total ? page * 100 >= total : rows.length < 100 };
  });
}

async function lyricSearch(request, sdk, query) {
  return paginate(request, 'search:lyric:' + query + ':kg:2026-12-01:public', async function (page) {
    const response = await httpRequest(sdk, buildUrl('https://songsearch.kugou.com', '/song_search_v2', {
      keyword: query, page, pagesize: 100, userid: 0, clientver: '', platform: 'WebFilter',
      filter: 2, iscorrection: 1, privilege_filter: 0, area_code: 1,
    }), { headers: headers('https://www.kugou.com/') });
    const body = object(response.body);
    if (body.status !== undefined && body.status !== 1) throw makeError('temporary_unavailable', '酷狗歌词搜索被风控');
    const data = object(body.data), rows = [];
    for (const group of Array.isArray(data.lists) ? data.lists : []) {
      for (const raw of [group].concat(Array.isArray(group.Grp) ? group.Grp : [])) {
        const mapped = mapTrack(raw);
        if (mapped) rows.push(mapped);
      }
    }
    // 只返回候选曲目，歌词下载推迟到 lyrics.get（用实体 hash 换 accesskey），避免逐首下载拖慢与歌词文本过滤造成的空结果。
    const items = rows.map(function (track) { return Object.assign({}, track, { rawLrc: '' }); });
    return { items, isEnd: rows.length < 100, total: num(data.total) || undefined };
  });
}


async function entitiesGet(request, sdk) {
  const entity = request.entity || {};
  if (entity.title && entity.providerData && entity.providerData.hash && Object.values(entity.qualities || {}).some((item) => num(item && item.size) > 0)) return entity;
  const hash = str(entity.id || entity.providerData && entity.providerData.hash);
  if (!hash) return null;
  const response = await httpRequest(sdk, buildUrl('https://www.kugou.com', '/yy/index.php', { r: 'song/get', hash }));
  const data = object(object(response.body).data || object(response.body));
  return mapTrack({
    FileHash: hash,
    SongName: firstValue(data.songname, data.name, entity.title),
    SingerName: firstValue(data.singername, data.artist, entity.artist),
    AlbumName: firstValue(data.albumname, data.album, entity.album),
    Duration: firstValue(data.duration, entity.duration),
    Image: firstValue(data.imgUrl, data.cover, entity.artwork),
    FileSize: firstValue(data.filesize, data.FileSize, data.file_size),
    HQFileSize: firstValue(data.hqfilesize, data.HQFileSize, data.hq_file_size),
    SQFileSize: firstValue(data.sqfilesize, data.SQFileSize, data.sq_file_size),
    HQFileHash: firstValue(data.hqhash, data.HQFileHash, data.hash320),
    SQFileHash: firstValue(data.sqhash, data.SQFileHash, data.hashSq)});
}

function requestedQuality(value) {
  if (value === undefined || value === null || value === '') return '128k';
  const quality = str(value).toLowerCase();
  if (quality === '128k' || quality === 'standard' || quality === 'low') return '128k';
  if (quality === '320k' || quality === 'high' || quality === 'highest') return '320k';
  if (quality === 'flac' || quality === 'lossless' || quality === 'super') return 'flac';
  if (quality === 'flac24bit' || quality === 'hires') return quality === 'hires' ? 'hires' : 'flac24bit';
  if (quality === 'master' || quality === 'atmos') return quality;
  throw makeError('quality_unavailable', '酷狗 provider 仅支持 128k/320k/flac/flac24bit/hires/atmos/master');
}

function bitrateBps(value) {
  const raw = num(value);
  return raw > 0 && raw <= 1000 ? raw * 1000 : raw;
}

function bytesFromHex(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]+$/i.test(value) || value.length % 2 !== 0) return null;
  const output = new Uint8Array(value.length / 2);
  for (let i = 0; i < output.length; i++) output[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return output;
}

async function probeMedia(sdk, url) {
  const response = await sdk.http.request({
    url, method: 'GET', headers: Object.assign(headers(), { Range: 'bytes=0-63', Accept: '*/*' }),
    timeoutMs: 10000, responseType: 'bytes'});
  const bytes = bytesFromHex(response.body);
  const range = /\/\s*(\d+)\s*$/.exec(str(response.headers && response.headers['content-range']));
  const total = range ? num(range[1]) : (response.status === 200 ? num(response.headers && response.headers['content-length']) : 0);
  const isFlac = !!(bytes && bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43);
  const sampleRate = isFlac && bytes.length >= 22 ? ((bytes[18] << 12) | (bytes[19] << 4) | (bytes[20] >> 4)) : 0;
  const channels = isFlac && bytes.length >= 22 ? (((bytes[20] >> 1) & 7) + 1) : 0;
  const bitsPerSample = isFlac && bytes.length >= 22 ? ((((bytes[20] & 1) << 4) | (bytes[21] >> 4)) + 1) : 0;
  return {
    total,
    isFlac,
    isMp3: !!(bytes && ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0))),
    sampleRate,
    channels,
    bitsPerSample};
}

function effectiveBitThreshold(rate) { return rate <= 48000 ? 16.5 : rate <= 96000 ? 14 : 12; }
async function validateCandidate(sdk, raw, quality, expectedDuration, source) {
  const data = object(raw);
  const url = str(firstValue(data.url, data.playUrl, data.play_url));
  if (!/^https?:\/\//.test(url)) throw makeError('track_unavailable', source + ' 未返回可用直链');
  const probe = await probeMedia(sdk, url);
  const format = str(data.format).toLowerCase();
  let actualQuality = str(firstValue(data.quality, data.actualQuality)).toLowerCase();
  if (!actualQuality) actualQuality = format === 'flac' ? 'flac' : (bitrateBps(firstValue(data.br, data.bitrate)) >= 320000 ? '320k' : '128k');
  if (actualQuality === '192k') throw makeError('quality_unavailable', source + ' 返回未确认的 192k');
  const duration = num(firstValue(data.duration, data.time)) || expectedDuration;
  const size = num(firstValue(data.size, data.Size)) || probe.total;
  if (duration > 0 && duration < 60) throw makeError('track_unavailable', source + ' 返回试听片段');
  if (expectedDuration > 0 && duration > 0 && Math.abs(duration - expectedDuration) > expectedDuration * 0.1) throw makeError('track_unavailable', source + ' 时长与目标曲目不符');
  const kbps = size > 0 && duration > 0 ? size * 8 / duration / 1000 : 0;
  if (quality === 'flac24bit') {
    if (actualQuality !== 'flac24bit' || format === 'mp3' || !probe.isFlac || probe.bitsPerSample < 24) throw makeError('quality_unavailable', source + ' FLAC24bit 格式或位深不符合');
    const effectiveBits = probe.sampleRate && probe.channels ? kbps * 1000 / (probe.sampleRate * probe.channels) : 0;
    if (!kbps || effectiveBits < effectiveBitThreshold(probe.sampleRate)) throw makeError('quality_unavailable', source + ' FLAC24bit 有效位深不足');
  } else if (quality === 'flac') {
    if (actualQuality !== 'flac' || format === 'mp3' || !probe.isFlac || probe.bitsPerSample < 16 || kbps < 500) throw makeError('quality_unavailable', source + ' FLAC 格式、位深或码率不符合');
  } else {
    if (actualQuality === 'flac' || probe.isFlac || !probe.isMp3) throw makeError('quality_unavailable', source + ' 有损档格式不符合');
    if (quality === '320k' && (actualQuality !== '320k' || kbps < 250 || kbps > 390)) throw makeError('quality_unavailable', source + ' 将 320k 请求降档或码率不符');
    if (quality === '128k' && (kbps < 100 || kbps > 175)) throw makeError('quality_unavailable', source + ' 128k 码率不符');
  }
  return { url: url.replace(/^http:\/\//i, 'https://'), headers: headers(), quality: actualQuality, actualQuality, size: size || undefined, duration, source };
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
  const query = str(entity.title) + (entity.artist ? ' ' + str(entity.artist) : '');
  const searchResponse = await httpRequest(sdk, buildUrl('https://search.kuwo.cn', '/r.s', {
    all: query, ft: 'music', itemset: 'web', pn: 0, rn: 30, rformat: 'json', encoding: 'utf8', pcjson: 1,
    searchapi: 2, newver: 2, strategy: 2012, mobi: 1, vipver: 1, cluster: 0, issubtitle: 1, correct: 1,
    spPrivilege: 0, p2p: 1, notrace: 0, vermerge: 1}), { headers: headers('https://www.kuwo.cn/') });
  const rows = object(searchResponse.body).abslist || [];
  let rid = '';
  for (const row of rows) {
    const candidate = {
      title: firstValue(row.NAME, row.SONGNAME, row.name),
      artist: firstValue(row.ARTIST, row.artist),
      duration: num(firstValue(row.DURATION, row.duration))};
    if (sameTrack(entity, candidate)) {
      rid = str(firstValue(row.MUSICRID, row.RID, row.rid)).replace(/^MUSIC_/, '');
      if (rid) break;
    }
  }
  if (!rid) throw makeError('track_unavailable', '酷我没有严格匹配的同曲');
  const encrypted = quality === 'flac24bit' || quality === 'hires' || quality === 'master' || quality === 'atmos';
  const br = encrypted ? (quality === 'flac24bit' || quality === 'hires' ? '4000kflac' : '20900kmflac') : quality === 'flac' ? '2000kflac' : quality === '320k' ? '320kmp3' : '128kmp3';
  const response = await httpRequest(sdk, buildUrl('https://nmobi.kuwo.cn', '/mobi.s', {
    f: 'web', type: 'convert_url_with_sign', br, rid,
    user: 0, android_id: 0, prod: 'kwplayerhd_ar_4.3.0.8', corp: 'kuwo', vipver: '4.3.0.8',
    source: 'kwplayerhd_ar_4.3.0.8_tianbao_T1A_qirui.apk', notrace: 0, sig: 0,
    priority: 'bitrate', loginUid: 0, network: 'WIFI', loginSid: 0, mode: 'down'}), { headers: headers('https://www.kuwo.cn/') });
  const body = object(response.body), data = object(body.data);
  if (num(body.code) !== 200 || !/^https?:\/\//.test(str(data.url))) throw makeError('track_unavailable', '酷我未返回可用直链');
  if (encrypted) {
    const ekey = extractQmcEkey(str(data.ekey));
    if (str(data.format).toLowerCase() !== 'mflac' || !ekey || ekey.length !== 704) throw makeError('quality_unavailable', '酷我加密档 ekey 未能解出宿主可消费的 704 字符 QQ ekey');
    const duration = num(data.duration);
    if (duration > 0 && duration < 60) throw makeError('track_unavailable', '酷我返回试听片段');
    return { url: str(data.url).replace(/^http:\/\//i, 'https://'), ekey, format: 'mflac', quality, actualQuality: quality, bitrate: num(data.bitrate) * 1000, duration: duration || undefined, source: 'kuwo' };
  }
  return validateCandidate(sdk, body.data, quality, expectedDuration, 'kuwo');
}

async function resolveNeteaseFallback(sdk, entity, quality, expectedDuration) {
  const query = str(entity.title) + (entity.artist ? ' ' + str(entity.artist) : '');
  const searchResponse = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/search/get', {
    s: query, type: 1, limit: 20, offset: 0}));
  const rows = object(object(searchResponse.body).result).songs || [];
  let id = '';
  for (const row of rows) {
    const artists = Array.isArray(row.artists) ? row.artists.map((artist) => str(artist && artist.name)).join(' / ') : str(row.artist);
    const candidate = { title: str(row.name), artist: artists, duration: Math.round(num(row.duration) / 1000) };
    if (sameTrack(entity, candidate)) {
      id = str(row.id);
      if (id) break;
    }
  }
  if (!id) throw makeError('track_unavailable', '网易云没有严格匹配的同曲');
  const response = await postJson(sdk, 'https://c.wwwweb.top/music/url', {
    source: 'wy', musicId: id, quality}, 'https://music.163.com/');
  return validateCandidate(sdk, response.body, quality, expectedDuration, 'netease-ikun');
}

async function resolveAnimemusic(sdk, entity, quality, expectedDuration) {
  const data = object(entity.providerData), hash = str(firstValue(data.hash, entity.id));
  if (!hash) throw makeError('track_unavailable', '缺少酷狗 hash');
  const response = await postJson(sdk, 'https://animemusic.bzxhkj.com/v1/index.php/music/url?key=', {
    source: 'kg', musicId: hash, quality,
  }, 'https://www.kugou.com/');
  const body = object(response.body);
  return validateCandidate(sdk, {
    url: body.url,
    format: quality === 'flac' || quality === 'flac24bit' ? 'flac' : 'mp3',
    quality,
    duration: expectedDuration,
  }, quality, expectedDuration, 'animemusic');
}

async function mediaResolve(request, sdk) {
  const entity = request.entity || {};
  const quality = requestedQuality(request.quality);
  const expectedDuration = num(entity.duration);
  const encrypted = quality === 'flac24bit' || quality === 'hires' || quality === 'master' || quality === 'atmos';
  const chain = encrypted ? [
    () => resolveKuwo(sdk, entity, quality, expectedDuration),
    () => resolveAnimemusic(sdk, entity, quality, expectedDuration),
  ] : [
    () => resolveKuwo(sdk, entity, quality, expectedDuration),
    () => resolveNeteaseFallback(sdk, entity, quality, expectedDuration),
    () => resolveAnimemusic(sdk, entity, quality, expectedDuration),
  ];
  const errors = [];
  for (const run of chain) {
    try {
      return await run();
    } catch (error) {
      if (error && ['rate_limited', 'authentication_required', 'permission_denied'].includes(error.code)) throw error;
      errors.push(str(error.message || error));
    }
  }
  throw makeError('track_unavailable', '酷狗第三方链全部失败：' + errors.join('；'));
}

// 纯数字酷狗码：t.kugou.com/command 解码出歌单 info（含 global_collection_id）
async function decodeKugouCode(sdk, code) {
  const body = JSON.stringify({ appid: 1001, clientver: 9020, mid: '21511157a05844bd085308bc76ef3343', clienttime: 640612895, key: '36164c4015e704673c588ee202b9ecb8', data: str(code) });
  const response = await httpRequest(sdk, 'http://t.kugou.com/command/', { method: 'POST', headers: Object.assign(headers('https://m.kugou.com/'), { 'Content-Type': 'application/json' }), body });
  const payload = object(response.body);
  const info = object(object(payload.data).info);
  if (num(payload.status) !== 1 || !str(firstValue(info.name, info.list_name, info.list_create_name))) throw makeError('track_unavailable', '酷狗歌单码解析失败，请检查码是否正确');
  return info;
}
async function linksResolve(request, sdk) {
  const value = str(request.url).trim();
  const gcid = value.match(/\b(gcid_[a-z0-9]+)\b/i);
  if (gcid) {
    const decoded = await decodeGcid(sdk, gcid[1]);
    let info = decoded.info;
    if (!str(firstValue(info.name, info.list_name, info.list_create_name))) {
      try { info = object((await fetchGcidPage(sdk, decoded.globalCollectionId, 0)).info); } catch (_error) { /* 标题补全失败不影响解析 */ }
    }
    return { id: gcid[1], kind: 'sheet', type: 'sheet', title: str(firstValue(info.name, info.list_create_name, info.list_name)), artwork: /^https?:/i.test(str(firstValue(info.img_size, info.pic, info.img))) ? kgCover(firstValue(info.img_size, info.pic, info.img)) : undefined,
      providerData: { gcid: gcid[1], globalCollectionId: decoded.globalCollectionId } };
  }
  // 纯数字酷狗码（不含 URL / gcid）：官方同样支持
  if (/^\d+$/.test(value)) {
    const info = await decodeKugouCode(sdk, value);
    const globalId = str(firstValue(info.global_collection_id, info.copy_gcid));
    const id = globalId || str(firstValue(info.listid, info.id));
    return { id, kind: 'sheet', type: 'sheet', title: str(firstValue(info.name, info.list_name, info.list_create_name)), artwork: /^https?:/i.test(str(firstValue(info.img_size, info.img))) ? kgCover(firstValue(info.img_size, info.img)) : undefined,
      providerData: Object.assign({ specialid: str(firstValue(info.listid, info.id)) }, globalId ? { globalCollectionId: globalId } : {}) };
  }
  // [v1.3.11] 酷狗概念版/AppLite 分享：global_specialid=collection_3_{uid}_x_x
  // 直接走既有 gcid 全量通道（链接里常带 specialid=0，不能先被 sheet 正则吞掉）。
  const collection = value.match(/[?&]global_specialid=(collection_\d+_\d+_\d+_\d+)/i) || value.match(/(collection_\d+_\d+_\d+_\d+)/);
  if (collection) {
    const globalId = collection[1];
    let info = {};
    try { info = object((await fetchGcidPage(sdk, globalId, 0)).info); } catch (_error) { /* 标题补全失败不影响解析 */ }
    return { id: globalId, kind: 'sheet', type: 'sheet',
      title: str(firstValue(info.name, info.list_create_name, info.list_name)),
      artwork: /^https?:/i.test(str(info.pic)) ? kgCover(info.pic) : undefined,
      providerData: { globalCollectionId: globalId } };
  }
  const song = value.match(/(?:hash=|song\/)([0-9a-f]{20,64})/i);
  if (song) return { id: song[1], kind: 'music', type: 'music', providerData: { hash: song[1] } };
  const album = value.match(/\/yy\/album\/single\/(\d+)\.html|\balbum_id=(\d+)/i);
  if (album) {
    const id = album[1] || album[2];
    return { id, kind: 'album', type: 'album', providerData: { albumId: id } };
  }
  const artist = value.match(/\/singer\/(\d+)\.html|\bsingerid=(\d+)/i);
  if (artist) {
    const id = artist[1] || artist[2];
    return { id, kind: 'artist', type: 'artist', providerData: { artistId: id } };
  }
  const sheet = value.match(/(?:\/yy\/special\/single\/|\/playlist\/id\/)(\d+)|\bspecialid=(\d+)/i);
  if (sheet) {
    const id = sheet[1] || sheet[2];
    return { id, kind: 'sheet', type: 'sheet', providerData: { specialid: id } };
  }
  return null;
}

async function linksShare(request, sdk) {
  const entity = request.entity || {}, type = str(entity.type || entity.kind), data = object(entity.providerData), id = str(entity.id);
  if (!id) return null;
  if (type === 'album') return 'https://www.kugou.com/yy/album/single/' + encodeURIComponent(str(data.albumId || id)) + '.html';
  if (type === 'artist') return 'https://www.kugou.com/singer/' + encodeURIComponent(str(data.artistId || id)) + '.html';
  if (data.gcid || data.globalCollectionId) return entity.title ? entity : null;
  if (type === 'sheet') return 'https://www.kugou.com/yy/special/single/' + encodeURIComponent(str(data.specialid || id)) + '.html';
  const hash = str(data.hash || id);
  return /^[0-9a-f]{20,64}$/i.test(hash) ? 'https://www.kugou.com/song/#hash=' + hash : null;
}

async function collectionsGet(request, sdk) {
  const entity = request && request.entity;
  if (!entity) return null;
  const type = str(entity.type || entity.kind), id = str(entity.id);
  if (object(entity.providerData).gcid || object(entity.providerData).globalCollectionId) {
    const globalId = str(object(entity.providerData).globalCollectionId);
    if (!globalId) return entity;
    const fetched = await fetchGcidPage(sdk, globalId, 0);
    const info = fetched.info;
    return Object.assign({}, entity, {
      title: str(firstValue(info.name, info.list_create_name, entity.title)) || undefined,
      description: str(info.intro) || undefined,
      artwork: /^https?:/i.test(str(info.pic)) ? kgCover(info.pic) : entity.artwork || undefined,
      worksNum: fetched.total || undefined });
  }
  if (type === 'sheet') {
    const body = object((await httpRequest(sdk, buildUrl('http://mobilecdn.kugou.com', '/api/v3/special/info', { version: 9108, specialid: id, plat: 0, area_code: 1 }))).body), info = object(body.data);
    const mapped = mapSheet(info);
    return mapped && mapped.title ? mapped : null;
  }
  if (type === 'album') {
    const body = object((await httpRequest(sdk, buildUrl('http://mobilecdn.kugou.com', '/api/v3/album/song', { version: 9108, albumid: id, page: 1, pagesize: 1, plat: 0, area_code: 1 }))).body), info = object(body.data);
    return str(firstValue(info.albumname, info.album_name, info.name)) ? Object.assign({}, entity, { title: str(firstValue(info.albumname, info.album_name, info.name)) }) : null;
  }
  if (type === 'artist') {
    const body = object((await httpRequest(sdk, buildUrl('http://mobilecdn.kugou.com', '/api/v3/singer/info', { version: 9108, singerid: id, plat: 0, area_code: 1 }))).body), info = object(body.data);
    return str(firstValue(info.singername, info.author_name, info.name)) ? Object.assign({}, entity, { type: 'artist', name: str(firstValue(info.singername, info.author_name, info.name)) }) : null;
  }
  if (type === 'chart') {
    const body = object((await httpRequest(sdk, buildUrl('http://mobilecdnbj.kugou.com', '/api/v3/rank/list', { version: 9108, plat: 0, showtype: 2, parentid: 0, apiver: 6, area_code: 1, withsong: 0, with_res_tag: 0 }))).body), rows = object(body.data).info;
    const row = (Array.isArray(rows) ? rows : []).find(function (item) { return str(item.rankid) === id; });
    return row ? { id, type: 'chart', kind: 'chart', title: str(row.rankname), description: str(row.intro), artwork: kgCover(row.imgurl) || undefined, group: str(row.classify), providerData: {} } : null;
  }
  return null;
}
function mapAlbum(raw) {
  const item = object(raw), id = str(firstValue(item.albumid, item.album_id, item.id));
  if (!id) return null;
  return { id, type: 'album', kind: 'album', title: str(firstValue(item.albumname, item.album_name, item.title)), artist: str(firstValue(item.singer, item.singername, item.artist)), artwork: kgCover(firstValue(item.img, item.imgurl, item.pic)) || undefined, worksNum: num(firstValue(item.songcount, item.song_count)), providerData: { albumId: id } };
}
function mapArtist(raw) {
  const item = object(raw), id = str(firstValue(item.AuthorId, item.author_id, item.singerid, item.id));
  if (!id) return null;
  const name = str(firstValue(item.AuthorName, item.author_name, item.singername, item.name));
  return { id, type: 'artist', kind: 'artist', title: name, name, artwork: kgCover(firstValue(item.Avatar, item.avatar, item.imgurl, item.img)) || undefined, worksNum: num(firstValue(item.AudioCount, item.songcount)), providerData: { artistId: id } };
}
function parsePlayCount(value) {
  const text = str(value).trim();
  if (!text) return 0;
  const match = /^([\d.]+)\s*([万亿]?)/.exec(text);
  if (!match) return 0;
  const n = Number(match[1]);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * (match[2] === '万' ? 10000 : match[2] === '亿' ? 100000000 : 1));
}
function mapSheet(raw) {
  const item = object(raw), id = str(firstValue(item.specialid, item.gid, item.id));
  if (!id) return null;
  const playCount = parsePlayCount(item.total_play_count) || num(firstValue(item.play_count, item.playcount));
  return { id, type: 'sheet', kind: 'sheet', title: str(firstValue(item.specialname, item.title, item.name)), artist: str(firstValue(item.nickname, item.artist)), artwork: kgCover(firstValue(item.imgurl, item.img, item.pic)) || undefined, description: str(item.intro), worksNum: num(firstValue(item.songcount, item.song_count)), playCount: playCount || undefined, providerData: { specialid: id } };
}
function mapMobileTrack(raw) {
  const item = object(raw), filename = str(item.filename), parts = filename.split('-');
  return mapTrack({ FileHash: firstValue(item.hash, item.FileHash), SongName: firstValue(item.songname, item.SongName, parts.length > 1 ? parts.slice(1).join('-').replace(/\.mp3$/i, '') : filename), SingerName: firstValue(item.singername, item.SingerName, parts[0]), AlbumName: firstValue(item.album_name, item.albumname), Duration: firstValue(item.duration, item.Duration), Image: firstValue(item.img, item.imgurl, item.AlbumImage, item.album_sizable_cover, item.trans_param && item.trans_param.union_cover), HQFileHash: firstValue(item.HQFileHash, item['320hash']), SQFileHash: firstValue(item.SQFileHash, item.sqhash), Audioid: firstValue(item.album_audio_id, item.mixsongid), MvHash: firstValue(item.mvhash, item.MvHash) });
}
function decodePageCursor(cursor, key, capability) {
  if (cursor == null) return { key, page: 1, offset: 0, cap: capability };
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('kgp1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(5)));
    if (!state || state.key !== key || state.cap !== capability || state.source !== '2026-11-28' || state.account !== 'public' || !Number.isSafeInteger(state.page) || state.page < 1 || !Number.isSafeInteger(state.offset) || state.offset < 0) throw new Error();
    return state;
  } catch (_error) { throw makeError('temporary_unavailable', '酷狗分页游标无效，请从第一页重试'); }
}
function encodePageCursor(key, page, offset, capability) { return 'kgp1:' + encodeURIComponent(JSON.stringify({ key, page, offset, cap: capability, source: '2026-11-28', account: 'public' })); }
async function paginate(request, key, fetchPage, capability) {
  const state = decodePageCursor(request && request.cursor, key, capability || key.split(':')[0]), limit = pageLimit(request), page = await fetchPage(state.page);
  const rows = Array.isArray(page.items) ? page.items : [], items = rows.slice(state.offset, state.offset + limit), nextOffset = state.offset + items.length;
  let nextCursor = null;
  if (nextOffset < rows.length) nextCursor = encodePageCursor(key, state.page, nextOffset, state.cap);
  else if (page.isEnd === false) { if (!items.length) throw makeError('temporary_unavailable', '酷狗上游分页未前进'); nextCursor = encodePageCursor(key, state.page + 1, 0, state.cap); }
  const result = { items, nextCursor };
  if (Number.isSafeInteger(page.total) && page.total >= 0) result.total = page.total;
  return result;
}
function md5(sdk, value) { return sdk.crypto.hash('md5', sdk.bytes.encode(value)); }
function signatureParams(sdk, params) {
  const list = typeof params === 'string' ? params.split('&') : Object.entries(params).map(function (pair) { return pair[0] + '=' + pair[1]; });
  list.sort();
  const key = 'OIlwieks28dk2k092lksi2UIkp';
  return md5(sdk, key + list.join('') + key);
}
function signatureWithBody(sdk, params, body) {
  const list = params.split('&').sort();
  const key = 'OIlwieks28dk2k092lksi2UIkp';
  return md5(sdk, key + list.join('') + body + key);
}
function recognizeHash(...values) {
  return values.find((value) => typeof value === 'string' && /^[a-f\d]{32}$/i.test(value) && !/^0{32}$/.test(value));
}
function recognizeStr(...values) {
  for (const value of values) if ((typeof value === 'string' || typeof value === 'number') && String(value).trim()) return String(value).trim();
  return '';
}
function recognizeItem(raw) {
  const baseHash = recognizeHash(raw.hash, raw.hash_128, raw.FileHash), highHash = recognizeHash(raw.hash_320, raw['320hash']), lossHash = recognizeHash(raw.hash_flac, raw.sqhash), hiresHash = recognizeHash(raw.hash_high, raw.ResFileHash);
  const id = baseHash || highHash || lossHash || hiresHash;
  if (!id) return null;
  const album = Array.isArray(raw.album) ? raw.album[0] : null;
  const authors = Array.isArray(raw.authors) ? raw.authors.filter((value) => value && typeof value === 'object' && !Array.isArray(value)) : [];
  const singerList = authors.map((value) => ({ id: value.author_id, name: recognizeStr(value.author_name) })).filter((value) => value.name);
  const title = recognizeStr(raw.songname, raw.filename, raw.name), artist = recognizeStr(raw.singername, raw.author_name, raw.singer, singerList.map((value) => value.name).join(', '));
  if (!title) return null;
  const milliseconds = raw.timelength ?? raw.timelength_128;
  const durationValue = Number(milliseconds ?? raw.duration);
  const duration = Number.isFinite(durationValue) && durationValue > 0 ? durationValue / (milliseconds != null ? 1000 : 1) : undefined;
  const artwork = recognizeStr(raw.union_cover, album?.sizable_cover, raw.album_sizable_cover, raw.cover).replace(/^\/\//, 'https://').replace(/^http:\/\//i, 'https://').replace(/\{size\}/g, '400').replace('c1.kgimg.com', 'imge.kugou.com');
  const qualities = {};
  for (const [quality, hash] of [['128k', baseHash], ['320k', highHash], ['flac', lossHash], ['hires', hiresHash]]) if (hash) qualities[quality] = { hash };
  const item = mapTrack({ FileHash: id, SongName: title, SingerName: artist, AlbumName: recognizeStr(album?.albumname, raw.album_name, raw.albumname), Duration: duration, Image: artwork, HQFileHash: highHash, SQFileHash: lossHash, Audioid: raw.audio_id, MixSongID: firstValue(raw.album_audio_id, raw.mixsongid) });
  if (!item) return null;
  item.qualities = qualities;
  item.providerData = Object.assign({}, item.providerData, { hash: id, hash320: highHash || '', hashSq: lossHash || '', mixsongid: str(firstValue(raw.album_audio_id, raw.mixsongid)) });
  const dist = raw.dist == null || raw.dist === '' ? NaN : Number(raw.dist);
  if (Number.isFinite(dist)) item.confidence = Math.max(0, Math.min(1, 1 - dist));
  return item;
}
async function identify(payload, sdk) {
  if (!payload || payload.format !== 's16le' || payload.sampleRate !== 8000 || payload.channels !== 1 || typeof payload.audioBase64 !== 'string' || !payload.audioBase64.length || payload.audioBase64.length > 22369624 || payload.audioBase64.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(payload.audioBase64) || !/^[A-Za-z0-9+/]*={0,2}$/.test(payload.audioBase64)) throw makeError('invalid_request', '识别需要 mono 8000Hz s16le PCM');
  const pcm = sdk.bytes.encode(payload.audioBase64, 'base64');
  if (!pcm.length || pcm.length > 32 * 1024 * 1024 || pcm.length % 4 !== 0) throw makeError('invalid_request', '识别音频数据无效');
  const salt = 'OIlwieks28dk2k092lksi2UIkp', now = Date.now(), clienttime = String(Math.floor(now / 1000));
  const mid = sdk.crypto.hash('md5', sdk.bytes.encode('bakamusic-recognize-device-v1'));
  const params = { area_code: '1', appid: '1005', clienttime, clientver: '20489', dfid: '-', fpid: String(now), include_unpublish: '1', mid, multi_result: '1', useid: '0', uuid: '-' };
  const signed = Object.keys(params).sort().map((key) => key + '=' + params[key]).join('');
  params.signature = sdk.crypto.hash('md5', sdk.bytes.encode(salt + signed) + pcm + sdk.bytes.encode(salt));
  const url = 'https://gateway.kugou.com/fingerprint.service/v1/music_trackid_mulit?' + Object.keys(params).map((key) => encodeURIComponent(key) + '=' + encodeURIComponent(params[key])).join('&');
  const response = await sdk.http.request({ url, method: 'POST', headers: { dfid: '-', clienttime, mid, 'kg-rc': '1', 'kg-thash': '5d816a0', 'kg-rec': '1', 'kg-rf': 'B9EDA08A64250DEFFBCADDEE00F8F25F', 'User-Agent': 'KuGou/11490 (Android)', 'Content-Type': 'application/octet-stream' }, bodyHex: pcm, responseType: 'text', timeoutMs: 25000, maxRedirects: 0 });
  if (response.status < 200 || response.status >= 300) throw makeError(response.status === 429 ? 'rate_limited' : 'temporary_unavailable', '听歌识曲请求失败（' + response.status + '）');
  let body;
  try {
    if (typeof response.body === 'string') { if (response.body.length > 4 * 1024 * 1024) throw new Error(); body = JSON.parse(response.body); }
    else if (response.body && typeof response.body === 'object') body = response.body;
    else throw new Error();
  } catch (_error) { throw makeError('temporary_unavailable', '听歌识曲响应无效'); }
  if (!body || body.status === 0 || (body.error_code != null && Number(body.error_code) !== 0)) throw makeError('temporary_unavailable', '听歌识曲服务拒绝该音频，请重试');
  const rows = Array.isArray(body.data) ? body.data : Array.isArray(body.data && body.data.list) ? body.data.list : [];
  return { candidates: rows.filter((value) => value && typeof value === 'object' && !Array.isArray(value)).map(recognizeItem).filter(Boolean).sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0)) };
}

const GCID_HEADERS = { 'User-Agent': 'Android15-1070-11083-46-0-DiscoveryDRADProtocol-wifi', 'kg-rc': '1', 'kg-thash': '5d816a0', 'kg-rec': '1', 'kg-rf': 'B9EDA08A64250DEFFBCADDEE00F8F25F', Referer: 'https://m.kugou.com/' };
const KG_IMG_SIZE = '800';
function kgCover(value) {
  return str(value).replace(/\{size\}/g, KG_IMG_SIZE)
    .replace(/\/(custom|collection|stdmusic|soft\/collection)\/\d+\//g, '/$1/' + KG_IMG_SIZE + '/');
}
function kgImage(...values) {
  for (const value of values) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) continue;
    return value.trim().replace(/^http:\/\//i, 'https://').replace(/\{size\}/g, KG_IMG_SIZE)
      .replace(/\/(custom|collection|stdmusic|soft\/collection)\/\d+\//g, '/$1/' + KG_IMG_SIZE + '/');
  }
  return '';
}
async function kgImageLookup(sdk, payload) {
  const params = { album_image_type: -3, appid: 1005, author_image_type: '4,5', clientver: 12029, count: 5, data: JSON.stringify(payload), isCdn: 1, publish_time: 1 };
  params.signature = signatureParams(sdk, params);
  const response = await httpRequest(sdk, buildUrl('https://expendablekmrcdn.kugou.com', '/container/v2/image', params), { headers: Object.assign(headers('https://www.kugou.com/'), { 'User-Agent': 'okhttp/5.4.0' }), timeoutMs: 5000 });
  return object(response.body);
}
// 批量补齐缺失封面：按 hash（每批 20）查 album/author 封面，只填缺失项，不覆盖已有。
// 补查失败不得阻断搜索/列表/每日推荐。
async function kgFillMissingImages(sdk, items) {
  const pending = (items || []).filter(function (item) { return !kgImage(item && item.artwork); });
  const byHash = new Map();
  for (const item of pending) {
    const hash = str(item.hash || item.id).toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(hash)) continue;
    if (!byHash.has(hash)) byHash.set(hash, []);
    byHash.get(hash).push(item);
  }
  const hashes = Array.from(byHash.keys());
  for (let offset = 0; offset < hashes.length; offset += 20) {
    const batch = hashes.slice(offset, offset + 20);
    try {
      const body = await kgImageLookup(sdk, batch.map(function (hash) { return { hash }; }));
      if (num(body.status) !== 1 || !Array.isArray(body.data) || body.data.length !== batch.length) continue;
      body.data.forEach(function (row, index) {
        for (const item of byHash.get(batch[index])) {
          const albums = Array.isArray(row && row.album) ? row.album : [];
          const album = item.album_id ? albums.find(function (a) { return str(a && a.album_id) === str(item.album_id); }) : albums[0];
          if (!kgImage(item.artwork)) item.artwork = kgImage(album && album.sizable_cover) || undefined;
          if (Array.isArray(item.singerList) && Array.isArray(row && row.author)) {
            item.singerList = item.singerList.map(function (singer) {
              if (kgImage(singer.avatar)) return singer;
              const author = row.author.find(function (a) { return str(a && a.author_id) === str(singer.id); });
              const avatar = kgImage(author && author.sizable_avatar);
              return avatar ? Object.assign({}, singer, { avatar }) : singer;
            });
          }
        }
      });
    } catch (_error) { /* 封面补查失败不影响列表可用性 */ }
  }
  return items;
}
// 歌手头像补查：search(artist) 等列表无头像时按歌手 ID 查。
async function kgFillArtistImage(sdk, artist) {
  if (!artist || kgImage(artist.avatar) || !/^[1-9]\d*$/.test(str(artist.id))) return artist;
  try {
    const body = await kgImageLookup(sdk, [{ author_id: Number(artist.id) }]);
    if (num(body.status) !== 1 || !Array.isArray(body.data)) return artist;
    const rows = [];
    for (const row of body.data) for (const a of (Array.isArray(row && row.author) ? row.author : [])) rows.push(a);
    const author = rows.find(function (a) { return str(a && a.author_id) === str(artist.id); });
    const avatar = kgImage(author && author.sizable_avatar);
    if (avatar) artist.avatar = avatar;
  } catch (_error) { /* 头像补查失败不影响歌手可用性 */ }
  return artist;
}
// 歌曲列表统一后处理：补音质档位 + 批量补缺失封面
async function enrichMusicList(sdk, items) {
  const withQualities = await enrichQualities(sdk, items);
  return kgFillMissingImages(sdk, withQualities);
}
async function decodeGcid(sdk, gcid) {
  const params = 'dfid=-&appid=1005&mid=0&clientver=20109&clienttime=640612895&uuid=-';
  const body = JSON.stringify({ ret_info: 1, data: [{ id: gcid, id_type: 2 }] });
  const url = 'https://t.kugou.com/v1/songlist/batch_decode?' + params + '&signature=' + signatureWithBody(sdk, params, body);
  const response = await httpRequest(sdk, url, { method: 'POST', headers: Object.assign(headers('https://m.kugou.com/'), { 'Content-Type': 'application/json', 'User-Agent': 'okhttp/5.4.0' }), body });
  const payload = object(response.body), list = Array.isArray(object(payload.data).list) ? object(payload.data).list : [];
  const row = object(list[0]);
  const globalId = str(row.global_collection_id);
  if (Number(payload.status) !== 1 || !/^(?:collection_\d+_\d+_\d+_\d+|\d+)$/.test(globalId)) {
    throw makeError('track_unavailable', '酷狗新版歌单链接解码失败，请检查链接或稍后重试');
  }
  return { globalCollectionId: globalId, info: object(row.info) };
}
async function fetchGcidPage(sdk, globalCollectionId, index) {
  const clienttime = Math.floor(Date.now() / 1000);
  const params = 'area_code=1&appid=1005&begin_idx=' + index + '&clienttime=' + clienttime + '&clientver=20489&extend_fields=abtags,hot_cmt,popularization&global_collection_id=' + globalCollectionId + '&mode=1&pagesize=100&personal_switch=1&plat=1&type=1&uuid=-';
  const response = await httpRequest(sdk, 'https://gateway.kugou.com/pubsongs/v2/get_other_list_file_nofilt?' + params + '&signature=' + signatureParams(sdk, params), { headers: GCID_HEADERS });
  const data = object(object(response.body).data);
  if (!Array.isArray(data.songs)) throw makeError('temporary_unavailable', '酷狗新版歌单分页数据异常');
  return { songs: data.songs, total: num(data.count), info: object(data.list_info) };
}
async function collectionsMembers(request, sdk) {
  const entity = request && request.entity || {}, data = object(entity.providerData), type = str(entity.type || entity.kind), id = str(entity.id), kind = str(request.kind || 'music');
  let metaEntity = null;
  const result = await paginate(request, 'collection:' + type + ':' + id + ':' + kind, async function (page) {
    if (data.gcid || data.globalCollectionId) {
      const globalId = str(data.globalCollectionId);
      if (!globalId) throw makeError('track_unavailable', '酷狗新版歌单缺少全局 ID');
      const fetched = await fetchGcidPage(sdk, globalId, (page - 1) * 100);
      const items = fetched.songs.map(function (song) {
        const raw = object(song), combined = str(raw.name);
        const split = combined.indexOf(' - ');
        return mapMobileTrack(Object.assign({}, raw, {
          songname: str(firstValue(raw.songname, split > 0 ? combined.slice(split + 3) : combined)),
          singername: str(firstValue(raw.singername, split > 0 ? combined.slice(0, split) : '')) }));
      }).filter(Boolean);
      // 上游 count 含屏蔽占位（{fileid,shield} 无 hash/标题，酷狗 app 显示为变灰曲），
      // 且分页按含占位的原始位置推进：count=116 但真实可交付 113。若声明 count，
      // 宿主 importCollection 的 total === 累计 items 校验会失败（Incomplete V2 collection snapshot）。
      // 该 count 不可靠，故 gcid 歌单不声明 total，由宿主按实际遍历结果为准。
      return { items: await enrichMusicList(sdk, items), isEnd: fetched.songs.length < 100 || (fetched.total > 0 && page * 100 >= fetched.total) };
    }
    if (type === 'album') {
      const body = object((await httpRequest(sdk, buildUrl('http://mobilecdn.kugou.com', '/api/v3/album/song', { version: 9108, albumid: id, plat: 0, pagesize: 100, area_code: 1, page, with_res_tag: 0 }))).body), result = object(body.data), rows = Array.isArray(result.info) ? result.info : [];
      return { items: await enrichMusicList(sdk, rows.map(mapMobileTrack).filter(Boolean)), isEnd: page * 100 >= num(result.total) || rows.length < 100, total: num(result.total) || undefined };
    }
    if (type === 'artist') {
      const body = object((await httpRequest(sdk, buildUrl('http://mobilecdn.kugou.com', kind === 'album' ? '/api/v3/singer/album' : '/api/v3/singer/song', { version: 9108, singerid: id, page, pagesize: 100, sorttype: 1, area_code: 1 }))).body), result = object(body.data), rows = Array.isArray(result.info) ? result.info : [];
      const items = rows.map(function (raw) { return kind === 'album' ? mapAlbum(raw) : mapMobileTrack(raw); }).filter(Boolean);
      return { items: kind === 'album' ? items : await enrichMusicList(sdk, items), isEnd: page * 100 >= num(result.total) || rows.length < 100, total: num(result.total) || undefined };
    }
    if (type === 'sheet') {
      const body = object((await httpRequest(sdk, buildUrl('http://mobilecdn.kugou.com', '/api/v3/special/song', { version: 9108, specialid: id, page, pagesize: 100, plat: 0, area_code: 1, with_res_tag: 0 }))).body), result = object(body.data), rows = Array.isArray(result.info) ? result.info : [], total = num(result.total);
      // 详情接口 total 补全实体，避免发现页 worksNum=0 导致宿主显示 0 首（对齐官方 playlistSheetItem）
      if (page === 1 && total) {
        metaEntity = Object.assign({}, entity, { worksNum: total });
        if (str(entity.artwork)) metaEntity.artwork = str(entity.artwork).replace(/^http:\/\//i, 'https://');
      }
      return { items: await enrichMusicList(sdk, rows.map(mapMobileTrack).filter(Boolean)), isEnd: total ? page * 100 >= total : rows.length < 100, total: total || undefined };
    }
    if (type === 'chart') {
      const body = object((await httpRequest(sdk, buildUrl('http://mobilecdnbj.kugou.com', '/api/v3/rank/song', { version: 9108, rankid: id, page, pagesize: 100, plat: 0, area_code: 1, with_res_tag: 0 }))).body), result = object(body.data), rows = Array.isArray(result.info) ? result.info : [];
      return { items: await enrichMusicList(sdk, rows.map(mapMobileTrack).filter(Boolean)), isEnd: page * 100 >= num(result.total) || rows.length < 100, total: num(result.total) || undefined };
    }
    throw makeError('track_unavailable', '酷狗不支持的集合类型');
  });
  result.entity = metaEntity || entity;
  return result;
}
async function discoveryCharts(request, sdk) {
  return paginate(request, 'charts', async function () {
    const body = object((await httpRequest(sdk, buildUrl('http://mobilecdnbj.kugou.com', '/api/v3/rank/list', { version: 9108, plat: 0, showtype: 2, parentid: 0, apiver: 6, area_code: 1, withsong: 0, with_res_tag: 0 }))).body), rows = object(body.data).info, items = [];
    for (const row of Array.isArray(rows) ? rows : []) items.push({ id: str(row.rankid), type: 'chart', kind: 'chart', title: str(row.rankname), description: str(row.intro), artwork: kgCover(row.imgurl), group: str(row.classify), providerData: {} });
    return { items, isEnd: true};
  });
}
async function discoveryChartTags(request, sdk) {
  return paginate(request, 'chart-tags', async function () {
    const body = object((await httpRequest(sdk, buildUrl('http://mobilecdnbj.kugou.com', '/api/v3/rank/list', { version: 9108, plat: 0, showtype: 2, parentid: 0, apiver: 6, area_code: 1, withsong: 0, with_res_tag: 0 }))).body), rows = object(body.data).info;
    const names = { 1: '热门榜单', 2: '热门榜单', 3: '特色音乐榜', 4: '全球榜', 5: '特色音乐榜' }, seen = new Set(), items = [];
    for (const row of Array.isArray(rows) ? rows : []) {
      const id = str(row.classify);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      items.push({ id, type: 'chartTag', kind: 'chartTag', title: names[id] || '更多榜单', group: names[id] || '更多榜单', providerData: { classify: id } });
    }
    return { items, isEnd: true };
  });
}
async function discoveryPlaylistTags(request, sdk) {
  return paginate(request, 'playlist-tags', async function () {
    const pinned = [{ id: '5', title: '推荐' }, { id: '6', title: '最热' }, { id: '7', title: '最新' }, { id: '3', title: '热藏' }, { id: '8', title: '飙升' }], body = object((await httpRequest(sdk, 'http://www2.kugou.kugou.com/yueku/v9/special/getSpecial?is_smarty=1')).body), tagids = object(object(body.data).tagids), items = pinned.slice();
    for (const name of Object.keys(tagids)) for (const tag of Array.isArray(tagids[name].data) ? tagids[name].data : []) items.push({ id: str(tag.id), title: str(tag.name), group: name });
    return { items, isEnd: true};
  });
}
async function discoveryPlaylists(request, sdk) {
  const tag = str(request.tag && request.tag.id || request.tag || ''), sortId = ['3', '5', '6', '7', '8'].includes(tag) ? tag : '5', categoryId = ['3', '5', '6', '7', '8'].includes(tag) ? '' : tag;
  return paginate(request, 'playlists:' + tag, async function (page) {
    const body = object((await httpRequest(sdk, buildUrl('http://www2.kugou.kugou.com', '/yueku/v9/special/getSpecial', { is_ajax: 1, cdn: 'cdn', t: sortId, c: categoryId, p: page, pagesize: 30 }))).body), rows = Array.isArray(body.special_db) ? body.special_db : [];
    return { items: rows.map(mapSheet).filter(Boolean), isEnd: rows.length < 30};
  });
}
const DAILY_CONNECT_URL = 'https://mc.vsaa.cn/connect?platform=kg';
const DAILY_API = 'https://mc.vsaa.cn/api/kg/recommendations/daily';
async function discoveryDaily(request, sdk) {
  if (request && request.cursor != null) decodeCursor(request.cursor, 'daily', 'music');
  const base = { items: [], nextCursor: null, title: '每日三十首', accountName: '酷狗音乐', connectUrl: DAILY_CONNECT_URL };
  const token = str(object(sdk.settings).kg_user_id).trim();
  if (!token) return Object.assign(base, { state: 'unconfigured' });
  if (!/^kg_[a-f0-9]{48}$/.test(token)) return Object.assign(base, { state: 'login_required' });
  let body;
  try {
    body = object((await httpRequest(sdk, DAILY_API, { headers: Object.assign(headers(), { 'X-User-Id': token }), timeoutMs: 60000 })).body);
  } catch (_error) {
    return Object.assign(base, { state: 'error' });
  }
  const loginCodes = [1001, 1004, 1005];
  if (num(body.code) !== 0 && body.code !== 0) {
    const state = loginCodes.indexOf(body.code) >= 0 ? 'login_required' : [1002, 1003].indexOf(body.code) >= 0 ? 'blocked' : 'error';
    return Object.assign(base, { state });
  }
  const data = object(body.data);
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const refreshAt = num(data.refresh_at);
  if (data.date !== today || !Array.isArray(data.songs) || !refreshAt || refreshAt <= Date.now()) return Object.assign(base, { state: 'updating' });
  const tracks = data.songs.map(function (row) {
    const song = object(row);
    return mapTrack({
      FileHash: firstValue(song.hash, song.hash_128, song.FileHash),
      SongName: firstValue(song.song_name, song.songname, song.name),
      author_name: firstValue(song.singer_name, song.author_name, song.artist),
      album_name: firstValue(song.album_name, song.album),
      cover: firstValue(song.album_img_large, song.album_img_medium, song.album_img, song.cover),
      duration: song.duration,
    });
  }).filter(Boolean);
  const artwork = firstValue(data.cover_img_url, (tracks.find((item) => item.artwork) || {}).artwork);
  const sheetItem = { id: 'kg-daily-' + data.date, type: 'sheet', kind: 'sheet', title: base.title, artist: base.accountName,
    artwork: artwork || undefined, description: str(firstValue(data.sub_title, (object(data.long_cpw).content))) || '根据你的音乐偏好，每天更新推荐歌曲。',
    worksNum: tracks.length, musicList: tracks };
  return { items: tracks, nextCursor: null, state: 'ready', date: data.date, refreshAt, title: base.title, sheetItem, musicList: tracks };
}

async function discoveryHotSearch(request, sdk) {
  return paginate(request, 'hot-search', async function () {
    const body = object((await httpRequest(sdk, buildUrl('https://gateway.kugou.com', '/api/v3/search/hot_tab', { signature: 'ee44edb9d7155821412d220bcaf509dd', appid: 1005, clientver: 10026, plat: 0 }), { headers: Object.assign(headers(), { dfid: '1ssiv93oVqMp27cirf2CvoF1', mid: '156798703528610303473757548878786007104', clienttime: '1584257267', 'x-router': 'msearch.kugou.com', 'kg-rc': '1', 'User-Agent': 'Android9-AndroidPhone-10020-130-0-searchrecommendprotocol-wifi' }) })).body), groups = object(body.data).list, words = [];
    for (const group of Array.isArray(groups) ? groups : []) for (const row of Array.isArray(group.keywords) ? group.keywords : []) if (row.keyword) words.push(str(row.keyword));
    return { items: Array.from(new Set(words)).slice(0, 30), isEnd: true, total: Math.min(words.length, 30) };
  });
}
const MV_LEVEL_NOMINAL = { le: 270, sd: 480, hd: 720, sq: 720, rq: 1080, '1080p': 1080, '4k': 2160 };
const MV_RES_CACHE = {};
const MV_RES_TTL = 10 * 60 * 1000;
function mvReadU32Hex(hex, off) { return parseInt(hex.slice(off * 2, off * 2 + 8), 16); }
function mvTkhdHex(hex) {
  let idx = hex.indexOf('746b6864');
  while (idx >= 0) {
    const box = idx / 2 - 4;
    if (box >= 0) {
      const size = mvReadU32Hex(hex, box);
      const ver = parseInt(hex.slice((box + 8) * 2, (box + 8) * 2 + 2), 16);
      const payload = box + 8 + (ver === 1 ? 4 : 0);
      const wOff = payload + (ver === 1 ? 88 : 76), hOff = wOff + 4;
      if (size >= (ver === 1 ? 104 : 92) && (hOff + 4) * 2 <= hex.length) {
        const w = mvReadU32Hex(hex, wOff) / 65536, h = mvReadU32Hex(hex, hOff) / 65536;
        if (w > 0 && h > 0) return { width: Math.round(w), height: Math.round(h) };
      }
    }
    idx = hex.indexOf('746b6864', idx + 8);
  }
  return null;
}
async function probeMvResolution(sdk, url, cacheKey) {
  const now = Date.now(), hit = MV_RES_CACHE[cacheKey];
  if (hit && now - hit.ts < MV_RES_TTL) return hit.value;
  try {
    const response = await sdk.http.request({ url, method: 'GET', headers: { Range: 'bytes=0-524287', 'User-Agent': UA }, timeoutMs: 5000, responseType: 'bytes' });
    const dims = mvTkhdHex(str(response.body));
    MV_RES_CACHE[cacheKey] = { ts: now, value: dims };
    const keys = Object.keys(MV_RES_CACHE);
    if (keys.length > 40) delete MV_RES_CACHE[keys[0]];
    return dims;
  } catch (_error) { return null; }
}
function mvQualityOf(height) {
  if (height >= 2160) return '4k';
  if (height >= 1080) return '1080p';
  if (height >= 720) return '720p';
  if (height >= 480) return '480p';
  return height > 0 ? height + 'p' : '';
}
async function mediaVideo(request, sdk) {
  const entity = request && request.entity || {}, data = object(entity.providerData), hash = str(firstValue(data.mvHash, entity.mvHash, entity.mv));
  if (!/^[a-f\d]{32}$/i.test(hash)) return null;
  const cookie = str(sdk.settings && sdk.settings.kugouCookie).trim();
  const body = object((await httpRequest(sdk, buildUrl('https://m.kugou.com', '/app/i/mv.php', { cmd: 100, ext: 'mp4', hash }), cookie ? { headers: Object.assign(headers(), { Cookie: cookie }) } : {})).body);
  if (Number(body.status) !== 1) return null;
  const mvdata = object(body.mvdata);
  const rawStreams = Object.keys(MV_LEVEL_NOMINAL).filter(function (k) { return mvdata[k] && (mvdata[k].downurl || mvdata[k].url); }).map(function (k) { return { level: k, nominal: MV_LEVEL_NOMINAL[k], info: object(mvdata[k]) }; });
  if (!rawStreams.length) return null;
  const probed = await Promise.all(rawStreams.map(async function (st) {
    const url = str(firstValue(st.info.downurl, st.info.url));
    const dims = await probeMvResolution(sdk, url, str(firstValue(st.info.hash, url)));
    if (dims) {
      // 档位按短边（竖版 270x480 也是 270p），width 取长边供宿主展示比例
      st.width = Math.max(dims.width, dims.height);
      st.height = Math.min(dims.width, dims.height);
    } else {
      st.height = st.nominal;
      st.width = st.height ? Math.round(st.height * 16 / 9) : undefined;
    }
    st.url = url;
    st.quality = mvQualityOf(st.height);
    st.bitrate = num(st.info.bitrate);
    return st;
  }));
  const groups = {};
  for (const st of probed) {
    if (!st.quality) continue;
    const g = groups[st.quality];
    if (!g) { groups[st.quality] = { primary: st, members: [st] }; continue; }
    g.members.push(st);
    if (st.bitrate > g.primary.bitrate) g.primary = st;
  }
  const rows = Object.keys(groups).map(function (k) { return groups[k]; }).sort(function (a, b) { return a.primary.height - b.primary.height; });
  if (!rows.length) return null;
  const wanted = str(request.quality || '1080p'), target = parseInt(wanted, 10) || 1080;
  const pickRow = rows.find(function (g) { return g.primary.height === target; }) || rows.filter(function (g) { return g.primary.height <= target; }).pop() || rows[0];
  const pick = pickRow.primary, backups = [];
  function pushMvUrl(value) {
    const list = Array.isArray(value) ? value : (value ? [value] : []);
    for (const item of list) { const u = str(item); if (/^https?:\/\//i.test(u) && u !== pick.url && backups.indexOf(u) < 0) backups.push(u); }
  }
  pushMvUrl(firstValue(pick.info.backupdownurl, pick.info.backupDownUrl, pick.info.backupurl));
  for (const st of pickRow.members) {
    if (st !== pick) pushMvUrl(st.url);
    pushMvUrl(firstValue(st.info.backupdownurl, st.info.backupDownUrl, st.info.backupurl));
  }
  return { url: pick.url, headers: headers(), userAgent: UA, videoQuality: pick.quality, actualQuality: pick.quality, mimeType: 'video/mp4', width: pick.width, height: pick.height, size: num(firstValue(pick.info.filesize, pick.info.fileSize, pick.info.size)) || undefined, duration: num(pick.info.timelength) / 1000 || undefined, bitrate: pick.bitrate || undefined, backupUrls: backups.length ? backups : undefined, availableVideoQualities: rows.map(function (g) { const p = g.primary; return { key: p.quality, label: p.quality, width: p.width, height: p.height, bitrate: p.bitrate || undefined, codec: str(firstValue(p.info.codec, p.info.codecs)) || undefined, mimeType: 'video/mp4', size: num(firstValue(p.info.filesize, p.info.fileSize, p.info.size)) || undefined }; }) };
}
const KRC_KEY = [0x40, 0x47, 0x61, 0x77, 0x5e, 0x32, 0x74, 0x47, 0x51, 0x36, 0x31, 0x2d, 0xce, 0xd2, 0x6e, 0x69];

function decryptKrc(sdk, base64Content) {
  try {
    const all = bytesFromHex(sdk.bytes.encode(str(base64Content), 'base64'));
    if (!all || all.length <= 4) return null;
    const enc = Array.from(all.slice(4));
    for (let i = 0; i < enc.length; i++) enc[i] ^= KRC_KEY[i % 16];
    const out = sdk.bytes.decompress(enc.map((b) => b.toString(16).padStart(2, '0')).join(''));
    return sdk.bytes.decode(out);
  } catch (_error) { return null; }
}

function parseKrc(sdk, content) {
  try {
    let text = str(content).replace(/\r/g, '');
    text = text.replace(/^.*\[id:\$\w+\]\n/, '');
    let translation = null, romaji = null;
    const langMatch = /\[language:([\w=\/+]+)\]/.exec(text);
    if (langMatch) {
      text = text.replace(/\[language:[\w=\/+]+\]\n?/, '');
      try {
        const langText = sdk.bytes.decode(sdk.bytes.encode(langMatch[1], 'base64'));
        const lang = JSON.parse(langText);
        for (const item of Array.isArray(lang && lang.content) ? lang.content : []) {
          if (item.type === 0) romaji = item.lyricContent;
          else if (item.type === 1) translation = item.lyricContent;
        }
      } catch (_error) { /* 语言包损坏时忽略 */ }
    }
    const lrcLines = [], transLines = [], romaLines = [];
    let index = 0;
    for (const line of text.split('\n')) {
      const match = /^\[(\d+),(\d+)\](.*)/.exec(line);
      if (!match) continue;
      const start = Number(match[1]), duration = Number(match[2]), body = match[3] || '';
      const total = Math.floor(start / 1000), ms = start % 1000;
      const timeTag = '[' + String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0') + '.' + ms + ']';
      const rich = body.replace(/<(\d+),(\d+),\d+>([^<]*)/g, function (_all, rel, dur, word) { return word + '(' + (Number(rel) + start) + ',' + dur + ')'; });
      lrcLines.push('[' + start + ',' + duration + ']' + rich);
      const trans = Array.isArray(translation) ? translation[index] : null;
      const roma = Array.isArray(romaji) ? romaji[index] : null;
      if (trans) transLines.push(timeTag + (Array.isArray(trans) ? trans.join('') : trans));
      if (roma) romaLines.push(timeTag + (Array.isArray(roma) ? roma.join('') : roma));
      index++;
    }
    return { lyric: lrcLines.join('\n'), translation: transLines.join('\n'), romaji: romaLines.join('\n') };
  } catch (_error) { return null; }
}

async function lyricsGet(request, sdk) {
  const entity = request && request.entity || {}, data = object(entity.providerData);
  const directId = str(firstValue(data.lyricId, data.id)), directKey = str(data.accesskey);
  let candidates = [];
  if (directId && directKey) {
    candidates = [{ id: directId, accesskey: directKey }];
  } else {
    const hash = str(entity.id || data.hash);
    if (!hash) return null;
    const search = object((await httpRequest(sdk, buildUrl('https://krcs.kugou.com', '/search', { ver: 1, man: 'yes', client: 'mobi', hash, album_audio_id: '' }))).body);
    candidates = Array.isArray(search.candidates) ? search.candidates : [];
  }
  for (const candidate of candidates.slice(0, 3)) {
    if (!candidate.id || !candidate.accesskey) continue;
    const krcBody = object((await httpRequest(sdk, buildUrl('https://lyrics.kugou.com', '/download', { ver: 1, client: 'pc', id: candidate.id, accesskey: candidate.accesskey, fmt: 'krc', charset: 'utf8' }))).body);
    const parsed = parseKrc(sdk, decryptKrc(sdk, str(krcBody.content)));
    if (parsed && parsed.lyric) return { rawLrc: parsed.lyric, translation: parsed.translation || undefined, romanization: parsed.romaji || undefined };
    const body = object((await httpRequest(sdk, buildUrl('https://lyrics.kugou.com', '/download', { ver: 1, client: 'pc', id: candidate.id, accesskey: candidate.accesskey, fmt: 'lrc', charset: 'utf8' }))).body), content = str(body.content);
    if (!content) continue;
    try { const rawLrc = sdk.bytes.decode(sdk.bytes.encode(content, 'base64')); if (rawLrc.trim()) return { rawLrc }; } catch (_) {}
  }
  return null;
}
async function commentsList(request, sdk) {
  const entity = request && request.entity || {};
  const hash = str(entity.id || entity.providerData && entity.providerData.hash);
  const sort = str(request.sort || 'hot') !== 'latest' ? 'hot' : 'latest';
  const reply = request && request.replyContext && request.replyContext.rootId ? request.replyContext : null;
  const key = 'comments:' + hash + ':' + sort + (reply ? ':reply:' + str(reply.rootId) : '');
  return paginate(request, key, async function (page) {
    let resId = '';
    if (reply) {
      resId = str(reply.mixsongId || reply.mixSongId);
      if (!resId || !reply.childrenId || !reply.rootId) throw makeError('temporary_unavailable', '酷狗评论回复上下文无效');
    } else {
      const infoBody = object((await httpRequest(sdk, 'https://gateway.kugou.com/v3/album_audio/audio', { method: 'POST', headers: Object.assign(headers(), { 'KG-THash': '13a3164', 'KG-RC': '1', 'KG-Fake': '0', 'KG-RF': '00869891', 'User-Agent': 'Android712-AndroidPhone-11451-376-0-FeeCacheUpdate-wifi', 'x-router': 'kmr.service.kugou.com', 'Content-Type': 'application/json' }), body: JSON.stringify({ area_code: '1', show_privilege: 1, show_album_info: '1', is_publish: '', appid: 1005, clientver: 11451, mid: '1', dfid: '-', clienttime: Date.now(), key: 'OIlwieks28dk2k092lksi2UIkp', fields: 'album_info,author_name,audio_info,ori_audio_name,base,songname,classification', data: [{ hash }] }) })).body), rawInfo = Array.isArray(infoBody.data) ? infoBody.data : (infoBody.data ? [infoBody.data] : []), firstInfo = rawInfo[0], info = object(Array.isArray(firstInfo) ? firstInfo[0] : firstInfo), classification = Array.isArray(info.classification) ? info.classification : [];
      resId = str(classification[0] && classification[0].res_id);
      if (!resId) throw makeError('track_unavailable', '酷狗未找到评论身份');
    }
    let url, requestHeaders;
    if (reply) {
      url = 'https://gateway.kugou.com/index.php?r=commentsv2/getReplyWithLike&code=fc4be23b4e972707f36b8a828a93ba8a&ver=1.01&clientver=8373&appid=1001&kugouid=0&need_show_image=1&childrenid=' + encodeURIComponent(reply.childrenId) + '&mixsongid=' + encodeURIComponent(resId) + '&tid=' + encodeURIComponent(reply.rootId) + '&p=' + page + '&pagesize=20';
      requestHeaders = Object.assign(headers(), { 'User-Agent': 'Android712-AndroidPhone-8983-18-0-COMMENT-wifi', 'x-router': 'comment.service.kugou.com' });
    } else {
      const params = 'appid=1005&clienttime=' + Date.now() + '&clienttoken=0&clientver=11409&code=fc4be23b4e972707f36b8a828a93ba8a&dfid=0&extdata=' + encodeURIComponent(hash) + '&kugouid=0&mid=16249512204336365674023395779019&mixsongid=' + encodeURIComponent(resId) + '&p=' + page + '&pagesize=20&uuid=0&ver=10';
      url = 'https://gateway.kugou.com/mcomment/r/v1/rank/' + (sort === 'hot' ? 'topliked' : 'newest') + '?' + params + '&signature=' + signatureParams(sdk, params);
      requestHeaders = Object.assign(headers(), { 'User-Agent': 'Mozilla/5.0' }); // [v1.3.12] 根列表不得带 x-router，否则网关 Access Deny
    }
    const body = object((await httpRequest(sdk, url, { headers: requestHeaders })).body);
    if ((body.err_code != null && Number(body.err_code) !== 0) && reply) {
      if (Number(body.err_code) === 60102) return { items: [], isEnd: true, total: 0 }; // 该评论无回复
      throw makeError('temporary_unavailable', '酷狗评论请求失败');
    }
    const rows = Array.isArray(body.list) ? body.list : Array.isArray(body.replys) ? body.replys : [];
    if (!Array.isArray(body.list) && !Array.isArray(body.replys) && !reply) throw makeError('temporary_unavailable', '酷狗评论请求失败');
    const commentRecords = new Map(), pending = [...rows];
    for (let index = 0; index < pending.length; index++) {
      const row = pending[index];
      if (!row || row.id == null || commentRecords.has(String(row.id))) continue;
      commentRecords.set(String(row.id), row);
      if (Array.isArray(row.replys)) pending.push(...row.replys);
    }
    const childrenId = reply ? reply.childrenId : str(body.childrenid || '');
    function format(row, main) {
      const avatar = str(row.user_pic);
      const time = row.addtime ? Date.parse(String(row.addtime).replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/, '$1T$2+08:00')) : NaN;
      const result = { id: str(row.id), nickName: str(row.user_name), avatar: avatar.indexOf('//') === 0 ? 'https:' + avatar : avatar, comment: str(row.content), images: kgCommentImages(row.images), like: num(row.like && row.like.likenum), createAt: Number.isFinite(time) ? time : null, replies: (Array.isArray(row.replys) ? row.replys : []).map((value) => format(value, false)) };
      if (row.location) result.location = str(row.location);
      const parent = row.pid != null && String(row.pid) !== String(row.id) ? commentRecords.get(String(row.pid)) : null;
      const parentImages = kgCommentImages(parent && parent.images);
      if (row.pcontent || parentImages.length) result.quote = Object.assign({}, parent ? { id: String(parent.id) } : {}, { nickName: str(row.puser || (parent && parent.user_name)), avatar: str(row.user_pic || (parent && parent.user_pic)), comment: str(row.pcontent || (parent && parent.content)) }, parentImages.length ? { images: parentImages } : {});
      const replyNum = num(firstValue(row.reply_num, row.replycount));
      if (replyNum > 0) result.replyCount = replyNum;
      const rowChildrenId = childrenId || str(firstValue(row.childrenid, row.children_id));
      if (main && !reply && replyNum > 0 && /^[A-Za-z0-9_-]{1,128}$/.test(str(row.id)) && /^[1-9]\d*$/.test(rowChildrenId) && /^[1-9]\d*$/.test(resId)) result.replyContext = { v: 1, provider: PROVIDER_ID, entityId: str(entity.id), rootId: str(row.id), childrenId: rowChildrenId, mixsongId: resId };
      return result;
    }
    const items = rows.map((row) => format(row, true));
    const total = num(reply ? body.comments_num : body.count);
    if (!rows.length && total > (page - 1) * 20) throw makeError('temporary_unavailable', '酷狗评论暂时加载失败，请重试');
    return { items, isEnd: rows.length === 0 || (total ? page * 20 >= total : rows.length < 20), total: total || undefined };
  });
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
    discovery: { charts: discoveryCharts, chartTags: discoveryChartTags, playlistTags: discoveryPlaylistTags, playlists: discoveryPlaylists, hotSearch: discoveryHotSearch, daily: discoveryDaily },
    media: { prepare: mediaPrepare, resolve: mediaResolve, video: mediaVideo },
    lyrics: { get: lyricsGet },
    comments: { list: commentsList },
    recognition: { identify: async ({ payload }, sdk) => identify(payload, sdk) },
    links: { resolve: linksResolve, share: linksShare }},
  _test: { fetchBatchQualities, resolveKuwo, mapMobileTrack, kgFillMissingImages, kgFillArtistImage }};
