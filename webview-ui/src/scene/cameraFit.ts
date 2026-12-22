import * as THREE from "three";
import { BUILDING, PERIM_VIS_HALF } from "./officeLayout";

// ── Izometrik kamera kompozitsiyasi (S8-8) ───────────────────
// Ofisni panel o'lchamiga sig'diradi: bino qutisining 8 burchagi kamera
// tekisligiga proyeksiya qilinadi, zoom foydalanish mumkin bo'lgan maydonga
// (yuqori HUD paneli va pastki maslahat satri chiqarib tashlangan) sig'adigan
// qilib tanlanadi, nishon esa bino markazi shu maydon o'rtasiga tushadigan
// qilib siljitiladi. Sof modul (React yo'q) — test qilinadi.

/** Kamera nishondan qaysi tomonda (yo'nalish va masofa) — App'dagi boshlang'ich
 *  izometrik ko'rinish: pozitsiya (34, 27, 34), nishon (0, 0.8, 0). */
export const ISO_OFFSET = new THREE.Vector3(34, 26.2, 34);
/** Nishon balandligi (pol ustida). */
export const TARGET_Y = 0.8;
/** Ekran chetlari (px): yuqorida HUD paneli, pastda maslahat satri. */
export const VIEW_INSETS = { top: 56, bottom: 48, side: 16 } as const;

export interface IsoFit {
  zoom: number;
  target: [number, number, number];
  position: [number, number, number];
}

/** Bino qutisining burchaklari (devorning chizilgan qalinligi bilan). */
function buildingCorners(): THREE.Vector3[] {
  const hx = BUILDING.W / 2 + PERIM_VIS_HALF, hz = BUILDING.D / 2 + PERIM_VIS_HALF;
  const out: THREE.Vector3[] = [];
  for (const x of [-hx, hx]) for (const y of [0, BUILDING.WH]) for (const z of [-hz, hz]) out.push(new THREE.Vector3(x, y, z));
  return out;
}

/** Kamera o'qlari: o'ng, yuqori, ko'rish yo'nalishi (nishonga qarab). */
function cameraAxes(offset: THREE.Vector3) {
  const dir = offset.clone().negate().normalize();
  const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, dir).normalize();
  return { dir, right, up };
}

/** Ofisni `viewW × viewH` px panelga sig'diradigan zoom, nishon va kamera pozitsiyasi. */
export function fitIsoView(viewW: number, viewH: number, insets: { top: number; bottom: number; side: number } = VIEW_INSETS, offset: THREE.Vector3 = ISO_OFFSET): IsoFit {
  const { dir, right, up } = cameraAxes(offset);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const c of buildingCorners()) {
    const x = c.dot(right), y = c.dot(up);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const availW = Math.max(1, viewW - 2 * insets.side);
  const availH = Math.max(1, viewH - insets.top - insets.bottom);
  const zoom = Math.min(availW / (maxX - minX), availH / (maxY - minY));
  // Bino markazi foydalanish maydoni o'rtasiga tushsin: maydon markazi ekran
  // markazidan (top − bottom)/2 px pastda → kamera markazi shuncha yuqorida.
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2 + (insets.top - insets.bottom) / (2 * zoom);
  const t = right.clone().multiplyScalar(cx).add(up.clone().multiplyScalar(cy));
  // Ko'rish yo'nalishi bo'ylab pol ustidagi nishon tekisligiga siljitish —
  // ortografik proyeksiyada ekrandagi joy o'zgarmaydi, aylantirish markazi esa
  // polda qoladi.
  t.addScaledVector(dir, (TARGET_Y - t.y) / dir.y);
  const p = t.clone().add(offset);
  return { zoom, target: [t.x, t.y, t.z], position: [p.x, p.y, p.z] };
}

/** Surishda nishon bino yarim o'lchamining shu ulushidan nariga o'tmaydi. To'liq
 *  chegarada bino burchagi ekran markaziga kelib, ekranning ~3/4 qismi bo'sh
 *  qolardi; 0.6 da esa maksimal zoomda (70) ham chekka xonalar ko'rinadi. */
export const PAN_LIMIT = 0.6;

/** Surishda kamera nishoni bino ichida qoladi (ofis ko'rinishdan "yo'qolib"
 *  ketmasin). Chegaradan chiqqan nishon uchun qaytariladigan siljish (dx, dz);
 *  ichida bo'lsa — (0, 0). */
export function clampTargetDelta(x: number, z: number): { dx: number; dz: number } {
  const hx = (BUILDING.W / 2) * PAN_LIMIT, hz = (BUILDING.D / 2) * PAN_LIMIT;
  const cx = Math.min(hx, Math.max(-hx, x)), cz = Math.min(hz, Math.max(-hz, z));
  return { dx: cx - x, dz: cz - z };
}

/** Ekran tekisligida surish nishonni yuqoriga/pastga ham siljitadi (y o'zgaradi) —
 *  shunda x/z chegarasi ma'nosiz bo'lib, nishon "osmonga" chiqib ketardi. Nishonni
 *  ko'rish yo'nalishi (`dir`, nishonga qarab) bo'ylab pol ustidagi tekislikka
 *  qaytaruvchi qadam k: target += dir·k, kamera += dir·k. Ortografik proyeksiyada
 *  ekrandagi tasvir o'zgarmaydi. */
export function groundStep(targetY: number, dirY: number): number {
  if (Math.abs(dirY) < 1e-6) return 0;
  return (TARGET_Y - targetY) / dirY;
}

/** Dunyo nuqtasining ekran koordinatasi (px, chap-yuqoridan) — testlar uchun. */
export function projectIso(point: THREE.Vector3, fit: IsoFit, viewW: number, viewH: number, offset: THREE.Vector3 = ISO_OFFSET): { x: number; y: number } {
  const { right, up } = cameraAxes(offset);
  const rel = point.clone().sub(new THREE.Vector3(...fit.target));
  return { x: viewW / 2 + rel.dot(right) * fit.zoom, y: viewH / 2 - rel.dot(up) * fit.zoom };
}

export { buildingCorners };
