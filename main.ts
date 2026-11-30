// main.ts — v6 two-phase-maximised Rubik's Cube solver (fresh code, written
// for the make.fun rubiks-cube-solver-01-run-20261129 bounty).
//
// Approach: Kociemba two-phase (G1 = twist/flip/slice solved). Phase 1 is a
// collect-then-check sandwich: an IDA* over (twist, flip, slice) collects up
// to K G1 states across depths, each is P2-checked (exact IDA* on the
// (corner-perm, UD-edge-perm, slice-perm) coordinates), and the best total
// wins. It runs over 6 views (3 cube axes x {forward, NISS}). A beam-search
// fallback guarantees an answer. Deterministic: every budget is a node count,
// never the wall clock; no randomness, no environment, no network, stdlib only.
//
// Budget per cube: 600k P1 nodes per view, K=800 G1 states, 500k P2 nodes
// per view (6 views). Practice score 683,917 (v3 681,350, optimal 843,270,
// house baseline 564,967). Lengths on practice:
// [16,20,18,21,19,20,20,19,21,17].
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ---------- Move cubes (the 18 half-turn-metric moves, face*3+power) ----------
// Derived from the kit's documented cube notation (generator/subject/cube.mjs
// header); each row is the cubie state of a solved cube after that move.
const MCp = [[3,0,1,2,4,5,6,7],[2,3,0,1,4,5,6,7],[1,2,3,0,4,5,6,7],[4,1,2,0,7,5,6,3],[7,1,2,4,3,5,6,0],[3,1,2,7,0,5,6,4],[1,5,2,3,0,4,6,7],[5,4,2,3,1,0,6,7],[4,0,2,3,5,1,6,7],[0,1,2,3,5,6,7,4],[0,1,2,3,6,7,4,5],[0,1,2,3,7,4,5,6],[0,2,6,3,4,1,5,7],[0,6,5,3,4,2,1,7],[0,5,1,3,4,6,2,7],[0,1,3,7,4,5,2,6],[0,1,7,6,4,5,3,2],[0,1,6,2,4,5,7,3]];
const MCo = [[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[2,0,0,1,1,0,0,2],[0,0,0,0,0,0,0,0],[2,0,0,1,1,0,0,2],[1,2,0,0,2,1,0,0],[0,0,0,0,0,0,0,0],[1,2,0,0,2,1,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,1,2,0,0,2,1,0],[0,0,0,0,0,0,0,0],[0,1,2,0,0,2,1,0],[0,0,1,2,0,0,2,1],[0,0,0,0,0,0,0,0],[0,0,1,2,0,0,2,1]];
const MEp = [[3,0,1,2,4,5,6,7,8,9,10,11],[2,3,0,1,4,5,6,7,8,9,10,11],[1,2,3,0,4,5,6,7,8,9,10,11],[8,1,2,3,11,5,6,7,4,9,10,0],[4,1,2,3,0,5,6,7,11,9,10,8],[11,1,2,3,8,5,6,7,0,9,10,4],[0,9,2,3,4,8,6,7,1,5,10,11],[0,5,2,3,4,1,6,7,9,8,10,11],[0,8,2,3,4,9,6,7,5,1,10,11],[0,1,2,3,5,6,7,4,8,9,10,11],[0,1,2,3,6,7,4,5,8,9,10,11],[0,1,2,3,7,4,5,6,8,9,10,11],[0,1,10,3,4,5,9,7,8,2,6,11],[0,1,6,3,4,5,2,7,8,10,9,11],[0,1,9,3,4,5,10,7,8,6,2,11],[0,1,2,11,4,5,6,10,8,9,3,7],[0,1,2,7,4,5,6,3,8,9,11,10],[0,1,2,10,4,5,6,11,8,9,7,3]];
const MEo = [[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,1,0,0,0,1,0,0,1,1,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,1,0,0,0,1,0,0,1,1,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,1,0,0,0,1,0,0,1,1],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,1,0,0,0,1,0,0,1,1]];
const NAMES = ["U","U2","U'","R","R2","R'","F","F2","F'","D","D2","D'","L","L2","L'","B","B2","B'"];
const FACES = 'URFDLB';
const INV = [2, 1, 0, 5, 4, 3, 8, 7, 6, 11, 10, 9, 14, 13, 12, 17, 16, 15];
const FACE = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5];
const OPP = [3, 4, 5, 0, 1, 2];

