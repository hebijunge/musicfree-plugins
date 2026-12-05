// @baka-provider 2
'use strict';

const PROVIDER_ID = 'org.hebijunge.kuwo';
const SOURCE_ID = 'kuwo.v1';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
const TIMEOUT = 12000;
const HYW_KW_API = 'http://103.79.184.97';
const HYW_DEFAULT_KEY = '6C1F-53W0-GRKI-EVFG';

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

const manifest = {
  apiVersion: 2,
  kind: 'provider',
  id: PROVIDER_ID,
  sourceId: SOURCE_ID,
  name: '酷我音乐',
  author: 'hebijunge',
  version: '1.3.10',
  description: '酷我音乐搜索、歌单、榜单、热搜、每日推荐、MV、歌词、评论与多档整曲播放 provider（含 mflac 加密流）。',
  capabilities: ['search', 'entities.get', 'collections.get', 'collections.members', 'discovery.charts', 'discovery.playlistTags', 'discovery.playlists', 'discovery.hotSearch', 'discovery.daily', 'media.prepare', 'media.resolve', 'media.video', 'lyrics.get', 'comments.list', 'links.resolve', 'links.share'],
  supportedSearchType: ['music', 'album', 'artist', 'sheet', 'lyric'],  supportedQualities: ['128k', '320k', 'flac', 'flac24bit', 'hires', 'atmos', 'master'],
  supportedVideoQualities: ['240p', '360p', '480p', '720p', '1080p'],
  primaryKey: ['id', 'rid'],
  userVariables: [{ key: 'kw_user_id', name: '酷我连接码', hint: '在 https://mc.vsaa.cn/connect 登录后，将 kw_ 开头的连接码填入此处，用于个人每日推荐。', defaultValue: '' }],
  hints: {
    'media.resolve': ['128k/320k/flac 走明文链并通过 fLaC 魔数和整曲体积校验。', 'flac24bit/hires→20201kmflac、atmos→20501kmflac、master→20900kmflac 均为 mflac 加密流，返回 704 字符 ekey 由宿主解密播放。']}};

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

function buildUrl(base, pathname, query) {
  const url = new URL(pathname, base);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  return url.href;
}

function headers(referer = 'https://www.kuwo.cn/', overrides) {
  const base = typeof referer === 'object' && referer !== null
    ? Object.assign({ 'User-Agent': UA, Referer: 'https://www.kuwo.cn/' }, referer)
    : { 'User-Agent': UA, Referer: str(referer) };
  return Object.assign(base, overrides || {});
}

async function httpRequest(sdk, url, options) {
  const response = await sdk.http.request(Object.assign({
    url: String(url),
    method: 'GET',
    headers: headers(),
    timeoutMs: TIMEOUT,
    responseType: 'json'}, options || {}));
  if (response.status < 200 || response.status >= 300) {
    const code = response.status === 401 ? 'authentication_required' : response.status === 403 ? 'permission_denied' : response.status === 429 ? 'rate_limited' : 'temporary_unavailable';
    throw Object.assign(new Error('酷我请求失败：HTTP ' + response.status), { code });
  }
  return response;
}

// search.kuwo.cn/r.s 返回 Python 风格单引号伪 JSON，宿主按 JSON 解析会失败。
function parseKuwoBody(body) {
  if (body === undefined || body === null) return {};
  if (typeof body === 'object') return body;
  const text = str(body).trim();
  if (!text) return {};
  try { return JSON.parse(text); } catch (_error) {}
  const quoted = singleQuotedToJson(text);
  try { return JSON.parse(quoted); } catch (_error) {}
  return {};
}

function singleQuotedToJson(text) {
  let output = '';
  let inString = false;
  let delimiter = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (!inString) {
      if (char === '\'') { inString = true; delimiter = '\''; output += '"'; }
      else output += char;
      continue;
    }
    if (char === '\\' && i + 1 < text.length) {
      const next = text[i + 1];
      output += char;
      output += next;
      i++;
      continue;
    }
    if (char === delimiter) { inString = false; output += '"'; continue; }
    if (char === '"') { output += '\\"'; continue; }
    output += char;
  }
  return output;
}

async function httpKuwo(sdk, url, options) {
  const response = await httpRequest(sdk, url, Object.assign({ responseType: 'text' }, options || {}));
  return parseKuwoBody(response.body);
}

function decodeHtml(value) {
  return str(value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_all, code) => {
      const point = Number(code);
      return Number.isFinite(point) && point > 0 && point < 0x110000 ? String.fromCodePoint(point) : _all;
    })
    .trim();
}

