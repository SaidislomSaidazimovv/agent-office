import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CharSkin } from "./roles";

// ── Protsedural, yarim-realistik personaj (S8-7) ─────────────
// Butun tana BITTA SkinnedMesh: silliq shakllar (kapsula/sfera) bitta
// geometriyaga birlashtirilgan, har bo'lak o'z suyagiga to'liq og'irlik bilan
// bog'langan (qattiq skinning), ranglar vertex rangida → 1 material, 1 draw call.
// Suyaklar avvalgi voxel personaj bo'g'imlari bilan AYNAN bir joyda — o'tirish /
// yozish / yurish pozalari stol va stulga mos keladi.
// Sof modul (React yo'q) — test qilinadi.

/** Suyaklar (tartib = skinIndex). Ota indeksi va ota-nisbiy joylashuv (bog'lash pozasi — tik turish). */
export const BONES = [
  { name: "root", parent: -1, pos: [0, 0, 0] },
  { name: "pelvis", parent: 0, pos: [0, 0.92, 0] },
  { name: "hipL", parent: 1, pos: [-0.09, 0, 0] },
  { name: "kneeL", parent: 2, pos: [0, -0.4, 0] },
  { name: "ankleL", parent: 3, pos: [0, -0.42, 0] },
  { name: "hipR", parent: 1, pos: [0.09, 0, 0] },
  { name: "kneeR", parent: 5, pos: [0, -0.4, 0] },
  { name: "ankleR", parent: 6, pos: [0, -0.42, 0] },
  { name: "spine", parent: 1, pos: [0, 0.09, 0] },
  { name: "shoulderL", parent: 8, pos: [-0.23, 0.28, 0] },
  { name: "elbowL", parent: 9, pos: [0, -0.26, 0] },
  { name: "shoulderR", parent: 8, pos: [0.23, 0.28, 0] },
  { name: "elbowR", parent: 11, pos: [0, -0.26, 0] },
  { name: "head", parent: 8, pos: [0, 0.56, 0] },
  { name: "eyes", parent: 13, pos: [0, 0.02, 0] },
] as const;
export type BoneName = (typeof BONES)[number]["name"];
export const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b.name, i])) as Record<BoneName, number>;

/** Suyakning bog'lash pozasidagi dunyo joylashuvi (ota zanjiri yig'indisi). */
export function bindPosition(name: BoneName): THREE.Vector3 {
  const v = new THREE.Vector3();
  let i: number = BONE_INDEX[name];
  while (i >= 0) {
    const b = BONES[i];
    v.add(new THREE.Vector3(b.pos[0], b.pos[1], b.pos[2]));
    i = b.parent;
  }
  return v;
}

type Part = { g: THREE.BufferGeometry; color: string; bone: BoneName };

/** Bo'lak: geometriyani suyak (bog'lash pozasi) + lokal siljish/aylanish/masshtab
 *  bo'yicha joylashtiradi. */
function part(g: THREE.BufferGeometry, color: string, bone: BoneName, off: [number, number, number], scale: [number, number, number] = [1, 1, 1], rot: [number, number, number] = [0, 0, 0]): Part {
  const m = new THREE.Matrix4().compose(
    bindPosition(bone).add(new THREE.Vector3(...off)),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scale),
  );
  const c = g.clone();
  c.applyMatrix4(m);
  return { g: c, color, bone };
}

const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 3, 8);
const ball = (r: number, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

/** Rangni to'qroq/ochroq qilish (k: −1…1). */
function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  return "#" + (k < 0 ? c.multiplyScalar(1 + k) : c.lerp(new THREE.Color("#ffffff"), k)).getHexString();
}

/** Bosh (S9-5): shar emas — jag' iyakka qarab torayadi, iyak biroz oldinda. */
function headGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.115, 18, 14).scale(0.95, 1.08, 1);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const t = Math.max(0, -p.getY(i) / 0.124);
    p.setX(i, p.getX(i) * (1 - 0.2 * t));
    p.setZ(i, p.getZ(i) * (p.getZ(i) > 0 ? 1 - 0.22 * t : 1) - 0.01 * t);
  }
  g.computeVertexNormals();
  return g;
}

