// ── Ofis rejasi — YAGONA manba (S8-2) ────────────────────────
// Bino o'lchami, xonalar (devor, eshik, pol zonasi), o'rindiqlar va FPV
// chegarasi shu yerda. Ilgari bu raqamlar 5 joyda qo'lda takrorlangan edi
// (OfficeDecor, collision, nav, roles, FirstPersonView) — bino o'zgarsa
// hammasini birdek o'zgartirish kerak edi. Endi chizish, to'qnashuv, navigatsiya
// va FPV chegarasi shu ma'lumotdan HOSIL qilinadi.
// Sof modul (React/three yo'q) — test qilinadi.

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Bino: kenglik (x), chuqurlik (z), devor balandligi. */
export const BUILDING = { W: 46, D: 32, WH: 3.4 } as const;

/** Xonalar qatori chizig'i: yuqori xonalar z ∈ [−D/2, −ROOM_LINE], pastkilar
 *  z ∈ [ROOM_LINE, D/2]; o'rtasi — ochiq ish maydoni. */
export const ROOM_LINE = 9.5;
/** Ichki devor/bo'luvchi yarim qalinligi (to'qnashuv uchun). */
export const WALL_HALF = 0.16;
/** Perimetr devor yarim qalinligi (to'qnashuv uchun). */
export const PERIM_HALF = 0.2;
/** CHIZILGAN devor yarim qalinligi (ichki devor 0.24 m, perimetr 0.3 m). To'qnashuv
 *  qalinligidan (yuqoridagi) kichikroq — u yurish zaxirasi bilan. Devorga
 *  tegib turadigan detallar (plintus, kontakt qorong'iligi) shu o'lchamdan. */
export const WALL_VIS_HALF = 0.12;
export const PERIM_VIS_HALF = 0.15;

/** Xona pol rangi (district identikasi — 0.1.5 palitrasi). */
export const DISTRICT = {
  server: "#252a31", // ma'lumot g'ori — deyarli qora (yagona dramatik langar)
  kitchen: "#7fbcae", // retro diner — moviy-yashil
  meeting: "#41536b", // boardroom — jiddiy shifer-ko'k
  bathroom: "#c3dde3", // toza kafel — och akva
  library: "#6d4c30", // sobor — to'q yong'oq yog'och
  focus: "#8aa88c", // sokin zona — sage yashil
  lounge: "#b87a52", // uy — terakota
  glass: "#dde1e8", // shisha xonalar — salqin och (yengillik = ularning identikasi)
} as const;
export type District = keyof typeof DISTRICT;

/** Pol yuzasi turi (protsedural tekstura — textures.ts). */
export type FloorKind = "carpet" | "wood" | "tile" | "concrete";

export interface RoomDef {
  /** Barqaror kalit (nav tugunlari: `${key}_d`, `${key}_i`). */
  key: string;
  side: "top" | "bottom";
  x0: number;
  x1: number;
  /** Eshik markazi (x) va kengligi. */
  doorX: number;
  doorW: number;
  floor: District;
  /** Pol yuzasi (naqsh) va uning masshtabi (1 = standart o'lcham). */
  surface: FloorKind;
  surfaceScale?: number;
  /** Shisha old devor (aks holda qattiq devor + eshik tavaqasi). */
  glass: boolean;
}

export const ROOMS: RoomDef[] = [
  // Yuqori qator (z ∈ [−16, −9.5])
  { key: "server", side: "top", x0: -23, x1: -9, doorX: -16, doorW: 2.6, floor: "server", surface: "tile", surfaceScale: 2, glass: false },
  { key: "kitchen", side: "top", x0: -9, x1: -1, doorX: -5, doorW: 2, floor: "kitchen", surface: "tile", glass: false },
  { key: "meeting", side: "top", x0: -1, x1: 8, doorX: 3.5, doorW: 2, floor: "meeting", surface: "carpet", glass: false },
  { key: "bathroom", side: "top", x0: 8, x1: 15, doorX: 11.5, doorW: 2, floor: "bathroom", surface: "tile", glass: false },
  { key: "glassA", side: "top", x0: 15, x1: 23, doorX: 19, doorW: 2, floor: "glass", surface: "carpet", glass: true },
  // Pastki qator (z ∈ [9.5, 16])
  { key: "library", side: "bottom", x0: -23, x1: -11, doorX: -17, doorW: 2.4, floor: "library", surface: "wood", glass: false },
  { key: "focus", side: "bottom", x0: -11, x1: -3, doorX: -7, doorW: 2, floor: "focus", surface: "carpet", glass: false },
  // Eshik o'ngroqda: ochiq tavaqa resepshn ortidagi logotip panelini to'smaydi
  { key: "lounge", side: "bottom", x0: -3, x1: 7, doorX: 5, doorW: 2, floor: "lounge", surface: "wood", glass: false },
  { key: "glassB", side: "bottom", x0: 7, x1: 15, doorX: 11, doorW: 2, floor: "glass", surface: "carpet", glass: true },
  { key: "glassC", side: "bottom", x0: 15, x1: 23, doorX: 19, doorW: 2, floor: "glass", surface: "carpet", glass: true },
];

/** Xonaning z oralig'i (devor chizig'idan bino chetigacha). */
export function roomZ(r: RoomDef): { z0: number; z1: number; front: number } {
  const half = BUILDING.D / 2;
  return r.side === "top" ? { z0: -half, z1: -ROOM_LINE, front: -ROOM_LINE } : { z0: ROOM_LINE, z1: half, front: ROOM_LINE };
}

