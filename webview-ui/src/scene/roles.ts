// ── Rol presetlari + Pixel Agents personaj palitralari ───────
// Pixel Agents 6 personajini (JIK-A-4 Metro City) chuqur o'rganib,
// har birini voxel/blokli chibi 3D personaj sifatida qayta yaratamiz.

import { DESK_SEATS, SEATS, type Seat, standingSpots } from "./officeLayout";

export type HairStyle = "short" | "long" | "afro" | "curly" | "medium" | "spiky";
export type Accessory = "glasses" | "headphones" | "cap" | "beanie" | null;

/** Kiyim uslubi (S9-5): ko'ylak (yoqa, tugma) · xudi (kapyushon, cho'ntak) · jemper. */
export type Outfit = "shirt" | "hoodie" | "sweater";

export interface CharSkin {
  label: string;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  top: string;
  bottom: string;
  shoes: string;
  /** Aksessuar (per-agent xilma-xillik uchun) — ko'zoynak/naushnik/shlyapa. */
  accessory?: Accessory;
  outfit?: Outfit;
}

// 6 pixel personaj → 6 rol. Ranglar sprite'lardan olingan.
export const ROLE_PRESETS: Record<string, CharSkin> = {
  // char_1 — sarg'ish uzun soch, qora libos
  research: { label: "Tadqiqot", skin: "#efc4a2", hair: "#d7a24c", hairStyle: "long", top: "#20222a", bottom: "#26282f", shoes: "#3a2c1e", outfit: "sweater" },
  // char_0 — qisqa jigarrang soch, ko'k/oq ko'ylak, navy shim
  frontend: { label: "Frontend", skin: "#e8b58f", hair: "#6b4a2f", hairStyle: "short", top: "#c3d0e0", bottom: "#2f3a52", shoes: "#20242c", outfit: "shirt" },
  // char_2 — qora afro, to'q teri, to'q-sariq libos
  backend: { label: "Backend", skin: "#6e4a34", hair: "#141414", hairStyle: "afro", top: "#cf5a28", bottom: "#d5722a", shoes: "#eaeaea", outfit: "hoodie" },
  // char_5 — qora tikanli soch, qizil ko'ylak
  qa: { label: "QA / Review", skin: "#e8b58f", hair: "#1a1a1a", hairStyle: "spiky", top: "#c0392b", bottom: "#26282f", shoes: "#eaeaea", outfit: "hoodie" },
  // char_3 — oq/kumush jingalak soch, oq/krem libos (olim)
  docs: { label: "Hujjatlar", skin: "#d9a884", hair: "#e3e4e6", hairStyle: "curly", top: "#eceae4", bottom: "#c9c4b6", shoes: "#7a5a3a", outfit: "shirt" },
  // char_4 — jigarrang o'rta soch, oq ko'ylak, teal shim
  data: { label: "Ma'lumot", skin: "#e8b58f", hair: "#5a3f28", hairStyle: "medium", top: "#eceae4", bottom: "#2b6b6e", shoes: "#20242c", outfit: "sweater" },
};

const PALETTE = Object.values(ROLE_PRESETS);

export function presetFor(role: string | undefined, seatIndex: number): CharSkin {
  if (role && ROLE_PRESETS[role]) return ROLE_PRESETS[role];
  return PALETTE[seatIndex % PALETTE.length];
}

// Rol KALITI (i18n uchun) — aniqlangan rol yoki seat-fallback kaliti.
const ROLE_KEYS = Object.keys(ROLE_PRESETS);
export function roleKeyFor(role: string | undefined, seatIndex: number): string {
  if (role && ROLE_PRESETS[role]) return role;
  return ROLE_KEYS[seatIndex % ROLE_KEYS.length];
}

// Har ROLning IMZO aksessuari — rol bir qarashda tanilsin (siluetdan). Har
// rolda 4 variant: birinchisi ustuvor (rol identifikatori), qolganlari id
// bo'yicha xilma-xillik (bir xil rolli 2 agent aynan bir xil bo'lmasin).
//   Tadqiqot/Hujjatlar — olim → ko'zoynak · Backend/Ma'lumot — koder → naushnik
//   QA — tester → kepka · Frontend — erkin uslub.
const ROLE_ACCESSORY: Record<string, Accessory[]> = {
  research: ["glasses", "glasses", "beanie", null],
  frontend: [null, "beanie", "headphones", null],
  backend: ["headphones", "headphones", "cap", "beanie"],
  qa: ["cap", "cap", "glasses", "headphones"],
  docs: ["glasses", "glasses", "glasses", "beanie"],
  data: ["headphones", "glasses", "headphones", "cap"],
};

