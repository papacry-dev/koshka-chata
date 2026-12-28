// A small animated GIF encoder (no dependencies): one global palette (median cut), LZW, looping forever.
// Used for the gallery post: a short moving picture in the group chat (Telegram plays a GIF like a sticker).

/** frames: RGBA buffers (w*h*4, alpha ignored), delay in 1/100 s. Returns a Buffer with the GIF. */
export function encodeGIF(frames, w, h, delay = 8) {
  const palette = medianCut(sample(frames), 256);
  const lookup = nearest(palette);
  const out = [];
  const bytes = (...b) => out.push(Buffer.from(b));
  const word = (n) => [n & 255, (n >> 8) & 255];
  out.push(Buffer.from('GIF89a'));
  bytes(...word(w), ...word(h), 0xf7, 0, 0); // global colour table, 256 entries
  const table = Buffer.alloc(256 * 3);
  palette.forEach(([r, g, b], i) => { table[i * 3] = r; table[i * 3 + 1] = g; table[i * 3 + 2] = b; });
  out.push(table);
  bytes(0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0); // loop forever
  for (const rgba of frames) {
    bytes(0x21, 0xf9, 4, 0x04, ...word(delay), 0, 0); // graphic control: keep, delay
    bytes(0x2c, 0, 0, 0, 0, ...word(w), ...word(h), 0);
    const idx = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < idx.length; i++, p += 4) idx[i] = lookup(rgba[p], rgba[p + 1], rgba[p + 2]);
    out.push(Buffer.from([8]), lzw(idx, 8));
  }
  bytes(0x3b);
  return Buffer.concat(out);
}

function sample(frames) {
  const px = [];
  for (const f of frames) for (let p = 0; p < f.length; p += 4 * 7) px.push([f[p], f[p + 1], f[p + 2]]);
  return px;
}

function medianCut(px, n) {
  let boxes = [px];
  while (boxes.length < n) {
    let best = -1, range = -1, ch = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
        if (hi - lo > range) { range = hi - lo; best = i; ch = c; }
      }
    });
    if (best < 0 || range <= 0) break;
    const b = boxes[best].sort((x, y) => x[ch] - y[ch]);
    const mid = b.length >> 1;
    boxes.splice(best, 1, b.slice(0, mid), b.slice(mid));
  }
  const pal = boxes.map((b) => {
    const s = [0, 0, 0];
    for (const p of b) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; }
    return s.map((v) => Math.round(v / b.length));
  });
  while (pal.length < n) pal.push([0, 0, 0]);
  return pal;
}

function nearest(pal) {
  const cache = new Map();
  return (r, g, b) => {
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let i = cache.get(key);
    if (i !== undefined) return i;
    let d = Infinity;
    for (let k = 0; k < pal.length; k++) {
      const [pr, pg, pb] = pal[k];
      const e = (pr - r) ** 2 * 3 + (pg - g) ** 2 * 4 + (pb - b) ** 2 * 2;
      if (e < d) { d = e; i = k; }
    }
    cache.set(key, i);
    return i;
  };
}

/** GIF LZW: variable code size up to 12 bits, data split into ≤255-byte sub-blocks. */
function lzw(idx, min) {
  const clear = 1 << min, end = clear + 1;
  let size = min + 1, next = end + 1;
  let dict = new Map();
  const bytes = [];
  let acc = 0, bits = 0;
  const put = (code) => {
    acc |= code << bits; bits += size;
    while (bits >= 8) { bytes.push(acc & 255); acc >>>= 8; bits -= 8; }
  };
  put(clear);
  let prefix = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i];
    const key = prefix * 4096 + k;
    const hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    put(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > (1 << size) && size < 12) size++;
    } else {
      put(clear);
      dict = new Map(); size = min + 1; next = end + 1;
    }
    prefix = k;
  }
  put(prefix);
  put(end);
  if (bits > 0) bytes.push(acc & 255);
  const blocks = [];
  for (let i = 0; i < bytes.length; i += 255) {
    const part = bytes.slice(i, i + 255);
    blocks.push(Buffer.from([part.length, ...part]));
  }
  blocks.push(Buffer.from([0]));
  return Buffer.concat(blocks);
}
