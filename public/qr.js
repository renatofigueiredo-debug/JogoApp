// Gerador de QR Code offline autônomo (compatível com qrcode(0, 'M').createSvgTag())
(function(global) {
  // Implementação compacta QR Code Versão 2/3 Byte Mode ECC-M (suporta URLs locais como http://192.168.15.61:3000/)
  const EC_CODEWORDS_M = [0, 10, 16, 26, 18, 24];
  const DATA_CODEWORDS_M = [0, 16, 28, 44, 64, 86];
  const ALIGN_POS = [[], [], [6, 18], [6, 22], [6, 26], [6, 30]];

  const EXP = new Array(256), LOG = new Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function polyMul(p, q) {
    const r = new Array(p.length + q.length - 1).fill(0);
    for (let i = 0; i < p.length; i++)
      for (let j = 0; j < q.length; j++)
        r[i + j] ^= EXP[LOG[p[i]] + LOG[q[j]]];
    return r;
  }

  function rsGen(n) {
    let g = [1];
    for (let i = 0; i < n; i++) g = polyMul(g, [1, EXP[i]]);
    return g;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGen(ecLen);
    const res = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const c = res[i];
      if (c !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= EXP[LOG[gen[j]] + LOG[c]];
        }
      }
    }
    return res.slice(data.length);
  }

  function makeMatrix(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let ver = 2;
    for (let v = 1; v <= 5; v++) {
      if (bytes.length + 2 <= DATA_CODEWORDS_M[v]) { ver = v; break; }
    }
    const size = ver * 4 + 17;
    const m = Array.from({ length: size }, () => new Array(size).fill(null));
    const locked = Array.from({ length: size }, () => new Array(size).fill(false));

    function setMod(r, c, val, lock = true) {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        m[r][c] = val ? 1 : 0;
        if (lock) locked[r][c] = true;
      }
    }

    function finder(r0, c0) {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const on = r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
            (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setMod(r0 + r, c0 + c, on);
        }
      }
    }
    finder(0, 0);
    finder(0, size - 7);
    finder(size - 7, 0);

    const ap = ALIGN_POS[ver];
    for (const r of ap) {
      for (const c of ap) {
        if (locked[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++)
          for (let dc = -2; dc <= 2; dc++)
            setMod(r + dr, c + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0));
      }
    }

    for (let i = 8; i < size - 8; i++) {
      setMod(6, i, i % 2 === 0);
      setMod(i, 6, i % 2 === 0);
    }
    setMod(size - 8, 8, 1);

    // Format info mask 0, ECC-M (101010000010010)
    const fmt = 0x5412;
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> i) & 1;
      if (i < 6) setMod(i, 8, bit);
      else if (i < 8) setMod(i + 1, 8, bit);
      else setMod(size - 15 + i, 8, bit);

      if (i < 8) setMod(8, size - 1 - i, bit);
      else if (i < 9) setMod(8, 15 - i, bit);
      else setMod(8, 14 - i, bit);
    }

    // Encode bits
    const bits = [];
    const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    pushBits(0b0100, 4);
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);
    pushBits(0, 4);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCap = DATA_CODEWORDS_M[ver];
    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      codewords.push(b);
    }
    const pads = [0xec, 0x11];
    let pi = 0;
    while (codewords.length < dataCap) codewords.push(pads[pi++ % 2]);

    const ec = rsEncode(codewords, EC_CODEWORDS_M[ver]);
    const allBytes = codewords.concat(ec);
    const stream = [];
    for (const b of allBytes) for (let i = 7; i >= 0; i--) stream.push((b >> i) & 1);

    let bitIdx = 0;
    let up = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const r = up ? size - 1 - i : i;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!locked[r][c]) {
            const raw = bitIdx < stream.length ? stream[bitIdx++] : 0;
            const mask = (r + c) % 2 === 0 ? 1 : 0;
            m[r][c] = raw ^ mask;
          }
        }
      }
      up = !up;
    }
    return m;
  }

  global.qrcode = function() {
    let data = '';
    return {
      addData(s) { data += s; },
      make() {},
      createSvgTag(opts) {
        const m = makeMatrix(data);
        const n = m.length;
        const margin = (opts && typeof opts.margin === 'number') ? opts.margin : 2;
        const total = n + margin * 2;
        let rects = '';
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (m[r][c]) rects += `<rect x="${c + margin}" y="${r + margin}" width="1" height="1"/>`;
          }
        }
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fff"/><g fill="#000">${rects}</g></svg>`;
      }
    };
  };
})(window);
