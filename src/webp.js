// RGBA → lossless WebP (VP8L), for Telegram stickers: sendSticker takes only WEBP/TGS/WEBM, and we add no dependencies.
// Deliberately small: only the subtract-green transform and a colour cache. Pixels are literals, colour-cache hits or
// runs copied from the pixel to the left or the one above; each alphabet gets its own Huffman code. The cat has flat
// colours and a transparent background, so that keeps a 512 px sticker well under Telegram's 512 KB.
// Spec: https://developers.google.com/speed/webp/docs/webp_lossless_bitstream_specification

class Bits {
  constructor(size) { this.buf = Buffer.alloc(size); this.pos = 0; this.acc = 0; this.n = 0; }
  /** LSB-first, as VP8L reads. */
  put(value, count) {
    for (let i = 0; i < count; i++) {
      this.acc |= ((value >>> i) & 1) << this.n;
      if (++this.n === 8) this.flush();
    }
  }
  flush() {
    if (this.pos >= this.buf.length) this.buf = Buffer.concat([this.buf, Buffer.alloc(this.buf.length)]);
    this.buf[this.pos++] = this.acc;
    this.acc = 0; this.n = 0;
  }
  /** A prefix code is read bit by bit starting from its most significant bit. */
  code(code, len) { for (let i = len - 1; i >= 0; i--) this.put((code >>> i) & 1, 1); }
  end() { if (this.n) this.flush(); return this.buf.subarray(0, this.pos); }
}

const ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const CACHE_BITS = 10;
const GREEN = 256 + 24 + (1 << CACHE_BITS); // literals, length prefixes, colour cache

/** Huffman code lengths ≤ limit. Always at least two used symbols, so every code is a complete tree. */
export function huffmanLengths(freq, limit) {
  const f = freq.slice();
  let used = f.filter((x) => x > 0).length;
  for (let s = 0; used < 2; s++) if (!f[s]) { f[s] = 1; used++; }
  for (let shift = 0; ; shift++) {
    const nodes = [];
    f.forEach((x, s) => { if (x > 0) nodes.push({ w: Math.max(1, x >> shift), s }); });
    const heap = nodes.slice().sort((a, b) => a.w - b.w);
    while (heap.length > 1) {
      const a = heap.shift(), b = heap.shift();
      const node = { w: a.w + b.w, kids: [a, b] };
      let i = heap.findIndex((n) => n.w > node.w);
      if (i < 0) i = heap.length;
      heap.splice(i, 0, node);
    }
    const lengths = new Array(f.length).fill(0);
    const walk = (n, d) => { if (n.kids) { walk(n.kids[0], d + 1); walk(n.kids[1], d + 1); } else lengths[n.s] = d; };
    walk(heap[0], 0);
    if (Math.max(...lengths) <= limit) return lengths;
  }
}

/** Canonical codes: shorter first, then by symbol. */
function codesFor(lengths) {
  const codes = new Array(lengths.length).fill(0);
  const max = Math.max(...lengths);
  let code = 0;
  for (let len = 1; len <= max; len++) {
    lengths.forEach((l, s) => { if (l === len) codes[s] = code++; });
    code <<= 1;
  }
  return codes;
}

/** A "normal" prefix code: its lengths are sent with a code-length code (no repeat symbols 16–18). */
function writeCode(w, lengths) {
  const freq = new Array(19).fill(0);
  for (const l of lengths) freq[l]++;
  const cl = huffmanLengths(freq, 7);
  let n = 19;
  while (n > 4 && cl[ORDER[n - 1]] === 0) n--;
  w.put(0, 1);
  w.put(n - 4, 4);
  for (let i = 0; i < n; i++) w.put(cl[ORDER[i]], 3);
  w.put(0, 1); // max_symbol = alphabet size
  const codes = codesFor(cl);
  for (const l of lengths) w.code(codes[l], cl[l]);
  return codesFor(lengths);
}

/** Length prefix: value ≥ 1 → [prefix, extraBits, extra]. */
function prefix(value) {
  const n = value - 1;
  if (n < 4) return [n, 0, 0];
  const h = 31 - Math.clz32(n);
  const extraBits = h - 1;
  return [2 * h + ((n >>> (h - 1)) & 1), extraBits, n & ((1 << extraBits) - 1)];
}

/**
 * @param {Uint8Array} rgba width*height*4 bytes, row by row, straight (not premultiplied) alpha
 * @returns {Buffer} a .webp file
 */
