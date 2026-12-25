import * as THREE from "three";

// ── O'simlik geometriyasi (S9-4) ─────────────────────────────
// Ilgari barglar 5 qirrali konuslar edi (tikanli, bir xil) va har barg alohida
// mesh — tebranadigan o'simlik 6 ta draw call. Endi barglar egilgan, uchi
// ingichkalashgan tasmalar, bitta geometriyada (rang bo'yicha ikki to'plam:
// tashqi to'q, ichki och) va profilli tuvak. Sof funksiyalar, natija keshlanadi.

export interface LeafSpec {
  /** Barglar soni. */
  count: number;
  /** Barg uzunligi (m) — har barg ±15% tasodifiy. */
  len: number;
  /** Eng keng joyi (m). */
  width: number;
  /** Barg asosining tikdan og'ishi (rad). */
  t0: number;
  /** Barg uchining tikdan og'ishi (rad) — t0 dan katta: barg tashqariga egiladi. */
  t1: number;
  /** Aylana bo'ylab boshlang'ich burchak (rad). */
  phase?: number;
  /** Tasodif urug'i — bir xil urug' bir xil to'plam beradi. */
  seed?: number;
}

const SEG = 6; // barg bo'ylab bo'laklar

/** Barg to'plami: har barg o'rta chizig'i bo'ylab ozgina V-buklangan tasma.
 *  IKKI tomonli — orqa yuzlar alohida uchburchaklar (FrontSide material bilan
 *  ham ko'rinadi va StaticBatch'ga tushadi). Asos (0,0,0) atrofida, yuqoriga. */
export function leafCluster(spec: LeafSpec): THREE.BufferGeometry {
  let seed = spec.seed ?? 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < spec.count; i++) {
    const a = (i / spec.count) * Math.PI * 2 + (spec.phase ?? 0) + (rnd() - 0.5) * 0.5;
    const len = spec.len * (0.85 + rnd() * 0.3);
    const t1 = spec.t1 + (rnd() - 0.5) * 0.3;
    const ca = Math.cos(a), sa = Math.sin(a);
    const b = pos.length / 3;
    let x = ca * 0.03, y = 0, z = sa * 0.03;
    for (let k = 0; k <= SEG; k++) {
      const u = k / SEG;
      const th = spec.t0 + (t1 - spec.t0) * Math.pow(u, 1.5);
      // Yarim kenglik: asosi tor, o'rtasi keng, uchi nuqta (u=1 da 0)
      const w = 0.5 * spec.width * Math.sin(Math.PI * (0.15 + 0.85 * u));
      // "Yuqori" — barg yo'nalishiga tik, vertikal tekislikda (barg ichki yuzi)
      const ux = -Math.cos(th) * ca, uy = Math.sin(th), uz = -Math.cos(th) * sa;
      const f = w * 0.35; // V-buklam: chetlar biroz yuqorida
      // chap (+yon), o'rta, o'ng (−yon); yon = (−sin a, 0, cos a)
      pos.push(x - sa * w + ux * f, y + uy * f, z + ca * w + uz * f);
      pos.push(x, y, z);
      pos.push(x + sa * w + ux * f, y + uy * f, z - ca * w + uz * f);
      const ds = len / SEG;
      x += Math.sin(th) * ca * ds;
      y += Math.cos(th) * ds;
      z += Math.sin(th) * sa * ds;
    }
    for (let k = 0; k < SEG; k++) {
      const L0 = b + 3 * k, C0 = L0 + 1, R0 = L0 + 2, L1 = L0 + 3, C1 = L0 + 4, R1 = L0 + 5;
      // Old yuz "yuqori" tomonga qaraydi
      idx.push(L0, C1, C0, L0, L1, C1, C0, R1, R0, C0, C1, R1);
    }
  }
  const front = new THREE.BufferGeometry();
  front.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  front.setIndex(idx);
  front.computeVertexNormals();
  // Orqa yuz: o'sha cho'qqilar, teskari normal va teskari aylanish
  const n = pos.length / 3;
  const fn = front.getAttribute("normal").array as Float32Array;
  const allPos = new Float32Array(n * 6), allNor = new Float32Array(n * 6);
  allPos.set(pos, 0);
  allPos.set(pos, n * 3);
  allNor.set(fn, 0);
  for (let i = 0; i < n * 3; i++) allNor[n * 3 + i] = -fn[i];
  const allIdx: number[] = [...idx];
  for (let t = 0; t < idx.length; t += 3) allIdx.push(idx[t] + n, idx[t + 2] + n, idx[t + 1] + n);
  front.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(allPos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(allNor, 3));
  g.setIndex(allIdx);
  g.computeBoundingSphere();
  return g;
}

/** Tuvak profili (radius, balandlik) — tor taglik, kengayib boradigan devor,
 *  tashqariga chiqqan lab. Tepasi y=0.4 (eski silindr bilan bir xil). */
export const POT_PROFILE: [number, number][] = [
  [0, 0], [0.15, 0], [0.165, 0.015], [0.205, 0.33], [0.232, 0.345], [0.235, 0.4], [0.2, 0.4], [0.196, 0.37], [0, 0.37],
];

let leavesOut: THREE.BufferGeometry | null = null;
let leavesIn: THREE.BufferGeometry | null = null;
let pot: THREE.BufferGeometry | null = null;

/** Tashqi barglar — keng, tashqariga egilgan (to'q yashil). */
export function plantLeavesOuter(): THREE.BufferGeometry {
  return (leavesOut ??= leafCluster({ count: 7, len: 0.72, width: 0.11, t0: 0.35, t1: 1.25, seed: 7 }));
}
/** Ichki barglar — tikroq va balandroq (och yashil). */
export function plantLeavesInner(): THREE.BufferGeometry {
  return (leavesIn ??= leafCluster({ count: 5, len: 0.86, width: 0.09, t0: 0.08, t1: 0.6, phase: 0.6, seed: 3 }));
}
/** Profilli tuvak (aylanish jismi, 14 bo'lak). */
export function plantPot(): THREE.BufferGeometry {
  return (pot ??= new THREE.LatheGeometry(POT_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 14));
}