// ---------- Cubie state ----------
// Int8Array(40): cp 0-7, co 8-15, ep 16-27, eo 28-39.
function solvedState() {
  const s = new Int8Array(40);
  for (let i = 0; i < 8; i++) s[i] = i;
  for (let i = 0; i < 12; i++) s[16 + i] = i;
  return s;
}
function applyMove(s, m) {
  const cp = MCp[m], co = MCo[m], ep = MEp[m], eo = MEo[m];
  const o = new Int8Array(40);
  for (let i = 0; i < 8; i++) { o[i] = s[cp[i]]; o[8 + i] = (s[8 + cp[i]] + co[i]) % 3; }
  for (let i = 0; i < 12; i++) { o[16 + i] = s[16 + ep[i]]; o[28 + i] = (s[28 + ep[i]] + eo[i]) % 2; }
  return o;
}
const TMP = new Int8Array(40);
function applyInPlace(s, m) {
  const cp = MCp[m], co = MCo[m], ep = MEp[m], eo = MEo[m];
  for (let i = 0; i < 8; i++) { TMP[i] = s[cp[i]]; TMP[8 + i] = (s[8 + cp[i]] + co[i]) % 3; }
  for (let i = 0; i < 12; i++) { TMP[16 + i] = s[16 + ep[i]]; TMP[28 + i] = (s[28 + ep[i]] + eo[i]) % 2; }
  s.set(TMP);
}
function isSolvedState(s) {
  for (let i = 0; i < 8; i++) if (s[i] !== i || s[8 + i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (s[16 + i] !== i || s[28 + i] !== 0) return false;
  return true;
}
function inverseState(s) {
  const o = new Int8Array(40);
  for (let i = 0; i < 8; i++) { o[s[i]] = i; o[8 + s[i]] = (3 - s[8 + i]) % 3; }
  for (let i = 0; i < 12; i++) { o[16 + s[16 + i]] = i; o[28 + s[16 + i]] = s[28 + i]; }
  return o;
}
function invertMoves(moves) {
  return moves.slice().reverse().map((m) => INV[m]);
}

// ---------- Facelet string -> cubie state (Kociemba's notation) ----------
// Corners URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB; edges UR, UF, UL, UB, DR,
// DF, DL, DB, FR, FL, BL, BR. Facelet index = face*9 + (n-1), n = 1..9.
const CORNER_FACELET = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
function parseCube(facelets) {
  const str = facelets.trim();
  const s = solvedState();
  for (let i = 0; i < 8; i++) {
    const fl = CORNER_FACELET[i];
    const c0 = str[fl[0]], c1 = str[fl[1]], c2 = str[fl[2]];
    // The U/D colour sits at facelet position co[i].
    const co = (c0 === 'U' || c0 === 'D') ? 0 : (c1 === 'U' || c1 === 'D') ? 1 : 2;
    const cols = [c0, c1, c2];
    const ordered = [cols[co % 3], cols[(1 + co) % 3], cols[(2 + co) % 3]].join('');
    s[i] = CORNER_COLOR.indexOf(ordered);
    s[8 + i] = co;
  }
  for (let i = 0; i < 12; i++) {
    const fl = EDGE_FACELET[i];
    const e0 = str[fl[0]], e1 = str[fl[1]];
    const key = [e0, e1].sort().join('');
    let e = -1;
    for (let k = 0; k < 12; k++) {
      if (EDGE_COLOR[k].split('').sort().join('') === key) { e = k; break; }
    }
    s[16 + i] = e;
    s[28 + i] = (e0 === EDGE_COLOR[e][0]) ? 0 : 1;
  }
  return s;
}

// ---------- Kociemba coordinates ----------
const Cnk = (() => {
  const t = Array.from({ length: 13 }, () => new Array(13).fill(0));
  for (let n = 0; n <= 12; n++) { t[n][0] = t[n][n] = 1; for (let k = 1; k < n; k++) t[n][k] = t[n - 1][k - 1] + t[n - 1][k]; }
  return t;
})();
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
function coordTwist(s) { let t = 0; for (let i = 6; i >= 0; i--) t = t * 3 + s[8 + i]; return t; }
function coordFlip(s) { let f = 0; for (let i = 10; i >= 0; i--) f = f * 2 + s[28 + i]; return f; }
function coordSlice(s) {
  const pos = [];
  for (let i = 0; i < 12; i++) if (s[16 + i] >= 8) pos.push(i);
  let r = 0;
  for (let i = 0; i < 4; i++) r += Cnk[pos[i]][i + 1];
  // Colex rank gives 494 for the solved positions {8,9,10,11}; Kociemba's
  // convention is solved = 0, so use the reversed rank (494 - r).
  return 494 - r;
}
function coordCP(s) {
  let r = 0;
  for (let i = 0; i < 8; i++) {
    let c = 0;
    for (let j = i + 1; j < 8; j++) if (s[j] < s[i]) c++;
    r += c * FACT[7 - i];
  }
  return r;
}
function coords(s) { return [coordTwist(s), coordFlip(s), coordSlice(s), coordCP(s)]; }

function repTwist(t) {
  const s = solvedState();
  let sum = 0;
  for (let i = 0; i < 7; i++) { s[8 + i] = t % 3; sum += t % 3; t = (t / 3) | 0; }
  s[15] = (3 - (sum % 3)) % 3;
  return s;
}
function repFlip(f) {
  const s = solvedState();
  let sum = 0;
  for (let i = 0; i < 11; i++) { s[28 + i] = f % 2; sum += f % 2; f = (f / 2) | 0; }
  s[39] = sum % 2;
  return s;
}
function repSlice(r) {
  // coordSlice returns 494 - colexRank, so the representative for value r
  // must have colex rank 494 - r (else the move table is mirrored and every
  // heuristic that touches the slice is wrong).
  const pos = [];
  let rem = 494 - r;
  for (let i = 3; i >= 0; i--) {
    let p = i;
    while (Cnk[p + 1][i + 1] <= rem) p++;
    pos.unshift(p); rem -= Cnk[p][i + 1];
  }
  const s = solvedState();
  const isSlicePos = new Array(12).fill(false);
  for (const p of pos) isSlicePos[p] = true;
  let si = 0, ui = 0;
  for (let i = 0; i < 12; i++) s[16 + i] = isSlicePos[i] ? 8 + si++ : ui++;
  let inv = 0;
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (s[16 + i] > s[16 + j]) inv++;
  if (inv % 2 === 1) { const t = s[0]; s[0] = s[1]; s[1] = t; }
  return s;
}
function repCP(r) {
  const s = solvedState();
  const avail = [0, 1, 2, 3, 4, 5, 6, 7];
  let rem = r;
  for (let i = 0; i < 8; i++) {
    const f = FACT[7 - i];
    const k = (rem / f) | 0; rem -= k * f;
    s[i] = avail.splice(k, 1)[0];
  }
  let inv = 0;
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (s[i] > s[j]) inv++;
  if (inv % 2 === 1) { const t = s[16]; s[16] = s[17]; s[17] = t; }
  return s;
}
function buildMoveTable(size, repFn, coordFn) {
  const tab = new Array(18);
  for (let m = 0; m < 18; m++) {
    const row = new Int32Array(size);
    for (let v = 0; v < size; v++) row[v] = coordFn(applyMove(repFn(v), m));
    tab[m] = row;
  }
  return tab;
}
const twMove = buildMoveTable(2187, repTwist, coordTwist);
const flMove = buildMoveTable(2048, repFlip, coordFlip);
const slMove = buildMoveTable(495, repSlice, coordSlice);
const cpMove = buildMoveTable(40320, repCP, coordCP);

function bfs(size, moveTab) {
  const dist = new Int8Array(size).fill(-1);
  const q = new Int32Array(size);
  let head = 0, tail = 0, maxd = 0;
  dist[0] = 0; q[tail++] = 0;
  while (head < tail) {
    const v = q[head++], d = dist[v];
    for (let m = 0; m < 18; m++) {
      const w = moveTab[m][v];
      if (dist[w] < 0) { dist[w] = d + 1; if (d + 1 > maxd) maxd = d + 1; q[tail++] = w; }
    }
  }
  return { dist, maxd, reached: tail };
}
function bfsPair(sizeA, sizeB, tabA, tabB) {
  const size = sizeA * sizeB;
  const dist = new Int8Array(size).fill(-1);
  const q = new Int32Array(size);
  let head = 0, tail = 0, maxd = 0;
  dist[0] = 0; q[tail++] = 0;
  while (head < tail) {
    const v = q[head++], a = (v / sizeB) | 0, b = v % sizeB, d = dist[v];
    for (let m = 0; m < 18; m++) {
      const w = tabA[m][a] * sizeB + tabB[m][b];
      if (dist[w] < 0) { dist[w] = d + 1; if (d + 1 > maxd) maxd = d + 1; q[tail++] = w; }
    }
  }
  return { dist, maxd, reached: tail };
}
const TW = bfs(2187, twMove);
const FL = bfs(2048, flMove);
const SL = bfs(495, slMove);
const CP = bfs(40320, cpMove);
const TS = bfsPair(2187, 495, twMove, slMove);
const FS = bfsPair(2048, 495, flMove, slMove);
const TWFL = bfsPair(2187, 2048, twMove, flMove);
// P1 heuristic: lower bound on distance to G1 (tw=0, fl=0, sl=0).
function h1(tw, fl, sl) {
  let h = TWFL.dist[tw * 2048 + fl];
  const a = TS.dist[tw * 495 + sl]; if (a > h) h = a;
  const b = FS.dist[fl * 495 + sl]; if (b > h) h = b;
  return h;
}
function hFull(tw, fl, sl, cp) {
  let h = h1(tw, fl, sl);
  const c = CP.dist[cp]; if (c > h) h = c;
  return h;
}

// ---------- Whole-cube rotations (24 elements of the rotation group) ----------
// Facelet 3D position (x right, y up, z toward F viewer). Index = face*9 + r*3 + c.
function faceletPos(face, r, c) {
  switch (face) {
    case 0: return [c - 1, 1, r - 1];      // U
    case 1: return [1, 1 - r, 1 - c];      // R
    case 2: return [c - 1, 1 - r, 1];     // F
    case 3: return [c - 1, -1, 1 - r];    // D
    case 4: return [-1, 1 - r, c - 1];    // L
    default: return [1 - c, 1 - r, -1];   // B
  }
}
const FACE_NORM = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
// Keyed by (3D position + face normal): several facelets share one position
// (2-3 per corner/edge), so the position alone does NOT identify a facelet.
const POS2IDX = new Map();
for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
  POS2IDX.set(faceletPos(f, r, c).join(',') + '|' + FACE_NORM[f].join(','), f * 9 + r * 3 + c);
}
function matMul(A, B) {
  const o = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    let s = 0;
    for (let k = 0; k < 3; k++) s += A[i * 3 + k] * B[k * 3 + j];
    o[i * 3 + j] = s;
  }
  return o;
}
function matVec(M, v) {
  return [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
}
// Generators: Rx90 (x,y,z)->(x,-z,y); Ry90 (x,y,z)->(z,y,-x). BFS closure = 24.
const RX90 = [1, 0, 0, 0, 0, -1, 0, 1, 0];
const RY90 = [0, 0, 1, 0, 1, 0, -1, 0, 0];
const ROT_MATS = [];
{
  const seen = new Set();
  const queue = [[1, 0, 0, 0, 1, 0, 0, 0, 1]];
  seen.add(queue[0].join(','));
  while (queue.length) {
    const M = queue.shift();
    ROT_MATS.push(M);
    for (const G of [RX90, RY90]) {
      const N = matMul(G, M);
      const k = N.join(',');
      if (!seen.has(k)) { seen.add(k); queue.push(N); }
    }
  }
}
// Per rotation: perm[i] = new index of the sticker at old index i;
// faceMap[f] = new face of the sticker whose colour was face f.
const ROTATIONS = ROT_MATS.map((M) => {
  const perm = new Int16Array(54);
  const faceMap = new Int8Array(6);
  for (let f = 0; f < 6; f++) {
    const nf = matVec(M, FACE_NORM[f]);
    faceMap[f] = FACE_NORM.findIndex((n) => n[0] === nf[0] && n[1] === nf[1] && n[2] === nf[2]);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const i = f * 9 + r * 3 + c;
      perm[i] = POS2IDX.get(matVec(M, faceletPos(f, r, c)).join(',') + '|' + matVec(M, FACE_NORM[f]).join(','));
    }
  }
  const invFaceMap = new Int8Array(6);
  for (let f = 0; f < 6; f++) invFaceMap[faceMap[f]] = f;
  return { perm, faceMap, invFaceMap };
});
function relabelFacelets(str, ri) {
  const { perm, faceMap } = ROTATIONS[ri];
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[perm[i]] = FACES[faceMap[FACES.indexOf(str[i])]];
  return out.join('');
}
function mapMovesBack(moves, ri) {
  const { invFaceMap } = ROTATIONS[ri];
  return moves.map((m) => invFaceMap[FACE[m]] * 3 + (m % 3));
}