/** Ikki rang aralashmasi (k: 0 — a, 1 — b). */
const mix = (a: string, b: string, k: number) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

const MOUTH = "#8a3d3a";
const PUPIL = "#1c1c24";
const WHITE = "#f4f1ec";

// ── Bosh kiyimi (S9-5) ──
// Kepka va shapka bitta tayanch tekislikda: old cheti yuqori (qosh va ko'z ochiq),
// orqasi past. Soch shu tekislikdan yuqorida bosh kiyimi ICHIDA bo'lishi shart —
// hairParts() shapka ostida boshqa shakl beradi (test har juftlikni tekshiradi).
export const HAT_R = 0.14;
export const HAT_TILT = 0.3;
export const HAT_POS: [number, number, number] = [0, 0.036, 0.006];
export const wearsHat = (s: CharSkin) => s.accessory === "cap" || s.accessory === "beanie";

/** Bosh kiyimi bo'lagi — koordinatalar bosh kiyimi tekisligida (y=0 — cheti). */
function hatPart(g: THREE.BufferGeometry, color: string, off: [number, number, number], scale: [number, number, number] = [1, 1, 1], rotX = 0): Part {
  const local = g.clone().applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...off), new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, 0, 0)), new THREE.Vector3(...scale),
  ));
  return part(local, color, "head", HAT_POS, [1, 1, 1], [HAT_TILT, 0, 0]);
}

/** Bosh kiyimi ostidagi soch: faqat chetidan pastda ko'rinadigan qismi hajmli. */
function hairUnderHat(s: CharSkin): Part[] {
  const h = s.hair;
  const out: Part[] = [part(new THREE.SphereGeometry(0.126, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), h, "head", [0, 0.01, 0.004], [0.96, 0.98, 0.98], [0.7, 0, 0])];
  switch (s.hairStyle) {
    case "long":
      out.push(part(capsule(0.1, 0.13), h, "head", [0, -0.115, 0.066], [1.02, 1, 0.55]));
      break;
    case "afro":
      out.push(part(ball(0.15, 14, 10), h, "head", [0, -0.058, 0.05], [0.92, 0.56, 0.78]));
      break;
    case "curly":
      for (const [x, y, z] of [[-0.1, -0.03, 0.045], [0.1, -0.03, 0.045], [-0.06, -0.05, 0.095], [0.06, -0.05, 0.095], [0, -0.05, 0.11]]) {
        out.push(part(ball(0.036, 8, 6), h, "head", [x, y, z]));
      }
      break;
    case "medium":
      for (const x of [-0.105, 0.105]) out.push(part(capsule(0.032, 0.06), h, "head", [x, -0.045, 0.025]));
      break;
    default: // short, spiky — tikanlar bosh kiyimi ostida yotadi
      break;
  }
  return out;
}

function hairParts(s: CharSkin): Part[] {
  const h = s.hair;
  // Bosh qopqog'i: yuqori yarim sfera, orqaga qiyalatilgan — old cheti peshana
  // tepasida (qosh va ko'z ochiq), orqasi ensani yopadi
  const cap = (r: number, theta: number) => new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, theta);
  const out: Part[] = [part(cap(0.126, Math.PI * 0.56), h, "head", [0, 0.012, 0.008], [0.95, 1.04, 1.05], [0.7, 0, 0])];
  switch (s.hairStyle) {
    case "long":
      out.push(part(capsule(0.1, 0.16), h, "head", [0, -0.1, 0.07], [1.05, 1, 0.55]));
      break;
    case "afro":
      // Hajmli soch boshning ORQA-yuqorisida: old cheti peshana ustida to'xtaydi
      // (markaz yuzga yaqin bo'lsa, shar yuzni butunlay yopib qo'yardi).
      // Quloqchin ostida biroz bosilgan — tasma soch ustidan o'tadi.
      out.push(s.accessory === "headphones"
        ? part(ball(0.15, 14, 10), h, "head", [0, 0.055, 0.045], [1.05, 0.8, 0.95])
        : part(ball(0.15, 14, 10), h, "head", [0, 0.075, 0.07], [1.12, 1, 1]));
      break;
    case "curly":
      for (const [x, z] of [[-0.07, -0.02], [0.07, -0.02], [0, 0.05], [-0.05, 0.07], [0.05, 0.07], [0, -0.06]]) {
        out.push(part(ball(0.045, 8, 6), h, "head", [x, 0.105, z]));
      }
      break;
    case "medium":
      for (const x of [-0.105, 0.105]) out.push(part(capsule(0.035, 0.08), h, "head", [x, -0.02, 0.02]));
      break;
    case "spiky":
      for (const [x, z, rz] of [[-0.06, 0, 0.3], [0, -0.02, 0], [0.06, 0, -0.3], [-0.03, 0.06, 0.15], [0.03, 0.06, -0.15]]) {
        out.push(part(new THREE.ConeGeometry(0.035, 0.09, 6), h, "head", [x, 0.13, z], [1, 1, 1], [0.2, 0, rz]));
      }
      break;
    default: // short
      break;
  }
  return out;
}

