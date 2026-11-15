/* The Edge token, ported line for line — and why it has to be a port.
 *
 * Microsoft's public read-aloud service (the one the Edge browser uses on any page: "Read aloud")
 * answers with 322 neural voices in 100+ languages, Moroccan Arabic included, with no key, no
 * account and no quota. It is, by a wide margin, the best free voice a web page can reach.
 *
 * It also refuses to open the socket without a `Sec-MS-GEC` token, and that token is not the plain
 * SHA-256 it used to be: the current version is built from a modified SHA-256 (a different initial
 * state, one changed round constant, a schedule seeded before the message) and a second, custom
 * 64-bit mixer (CS64). This file reproduces both, exactly, against the reference implementation in
 * the `edge-tts` python package (the same one every "openai-edge-tts" server wraps).
 *
 * Nothing is copied blindly: `scripts/audit/audit_t106.py` asks the reference implementation for the
 * token of a dozen timestamps and compares them to what this file returns. If Microsoft changes the
 * recipe, that test goes red the same day, which is the only honest way to depend on a closed door.
 *
 * The token changes every five minutes; it is computed, never stored.
 */

const U32 = 0xffffffff;
const TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const WIN_EPOCH = 11_644_473_600n;

const SHA256_INITIAL = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];
const SHA256_STATE = [
  0xfd9fbea2, 0x91243ce7, 0xbe499094, 0xcd2e1e0a, 0x6c006f49, 0x04bd35ab, 0xfeb0a7e4, 0x03effbd2,
];
const SHA256_SCHEDULE = [
  0xeb24bf9e, 0x1558691f, 0xa0c09ee2, 0x0cfa32ba, 0xa622ee8c, 0xd1dd9491, 0xc0dd25a0, 0xf9e70ab6,
  0xf0c31573, 0x7058ce4e, 0x7188e606, 0x00e5ab33, 0xd258b060, 0x72766564,
];
const ROUND_CONSTANTS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const SHA256_ADJUSTMENT = 0xc9dc06a7;
const BLOCK_CONSTANTS = [...ROUND_CONSTANTS.slice(0, 14), SHA256_ADJUSTMENT, ...ROUND_CONSTANTS.slice(15)];
const SIGMA0_ADJUSTMENT = 0x059c0b80;
const SIGMA1_ADJUSTMENT = 0x000b92c0;

const CS64_COEFFICIENTS: [number, number][] = [
  [0xe82e91b1, 0xb32700d0],
  [0x44de24c6, 0x88dff51d],
  [0x3beb65bc, 0x29514038],
  [0xc89c5933, 0xb328cbdf],
  [0x8d1ec211, 0xd405b4d5],
  [0x314ef5d5, 0x26e55f3c],
  [0xe92491b1, 0x607801c6],
  [0xf0a5b9d5, 0x82b2c1fb],
  [0x06064cf3, 0xfa51a3da],
  [0xda79fa60, 0x207cc464],
  [0xbed20560, 0x3c3c74f3],
  [0x89f9c9f8, 0xd2d14b61],
  [0x35fa38c6, 0xbb04a2c1],
  [0xcb49e3c6, 0xc5626167],
];
const CS64_FACTOR = 0x82893933;
const CS64_ADJUSTMENT0 = 0xf2f90b1a;
const CS64_ADJUSTMENT1 = 0x0b1a0000;

const rol16 = (value: number) => (((value & U32) << 16) | ((value & U32) >>> 16)) & U32;
const shr = (value: number, by: number) => (value & U32) >>> by;
/** rotate right on 32 bits */
const rotr = (value: number, by: number) => (((value & U32) >>> by) | ((value & U32) << (32 - by))) & U32;

const sigma0 = (value: number) => (rotr(value, 7) ^ rotr(value, 18) ^ shr(value, 3)) & U32;
const sigma1 = (value: number) => (rotr(value, 17) ^ rotr(value, 19) ^ shr(value, 10)) & U32;

function expandSchedule(words: number[], from = 16): void {
  for (let index = from; index < 64; index++) {
    const x = words[index - 2]!;
    const y = words[index - 15]!;
    words.push((sigma1(x) + words[index - 7]! + sigma0(y) + words[index - 16]!) & U32);
  }
}

