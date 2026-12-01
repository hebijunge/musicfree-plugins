/**
 * 番茄畅听（有声书）MusicFree 插件 v1.0.0
 * 番茄小说系有声书，独立于番茄音乐。接口与签名对齐 baka-v2/fanqie-audio.js。
 */
var PLUGIN_VERSION = "1.0.0";
var PROVIDER_ID = "org.hebijunge.fanqie-audio";
var SOURCE_ID = "fanqieaudio.v1";
var SITE = "https://novelfm.changdunovel.com";
var API_A = "https://api5-sinfonlinea.novelfm.com";
var API_FQ = "https://api5-normal-sinfonlineb.fqnovel.com";
var API_MALL = "https://api.novelfm.com";
var UA = "Mozilla/5.0 (Linux; Android 16; 25102RKBEC Build/BP2A.250605.031.A3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
var supportedQualities = ["96k"];
function str(v) { return v == null ? '' : String(v); }
function num(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; }
function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

var FQ = (function () {
  // ---------- 字节工具 ----------
  function utf8Bytes(str) {
    var s = String(str == null ? '' : str);
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        var c2 = s.charCodeAt(i + 1);
        if (c2 >= 0xdc00 && c2 <= 0xdfff) {
          var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
          out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
          i++;
        } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }
  function concatBytes(list) {
    var total = 0, i;
    for (i = 0; i < list.length; i++) total += list[i].length;
    var out = new Uint8Array(total), off = 0;
    for (i = 0; i < list.length; i++) { out.set(list[i], off); off += list[i].length; }
    return out;
  }
  function hexToBytes(hex) {
    var n = hex.length >> 1, out = new Uint8Array(n);
    for (var i = 0; i < n; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  function bytesToHex(b) {
    var s = '', i;
    for (i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function bytesToBase64(b) {
    var out = '', i;
    for (i = 0; i < b.length; i += 3) {
      var b0 = b[i], b1 = b[i + 1], b2 = b[i + 2];
      out += B64.charAt(b0 >> 2);
      out += B64.charAt(((b0 & 3) << 4) | ((b1 === undefined ? 0 : b1) >> 4));
      out += b1 === undefined ? '=' : B64.charAt(((b1 & 15) << 2) | ((b2 === undefined ? 0 : b2) >> 6));
      out += b2 === undefined ? '=' : B64.charAt(b2 & 63);
    }
    return out;
  }
  var B64INV = (function () {
    var m = [], i;
    for (i = 0; i < 256; i++) m.push(-1);
    for (i = 0; i < B64.length; i++) m[B64.charCodeAt(i)] = i;
    m[61] = 0; // '='
    return m;
  })();
  function b64decode(s) {
    var str = String(s || '').replace(/[\r\n\s]/g, '');
    if (!str) return new Uint8Array(0);
    var pad = (4 - (str.length % 4)) % 4, p;
    for (p = 0; p < pad; p++) str += '=';
    var out = [];
    for (var i = 0; i < str.length; i += 4) {
      var c0 = B64INV[str.charCodeAt(i)] & 63;
      var c1 = B64INV[str.charCodeAt(i + 1)] & 63;
      var c2 = B64INV[str.charCodeAt(i + 2)] & 63;
      var c3 = B64INV[str.charCodeAt(i + 3)] & 63;
      out.push((c0 << 2) | (c1 >> 4));
      if (str.charAt(i + 2) !== '=') out.push(((c1 & 15) << 4) | (c2 >> 2));
      if (str.charAt(i + 3) !== '=') out.push(((c2 & 3) << 6) | c3);
    }
    return new Uint8Array(out);
  }

  // ---------- MD5 ----------
  var MD5_S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  var MD5_K = [0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
    0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
    0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
    0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
    0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
    0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
    0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
    0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391];
  function md5(bytes) {
    var len = bytes.length;
    var bitLo = (len << 3) >>> 0;
    var bitHi = Math.floor(len / 536870912) >>> 0;
    var padLen = ((len % 64) < 56 ? 56 : 120) - (len % 64);
    var msg = new Uint8Array(len + padLen + 8);
    msg.set(bytes, 0);
    msg[len] = 0x80;
    var dv = new DataView(msg.buffer);
    dv.setUint32(msg.length - 8, bitLo, true);
    dv.setUint32(msg.length - 4, bitHi, true);
    var a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    var M = new Array(16);
    for (var off = 0; off < msg.length; off += 64) {
      for (var i = 0; i < 16; i++) M[i] = dv.getUint32(off + i * 4, true);
      var A = a0, B = b0, C = c0, D = d0;
      for (var j = 0; j < 64; j++) {
        var F, g;
        if (j < 16) { F = (B & C) | (~B & D); g = j; }
        else if (j < 32) { F = (D & B) | (~D & C); g = (5 * j + 1) & 15; }
        else if (j < 48) { F = B ^ C ^ D; g = (3 * j + 5) & 15; }
        else { F = C ^ (B | ~D); g = (7 * j) & 15; }
        F = (F + A + MD5_K[j] + M[g]) >>> 0;
        A = D; D = C; C = B;
        B = (B + (((F << MD5_S[j]) | (F >>> (32 - MD5_S[j]))) >>> 0)) >>> 0;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    var out = new Uint8Array(16);
    var odv = new DataView(out.buffer);
    odv.setUint32(0, a0, true); odv.setUint32(4, b0, true);
    odv.setUint32(8, c0, true); odv.setUint32(12, d0, true);
    return out;
  }

  // ---------- SM3 ----------
  var SM3_T = [];
  for (var _t = 0; _t < 64; _t++) SM3_T.push(_t < 16 ? 0x79cc4519 : 0x7a879d8a);
  function rol32(x, n) { n &= 31; return n === 0 ? x >>> 0 : ((x << n) | (x >>> (32 - n))) >>> 0; }
  function sm3(bytes) {
    var P0 = function (x) { return (x ^ rol32(x, 9) ^ rol32(x, 17)) >>> 0; };
    var P1 = function (x) { return (x ^ rol32(x, 15) ^ rol32(x, 23)) >>> 0; };
    var len = bytes.length;
    var bitLo = (len << 3) >>> 0;
    var bitHi = Math.floor(len / 536870912) >>> 0;
    var padLen = ((len % 64) < 56 ? 56 : 120) - (len % 64);
    var msg = new Uint8Array(len + padLen + 8);
    msg.set(bytes, 0);
    msg[len] = 0x80;
    var dv = new DataView(msg.buffer);
    dv.setUint32(msg.length - 8, bitHi, false);
    dv.setUint32(msg.length - 4, bitLo, false);
    var v = [0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600, 0xa96f30bc, 0x163138aa, 0xe38dee4d, 0xb0fb0e4e];
    var w = new Array(68), w1 = new Array(64);
    for (var off = 0; off < msg.length; off += 64) {
      var i;
      for (i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (i = 16; i < 68; i++) w[i] = (P1(w[i - 16] ^ w[i - 9] ^ rol32(w[i - 3], 15)) ^ rol32(w[i - 13], 7) ^ w[i - 6]) >>> 0;
      for (i = 0; i < 64; i++) w1[i] = (w[i] ^ w[i + 4]) >>> 0;
      var a = v[0], b = v[1], c = v[2], d = v[3], e = v[4], f = v[5], g = v[6], hh = v[7];
      for (var j = 0; j < 64; j++) {
        var ss1 = rol32((rol32(a, 12) + e + rol32(SM3_T[j], j)) >>> 0, 7);
        var ss2 = (ss1 ^ rol32(a, 12)) >>> 0;
        var ff = j < 16 ? (a ^ b ^ c) >>> 0 : ((a & b) | (a & c) | (b & c)) >>> 0;
        var gg = j < 16 ? (e ^ f ^ g) >>> 0 : ((e & f) | (~e & g)) >>> 0;
        var tt1 = (ff + d + ss2 + w1[j]) >>> 0;
        var tt2 = (gg + hh + ss1 + w[j]) >>> 0;
        d = c; c = rol32(b, 9); b = a; a = tt1;
        hh = g; g = rol32(f, 19); f = e; e = P0(tt2);
      }
      v[0] ^= a; v[1] ^= b; v[2] ^= c; v[3] ^= d;
      v[4] ^= e; v[5] ^= f; v[6] ^= g; v[7] ^= hh;
    }
    var out = new Uint8Array(32);
    var odv = new DataView(out.buffer);
    for (var k = 0; k < 8; k++) odv.setUint32(k * 4, v[k], false);
    return out;
  }

  // ---------- AES-128（仅加密）+ CBC + PKCS7 ----------
  // S-box 用 GF(2^8) 求逆 + 仿射在运行时生成，避免手抄 256 项常量出错
  var SBOX = (function () {
    var s = [], i;
    for (i = 0; i < 256; i++) s.push(0);
    var rotl8 = function (x, n) { return ((x << n) | (x >>> (8 - n))) & 0xff; };
    var p = 1, q = 1;
    do {
      p = (p ^ ((p << 1) & 0xff) ^ (p & 0x80 ? 0x1b : 0)) & 0xff;
      q ^= (q << 1) & 0xff; q ^= (q << 2) & 0xff; q ^= (q << 4) & 0xff;
      if (q & 0x80) q ^= 0x09;
      q &= 0xff;
      s[p] = (q ^ rotl8(q, 1) ^ rotl8(q, 2) ^ rotl8(q, 3) ^ rotl8(q, 4) ^ 0x63) & 0xff;
    } while (p !== 1);
    s[0] = 0x63;
    return s;
  })();
  var RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];
  function aesKeyExpansion(key) {
    var w = new Uint8Array(176);
    w.set(key, 0);
    for (var i = 16, r = 0; i < 176; i += 4) {
      var t0 = w[i - 4], t1 = w[i - 3], t2 = w[i - 2], t3 = w[i - 1];
      if (i % 16 === 0) {
        var tmp = t0;
        t0 = SBOX[t1] ^ RCON[r++];
        t1 = SBOX[t2]; t2 = SBOX[t3]; t3 = SBOX[tmp];
      }
      w[i] = w[i - 16] ^ t0; w[i + 1] = w[i - 15] ^ t1;
      w[i + 2] = w[i - 14] ^ t2; w[i + 3] = w[i - 13] ^ t3;
    }
    return w;
  }
  function xtime(x) { return ((x << 1) ^ (x & 0x80 ? 0x1b : 0)) & 0xff; }
  function aesBlock(rk, block) {
    var s = new Uint8Array(16), i;
    for (i = 0; i < 16; i++) s[i] = block[i] ^ rk[i];
    for (var round = 1; round <= 10; round++) {
      var t = new Uint8Array(16);
      for (var c = 0; c < 4; c++) {
        for (var r = 0; r < 4; r++) t[r + 4 * c] = SBOX[s[r + 4 * ((c + r) & 3)]];
      }
      if (round !== 10) {
        for (var c2 = 0; c2 < 4; c2++) {
          var a0 = t[4 * c2], a1 = t[4 * c2 + 1], a2 = t[4 * c2 + 2], a3 = t[4 * c2 + 3];
          var all = a0 ^ a1 ^ a2 ^ a3;
          s[4 * c2] = a0 ^ all ^ xtime(a0 ^ a1);
          s[4 * c2 + 1] = a1 ^ all ^ xtime(a1 ^ a2);
          s[4 * c2 + 2] = a2 ^ all ^ xtime(a2 ^ a3);
          s[4 * c2 + 3] = a3 ^ all ^ xtime(a3 ^ a0);
        }
      } else s.set(t);
      for (i = 0; i < 16; i++) s[i] ^= rk[round * 16 + i];
    }
    block.set(s);
    return block;
  }
  function aesCbcEncrypt(key, iv, data) {
    var rk = aesKeyExpansion(key);
    var padLen = 16 - (data.length % 16);
    var buf = new Uint8Array(data.length + padLen);
    buf.set(data, 0);
    for (var i = data.length; i < buf.length; i++) buf[i] = padLen;
    var prev = new Uint8Array(iv), out = new Uint8Array(buf.length);
    for (var off = 0; off < buf.length; off += 16) {
      var blk = new Uint8Array(16);
      for (var k = 0; k < 16; k++) blk[k] = buf[off + k] ^ prev[k];
      aesBlock(rk, blk);
      out.set(blk, off);
      prev = blk;
    }
    return out;
  }

  // ---------- 64 位运算（32 位高低位对，不用 BigInt） ----------
  function rotl64(a, n) {
    var h = a[0], l = a[1];
    n &= 63;
    if (n === 0) return [h, l];
    if (n === 32) return [l, h];
    if (n < 32) return [((h << n) | (l >>> (32 - n))) >>> 0, ((l << n) | (h >>> (32 - n))) >>> 0];
    var m = n - 32;
    return [((l << m) | (h >>> (32 - m))) >>> 0, ((h << m) | (l >>> (32 - m))) >>> 0];
  }
  function rotr64(a, n) { return rotl64(a, (64 - (n & 63)) & 63); }
  function xor64(a, b) { return [(a[0] ^ b[0]) >>> 0, (a[1] ^ b[1]) >>> 0]; }
  function and64(a, b) { return [(a[0] & b[0]) >>> 0, (a[1] & b[1]) >>> 0]; }
  function not64(a) { return [(~a[0]) >>> 0, (~a[1]) >>> 0]; }
  function add64(a, b) {
    var lo = a[1] + b[1];
    var hi = a[0] + b[0] + (lo >= 0x100000000 ? 1 : 0);
    return [hi >>> 0, lo >>> 0];
  }
  function readWordsLE(bytes) {
    var out = [];
    for (var i = 0; i + 8 <= bytes.length; i += 8) {
      var lo = bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24);
      var hi = bytes[i + 4] | (bytes[i + 5] << 8) | (bytes[i + 6] << 16) | (bytes[i + 7] << 24);
      out.push([hi >>> 0, lo >>> 0]);
    }
    return out;
  }
  function packWordsLE(words) {
    var out = new Uint8Array(words.length * 8);
    for (var i = 0; i < words.length; i++) {
      var w = words[i], o = i * 8;
      out[o] = w[1] & 0xff; out[o + 1] = (w[1] >>> 8) & 0xff;
      out[o + 2] = (w[1] >>> 16) & 0xff; out[o + 3] = (w[1] >>> 24) & 0xff;
      out[o + 4] = w[0] & 0xff; out[o + 5] = (w[0] >>> 8) & 0xff;
      out[o + 6] = (w[0] >>> 16) & 0xff; out[o + 7] = (w[0] >>> 24) & 0xff;
    }
    return out;
  }
  function pkcs7Pad(bytes) {
    var n = 16 - (bytes.length % 16);
    var out = new Uint8Array(bytes.length + n);
    out.set(bytes, 0);
    for (var i = bytes.length; i < out.length; i++) out[i] = n;
    return out;
  }

  // ---------- SIMON 128/128 ----------
  var SIMON_C_HI = 0x3dc94c3a;
  var SIMON_C_LO = 0x046d678b;
  function simonExpandKey(key) {
    var rk = readWordsLE(key);
    while (rk.length < 72) {
      var i = rk.length;
      var t = xor64(rotr64(rk[i - 1], 3), rk[i - 3]);
      var shift = (i - 4) % 62;
      var bit = shift < 32 ? (SIMON_C_LO >>> shift) & 1 : (SIMON_C_HI >>> (shift - 32)) & 1;
      var val = xor64(xor64(not64(rk[i - 4]), t), xor64(rotr64(t, 1), [0, bit]));
      rk.push(xor64(val, [0, 3]));
    }
    return rk;
  }
  function simonEncrypt(bytes, key) {
    var rk = simonExpandKey(key);
    var out = new Uint8Array(bytes.length);
    for (var off = 0; off < bytes.length; off += 16) {
      var w = readWordsLE(bytes.subarray(off, off + 16));
      var a = w[0], b = w[1];
      for (var i = 0; i < rk.length; i++) {
        var f = xor64(and64(rotl64(b, 1), rotl64(b, 8)), rotl64(b, 2));
        var next = xor64(xor64(a, f), rk[i]);
        a = b; b = next;
      }
      out.set(packWordsLE([a, b]), off);
    }
    return out;
  }

  // ---------- LADON ----------
  function ladonSign(seconds, nonce, aid, licenseId) {
    var seed = utf8Bytes(bytesToHex(md5(concatBytes([nonce, utf8Bytes(String(aid))]))));
    var words = readWordsLE(seed);
    var tail = words.slice(1);
    var rounds = [words[0]];
    for (var i = 0; i < 33; i++) {
      var next = xor64(add64(rotr64(tail[i], 8), rounds[i]), [0, i]);
      tail.push(next);
      rounds.push(xor64(next, rotl64(rounds[i], 3)));
    }
    var input = pkcs7Pad(utf8Bytes(seconds + '-' + licenseId + '-' + aid));
    var blocks = [];
    for (var off = 0; off < input.length; off += 16) {
      var w = readWordsLE(input.subarray(off, off + 16));
      var a = w[0], b = w[1];
      for (var r = 0; r < rounds.length; r++) {
        b = xor64(add64(rotr64(b, 8), a), rounds[r]);
        a = xor64(rotl64(a, 3), b);
      }
      blocks.push(packWordsLE([a, b]));
    }
    return bytesToBase64(concatBytes([nonce].concat(blocks)));
  }

  // ---------- protobuf / query ----------
  function varint(v) {
    var n = Number(v) >>> 0, out = [];
    do { var b = n & 127; n >>>= 7; out.push(b | (n ? 128 : 0)); } while (n);
    return new Uint8Array(out);
  }
  function protobuf(fields) {
    var parts = [], keys = Object.keys(fields);
    for (var i = 0; i < keys.length; i++) {
      var tag = Number(keys[i]), value = fields[keys[i]];
      if (typeof value === 'number') parts.push(varint(tag * 8), varint(value));
      else {
        var bytes = typeof value === 'string' ? utf8Bytes(value)
          : (value instanceof Uint8Array ? value : protobuf(value));
        parts.push(varint(tag * 8 + 2), varint(bytes.length), bytes);
      }
    }
    return concatBytes(parts);
  }
  function queryParam(query, name) {
    var parts = String(query || '').split('&');
    for (var i = 0; i < parts.length; i++) {
      var idx = parts[i].indexOf('=');
      if (idx < 0) { if (parts[i] === name) return ''; continue; }
      if (parts[i].slice(0, idx) === name) return decodeURIComponent(parts[i].slice(idx + 1));
    }
    return '';
  }

  // ---------- ARGUS ----------
  var SIGN_KEY = hexToBytes('ac1adaae95a7af94a5114ab3b3a97dd80050aa0a39314c40528caec95256c28c');
  var ARGUS_KEY = null;
  function argusKey() {
    if (!ARGUS_KEY) ARGUS_KEY = sm3(concatBytes([SIGN_KEY, hexToBytes('f281616f'), SIGN_KEY]));
    return ARGUS_KEY;
  }
  function argusSign(query, bodyBytes, seconds, randomValue, aid, licenseId) {
    var bodyDigest = bodyBytes.length ? md5(bodyBytes) : new Uint8Array(16);
    var queryBytes = query ? utf8Bytes(query) : new Uint8Array(16);
    var pb = protobuf({
      1: 0x20200929 * 2, 2: 2, 3: randomValue >>> 0, 4: String(aid),
      5: queryParam(query, 'device_id'), 6: String(licenseId),
      7: queryParam(query, 'version_name'), 8: 'v04.04.05-ov-android', 9: 134744640,
      10: new Uint8Array(8), 11: 0, 12: seconds * 2,
      13: sm3(bodyDigest).subarray(0, 6), 14: sm3(queryBytes).subarray(0, 6),
      15: { 1: 1, 2: 1, 3: 1, 7: 3348294860 }, 16: '', 20: 'none', 21: 738,
      23: { 1: 'NX551J', 2: 8196, 4: 2162219008 }, 25: 2
    });
    var key = argusKey();
    var scrambled = concatBytes([hexToBytes('f2f7fcfff2f7fcff'), simonEncrypt(pkcs7Pad(pb), key)]);
    for (var i = 8; i < scrambled.length; i++) scrambled[i] ^= scrambled[i % 8];
    var rev = new Uint8Array(scrambled.length);
    for (var j = 0; j < scrambled.length; j++) rev[j] = scrambled[scrambled.length - 1 - j];
    var input = concatBytes([hexToBytes('a66ead9f7701d00c18'), rev, utf8Bytes('ao')]);
    var enc = aesCbcEncrypt(md5(SIGN_KEY.subarray(0, 16)), md5(SIGN_KEY.subarray(16)), input);
    return bytesToBase64(concatBytes([hexToBytes('f281'), enc]));
  }

  // ---------- 对外：签名头 ----------
  var AID = 3040;          // 番茄畅听（novel_fm）业务线
  var LICENSE_ID = 1611921764; // 平台固定 license
  function sign(url, body) {
    var now = Date.now();
    var sec = Math.floor(now / 1000);
    var nonce = new Uint8Array(4);
    for (var i = 0; i < 4; i++) nonce[i] = Math.floor(Math.random() * 256) & 0xff;
    var rnd = Math.floor(Math.random() * 0x7fffffff);
    var bodyBytes = body ? utf8Bytes(body) : new Uint8Array(0);
    var qi = String(url).indexOf('?');
    var query = qi < 0 ? '' : String(url).slice(qi + 1);
    var hi = query.indexOf('#');
    if (hi >= 0) query = query.slice(0, hi);
    var h = {
      'x-argus': argusSign(query, bodyBytes, sec, rnd, AID, LICENSE_ID),
      'x-ladon': ladonSign(sec, nonce, AID, LICENSE_ID),
      'x-khronos': String(sec),
      'x-ss-req-ticket': String(now)
    };
    if (bodyBytes.length) h['x-ss-stub'] = bytesToHex(md5(bodyBytes));
    return h;
  }

  // ---------- 对外：CENC 内容密钥派生（derive_spade_content_key） ----------
  // 返回 16 字节 key 的 hex；失败返回 ''。算法与 fqapp 逐向量一致。
  function popcount(n) { var c = 0; n >>>= 0; while (n) { c += n & 1; n >>>= 1; } return c; }
  function deriveKey(spadeA) {
    if (!spadeA) return '';
    try {
      var raw = b64decode(spadeA);
      if (raw.length < 3) return '';
      var outLen = raw.length - (raw[0] ^ raw[1] ^ raw[2]) + 0x2f;
      if (outLen < 33 || outLen + 1 > raw.length) return '';
      var buf = raw.subarray(1, 1 + outLen).slice(0);
      var src = buf.slice(0);
      var prevA = 0x55, prevB = 0xf6;
      for (var i = 0; i < src.length; i++) {
        var cur = src[i], keep;
        if (i & 1) keep = cur;
        else { keep = prevA; prevA = prevB; prevB = cur; }
        buf[i] = ((prevA ^ cur) - popcount(i) - 0x15) & 0xff;
        prevA = keep;
      }
      var hex = '';
      for (var k = 1; k < 33; k++) hex += String.fromCharCode(buf[k]);
      if (!/^[0-9a-fA-F]{32}$/.test(hex)) return '';
      return hex.toLowerCase();
    } catch (e) { return ''; }
  }

  return { sign: sign, deriveKey: deriveKey };
})();

function firstValue() { for (const v of arguments) if (v !== undefined && v !== null && v !== '') return v; return undefined; }
function dec(v) { try { return decodeURIComponent(String(v)); } catch (_) { return String(v || ''); } }
function cover(v) {
  const raw = str(v).trim();
  if (!raw) return undefined;
  const abs = raw.startsWith('//') ? 'https:' + raw : raw;
  return abs;
}
function stdParams() {
  return 'device_platform=android&os=android&ssmix=a&_rticket=' + Date.now() + '&cdid=b501fece-ed1e-4f02-8939-28439d913e64&channel=vivo_3040_64&aid=3040&app_name=novel_fm&version_code=556&version_name=5.5.6.32&manifest_version_code=556&update_version_code=55632&resolution=1080*2272&dpi=440&device_type=M2012K10C&device_brand=Redmi&language=zh&os_api=33&os_version=13&ac=wifi&device_id=4135726972408180&need_personal_recommend=1&iid=3563956292032601&comment_tag_c=5&vip_state=0&category_style=1';
}
function signedHeaders(url, bodyText) {
  const h = { 'User-Agent': UA, 'Content-Type': 'application/json' };
  try { Object.assign(h, FQ.sign(url, bodyText || '')); } catch (_) {}
  return h;
}
async function httpJson(sdk, url, options) {
  const response = await sdk.http.request(Object.assign({ url: String(url), method: 'GET', headers: signedHeaders(url, options && options.body), timeoutMs: 15000, responseType: 'json' }, options || {}));
  if (response.status === 429) throw Object.assign(new Error('请求过于频繁'), { code: 'rate_limited' });
  if (response.status >= 500) throw Object.assign(new Error('站点暂时不可用'), { code: 'temporary_unavailable' });
  if (response.status < 200 || response.status >= 300) throw Object.assign(new Error('站点请求失败'), { code: 'temporary_unavailable' });
  if (response.body && typeof response.body === 'object') return response.body;
  try { return JSON.parse(str(response.body)); } catch (_) { throw Object.assign(new Error('站点返回的 JSON 无效'), { code: 'temporary_unavailable' }); }
}
function pageLimit(request) { return Math.max(1, Math.min(100, Math.trunc(Number(request && request.limit) || 30))); }
function fail(code, message) { return Object.assign(new Error(message), { code }); }
function encodeOffset(state) { return 'fa1:' + encodeURIComponent(JSON.stringify(state)); }
function decodeOffset(cursor, key) {
  if (cursor == null) return { key, offset: 0 };
  try {
    const s = JSON.parse(decodeURIComponent(str(cursor).replace(/^fa1:/, '')));
    if (!s || s.key !== key || !Number.isSafeInteger(s.offset) || s.offset < 0) throw new Error();
    return s;
  } catch (_) { throw fail('temporary_unavailable', '无效的番茄畅听分页游标'); }
}

function mapAlbum(raw) {
  const item = obj(raw), id = str(firstValue(item.book_id, item.id, item.audio_book_id));
  if (!id) return null;
  const author = str(firstValue(item.anchor, item.author, item.author_name));
  const total = num(firstValue(item.chapter_number, item.audio_serial_count, item.serial_count, item.chapter_count));
  return {
    id, type: 'album', kind: 'album',
    title: str(firstValue(item.book_name, item.title, item.name)),
    artist: author || undefined,
    artwork: cover(firstValue(item.audio_thumb_uri, item.thumb_url, item.thumb_pic, item.cover)),
    description: str(firstValue(item.abstract, item.sub_abstract, item.description)) || undefined,
    worksNum: total || undefined,
    playCount: num(firstValue(item.play_num, item.listen_num)) || undefined,
    providerData: { bookId: id }
  };
}

const TAGS = [
  { id: 'hot', title: '热门精选', tabType: 4 },
  { id: 'recommend', title: '为你推荐', tabType: 10 },
  { id: 'real', title: '真人讲书', tabType: 5 },
  { id: 'rank', title: '排行榜', tabType: 9 },
  { id: 'category', title: '分类', tabType: 12 },
];
async function discoveryPlaylistTags(request, sdk) {
  const state = decodeOffset(request && request.cursor, 'playlistTags');
  const limit = pageLimit(request);
  const items = TAGS.map((t) => ({ id: t.id, type: 'sheet', title: t.title, providerData: { tabType: t.tabType } }));
  const page = items.slice(state.offset, state.offset + limit), nextOffset = state.offset + page.length;
  return { items: page, nextCursor: nextOffset < items.length ? encodeOffset({ key: 'playlistTags', offset: nextOffset }) : null, total: items.length };
}
async function discoveryPlaylists(request, sdk) {
  const tag = TAGS.find((t) => t.id === (request && request.tag && (request.tag.id || request.tag)) || t.id === 'hot') || TAGS[0];
  const key = 'playlists:' + tag.id, state = decodeOffset(request && request.cursor, key);
  const limit = pageLimit(request);
  const url = API_MALL + '/novelfm/bookmall/tab_v2/v1/?aid=3040&update_version_code=1&tab_type=' + tag.tabType;
  const root = await httpJson(sdk, url);
  if (Number(root.code) !== 0) throw fail('temporary_unavailable', '番茄畅听书城读取失败');
  const tabs = (root.data && root.data.book_tab_infos) || [];
  const books = [];
  for (const tab of tabs) for (const cell of tab.cells || []) for (const book of cell.books || []) {
    const album = mapAlbum(book);
    if (album) books.push(album);
  }
  const offset = state.offset, items = books.slice(offset, offset + limit), nextOffset = offset + items.length;
  return { items, nextCursor: nextOffset < books.length ? encodeOffset({ key, offset: nextOffset }) : null, total: books.length || undefined };
}
async function discoveryCharts(request, sdk) {
  return discoveryPlaylists(Object.assign({}, request, { tag: 'rank' }), sdk);
}

function booksFromSearch(root) {
  const out = [];
  for (const group of (root.data && root.data.search_data || [])) for (const book of group.books || []) {
    const album = mapAlbum(book);
    if (album) out.push(album);
  }
  return out;
}
async function search(request, sdk) {
  const query = str(request && request.query).trim();
  if (!query) return { items: [], nextCursor: null, total: 0 };
  if (request.kind && request.kind !== 'album' && request.kind !== 'music') return { items: [], nextCursor: null, total: 0 };
  const key = 'search:' + query, state = decodeOffset(request && request.cursor, key), limit = pageLimit(request);
  const offset = (Math.floor(state.offset / 20)) * 20;
  const payload = { limit: 20, offset, query, search_ctx_info: '', search_entrance: '{"type":1,"tab_type":6,"search_tab_id":3}', search_id: '', sub_tab_type: 32, tab_type: 3 };
  const bodyText = JSON.stringify(payload), url = API_A + '/novelfm/bookmall/search/page/v1/?' + stdParams();
  const root = await httpJson(sdk, url, { method: 'POST', headers: signedHeaders(url, bodyText), body: bodyText });
  if (Number(root.code) !== 0) throw fail('temporary_unavailable', '番茄畅听搜索失败');
  const books = booksFromSearch(root);
  const items = books.slice(state.offset - offset, state.offset - offset + limit);
  const nextOffset = state.offset + items.length;
  return { items, nextCursor: nextOffset < books.length ? encodeOffset({ key, offset: nextOffset }) : null, total: num(root.data && root.data.total) || undefined };
}

async function bookDetail(sdk, id) {
  const url = API_MALL + '/novelfm/bookapi/detail/v1/?book_id=' + encodeURIComponent(id) + '&aid=3040';
  const root = await httpJson(sdk, url);
  if (Number(root.code) !== 0 || !root.data) throw fail('track_unavailable', '番茄畅听书籍详情不可用');
  return root.data;
}
async function collectionsGet(request, sdk) {
  const entity = request && request.entity || {};
  if (entity.type !== 'album' && entity.kind !== 'album') return null;
  const id = str(entity.id || entity.providerData && entity.providerData.bookId);
  if (!id) return entity;
  try {
    const data = await bookDetail(sdk, id);
    const mapped = mapAlbum(Object.assign({}, data, { book_id: id }));
    if (mapped) return Object.assign({}, entity, mapped, { providerData: Object.assign({}, entity.providerData || {}, { bookId: id }) });
  } catch (_) {}
  return entity;
}
async function bookDirectory(sdk, id) {
  const url = API_FQ + '/reading/bookapi/directory/all_items/v?book_id=' + encodeURIComponent(id) + '&' + stdParams();
  const root = await httpJson(sdk, url);
  const data = root.data || {};
  const rows = Array.isArray(data.item_data_list) ? data.item_data_list : [];
  const chapters = Array.isArray(data.chapterListWithVolume) ? data.chapterListWithVolume : [];
  const items = rows.concat(chapters).map(function (raw) {
    const iid = str(firstValue(raw.item_id, raw.itemId, raw.id));
    if (!iid) return null;
    return { id: iid, type: 'music', title: str(firstValue(raw.title, raw.chapter_title)) || iid, artist: str(raw.volume_name) || undefined,
      qualities: Object.fromEntries(supportedQualities.map((q) => [q, {}])),
      providerData: { bookId: id, itemId: iid, version: str(raw.version) } };
  }).filter(Boolean);
  return { items, total: num(data.total_count) || undefined };
}
async function collectionsMembers(request, sdk) {
  const entity = request && request.entity || {};
  if (entity.type !== 'album' && entity.kind !== 'album') throw fail('track_unavailable', '番茄畅听仅支持专辑成员');
  const id = str(entity.id || entity.providerData && entity.providerData.bookId);
  if (!id) throw fail('track_unavailable', '缺少书籍 ID');
  const dir = await bookDirectory(sdk, id);
  const key = 'album:' + id, state = decodeOffset(request && request.cursor, key), limit = pageLimit(request);
  const items = dir.items.slice(state.offset, state.offset + limit), nextOffset = state.offset + items.length;
  const result = { items, nextCursor: nextOffset < dir.items.length ? encodeOffset({ key, offset: nextOffset }) : null };
  if (dir.total) result.total = dir.total;
  return result;
}

function bytesFromHex(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]+$/i.test(value) || value.length % 2) return null;
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
}
function audioMagic(bytes) {
  if (!bytes || bytes.length < 12) return '';
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return 'mp3';
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return 'm4a';
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return 'mp3';
  return '';
}
async function probeAudio(sdk, url, minBytes) {
  if (!/^https?:\/\//i.test(str(url))) throw fail('track_unavailable', '播放地址无效');
  const response = await sdk.http.request({ url: str(url), method: 'GET', headers: { 'User-Agent': UA, Range: 'bytes=0-2047' }, timeoutMs: 12000, responseType: 'bytes' });
  if (response.status !== 200 && response.status !== 206) throw fail('track_unavailable', '媒体探测失败：HTTP ' + response.status);
  const magic = audioMagic(bytesFromHex(response.body));
  if (!magic) throw fail('track_unavailable', '媒体魔数不符合音频格式');
  const range = /\/\s*(\d+)\s*$/.exec(str(response.headers && response.headers['content-range']));
  const total = range ? num(range[1]) : num(response.headers && response.headers['content-length']);
  if (!total || total < (minBytes || 1)) throw fail('track_unavailable', '媒体体积不足');
  return { magic, size: total };
}
async function mediaResolve(request, sdk) {
  const entity = request && request.entity || {}, data = entity.providerData || {};
  const q = str(request && request.quality).toLowerCase();
  if (q && q !== '96k' && !/^(master|atmos_pro|atmos_plus|atmos|dolby|dts|vinyl|hires|flac24bit|flac|320k|192k|128k|96k|64k|32k|original)$/.test(q)) throw fail('quality_unavailable', '番茄畅听仅支持有声书音频档');
  const bookId = str(firstValue(data.bookId, entity.albumId)), itemId = str(firstValue(data.itemId, entity.id));
  if (!bookId || !itemId) throw fail('track_unavailable', '番茄畅听条目缺少 bookId/itemId');
  const payload = { audio_type: 0, bgm_used: 0, book_id: bookId, device_score: 0, item_ids: [itemId], multi_shift: true, source: 'music_continuous_preload_more', tone_id: 0, user_select_start_para: 0, user_select_start_para_off: 0 };
  const bodyText = JSON.stringify(payload), url = API_A + '/novelfm/playerapi/video_model/mget/v1/?' + stdParams();
  const root = await httpJson(sdk, url, { method: 'POST', headers: signedHeaders(url, bodyText), body: bodyText });
  if (Number(root.code) !== 0) throw fail('track_unavailable', '番茄畅听取链失败');
  const rows = root.data && root.data.video_model_datas || [], raw = rows[0] && rows[0].video_model;
  const model = typeof raw === 'string' ? JSON.parse(raw) : obj(raw);
  if (Number(model.status) !== 10) throw fail('track_unavailable', '番茄畅听播放模型不可用');
  const stream = (model.video_list || []).find((v) => str(v.main_url)) || {};
  const streamUrl = str(firstValue(stream.main_url, stream.backup_url));
  if (!/^https:\/\//i.test(streamUrl)) throw fail('track_unavailable', '番茄畅听音频地址无效');
  const encrypt = obj(stream.encrypt_info);
  const cek = encrypt.encrypt ? FQ.deriveKey(str(encrypt.spade_a)) : null;
  if (encrypt.encrypt && !cek) throw fail('track_unavailable', '番茄畅听加密流未能派生 cek');
  const probe = await probeAudio(sdk, streamUrl, cek ? 1 : 65536);
  const result = { url: streamUrl, quality: '96k', actualQuality: cek ? '96k' : '64k', size: probe.size, source: cek ? 'fanqieaudio:cenc' : SOURCE_ID };
  if (cek) result.cek = cek;
  return result;
}

// ==================== MusicFree 契约适配 ====================
function mfAlbum(raw) {
  var a = mapAlbum(raw);
  if (!a) return null;
  return { id: a.id, title: a.title, artist: a.artist, artwork: a.artwork, platform: 'fanqie-audio',
    worksNum: a.worksNum, description: a.description };
}
function mfSdk() {
  return {
    settings: {},
    http: { async request(options) {
      const response = await fetch(options.url, {
        method: options.method || 'GET', headers: options.headers, body: options.body,
        signal: AbortSignal.timeout(options.timeoutMs || 15000),
      });
      let body;
      if (options.responseType === 'bytes') body = Array.from(new Uint8Array(await response.arrayBuffer())).map((b) => b.toString(16).padStart(2, '0')).join('');
      else { const text = await response.text(); body = text; }
      return { status: response.status, headers: Object.fromEntries(response.headers.entries()), body };
    } },
    bytes: { encode: (v, enc) => { var s = String(v); if (enc === 'base64') { var bin = atob(s), out = ''; for (var i = 0; i < bin.length; i++) out += bin.charCodeAt(i).toString(16).padStart(2, '0'); return out; } var h = ''; for (var j = 0; j < s.length; j++) h += (s.charCodeAt(j) > 0xff ? encodeURIComponent(s[j]).length : s.charCodeAt(j)).toString(16).padStart(2, '0'); return h; }, decode: (h) => { var s = String(h), out = ''; for (var i = 0; i < s.length; i += 2) out += String.fromCharCode(parseInt(s.slice(i, i + 2), 16)); return out; } },
    text: { decodeHtml: (v) => v }, crypto: { hash: () => '' },
    storage: { async get() { return null; }, async set() {}, async remove() {} },
    log: { debug() {}, info() {}, warn() {}, error() {} },
  };
}
async function searchImpl(query, page, type) {
  var offset = (page - 1) * 20;
  var payload = { limit: 20, offset: offset, query: query, search_ctx_info: '', search_entrance: '{"type":1,"tab_type":6,"search_tab_id":3}', search_id: '', sub_tab_type: 32, tab_type: 3 };
  var bodyText = JSON.stringify(payload), url = API_A + '/novelfm/bookmall/search/page/v1/?' + stdParams();
  var root = await httpJson(mfSdk(), url, { method: 'POST', headers: signedHeaders(url, bodyText), body: bodyText });
  if (Number(root.code) !== 0) return [];
  return booksFromSearch(root).map(mfAlbum).filter(Boolean);
}
async function getAlbumInfoImpl(sheetItem, page) {
  var id = String(sheetItem.id || '');
  if (!id) return { isEnd: true, data: [] };
  var dir = await bookDirectory(mfSdk(), id);
  var list = dir.items.map(function (t) { return { id: t.id, title: t.title, artist: sheetItem.artist, album: sheetItem.title,
    artwork: sheetItem.artwork, platform: 'fanqie-audio', __bookId: id }; });
  return { isEnd: true, data: list };
}
async function getMediaSourceImpl(musicItem, quality) {
  var bookId = String(musicItem.__bookId || musicItem.albumId || '');
  var itemId = String(musicItem.id || '');
  if (!bookId || !itemId) throw new Error('缺少 bookId/itemId');
  return await mediaResolve({ entity: { id: itemId, providerData: { bookId: bookId, itemId: itemId } }, quality: quality || '96k' }, mfSdk());
}
async function importMusicSheet(url) {
  var text = String(url || '').trim();
  var m = /changdunovel\.com\/(?:album|book|audio)\/(\d+)/i.exec(text) || /^(\d{10,})$/.exec(text);
  if (!m) return null;
  var id = m[1];
  var data = await bookDetail(mfSdk(), id);
  var album = mfAlbum(Object.assign({}, data, { book_id: id }));
  if (album) album.id = id;
  var list = await getAlbumInfoImpl(album, 1);
  return album ? Object.assign({}, album, { musicList: list.data }) : null;
}
function importMusicItem(url) {
  var text = String(url || '').trim();
  var m = /changdunovel\.com\/(?:album|book|audio)\/(\d+)/i.exec(text) || /^(\d{10,})$/.exec(text);
  return m ? { id: m[1], platform: 'fanqie-audio' } : null;
}

var plugin = {
  srcUrl: 'https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/plugins/fanqie-audio-source.plugin.js',
  name: '番茄畅听·有声书',
  platform: 'fanqie-audio',
  version: PLUGIN_VERSION,
  author: 'hebijunge',
  description: '番茄畅听有声书（独立于番茄音乐），支持搜索、专辑、取链（含 CENC 解密 key）。',
  supportedSearchType: ['album'],
  defaultSearchType: 'album',
  primaryKey: ['id'],
  supportedQualities: ['96k'],
  supportedVideoQualities: [],
  cacheControl: 'no-store',
  userVariables: [],
  async search(query, page, type) { var d = await searchImpl(query, page, type); return { isEnd: !d.length, data: d }; },
  async getMediaSource(musicItem, quality) { return getMediaSourceImpl(musicItem, quality); },
  async getMusicInfo(musicItem) { return musicItem; },
  async getAlbumInfo(albumItem, page) { return getAlbumInfoImpl(albumItem, page); },
  async importMusicSheet(url) { return importMusicSheet(url); },
  importMusicItem: importMusicItem
};
module.exports = plugin;