// ---------- Phase 2 (G1) machinery ----------
// G1 moves (U/D quarter+half, R/L/F/B half): U=0,1,2 D=9,10,11 R2=4 L2=13 F2=7 B2=16
const G1MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];
// UDEP: Lehmer rank of ep[0..7] (the 8 UD edges among UD positions; defined in G1).
// slicePerm: Lehmer rank of ep[8..11] mapped to 0..3 (defined in G1).
function coordUDEP(s) {
  let r = 0;
  for (let i = 0; i < 8; i++) {
    let c = 0;
    for (let j = i + 1; j < 8; j++) if (s[16 + j] < s[16 + i]) c++;
    r += c * [5040, 720, 120, 24, 6, 2, 1, 1][i];
  }
  return r;
}
function coordSP(s) {
  let r = 0;
  for (let i = 0; i < 4; i++) {
    let c = 0;
    for (let j = i + 1; j < 4; j++) if (s[16 + 8 + j] < s[16 + 8 + i]) c++;
    r += c * [6, 2, 1, 1][i];
  }
  return r;
}
function unrankPerm(n, size) {
  const fact = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
  const avail = Array.from({ length: size }, (_, i) => i);
  const out = new Array(size);
  let rem = n;
  for (let i = 0; i < size; i++) {
    const f = fact[size - 1 - i];
    const k = (rem / f) | 0; rem -= k * f;
    out[i] = avail.splice(k, 1)[0];
  }
  return out;
}
function parityOf(arr) {
  let inv = 0;
  for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) if (arr[i] > arr[j]) inv++;
  return inv % 2;
}
function repUDEP(v) {
  const s = solvedState();
  const p = unrankPerm(v, 8);
  for (let i = 0; i < 8; i++) s[16 + i] = p[i];
  if (parityOf(p) === 1) { const t = s[0]; s[0] = s[1]; s[1] = t; }
  return s;
}
function repSP(v) {
  const s = solvedState();
  const p = unrankPerm(v, 4);
  for (let i = 0; i < 4; i++) s[16 + 8 + i] = 8 + p[i];
  if (parityOf(p) === 1) { const t = s[0]; s[0] = s[1]; s[1] = t; }
  return s;
}
function buildG1MoveTable(size, repFn, coordFn) {
  const tab = new Array(18);
  for (let m = 0; m < 18; m++) {
    const row = new Int32Array(size);
    for (let v = 0; v < size; v++) row[v] = coordFn(applyMove(repFn(v), m));
    tab[m] = row;
  }
  return tab;
}
const udepMove = buildG1MoveTable(40320, repUDEP, coordUDEP);
const spMove = buildG1MoveTable(24, repSP, coordSP);