/** The 64 rounds of SHA-256, from an arbitrary state, with the constants this token uses. */
function rounds(state: number[], words: number[], firstRound: number): number[] {
  let [a, b, c, d, e, f, g, h] = state as [number, number, number, number, number, number, number, number];
  const constants = firstRound === 14 ? BLOCK_CONSTANTS : ROUND_CONSTANTS;
  for (let index = firstRound; index < 64; index++) {
    const big1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) & U32;
    const choose = (g ^ (e & (f ^ g))) & U32;
    const t1 = (h + big1 + choose + constants[index]! + words[index]!) % 0x100000000;
    const big0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) & U32;
    const majority = ((a & b) | (c & (a | b))) & U32;
    const t2 = (big0 + majority) % 0x100000000;
    h = g;
    g = f;
    f = e;
    e = (d + t1) % 0x100000000;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) % 0x100000000;
  }
  return [a, b, c, d, e, f, g, h];
}

/** The initial state this recipe uses: a schedule seeded from the first seven bytes. */
function initState(data: Uint8Array): number[] {
  const words: number[] = new Array(14).fill(0);
  words.push(((data[0]! << 16) | (data[1]! << 8) | data[2]!) & U32);
  words.push(((data[3]! << 24) | (data[4]! << 16) | (data[5]! << 8) | data[6]!) & U32);
  for (let index = 16; index < 30; index++) {
    let value = SHA256_SCHEDULE[index - 16]!;
    if (index - 2 >= 14) value += index === 16 ? sigma1(words[index - 2]!) ^ SIGMA1_ADJUSTMENT : sigma1(words[index - 2]!);
    if (index - 7 >= 14) value += words[index - 7]!;
    if (index - 15 >= 14) value += index === 29 ? sigma0(words[index - 15]!) ^ SIGMA0_ADJUSTMENT : sigma0(words[index - 15]!);
    words.push(value & U32);
  }
  words.push(
    (sigma1(words[28]!) + words[23]! + sigma0(words[15]!) + words[14]! + SHA256_ADJUSTMENT - ROUND_CONSTANTS[14]!) % 0x100000000,
  );
  expandSchedule(words, 31);
  const working = rounds(SHA256_STATE, words, 14);
  return working.map((value, index) => (value + SHA256_INITIAL[index]!) % 0x100000000);
}

function sha256Digest(data: Uint8Array): Uint8Array {
  if (data.length < 7) throw new Error("the token salt needs at least seven bytes");
  const length = 57 + data.length;
  const padded: number[] = Array.from(data.subarray(7));
  padded.push(0x80);
  while ((padded.length + 8) % 64 !== 0) padded.push(0);
  /* the bit length, big-endian 64 */
  const bits = BigInt(length) * 8n;
  for (let index = 7; index >= 0; index--) padded.push(Number((bits >> BigInt(index * 8)) & 0xffn));

  let state = initState(data.subarray(0, 7));
  for (let offset = 0; offset < padded.length; offset += 64) {
    const words: number[] = [];
    for (let index = 0; index < 16; index++) {
      const at = offset + index * 4;
      words.push((((padded[at]! << 24) | (padded[at + 1]! << 16) | (padded[at + 2]! << 8) | padded[at + 3]!) & U32) >>> 0);
    }
    expandSchedule(words);
    const working = rounds(state, words, 0);
    state = working.map((value, index) => (value + state[index]!) % 0x100000000);
  }
  const out = new Uint8Array(32);
  state.forEach((value, index) => {
    out[index * 4] = (value >>> 24) & 0xff;
    out[index * 4 + 1] = (value >>> 16) & 0xff;
    out[index * 4 + 2] = (value >>> 8) & 0xff;
    out[index * 4 + 3] = value & 0xff;
  });
  return out;
}

/** Little-endian 32-bit words, zero padded to an even count. */
function wordsLe4Even(data: Uint8Array): number[] {
  const padded = [...Array.from(data)];
  while (padded.length % 4 !== 0) padded.push(0);
  const words: number[] = [];
  for (let index = 0; index < padded.length; index += 4) {
    words.push((padded[index]! | (padded[index + 1]! << 8) | (padded[index + 2]! << 16) | (padded[index + 3]! << 24)) >>> 0);
  }
  if (words.length % 2) words.push(0);
  return words;
}

