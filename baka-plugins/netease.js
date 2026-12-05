// @baka-provider 2
'use strict';

const PROVIDER_ID = 'org.hebijunge.netease';
const SOURCE_ID = 'netease.v1';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
const TIMEOUT = 12000;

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
  name: '网易云音乐',
  author: 'hebijunge',
  version: '1.2.7', // [1.2.7 MV 多档与备用链版（2026-12-05）：media.video 新增 api/mv/detail brs 实档表（240/480/720/1080/2160），按请求档降级选流并回传全档 availableVideoQualities；weapi enhance 保留，两路同档不同 URL 时写入 backupUrls；此前只回单实际档、播放期无备用]；[1.2.6 吸收版 2026-12-05] 新增 HYWmusic wy 冗余泳道（103.79.184.97/api/music/url，公益卡密内置）：全矩阵实测免费+会员 128k/320k/flac 真交付（官方 iot*.music.126.net；flac 16bit），flac24bit/hires 无真档 → 仅入普通竞速；[1.2.5 降档治理 2026-12-05] yy.zddyr.top 匿名档降级：同日 3 曲×2 档实测 flac/flac24bit 请求均回 128k/320k mp3（auth=untrusted-no-auth）→ 移出高档竞速，竞速全败后串行兜底一次（fail-closed 校验保留）；普通档 zddyr mp3 仍有效、原竞速位不变；[1.2.4 通道治理 2026-12-04] ikun 410 停用（函数保留）；新增 jfjt 直连与 kangqiovo 同字节镜像入竞速（master→jymaster、atmos→sky、flac/320k/128k 冗余泳道；hires/atmos_plus 拒绝）
  description: '网易云音乐搜索、歌单、榜单、热搜、每日推荐、搜索建议、MV、逐字歌词、评论与第三方整曲播放 provider。',
  capabilities: ['search', 'entities.get', 'collections.get', 'collections.members', 'discovery.charts', 'discovery.playlistTags', 'discovery.playlists', 'discovery.hotSearch', 'discovery.daily', 'discovery.searchSuggestions', 'media.prepare', 'media.resolve', 'media.video', 'lyrics.get', 'comments.list', 'links.resolve', 'links.share'],
  supportedSearchType: ['music', 'album', 'artist', 'sheet', 'lyric'],
  supportedQualities: ['128k', '320k', 'flac', 'hires', 'atmos', 'atmos_plus', 'master'],
  supportedVideoQualities: ['240p', '480p', '720p', '1080p', '4k'],
  primaryKey: ['id', 'neteaseId'],
  userVariables: [
    { key: 'wy_user_id', name: '网易云连接码', hint: '在 https://mc.vsaa.cn/connect 登录后，将 wy_ 开头的连接码填入此处，用于个人每日推荐。', defaultValue: '' },
  ],
  hints: {
    'media.resolve': ['播放默认走 ikun→酷我→星海→海棠→念心第三方链；hires/atmos/atmos_plus/master 仅走 ikun/星海并按 FLAC STREAMINFO 校验位深、采样率与声道。']}};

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

function headers(referer = 'https://music.163.com/') {
  return { 'User-Agent': UA, Referer: referer };
}

async function httpRequest(sdk, url, options) {
  const response = await sdk.http.request(Object.assign({
    url: String(url), method: 'GET', headers: headers(), timeoutMs: TIMEOUT, responseType: 'json'}, options || {}));
  if (response.status < 200 || response.status >= 300) {
    const code = response.status === 401 ? 'authentication_required' : response.status === 403 ? 'permission_denied' : response.status === 429 ? 'rate_limited' : 'temporary_unavailable';
    throw Object.assign(new Error('网易云请求失败：HTTP ' + response.status), { code });
  }
  return response;
}