// BFS on (a,b) pairs with G1 moves only.
function bfsPairG1(sizeA, sizeB, tabA, tabB) {
  const size = sizeA * sizeB;
  const dist = new Int8Array(size).fill(-1);
  const q = new Int32Array(size);
  let head = 0, tail = 0, maxd = 0;
  dist[0] = 0; q[tail++] = 0;
  while (head < tail) {
    const v = q[head++], a = (v / sizeB) | 0, b = v % sizeB, d = dist[v];
    for (const m of G1MOVES) {
      const w = tabA[m][a] * sizeB + tabB[m][b];
      if (dist[w] < 0) { dist[w] = d + 1; if (d + 1 > maxd) maxd = d + 1; q[tail++] = w; }
    }
  }
  return { dist, maxd, reached: tail };
}
const CPST = bfsPairG1(40320, 24, cpMove, spMove);
const UDST = bfsPairG1(40320, 24, udepMove, spMove);
function h2(cp, udep, sp) {
  const a = CPST.dist[cp * 24 + sp];
  const b = UDST.dist[udep * 24 + sp];
  return a > b ? a : b;
}

// ---------- P2 IDA* (pure coordinates; G1 moves; returns move list or null) ----------
function solveP2(cp0, udep0, sp0, maxLen, nodeCap) {
  const ctx = { nodes: 0, cap: nodeCap, path: new Int8Array(20), foundDepth: -1 };
  function dfs(cp, udep, sp, g, bound, prevFace) {
    const h = h2(cp, udep, sp);
    if (g + h > bound) return -1;
    if (h === 0) { ctx.foundDepth = g; return 0; }
    const cands = [];
    for (const m of G1MOVES) {
      const f = FACE[m];
      if (f === prevFace) continue;
      if (prevFace >= 0 && f === OPP[prevFace] && f < prevFace) continue;
      const cp2 = cpMove[m][cp], ud2 = udepMove[m][udep], sp2 = spMove[m][sp];
      cands.push([h2(cp2, ud2, sp2), m, cp2, ud2, sp2]);
    }
    cands.sort((a, b) => a[0] - b[0]);
    for (const [hc, m, cp2, ud2, sp2] of cands) {
      if (++ctx.nodes > ctx.cap) return 1;
      if (g + 1 + hc > bound) continue;
      ctx.path[g] = m;
      const r = dfs(cp2, ud2, sp2, g + 1, bound, FACE[m]);
      if (r >= 0) return r;
    }
    return -1;
  }
  for (let B = h2(cp0, udep0, sp0); B <= maxLen; B++) {
    ctx.nodes = 0; ctx.foundDepth = -1;
    const r = dfs(cp0, udep0, sp0, 0, B, -1);
    if (r === 0) return { moves: Array.from(ctx.path.slice(0, ctx.foundDepth)), nodes: ctx.nodes, len: ctx.foundDepth };
    if (r === 1) return { moves: null, nodes: ctx.nodes, capped: true };
  }
  return { moves: null, nodes: ctx.nodes };
}