/** The second mixer: 16 hex characters, from the same salt and the digest above it. */
function cs64Digest(data: Uint8Array, digest: Uint8Array): [number, number] {
  const le32 = (at: number) => (digest[at]! | (digest[at + 1]! << 8) | (digest[at + 2]! << 16) | (digest[at + 3]! << 24)) >>> 0;
  const keyA = (le32(0) | 1) >>> 0;
  const keyB = (le32(4) | 1) >>> 0;
  const factors = [Math.imul(keyA, CS64_FACTOR) >>> 0, Math.imul(keyB, CS64_FACTOR) >>> 0];
  const terms: number[] = CS64_COEFFICIENTS.map(([coefficient], index) => Math.imul(coefficient, factors[index % 2]!) >>> 0);
  const offsets: number[] = CS64_COEFFICIENTS.map(([, offset]) => offset);
  const salt = new Uint8Array(data.length + 1);
  salt[0] = 0;
  salt.set(data, 1);
  const words = wordsLe4Even(salt);
  words.forEach((word, index) => {
    let term = Math.imul(word, index % 2 === 0 ? keyA : keyB) >>> 0;
    let offset = Math.imul(rol16(word), index % 2 === 0 ? 0xef0569fb : 0xc31713db) >>> 0;
    if (index === 0) {
      term = (term + Math.imul(CS64_ADJUSTMENT0, factors[0]!)) >>> 0;
      offset = (offset + CS64_ADJUSTMENT1) >>> 0;
    }
    terms.push(term);
    offsets.push(offset);
  });

  let swapAcc = 0;
  let swapLast = 0;
  let state = 0;
  let acc = 0;
  for (let index = 0; index < terms.length; index += 2) {
    const x = terms[index]!;
    const y = terms[index + 1]!;
    let t = rol16((offsets[index]! + x) >>> 0);
    let q = Math.imul(t, 0x76f50f34) >>> 0;
    swapAcc = (swapAcc + ((Math.imul(rol16(q), 0xc3efea97) >>> 0) + q)) >>> 0;
    t = rol16((offsets[index + 1]! + y) >>> 0);
    q = Math.imul(t, 0x1881ce3c) >>> 0;
    swapLast = ((Math.imul(rol16(q), 0x35bd1ec9) >>> 0) + q) >>> 0;
    swapAcc = (swapAcc + swapLast) >>> 0;

    state = (Math.imul(state, keyA) + x) >>> 0;
    state = Math.imul(rol16(state), 0xcf98b111) >>> 0;
    state = Math.imul(rol16(state), 0x87085b9f) >>> 0;
    state = Math.imul(rol16(state), 0x12ceb96d) >>> 0;
    state = Math.imul(rol16(state), 0x257e1d83) >>> 0;
    acc = (acc + state) >>> 0;
    t = (Math.imul(state, keyB) + y) >>> 0;
    t = Math.imul(rol16(t), 0xa27416f5) >>> 0;
    t = Math.imul(rol16(t), 0xd38396ff) >>> 0;
    state = Math.imul(rol16(Math.imul(rol16(t), 0x7c932b89) >>> 0), 0xbfa49f69) >>> 0;
    acc = (acc + state) >>> 0;
  }
  return [(swapLast ^ state) >>> 0, (swapAcc ^ acc) >>> 0];
}

const HEX = "0123456789ABCDEF";
const hexOf = (bytes: Uint8Array) => Array.from(bytes, (byte) => HEX[byte >> 4]! + HEX[byte & 0x0f]!).join("");
/** The reference packs the two CS64 words little-endian, so the hex is written that way too. */
const hex32le = (value: number) => {
  let out = "";
  for (let index = 0; index < 4; index++) {
    const byte = (value >>> (index * 8)) & 0xff;
    out += HEX[byte >> 4]! + HEX[byte & 0x0f]!;
  }
  return out;
};

/** The token for a given instant (default: now). Valid for five minutes; cheap to compute. */
export function secMsGec(unixSeconds?: number): string {
  const now = BigInt(Math.floor(unixSeconds ?? Date.now() / 1000));
  let seconds = now + WIN_EPOCH;
  seconds -= seconds % 300n;
  const ticks = seconds * 10_000_000n;
  const salt = new TextEncoder().encode(`${ticks.toString()}${TRUSTED_CLIENT_TOKEN}`);
  const digest = sha256Digest(salt);
  const [a, b] = cs64Digest(salt, digest);
  return `${hex32le(a)}${hex32le(b)}-${hexOf(digest)}`;
}

export const EDGE_TOKEN = TRUSTED_CLIENT_TOKEN;
export const EDGE_CHROMIUM = "143.0.3650.75";