/** Eshik tavaqasi (S9-0): sharnir eshik teshigining chap chetida, tavaqa yo'lak
 *  tomonga ~160° ochilib devor yonida yotadi (devor bilan z-fight bo'lmasin —
 *  yo'lak tomonga `offset` siljigan). WallX/GlassWallX shu qiymatlardan chizadi,
 *  test esa tavaqa mebelga urilmasligini tekshiradi. */
export const DOOR_LEAF = { openRad: 2.8, widthFrac: 0.94, offset: 0.1 } as const;
export function doorLeaf(r: RoomDef): { hx: number; hz: number; ry: number; w: number; swing: 1 | -1; ex: number; ez: number } {
  const { front } = roomZ(r);
  const swing = front < 0 ? 1 : -1; // markazga (yo'lakka) ochilsin
  const w = r.doorW * DOOR_LEAF.widthFrac;
  const hx = r.doorX - r.doorW / 2;
  const hz = front + DOOR_LEAF.offset * swing;
  const ry = -DOOR_LEAF.openRad * swing;
  // Tavaqaning lokal +x yo'nalishi Y o'qi atrofida ry ga aylangan: (cos ry, −sin ry)
  return { hx, hz, ry, w, swing, ex: hx + w * Math.cos(ry), ez: hz - w * Math.sin(ry) };
}

/** Bir qatordagi qo'shni xonalar orasidagi bo'luvchilar (x koordinatalari). */
export function dividerXs(side: "top" | "bottom"): number[] {
  const row = ROOMS.filter((r) => r.side === side).sort((a, b) => a.x0 - b.x0);
  return row.slice(0, -1).map((r) => r.x1);
}

/** Devor/eshik to'siqlari: perimetr, xona old devorlari (eshik teshigi bilan)
 *  va xonalar orasidagi bo'luvchilar. Standart — to'qnashuv qalinligi; chizilgan
 *  yuzaga tegadigan detallar uchun (WALL_VIS_HALF, PERIM_VIS_HALF) beriladi.
 *  `glassFronts: false` — shisha xonalarning old devorlari tashlanadi. */
export function wallRects(T = WALL_HALF, P = PERIM_HALF, glassFronts = true): Rect[] {
  const W2 = BUILDING.W / 2;
  const D2 = BUILDING.D / 2;
  const out: Rect[] = [
    { x0: -W2, x1: W2, z0: -D2 - P, z1: -D2 + P },
    { x0: -W2, x1: W2, z0: D2 - P, z1: D2 + P },
    { x0: -W2 - P, x1: -W2 + P, z0: -D2, z1: D2 },
    { x0: W2 - P, x1: W2 + P, z0: -D2, z1: D2 },
  ];
  for (const r of ROOMS) {
    if (!glassFronts && r.glass) continue;
    const { front } = roomZ(r);
    out.push({ x0: r.x0, x1: r.doorX - r.doorW / 2, z0: front - T, z1: front + T });
    out.push({ x0: r.doorX + r.doorW / 2, x1: r.x1, z0: front - T, z1: front + T });
  }
  for (const side of ["top", "bottom"] as const) {
    const z = side === "top" ? { z0: -D2, z1: -ROOM_LINE } : { z0: ROOM_LINE, z1: D2 };
    for (const x of dividerXs(side)) out.push({ x0: x - T, x1: x + T, ...z });
  }
  return out;
}

// ── Ochiq maydon mebeli — MA'LUMOT (S8-5) ──
// Chizish (OfficeDecor) ham, to'qnashuv/navigatsiya ham shu ro'yxatdan: mebel
// qo'shilsa yoki ko'chirilsa to'siq o'zi moslashadi. (Ilgari to'siqlar qo'lda
// alohida yozilgan edi va ikki "torsher" to'sig'i (−7,5)/(7,−5) hech qanday
// chizilgan narsasiz qolib ketgan — agentlar ko'rinmas to'siqni aylanardi.)
export type FurnitureType =
  | "reception" | "plant"
  // S8-5: ochiq maydon jihozlari
  | "collabTable" | "standBoard" | "coffeePoint" | "printer" | "lockers" | "phoneBooth" | "planter" | "plantGroup"
  // S8-5: xona jihozlari (yuqori qator)
  | "fridge" | "kitchenAppliances" | "kitchenIsland" | "bistroTable" | "credenza" | "handDryer" | "cableTray" | "ups"
  // S8-5: xona jihozlari (pastki qator) + resepshn
  | "armchair" | "sideTable" | "floorLamp" | "beanBag" | "tvConsole" | "wallTV" | "logoWall" | "bookshelf";

export interface FurnitureItem {
  type: FurnitureType;
  x: number;
  z: number;
  /** Aylanish (radian, y o'qi). */
  ry?: number;
  /** Faqat ko'rinish masshtabi (oyoq izi o'zgarmaydi). */
  scale?: number;
  /** Xona jihozi bo'lsa — qaysi xonada (test: xona ichida turadimi). */
  room?: string;
  /** Joylashuv shartnomasi (S9-0, test tekshiradi): orqa tomoni devorga tegib
   *  turadi (BACK_DEPTH bo'yicha) va old tomoni devordan xonaga qaraydi. */
  against?: boolean;
  /** Joylashuv shartnomasi: old tomoni (lokal +z) shu nuqtaga qaraydi. */
  faces?: [number, number];
}

