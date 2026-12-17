// Small synchronous SHA-256 (FIPS 180-4). The engine hashes up to ~20,000 times per request,
// and crypto.subtle.digest makes a Promise per call, so a sync version keeps CPU low (03, 07 #11).
// test/unit/sha256.test.ts checks it against Node's crypto.
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
// Int32Array keeps every word a small integer in V8 (Uint32 values above 2^31 become doubles and are ~10x slower).
const KI = new Int32Array(K.buffer);
const W = new Int32Array(64);
const H = new Int32Array(8);
const enc = new TextEncoder();

function compress(): void {
  for (let i = 16; i < 64; i++) {
    const a = W[i - 15], b = W[i - 2];
    const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
    const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
    W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
  }
  let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
  for (let i = 0; i < 64; i++) {
    const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const ch = (e & f) ^ (~e & g);
    const t1 = (h + S1 + ch + KI[i] + W[i]) | 0;
    const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const maj = (a & b) ^ (a & c) ^ (b & c);
    const t2 = (S0 + maj) | 0;
    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
  }
  H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
  H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
}
function reset(): void {
  H[0] = 0x6a09e667; H[1] = 0xbb67ae85 | 0; H[2] = 0x3c6ef372; H[3] = 0xa54ff53a | 0;
  H[4] = 0x510e527f; H[5] = 0x9b05688c | 0; H[6] = 0x1f83d9ab; H[7] = 0x5be0cd19;
}
/** Hash into H. Short ASCII strings (every id the engine makes) take an allocation-free one-block path. */
function hashInto(input: string | Uint8Array): void {
  reset();
  if (typeof input === 'string' && input.length < 56) {
    W.fill(0, 0, 16);
    const n = input.length;
    let ascii = true;
    for (let i = 0; i < n; i++) {
      const ch = input.charCodeAt(i);
      if (ch > 0x7f) { ascii = false; break; }
      W[i >> 2] |= ch << (24 - (i & 3) * 8);
    }
    if (ascii) {
      W[n >> 2] |= 0x80 << (24 - (n & 3) * 8);
      W[15] = n * 8;
      compress();
      return;
    }
  }
  const msg = typeof input === 'string' ? enc.encode(input) : input;
  const bitLen = msg.length * 8;
  const total = (((msg.length + 9) + 63) >> 6) << 6;
  const buf = new Uint8Array(total);
  buf.set(msg);
  buf[msg.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(total - 8, Math.floor(bitLen / 0x100000000));
  dv.setUint32(total - 4, bitLen >>> 0);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getInt32(off + i * 4);
    compress();
  }
}

export function sha256(input: string | Uint8Array): Uint8Array {
  hashInto(input);
  const out = new Uint8Array(32);
  const o = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) o.setInt32(i * 4, H[i]);
  return out;
}

/** First three big-endian uint32 words of SHA-256(text), each divided by 2^32. */
export function unit3(text: string): [number, number, number] {
  hashInto(text);
  return [(H[0] >>> 0) / 2 ** 32, (H[1] >>> 0) / 2 ** 32, (H[2] >>> 0) / 2 ** 32];
}