async function postJson(sdk, url, payload) {
  return httpRequest(sdk, url, {
    method: 'POST',
    headers: Object.assign(headers(), { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload)});
}

function pageLimit(request) {
  return Math.max(1, Math.min(100, Math.trunc(Number(request.limit) || 30)));
}

function decodeCursor(cursor, query, kind) {
  if (cursor == null) return 1;
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('wy1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(4)));
    if (state.q !== query || state.k !== kind || !Number.isSafeInteger(state.page) || state.page < 1) throw new Error();
    return state.page;
  } catch (_error) {
    throw new Error('无效的网易云分页游标');
  }
}

function encodeCursor(query, kind, page) {
  return 'wy1:' + encodeURIComponent(JSON.stringify({ q: query, k: kind, page }));
}

function parseQualities(item) {
  // cloudsearch/pc 用短键 l/h/sq/hr/jm/je；/api/song/detail 用长键 lMusic/hMusic/sqMusic 等。
  // 高档（hr/jm/je）实测 ikun/星海能交付真 FLAC，按 STREAMINFO 守卫解析后带出 size。
  const fields = [
    ['128k', ['l', 'lMusic'], 128000],
    ['192k', ['m', 'mMusic'], 192000],
    ['320k', ['h', 'hMusic'], 320000],
    ['flac', ['sq', 'sqMusic'], 1411000],
    ['hires', ['hr', 'hrMusic'], 2304000],
    ['master', ['jm', 'jmMusic'], 4608000],
    ['atmos', ['je', 'jeMusic'], 1411000],
  ];
  const qualities = {};
  for (const row of fields) {
    if (manifest.supportedQualities.indexOf(row[0]) < 0 && row[0] !== '192k') continue;
    for (const key of row[1]) {
      const value = object(item[key]), size = num(value.size);
      if (size > 0) {
        qualities[row[0]] = { size, bitrate: num(firstValue(value.br, value.bitrate)) || row[2] };
        break;
      }
    }
  }
  // 沉浸环绕 atmos_plus：上游用 sk/sks（it='c51'），官方 wy.js 亦按此解析。
  const sky = object(item.sk);
  const skySize = num(sky.size) > 0 ? sky : (Array.isArray(item.sks) ? item.sks.find(function (row) { return str(row && row.it) === 'c51' && num(row.size) > 0; }) : null);
  if (skySize && manifest.supportedQualities.indexOf('atmos_plus') >= 0) {
    qualities.atmos_plus = { size: num(skySize.size), bitrate: num(firstValue(skySize.br, skySize.bitrate)) || 1411000 };
  }
  // privilege 只补档位声明（无 size），不覆盖上游已有的真实 size。
  const privilege = object(item.privilege);
  const maxBr = num(firstValue(privilege.maxbr, privilege.maxBr));
  const level = str(firstValue(privilege.playMaxbr, privilege.maxBrLevel, privilege.maxbrLevel, privilege.maxBrLevelStr)).toLowerCase();
  const declare = function (key, bitrate) {
    if (manifest.supportedQualities.indexOf(key) < 0 || qualities[key]) return;
    if (maxBr >= bitrate || (level && new RegExp(key === 'master' ? 'jymaster|master' : key === 'atmos_plus' ? 'sky' : key === 'atmos' ? 'jyeffect|effect|immers' : key === 'hires' ? 'hires|hr|hres' : key === 'flac' ? 'lossless|sq|flac' : key === '320k' ? 'exhigh|320|higher' : '128|standard').test(level))) {
      qualities[key] = { bitrate };
    }
  };
  declare('128k', 128000);
  declare('320k', 320000);
  declare('flac', 999000);
  declare('hires', 1999000);
  declare('atmos', 1411000);
  declare('atmos_plus', 1411000);
  declare('master', 4608000);
  // 不伪造缺失档：上游没有该档 size 就不写进 qualities。
  return qualities;
}

function mapTrack(raw) {
  const item = object(raw);
  const id = str(firstValue(item.id, item.songId));
  if (!id) return null;
  const artists = Array.isArray(item.ar) ? item.ar.map((artist) => str(artist && artist.name)).filter(Boolean) : Array.isArray(item.artists) ? item.artists.map((artist) => str(artist && artist.name)).filter(Boolean) : [];
  const album = object(item.al || item.album);
  return {
    id,
    type: 'music',
    title: str(item.name || item.title),
    artist: artists.join(' / ') || str(item.artist),
    album: str(album.name || item.album),
    artwork: str(item.picUrl || album.picUrl) || undefined,
    duration: Math.round(num(firstValue(item.duration, item.dt)) / 1000),
    qualities: parseQualities(item),
    albumId: str(album.id || item.albumId),
    artistId: str(Array.isArray(item.artists) && item.artists[0] && item.artists[0].id || item.artistId),
    mv: str(firstValue(item.mv, item.mvid, item.mvId)) || undefined,
    providerData: { neteaseId: id, mvId: str(firstValue(item.mv, item.mvid, item.mvId)) }};
}

async function enrichQualities(sdk, tracks) {
  const ids = tracks.map(function (track) { return str(track.id); }).filter(function (id) { return /^\d+$/.test(id); });
  if (!ids.length) return;
  const batches = [];
  for (let offset = 0; offset < ids.length; offset += 10) batches.push(ids.slice(offset, offset + 10));
  await Promise.all(batches.map(async function (batch) {
    await Promise.all(batch.map(async function (id) {
      try {
        const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/song/music/detail/get', { songId: id }));
        const body = object(response.body), detail = object(body.data);
        if (num(body.code) !== 200 || !detail.songId || str(detail.songId) !== id) return;
        const track = tracks.find(function (row) { return str(row.id) === id; });
        if (!track) return;
        const extra = parseQualities(detail);
        for (const key of Object.keys(extra)) {
          if (!track.qualities[key]) track.qualities[key] = extra[key];
        }
      } catch (_error) { /* 详情补全失败不影响搜索主结果 */ }
    }));
  }));
}

async function search(request, sdk) {
  const query = str(request.query).trim(), kind = str(request.kind || 'music');
  if (!query) return { items: [], nextCursor: null, total: 0 };
  const type = kind === 'lyric' ? 1006 : kind === 'music' ? 1 : kind === 'album' ? 10 : kind === 'artist' ? 100 : kind === 'sheet' ? 1000 : 0;
  if (!type) return { items: [], nextCursor: null, total: 0 };
  return paginate(request, 'search:' + kind + ':' + query + ':' + str(request.sort || 'relevance') + ':wy:2026-11-28:public', async function (page) {
    const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/cloudsearch/pc', { s: query, type, limit: 100, offset: (page - 1) * 100 }));
    const result = object(object(response.body).result), rows = Array.isArray(kind === 'album' ? result.albums : kind === 'artist' ? result.artists : kind === 'sheet' ? result.playlists : result.songs) ? (kind === 'album' ? result.albums : kind === 'artist' ? result.artists : kind === 'sheet' ? result.playlists : result.songs) : [];
    const total = num(firstValue(result.albumCount, result.artistCount, result.playlistCount, result.songCount));
    const items = rows.map(function (raw) {
      if (kind === 'album') return mapAlbum(raw);
      if (kind === 'artist') return mapArtist(raw);
      if (kind === 'sheet') return mapSheet(raw);
      const track = mapTrack(raw), text = (Array.isArray(raw.lyrics) ? raw.lyrics.join('\n') : str(raw.lyrics && raw.lyrics.txt)).replace(/<\/?b>/g, '');
      if (track) track.providerData.lyric = text;
      return track;
    }).filter(Boolean);
    if ((kind === 'music' || kind === 'lyric') && items.length) await enrichQualities(sdk, items);
    return { items, total: total || undefined, isEnd: total ? page * 100 >= total : rows.length < 100 };
  });
}

async function entitiesGet(request, sdk) {
  const entity = request.entity || {};
  const type = str(entity.type || entity.kind);
  if (type && type !== 'music' && type !== 'track') return collectionsGet(request, sdk);
  if (entity.title && entity.providerData && entity.providerData.neteaseId) return entity;
  const id = str(entity.id || entity.providerData && entity.providerData.neteaseId);
  if (!id) return null;
  const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/song/detail', { ids: '[' + id + ']' }));
  const rows = object(response.body).songs;
  return Array.isArray(rows) && rows[0] ? mapTrack(rows[0]) : null;
}

function requestedQuality(value) {
  if (value === undefined || value === null || value === '') return '128k';
  const quality = str(value).toLowerCase();
  if (quality === '128k' || quality === 'standard' || quality === 'low') return '128k';
  if (quality === '320k' || quality === 'high' || quality === 'highest') return '320k';
  if (quality === 'flac' || quality === 'lossless' || quality === 'super') return 'flac';
  if (quality === 'hires' || quality === 'hr') return 'hires';
  if (quality === 'atmos') return 'atmos';
  if (quality === 'atmos_plus') return 'atmos_plus';
  if (quality === 'master' || quality === 'jymaster') return 'master';
  throw makeError('quality_unavailable', '网易云 provider 仅支持 128k/320k/flac/hires/atmos/atmos_plus/master');
}

function bitrateBps(value) {
  const raw = num(value);
  return raw > 0 && raw <= 1000 ? raw * 1000 : raw;
}

function sizeValue(value) {
  if (typeof value === 'number') return num(value);
  const match = /([0-9]+(?:\.[0-9]+)?)\s*(B|KB|MB|GB)/i.exec(str(value));
  if (!match) return 0;
  const scale = { B: 1, KB: 1024, MB: 1048576, GB: 1073741824 }[match[2].toUpperCase()];
  return Math.round(Number(match[1]) * scale);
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
  let flac = null;
  if (isFlac && bytes.length >= 42 && (bytes[4] & 0x7f) === 0) {
    const si = bytes.subarray(8, 42);
    const sampleRate = (si[10] << 12) | (si[11] << 4) | (si[12] >> 4);
    flac = {
      sampleRate,
      channels: ((si[12] >> 1) & 0x07) + 1,
      bits: (((si[12] & 0x01) << 4) | (si[13] >> 4)) + 1,
    };
  }
  return {
    total,
    isFlac,
    isMp3: !!(bytes && ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0))),
    flac,
  };
}