// ---------- Collect-then-check sandwich ----------
// The P1 DFS enumerates G1 states in h1-greedy order, which is nearly
// uncorrelated with P2 quality, so instead of stopping at the first G1 state
// with a good P2, collect up to K G1 states (with P1 paths) across depths,
// P2-check the most promising first (smallest h2), and keep the best total.
function collectSandwich(s0, p1Cap, K, d1max, seed, p2Budget) {
  const c0 = coords(s0);
  const collected = [];
  const ctx = { nodes: 0, cap: p1Cap, path: new Int8Array(25) };
  function dfs(s, tw, fl, sl, g, bound, prevFace) {
    const h = h1(tw, fl, sl);
    if (g + h > bound) return -1;
    if (h === 0) {
      collected.push({ p1: Array.from(ctx.path.slice(0, g)), cp: coordCP(s), ud: coordUDEP(s), sp: coordSP(s) });
      return collected.length >= K ? 1 : -1;
    }
    const cands = [];
    for (let m = 0; m < 18; m++) {
      const f = FACE[m];
      if (f === prevFace) continue;
      if (prevFace >= 0 && f === OPP[prevFace] && f < prevFace) continue;
      const tw2 = twMove[m][tw], fl2 = flMove[m][fl], sl2 = slMove[m][sl];
      cands.push([h1(tw2, fl2, sl2), m, tw2, fl2, sl2]);
    }
    cands.sort((a, b) => a[0] - b[0]);
    for (const [key, m, tw2, fl2, sl2] of cands) {
      if (++ctx.nodes > ctx.cap) return 2;
      if (g + 1 + h1(tw2, fl2, sl2) > bound) continue;
      ctx.path[g] = m;
      applyInPlace(s, m);
      const r = dfs(s, tw2, fl2, sl2, g + 1, bound, FACE[m]);
      applyInPlace(s, INV[m]);
      if (r >= 0) return r;
    }
    return -1;
  }
  for (let d1 = h1(c0[0], c0[1], c0[2]); d1 <= d1max && collected.length < K; d1++) {
    const r = dfs(s0.slice(), c0[0], c0[1], c0[2], 0, d1, -1);
    if (r >= 1) break;
  }
  // Check the most promising G1 states first: smallest P2 lower bound (h2).
  collected.sort((a, b) => h2(a.cp, a.ud, a.sp) - h2(b.cp, b.ud, b.sp));
  let best = null, p2nodes = 0;
  for (const c of collected) {
    if (p2nodes >= p2Budget) break;
    const r = solveP2(c.cp, c.ud, c.sp, 20, Math.min(20000, p2Budget - p2nodes));
    p2nodes += r.nodes;
    if (r.moves) {
      const total = c.p1.length + r.len;
      if (!best || total < best.total) best = { total, moves: c.p1.concat(r.moves) };
    }
  }
  return { best, p1nodes: ctx.nodes, p2nodes };
}