// Rol "energiyasi" — bo'sh vaqtdagi jonlilik (atrofga qarash chastotasi). Olimlar
// (Tadqiqot/Hujjatlar) xotirjam, Frontend/QA faolroq. Faqat mavjud animatsiyani
// shkalalaydi (HumanFigure).
const ROLE_ENERGY: Record<string, number> = {
  research: 0.75, docs: 0.75,
  backend: 0.95, data: 0.95,
  frontend: 1.3, qa: 1.25,
};
export function energyFor(role: string | undefined, seatIndex: number): number {
  return ROLE_ENERGY[roleKeyFor(role, seatIndex)] ?? 1;
}

/** Kichik rang siljishi (och/to'q) — bir xil rolli agentlarni ajratish uchun. */
function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v: number) => Math.max(0, Math.min(255, v));
  const r = cl(((n >> 16) & 255) + amt);
  const g = cl(((n >> 8) & 255) + amt);
  const b = cl((n & 255) + amt);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

/** Agent uchun personaj ko'rinishi (rol preseti + id bo'yicha variatsiya). */
export function characterFor(role: string | undefined, seatIndex: number, id: number): CharSkin {
  const base = presetFor(role, seatIndex);
  // Rol imzo aksessuari — id bo'yicha 4 variantdan biri (rol identifikatori
  // ustuvor, lekin bir xil rolli agentlar ozgina farqlansin).
  const set = ROLE_ACCESSORY[roleKeyFor(role, seatIndex)] ?? [null];
  const accessory = set[id % set.length];
  const d = ((id * 37) % 5) - 2; // -2..+2
  return {
    ...base,
    accessory,
    hair: shade(base.hair, d * 8),
    top: shade(base.top, d * 6),
  };
}

// O'rindiqlar — ofis rejasidan (officeLayout.ts, yagona manba).
export { SEATS, type Seat } from "./officeLayout";

/** O'rindiq soni — dinamik (SEATS uzunligidan). */
export const SEAT_COUNT = SEATS.length;

/** Stolli o'rindiqlar soni (asosiy 24 + ortiqcha 36). */
export const DESK_COUNT = DESK_SEATS.length;

/** Indeks bo'yicha o'rindiq (S8-6):
 *  • 0 … SEAT_COUNT−1 — asosiy klaster stollari (doim chiziladi);
 *  • … DESK_COUNT−1 — ortiqcha stollar (markaz + yon tomonlar; band bo'lsa chiziladi);
 *  • DESK_COUNT dan boshlab — stol yo'q: hamkorlik zonasida tik turish joyi
 *    (joylar tugasa qaytadan boshlanadi — 60 + ~joylar sonidan ko'p agentda). */
export function seatFor(index: number): Seat {
  if (index >= 0 && index < DESK_COUNT) return DESK_SEATS[index];
  const spots = standingSpots();
  const k = Math.max(0, index - DESK_COUNT);
  return spots[k % spots.length];
}

/** Bu indeksdagi agent stolsiz (tik turadi)mi? */
export function isStandingSeat(index: number): boolean {
  return index >= DESK_COUNT;
}

/** Personaj o'tirish nuqtasi (stul markazi, yo'nalishga mos) — Workstation
 *  stuli bilan bir xil formula: (0.72·sin(ry), 0.72·cos(ry)) siljish. */
export function sitPoint(seat: Seat): { x: number; z: number } {
  return { x: seat.x + 0.72 * Math.sin(seat.ry), z: seat.z + 0.72 * Math.cos(seat.ry) };
}

export const STATUS_COLOR: Record<string, string> = {
  idle: "#8e8e93",
  thinking: "#5e9bff",
  working: "#30d158",
  review: "#ff9f0a",
  blocked: "#ff453a",
  collab: "#ffd60a",
};

// Standart kontekst oynasi (model aniqlanmasa — token health-bar uchun).
export const MAX_CONTEXT_TOKENS = 200000;

export function tokenBar(input: number, contextWindow: number = MAX_CONTEXT_TOKENS): { pct: number; color: string } {
  const win = contextWindow > 0 ? contextWindow : MAX_CONTEXT_TOKENS;
  const pct = Math.min(1, input / win);
  const color = pct < 0.6 ? "#30d158" : pct < 0.8 ? "#ffd60a" : pct < 0.95 ? "#ff9f0a" : "#ff453a";
  return { pct, color };
}

export const STATUS_LABEL: Record<string, string> = {
  idle: "Kutmoqda",
  thinking: "O'ylanmoqda",
  working: "Ishlamoqda",
  review: "Tasdiq kutmoqda",
  blocked: "Bloklangan",
  collab: "Hamkorlikda",
};