/** Oyoq izi yarim o'lchamlari (aylanmagan holatda). null — to'siq emas. */
export const FOOTPRINT: Record<FurnitureType, { hx: number; hz: number } | null> = {
  reception: { hx: 1.7, hz: 0.5 },
  plant: { hx: 0.28, hz: 0.28 },
  collabTable: { hx: 1.45, hz: 1.0 }, // stol 2.4×0.9 + bar stullari
  standBoard: { hx: 0.85, hz: 0.25 },
  coffeePoint: { hx: 1.0, hz: 0.33 },
  printer: { hx: 0.8, hz: 0.33 },
  lockers: { hx: 1.5, hz: 0.25 },
  phoneBooth: { hx: 0.6, hz: 0.6 },
  planter: { hx: 1.3, hz: 0.22 },
  plantGroup: { hx: 0.7, hz: 0.7 },
  fridge: { hx: 0.4, hz: 0.35 },
  kitchenAppliances: null, // peshtaxta ustida
  kitchenIsland: { hx: 1.2, hz: 0.95 }, // orol 2.2×0.9 + bar stullari (+z)
  bistroTable: { hx: 0.85, hz: 0.85 }, // dumaloq stol + 2 stul
  credenza: { hx: 0.8, hz: 0.23 },
  handDryer: null, // devorda
  cableTray: null, // javonlar ustida
  ups: { hx: 0.3, hz: 0.35 },
  armchair: { hx: 0.45, hz: 0.45 },
  sideTable: { hx: 0.28, hz: 0.28 },
  floorLamp: { hx: 0.22, hz: 0.22 },
  beanBag: { hx: 0.4, hz: 0.4 },
  tvConsole: { hx: 0.8, hz: 0.22 },
  wallTV: null, // devorda
  logoWall: null, // devorda
  bookshelf: { hx: 0.6, hz: 0.175 }, // 1.2 × 0.35 m javon (aylanishda AABB)
};

export const OPEN_FURNITURE: FurnitureItem[] = [
  { type: "reception", x: 0, z: 7.5, ry: Math.PI, faces: [0, 0] }, // logotipli old tomoni ofisga, xodim logotip devori tomonida
  { type: "plant", x: -16, z: 6, scale: 1.1 },
  { type: "plant", x: 16, z: 6, scale: 1.1 },
  { type: "plant", x: -16, z: -6, scale: 1.1 },
  { type: "plant", x: 16, z: -6, scale: 1.1 },
  // Resepshn uchlari ro'parasida — FPV boshlang'ich joyi (0, 5.5) ular orasida qisilmasin
  { type: "plant", x: -2.2, z: 5, scale: 0.9 },
  { type: "plant", x: 2.2, z: 5, scale: 0.9 },
  // ── S8-5: ochiq maydon jihozlari ──
  // (Markaz x ±5.4, z −4.5..−8.4 — S8-6 gacha overflow qatorlari uchun bo'sh.)
  // Hamkorlik zonasi — markazda
  { type: "collabTable", x: 0, z: 1.5 },
  { type: "standBoard", x: 3.4, z: 1.5, ry: -Math.PI / 2 },
  // Kofe nuqtasi va printer burchagi — yuqori xonalar devori yonida (eshiklardan chetda)
  { type: "coffeePoint", x: 6.5, z: -9.05, against: true },
  // Printer oshxona devorining chap chetida — ochiq tavaqa (x −6..−7.8) yetmaydi.
  // Eshikning o'ng tomoni markaziy yo'lakni to'sardi (nav).
  { type: "printer", x: -8.8, z: -9.05, against: true },
  // Lokerlar va telefon kabinalari — chap devor (iso kameraga qaragan uzoq devor;
  // o'ng devor yaqin tomonda — u yerda faqat orqasi ko'rinardi). Lokerlar devor
  // soati (z −6, 2.35 m) ostida, rasmlar (z 0 va 6) bilan to'qnashmaydi.
  { type: "lockers", x: -22.6, z: -4.4, ry: Math.PI / 2, against: true },
  { type: "phoneBooth", x: -22.2, z: -1.3, ry: Math.PI / 2 },
  { type: "phoneBooth", x: -22.2, z: 1.3, ry: Math.PI / 2 },
  // Ajratkich gultuvaklar — klasterlar bilan markaz orasida
  { type: "planter", x: -8.6, z: -3.5, ry: Math.PI / 2 },
  { type: "planter", x: -8.6, z: 3.5, ry: Math.PI / 2 },
  { type: "planter", x: 8.6, z: -3.5, ry: Math.PI / 2 },
  { type: "planter", x: 8.6, z: 3.5, ry: Math.PI / 2 },
  // O'simlik guruhlari — ochiq maydon burchaklarida
  { type: "plantGroup", x: -21.9, z: -8.4 },
  { type: "plantGroup", x: -21.9, z: 8.4 },
  { type: "plantGroup", x: 21.9, z: -8.4 },
  { type: "plantGroup", x: 21.9, z: 8.4 },
  // Resepshn: kutish joyi (ikki kreslo + past stol) va ortidagi devorda logotip
  // paneli (yo'lak tomonga qaragan — iso'da ko'rinmaydi, FPV'da ko'rinadi)
  { type: "armchair", x: -5.4, z: 7.0, ry: Math.PI / 2, faces: [-4.4, 7.0] },
  { type: "sideTable", x: -4.4, z: 7.0 },
  { type: "armchair", x: -3.4, z: 7.0, ry: -Math.PI / 2, faces: [-4.4, 7.0] },
  { type: "logoWall", x: -1.0, z: 9.36, ry: Math.PI, against: true },
];

