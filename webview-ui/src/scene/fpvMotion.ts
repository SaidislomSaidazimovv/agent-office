import type { CameraMode } from "../store";

// ── Birinchi shaxs: klaviatura va harakat mantig'i (S9-7) ────
// Sof modul (React/three yo'q) — test qilinadi.

/** Foydalanuvchi matn kirityaptimi (qidiruv, nom, budjet...). */
export function isTyping(target: unknown): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean } | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || !!el.isContentEditable);
}

/** HUD klaviaturasi: ←/→ agent tanlaydi (va uning terminaliga o'tadi) — FAQAT iso'da.
 *  FPV'da shu tugmalar yurish uchun: ilgari yon qadam terminalni almashtirib yuborardi. */
export function hudKey(key: string, o: { typing: boolean; mode: CameraMode; selected: boolean }): "deselect" | "prev" | "next" | null {
  if (o.typing) return null;
  if (key === "Escape") return o.selected ? "deselect" : null;
  if (o.mode === "fpv") return null;
  return key === "ArrowLeft" ? "prev" : key === "ArrowRight" ? "next" : null;
}

/** Yurish / Shift bilan tez yurish (m/s). */
export const WALK_SPEED = 2.6;
export const RUN_SPEED = 4.2;

/** Tezlikni maqsadga yumshoq yaqinlashtiradi (~0.2 s) — keskin boshlanish va to'xtash yo'q.
 *  Kadr chastotasiga bog'liq emas; juda kichik qoldiq 0 ga tushadi. */
export function glide(v: number, target: number, dt: number): number {
  const n = target + (v - target) * Math.exp(-12 * dt);
  return Math.abs(n - target) < 0.02 ? target : n;
}

/** Vertikal ko'rish burchagi (°): gorizontal ~90° dan oshmaydi — keng ekranda chetlar
 *  cho'zilib ketmaydi. Tor panelda avvalgi 72° qoladi. */
export function fovFor(aspect: number): number {
  if (!(aspect > 0)) return 72;
  return Math.min(72, (2 * Math.atan(1 / aspect) * 180) / Math.PI);
}

/** Kamera turgan joy: o'rni va qarash yo'nalishi (kvaternion x, y, z, w). */
export interface Spot { x: number; z: number; q: [number, number, number, number] }

/** Ichkariga kirish joyi: oxirgi turgan joy — agar hali bo'sh bo'lsa (o'sha yerga
 *  mebel yoki yangi agent stoli tushgan bo'lishi mumkin), aks holda standart joy. */
export function entrySpot(last: Spot | null, fallback: Spot, free: (x: number, z: number) => boolean): Spot {
  return last && free(last.x, last.z) ? last : fallback;
}

interface KeyLike { code: string; target?: unknown; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }

/** Bosib turilgan yurish tugmalari. */
export class WalkKeys {
  private held = new Set<string>();
  down(e: KeyLike): void {
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    this.held.add(e.code);
  }
  up(e: KeyLike): void {
    this.held.delete(e.code);
  }
  /** Oyna fokusni yo'qotdi — "keyup" kelmaydi, kamera o'zi yurib ketmasin. */
  clear(): void {
    this.held.clear();
  }
  private on(...codes: string[]): number {
    return codes.some((c) => this.held.has(c)) ? 1 : 0;
  }
  get running(): boolean {
    return this.on("ShiftLeft", "ShiftRight") === 1;
  }
  /** Oldinga (+) / orqaga (−) va o'ngga (+) / chapga (−). */
  axes(): { fwd: number; side: number } {
    return {
      fwd: this.on("KeyW", "ArrowUp") - this.on("KeyS", "ArrowDown"),
      side: this.on("KeyD", "ArrowRight") - this.on("KeyA", "ArrowLeft"),
    };
  }
}