export function encodeWebP(rgba, width, height) {
  if (!(width >= 1 && height >= 1 && width <= 16384 && height <= 16384)) throw new Error('webp: bad size');
  const px = new Uint32Array(width * height);
  let alpha = false;
  for (let i = 0; i < px.length; i++) {
    const a = rgba[i * 4 + 3];
    if (a !== 255) alpha = true;
    const g = rgba[i * 4 + 1];
    // subtract green: red and blue are stored as the difference from green
    px[i] = ((a << 24) | (((rgba[i * 4] - g) & 255) << 16) | (g << 8) | ((rgba[i * 4 + 2] - g) & 255)) >>> 0;
  }

  // tokens: a pixel (literal) or a copy [length, up?]
  const tokens = [];
  const fg = new Array(GREEN).fill(0), fr = new Array(256).fill(0), fb = new Array(256).fill(0), fa = new Array(256).fill(0);
  const fd = [0, 0]; // distance prefix 0 = value 1 = the pixel above, prefix 1 = value 2 = the pixel to the left
  const runFrom = (i, back) => {
    let k = 0;
    if (i - back >= 0) while (k < 4096 && i + k < px.length && px[i + k] === px[i + k - back]) k++;
    return k;
  };
  // the decoder puts every pixel it produces into the cache, so the encoder does the same
  const cache = new Uint32Array(1 << CACHE_BITS), cached = new Uint8Array(1 << CACHE_BITS);
  const slot = (c) => Math.imul(0x1e35a7bd, c) >>> (32 - CACHE_BITS);
  const remember = (c) => { const k = slot(c); cache[k] = c; cached[k] = 1; };
  for (let i = 0; i < px.length;) {
    const left = runFrom(i, 1), up = runFrom(i, width);
    const run = Math.max(left, up);
    if (run >= 3) {
      const isUp = up > left;
      tokens.push(run, isUp ? 1 : 0);
      fg[256 + prefix(run)[0]]++;
      fd[isUp ? 0 : 1]++;
      for (let k = 0; k < run; k++) remember(px[i + k]);
      i += run;
      continue;
    }
    const c = px[i++];
    const k = slot(c);
    if (cached[k] && cache[k] === c) {
      tokens.push(-2, k);
      fg[256 + 24 + k]++;
    } else {
      tokens.push(-1, c);
      fg[(c >>> 8) & 255]++; fr[(c >>> 16) & 255]++; fb[c & 255]++; fa[c >>> 24]++;
    }
    remember(c);
  }

  const w = new Bits(64 * 1024);
  w.put(0x2f, 8);
  w.put(width - 1, 14);
  w.put(height - 1, 14);
  w.put(alpha ? 1 : 0, 1);
  w.put(0, 3); // version
  w.put(1, 1); w.put(2, 2); // transform: subtract green
  w.put(0, 1); // no more transforms
  w.put(1, 1); w.put(CACHE_BITS, 4); // colour cache
  w.put(0, 1); // no meta prefix codes

  const lg = huffmanLengths(fg, 15), lr = huffmanLengths(fr, 15), lb = huffmanLengths(fb, 15), la = huffmanLengths(fa, 15);
  const cg = writeCode(w, lg), cr = writeCode(w, lr), cb = writeCode(w, lb), ca = writeCode(w, la);
  // distance: a simple code with two symbols, 0 (above) → bit 0, 1 (left) → bit 1
  w.put(1, 1); w.put(1, 1); w.put(0, 1); w.put(0, 1); w.put(1, 8);

  for (let t = 0; t < tokens.length; t += 2) {
    if (tokens[t] === -2) {
      const sym = 256 + 24 + tokens[t + 1];
      w.code(cg[sym], lg[sym]);
    } else if (tokens[t] < 0) {
      const c = tokens[t + 1];
      const G = (c >>> 8) & 255, R = (c >>> 16) & 255, B = c & 255, A = c >>> 24;
      w.code(cg[G], lg[G]); w.code(cr[R], lr[R]); w.code(cb[B], lb[B]); w.code(ca[A], la[A]);
    } else {
      const [p, eb, ex] = prefix(tokens[t]);
      w.code(cg[256 + p], lg[256 + p]);
      w.put(ex, eb);
      w.put(tokens[t + 1] ? 0 : 1, 1); // distance symbol; its values 1 and 2 have no extra bits
    }
  }

  const data = w.end();
  const chunk = data.length + (data.length & 1);
  const out = Buffer.alloc(20 + chunk);
  out.write('RIFF', 0); out.writeUInt32LE(12 + chunk, 4); out.write('WEBP', 8);
  out.write('VP8L', 12); out.writeUInt32LE(data.length, 16);
  data.copy(out, 20);
  return out;
}

/** resvg gives premultiplied RGBA; WebP wants straight alpha. */
export function unpremultiply(rgba) {
  const out = new Uint8Array(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3];
    out[i + 3] = a;
    if (a === 0) continue;
    for (let k = 0; k < 3; k++) out[i + k] = Math.min(255, Math.round((rgba[i + k] * 255) / a));
  }
  return out;
}