// ── Xona jihozlari — MA'LUMOT (S8-5) ──
// (Xonalardagi eski mebel hali furnitureRects()'dagi qo'lda yozilgan
// to'rtburchaklarda; yangi qo'shilganlari shu ro'yxatda.)
export const ROOM_FURNITURE: FurnitureItem[] = [
  // Oshxona [-9,-1]: muzlatkich, peshtaxta ustidagi jihozlar, orol + bar stullari, 2 ta ovqat stoli
  { type: "fridge", x: -8.45, z: -15.5, room: "kitchen", against: true },
  { type: "kitchenAppliances", x: -5, z: -15.5, room: "kitchen" },
  { type: "kitchenIsland", x: -5, z: -12.5, room: "kitchen" },
  // (z −13.3 — orqaroqda: old devor iso kameraga yaqin va xonaning old ~2 m'ini to'sadi)
  { type: "bistroTable", x: -7.9, z: -13.3, room: "kitchen" },
  { type: "bistroTable", x: -2.1, z: -13.3, room: "kitchen" },
  // Majlis [-1,8]: kredensa + devor ekrani (o'chiq)
  { type: "credenza", x: 6.6, z: -15.6, room: "meeting", against: true },
  // Hojatxona [8,15]: qo'l quritgich
  { type: "handDryer", x: 12.95, z: -15.8, room: "bathroom", against: true },
  // Server [-23,-9]: javonlar ustida kabel lotoklari, qator oxirida UPS
  { type: "cableTray", x: -16, z: -15.4, room: "server" },
  { type: "cableTray", x: -16, z: -11, room: "server" },
  { type: "ups", x: -9.6, z: -15.45, room: "server", faces: [-9.6, -13.2] },
  { type: "ups", x: -9.6, z: -11.0, ry: Math.PI, room: "server", faces: [-9.6, -13.2] },
  // Kutubxona [-23,-11]: yaqin (perimetr) devordagi javonlar qatori iso kameraga
  // faqat oq orqasini ko'rsatib xonani to'sardi — chap devorga ko'chdi (old tomoni
  // +x, kameraga); bo'shagan yaqin devor yonida past o'qish burchagi.
  // x: perimetr devor yuzi (−22.85) + javon chuqurligining yarmi (0.175) + 5 mm
  { type: "bookshelf", x: -22.67, z: 12.4, ry: Math.PI / 2, room: "library", against: true },
  { type: "bookshelf", x: -22.67, z: 13.65, ry: Math.PI / 2, room: "library", against: true },
  { type: "bookshelf", x: -22.67, z: 14.9, ry: Math.PI / 2, room: "library", against: true },
  { type: "armchair", x: -20.4, z: 14.9, ry: Math.PI / 2, room: "library", faces: [-19.1, 14.9] },
  { type: "sideTable", x: -19.1, z: 14.9, room: "library" },
  { type: "armchair", x: -17.8, z: 14.9, ry: -Math.PI / 2, room: "library", faces: [-19.1, 14.9] },
  { type: "floorLamp", x: -21.4, z: 15.35, room: "library" },
  // Dam olish [-3,7]: TV chap devorga (ilgari orqa devorda — divan ORTIDA edi),
  // tagida konsol; oldida 2 ta bean-bag (yon divan unga qaraydi)
  { type: "wallTV", x: -2.84, z: 13.0, ry: Math.PI / 2, room: "lounge", against: true },
  { type: "tvConsole", x: -2.62, z: 13.0, ry: Math.PI / 2, room: "lounge", against: true },
  { type: "beanBag", x: -1.2, z: 12.3, room: "lounge" },
  { type: "beanBag", x: -1.2, z: 13.7, room: "lounge" },
];

// ── Xona dekori — MA'LUMOT (S9-0) ──
// Avval OfficeDecor JSX'ida qo'lda yozilgan edi — joylashuvni test qila olmasdik
// (teskari divan, devordan uzoq javonlar shu sababli sezilmagan). Chizish endi
// shu ro'yxatdan; joylar o'zgarmagan. To'siqlari hali furnitureRects()'dagi
// qo'lda yozilgan to'rtburchaklarda (navigatsiya bir xil qolsin).
export type DecorType =
  | "serverRack" | "coolingUnit" | "kitchen" | "meetingTable" | "whiteboard" | "stall" | "sink"
  | "bookshelf" | "readingTable" | "emptyDesk" | "plant" | "sofa" | "coffeeTable" | "painting" | "wallClock";

export interface DecorItem {
  type: DecorType;
  x: number;
  z: number;
  /** Devordagi buyum balandligi (markazi). */
  y?: number;
  ry?: number;
  room?: string;
  /** Dumaloq stol radiusi. */
  r?: number;
  scale?: number;
  /** Rang (rasm, divan). */
  color?: string;
  against?: boolean;
  faces?: [number, number];
}

/** Server xonasi qatorlari orasidagi yo'lak (z) — javonlar unga qaraydi. */
const SERVER_AISLE_Z = -13.2;
const RACK_XS = [-21, -19, -17, -15, -13, -11];