/** Gavda profili (radius, y — umurtqa suyagidan). z bo'yicha TORSO_Z marta yassi. */
const TORSO: [number, number][] = [[0.001, -0.06], [0.135, -0.05], [0.13, 0.04], [0.15, 0.16], [0.165, 0.25], [0.15, 0.31], [0.1, 0.355], [0.05, 0.37], [0.001, 0.372]];
const TORSO_Z = 0.66;
/** Ko'krak yuzasining y balandlikdagi old chuqurligi (tugma, cho'ntak shu yerda yotadi). */
function chestZ(y: number): number {
  for (let i = 1; i < TORSO.length; i++) {
    const [r0, y0] = TORSO[i - 1], [r1, y1] = TORSO[i];
    if (y <= y1) return (r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)) * TORSO_Z;
  }
  return 0;
}

/** Rang yorug'mi (tag/tikuv rangi qarama-qarshi tanlanadi). */
const luma = (hex: string) => { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11; };
const isLight = (hex: string) => luma(hex) > 0.35;
/** Hoshiya (manjet, etak, yoqa) — matodan to'qroq; deyarli qora matoda sal ochroq. */
const trimOf = (hex: string) => shade(hex, luma(hex) < 0.05 ? 0.035 : -0.25);

/** Kiyim tafsilotlari (S9-5): yoqa, tugma, kapyushon, cho'ntak, etak — rol uslubi. */
function outfitParts(s: CharSkin): Part[] {
  const trim = trimOf(s.top);
  const hem = () => part(new THREE.CylinderGeometry(0.141, 0.149, 0.045, 14, 1, true), trim, "spine", [0, -0.008, 0], [1, 1, 0.71]);
  switch (s.outfit) {
    case "shirt": {
      // Yoqa oldi ochiq (θ=π — yuz tomoni), ikki uchi ko'krakka qayrilgan
      const out = [part(new THREE.CylinderGeometry(0.06, 0.08, 0.034, 14, 1, true, Math.PI + 0.4, Math.PI * 2 - 0.8), trim, "spine", [0, 0.372, 0], [1, 1, 0.92])];
      for (const sx of [-1, 1]) out.push(part(box(0.042, 0.034, 0.008), trim, "spine", [sx * 0.036, 0.352, -0.071], [1, 1, 1], [0.75, sx * -0.25, sx * 0.55]));
      for (const y of [0.29, 0.22, 0.15, 0.08]) out.push(part(ball(0.0065, 6, 4), trim, "spine", [0, y, -chestZ(y) - 0.001], [1, 1, 0.6]));
      return out;
    }
    case "hoodie": {
      const out = [
        hem(),
        part(new THREE.TorusGeometry(0.066, 0.02, 6, 16), trim, "spine", [0, 0.366, 0.004], [1, 0.95, 1], [Math.PI / 2, 0, 0]),
        part(ball(0.085, 12, 8), s.top, "spine", [0, 0.335, 0.085], [1.05, 0.75, 0.6]), // tashlangan kapyushon
        part(box(0.15, 0.075, 0.014), trim, "spine", [0, 0.065, -chestZ(0.065) - 0.001], [1, 1, 1], [0.1, 0, 0]),
      ];
      for (const x of [-0.026, 0.026]) out.push(part(new THREE.CylinderGeometry(0.004, 0.004, 0.085, 5), "#e9e6df", "spine", [x, 0.295, -chestZ(0.295) - 0.004], [1, 1, 1], [-0.12, 0, 0]));
      return out;
    }
    case "sweater":
      return [hem(), part(new THREE.TorusGeometry(0.056, 0.014, 6, 16), trim, "spine", [0, 0.374, 0], [1, 1, 1.4], [Math.PI / 2, 0, 0])];
    default:
      return [];
  }
}

