import type { AgentStatus } from "../store";

// ── Agent nima qilyapti → qaysi poza (S9-6) ──────────────────
// Manba faqat O'LCHANGAN holat: status va ishlayotgan tool nomi (transcript /
// hook'dan). Hech narsa taxmin qilinmaydi: notanish tool umumiy "work" pozasida.
// Sof modul (React/three yo'q) — test qilinadi.

export type ToolKind = "write" | "command" | "read" | "web" | "other";

const KINDS = new Map<string, ToolKind>(Object.entries({
  Edit: "write", Write: "write", MultiEdit: "write", NotebookEdit: "write",
  Bash: "command", PowerShell: "command",
  Read: "read", Grep: "read", Glob: "read", LS: "read", NotebookRead: "read",
  WebFetch: "web", WebSearch: "web",
} as const));
export function toolKind(name: string | undefined): ToolKind {
  return (name && KINDS.get(name)) || "other";
}

/** idle — bo'sh · think — o'ylash · work — umumiy ish · write/command/read/web — tool
 *  bo'yicha · wait — yordamchilarni kutish · ask — ruxsat/javob kutish · blocked — xato */
export type Activity = "idle" | "think" | "work" | "write" | "command" | "read" | "web" | "wait" | "ask" | "blocked";

/** Ish pozasi kamida shuncha turadi (s) — toollar tez almashganda sakramaydi. */
export const POSE_HOLD_S = 1;
/** Hozir ko'rsatiladigan faoliyat. Ruxsat, xato va bo'shash KECHIKMAYDI (ikki tomonga ham).
 *  @param age `shown` qancha vaqtdan beri ko'rsatilyapti (s) */
export function holdActivity(shown: Activity, next: Activity, age: number): Activity {
  const instant = (a: Activity) => a === "ask" || a === "blocked" || a === "idle";
  return age >= POSE_HOLD_S || instant(next) || instant(shown) ? next : shown;
}

export function activityOf(a: { status: AgentStatus; toolName?: string; reading?: boolean }): Activity {
  switch (a.status) {
    case "idle": return "idle";
    case "review": return "ask";
    case "blocked": return "blocked";
    case "collab": return "wait";
    case "thinking":
      // O'qish toollari ham "thinking" statusida (rang/yorliq o'zgarmaydi) — poza farq qiladi
      if (!a.reading) return "think";
      return toolKind(a.toolName) === "web" ? "web" : "read";
    case "working": {
      const k = toolKind(a.toolName);
      return k === "write" || k === "command" ? k : "work";
    }
  }
}