export const ROOM_DECOR: DecorItem[] = [
  // Server [-23,-9]: orqa qator devorga taqalgan, old qator yo'lakka qaragan
  ...RACK_XS.map((x): DecorItem => ({ type: "serverRack", x, z: -15.4, room: "server", against: true })),
  ...RACK_XS.map((x): DecorItem => ({ type: "serverRack", x, z: -11, ry: Math.PI, room: "server", faces: [x, SERVER_AISLE_Z] })),
  { type: "coolingUnit", x: -22.6, z: -13, ry: Math.PI / 2, room: "server", against: true },
  // Oshxona [-9,-1]
  { type: "kitchen", x: -5, z: -15.5, room: "kitchen", against: true },
  // Majlis [-1,8]
  { type: "meetingTable", x: 3.5, z: -12.5, room: "meeting" },
  { type: "whiteboard", x: 3.5, z: -15.82, room: "meeting", against: true },
  // Hojatxona [8,15]
  { type: "stall", x: 9.8, z: -15, room: "bathroom", against: true },
  { type: "stall", x: 11.8, z: -15, room: "bathroom", against: true },
  { type: "sink", x: 13.6, z: -15.675, room: "bathroom", against: true },
  { type: "sink", x: 14.4, z: -15.675, room: "bathroom", against: true },
  // Shisha xona A [15,23]
  { type: "meetingTable", x: 19, z: -12.8, r: 0.9, room: "glassA" },
  // Kutubxona [-23,-11]
  // Old devor bo'ylab, eshikdan chapda (eshik −18.2..−15.8 ochiq qoladi)
  { type: "bookshelf", x: -22.2, z: 9.795, room: "library", against: true },
  { type: "bookshelf", x: -20.95, z: 9.795, room: "library", against: true },
  { type: "bookshelf", x: -19.7, z: 9.795, room: "library", against: true },
  { type: "readingTable", x: -13.5, z: 13, room: "library" },
  // Fokus [-11,-3]
  { type: "emptyDesk", x: -7, z: 15.475, ry: Math.PI, room: "focus", against: true },
  { type: "plant", x: -4, z: 15, scale: 1.0, room: "focus" },
  // Dam olish [-3,7]
  { type: "sofa", x: 2, z: 15, ry: Math.PI, color: "#4a5568", room: "lounge", faces: [2, 13] },
  { type: "sofa", x: 5.5, z: 13, ry: -Math.PI / 2, color: "#556070", room: "lounge", faces: [-2.84, 13] },
  { type: "coffeeTable", x: 2, z: 13, room: "lounge" },
  // Shisha xona B [7,15] — ofis
  { type: "emptyDesk", x: 9.5, z: 15.475, ry: Math.PI, room: "glassB", against: true },
  { type: "emptyDesk", x: 12.5, z: 15.475, ry: Math.PI, room: "glassB", against: true },
  // Shisha xona C [15,23] — majlis
  { type: "meetingTable", x: 19, z: 13, r: 0.9, room: "glassC" },
  // Devordagi rasmlar va soat (ochiq ofisga qaragan)
  { type: "painting", x: -12, y: 1.6, z: -9.36, color: "#c85a3c", against: true },
  { type: "painting", x: 22.85, y: 1.7, z: 0, ry: -Math.PI / 2, color: "#3a7bc8", against: true },
  { type: "wallClock", x: -22.85, y: 2.35, z: -6, ry: Math.PI / 2, against: true },
  { type: "painting", x: -22.85, y: 1.6, z: 6, ry: Math.PI / 2, color: "#5a8c5a", against: true },
  { type: "painting", x: 22.85, y: 1.6, z: -6, ry: -Math.PI / 2, color: "#c8a03a", against: true },
];

/** Buyum markazidan ORQA yuzigacha masofa (lokal −z bo'ylab; old tomoni +z).
 *  OfficeDecor'dagi geometriyaga mos — komponent o'zgarsa shu ham. Faqat
 *  joylashuv shartnomasi (against) tekshiriladigan turlar uchun. */
export const BACK_DEPTH: Partial<Record<FurnitureType | DecorType, number>> = {
  serverRack: 0.45, // korpus 0.9
  coolingUnit: 0.25,
  kitchen: 0.375, // granit usti 0.75
  whiteboard: 0.035,
  stall: 0.85, // unitaz bachogi orqasi = kabina orqasi (orqa devor — bino devori)
  sink: 0.175, // oyna orqasi
  bookshelf: 0.175,
  emptyDesk: 0.375, // stol usti 0.75 (monitor tomoni)
  painting: 0.03,
  wallClock: 0.03,
  coffeePoint: 0.3,
  printer: 0.3,
  lockers: 0.225,
  fridge: 0.35,
  credenza: 0.225,
  handDryer: 0,
  tvConsole: 0.22,
  wallTV: 0.04,
  logoWall: 0.015,
};
/** Oyoq izi yo'q (devordagi) buyumlarning yarim eni — eshik tavaqasi ularni
 *  to'smasligini tekshirish uchun. */
export const WALL_ITEM_HALF_W: Partial<Record<FurnitureType | DecorType, number>> = {
  painting: 0.55,
  wallClock: 0.3,
  whiteboard: 0.975,
  logoWall: 1.2,
  wallTV: 1.0,
  handDryer: 0.14,
};

/** S9-2: iso ko'rinishda ichki devorlar (xona old devorlari, bo'luvchilar, shisha
 *  devorlar) shu balandlikkacha kesiladi — xonalar ichi ko'rinsin. FPV'da to'liq. */
export const ISO_WALL_H = 1.2;