function artworkShort2Long(value) {
  const raw = str(value);
  if (!raw) return undefined;
  if (/^https?:\/\//i.test(raw)) return raw;
  const slash = raw.indexOf('/');
  return slash >= 0 ? 'https://img4.kuwo.cn/star/albumcover/800' + raw.slice(slash) : undefined;
}

function artistPicShort2Long(value) {
  const raw = str(value);
  if (!raw) return undefined;
  if (/^https?:\/\//i.test(raw)) return raw;
  const slash = raw.indexOf('/');
  return slash >= 0 ? 'https://img1.kuwo.cn/star/starheads/800' + raw.slice(slash) : undefined;
}

// 酷我封面：短路径补全 + 低分辨率绝对 URL 统一升到 800px（2026-12-02 实测 800 返回真实大图）。
function upgradeKuwoCover(value) {
  const raw = str(value);
  if (!raw) return undefined;
  const long = artworkShort2Long(raw);
  if (!long) return undefined;
  return long.replace(/\/albumcover\/\d+/, '/albumcover/800');
}

function makeError(code, message) {
  return Object.assign(new Error(message), { code });
}

function pageLimit(request) {
  return Math.max(1, Math.min(100, Math.trunc(Number(request.limit) || 30)));
}

function decodeCursor(cursor, query, kind) {
  if (cursor == null) return 1;
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('kw1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(4)));
    if (state.q !== query || state.k !== kind || !Number.isSafeInteger(state.page) || state.page < 1) throw new Error();
    return state.page;
  } catch (_error) {
    throw new Error('无效的酷我分页游标');
  }
}

function encodeCursor(query, kind, page) {
  return 'kw1:' + encodeURIComponent(JSON.stringify({ q: query, k: kind, page }));
}

function parseQualities(value) {
  const qualities = {};
  for (const entry of str(value).split(';')) {
    const match = /level:(\w+),bitrate:(\d+),format:(\w+),size:([\w.]+)/.exec(entry);
    if (!match) continue;
    const bitrate = Number(match[2]);
    const key = bitrate === 20900 ? 'master' : bitrate === 20501 ? 'atmos' : bitrate === 20201 || bitrate === 4000 ? 'hires' : bitrate === 2000 ? 'flac' : bitrate === 320 ? '320k' : bitrate === 128 ? '128k' : '';
    // 官方成品用固定带宽标签，不把 N_MINFO 的原始 bitrate 当作编码码率。
    const label = { master: 2304000, atmos: 1411000, hires: 2304000, flac: 1411000, '320k': 320000, '128k': 128000 }[key];
    if (key) qualities[key] = { size: match[4].toUpperCase(), bitrate: label, format: match[3] };
  }
  return qualities;
}

function normalizeMvId(value) {
  const raw = str(value).replace(/^MV_/, '');
  return raw && !['0', '-1', 'false', 'null', 'undefined'].includes(raw.toLowerCase()) ? raw : undefined;
}

// 榜单/歌单上游常不带 N_MINFO；用 musicpay 精确 ID 批量补全音质与封面。
// 只取元数据字段，丢弃 audio/token 授权载荷；补全失败保留原条目不抛错。
const MUSICPAY_META_KEYS = ['id', 'name', 'NAME', 'songName', 'artist', 'ARTIST', 'artistid', 'ARTISTID', 'allartistid', 'album', 'ALBUM', 'albumid', 'ALBUMID', 'albumPic', 'albumpic', 'pic', 'duration', 'DURATION', 'songtime', 'song_duration', 'formats', 'FORMATS', 'N_MINFO', 'n_minfo', 'MINFO', 'minfo', 'mv', 'mvpayinfo', 'MVPIC', 'hts_MVPIC', 'web_artistpic_short'];
async function fetchMusicPayDetails(sdk, ids) {
  const unique = Array.from(new Set(ids.map((id) => str(id).replace(/^MUSIC_/, '')).filter((id) => /^[1-9]\d*$/.test(id))));
  const details = {};
  let batch = [], encoded = 0;
  const batches = [];
  for (const id of unique) {
    const added = id.length + (batch.length ? 3 : 0);
    if (batch.length && (batch.length >= 200 || encoded + added > 520000)) {
      batches.push(batch); batch = []; encoded = 0;
    }
    encoded += id.length + (batch.length ? 3 : 0);
    batch.push(id);
  }
  if (batch.length) batches.push(batch);
  for (const group of batches) {
    try {
      const body = await httpKuwo(sdk, buildUrl('https://musicpay.kuwo.cn', '/music.pay', {
        ver: 'MUSIC_9.1.1.2_BCS2', src: 'mbox', op: 'query', signver: 'new', action: 'play',
        ids: group.join(','), accttype: 1, appuid: 38668888,
      }), { headers: headers('https://www.kuwo.cn/', { 'User-Agent': 'okhttp/3.10.0' }) });
      const songs = Array.isArray(body.songs) ? body.songs : [];
      const requested = new Set(group);
      for (const song of songs) {
        const id = str(song && song.id).replace(/^MUSIC_/, '');
        if (!requested.has(id)) continue;
        const meta = {};
        for (const key of MUSICPAY_META_KEYS) if (song[key] !== undefined) meta[key] = song[key];
        details[id] = meta;
      }
    } catch (_error) { /* 补全失败保留原条目 */ }
  }
  return details;
}

async function enrichQualities(sdk, items) {
  if (!Array.isArray(items) || !items.length) return items;
  const need = items.filter((item) => item && item.type === 'music' && !Object.keys(item.qualities || {}).length);
  if (!need.length) return items;
  const details = await fetchMusicPayDetails(sdk, need.map((item) => item.id));
  return items.map(function (item) {
    const meta = details[str(item.id).replace(/^MUSIC_/, '')];
    if (!meta) return item;
    const qualities = parseQualities(firstValue(meta.N_MINFO, meta.n_minfo, meta.MINFO, meta.minfo));
    return Object.assign({}, item, {
      qualities: Object.keys(item.qualities || {}).length ? item.qualities : qualities,
      artwork: item.artwork || upgradeKuwoCover(meta.albumPic || meta.albumpic || meta.pic) || undefined,
      album: item.album || decodeHtml(firstValue(meta.album, meta.ALBUM)) || undefined,
      duration: item.duration || num(firstValue(meta.duration, meta.DURATION, meta.song_duration)),
    });
  });
}

function mapTrack(item) {
  const raw = object(item);
  const rid = str(firstValue(raw.MUSICRID, raw.RID, raw.rid, raw.id, raw.musicrid)).replace(/^MUSIC_/, '');
  if (!rid) return null;
  const title = decodeHtml(firstValue(raw.NAME, raw.SONGNAME, raw.name, raw.title));
  if (!title) return null;
  const artwork = firstValue(
    artworkShort2Long(raw.web_albumpic_short), artworkShort2Long(raw.albumpic_short),
    raw.albumpic, raw.coverUrl, raw.cover, raw.pic, artworkShort2Long(raw.PICPATH));
  const mvId = normalizeMvId(firstValue(raw.mvpayinfo && raw.mvpayinfo.vid, raw.MVID, raw.mvid, raw.MKVRID, raw.mv, raw.mvId));
  return {
    id: rid,
    type: 'music',
    title,
    artist: decodeHtml(firstValue(raw.ARTIST, raw.artist, raw.artists)),
    album: decodeHtml(firstValue(raw.ALBUM, raw.album, raw.albumName)) || undefined,
    artwork: artwork || undefined,
    duration: num(firstValue(raw.DURATION, raw.duration, raw.duration_ms, raw.song_duration)),
    qualities: parseQualities(firstValue(raw.N_MINFO, raw.n_minfo, raw.minfo, raw.MINFO)),
    albumId: str(firstValue(raw.ALBUMID, raw.albumid, raw.albumId)),
    artistId: str(firstValue(raw.ARTISTID, raw.artistid, raw.artistId)),
    mv: mvId || undefined,
    providerData: { rid, mvId, mvArtwork: firstValue(raw.MVPIC, raw.hts_MVPIC) || undefined }};
}

async function search(request, sdk) {
  const query = str(request.query).trim(), kind = str(request.kind || 'music'), searchKind = kind === 'lyric' ? 'music' : kind;
  if (!query) return { items: [], nextCursor: null, total: 0 };
  if (!['music', 'album', 'artist', 'sheet', 'lyric'].includes(kind)) throw new Error('酷我未实现该搜索类型');
  const ft = searchKind === 'music' ? 'music' : searchKind === 'album' ? 'album' : searchKind === 'artist' ? 'artist' : 'playlist';
  return paginate(request, 'search:' + searchKind + ':' + query + ':' + str(request.sort || 'relevance') + ':kw:2026-11-30:public', async function (page) {
    const params = { all: query, ft, itemset: searchKind === 'music' ? 'web' : 'web_2013', client: 'kt', pn: page - 1, rn: 100, rformat: 'json', encoding: 'utf8', pcjson: 1 };
    const body = await httpKuwo(sdk, buildUrl('https://search.kuwo.cn', '/r.s', params));
    const rows = Array.isArray(searchKind === 'album' ? body.albumlist : body.abslist)
      ? (searchKind === 'album' ? body.albumlist : body.abslist) : [];
    const total = num(body.TOTAL || body.total), items = rows.map(function (raw) {
      return searchKind === 'album' ? mapAlbum(raw) : searchKind === 'artist' ? mapArtist(raw) : searchKind === 'sheet' ? mapSheet(raw) : mapTrack(raw);
    }).filter(Boolean);
    return { items, total: total || undefined, isEnd: total ? page * 100 >= total : rows.length < 100 };
  });
}

async function entitiesGet(request, sdk) {
  const entity = request.entity || {};
  if (entity.title && entity.providerData && entity.providerData.rid && Object.values(entity.qualities || {}).some((item) => item && (item.size || item.bitrate))) return entity;
  const rid = str(entity.id || entity.providerData && entity.providerData.rid).replace(/^MUSIC_/, '');
  if (!rid) return null;
  const body = await httpKuwo(sdk, buildUrl('https://search.kuwo.cn', '/r.s', { all: rid, ft: 'music', itemset: 'web', client: 'kt', pn: 0, rn: 3, rformat: 'json', encoding: 'utf8', pcjson: 1 }));
  const rows = Array.isArray(body.abslist) ? body.abslist : [];
  const exact = rows.find(function (row) { return str(row.MUSICRID).replace(/^MUSIC_/, '') === rid; });
  if (exact) return mapTrack(exact);
  const response = await httpRequest(sdk, buildUrl('https://www.kuwo.cn', '/api/www/music/musicInfo', { mid: rid, httpsStatus: 1 }));
  const data = object(object(response.body).data);
  return mapTrack({
    MUSICRID: rid,
    NAME: firstValue(data.name, data.songName, entity.title),
    ARTIST: firstValue(data.artist, data.artistName, entity.artist),
    ALBUM: firstValue(data.album, data.albumName, entity.album),
    DURATION: firstValue(data.duration, entity.duration),
    albumpic: firstValue(data.pic, data.cover, entity.artwork),
    N_MINFO: firstValue(data.N_MINFO, data.n_minfo, data.minfo, data.NMinfo)});
}

async function collectionsGet(request, sdk) {
  const entity = request && request.entity;
  if (!entity) return null;
  const type = str(entity.type || entity.kind), id = str(entity.id);
  if (type === 'sheet') {
    const body = await httpKuwo(sdk, buildUrl('https://nplserver.kuwo.cn', '/pl.svc', { op: 'getlistinfo', pid: id, pn: 0, rn: 1, encode: 'utf8', keyset: 'pl2012', identity: 'kuwo', plat: 'pc', corp: 'kuwo', vipver: 'MUSIC_9.1.1.2_BCS2', newver: 1 }));
    return str(firstValue(body.title, body.name)) ? Object.assign({}, entity, {
      title: decodeHtml(firstValue(body.title, body.name)),
      artwork: str(firstValue(body.pic, body.img)) || entity.artwork || undefined,
      description: decodeHtml(body.info) || undefined,
      artist: decodeHtml(body.uname) || undefined,
      worksNum: num(body.total) || undefined,
      playCount: num(firstValue(body.playcnt, body.playCount)) || undefined }) : entity;
  }
  if (type === 'album') {
    const body = await httpKuwo(sdk, buildUrl('https://search.kuwo.cn', '/r.s', { pn: 0, rn: 1, albumid: id, stype: 'albuminfo', pcjson: 1, rformat: 'json', encoding: 'utf8' })), info = object(body.albumlist && body.albumlist[0]);
    const mapped = mapAlbum(info);
    return mapped ? Object.assign({}, mapped, { providerData: Object.assign({}, object(entity.providerData), mapped.providerData) }) : entity;
  }
  if (type === 'artist') {
    const body = await httpKuwo(sdk, buildUrl('https://search.kuwo.cn', '/r.s', { stype: 'artistinfo', artistid: id, pcjson: 1, rformat: 'json', encoding: 'utf8' }));
    const name = decodeHtml(firstValue(body.name, body.artist));
    if (!name) return entity;
    return Object.assign({}, entity, { type: 'artist', name, title: name,
      artwork: artistPicShort2Long(body.pic) || entity.artwork || undefined,
      worksNum: num(firstValue(body.SONGNUM, body.musicnum)) || undefined,
      songCount: num(firstValue(body.SONGNUM, body.musicnum)) || undefined,
      albumCount: num(firstValue(body.ALBUMNUM, body.albumnum)) || undefined });
  }
  if (type === 'chart') return entity;
  return null;
}
function mapAlbum(raw) {
  const item = object(raw), id = str(firstValue(item.albumid, item.albumId, item.id));
  if (!id) return null;
  return { id, type: 'album', kind: 'album', title: decodeHtml(firstValue(item.name, item.album, item.title)),
    artist: decodeHtml(firstValue(item.artist, item.singer)),
    artwork: firstValue(item.img, item.hts_img, artworkShort2Long(item.pic), item.cover),
    worksNum: num(firstValue(item.musiccnt, item.songnum, item.total)),
    date: str(item.pub) || undefined,
    providerData: { albumId: id } };
}
function mapArtist(raw) {
  const item = object(raw), id = str(firstValue(item.ARTISTID, item.artistid, item.id));
  if (!id) return null;
  const name = decodeHtml(firstValue(item.ARTIST, item.artist, item.name));
  return { id, type: 'artist', kind: 'artist', title: name, name,
    artwork: firstValue(artistPicShort2Long(item.hts_PICPATH), artistPicShort2Long(item.PICPATH), item.pic, item.avatar),
    worksNum: num(firstValue(item.SONGNUM, item.songnum)),
    providerData: { artistId: id } };
}
function mapSheet(raw) {
  const item = object(raw), id = str(firstValue(item.playlistid, item.id, item.pid, item.playlistId));
  if (!id) return null;
  return { id, type: 'sheet', kind: 'sheet', title: decodeHtml(firstValue(item.name, item.title)),
    artist: decodeHtml(firstValue(item.nickname, item.uname, item.artist)),
    artwork: str(firstValue(item.pic, item.hts_pic, item.img, item.cover)) || undefined,
    worksNum: num(firstValue(item.songnum, item.total, item.trackCount)),
    playCount: num(firstValue(item.playcnt, item.playCount, item.listencnt)) || undefined,
    providerData: { sheetId: id } };
}
function decodePageCursor(cursor, key, capability) {
  if (cursor == null) return { key, page: 1, offset: 0, cap: capability };
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('kwp1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(5)));
    if (!state || state.key !== key || state.cap !== capability || state.source !== '2026-11-28' || state.account !== 'public' || !Number.isSafeInteger(state.page) || state.page < 1 || !Number.isSafeInteger(state.offset) || state.offset < 0) throw new Error();
    return state;
  } catch (_error) { throw makeError('temporary_unavailable', '酷我分页游标无效，请从第一页重试'); }
}
function encodePageCursor(key, page, offset, capability) { return 'kwp1:' + encodeURIComponent(JSON.stringify({ key, page, offset, cap: capability, source: '2026-11-28', account: 'public' })); }
async function paginate(request, key, fetchPage, capability) {
  const state = decodePageCursor(request && request.cursor, key, capability || key.split(':')[0]), limit = pageLimit(request), page = await fetchPage(state.page);
  const rows = Array.isArray(page.items) ? page.items : [], items = rows.slice(state.offset, state.offset + limit), nextOffset = state.offset + items.length;
  let nextCursor = null;
  if (nextOffset < rows.length) nextCursor = encodePageCursor(key, state.page, nextOffset, state.cap);
  else if (page.isEnd === false) { if (!items.length) throw makeError('temporary_unavailable', '酷我上游分页未前进'); nextCursor = encodePageCursor(key, state.page + 1, 0, state.cap); }
  const result = { items, nextCursor };
  if (Number.isSafeInteger(page.total) && page.total >= 0) result.total = page.total;
  if (Number.isSafeInteger(page.songCount) && page.songCount >= 0) result.songCount = page.songCount;
  if (Number.isSafeInteger(page.albumCount) && page.albumCount >= 0) result.albumCount = page.albumCount;
  return result;
}
async function collectionsMembers(request, sdk) {
  const entity = request && request.entity || {}, data = object(entity.providerData), type = str(entity.type || entity.kind), id = str(entity.id), kind = str(request.kind || 'music');
  const result = await paginate(request, 'collection:' + type + ':' + id + ':' + kind, async function (page) {
    if (type === 'album') {
      const body = await httpKuwo(sdk, buildUrl('https://search.kuwo.cn', '/r.s', { pn: page - 1, rn: 100, albumid: id, stype: 'albuminfo', sortby: 0, alflac: 1, show_copyright_off: 1, pcmp4: 1, encoding: 'utf8', plat: 'pc', thost: 'search.kuwo.cn', vipver: 'MUSIC_9.1.1.2_BCS2', devid: '38668888', newver: 1, pcjson: 1 }));
      const rows = Array.isArray(body.musiclist) ? body.musiclist : [], total = num(body.TOTAL || body.total), cover = str(firstValue(body.img, body.pic)) || entity.artwork;
      const items = rows.map(function (raw) {
        const mapped = mapTrack(raw);
        return mapped ? Object.assign(mapped, { artwork: mapped.artwork || artworkShort2Long(cover) }) : null;
      }).filter(Boolean);
      return { items: await enrichQualities(sdk, items), isEnd: rows.length < 100 || (total > 0 && page * 100 >= total), total: total || undefined };
    }
    if (type === 'artist') {
      const body = await httpKuwo(sdk, buildUrl('https://search.kuwo.cn', '/r.s', { pn: page - 1, rn: 100, artistid: id, stype: kind === 'album' ? 'albumlist' : 'artist2music', sortby: kind === 'album' ? 1 : 0, alflac: 1, show_copyright_off: 1, pcmp4: 1, encoding: 'utf8', plat: 'pc', thost: 'search.kuwo.cn', vipver: 'MUSIC_9.1.1.2_BCS2', devid: '38668888', newver: 1, pcjson: 1 }));
      const rows = Array.isArray(kind === 'album' ? body.albumlist : body.musiclist) ? (kind === 'album' ? body.albumlist : body.musiclist) : [], total = num(body.TOTAL || body.total);
      const items = rows.map(function (raw) { return kind === 'album' ? mapAlbum(raw) : mapTrack(raw); }).filter(Boolean);
      return { items: kind === 'album' ? items : await enrichQualities(sdk, items), isEnd: rows.length < 100 || (total > 0 && page * 100 >= total), total: total || undefined,
        songCount: kind === 'album' ? undefined : total || undefined, albumCount: kind === 'album' ? total || undefined : undefined };
    }
    if (type === 'sheet') {
      const body = await httpKuwo(sdk, buildUrl('https://nplserver.kuwo.cn', '/pl.svc', { op: 'getlistinfo', pid: id, pn: page - 1, rn: 100, encode: 'utf8', keyset: 'pl2012', identity: 'kuwo', plat: 'pc', corp: 'kuwo', vipver: 'MUSIC_9.1.1.2_BCS2', newver: 1 }));
      const rows = Array.isArray(body.musiclist) ? body.musiclist : [];
      const cover = str(firstValue(body.pic, entity.artwork));
      const items = rows.map(function (raw) {
        const mapped = mapTrack(raw);
        return mapped ? Object.assign(mapped, { artwork: mapped.artwork || cover || undefined }) : null;
      }).filter(Boolean);
      return { items: await enrichQualities(sdk, items), isEnd: rows.length < 100 || (num(body.total) > 0 && page * 100 >= num(body.total)), total: num(body.total) || undefined };
    }
    if (type === 'chart') {
      const body = await httpKuwo(sdk, buildUrl('https://kbangserver.kuwo.cn', '/ksong.s', { from: 'pc', fmt: 'json', pn: page - 1, rn: 100, type: 'bang', data: 'content', id, show_copyright_off: 0, pcmp4: 1, isbang: 1, userid: 0, httpStatus: 1 }));
      const rows = Array.isArray(body.musiclist) ? body.musiclist : [];
      // 榜单顶层 body.pic 是榜单 banner（占位图，如 au_16_30.jpg），不能当每首歌封面。
      // 留空交给 enrichQualities 用 musicpay 的 albumPic 补真实逐曲封面。
      const items = rows.map(function (raw) { return mapTrack(raw); }).filter(Boolean);
      return { items: await enrichQualities(sdk, items), isEnd: rows.length < 100, total: num(body.num) || undefined };
    }
    throw makeError('track_unavailable', '酷我不支持的集合类型');
  });
  result.entity = entity;
  return result;
}
async function discoveryCharts(request, sdk) {
  return paginate(request, 'charts', async function () {
    const response = await httpRequest(sdk, 'https://wapi.kuwo.cn/api/pc/bang/list'), groups = Array.isArray(object(response.body).child) ? object(response.body).child : [], items = [];
    for (const group of groups) for (const row of Array.isArray(group.child) ? group.child : []) items.push({ id: str(row.sourceid), type: 'chart', kind: 'chart', title: str(row.name), description: str(row.intro), artwork: str(firstValue(row.pic5, row.pic2, row.pic)), group: str(group.disname), providerData: {} });
    return { items, isEnd: true};
  });
}
async function discoveryPlaylistTags(request, sdk) {
  return paginate(request, 'playlist-tags', async function () {
    const response = await httpRequest(sdk, 'https://wapi.kuwo.cn/api/pc/classify/playlist/getTagList?cmd=rcm_keyword_playlist&user=0&prod=kwplayer_pc_9.0.5.0&vipver=9.0.5.0&source=kwplayer_pc_9.0.5.0&loginUid=0&loginSid=0&appUid=76039576'), data = object(response.body).data, groups = Array.isArray(data) ? data : [], items = [];
    for (const group of groups) for (const tag of Array.isArray(group.data) ? group.data : []) items.push({ id: str(tag.id), title: str(tag.name), digest: str(tag.digest), group: str(group.name) });
    return { items, isEnd: true};
  });
}
async function discoveryPlaylists(request, sdk) {
  const tag = request.tag && typeof request.tag === 'object' ? request.tag : { id: str(request.tag || '') }, key = 'playlists:' + str(tag.id || '') + ':' + str(tag.digest || '');
  return paginate(request, key, async function (page) {
    let body;
    if (tag.id && tag.digest === '10000') body = (await httpRequest(sdk, buildUrl('https://wapi.kuwo.cn', '/api/pc/classify/playlist/getTagPlayList', { loginUid: 0, loginSid: 0, appUid: 76039576, pn: page - 1, id: tag.id, rn: 30 }))).body;
    else if (tag.id) body = (await httpRequest(sdk, buildUrl('https://mobileinterfaces.kuwo.cn', '/er.s', { type: 'get_pc_qz_data', f: 'web', id: tag.id, prod: 'pc' }))).body;
    else body = object((await httpRequest(sdk, buildUrl('https://wapi.kuwo.cn', '/api/pc/classify/playlist/getRcmPlayList', { loginUin: 0, loginSid: 0, appUid: 76039576, pn: page - 1, rn: 30, order: 'hot' }))).body);
    const data = object(body.data), rows = Array.isArray(data.data) ? data.data : Array.isArray(body) ? body.reduce(function (all, group) { return all.concat(Array.isArray(group.list) ? group.list : []); }, []) : [];
    return { items: rows.map(mapSheet).filter(Boolean), isEnd: num(data.total) ? page * 30 >= num(data.total) : rows.length < 30, total: num(data.total) || undefined };
  });
}
async function discoveryHotSearch(request, sdk) {
  return paginate(request, 'hot-search', async function () {
    const url = buildUrl('https://hotword.kuwo.cn', '/hotword.s', { prod: 'kwplayer_ar_9.3.0.1', corp: 'kuwo', newver: 2, vipver: '9.3.0.1', source: 'kwplayer_ar_9.3.0.1_40.apk', p2p: 1, notrace: 0, uid: 0, plat: 'kwplayer_ar', rformat: 'json', encoding: 'utf8', tabid: 1 });
    const body = await httpKuwo(sdk, url, { headers: { 'User-Agent': 'Dalvik/2.1.0 (Linux; U; Android 9;)', Referer: 'https://www.kuwo.cn/' } });
    const rows = Array.isArray(body.tagvalue) ? body.tagvalue : [], items = rows.map(function (row) { return str(row.key); }).filter(Boolean);
    return { items: Array.from(new Set(items)).slice(0, 30), isEnd: true, total: Math.min(items.length, 30) };
  });
}

const DAILY_CONNECT_URL = 'https://mc.vsaa.cn/connect?platform=kw';
const DAILY_API = 'https://mc.vsaa.cn/api/kw/recommendations/daily';
async function discoveryDaily(request, sdk) {
  if (request && request.cursor != null) decodeCursor(request.cursor, 'daily', 'music');
  const base = { items: [], nextCursor: null, title: '每日三十首', accountName: '酷我音乐', connectUrl: DAILY_CONNECT_URL };
  const token = str(object(sdk.settings).kw_user_id).trim();
  if (!token) return Object.assign(base, { state: 'unconfigured' });
  if (!/^kw_[a-f0-9]{48}$/.test(token)) return Object.assign(base, { state: 'login_required' });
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
      id: firstValue(song.id, song.rid, song.musicrid),
      NAME: firstValue(song.name, song.song_name, song.songname, song.title),
      ARTIST: firstValue(song.artist, song.singer_name, song.author_name),
      albumpic: firstValue(song.cover, song.pic, song.album_img),
      duration: song.duration,
    });
  }).filter(Boolean);
  const artwork = firstValue(data.cover, (tracks.find((item) => item.artwork) || {}).artwork);
  const sheetItem = { id: 'kw-daily-' + data.date, type: 'sheet', kind: 'sheet', title: base.title, artist: base.accountName,
    artwork: artwork || undefined, description: '酷我音乐为你推荐的 ' + tracks.length + ' 首歌曲，每日更新。',
    worksNum: tracks.length, musicList: tracks };
  return { items: tracks, nextCursor: null, state: 'ready', date: data.date, refreshAt, title: base.title, sheetItem, musicList: tracks };
}