function accessoryParts(s: CharSkin): Part[] {
  switch (s.accessory) {
    case "glasses": {
      const ring = new THREE.TorusGeometry(0.026, 0.005, 6, 14);
      return [
        part(ring, "#22262c", "eyes", [-0.042, 0, -0.112]),
        part(ring, "#22262c", "eyes", [0.042, 0, -0.112]),
        part(box(0.03, 0.005, 0.005), "#22262c", "eyes", [0, 0.005, -0.114]),
      ];
    }
    case "headphones": {
      // Tasma soch hajmiga mos baland (aks holda soch ichida yo'qoladi)
      const afro = s.hairStyle === "afro";
      const band = afro ? 1.42 : s.hairStyle === "curly" ? 1.18 : 1.05;
      const cup = afro ? 0.142 : 0.125; // afroda soch ustida turadi
      return [
        part(new THREE.TorusGeometry(0.13, 0.012, 6, 18, Math.PI), "#2a2e35", "head", [0, 0.005, 0], [afro ? 1.15 : 1, band, 1]),
        part(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12), "#3a3f47", "head", [-cup, -0.005, 0], [1, 1, 1], [0, 0, Math.PI / 2]),
        part(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12), "#3a3f47", "head", [cup, -0.005, 0], [1, 1, 1], [0, 0, Math.PI / 2]),
      ];
    }
    case "cap":
      return [
        hatPart(new THREE.SphereGeometry(HAT_R, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#c0392b", [0, 0, 0]),
        // Soyabon — yuz tomonda (−z), uchi biroz pastga egilgan
        hatPart(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 14, 1, false, Math.PI / 2, Math.PI), shade("#c0392b", -0.18), [0, 0.004, -0.075], [1.08, 1, 1.2], -0.14),
        hatPart(ball(0.012, 8, 4), shade("#c0392b", -0.18), [0, HAT_R, 0], [1, 0.6, 1]),
      ];
    case "beanie":
      return [
        hatPart(new THREE.SphereGeometry(HAT_R, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#3d5a80", [0, 0, 0], [1, 1.1, 1]),
        hatPart(new THREE.TorusGeometry(HAT_R - 0.006, 0.017, 6, 20), "#2f4a6a", [0, 0.012, 0], [1, 1, 1], Math.PI / 2),
      ];
    default:
      return [];
  }
}

/** Personaj geometriyasi (bog'lash pozasi). `lod: "low"` — yuz tafsilotisiz (kichik yordamchilar). */
export function buildHumanGeometry(s: CharSkin, lod: "high" | "low" = "high"): THREE.BufferGeometry {
  const parts: Part[] = [];
  const legs = (side: "L" | "R") => {
    const hip = `hip${side}` as BoneName, knee = `knee${side}` as BoneName, ankle = `ankle${side}` as BoneName;
    parts.push(part(capsule(0.068, 0.27), s.bottom, hip, [0, -0.2, 0]));
    parts.push(part(capsule(0.056, 0.3), s.bottom, knee, [0, -0.21, 0]));
    // Poyabzal tagi polda (y≈0) va boldir uchini qoplaydi (to'piqda tirqish yo'q).
    parts.push(part(ball(0.06, 10, 6), s.shoes, ankle, [0, -0.045, -0.045], [1.05, 0.9, 1.9]));
    if (lod === "high") {
      // Tag — poyabzalga qarama-qarshi rangda, polda tekis yotadi
      parts.push(part(new THREE.CylinderGeometry(0.06, 0.06, 0.022, 14), isLight(s.shoes) ? shade(s.shoes, -0.45) : "#cfcac0", ankle, [0, -0.088, -0.045], [1.08, 1, 1.92]));
      // Shim pochasi
      parts.push(part(new THREE.CylinderGeometry(0.057, 0.059, 0.03, 10, 1, true), trimOf(s.bottom), knee, [0, -0.35, 0]));
    }
  };
  const arms = (side: "L" | "R") => {
    const sh = `shoulder${side}` as BoneName, el = `elbow${side}` as BoneName;
    parts.push(part(ball(0.056, 10, 6), s.top, sh, [side === "L" ? 0.012 : -0.012, -0.015, 0]));
    parts.push(part(capsule(0.052, 0.16), s.top, sh, [0, -0.13, 0]));
    parts.push(part(capsule(0.042, 0.13), s.top, el, [0, -0.09, 0.01]));
    if (lod === "low") {
      parts.push(part(ball(0.044, 8, 6), s.skin, el, [0, -0.225, 0.02], [0.85, 1.15, 0.75]));
      return;
    }
    // Yeng uchi
    parts.push(part(new THREE.CylinderGeometry(0.044, 0.041, 0.03, 10), trimOf(s.top), el, [0, -0.17, 0.01]));
    // Qo'l (S9-5): bilak → kaft → birlashgan barmoqlar + ichkariga qaragan bosh
    // barmoq. Kaft tekisligi +z ga — yozayotganda (bilak oldinga) pastga, klaviaturaga
    // qaraydi. Umumiy uzunlik avvalgi sharcha bilan bir xil: qo'l stolga botmaydi.
    const inner = side === "L" ? 1 : -1;
    parts.push(part(new THREE.CylinderGeometry(0.027, 0.024, 0.05, 8), s.skin, el, [0, -0.195, 0.012]));
    parts.push(part(ball(0.036, 10, 6), s.skin, el, [0, -0.224, 0.016], [0.95, 1.05, 0.52]));
    parts.push(part(new THREE.CapsuleGeometry(0.026, 0.02, 3, 8), s.skin, el, [0, -0.246, 0.02], [1.12, 0.9, 0.5], [-0.16, 0, 0]));
    parts.push(part(new THREE.CapsuleGeometry(0.0105, 0.026, 2, 6), s.skin, el, [inner * 0.036, -0.226, 0.018], [1, 1, 1], [0, 0, inner * 0.5]));
  };
  // Tos (shim) va gavda (ko'ylak) — aylanma profil (lathe): son → bel → ko'krak →
  // yelka bitta silliq egri chiziq. Shim qismi tos suyagiga, ko'ylak gavdaga
  // bog'langan; ular bir-birini qoplaydi — engashganda bo'shliq ochilmaydi.
  // Tos tagi son ostidan pastga tushmaydi — o'tirganda kursi ichiga botmaydi.
  const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 14);
  parts.push(part(lathe([[0.001, -0.075], [0.1, -0.07], [0.15, -0.035], [0.155, 0.02], [0.14, 0.1], [0.001, 0.11]]), s.bottom, "pelvis", [0, 0, 0], [1, 1, 0.7]));
  legs("L");
  legs("R");
  parts.push(part(lathe(TORSO), s.top, "spine", [0, 0, 0], [1, 1, TORSO_Z]));
  // Bel chizig'i (kamar) — shim bilan ko'ylak chegarasi
  parts.push(part(new THREE.CylinderGeometry(0.142, 0.142, 0.022, 14, 1, true), shade(s.bottom, -0.35), "pelvis", [0, 0.085, 0], [1, 1, 0.7]));
  parts.push(part(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 10), s.skin, "spine", [0, 0.42, 0]));
  arms("L");
  arms("R");
  // Bosh
  parts.push(part(headGeometry(), s.skin, "head", [0, 0, 0]));
  // LOD low aksessuarsiz chiziladi — soch ham bosh kiyimisiz shaklda
  parts.push(...(lod === "high" && wearsHat(s) ? hairUnderHat(s) : hairParts(lod === "high" ? s : { ...s, accessory: null })));
  if (lod === "high") {
    for (const x of [-0.042, 0.042]) {
      parts.push(part(ball(0.021, 8, 6), WHITE, "eyes", [x, 0, -0.098], [1, 1, 0.55]));
      parts.push(part(ball(0.011, 6, 4), PUPIL, "eyes", [x, 0, -0.11]));
      // Yuqori qovoq — ko'z yarim yumuq-xotirjam (ilgari hayratda qotgandek edi)
      parts.push(part(new THREE.SphereGeometry(0.0235, 10, 4, 0, Math.PI * 2, 0, 1.15), shade(s.skin, -0.12), "head", [x, 0.001, -0.098], [1.04, 1, 0.62]));
      parts.push(part(new THREE.CapsuleGeometry(0.0048, 0.034, 2, 6), s.hair, "head", [x, 0.05, -0.104], [1, 1, 0.8], [0, x < 0 ? 0.25 : -0.25, Math.PI / 2 + (x < 0 ? 0.06 : -0.06)]));
      parts.push(part(ball(0.026, 6, 5), s.skin, "head", [x < 0 ? -0.112 : 0.112, -0.005, 0.01], [0.5, 1, 0.8]));
    }
    parts.push(part(ball(0.016, 8, 6), s.skin, "head", [0, -0.016, -0.114], [0.9, 1.35, 1.15]));
    parts.push(part(new THREE.TorusGeometry(0.034, 0.0034, 5, 8, 1.15), mix(MOUTH, s.skin, 0.25), "head", [0, -0.024, -0.1055], [1, 1, 1], [0, 0, -Math.PI / 2 - 0.575]));
    parts.push(...accessoryParts(s), ...outfitParts(s));
  }

  // Atributlar: position, normal, color, skinIndex, skinWeight (uv tashlanadi)
  const c = new THREE.Color();
  const geos = parts.map(({ g, color, bone }) => {
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", g.getAttribute("position"));
    out.setAttribute("normal", g.getAttribute("normal"));
    if (g.index) out.setIndex(g.index);
    const n = g.getAttribute("position").count;
    c.set(color);
    const col = new Float32Array(n * 3);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      si[i * 4] = BONE_INDEX[bone];
      sw[i * 4] = 1;
    }
    out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    out.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
    out.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    return out;
  });
  const merged = mergeGeometries(geos, false);
  if (!merged) throw new Error("humanRig: geometriyalarni birlashtirib bo'lmadi");
  merged.computeBoundingSphere();
  return merged;
}