/** Tashqi devor tomoni. */
export type PerimSide = "back" | "front" | "left" | "right";
/** Devorga osilgan qismi bor turlar (S9-2): tashqi devor iso'da shaffof bo'lganda
 *  (kamera tomonida) shu qism ham yo'qoladi — aks holda havoda osilib qolardi.
 *  Rasm, soat, doska — butunlay devorda; oshxona (neon), credenza (ekran),
 *  lavabo (oyna), qo'l quritgich (axlat qutisisiz) — qisman. */
export const WALL_HUNG: ReadonlySet<string> = new Set(["painting", "wallClock", "whiteboard", "kitchen", "credenza", "sink", "handDryer"]);
/** Buyum orqasi tegib turgan tashqi devor (BACK_DEPTH bo'yicha); yo'q bo'lsa null. */
export function perimeterSide(it: { type: string; x: number; z: number; ry?: number }): PerimSide | null {
  const back = BACK_DEPTH[it.type as keyof typeof BACK_DEPTH];
  if (back === undefined) return null;
  const ry = it.ry ?? 0;
  const bx = it.x - back * Math.sin(ry), bz = it.z - back * Math.cos(ry);
  const W2 = BUILDING.W / 2 - PERIM_VIS_HALF, D2 = BUILDING.D / 2 - PERIM_VIS_HALF, E = 0.07;
  if (Math.abs(bz + D2) < E) return "back";
  if (Math.abs(bz - D2) < E) return "front";
  if (Math.abs(bx + W2) < E) return "left";
  if (Math.abs(bx - W2) < E) return "right";
  return null;
}
/** Kamera (cx, cz) tashqi devorning TASHQARISIDA bo'lsa musbat — iso'da devor shu
 *  holda shaffoflashadi (Room.tsx) va unga osilgan buyumlar yashiriladi. */
export function perimeterOpenCoord(side: PerimSide, cx: number, cz: number): number {
  switch (side) {
    case "back": return -(cz + BUILDING.D / 2);
    case "front": return cz - BUILDING.D / 2;
    case "left": return -(cx + BUILDING.W / 2);
    case "right": return cx - BUILDING.W / 2;
  }
}
/** Ichki devorga osilgan devor buyumi (WALL_ITEM_HALF_W turi, orqasi ichki devor
 *  yuzida). Iso kesimda devor ostida qoladi va havoda osilib ko'rinardi — iso'da
 *  yashiriladi, FPV'da joyida. */
export function isoCutHides(it: { type: string; x: number; z: number; ry?: number }): boolean {
  const back = BACK_DEPTH[it.type as keyof typeof BACK_DEPTH];
  if (back === undefined || WALL_ITEM_HALF_W[it.type as keyof typeof WALL_ITEM_HALF_W] === undefined) return false;
  const ry = it.ry ?? 0;
  const bx = it.x - back * Math.sin(ry), bz = it.z - back * Math.cos(ry);
  const E = 0.06;
  // wallRects: birinchi 4 tasi — tashqi devorlar (ular kesilmaydi)
  return wallRects(WALL_VIS_HALF, PERIM_VIS_HALF).slice(4)
    .some((w) => bx > w.x0 - E && bx < w.x1 + E && bz > w.z0 - E && bz < w.z1 + E);
}

/** Polga yaxlit tegib turgan buyumlarning KO'RINADIGAN taglik qutilari (lokal
 *  koordinata, old tomoni +z; x/z — markaz siljishi) — mebel kontakt soyasi
 *  (contactShade, S9-3) shulardan. To'qnashuv oyoq izi (FOOTPRINT) emas: u
 *  zaxira bilan kattaroq va soya mebeldan uzoqda "suzib" turgan ramka bo'lib
 *  chiqardi. OfficeDecor'dagi geometriyaga mos — komponent o'zgarsa shu ham.
 *  Oyoqli (stol, stul) va dumaloq buyumlar yo'q — ularni quyosh soyasi bog'laydi. */
export const SHADE_BASE: Partial<Record<FurnitureType | DecorType, { x?: number; z?: number; hx: number; hz: number }[]>> = {
  reception: [{ hx: 1.6, hz: 0.4 }],
  coffeePoint: [{ hx: 1.0, hz: 0.3 }],
  printer: [{ x: -0.3, hx: 0.35, hz: 0.3 }, { x: 0.45, hx: 0.3, hz: 0.3 }], // tumba + baland shkaf
  lockers: [{ hx: 1.5, hz: 0.225 }],
  phoneBooth: [{ hx: 0.55, hz: 0.55 }],
  planter: [{ hx: 1.3, hz: 0.2 }],
  fridge: [{ hx: 0.4, hz: 0.35 }],
  kitchenIsland: [{ hx: 1.1, hz: 0.45 }],
  credenza: [{ hx: 0.8, hz: 0.225 }],
  ups: [{ hx: 0.275, hz: 0.325 }],
  armchair: [{ hx: 0.4, hz: 0.375 }],
  tvConsole: [{ hx: 0.8, hz: 0.21 }],
  bookshelf: [{ hx: 0.6, hz: 0.175 }],
  serverRack: [{ hx: 0.4, hz: 0.45 }],
  coolingUnit: [{ hx: 0.5, hz: 0.25 }],
  kitchen: [{ hx: 2.5, hz: 0.35 }, { x: 2.9, hx: 0.375, hz: 0.35 }], // peshtaxta + baland shkaf
  sofa: [{ hx: 1.1, hz: 0.45 }],
};