const MV_REQUEST_QUALITY = { '240p': 'MP4L', '360p': 'MP4', '480p': 'MP4HV', '720p': 'MP4UL', '1080p': 'MP4BD' };
const MV_RESPONSE_QUALITY = { MP4L: '240p', MP4: '360p', MP4HV: '480p', MP4UL: '720p', MP4BD: '1080p' };
const MV_LADDER = [['240p', 240], ['360p', 360], ['480p', 480], ['720p', 720], ['1080p', 1080]];

function parseMvBody(text) {
  const fields = {};
  str(text).split(/\r?\n/).forEach(function (line) {
    const index = line.indexOf('=');
    if (index > 0) fields[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  });
  return fields;
}

async function mediaVideo(request, sdk) {
  const entity = request && request.entity || {}, data = object(entity.providerData);
  const mvId = normalizeMvId(firstValue(data.mvId, entity.mv, entity.mvId, entity.mvid));
  if (!mvId) return null;
  const quality = str(request.quality || '1080p').toLowerCase().trim();
  const requestQuality = MV_REQUEST_QUALITY[quality] || MV_REQUEST_QUALITY['1080p'];
  const response = await httpRequest(sdk, buildUrl('https://anymatch.kuwo.cn', '/mobi.s', {
    f: 'web', prod: 'kwplayer_ar_12.1.6.0', corp: 'kuwo', newver: 3, vipver: '12.1.6.0', source: 'kwplayer_ar_12.1.6.0_40.apk',
    p2p: 1, approval: false, allpay: 1, notrace: 0, vipMode: 0, type: 'get_url_by_vid', vid: mvId, quality: requestQuality,
    secureScreen: 1, short_mv: 1, p2pid: 1, h265: 1,
  }), {
    headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1', 'Accept-Encoding': 'gzip', Referer: 'https://kuwo.cn/' },
    responseType: 'text',
  });
  const fields = parseMvBody(response.body);
  if (!/^https?:\/\//i.test(str(fields.url))) throw makeError('track_unavailable', '酷我 MV 未返回可用直链');
  const responseQuality = str(fields.quality || requestQuality).toUpperCase().replace(/^S(?=MP4)/, '');
  const actualQuality = MV_RESPONSE_QUALITY[responseQuality] || responseQuality || quality;
  const bitrate = num(fields.bitrate);
  return {
    url: str(fields.url),
    headers: { Referer: 'https://kuwo.cn/', 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_4 like Mac OS X) AppleWebKit/605.1.15' },
    quality: actualQuality,
    videoQuality: actualQuality,
    actualQuality,
    mimeType: str(fields.format).toLowerCase() === 'mp4' ? 'video/mp4' : undefined,
    bitrate: bitrate * 1000 || undefined,
    duration: num(entity.duration) || undefined,
    availableVideoQualities: MV_LADDER.map(function (pair) {
      const height = pair[1];
      return { key: pair[0], label: pair[0], width: Math.round(height * 16 / 9), height, mimeType: 'video/mp4' };
    }),
  };
}

function requestedQuality(value) {
  if (value === undefined || value === null || value === '') return '128k';
  const quality = str(value).toLowerCase();
  if (quality === '128k' || quality === 'standard' || quality === 'low') return '128k';
  if (quality === '320k' || quality === 'high' || quality === 'highest') return '320k';
  if (quality === 'flac' || quality === 'lossless' || quality === 'super') return 'flac';
  if (quality === 'flac24bit' || quality === 'hires') return quality;
  if (quality === 'atmos' || quality === 'dolby') return 'atmos';
  if (quality === 'master' || quality === 'jymaster') return 'master';
  throw makeError('quality_unavailable', '酷我仅支持 128k/320k/flac/flac24bit/hires/atmos/master');
}

function bytesFromHex(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]+$/i.test(value) || value.length % 2 !== 0) return null;
  const output = new Uint8Array(value.length / 2);
  for (let i = 0; i < output.length; i++) output[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return output;
}

async function probeMedia(sdk, url) {
  const response = await sdk.http.request({
    url,
    method: 'GET',
    headers: Object.assign(headers(), { Range: 'bytes=0-63', Accept: '*/*' }),
    timeoutMs: 10000,
    responseType: 'bytes'});
  const bytes = bytesFromHex(response.body);
  const range = /\/\s*(\d+)\s*$/.exec(str(response.headers && response.headers['content-range']));
  const total = range ? num(range[1]) : (response.status === 200 ? num(response.headers && response.headers['content-length']) : 0);
  return {
    total,
    isFlac: !!(bytes && bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43),
    isMp3: !!(bytes && ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)))};
}

