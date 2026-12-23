import { create } from "zustand";
import type { QualityTier } from "./settings";

// ── Avto sifat (S8-8): kadr vaqtiga qarab daraja tanlash ─────
// Har oyna (~1 s) o'rtacha kadr vaqti beriladi. Sekin bo'lsa — bir daraja past,
// uzoq vaqt yaxshi bo'lsa — bir daraja yuqori. Ko'tarilgach tez orada yana
// sekinlashsa ("muvaffaqiyatsiz ko'tarish"), keyingi ko'tarish bloklanadi
// (muddat har safar ikki baravar) — darajalar orasida tebranib qolmasin.
// Sof mantiq (React yo'q) — test qilinadi.

/** Bu o'rtachadan sekin oyna — "sekin" (< 40 FPS). */
export const SLOW_MS = 25;
/** Bu o'rtachadan tez yoki teng oyna — "yaxshi" (~55+ FPS). */
export const GOOD_MS = 18;
/** Ketma-ket shuncha sekin oyna → pasaytirish. */
export const SLOW_WINDOWS = 3;
/** Ketma-ket shuncha yaxshi oyna → ko'tarish. */
export const GOOD_WINDOWS = 15;
/** Ko'tarilgandan keyin shu vaqt ichida pasaysa — ko'tarish muvaffaqiyatsiz. */
export const UP_TRIAL_MS = 10_000;
/** Muvaffaqiyatsiz ko'tarishdan keyingi blok: boshlang'ich va eng ko'p. */
export const BACKOFF_START_MS = 30_000;
export const BACKOFF_MAX_MS = 600_000;
/** Bitta kadr shundan uzoq bo'lsa — bu pauza (yashirin panel: kadr sikli
 *  to'xtaydi, qaytganda birinchi kadr soniyalab uzun), hisobga olinmaydi. Undan
 *  qisqa har qanday kadr — haqiqiy: juda sekin kompyuterda (1–4 FPS) ham
 *  daraja pasayishi kerak. */
export const PAUSE_MS = 2000;

const ORDER: QualityTier[] = ["low", "medium", "high"];

export interface AutoState {
  tier: QualityTier;
  slowRun: number;
  goodRun: number;
  lastUpAt: number;
  upBlockedUntil: number;
  backoffMs: number;
}

export function initialAuto(): AutoState {
  return { tier: "high", slowRun: 0, goodRun: 0, lastUpAt: -Infinity, upBlockedUntil: 0, backoffMs: BACKOFF_START_MS };
}

/** Bir oyna natijasi: o'rtacha kadr vaqti (ms) va hozirgi vaqt (ms) → yangi holat. */
export function autoStep(s: AutoState, avgMs: number, now: number): AutoState {
  if (!Number.isFinite(avgMs) || avgMs <= 0) return s;
  const i = ORDER.indexOf(s.tier);
  if (avgMs > SLOW_MS) {
    const slowRun = s.slowRun + 1;
    if (slowRun < SLOW_WINDOWS || i === 0) return { ...s, slowRun, goodRun: 0 };
    const failedUp = now - s.lastUpAt < UP_TRIAL_MS;
    return {
      ...s,
      tier: ORDER[i - 1],
      slowRun: 0,
      goodRun: 0,
      upBlockedUntil: failedUp ? now + s.backoffMs : s.upBlockedUntil,
      backoffMs: failedUp ? Math.min(BACKOFF_MAX_MS, s.backoffMs * 2) : s.backoffMs,
    };
  }
  if (avgMs <= GOOD_MS) {
    const goodRun = s.goodRun + 1;
    if (goodRun < GOOD_WINDOWS || i === ORDER.length - 1 || now < s.upBlockedUntil) return { ...s, goodRun, slowRun: 0 };
    return { ...s, tier: ORDER[i + 1], goodRun: 0, slowRun: 0, lastUpAt: now };
  }
  // Oraliq — hech biri emas: ikkala ketma-ketlik ham uziladi.
  return { ...s, slowRun: 0, goodRun: 0 };
}

/** Kadr vaqtlarini oynaga yig'adi; oyna to'lganda o'rtachani qaytaradi. */
export class FrameWindow {
  private sum = 0;
  private n = 0;
  private start = -1;
  constructor(private readonly windowMs = 1000) {}
  /** dtMs — kadr vaqti, now — hozirgi vaqt. Oyna yopilsa o'rtacha, aks holda null. */
  push(dtMs: number, now: number): number | null {
    if (!(dtMs > 0) || dtMs > PAUSE_MS) return null; // pauza / yashirin panel
    if (this.start < 0) this.start = now;
    this.sum += dtMs;
    this.n++;
    if (now - this.start < this.windowMs) return null;
    const avg = this.sum / this.n;
    this.sum = 0;
    this.n = 0;
    this.start = now;
    return avg;
  }
}

/** "Avto" rejimidagi joriy daraja (saqlanmaydi — har ochilishda qayta o'lchanadi). */
export const useAutoTier = create<{ tier: QualityTier; setTier(t: QualityTier): void }>((set) => ({
  tier: "high",
  setTier: (tier) => set((s) => (s.tier === tier ? s : { tier })),
}));