/** Kontakt soyasi to'rtburchaklari — OPEN_FURNITURE, ROOM_FURNITURE va
 *  ROOM_DECOR'dagi SHADE_BASE turlari. Faqat to'g'ri burchakli aylanish
 *  (0, ±π/2, π): qiya buyumning AABB'si haqiqiy shaklidan katta chiqardi. */
export function furnitureShadeRects(): Rect[] {
  const out: Rect[] = [];
  const items: { type: string; x: number; z: number; ry?: number }[] = [...OPEN_FURNITURE, ...ROOM_FURNITURE, ...ROOM_DECOR];
  for (const it of items) {
    const base = SHADE_BASE[it.type as keyof typeof SHADE_BASE];
    if (!base) continue;
    const ry = it.ry ?? 0;
    const s = Math.round(Math.sin(ry)), c = Math.round(Math.cos(ry));
    if (Math.abs(Math.sin(ry) - s) > 1e-6 || Math.abs(Math.cos(ry) - c) > 1e-6) continue;
    for (const b of base) {
      const bx = b.x ?? 0, bz = b.z ?? 0;
      // three: Y o'qi atrofida ry — x' = x·cos + z·sin, z' = −x·sin + z·cos
      const wx = it.x + bx * c + bz * s, wz = it.z - bx * s + bz * c;
      const hx = Math.abs(c) * b.hx + Math.abs(s) * b.hz, hz = Math.abs(s) * b.hx + Math.abs(c) * b.hz;
      out.push({ x0: wx - hx, x1: wx + hx, z0: wz - hz, z1: wz + hz });
    }
  }
  return out;
}

/** Buyum oyoq izi (aylanishni hisobga olgan AABB); to'siq bo'lmasa null. */
export function itemRect(it: FurnitureItem): Rect | null {
  const fp = FOOTPRINT[it.type];
  if (!fp) return null;
  const ry = it.ry ?? 0;
  const c = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry));
  const hx = fp.hx * c + fp.hz * sn;
  const hz = fp.hx * sn + fp.hz * c;
  return { x0: it.x - hx, x1: it.x + hx, z0: it.z - hz, z1: it.z + hz };
}

/** Doimiy mebel to'siqlari (OfficeDecor'dagi joylashuvga mos — mebel u yerda
 *  chiziladi; S8-5 da xonalar qayta jihozlanganda chizish ham shu ma'lumotga
 *  o'tadi). Agent va FPV kamera ular orqali o'tmaydi. */
export function furnitureRects(): Rect[] {
  const out: Rect[] = [];
  const r = (x0: number, x1: number, z0: number, z1: number): void => {
    out.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) });
  };
  // Server xonasi (rack qatorlari) — orqa qator devorga taqaldi (z=-15.4)
  r(-22, -10, -16.0, -14.8);
  r(-22, -10, -11.6, -10.4);
  // Oshxona — peshtaxta devorga taqaldi (z=-15.5)
  r(-7.6, -2.4, -16.0, -14.8);
  // Majlis stoli (yuqori)
  r(1.9, 5.1, -14.1, -10.9);
  // Xojatxona
  r(9, 12.6, -16, -13.8);
  r(13.2, 15, -16, -14.6);
  // glassA stol
  r(18, 20, -13.8, -11.8);
  // Kutubxona (old devordagi javonlar + stol). Chap devordagi qator
  // ROOM_FURNITURE'da (bookshelf).
  r(-22.8, -19.1, 9.6, 10.0);
  r(-14.8, -12.2, 12, 14);
  // Fokus stoli
  r(-7.8, -6.2, 14.5, 15.85);
  // Dam olish (divanlar + stol)
  r(0.5, 3.5, 14.2, 15.8);
  r(4.6, 6.4, 12, 14);
  r(1.4, 2.6, 12.4, 13.6);
  // glassB stollari
  r(8.7, 10.3, 14.5, 15.85);
  r(11.7, 13.3, 14.5, 15.85);
  // glassC stol
  r(18, 20, 12, 14);
  // Ochiq maydon va xona jihozlari — ma'lumotdan (oyoq izi FOOTPRINT).
  for (const it of [...OPEN_FURNITURE, ...ROOM_FURNITURE]) {
    const rect = itemRect(it);
    if (rect) out.push(rect);
  }
  return out;
}

/** FPV kamerasi chegarasi (perimetr devoridan 0.6 ichkarida). */
export const FPV_BOUNDS = { x: BUILDING.W / 2 - 0.6, z: BUILDING.D / 2 - 0.6 } as const;
/** FPV kamerasining boshlang'ich joyi (S9-0: test bu yerdan erkin yurish mumkinligini tekshiradi). */
export const FPV_START = { x: 0, z: 5.5 } as const;

export interface Seat {
  x: number;
  z: number;
  ry: number;
}

