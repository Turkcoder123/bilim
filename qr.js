// ============================================================
// BILIM QR — sıfır bağımlılıkly QR kod öndüriji (byte mode, ECC M, wersiýa 1–10)
// Access code-lary QR hökmünde görkezmek üçin:  BILIMQR.svg(text, px)
// Brauzerde: global.BILIMQR · Node-da: module.exports (synag üçin)
// ============================================================
(function (global) {
  'use strict';

  /* ---------- GF(256), primitiw polinom 0x11D ---------- */
  var EXP = new Array(512), LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();
  function gfMul(a, b) { return (a && b) ? EXP[LOG[a] + LOG[b]] : 0; }

  function rsGenerator(n) {
    var g = [1];
    for (var i = 0; i < n; i++) {
      var next = new Array(g.length + 1).fill(0);
      for (var j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= gfMul(g[j], EXP[i]);
      }
      g = next;
    }
    return g;
  }

  function rsEncode(data, n) {
    var gen = rsGenerator(n);
    var res = new Array(n).fill(0);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res[0];
      res.shift(); res.push(0);
      for (var j = 0; j < n; j++) res[j] ^= gfMul(gen[j + 1], factor);
    }
    return res;
  }

  /* ---------- Wersiýa tablisasy (ECC M) ---------- */
  var VERSIONS = {
    1: { ecc: 10, blocks: [16] },
    2: { ecc: 16, blocks: [28] },
    3: { ecc: 26, blocks: [44] },
    4: { ecc: 18, blocks: [32, 32] },
    5: { ecc: 24, blocks: [43, 43] },
    6: { ecc: 16, blocks: [27, 27, 27, 27] },
    7: { ecc: 18, blocks: [31, 31, 31, 31] },
    8: { ecc: 22, blocks: [38, 38, 39, 39] },
    9: { ecc: 22, blocks: [36, 36, 36, 37, 37] },
    10: { ecc: 26, blocks: [43, 43, 43, 43, 44] }
  };
  var ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
  };

  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c >= 0xD800 && c <= 0xDBFF) {
        var c2 = str.charCodeAt(++i) || 0;
        var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
        out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }

  function capacity(v) {
    var blocks = VERSIONS[v].blocks, n = 0;
    for (var i = 0; i < blocks.length; i++) n += blocks[i];
    return n;
  }

  function pickVersion(len) {
    for (var v = 1; v <= 10; v++) {
      var headerBits = 4 + (v <= 9 ? 8 : 16);
      if (capacity(v) * 8 >= headerBits + len * 8) return v;
    }
    throw new Error('QR: maglumat gaty uzyn');
  }

  function dataCodewords(bytes, version) {
    var cap = capacity(version);
    var bits = [];
    function push(val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); }
    push(4, 4);                                  // byte mode
    push(bytes.length, version <= 9 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) push(bytes[i], 8);
    var total = cap * 8;
    for (var t = 0; t < 4 && bits.length < total; t++) bits.push(0);   // terminator
    while (bits.length % 8) bits.push(0);
    var out = [];
    for (var b = 0; b < bits.length; b += 8) {
      var v = 0;
      for (var k = 0; k < 8; k++) v = (v << 1) | bits[b + k];
      out.push(v);
    }
    var pad = [0xEC, 0x11], pi = 0;
    while (out.length < cap) { out.push(pad[pi]); pi = 1 - pi; }
    return out;
  }

  function interleave(data, version) {
    var conf = VERSIONS[version], blocks = conf.blocks, ecc = conf.ecc;
    var dataBlocks = [], ecBlocks = [], pos = 0;
    for (var i = 0; i < blocks.length; i++) {
      var blk = data.slice(pos, pos + blocks[i]);
      pos += blocks[i];
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecc));
    }
    var out = [], maxLen = Math.max.apply(null, blocks);
    for (var c = 0; c < maxLen; c++) {
      for (var b2 = 0; b2 < blocks.length; b2++) {
        if (c < dataBlocks[b2].length) out.push(dataBlocks[b2][c]);
      }
    }
    for (var e = 0; e < ecc; e++) {
      for (var b3 = 0; b3 < blocks.length; b3++) out.push(ecBlocks[b3][e]);
    }
    return out;
  }

  function formatBits(mask) {
    var data = (0 << 3) | mask;                 // ECC M = 0
    var rem = data;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }

  function versionBits(version) {
    var rem = version;
    for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1F25);
    return (version << 12) | rem;
  }

  var MASKS = [
    function (r, c) { return (r + c) % 2 === 0; },
    function (r) { return r % 2 === 0; },
    function (r, c) { return c % 3 === 0; },
    function (r, c) { return (r + c) % 3 === 0; },
    function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; },
    function (r, c) { return ((r * c) % 2) + ((r * c) % 3) === 0; },
    function (r, c) { return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; },
    function (r, c) { return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; }
  ];

  function buildBase(version) {
    var size = 4 * version + 17;
    var mod = [], fn = [];
    for (var i = 0; i < size; i++) { mod.push(new Array(size).fill(0)); fn.push(new Array(size).fill(false)); }
    function set(r, c, v) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mod[r][c] = v ? 1 : 0; fn[r][c] = true;
    }
    function finder(r0, c0) {
      for (var dr = -1; dr <= 7; dr++) for (var dc = -1; dc <= 7; dc++) {
        var inF = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        var dark = inF && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        set(r0 + dr, c0 + dc, dark);
      }
    }
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
    for (var t = 0; t < size; t++) {
      if (!fn[6][t]) set(6, t, t % 2 === 0);
      if (!fn[t][6]) set(t, 6, t % 2 === 0);
    }
    var pos = ALIGN[version] || [];
    for (var a = 0; a < pos.length; a++) for (var b = 0; b < pos.length; b++) {
      var pr = pos[a], pc = pos[b];
      if ((pr === 6 && pc === 6) || (pr === 6 && pc === size - 7) || (pr === size - 7 && pc === 6)) continue;
      for (var dr2 = -2; dr2 <= 2; dr2++) for (var dc2 = -2; dc2 <= 2; dc2++) {
        set(pr + dr2, pc + dc2, Math.max(Math.abs(dr2), Math.abs(dc2)) !== 1);
      }
    }
    for (var k = 0; k <= 5; k++) set(k, 8, false);
    set(7, 8, false); set(8, 8, false); set(8, 7, false);
    for (var k2 = 9; k2 < 15; k2++) set(8, 14 - k2, false);
    for (var k3 = 0; k3 < 8; k3++) set(8, size - 1 - k3, false);
    for (var k4 = 8; k4 < 15; k4++) set(size - 15 + k4, 8, false);
    set(size - 8, 8, true);                     // gara modul
    if (version >= 7) {
      var vb = versionBits(version);
      for (var vi = 0; vi < 18; vi++) {
        var bit = (vb >> vi) & 1;
        var x = size - 11 + (vi % 3), y = Math.floor(vi / 3);
        set(y, x, bit); set(x, y, bit);
      }
    }
    return { size: size, mod: mod, fn: fn };
  }

  function placeData(base, codewords) {
    var size = base.size, mod = base.mod, fn = base.fn, i = 0, total = codewords.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var j = 0; j < 2; j++) {
          var c = right - j;
          var upward = ((right + 1) & 2) === 0;
          var r = upward ? size - 1 - vert : vert;
          if (!fn[r][c] && i < total) {
            mod[r][c] = (codewords[i >> 3] >> (7 - (i & 7))) & 1;
            i++;
          }
        }
      }
    }
  }

  function applyFormat(mod, size, mask) {
    var bits = formatBits(mask);
    function set(r, c, v) { if (r >= 0 && c >= 0 && r < size && c < size) mod[r][c] = v ? 1 : 0; }
    for (var i = 0; i <= 5; i++) set(i, 8, (bits >> i) & 1);
    set(7, 8, (bits >> 6) & 1);
    set(8, 8, (bits >> 7) & 1);
    set(8, 7, (bits >> 8) & 1);
    for (var j = 9; j < 15; j++) set(8, 14 - j, (bits >> j) & 1);
    for (var k = 0; k < 8; k++) set(8, size - 1 - k, (bits >> k) & 1);
    for (var m = 8; m < 15; m++) set(size - 15 + m, 8, (bits >> m) & 1);
    set(size - 8, 8, true);
  }

  function penalty(mod, size) {
    var score = 0, r, c, run, i;
    for (r = 0; r < size; r++) {
      run = 1;
      for (c = 1; c < size; c++) {
        if (mod[r][c] === mod[r][c - 1]) { run++; if (run === 5) score += 3; else if (run > 5) score += 1; }
        else run = 1;
      }
    }
    for (c = 0; c < size; c++) {
      run = 1;
      for (r = 1; r < size; r++) {
        if (mod[r][c] === mod[r - 1][c]) { run++; if (run === 5) score += 3; else if (run > 5) score += 1; }
        else run = 1;
      }
    }
    for (r = 0; r < size - 1; r++) for (c = 0; c < size - 1; c++) {
      var v = mod[r][c];
      if (v === mod[r][c + 1] && v === mod[r + 1][c] && v === mod[r + 1][c + 1]) score += 3;
    }
    var pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    function match(line, at, pat) {
      for (var q = 0; q < 11; q++) if (line[at + q] !== pat[q]) return false;
      return true;
    }
    for (r = 0; r < size; r++) {
      var rowLine = mod[r];
      for (c = 0; c + 11 <= size; c++) if (match(rowLine, c, pat1) || match(rowLine, c, pat2)) score += 40;
    }
    for (c = 0; c < size; c++) {
      var col = [];
      for (r = 0; r < size; r++) col.push(mod[r][c]);
      for (i = 0; i + 11 <= size; i++) if (match(col, i, pat1) || match(col, i, pat2)) score += 40;
    }
    var dark = 0;
    for (r = 0; r < size; r++) for (c = 0; c < size; c++) dark += mod[r][c];
    var pct = dark * 100 / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encode(text, forceMask) {
    var bytes = utf8Bytes(String(text));
    var version = pickVersion(bytes.length);
    var data = dataCodewords(bytes, version);
    var cw = interleave(data, version);
    var best = null, bestScore = Infinity;
    var maskFrom = (typeof forceMask === 'number' && forceMask >= 0 && forceMask < 8) ? forceMask : 0;
    var maskTo = (typeof forceMask === 'number' && forceMask >= 0 && forceMask < 8) ? forceMask + 1 : 8;
    for (var mask = maskFrom; mask < maskTo; mask++) {
      var base = buildBase(version);
      placeData(base, cw);
      var mod = base.mod, fn = base.fn, size = base.size, r, c;
      for (r = 0; r < size; r++) for (c = 0; c < size; c++) {
        if (!fn[r][c] && MASKS[mask](r, c)) mod[r][c] ^= 1;
      }
      applyFormat(mod, size, mask);
      var sc = penalty(mod, size);
      if (sc < bestScore) { bestScore = sc; best = { size: size, modules: mod, version: version, mask: mask }; }
    }
    return best;
  }

  function svg(text, px) {
    var q = encode(text);
    var n = q.size, quiet = 4, total = n + quiet * 2;
    var size = Math.max(96, Math.round(px || 200));
    var d = [];
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (q.modules[r][c]) d.push('M' + (c + quiet) + ' ' + (r + quiet) + 'h1v1h-1z');
    }
    /* stroke="none" HÖKMAN: sahypadaky ähli SVG-ler üçin stroke berilýär (style.css),
       ol QR modullarynyň üstüne çyzylsa okamaýar. */
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" width="' + size +
      '" height="' + size + '" role="img" aria-label="QR" shape-rendering="crispEdges"' +
      ' stroke="none" fill="none">' +
      '<rect width="' + total + '" height="' + total + '" fill="#fff" stroke="none"/>' +
      '<path d="' + d.join('') + '" fill="#111" stroke="none"/></svg>';
  }

  var API = { encode: encode, svg: svg, _rs: rsEncode, _format: formatBits, _version: versionBits, _capacity: capacity,
    _dataCodewords: dataCodewords, _interleave: interleave, _pickVersion: pickVersion };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.BILIMQR = API;
})(typeof window !== 'undefined' ? window : globalThis);