async function mediaResolveOfficial(request, sdk) {
  const entity = request.entity || {};
  const rid = str(entity.id || entity.providerData && entity.providerData.rid).replace(/^MUSIC_/, '');
  if (!rid) throw makeError('track_unavailable', '酷我条目缺少 rid');
  const quality = requestedQuality(request.quality);
  const encrypted = quality === 'flac24bit' || quality === 'hires' || quality === 'atmos' || quality === 'master';
  const br = encrypted ? (quality === 'flac24bit' || quality === 'hires' ? '20201kmflac' : quality === 'atmos' ? '20501kmflac' : '20900kmflac') : quality === 'flac' ? '2000kflac' : quality === '320k' ? '320kmp3' : '128kmp3';
  const url = buildUrl('https://nmobi.kuwo.cn', '/mobi.s', {
    f: 'web', type: 'convert_url_with_sign', br, rid,
    user: 0, android_id: 0, prod: 'kwplayerhd_ar_4.3.0.8', corp: 'kuwo',
    vipver: '4.3.0.8', source: 'kwplayerhd_ar_4.3.0.8_tianbao_T1A_qirui.apk',
    notrace: 0, sig: 0, priority: 'bitrate', loginUid: 0, network: 'WIFI', loginSid: 0, mode: 'down'});
  const response = await httpRequest(sdk, url);
  const body = object(response.body);
  const data = object(body.data);
  if (num(body.code) !== 200 || !/^https?:\/\//.test(str(data.url))) throw makeError('track_unavailable', '酷我未返回可用直链');
  const mediaUrl = str(data.url).replace(/^http:\/\//i, 'https://');
  if (encrypted) {
    const ekey = extractQmcEkey(str(data.ekey));
    if (str(data.format).toLowerCase() !== 'mflac' || !ekey || ekey.length !== 704) throw makeError('quality_unavailable', '酷我加密档 ekey 未能解出宿主可消费的 704 字符 QQ ekey');
    const duration = num(data.duration);
    if (duration > 0 && duration < 60) throw makeError('track_unavailable', '酷我返回试听片段');
    return {
      url: mediaUrl,
      ekey,
      format: 'mflac',
      quality,
      actualQuality: quality,
      bitrate: num(data.bitrate) * 1000,
      duration: duration || undefined};
  }
  const format = str(data.format).toLowerCase();
  const bitrate = num(data.bitrate);
  const duration = num(data.duration);
  if (duration > 0 && duration < 60) throw makeError('track_unavailable', '酷我返回试听片段');
  const probe = await probeMedia(sdk, mediaUrl);
  let actualQuality;
  if (quality === 'flac') {
    if (format !== 'flac' || bitrate < 700 || !probe.isFlac) throw makeError('quality_unavailable', '酷我 FLAC 格式或魔数不符合');
    actualQuality = 'flac';
  } else {
    if (format !== 'mp3' || !probe.isMp3 || probe.isFlac) throw makeError('quality_unavailable', '酷我有损档格式不符合');
    actualQuality = bitrate >= 320 ? '320k' : bitrate >= 192 ? '192k' : '128k';
    if (quality === '320k' && actualQuality !== '320k') throw makeError('quality_unavailable', '酷我 320k 请求被降档');
    if (actualQuality === '192k') throw makeError('quality_unavailable', '酷我返回未确认的 192k');
  }
  const size = num(data.size) || probe.total;
  return {
    url: mediaUrl,
    headers: headers(),
    quality: actualQuality,
    actualQuality,
    bitrate: bitrate * 1000,
    duration,
    size: size || undefined};
}

// HYWmusic 公益版 103 通道（卡密内置；仅 flac 档；慢/限流，官方失败后兜底）。
// 历史上会用低码率/AAC 冒充无损并回 code=200，故 Range 探前 64 字节必须 fLaC 魔数。
async function resolveHyw(sdk, rid, duration) {
  if (!rid) throw makeError('track_unavailable', 'HYW 缺少 rid');
  let response;
  try {
    response = await httpRequest(sdk, buildUrl(HYW_KW_API, '/api/music/url', { source: 'kw', songId: rid, quality: 'flac', key: HYW_DEFAULT_KEY }), { timeoutMs: 6000 });
  } catch (e) {
    throw makeError('track_unavailable', 'HYW 请求失败：' + str(e && e.message));
  }
  const body = object(response.body);
  const mediaUrl = str(body && (body.url || (body.data && body.data.url)));
  if (num(body && body.code) !== 200 || !/^https?:\/\//i.test(mediaUrl)) throw makeError('track_unavailable', 'HYW 未返回可用直链');
  const probe = await probeMedia(sdk, mediaUrl);
  if (!probe.isFlac) throw makeError('quality_unavailable', 'HYW 返回非 fLaC，拒收');
  return {
    url: mediaUrl,
    headers: headers(),
    quality: 'flac',
    actualQuality: 'flac',
    duration: num(duration) || undefined,
    size: probe.total || undefined};
}

async function mediaResolve(request, sdk) {
  try {
    return await mediaResolveOfficial(request, sdk);
  } catch (officialError) {
    // 官方失败：仅 flac 档尝试 HYW(103) 兜底；其余档或兜底也失败时原样抛官方错误。
    if (requestedQuality(request && request.quality) !== 'flac') throw officialError;
    const entity = (request && request.entity) || {};
    const rid = str(entity.id || (entity.providerData && entity.providerData.rid)).replace(/^MUSIC_/, '');
    try { return await resolveHyw(sdk, rid, entity.duration); } catch (_e) { throw officialError; }
  }
}

function lrcTime(seconds) {
  const value = Math.max(0, Number(seconds) || 0);
  const minute = Math.floor(value / 60);
  const sec = Math.floor(value % 60);
  const cent = Math.round((value - Math.floor(value)) * 100);
  return (minute < 10 ? '0' : '') + minute + ':' + (sec < 10 ? '0' : '') + sec + '.' + (cent < 10 ? '0' : '') + cent;
}

// 酷我新歌词：params 用 yeelion 异或 + base64；响应为头部(\r\n\r\n)+zlib，
// 逐字档(lrcx=1)再多一层 base64 + yeelion 异或，文本是 GB18030。
const LYRIC_XOR_KEY = 'yeelion';
function xorWithKey(sdk, dataHex, keyText) {
  const dataLen = dataHex.length / 2;
  const keyHex = sdk.bytes.encode(keyText);
  const out = new Uint8Array(dataLen);
  for (let i = 0; i < dataLen; i++) {
    out[i] = parseInt(dataHex.slice(i * 2, i * 2 + 2), 16) ^ parseInt(keyHex.slice((i % (keyHex.length / 2)) * 2, (i % (keyHex.length / 2)) * 2 + 2), 16);
  }
  let hex = '';
  for (let i = 0; i < out.length; i++) hex += ('0' + out[i].toString(16)).slice(-2);
  return hex;
}
function buildLyricParams(sdk, rid, lrcx) {
  let params = 'user=12345,web,web,web&requester=localhost&req=1&rid=MUSIC_' + rid;
  if (lrcx) params += '&lrcx=1';
  return sdk.bytes.decode(xorWithKey(sdk, sdk.bytes.encode(params), LYRIC_XOR_KEY), 'base64');
}
function decodeLyricPayload(sdk, bodyHex, lrcx) {
  const bytes = bodyHex.length % 2 === 0 ? bodyHex : '';
  // 定位 \r\n\r\n 头（hex 中 4 字节 = 8 个 hex 字符）
  let headerEnd = -1;
  for (let i = 0; i + 7 < bytes.length; i += 2) {
    if (bytes.slice(i, i + 8) === '0d0a0d0a') { headerEnd = i + 8; break; }
  }
  if (headerEnd < 0) return '';
  let inflated = sdk.bytes.decompress(bytes.slice(headerEnd));
  if (!lrcx) return sdk.bytes.decode(inflated, 'gb18030');
  const b64 = sdk.bytes.decode(inflated, 'utf8').trim();
  const encrypted = sdk.bytes.encode(b64, 'base64');
  return sdk.bytes.decode(xorWithKey(sdk, encrypted, LYRIC_XOR_KEY), 'gb18030');
}
// 酷我 lrcx 原始逐字标签 <start,end> → 宿主可解析的 angle 逐字 LRC（对齐官方插件 buildKuwoWordLyric）。
// 直接透传原始标签会让宿主把 <380,-380> 当歌词文本显示，必须先转换。
const KUWO_WORD_TIME_REG = /<(-?\d+),(-?\d+)(?:,-?\d+)?>/g;
const KUWO_LINE_REG = /^\[([\d:.]+)\]/;
const KUWO_TAG_REG = /^\[(ver|ti|ar|al|offset|by|kuwo):\s*([^\]]*)\s*\]/;
function kuwoTimeToSeconds(time) {
  const parts = str(time).split(":"); const m = num(parts[0]), sec = Number(parts[1]) || 0;
  return m * 60 + sec;
}
function kuwoFmtTs(seconds) {
  const ms = Math.max(0, Math.round(num(seconds) * 1000));
  return "[" + String(Math.floor(ms / 60000)).padStart(2, "0") + ":" + String(Math.floor(ms % 60000 / 1000)).padStart(2, "0") + "." + String(ms % 1000).padStart(3, "0") + "]";
}
function kuwoFmtAngle(seconds) { return kuwoFmtTs(seconds).replace("[", "<").replace("]", ">"); }
function kuwoWordTiming(rawStart, rawEnd, offset1, offset2) {
  const startBase = Math.max(1, offset1 || 1), endBase = Math.max(1, offset2 || 1);
  const sv = Number(rawStart), ev = Number(rawEnd);
  let startMs = Math.abs((sv + ev) / (startBase * 2)), endMs = Math.abs((sv - ev) / (endBase * 2)) + startMs;
  if (!Number.isFinite(startMs)) startMs = 0;
  if (!Number.isFinite(endMs)) endMs = startMs + 1;
  startMs = Math.max(0, startMs); endMs = Math.max(startMs + 1, endMs);
  return { startMs, endMs };
}
function convertKuwoLrcxToWordLrc(rawLyric) {
  const lines = str(rawLyric).split(/\r\n|\r|\n/);
  const tags = [];
  let offset1 = 1, offset2 = 1;
  for (const line of lines) {
    const t = line.trim();
    const kuwoTag = /^\[kuwo:\s*([0-7]+)\s*\]$/.exec(t);
    if (kuwoTag) { const v = parseInt(kuwoTag[1], 8), a = Math.trunc(v / 10), b = Math.trunc(v % 10); if (a > 0 && b > 0) { offset1 = a; offset2 = b; } }
  }
  const out = [];
  for (const line of lines) {
    const t = line.trim(); if (!t) continue;
    if (KUWO_TAG_REG.test(t)) { continue; }
    const m = KUWO_LINE_REG.exec(t);
    if (!m) continue;
    const lineStart = kuwoTimeToSeconds(m[1]);
    const body = t.slice(m[0].length).trim();
    const re = new RegExp(KUWO_WORD_TIME_REG.source, "g");
    const matches = Array.from(body.matchAll(re));
    if (!matches.length) { out.push(kuwoFmtTs(lineStart) + body.replace(KUWO_WORD_TIME_REG, "")); continue; }
    const words = [];
    for (let i = 0; i < matches.length; i++) {
      const mt = matches[i], next = i + 1 < matches.length ? matches[i + 1].index : body.length;
      const text = body.slice(mt.index + mt[0].length, next); if (!text) continue;
      const tw = kuwoWordTiming(mt[1], mt[2], offset1, offset2);
      if (words.length && tw.startMs < words[words.length - 1].endMs) words[words.length - 1].endMs = tw.startMs;
      words.push({ text, startMs: tw.startMs, endMs: tw.endMs });
    }
    if (!words.length) { out.push(kuwoFmtTs(lineStart) + body.replace(KUWO_WORD_TIME_REG, "")); continue; }
    const parts = words.map((w) => kuwoFmtAngle(lineStart + w.startMs / 1000) + w.text);
    parts.push(kuwoFmtAngle(lineStart + words[words.length - 1].endMs / 1000));
    out.push(kuwoFmtTs(lineStart) + parts.join(""));
  }
  return out.join("\n");
}

async function fetchNewLyric(sdk, rid, lrcx) {
  const url = 'https://newlyric.kuwo.cn/newlyric.lrc?' + buildLyricParams(sdk, rid, lrcx);
  const response = await httpRequest(sdk, url, {
    headers: headers('https://www.kuwo.cn/'), responseType: 'bytes',
  });
  const text = decodeLyricPayload(sdk, str(response.body), lrcx);
  return /\[\d{2}:\d{2}/.test(text) ? text : '';
}

// ---------- 酷狗 KRC 跨源（真逐字 + language 译文/罗马音） ----------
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


function krcTitleKey(value) {
  return str(value).toLowerCase()
    .replace(/\b(?:live|remix|piano|acoustic|covers?|dj|instrumental)\b|现场|混音|改编|钢琴|对唱|合唱|翻唱|伴奏|纯音乐/gi, '')
    .replace(/[\s\-_·・,，.。!！?？:：'"“”‘’()（）\[\]【】]/g, '');
}
async function fetchKugouKrcRelay(sdk, entity) {
  const kw = (str(entity.title) + ' ' + str(entity.artist)).trim();
  if (!kw) return null;
  const dur = num(entity.duration), tKey = krcTitleKey(entity.title);
  let hash = '';
  try {
    const songs = object((await httpRequest(sdk, buildUrl('https://mobiles.kugou.com', '/api/v3/search/song', { format: 'json', keyword: kw, page: 1, pagesize: 8 }), { headers: headers('https://m.kugou.com/') })).body);
    const list = Array.isArray(object(songs.data).info) ? object(songs.data).info : [];
    for (const row of list) {
      const d = num(row.duration);
      if (dur > 0 && d > 0 && Math.abs(d - dur) > 6) continue;
      const cKey = krcTitleKey(row.songname);
      if (tKey && cKey && cKey.indexOf(tKey) < 0 && tKey.indexOf(cKey) < 0) continue;
      hash = str(row.hash);
      if (hash) break;
    }
  } catch (_error) { return null; }
  if (!hash) return null;
  const search = object((await httpRequest(sdk, buildUrl('https://krcs.kugou.com', '/search', { ver: 1, man: 'yes', client: 'mobi', hash, album_audio_id: '' }), { headers: headers('https://www.kugou.com/') })).body);
  const candidates = Array.isArray(search.candidates) ? search.candidates : [];
  for (const candidate of candidates.slice(0, 3)) {
    if (!candidate.id || !candidate.accesskey) continue;
    try {
      const krcBody = object((await httpRequest(sdk, buildUrl('https://lyrics.kugou.com', '/download', { ver: 1, client: 'pc', id: candidate.id, accesskey: candidate.accesskey, fmt: 'krc', charset: 'utf8' }), { headers: headers('https://www.kugou.com/') })).body);
      const parsed = parseKrc(sdk, decryptKrc(sdk, str(krcBody.content)));
      if (parsed && parsed.lyric) return parsed;
    } catch (_error) { /* 换下一候选 */ }
  }
  return null;
}
async function lyricsGet(request, sdk) {
  const entity = request.entity || {};
  const rid = str(entity.id || entity.providerData && entity.providerData.rid).replace(/^MUSIC_/, '');
  if (!rid) return null;
  // 1) 酷狗 KRC 真逐字（含 language 译文/罗马音），失败再走酷我 lrcx。
  try {
    const krc = await fetchKugouKrcRelay(sdk, entity);
    if (krc) return { rawLrc: krc.lyric, translation: krc.translation || undefined, romanization: krc.romaji || undefined };
  } catch (_error) { /* KRC 不可用，回退 lrcx */ }
  try {
    const word = await fetchNewLyric(sdk, rid, true);
    if (word) return { rawLrc: convertKuwoLrcxToWordLrc(word) };
  } catch (_error) { /* 逐字档不可用，回退 */ }
  try {
    const plain = await fetchNewLyric(sdk, rid, false);
    if (plain) return { rawLrc: plain };
  } catch (_error) { /* 普通档不可用，回退旧接口 */ }
  let rows = [];
  try {
    const response = await httpRequest(sdk, buildUrl('https://www.kuwo.cn', '/openapi/v1/www/lyric/getlyric', { musicId: rid, httpsStatus: 1, plat: 'web_www', from: '' }));
    rows = object(object(response.body).data).lrclist || [];
  } catch (_error) {
    const response = await httpRequest(sdk, buildUrl('https://m.kuwo.cn', '/newh5/singles/songinfoandlrc', { musicId: rid, httpsStatus: 1 }), { headers: headers('https://m.kuwo.cn/') });
    rows = object(object(response.body).data).lrclist || [];
  }
  if (!Array.isArray(rows) || !rows.length) return null;
  return { rawLrc: rows.map((line) => '[' + lrcTime(line.time) + ']' + str(line.lineLyric)).join('\n') };
}

async function commentsList(request, sdk) {
  const entity = request.entity || {};
  const rid = str(entity.id || entity.providerData && entity.providerData.rid).replace(/^MUSIC_/, '');
  if (!rid) return { items: [], nextCursor: null, total: 0 };
  return paginate(request, 'comments:' + rid, async function (page) {
    const response = await httpRequest(sdk, buildUrl('https://music.haitangw.cc', '/pinglun/kwpl.php', { songmid: rid, page }), { headers: headers() });
    const data = object(object(response.body).data);
    const rows = Array.isArray(data.comments) ? data.comments : [];
    const items = rows.map((comment) => ({
      id: str(comment.id) || ('kw_' + rid + '_' + comment.userId),
      nickName: str(comment.userName) || '酷我网友',
      avatar: str(comment.avatar) || undefined,
      comment: str(comment.text),
      like: num(comment.likedCount),
      createAt: num(comment.time) * 1000 || undefined}));
    const maxPage = num(data.maxPage);
    return { items, isEnd: maxPage ? page >= maxPage : items.length < 20, total: num(data.total) || undefined };
  });
}

async function linksResolve(request, sdk) {
  const text = str(request.url).trim();
  const song = text.match(/kuwo\.cn\/(?:play_detail\/|h5app\/#\/musicDetail\?id=)(\d+)/i);
  if (song) return { id: song[1], kind: 'music', type: 'music', providerData: { rid: song[1] } };
  const sheet = text.match(/(?:playlist_detail\/|h5app\/playlist\/|nplserver\.kuwo\.cn\/pl\.svc\?[^#\s]*[?&]pid=)(\d+)/i);
  if (sheet) return { id: sheet[1], kind: 'sheet', type: 'sheet', providerData: { sheetId: sheet[1] } };
  if (/^\d+$/.test(text)) return { id: text, kind: 'sheet', type: 'sheet', providerData: { sheetId: text } };
  return null;
}

async function linksShare(request, sdk) {
  const entity = request.entity || {};
  const rid = str(entity.id || entity.providerData && entity.providerData.rid).replace(/^MUSIC_/, '');
  return rid ? 'https://www.kuwo.cn/play_detail/' + rid : null;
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
    discovery: { charts: discoveryCharts, playlistTags: discoveryPlaylistTags, playlists: discoveryPlaylists, hotSearch: discoveryHotSearch, daily: discoveryDaily },
    media: { prepare: mediaPrepare, resolve: mediaResolve, video: mediaVideo },
    lyrics: { get: lyricsGet },
    comments: { list: commentsList },
    links: { resolve: linksResolve, share: linksShare }}, _test: { buildLyricParams, decodeLyricPayload, fetchNewLyric, convertKuwoLrcxToWordLrc }};