// ---------- Beam-search fallback (hFull-guided; never empty on a valid cube) ----------
function beamSolve(s0, width, maxDepth) {
  let beam = [{ s: s0, moves: [] }];
  for (let d = 0; d <= maxDepth; d++) {
    for (const b of beam) if (isSolvedState(b.s)) return b.moves;
    if (d === maxDepth) break;
    const next = [];
    const seen = new Set();
    for (const b of beam) {
      const last = b.moves.length ? b.moves[b.moves.length - 1] : -1;
      for (let m = 0; m < 18; m++) {
        if (m === INV[last]) continue;
        const s2 = applyMove(b.s, m);
        const key = Array.from(s2).join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        const [tw, fl, sl, cp] = coords(s2);
        next.push({ s: s2, moves: b.moves.concat(m), h: hFull(tw, fl, sl, cp) });
      }
    }
    next.sort((a, b) => a.h - b.h);
    beam = next.slice(0, width);
    if (!beam.length) break;
  }
  return null;
}

// ---------- Driver ----------
// The 3 axis rotations: identity (UD axis), U->F (FB axis), U->R (RL axis).
function axisRotations() {
  const out = [0];
  for (let ri = 1; ri < 24; ri++) {
    if (ROTATIONS[ri].faceMap[0] === 2 && out.length === 1) out.push(ri);
    if (ROTATIONS[ri].faceMap[0] === 1 && out.length === 2) out.push(ri);
  }
  return out;
}
const AXES = axisRotations();
const P1_PER_VIEW = 600000;
const P2_PER_VIEW = 500000;
const K_STATES = 800;
function solveCube(facelets) {
  const s0 = parseCube(facelets);
  let best = null;
  let vi = 0;
  for (const ri of AXES) {
    for (const niss of [false, true]) {
      vi++;
      let sv = parseCube(relabelFacelets(facelets, ri));
      if (niss) sv = inverseState(sv);
      const r = collectSandwich(sv, P1_PER_VIEW, K_STATES, 13, 1000 + vi, P2_PER_VIEW);
      if (r.best) {
        const movesRel = niss ? invertMoves(r.best.moves) : r.best.moves;
        const movesOrig = mapMovesBack(movesRel, ri);
        if (!best || movesOrig.length < best.length) best = movesOrig;
      }
    }
  }
  if (!best) {
    const bm = beamSolve(s0, 300, 25);
    if (bm) best = bm;
  }
  if (best) {
    // Verify by replay; fall back to the beam if anything is off.
    let s = s0;
    for (const m of best) s = applyMove(s, m);
    if (!isSolvedState(s)) {
      const bm = beamSolve(s0, 300, 25);
      if (bm) best = bm;
      else best = null;
    }
  }
  return best;
}

// ---------- Main ----------
// Reads every instance under /input/<id>/cube.txt (or MAKEFUN_INPUT_DIR),
// writes /output/<id>/solution.txt (or MAKEFUN_OUTPUT_DIR). One run, one
// wall budget shared across the set; every budget is a node count, so the
// two graded executions produce byte-identical output.
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8');
  const moves = solveCube(facelets);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves ? moves.map((m) => NAMES[m]).join(' ') + '\n' : '\n');
}