async function validateCandidate(sdk, raw, quality, expectedDuration, source) {
  const data = object(raw);
  const url = str(firstValue(data.url, data.playUrl, data.play_url));
  if (!/^https?:\/\//.test(url)) throw makeError('track_unavailable', source + ' 未返回可用直链');
  const probe = await probeMedia(sdk, url);
  const format = str(data.format).toLowerCase();
  let actualQuality = str(firstValue(data.quality, data.actualQuality)).toLowerCase();
  if (!actualQuality) actualQuality = format === 'flac' ? 'flac' : (bitrateBps(firstValue(data.br, data.bitrate)) >= 320000 ? '320k' : '128k');
  if (actualQuality === '192k') throw makeError('quality_unavailable', source + ' 返回未确认的 192k');
  const HI = ['hires', 'atmos', 'atmos_plus', 'master'];
  if (HI.includes(quality)) {
    // 高档必须是真 FLAC，并按实测 STREAMINFO 判定；链返回的档名只是候选，不能单独采信。
    if (!probe.isFlac || !probe.flac || !probe.flac.sampleRate) throw makeError('quality_unavailable', source + ' 高档未返回可解析的 FLAC');
    const { sampleRate: sr, bits, channels: ch } = probe.flac;
    let ok = false;
    if (quality === 'hires') ok = bits >= 24;
    else if (quality === 'master') ok = bits >= 24 && sr >= 176400;
    else if (quality === 'atmos') ok = ch >= 6;
    else if (quality === 'atmos_plus') ok = bits >= 24 && sr >= 88200;
    if (!ok) throw makeError('quality_unavailable', source + ' 高档位实测元数据不达标（' + sr + 'Hz/' + bits + 'bit/' + ch + 'ch）');
    // 链若把高档请求降级成普通 lossless，拒绝收下。
    if (actualQuality === 'flac' || actualQuality === 'lossless' || actualQuality === '128k' || actualQuality === '320k') {
      throw makeError('quality_unavailable', source + ' 高档请求被降级为 ' + actualQuality);
    }
    actualQuality = quality;
  } else if (quality === 'flac') {
    if (actualQuality !== 'flac' || format === 'mp3' || !probe.isFlac) throw makeError('quality_unavailable', source + ' FLAC 格式或魔数不符合');
  } else {
    if (actualQuality === 'flac' || probe.isFlac || !probe.isMp3) throw makeError('quality_unavailable', source + ' 有损档格式不符合');
    if (quality === '320k' && actualQuality !== '320k') throw makeError('quality_unavailable', source + ' 将 320k 请求降档');
  }
  const duration = num(firstValue(data.duration, data.time)) || expectedDuration;
  const size = sizeValue(firstValue(data.size, data.Size)) || probe.total;
  if (duration > 0 && duration < 60) throw makeError('track_unavailable', source + ' 返回试听片段');
  if (expectedDuration > 0 && duration > 0 && Math.abs(duration - expectedDuration) > expectedDuration * 0.1) throw makeError('track_unavailable', source + ' 时长与目标曲目不符');
  if (quality === '320k' && size > 0 && duration > 0 && (size * 8 / duration) < 200000) throw makeError('quality_unavailable', source + ' 320k 媒体体积符合低档或试听');
  return { url: url.replace(/^http:\/\//i, 'https://'), headers: headers(), quality: actualQuality, actualQuality, size: size || undefined, duration, source };
}

async function resolveIkun(sdk, id, quality, expectedDuration) {
  // [1.2.4 DISABLED 2026-12-04] c.wwwweb.top 全源实测 HTTP 410「外部接口已停用，请使用官方客户端」→ 暂时不启用（函数体保留）
  throw makeError('track_unavailable', 'ikun-wy disabled 2026-12-04: 410 外部接口已停用');
  const response = await postJson(sdk, 'https://c.wwwweb.top/music/url', { source: 'wy', musicId: id, quality });
  return validateCandidate(sdk, response.body, quality, expectedDuration, 'ikun');
}

async function resolveIkunWithRetry(sdk, id, quality, expectedDuration) {
  try {
    return await resolveIkun(sdk, id, quality, expectedDuration);
  } catch (error) {
    if (!error || !['quality_unavailable', 'track_unavailable'].includes(error.code)) throw error;
    return await resolveIkun(sdk, id, quality, expectedDuration);
  }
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
  const encrypted = quality === 'hires' || quality === 'master';
  const br = encrypted ? (quality === 'hires' ? '4000kflac' : '20900kmflac') : quality === 'flac' ? '2000kflac' : quality === '320k' ? '320kmp3' : '128kmp3';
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
    return {
      url: str(data.url).replace(/^http:\/\//i, 'https://'), ekey, format: 'mflac',
      quality, actualQuality: quality, bitrate: num(data.bitrate) * 1000,
      duration: duration || undefined, source: 'kuwo',
    };
  }
  return validateCandidate(sdk, body.data, quality, expectedDuration, 'kuwo');
}

async function resolveZddyr(sdk, id, quality, expectedDuration) {
  const response = await httpRequest(sdk, buildUrl('https://yy.zddyr.top', '/lx/api/', { source: 'netease', songmid: id, quality }));
  return validateCandidate(sdk, response.body, quality, expectedDuration, 'zddyr');
}

// [1.2.6 吸收 2026-12-05] HYWmusic wy 冗余泳道（103.79.184.97/api/music/url，公益卡密内置）。
// 全矩阵实测免费+会员 128k/320k/flac 真交付（官方 iot*.music.126.net；flac 16bit fLaC），
// flac24bit/hires 无真档 → 仅接入普通竞速，不进高档（hires/atmos/master 需 24bit/多声道）。
async function resolveHyw(sdk, id, quality, expectedDuration) {
  if (!['128k', '320k', 'flac'].includes(quality)) throw makeError('quality_unavailable', 'hyw 不支持档位 ' + quality);
  const key = '6C1F-53W0-GRKI-EVFG';
  const response = await httpRequest(sdk, buildUrl('http://103.79.184.97', '/api/music/url', { source: 'wy', songId: id, quality, key }), {
    headers: Object.assign(headers(), { 'X-Card-Key': key, 'User-Agent': 'lx-music' }),
  });
  return validateCandidate(sdk, response.body, quality, expectedDuration, 'hyw');
}

async function resolveHaitang(sdk, id, quality, expectedDuration) {
  const level = quality === 'flac' ? 'lossless' : quality === '320k' ? 'exhigh' : 'standard';
  const response = await httpRequest(sdk, buildUrl('https://musicapi.haitangw.net', '/music/wy_song_kw.php', { type: 'json', level, id }));
  const body = object(response.body);
  return validateCandidate(sdk, firstValue(body.data, body), quality, expectedDuration, 'haitang');
}

async function resolveNianxin(sdk, id, quality, expectedDuration) {
  const level = quality === 'flac' ? 'lossless' : quality === '320k' ? 'exhigh' : 'standard';
  const response = await httpRequest(sdk, buildUrl('https://mcp.nianxinxz.com', '/share/ceshi/wy.php', { level, id }));
  const body = object(response.body);
  return validateCandidate(sdk, firstValue(body.data, body), quality, expectedDuration, 'nianxin');
}

// [1.2.4 吸收 2026-12-04] jfjt 直连与 kangqiovo 同字节镜像（用户新规则：当日可用即入竞速、冗余也吸收）。
// master→jymaster 真 24bit/192kHz；atmos→sky 真 16bit/44.1kHz/6ch；flac/320k/128k 冗余泳道。
// hires/atmos_plus 无真实档位，显式拒绝不虚标；候选仍由 validateCandidate 做魔数/位深/时长 fail-closed 复核。
async function resolveJfjtLike(sdk, base, referer, label, id, quality, expectedDuration) {
  if (quality === 'hires' || quality === 'atmos_plus') throw makeError('quality_unavailable', label + ' 不提供 ' + quality);
  const level = quality === 'master' ? 'jymaster' : quality === 'atmos' ? 'sky' : quality === 'flac' ? 'lossless' : quality === '320k' ? 'exhigh' : 'standard';
  const response = await httpRequest(sdk, base, {
    method: 'POST',
    headers: Object.assign(headers(referer), { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ url: id, level: level, type: 'json' })});
  const body = object(response.body), data = object(body.data);
  const url = str(data.url);
  if (!/^https?:\/\//.test(url)) throw makeError('track_unavailable', label + ' 未返回可用直链');
  const format = level === 'lossless' || quality === 'master' || quality === 'atmos' ? 'flac' : 'mp3';
  return validateCandidate(sdk, { url: url, actualQuality: quality, format: format }, quality, expectedDuration, label);
}
async function resolveJfjt(sdk, id, quality, expectedDuration) {
  return resolveJfjtLike(sdk, 'https://dm.jfjt.cc/Song_V1', 'https://dm.jfjt.cc/', 'jfjt', id, quality, expectedDuration);
}
async function resolveKangqiovo(sdk, id, quality, expectedDuration) {
  return resolveJfjtLike(sdk, 'https://ncm.kangqiovo.com/Song_V1', 'https://ncm.kangqiovo.com/', 'kangqiovo', id, quality, expectedDuration);
}

const RACE_STEP_MS = 150;
const RACE_HEADROOM_MS = 100;
const RACE_STEP_MAX = 800;
const RACE_STATS = Object.create(null);

function raceKey(quality, tag) { return str(quality) + '|' + str(tag); }

function raceRecord(quality, tag, ok, elapsed) {
  const key = raceKey(quality, tag);
  const stat = RACE_STATS[key] || { successes: 0, consecutiveFailures: 0, ewma: 0, cooldownUntil: 0 };
  stat.ewma = stat.ewma ? stat.ewma * 0.7 + elapsed * 0.3 : elapsed;
  if (ok) {
    stat.successes++;
    stat.consecutiveFailures = 0;
    stat.cooldownUntil = 0;
  } else {
    stat.consecutiveFailures++;
    if (stat.consecutiveFailures >= 2) stat.cooldownUntil = Date.now() + 60000;
  }
  RACE_STATS[key] = stat;
  return stat;
}

// 冷却的通道推迟到链尾；其余按实测耗时（≥3 次成功后才有资格）由快到慢排序。
function rankTasks(tasks, quality) {
  const now = Date.now();
  const ranked = tasks.map(function (task, index) {
    const stat = RACE_STATS[raceKey(quality, task.tag)];
    const cooling = !!(stat && stat.cooldownUntil > now);
    const eligible = !!(stat && stat.successes >= 3 && !cooling);
    return { task, index, cooling, eligible, ewma: stat && stat.ewma || 0 };
  }).sort(function (a, b) {
    if (a.cooling !== b.cooling) return a.cooling ? 1 : -1;
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (a.eligible && b.eligible) return a.ewma - b.ewma || a.index - b.index;
    return a.index - b.index;
  });
  // 冷却通道本轮退出；只有全部通道都在冷却时才保留，避免无链可用。
  const usable = ranked.filter(function (entry) { return !entry.cooling; });
  return (usable.length ? usable : ranked).map(function (entry) { return entry.task; });
}

function errorPriority(error) {
  const order = ['rate_limited', 'quality_unavailable', 'temporary_unavailable', 'authentication_required', 'permission_denied', 'track_unavailable'];
  const index = order.indexOf(error && error.code);
  return index === -1 ? order.length : index;
}

function preferredError(errors) {
  let selected = null;
  for (const error of errors) {
    if (!error) continue;
    if (!selected || errorPriority(error) < errorPriority(selected)) selected = error;
  }
  return selected;
}

// delay 是上位独占窗口：上位失败立即启动下一位；窗口到期仍无结果才启动下一位。
// 首胜通过 generation 失效其余任务；sdk.http 无 signal，已发出的请求必须排空后才返回。
function racePriority(tasks) {
  return new Promise((resolve, reject) => {
    const state = { generation: 0, settled: false };
    const errors = [];
    let active = 0, nextIndex = 0, nextTimer = null, winner = null;
    const clearNextTimer = () => { if (nextTimer !== null) { clearTimeout(nextTimer); nextTimer = null; } };
    const finishIfReady = () => {
      if (active !== 0) return;
      clearNextTimer();
      if (state.settled) resolve(winner);
      else if (nextIndex >= tasks.length) reject(preferredError(errors) || new Error('所有播放通道均失败'));
    };
    const armNext = (honorDelay) => {
      if (state.settled || nextIndex >= tasks.length) { finishIfReady(); return; }
      const delay = honorDelay ? Math.max(0, num(tasks[nextIndex].delay)) : 0;
      if (delay === 0) launch(nextIndex);
      else nextTimer = setTimeout(() => { nextTimer = null; launch(nextIndex); }, delay);
    };
    const launch = (index) => {
      if (state.settled || index !== nextIndex || index >= tasks.length) return;
      const task = tasks[index], generation = state.generation;
      nextIndex++;
      active++;
      const context = { cancelled: () => state.settled || state.generation !== generation };
      armNext(true);
      Promise.resolve().then(() => task.run(context)).then((value) => {
        active--;
        if (!state.settled) {
          if (value !== null && value !== undefined) {
            state.settled = true;
            state.generation++;
            winner = value;
            clearNextTimer();
          } else errors.push(makeError('track_unavailable', '播放通道未返回结果'));
        }
        if (!state.settled && active === 0 && nextIndex < tasks.length) { clearNextTimer(); launch(nextIndex); }
        finishIfReady();
      }, (error) => {
        active--;
        if (!state.settled) errors.push(error || new Error('播放通道失败'));
        if (!state.settled && active === 0 && nextIndex < tasks.length) { clearNextTimer(); launch(nextIndex); }
        finishIfReady();
      });
    };
    armNext(true);
  });
}

async function mediaResolve(request, sdk) {
  const entity = request.entity || {};
  const id = str(entity.id || entity.providerData && entity.providerData.neteaseId);
  if (!id) throw makeError('track_unavailable', '网易云条目缺少 id');
  const quality = requestedQuality(request.quality);
  const expectedDuration = num(entity.duration);
  const hi = ['hires', 'atmos', 'atmos_plus', 'master'].includes(quality);
  // 高档只走实测能交付真 FLAC 的 ikun/星海；酷我 mflac 加密流仅用于 hires/master（宿主可解密）。
  // atmos/atmos_plus 必须多声道/高采样 FLAC，酷我加密档无法满足，禁止兜底；酷我/海棠/念心明文链亦会降级，禁止兜底。
  const kuwoHi = quality === 'hires' || quality === 'master' ? [{ tag: 'kuwo', run: () => resolveKuwo(sdk, entity, quality, expectedDuration) }] : [];
  // [1.2.4 2026-12-04 用户修订吸收规则] 当日可用即入竞速、冗余镜像也吸收；ikun 410 移出（函数保留）
  // [1.2.5 降档治理 2026-12-05] zddyr 匿名档降级（flac/flac24bit 请求回 128k/320k mp3）→ 移出高档与 flac 竞速，
  // racePriority 全败后串行兜底一次（128k/320k 档 mp3 仍有效，保留在原竞速位）
  const rawTasks = hi
    ? [{ tag: 'jfjt', run: () => resolveJfjt(sdk, id, quality, expectedDuration) },
       { tag: 'kangqiovo', run: () => resolveKangqiovo(sdk, id, quality, expectedDuration) },
       ...kuwoHi]
    : [{ tag: 'jfjt', run: () => resolveJfjt(sdk, id, quality, expectedDuration) },
       { tag: 'kangqiovo', run: () => resolveKangqiovo(sdk, id, quality, expectedDuration) },
       { tag: 'hyw', run: () => resolveHyw(sdk, id, quality, expectedDuration) },
       { tag: 'kuwo', run: () => resolveKuwo(sdk, entity, quality, expectedDuration) },
       // [1.2.5 降档治理 2026-12-05] zddyr 匿名档降级：flac 请求回 mp3 → flac 档移出竞速、转串行链尾；
       // 128k/320k 档 mp3 仍有效，竞速位保留
       ...(quality === 'flac' ? [] : [{ tag: 'zddyr', run: () => resolveZddyr(sdk, id, quality, expectedDuration) }]),
       { tag: 'haitang', run: () => resolveHaitang(sdk, id, quality, expectedDuration) },
       { tag: 'nianxin', run: () => resolveNianxin(sdk, id, quality, expectedDuration) }];
  // 高档只走实测能交付真 FLAC 的 jfjt/kangqiovo/星海；酷我/海棠/念心会降级，禁止兜底。
  const tasks = rankTasks(rawTasks, quality).map(function (task, rank) {
    return { tag: task.tag, delay: rank <= 0 ? 0 : Math.min(RACE_STEP_MAX, RACE_HEADROOM_MS + (rank - 1) * RACE_STEP_MS),
      run: async (context) => {
        const started = Date.now();
        try {
          const value = await task.run();
          raceRecord(quality, task.tag, true, Date.now() - started);
          return value;
        } catch (error) {
          raceRecord(quality, task.tag, false, Date.now() - started);
          if (error && ['rate_limited', 'authentication_required', 'permission_denied'].includes(error.code) && !context.cancelled()) throw error;
          return null;
        }
      } };
  });
  let result;
  try {
    result = await racePriority(tasks);
  } catch (error) {
    if (error && ['rate_limited', 'authentication_required', 'permission_denied'].includes(error.code)) throw error;
    // [1.2.5 降档治理 2026-12-05] 高档/flac 竞速全败后，zddyr 作为串行链尾兜底再试一次；
    // 其 fail-closed 校验（真 FLAC/位深/时长）仍生效，降档 mp3 会被拒收后按原错误上抛
    if (hi || quality === 'flac') {
      try {
        const fallback = await resolveZddyr(sdk, id, quality, expectedDuration);
        if (fallback) return fallback;
      } catch (_) { /* 仍失败：按竞速全败错误上抛 */ }
    }
    throw makeError(hi ? 'quality_unavailable' : 'track_unavailable',
      (hi ? '网易云高档位不可用：' : '网易云第三方链全部失败：') + str(error && error.message || error));
  }
  if (!result) throw makeError(hi ? 'quality_unavailable' : 'track_unavailable', '网易云取链未返回结果');
  return result;
}

async function collectionsGet(request, sdk) {
  const entity = request && request.entity;
  if (!entity) return null;
  const type = str(entity.type || entity.kind), id = str(entity.id);
  if (/^wy-daily(?:-\d{4}-\d{2}-\d{2})?$/i.test(id) || entity.providerData && entity.providerData.dailyId || /^wy-daily/i.test(str(entity.providerData && entity.providerData.dailyId))) {
    const daily = await loadDailySheet(sdk);
    if (daily.state !== 'ready') throw makeError('authentication_required', '每日推荐暂不可用：' + daily.state);
    return daily.sheetItem;
  }
  if (type === 'sheet' || type === 'chart') {
    const playlist = await playlistDetail(sdk, id, 1);
    const details = mapSheet(Object.assign({}, playlist, { id: playlist.id || id }));
    if (!details) return null;
    return type === 'chart' ? Object.assign({}, entity, details, { type: 'chart', kind: 'chart' }) : details;
  }
  if (type === 'album') {
    const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/v1/album/' + id)), album = object(object(response.body).album);
    return mapAlbum(album);
  }
  if (type === 'artist') {
    const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/artist/' + id)), artist = object(object(response.body).artist);
    return mapArtist(artist);
  }
  return null;
}
function mapAlbum(raw) {
  const item = object(raw), id = str(item.id);
  if (!id) return null;
  return { id, type: 'album', kind: 'album', title: str(item.name), artist: str(item.artist && item.artist.name || item.artist), artwork: str(item.picUrl), worksNum: num(item.size), providerData: { albumId: id } };
}
function normalizeArtistImage(value) {
  const raw = str(value).trim();
  if (!raw) return '';
  if (!/^(?:https?:)?\/\/[^/?#]+\.music\.126\.net\//i.test(raw)) return raw;
  const hashAt = raw.indexOf('#'), hash = hashAt < 0 ? '' : raw.slice(hashAt), main = hashAt < 0 ? raw : raw.slice(0, hashAt);
  const queryAt = main.indexOf('?'), base = queryAt < 0 ? main : main.slice(0, queryAt);
  const query = (queryAt < 0 ? [] : main.slice(queryAt + 1).split('&').filter(Boolean)).filter(function (part) { return !/^param=/i.test(part); });
  query.push('param=500y500');
  return base + '?' + query.join('&') + hash;
}
function pickArtistAvatar(item) {
  const candidates = [item.img1v1Url, item.picUrl, item.cover, item.avatar, item.img1v1, item.img1, item.pic];
  for (const raw of candidates) {
    const text = str(raw).trim();
    if (!text || text.includes('5639395138885805') || /default/i.test(text)) continue;
    return normalizeArtistImage(text);
  }
  return '';
}
function mapArtist(raw) {
  const item = object(raw), id = str(item.id);
  if (!id) return null;
  const name = str(item.name);
  // 单曲数与专辑数是两个独立统计，不能用 worksNum 同时冒充两者（官方 wy.js 亦如此）。
  return {
    id, type: 'artist', kind: 'artist', title: name, name,
    artwork: pickArtistAvatar(item) || undefined,
    worksNum: num(item.albumSize || item.musicSize),
    musicSize: num(item.musicSize), albumSize: num(item.albumSize),
    songCount: num(item.musicSize), albumCount: num(item.albumSize),
    providerData: { artistId: id },
  };
}
function mapSheet(raw) {
  const item = object(raw), id = str(item.id);
  if (!id) return null;
  return { id, type: 'sheet', kind: 'sheet', title: str(item.name), artist: str(item.creator && item.creator.nickname || item.artist), artwork: str(item.coverImgUrl || item.picUrl), description: str(item.description), worksNum: num(item.trackCount), playCount: num(item.playCount) || undefined, providerData: { sheetId: id } };
}
function decodePageCursor(cursor, key, capability) {
  if (cursor == null) return { key, page: 1, offset: 0, cap: capability };
  try {
    if (typeof cursor !== 'string' || !cursor.startsWith('wyp1:')) throw new Error();
    const state = JSON.parse(decodeURIComponent(cursor.slice(5)));
    if (!state || state.key !== key || state.cap !== capability || state.source !== '2026-11-28' || state.account !== 'public' || !Number.isSafeInteger(state.page) || state.page < 1 || !Number.isSafeInteger(state.offset) || state.offset < 0) throw new Error();
    return state;
  } catch (_error) { throw makeError('temporary_unavailable', '网易云分页游标无效，请从第一页重试'); }
}
function encodePageCursor(key, page, offset, capability) { return 'wyp1:' + encodeURIComponent(JSON.stringify({ key, page, offset, cap: capability, source: '2026-11-28', account: 'public' })); }
async function paginate(request, key, fetchPage, capability) {
  const state = decodePageCursor(request && request.cursor, key, capability || key.split(':')[0]), limit = pageLimit(request), page = await fetchPage(state.page);
  const rows = Array.isArray(page.items) ? page.items : [], items = rows.slice(state.offset, state.offset + limit), nextOffset = state.offset + items.length;
  let nextCursor = null;
  if (nextOffset < rows.length) nextCursor = encodePageCursor(key, state.page, nextOffset, state.cap);
  else if (page.isEnd === false) { if (!items.length) throw makeError('temporary_unavailable', '网易云上游分页未前进'); nextCursor = encodePageCursor(key, state.page + 1, 0, state.cap); }
  const result = { items, nextCursor };
  if (Number.isSafeInteger(page.total) && page.total >= 0) result.total = page.total;
  return result;
}
async function songDetails(sdk, ids) {
  if (!ids.length) return [];
  const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/song/detail', { ids: JSON.stringify(ids) }));
  const rows = object(response.body).songs;
  return Array.isArray(rows) ? rows.map(mapTrack).filter(Boolean) : [];
}
async function playlistDetail(sdk, id, count) {
  let response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/v6/playlist/detail', { id, n: count || 1000, s: 0 }));
  let body = object(response.body), playlist = object(body.playlist || body.result);
  if (!playlist.id && !Array.isArray(playlist.trackIds) && !Array.isArray(playlist.tracks)) {
    response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/playlist/detail', { id, n: count || 1000, s: 0 }));
    body = object(response.body);
    playlist = object(body.playlist || body.result);
  }
  return playlist;
}
async function collectionsMembers(request, sdk) {
  const entity = request && request.entity || {}, data = object(entity.providerData), type = str(entity.type || entity.kind), id = str(entity.id), kind = str(request.kind || 'music');
  if (/^wy-daily(?:-\d{4}-\d{2}-\d{2})?$/i.test(id) || /^wy-daily/i.test(str(data.dailyId))) {
    const daily = await loadDailySheet(sdk);
    if (daily.state !== 'ready') throw makeError('authentication_required', '每日推荐暂不可用：' + daily.state);
    const tracks = daily.tracks, state = decodePageCursor(request && request.cursor, 'wy-daily:' + id + ':' + kind, 'collections.members'), limit = pageLimit(request);
    const items = tracks.slice(state.offset, state.offset + limit), nextOffset = state.offset + items.length, dailyTotal = tracks.length;
    const result = { items, nextCursor: nextOffset < tracks.length ? encodePageCursor('wy-daily:' + id + ':' + kind, state.page, nextOffset, 'collections.members') : null, total: dailyTotal };
    result.entity = daily.sheetItem;
    return result;
  }
  const result = await paginate(request, 'collection:' + type + ':' + id + ':' + kind, async function (page) {
    if (type === 'album') {
      const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/v1/album/' + id));
      const body = object(response.body), album = object(body.album), songs = Array.isArray(body.songs) ? body.songs : Array.isArray(album.songs) ? album.songs : [];
      return { items: songs.map(mapTrack).filter(Boolean), isEnd: true, total: songs.length };
    }
    if (type === 'artist') {
      // 官方旧端点 /api/artist/songs 与 /api/artist/albums?id= 实测分别返回 0 首 / HTTP 400；
      // 真实可用的是 /api/v1/artist/songs（查询参数）与路径式 /api/artist/albums/{id}。
      const url = kind === 'album'
        ? buildUrl('https://music.163.com', '/api/artist/albums/' + encodeURIComponent(id), { limit: 100, offset: (page - 1) * 100 })
        : buildUrl('https://music.163.com', '/api/v1/artist/songs', { id, limit: 100, offset: (page - 1) * 100 });
      const response = await httpRequest(sdk, url);
      const body = object(response.body), rows = Array.isArray(kind === 'album' ? body.hotAlbums : body.songs) ? (kind === 'album' ? body.hotAlbums : body.songs) : [];
      // 专辑接口每页通常返回 20~50 张，用上游 more 判定页尾，不能按 length<100 提前判尾。
      const isEnd = typeof body.more === 'boolean' ? !body.more : rows.length < 100;
      return { items: rows.map(function (raw) { return kind === 'album' ? mapAlbum(raw) : mapTrack(raw); }).filter(Boolean), isEnd, total: num(body.artist && body.artist.albumSize || body.artist && body.artist.musicSize) || undefined };
    }
    if (type === 'sheet' || type === 'chart') {
      const playlist = await playlistDetail(sdk, id, 1000), ids = Array.isArray(playlist.trackIds) ? playlist.trackIds.map(function (row) { return row.id; }) : Array.isArray(playlist.tracks) ? playlist.tracks.map(function (row) { return row.id; }) : [], start = (page - 1) * 100, slice = ids.slice(start, start + 100);
      return { items: await songDetails(sdk, slice), isEnd: start + slice.length >= ids.length, total: ids.length };
    }
    throw makeError('track_unavailable', '网易云不支持的集合类型');
  });
  result.entity = entity;
  return result;
}
async function discoveryCharts(request, sdk) {
  return paginate(request, 'charts', async function () {
    const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/toplist'));
    const rows = Array.isArray(object(response.body).list) ? object(response.body).list : [], items = rows.map(function (row) { return { id: str(row.id), type: 'chart', kind: 'chart', title: str(row.name), description: str(row.description), artwork: str(row.coverImgUrl), providerData: { sheetId: str(row.id) } }; });
    return { items, isEnd: true};
  });
}
async function discoveryPlaylistTags(request, sdk) {
  return paginate(request, 'playlist-tags', async function () {
    const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/playlist/catalogue'));
    const body = object(response.body), items = [];
    for (const group of ['全部', '华语', '欧美', '日语', '韩语', '粤语']) items.push({ id: group, title: group });
    for (const row of Array.isArray(body.sub) ? body.sub : []) items.push({ id: str(row.name), title: str(row.name), group: str(row.category) });
    return { items, isEnd: true};
  });
}
async function discoveryPlaylists(request, sdk) {
  const tag = str(request.tag && request.tag.id || request.tag || '全部');
  return paginate(request, 'playlists:' + tag, async function (page) {
    const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/playlist/list', { cat: tag, limit: 50, offset: (page - 1) * 50, order: 'hot' })), body = object(response.body), rows = Array.isArray(body.playlists) ? body.playlists : [];
    return { items: rows.map(mapSheet).filter(Boolean), isEnd: !body.more, total: num(body.total) || undefined };
  });
}
async function discoveryHotSearch(request, sdk) {
  return paginate(request, 'hot-search', async function () {
    const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/search/hot', { type: 1111 })), rows = object(object(response.body).result).hots, items = Array.isArray(rows) ? rows.map(function (row) { return str(row.first || row.searchWord); }).filter(Boolean) : [];
    return { items, isEnd: true};
  });
}
async function discoverySearchSuggestions(request, sdk) {
  const query = str(request.query).trim();
  return paginate(request, 'suggest:' + query, async function () {
    if (!query) return { items: [], isEnd: true };
    const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/search/suggest/web', { s: query }));
    const result = object(object(response.body).result), items = [], seen = new Set();
    for (const group of ['songs', 'artists', 'albums', 'playlists']) {
      const rows = Array.isArray(result[group]) ? result[group] : [];
      for (const row of rows) {
        const word = str(row && (row.name || row.title));
        if (word && !seen.has(word)) { seen.add(word); items.push(word); }
      }
    }
    return { items, isEnd: true };
  }, 'discovery.searchSuggestions');
}

const DAILY_CONNECT_URL = 'https://mc.vsaa.cn/connect?platform=wy';
const DAILY_API = 'https://mc.vsaa.cn/api/wy/recommendations/daily';
function dailyImage(value) {
  const raw = str(value);
  if (!/^(https?:)?\/\//.test(raw)) return '';
  return raw.replace(/^http:\/\//i, 'https:').replace(/^\/\//, 'https:');
}
async function loadDailySheet(sdk) {
  const base = { title: '每日推荐', accountName: '网易云音乐', connectUrl: DAILY_CONNECT_URL };
  const token = str(object(sdk.settings).wy_user_id).trim();
  if (!token) return Object.assign(base, { state: 'unconfigured' });
  if (!/^wy_[a-f0-9]{48}$/.test(token)) return Object.assign(base, { state: 'login_required' });
  let body;
  try {
    const response = await httpRequest(sdk, DAILY_API, { headers: Object.assign(headers(), { 'X-User-Id': token }), timeoutMs: 60000 });
    body = object(response.body);
  } catch (_error) {
    return Object.assign(base, { state: 'error' });
  }
  if (num(body.code) !== 0 && body.code !== 0) {
    const loginCodes = [-100, 401, 403, 1001, 1005, 28010];
    return Object.assign(base, { state: loginCodes.indexOf(body.code) >= 0 ? 'login_required' : 'error' });
  }
  const data = object(body.data);
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const refreshAt = num(data.refresh_at);
  if (data.date !== today || !Array.isArray(data.tracks) || !refreshAt || refreshAt <= Date.now()) {
    return Object.assign(base, { state: 'updating' });
  }
  const tracks = data.tracks.filter((row) => /^[1-9]\d*$/.test(str(object(row).id))).map(function (row) {
    const item = object(row);
    return mapTrack({
      id: item.id,
      name: str(firstValue(item.title, item.name)),
      artists: firstValue(item.artists, item.ar, []),
      album: Object.assign({}, object(item.album || item.al), { picUrl: dailyImage(firstValue(item.cover, object(item.album || item.al).picUrl)) }),
      duration: firstValue(item.duration_ms, item.duration),
    });
  }).filter(Boolean);
  const artwork = dailyImage(data.cover) || (tracks.find((t) => t.artwork) || {}).artwork || '';
  const title = str(data.title) || base.title;
  const sheetItem = {
    id: 'wy-daily-' + data.date, type: 'sheet', kind: 'sheet', title,
    artist: base.accountName, artwork: artwork || undefined, coverImg: artwork || undefined,
    description: str(data.description) || '根据你的音乐偏好，每天更新推荐歌曲。',
    worksNum: tracks.length, musicList: tracks,
  };
  return Object.assign(base, { state: 'ready', title, date: data.date, refreshAt, sheetItem, tracks });
}

async function discoveryDaily(request, sdk) {
  if (request && request.cursor != null) decodeCursor(request.cursor, 'daily', 'music');
  const daily = await loadDailySheet(sdk);
  const base = { items: [], nextCursor: null, title: daily.title || '每日推荐', accountName: daily.accountName, connectUrl: daily.connectUrl };
  if (daily.state !== 'ready') return Object.assign(base, { state: daily.state });
  return {
    items: daily.tracks, nextCursor: null, state: 'ready',
    title: daily.title, date: daily.date, refreshAt: daily.refreshAt,
    sheetItem: daily.sheetItem, musicList: daily.tracks,
  };
}

async function mediaVideo(request, sdk) {
  const entity = request && request.entity || {}, data = object(entity.providerData);
  let mv = firstValue(data.mvId, entity.mv, entity.mvId, data.mvid);
  if (mv && typeof mv === 'object') mv = firstValue(mv.id, mv.mvId, mv.mvid);
  const id = str(mv);
  if (!id || !/^\d+$/.test(id)) return null;
  const resolution = videoResolution(request.quality);
  let detailBrs = null;
  try {
    const detail = await httpRequest(sdk, 'https://music.163.com/api/mv/detail?id=' + encodeURIComponent(id), { headers: headers() });
    const brs = object(object(detail.body).data).brs;
    if (brs && ['240', '480', '720', '1080', '2160'].some(function (key) { return /^https?:/i.test(str(brs[key])); })) detailBrs = brs;
  } catch (_error) { /* detail 失败走 weapi */ }
  let weapi = null;
  try {
    const response = await httpRequest(sdk, 'https://music.163.com/weapi/song/enhance/play/mv/url', {
      method: 'POST',
      headers: Object.assign(headers(), { 'Content-Type': 'application/x-www-form-urlencoded' }),
      body: weapiBody(sdk, { id, r: resolution, csrf_token: '' }),
    });
    const body = object(response.body), source = object(body.data);
    if (body.code === 200 && source.url) {
      const actualR = num(source.r) || resolution;
      weapi = {
        url: str(source.url),
        quality: actualR >= 2160 ? '4k' : actualR + 'p',
        width: num(source.width) || undefined,
        height: num(source.height) || undefined,
        size: num(source.size || source.filesize || source.fileSize) || undefined,
        bitrate: num(source.bitrate) || undefined,
        expires: num(source.expi || source.expiresIn),
      };
    }
  } catch (_error) { /* weapi 失败时只用 detail */ }
  const tiers = detailBrs ? ['240', '480', '720', '1080', '2160'].filter(function (key) { return /^https?:/i.test(str(detailBrs[key])); }) : [];
  if (!tiers.length && !weapi) return null;
  let primary = null;
  if (tiers.length) {
    const ranks = tiers.map(Number), atOrBelow = ranks.filter(function (value) { return value <= resolution; });
    const chosen = String(atOrBelow.length ? Math.max.apply(null, atOrBelow) : Math.min.apply(null, ranks));
    primary = { url: str(detailBrs[chosen]), quality: chosen === '2160' ? '4k' : chosen + 'p' };
  }
  if (!primary) primary = { url: weapi.url, quality: weapi.quality, width: weapi.width, height: weapi.height, size: weapi.size, bitrate: weapi.bitrate, expiresAt: weapi.expires > 0 ? Date.now() + weapi.expires * 1000 : undefined };
  if (weapi && weapi.quality === primary.quality) {
    if (!primary.size && weapi.size) primary.size = weapi.size;
    if (!primary.width && weapi.width) primary.width = weapi.width;
    if (!primary.height && weapi.height) primary.height = weapi.height;
  }
  const backups = [];
  if (weapi && weapi.url !== primary.url && weapi.quality === primary.quality) backups.push(weapi.url);
  const available = tiers.length ? tiers.map(function (key) {
    const h = Number(key), q = key === '2160' ? '4k' : key + 'p';
    return { key: q, label: q, width: h ? Math.round(h * 16 / 9) : undefined, height: h || undefined, mimeType: 'video/mp4' };
  }) : [{ key: primary.quality, label: primary.quality, width: primary.width, height: primary.height, size: primary.size, bitrate: primary.bitrate, mimeType: 'video/mp4' }];
  const nominal = Number(String(primary.quality).replace(/[^\d]/g, '')) || 0;
  return {
    url: primary.url,
    headers: Object.assign(headers(), { Origin: 'https://music.163.com' }),
    videoQuality: primary.quality,
    actualQuality: primary.quality,
    mimeType: 'video/mp4',
    size: primary.size,
    width: primary.width || (nominal ? Math.round(nominal * 16 / 9) : undefined),
    height: primary.height || nominal || undefined,
    bitrate: primary.bitrate,
    backupUrls: backups.length ? backups : undefined,
    availableVideoQualities: available,
    expiresAt: primary.expiresAt,
  };
}

function videoResolution(value) {
  const normalized = str(value || '1080p').trim().toLowerCase();
  if (normalized === '4k' || normalized === '2160p') return 2160;
  const match = /(240|360|480|720|1080|2160)/.exec(normalized);
  return match ? Number(match[1]) : 1080;
}
function commentReplyContext(entity, rootId) {
  return { v: 1, provider: PROVIDER_ID, entityId: str(entity.id), rootId: str(rootId) };
}

function commentRootId(entity, context) {
  if (context === undefined || context === null) return null;
  const expected = commentReplyContext(entity, 'x');
  const valid = context && typeof context === 'object' && !Array.isArray(context) &&
    context.v === 1 && context.provider === expected.provider && context.entityId === expected.entityId &&
    typeof context.rootId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(context.rootId) &&
    Object.keys(context).every(function (key) { return ['v', 'provider', 'entityId', 'rootId'].indexOf(key) >= 0; });
  if (!valid) throw new Error('评论回复上下文与当前 provider 或实体不匹配');
  return context.rootId;
}

function commentSort(value) {
  const sort = str(value || 'hot').toLowerCase();
  if (sort === 'hot') return 'hot';
  if (sort === 'latest' || sort === 'new' || sort === 'newest') return 'latest';
  return 'hot';
}

function formatComment(row, entity) {
  const item = object(row), user = object(item.user);
  const location = str(object(item.ipLocation).location);
  const result = {
    id: str(item.commentId), nickName: str(user.nickname), avatar: str(user.avatarUrl),
    comment: str(item.content), like: num(item.likedCount), createAt: num(item.time) || null,
    replies: [],
  };
  if (location) result.location = location;
  const replied = Array.isArray(item.beReplied) ? object(item.beReplied[0]) : object(item.beReplied);
  if (replied.commentId !== undefined || replied.beRepliedCommentId !== undefined) {
    const quotedUser = object(replied.user);
    result.quote = {
      id: str(firstValue(replied.beRepliedCommentId, replied.commentId)),
      nickName: str(quotedUser.nickname), avatar: str(quotedUser.avatarUrl),
      comment: str(replied.content),
    };
  }
  const floor = object(item.showFloorComment);
  const rawReplyCount = firstValue(floor.replyCount, floor.totalCount);
  const replyCount = num(rawReplyCount);
  if (replyCount > 0) result.replyCount = replyCount;
  if (result.id && (replyCount > 0 || replied.commentId !== undefined || replied.beRepliedCommentId !== undefined)) {
    result.replyContext = commentReplyContext(entity, result.id);
  }
  return result;
}

async function commentsList(request, sdk) {
  const entity = request && request.entity || {}, id = str(entity.id || entity.providerData && entity.providerData.neteaseId);
  const sort = commentSort(request.sort);
  const rootId = commentRootId(entity, request.context);
  return paginate(request, 'comments:' + id + ':' + sort + ':' + str(rootId || ''), async function (page) {
    const threadId = 'R_SO_4_' + id;
    let url, payload;
    if (rootId) {
      url = 'https://music.163.com/weapi/resource/comment/floor/get';
      payload = { parentCommentId: rootId, threadId, time: -1, limit: 20 };
    } else {
      url = 'https://music.163.com/weapi/v1/resource/' + (sort === 'hot' ? 'hotcomments/' : 'comments/') + threadId;
      payload = { rid: threadId, limit: 20, offset: (page - 1) * 20, beforeTime: 0, csrf_token: '' };
    }
    const response = await httpRequest(sdk, url, {
      method: 'POST',
      headers: Object.assign(headers(), { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://music.163.com' }),
      body: weapiBody(sdk, payload),
    });
    const body = object(response.body);
    if (num(body.code) !== 200) throw new Error('网易云评论请求失败');
    const data = rootId ? object(body.data) : body;
    const rows = Array.isArray(rootId ? data.comments : sort === 'hot' ? data.hotComments : data.comments) ? (rootId ? data.comments : sort === 'hot' ? data.hotComments : data.comments) : [];
    const items = rows.map(function (row) { return formatComment(row, entity); });
    const more = rootId ? data.hasMore : sort === 'hot' ? data.hasMore : data.more;
    const total = num(firstValue(rootId ? data.totalCount : data.total)) || undefined;
    return { items, isEnd: more === undefined ? rows.length < 20 : !more, total };
  }, 'comments.list');
}

const EAPI_KEY = 'e82ckenh8dichen8';
const WEAPI_AES_KEY = '0CoJUm6Qyw8W8jud';
const WEAPI_IV = '0102030405060708';
// 固定第二层密钥及其 RSA encSecKey：宿主 QuickJS 未启用 BigInt，无法在运行时计算 RSA。
const WEAPI_ENC_SEC_KEY = 'bf50d0bcf56833b06d8d1219496a452a1d860fd58a14c0aafba3e770104ca77dc6856cb310ed3309039e6865081be4ddc2df52663373b20b70ac25b4d0c6ca466daef6b50174e93536e2d580c49e70649ad1936584899e85722eb83ceddfb4f56c1172fca5e60592d0e6ee3e8e02be1fe6e53f285b0389162d8e6ddc553857cd';

function weapiAes(sdk, text, key) {
  return sdk.bytes.decode(sdk.crypto.aesEncrypt({
    mode: 'cbc', keyHex: sdk.bytes.encode(key), ivHex: sdk.bytes.encode(WEAPI_IV),
    dataHex: sdk.bytes.encode(text), padding: 'pkcs7',
  }), 'base64');
}

function weapiBody(sdk, payload) {
  const first = weapiAes(sdk, JSON.stringify(payload), WEAPI_AES_KEY);
  const params = weapiAes(sdk, first, WEAPI_AES_KEY);
  return 'params=' + encodeURIComponent(params) + '&encSecKey=' + encodeURIComponent(WEAPI_ENC_SEC_KEY);
}

function eapiLyricBody(sdk, id) {
  const text = JSON.stringify({ id: Number(id) || id, cp: false, tv: 0, lv: 0, rv: 0, kv: 0, yv: 0, ytv: 0, yrv: 0 });
  const path = '/api/song/lyric/v1';
  const digest = sdk.crypto.hash('md5', sdk.bytes.encode('nobody' + path + 'use' + text + 'md5forencrypt'));
  const data = path + '-36cd479b6b5-' + text + '-36cd479b6b5-' + digest;
  const cipher = sdk.crypto.aesEncrypt({ mode: 'ecb', keyHex: sdk.bytes.encode(EAPI_KEY), dataHex: sdk.bytes.encode(data), padding: 'pkcs7' });
  return 'params=' + encodeURIComponent(cipher.toUpperCase());
}
// YRC 逐字歌词 → QRC：[start,dur](wordStart,wordDur,0)字
function yrcToQrc(content) {
  const lines = [], pattern = /\((\d+),(\d+),\d+\)([^(]*)/g;
  for (const line of str(content).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed[0] === '{') continue;
    const match = /^\[(\d+),(\d+)\](.*)$/.exec(trimmed);
    if (!match) continue;
    pattern.lastIndex = 0;
    const words = [];
    let word;
    while ((word = pattern.exec(match[3])) !== null) words.push(word[3] + '(' + word[1] + ',' + word[2] + ')');
    if (words.length) lines.push('[' + match[1] + ',' + match[2] + ']' + words.join(''));
  }
  return lines.join('\n');
}
// YRC 逐字翻译/罗马音 → 普通 LRC 行
function yrcTransToLrc(content) {
  const lines = [];
  for (const line of str(content).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed[0] === '{') {
      try {
        const info = JSON.parse(trimmed);
        if (typeof info.t === 'number' && Array.isArray(info.c)) {
          const text = info.c.map((word) => str(word && word.tx)).join('');
          const ms = info.t % 1000, sec = Math.floor(info.t / 1000);
          lines.push('[' + String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0') + '.' + String(ms).padStart(3, '0') + ']' + text);
        }
      } catch (_error) {}
    } else if (/^\[[\d:.]+\]/.test(trimmed)) lines.push(trimmed);
  }
  return lines.join('\n');
}
async function lyricsGet(request, sdk) {
  const entity = request.entity || {};
  const id = str(entity.id || entity.providerData && entity.providerData.neteaseId);
  if (!id) return null;
  // 优先 eapi：能拿到逐字 yrc / ytlrc / yromalrc；失败或无数据时回退老接口。
  try {
    const response = await httpRequest(sdk, 'https://interface3.music.163.com/eapi/song/lyric/v1', {
      method: 'POST', body: eapiLyricBody(sdk, id),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: 'https://y.music.163.com/', Origin: 'https://y.music.163.com/' },
    });
    const body = object(response.body);
    if (num(body.code) === 200) {
      const qrc = yrcToQrc(object(body.yrc).lyric);
      const plain = str(object(body.lrc).lyric);
      const translation = yrcTransToLrc(object(body.ytlrc).lyric) || str(object(body.tlyric).lyric) || undefined;
      const romanization = yrcTransToLrc(object(body.yromalrc).lyric) || str(object(body.romalrc).lyric) || undefined;
      if (qrc || plain || translation || romanization) {
        return { rawLrc: qrc || plain || undefined, translation, romanization };
      }
    }
  } catch (_error) { /* eapi 不可用，回退老接口 */ }
  const response = await httpRequest(sdk, buildUrl('https://music.163.com', '/api/song/lyric', { id, lv: -1, tv: -1, rv: -1, yv: 1 }));
  const body = object(response.body), yrc = str(object(body.yrc).lyric).split(/\r?\n/).filter((line) => line.trim() && line.trim()[0] !== '{' && !/^\[\d+,\d+\]\/\//.test(line)).join('\n');
  const result = { rawLrc: yrc || str(object(body.lrc).lyric) || undefined, translation: str(object(body.tlyric).lyric) || undefined, romanization: str(object(body.romalrc).lyric) || undefined };
  return result.rawLrc || result.translation ? result : null;
}

async function linksResolve(request, sdk) {
  const text = str(request.url).trim();
  if (/^wy-daily(?:-\d{4}-\d{2}-\d{2})?$/i.test(text) || /music\.163\.com\/wy-daily(?:-[\d-]+)?/i.test(text)) {
    const date = /wy-daily-(\d{4}-\d{2}-\d{2})/i.exec(text);
    const id = date ? 'wy-daily-' + date[1] : 'wy-daily';
    return { id, kind: 'sheet', type: 'sheet', title: '每日推荐', providerData: { dailyId: id } };
  }
  const queryMatch = text.match(/(?:y\.)?music\.163\.com\/(?:#\/|m\/)?(song|album|artist|playlist)(?:\/[^?\s#]*)?\?[^#\s]*\bid=(\d+)/i);
  const pathMatch = text.match(/(?:y\.)?music\.163\.com\/(?:#\/|m\/)?(song|album|artist|playlist)\/(\d+)/i);
  const match = queryMatch || pathMatch;
  if (!match) {
    if (/^\d+$/.test(text)) return { id: text, kind: 'sheet', type: 'sheet', providerData: { sheetId: text } };
    return null;
  }
  const route = match[1].toLowerCase();
  const kind = route === 'playlist' ? 'sheet' : route === 'song' ? 'music' : route;
  const id = match[2];
  const dataKey = kind === 'album' ? 'albumId' : kind === 'artist' ? 'artistId' : kind === 'sheet' ? 'sheetId' : 'neteaseId';
  return { id, kind, type: kind, providerData: { [dataKey]: id } };
}

async function linksShare(request, sdk) {
  const entity = request.entity || {};
  const id = str(entity.id || entity.providerData && entity.providerData.neteaseId);
  if (!id) return null;
  const type = str(entity.type || entity.kind).toLowerCase();
  const route = type === 'album' ? 'album' : type === 'artist' ? 'artist' : type === 'sheet' || type === 'playlist' ? 'playlist' : 'song';
  return 'https://music.163.com/' + route + '?id=' + id;
}

function mediaPrepare(request) {
  const entity = request && request.entity;
  if (!entity || entity.id === undefined || entity.id === '') throw Object.assign(new Error('条目缺少实体 ID'), { code: 'track_unavailable' });
  return { providerId: PROVIDER_ID, sourceId: SOURCE_ID, entity: entity, quality: requestedQuality(request && request.quality) };
}

module.exports = {
  manifest,
  _resetRaceStats() { for (const key of Object.keys(RACE_STATS)) delete RACE_STATS[key]; },
  handlers: {
    search,
    entities: { get: entitiesGet },
    collections: { get: collectionsGet, members: collectionsMembers },
    discovery: { charts: discoveryCharts, playlistTags: discoveryPlaylistTags, playlists: discoveryPlaylists, hotSearch: discoveryHotSearch, daily: discoveryDaily, searchSuggestions: discoverySearchSuggestions },
    media: { prepare: mediaPrepare, resolve: mediaResolve, video: mediaVideo },
    lyrics: { get: lyricsGet },
    comments: { list: commentsList },
    links: { resolve: linksResolve, share: linksShare }}};
