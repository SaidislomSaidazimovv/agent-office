import type { Activity } from "./activity";

// ── Stolda o'tirgandagi pozalar (S9-6) ───────────────────────
// Har faoliyat uchun suyak burchaklari (radian). Qo'l burchaklari suyaklar ustida
// sonli hisoblangan: kaft klaviatura/sichqoncha USTIDA turadi (ilgarigi yozish pozasida
// kaft stol ustidan 7 sm pastda edi — qo'l taxtaga botardi). Test shuni o'lchaydi.
// Sof modul (React/three yo'q).

/** Yordamchi joyi (agentga nisbatan) — slot bo'yicha BARQAROR (o'rtadagi ketsa
 *  qolganlari sakramaydi). Kutish pozasi shu tomonga qaraydi. */
export function helperSlot(slot: number): { x: number; z: number } {
  return { x: 0.9 + (slot % 2) * 0.62, z: 0.45 - Math.floor(slot / 2) * 0.62 };
}

/** Yelka x, y, z va tirsak x. */
export type Arm = readonly [number, number, number, number];
export interface SitPose {
  /** Gavda/bosh: musbat = OLDINGA (−z). */
  lean: number;
  nod: number;
  tilt: number;
  /** Bosh / gavda burilishi: manfiy = o'ngga (+x). */
  yaw: number;
  spineYaw: number;
  /** Vaqti-vaqti bilan atrofga qaraydi. */
  glance: boolean;
  L: Arm;
  R: Arm;
}

const mirror = (a: Arm): Arm => [a[0], -a[1], -a[2], a[3]];
/** O'ng qo'l: klaviaturada / sichqonchada. */
const KEYS_R: Arm = [1.45, 0.24, -0.19, 0.43];
const MOUSE_R: Arm = [1.39, -0.48, 0.08, 0.72];
/** O'ng qo'l ko'tarilgan / boshning yonida. */
const RAISED_R: Arm = [2.77, -0.47, 0.04, 0.71];
const HEAD_R: Arm = [1.82, 1.0, 0.97, 1.71];
/** Qo'llar tizzada. */
const LAP: Arm = [0.5, 0, 0, 0.22];
const lift = (a: Arm, d: number): Arm => [a[0], a[1], a[2], a[3] + d];

const REST: SitPose = { lean: 0.03, nod: 0, tilt: 0, yaw: 0, spineYaw: 0, glance: true, L: LAP, R: LAP };

/** Buyruqni terish davomiyligi (s) — keyin suyanib natijani kutadi. */
export const COMMAND_TYPING_S = 1.6;

/** Ikki qo'l klaviaturada, barmoqlar navbat bilan ko'tariladi (w: 0 — qimirlamaydi). */
function typing(t: number, w: number): SitPose {
  const tap = (ph: number) => w * Math.max(0, Math.sin(t * 11 + ph)) * 0.12;
  return {
    ...REST, glance: false,
    lean: 0.22 + w * Math.sin(t * 9) * 0.008,
    nod: 0.2 + w * Math.sin(t * 4.5) * 0.03,
    L: lift(mirror(KEYS_R), tap(0)), R: lift(KEYS_R, tap(1.6)),
  };
}

/** @param t umumiy vaqt (s) · @param age shu ish boshlanganidan beri (s) ·
 *  @param still harakatni kamaytirish — takroriy harakat yo'q */
export function sitPose(act: Activity, t: number, age: number, still: boolean): SitPose {
  const w = still ? 0 : 1;
  switch (act) {
    case "think":
      // O'ng kaft iyakda (burchaklar suyaklar ustida sonli qidiruv bilan topilgan),
      // chap qo'l ko'krak oldidan o'tib, o'ng tirsakni tutib turadi.
      return { ...REST, lean: -0.04, nod: -0.06, tilt: 0.2, L: [1.15, -0.9, 0.7, 1.6], R: [1.8 + w * Math.sin(t * 1.4) * 0.03, 0.35, -0.7, 1.95] };
    case "command":
      if (!still && age < COMMAND_TYPING_S) return typing(t, w);
      return { ...REST, lean: -0.1, nod: 0.03, glance: false, yaw: w * Math.sin(t * 0.6) * 0.04 };
    case "work":
    case "write":
      return typing(t, w);
    case "read":
      // Qatorma-qator o'qiydi: bosh chapdan o'ngga asta
      return { ...REST, glance: false, lean: 0.28, nod: 0.1, yaw: w * Math.sin(t * 1.1) * 0.14, L: mirror(KEYS_R), R: MOUSE_R };
    case "web":
      // Sahifani aylantiradi: bosh yuqoridan pastga
      return { ...REST, glance: false, lean: 0.24, nod: 0.1 + w * Math.sin(t * 0.9) * 0.07, yaw: w * Math.sin(t * 0.45) * 0.05, L: mirror(KEYS_R), R: lift(MOUSE_R, w * Math.max(0, Math.sin(t * 3)) * 0.05) };
    case "wait":
      // Yordamchilar o'ng tomonda, biroz orqada turadi (helperSlot) — ularga qarab kutadi
      return { ...REST, lean: -0.04, yaw: -0.85 + w * Math.sin(t * 0.5) * 0.12, spineYaw: -0.3, glance: false };
    case "ask":
      // Qo'l ko'targan — ruxsat yoki javob kutmoqda; qo'l asta tebranadi
      return { ...REST, lean: 0, nod: -0.05, glance: false, R: [RAISED_R[0], RAISED_R[1], RAISED_R[2] + w * Math.sin(t * 2.2) * 0.07, RAISED_R[3]] };
    case "blocked":
      // Boshini changallagan: xato
      return { ...REST, lean: 0.3, nod: 0.35 + w * Math.sin(t * 0.8) * 0.02, glance: false, L: mirror(HEAD_R), R: HEAD_R };
    default:
      return REST;
  }
}