// ── Ish joylari: stol klasterlari (S8-5) ──
// Har klaster — 3 ustun × 2 qator stol, qatorlar bir-biriga qaragan, o'rtada
// ajratkich ekran (monitorlar orqama-orqa). Stol 1.5 m (x), chuqurligi 0.8 m.
//  • A qator (ry = π): stol cz − 0.4 da, odam cz − 1.02 da, +z ga (kameraga) qaraydi;
//  • B qator (ry = 0): stol cz + 0.4 da, odam cz + 1.02 da, −z ga qaraydi.
// Klaster egallagan joy: x cx ± 2.25, z cz ± ~1.4. Markaz (x ±9.7) — hamkorlik
// zonasi va (S8-6 gacha) overflow o'rindiqlari uchun bo'sh qoldirilgan.
export interface DeskCluster {
  cx: number;
  cz: number;
  cols: number;
  /** Stollar qaysi o'q bo'ylab tiziladi: "x" (standart — qatorlar ±z ga qaraydi)
   *  yoki "z" (qatorlar ±x ga qaraydi). */
  axis?: "x" | "z";
}
export const DESK_W = 1.5;
export const CLUSTERS: DeskCluster[] = [
  { cx: -12.5, cz: -3.5, cols: 3 },
  { cx: -12.5, cz: 3.5, cols: 3 },
  { cx: 12.5, cz: -3.5, cols: 3 },
  { cx: 12.5, cz: 3.5, cols: 3 },
];
/** Klasterlardan o'rindiqlar: indeks = klaster × 6 + qator × 3 + ustun — birinchi
 *  agentlar bir klasterda yonma-yon o'tiradi. */
function clusterSeats(cl: DeskCluster[]): Seat[] {
  const out: Seat[] = [];
  for (const c of cl) {
    if ((c.axis ?? "x") === "x") {
      for (const [dz, ry] of [[-0.4, Math.PI], [0.4, 0]] as const) {
        for (let i = 0; i < c.cols; i++) {
          out.push({ x: c.cx + (i - (c.cols - 1) / 2) * DESK_W, z: c.cz + dz, ry });
        }
      }
    } else {
      // Stollar z bo'ylab; A qator (ry = −π/2) cx − 0.4 da, +x ga qaraydi;
      // B qator (ry = +π/2) cx + 0.4 da, −x ga qaraydi.
      for (const [dx, ry] of [[-0.4, -Math.PI / 2], [0.4, Math.PI / 2]] as const) {
        for (let i = 0; i < c.cols; i++) {
          out.push({ x: c.cx + dx, z: c.cz + (i - (c.cols - 1) / 2) * DESK_W, ry });
        }
      }
    }
  }
  return out;
}
export const SEATS: Seat[] = clusterSeats(CLUSTERS);

// ── Ortiqcha (overflow) o'rindiqlar (S8-6) ──
// 24 tadan ortiq agent uchun 36 ta stol: markazda (overflow uchun S8-5 da bo'sh
// qoldirilgan joy) va ikki yon tomonda — telefon kabinalari va lokerlar oldida.
// To'qnashuvsizligi test bilan kafolatlanadi. Jami stol: 60.
export const OVERFLOW_CLUSTERS: DeskCluster[] = [
  { cx: 0, cz: -6.45, cols: 6 },
  { cx: -18.2, cz: 0, cols: 6, axis: "z" },
  { cx: 18.2, cz: 0, cols: 6, axis: "z" },
];
export const OVERFLOW_SEATS: Seat[] = clusterSeats(OVERFLOW_CLUSTERS);
/** Barcha stollar (asosiy + ortiqcha), indeks bo'yicha. */
export const DESK_SEATS: Seat[] = [...SEATS, ...OVERFLOW_SEATS];

/** O'rindiq (stol + stul) egallagan joy — aylantirilgan AABB (lokal x ±0.8,
 *  z −0.45..+1.0). nav va layout migratsiyasi bilan bir xil o'lcham. */
export function seatFootprint(s: Seat): Rect {
  const c = Math.cos(s.ry), sn = Math.sin(s.ry);
  const xs: number[] = [], zs: number[] = [];
  for (const lx of [-0.8, 0.8]) for (const lz of [-0.45, 1.0]) {
    xs.push(s.x + lx * c + lz * sn);
    zs.push(s.z - lx * sn + lz * c);
  }
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

// ── 60 dan ortiq agent: hamkorlik zonasida tik turish joylari (S8-6) ──
// (Foydalanuvchi tanlovi: stol berilmaydi, markaziy zonada tik turadi.)
// Hamkorlik stoli atrofidagi to'r (1 m qadam); devor, mebel va barcha 60 stoldan
// kamida 0.45 m uzoq nuqtalar. Har biri hamkorlik stoliga qaraydi.
const STAND_CENTER = { x: 0, z: 1.5 };
const STAND_CLEAR = 0.45;
let standCache: Seat[] | null = null;
export function standingSpots(): Seat[] {
  if (standCache) return standCache;
  const obstacles = [...wallRects(), ...furnitureRects(), ...DESK_SEATS.map(seatFootprint)];
  const free = (x: number, z: number) =>
    !obstacles.some((o) => x > o.x0 - STAND_CLEAR && x < o.x1 + STAND_CLEAR && z > o.z0 - STAND_CLEAR && z < o.z1 + STAND_CLEAR);
  const out: Seat[] = [];
  for (let z = -3.5; z <= 4.5 + 1e-9; z += 1) {
    for (let x = -5; x <= 5 + 1e-9; x += 1) {
      if (!free(x, z)) continue;
      const dx = STAND_CENTER.x - x, dz = STAND_CENTER.z - z;
      out.push({ x, z, ry: Math.atan2(-dx, -dz) });
    }
  }
  // Markazga yaqinlari birinchi (tartib barqaror)
  out.sort((a, b) => Math.hypot(a.x - STAND_CENTER.x, a.z - STAND_CENTER.z) - Math.hypot(b.x - STAND_CENTER.x, b.z - STAND_CENTER.z) || a.x - b.x || a.z - b.z);
  standCache = out;
  return out;
}