/** Bir personaj uchun suyaklar (har nusxaga o'zining). */
export function buildBones(): THREE.Bone[] {
  const bones = BONES.map((b) => {
    const bone = new THREE.Bone();
    bone.name = b.name;
    bone.position.set(b.pos[0], b.pos[1], b.pos[2]);
    return bone;
  });
  BONES.forEach((b, i) => { if (b.parent >= 0) bones[b.parent].add(bones[i]); });
  return bones;
}

/** Ko'rinish kaliti — geometriyaga ta'sir qiladigan HAMMA maydon (yangi maydon shu yerga). */
export const skinKeyOf = (s: CharSkin): string =>
  [s.skin, s.hair, s.hairStyle, s.top, s.bottom, s.shoes, s.accessory ?? "", s.outfit ?? ""].join("|");

// Geometriya keshi — bir xil ko'rinishdagi agentlar bitta geometriyani bo'lishadi.
const geoCache = new Map<string, THREE.BufferGeometry>();
export function humanGeometry(s: CharSkin, lod: "high" | "low"): THREE.BufferGeometry {
  const key = `${skinKeyOf(s)}|${lod}`;
  let g = geoCache.get(key);
  if (!g) {
    g = buildHumanGeometry(s, lod);
    geoCache.set(key, g);
  }
  return g;
}
