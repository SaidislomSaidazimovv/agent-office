import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { hudKey, isTyping } from "../scene/fpvMotion";
import { needsAttention } from "../scene/labelVisibility";
import { type BudgetLevel, budgetState } from "../budget";
import { shortModel } from "../format";
import { THEMES, useLayout } from "../layoutStore";
import { fmtCost, PRICING_AS_OF } from "../pricing";
import { CATALOG } from "../scene/furniture";
import { MAX_CONTEXT_TOKENS, roleKeyFor, STATUS_COLOR, tokenBar } from "../scene/roles";
import { fill, type Key, translate, useLang, useT } from "../i18n";
import { useSettings } from "../settings";
import { CONTEXT_HOT } from "../scene/emotes";
import { buildInsights } from "../insights";
import { type AgentView, displayName, useOffice } from "../store";
import { send } from "../transport";
import AgentSearch from "./AgentSearch";
import CaptureButton from "./CaptureButton";
import Dashboard from "./Dashboard";
import SettingsPanel from "./SettingsPanel";
import Tour, { useTour } from "./Tour";

// ── DOM overlay: sarlavha, +Agent, bo'sh holat, agent inspektori ──

// Chip-bar holat filtri guruhi — e'tibor talab qiladiganlar (bloklangan/ruxsat/
// tiqilgan), faol, yoki bo'sh. Ko'p agent bo'lganda keraklilarini topish uchun.
type StatusFilter = "all" | "attn" | "active" | "idle";
function bucketOf(a: AgentView): "attn" | "active" | "idle" {
  if (needsAttention(a)) return "attn"; // 3D yorliqlar bilan bir xil ta'rif
  return a.status === "idle" ? "idle" : "active";
}

// Qo'lda tuzatish uchun rollar (roleInference chiqaradigan 6 ta).
const ROLE_KEYS = ["research", "frontend", "backend", "qa", "docs", "data"] as const;

// Davomiylik (ms → "12s" / "3m 5s" / "1h 4m").
function fmtDur(ms: number): string {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}
// "necha vaqt oldin" (event tasmasi uchun).
function fmtAgo(at: number, now: number): string {
  const s = Math.floor((now - at) / 1000);
  if (s < 5) return translate(useLang.getState().lang, "time.now");
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h`;
}

export default function Hud() {
  const order = useOffice((s) => s.order);
  const selectedId = useOffice((s) => s.selectedId);
  const agents = useOffice((s) => s.agents);
  const t = useT();
  const select = useOffice((s) => s.select);
  const setRole = useOffice((s) => s.setRole);
  const pin = useOffice((s) => s.pin);
  const pinnedId = useOffice((s) => s.pinnedId);
  const movingId = useOffice((s) => s.movingId);
  const setMoving = useOffice((s) => s.setMoving);
  const cameraMode = useOffice((s) => s.cameraMode);
  const setCameraMode = useOffice((s) => s.setCameraMode);
  const folders = useOffice((s) => s.folders);
  const hookActive = useOffice((s) => s.hookActive);
  const events = useOffice((s) => s.events);
  const gitRepos = useOffice((s) => s.gitRepos);
  const editMode = useLayout((s) => s.editMode);
  const setEditMode = useLayout((s) => s.setEditMode);
  const budgetUsd = useSettings((s) => s.budgetUsd);
  const showCost = useSettings((s) => s.showCost);
  const textMode = useSettings((s) => s.textMode);
  const toggleSetting = useSettings((s) => s.toggle);
  const samples = useOffice((s) => s.samples);
  const tour = useTour();
  // Ogohlantirish soni (📊 nishoni) — insights'dagi "warn" darajali xulosalar.
  const warnCount = useMemo(
    () => buildInsights(order.map((id) => agents[id]).filter(Boolean), samples, Date.now()).filter((i) => i.level === "warn").length,
    [order, agents, samples],
  );
  const notifyEvent = useOffice((s) => s.notifyEvent);
  const [menu, setMenu] = useState(false);
  const [feed, setFeed] = useState(false);
  const [dash, setDash] = useState(false);
  // VS Code buyruqlar palitrasidan "Open Analytics" (har so'rovda hisoblagich oshadi).
  const dashRequest = useOffice((s) => s.dashRequest);
  useEffect(() => {
    if (dashRequest > 0) setDash(true);
  }, [dashRequest]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  // Chip-bar filtri uchun guruh sanoqlari + ko'rsatiladigan id'lar.
  const filterInfo = useMemo(() => {
    const counts = { all: 0, attn: 0, active: 0, idle: 0 };
    for (const id of order) { const a = agents[id]; if (!a) continue; counts.all++; counts[bucketOf(a)]++; }
    const shown = statusFilter === "all" ? order : order.filter((id) => agents[id] && bucketOf(agents[id]) === statusFilter);
    return { counts, shown };
  }, [order, agents, statusFilter]);
  const [histOpen, setHistOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [roleEdit, setRoleEdit] = useState(false);
  const setName = useOffice((s) => s.setName);
  const [bypass, setBypass] = useState(false);
  const [, force] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  // Markaziy agent-bar tor ekranda chap/o'ng toolbarlar USTIGA chiqib, tugmalarni
  // yopib qo'yardi. Gorizontal to'qnashuvni o'lchaymiz — bo'lsa, bar toolbarlar
  // OSTIGA tushadi (keng ekranda ko'rinish o'zgarmaydi). Gorizontal geometriya
  // `top`ga bog'liq emas — tebranish (oscillation) bo'lmaydi.
  const leftBarRef = useRef<HTMLDivElement>(null);
  const centerBarRef = useRef<HTMLDivElement>(null);
  const camBtnRef = useRef<HTMLDivElement>(null);
  const editBtnRef = useRef<HTMLDivElement>(null);
  const [dropBar, setDropBar] = useState(false);
  // Juda tor panelda chap toolbarning o'zi o'ngdagi tugmalar (Edit / Inside /
  // +Agent) tagiga yetib, ular ustma-ust tushardi. Shunda o'ng guruh chap
  // toolbar OSTIDAGI qatorga tushadi (rightTop), agent-bar va o'ngdagi
  // panellar (--hud-top) undan pastga suriladi. To'qnashuv faqat gorizontal
  // o'lchanadi — tugmalar pastga tushsa ham shart o'zgarmaydi (tebranish yo'q).
  const [rightTop, setRightTop] = useState<number | null>(null);
  /** Yuqori qatorlar ostidagi birinchi bo'sh y (px): panellar va tushgan agent-bar shu yerdan. */
  const hudTop = rightTop != null ? rightTop + 40 : 52;
  useLayoutEffect(() => {
    const check = () => {
      const GAP = 8;
      const l = leftBarRef.current?.getBoundingClientRect();
      const rights = [camBtnRef, editBtnRef, menuRef]
        .map((r) => r.current?.getBoundingClientRect())
        .filter((r): r is DOMRect => !!r && r.width > 0);
      const rightEdge = rights.length ? Math.min(...rights.map((r) => r.left)) : Infinity;
      setRightTop(l && l.right + GAP > rightEdge ? Math.round(l.bottom + 6) : null);
      const c = centerBarRef.current?.getBoundingClientRect();
      if (!c || c.width === 0) return setDropBar(false);
      setDropBar((!!l && c.left < l.right + GAP) || c.right > rightEdge - GAP);
    };
    check();
    const ro = new ResizeObserver(check);
    for (const r of [leftBarRef, centerBarRef, camBtnRef, editBtnRef, menuRef]) if (r.current) ro.observe(r.current);
    window.addEventListener("resize", check);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", check);
    };
    // Elementlar paydo/yo'q bo'ladigan holatlar; o'lcham o'zgarishini ResizeObserver kuzatadi.
  }, [order.length, textMode, cameraMode, filterInfo.shown.length]);

  // Menyu tashqarisiga bosilsa yoki Esc — yopamiz (osilib qolmasin).
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const [folderPath, setFolderPath] = useState<string | undefined>(undefined);
  const launchLock = useRef(0);
  const sel = selectedId != null ? agents[selectedId] : undefined;

  // ── Umumiy xarajat + budjet holati ──
  const totalCost = order.reduce((s, id) => s + (agents[id]?.costUsd || 0), 0);
  const budget = budgetState(totalCost, budgetUsd);
  // Daraja OSHGANDA bir marta tasmaga yozamiz (har renderda emas). Boshlang'ich
  // qiymat — joriy daraja: sahifa allaqachon oshib ketgan holatda ochilsa,
  // eski ogohlantirish qayta chiqmaydi.
  const prevLevel = useRef<BudgetLevel>(budget.level);
  useEffect(() => {
    const prev = prevLevel.current;
    prevLevel.current = budget.level;
    if (budget.level === prev) return;
    if (budget.level === "over") notifyEvent(t("budget.title"), budget.color, "budget.overMsg");
    else if (budget.level === "warn" && prev === "ok") notifyEvent(t("budget.title"), budget.color, "budget.warnMsg");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat daraja o'zgarishiga reaksiya
  }, [budget.level]);

  // Jonli vaqt (1s): faol agent tanlanganda "faol vaqt", YOKI feed ochiq bo'lganda
  // "N oldin" muhrlari yangilansin (aks holda ular keyingi hodisagacha qotardi).
  useEffect(() => {
    const activeAgent = !!sel && sel.activeSince != null;
    if (!feed && !activeAgent) return;
    const t = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [feed, sel?.id, sel?.activeSince]);

  // Klaviatura: ←/→ agentlar orasida o'tish, Esc — tanlovni bekor qilish.
  // Matn kiritish (input/textarea)da ishlamaydi.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const act = hudKey(e.key, { typing: isTyping(e.target), mode: cameraMode, selected: selectedId != null });
      if (act === "deselect") { select(null); return; }
      if (act && order.length > 0) {
        e.preventDefault();
        const idx = selectedId == null ? -1 : order.indexOf(selectedId);
        const dir = act === "next" ? 1 : -1;
        const next = order[(idx + dir + order.length) % order.length];
        select(next);
        send({ type: "focusAgent", id: next });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [order, selectedId, select, cameraMode]);
  // Nomni saqlash: darhol ko'rinadi (store) + ekstension diskka yozadi (sessiya ID bo'yicha).
  const commitRename = () => {
    if (!sel) return;
    const n = nameDraft.trim().slice(0, 32);
    setName(sel.id, n);
    send({ type: "renameAgent", id: sel.id, name: n });
    setRenaming(false);
  };

  const multiRoot = folders.length > 1;
  const activeFolder = folderPath ?? folders[0]?.path;

  // Bir bosishda FAQAT 1 agent — tez ikki marta bosilsa (yoki double-fire)
  // 1 soniya ichidagi takroriy so'rovni e'tiborsiz qoldiramiz.
  const launch = (role?: string) => {
    const now = Date.now();
    if (now - launchLock.current < 1000) return;
    launchLock.current = now;
    setMenu(false);
    send({ type: "launchAgent", role, folderPath: multiRoot ? activeFolder : undefined, bypassPermissions: bypass });
    setBypass(false); // xavfli rejim keyingi launchda armlanib qolmasin
  };

  return (
    // zIndex — HUD (paneller, dashboard, tour) 3D yorliqlardan DOIM yuqorida. drei
    // <Html> yorliqlari o'z z-index'ini oladi (barchasi ≤100 qilib cheklangan);
    // avval cheklanmaganlari 16 777 271 bilan dashboard ustiga chiqib qolardi.
    <div style={{ position: "absolute", inset: 0, zIndex: 200, pointerEvents: "none", fontFamily: "system-ui, sans-serif", color: "#e8ecf2", ["--hud-top" as string]: `${hudTop}px` }}>
      {/* Klaviatura fokusi — barcha interaktiv elementlarda ko'rinadigan halqa. */}
      <style>{`
        button:focus-visible, input:focus-visible, label:focus-within, [tabindex]:focus-visible { outline: 2px solid #5e9bff; outline-offset: 2px; border-radius: 6px; }
        button { transition: background 120ms ease, border-color 120ms ease, transform 80ms ease; }
        button:active { transform: translateY(1px); }
      `}</style>
      {/* Yuqori panel */}
      <div ref={leftBarRef} style={{ position: "absolute", top: 12, left: 14, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", rowGap: 6, maxWidth: "calc(100% - 28px)" }}>
        <div style={{ fontWeight: 700, fontSize: 15, letterSpacing: "-0.01em" }}>🏢 Agent Office</div>
        <div style={{ fontSize: 12, opacity: 0.7 }}>
          {order.length} {t("hud.agents")}
        </div>
        {/* Umumiy taxminiy xarajat — budjet belgilangan bo'lsa, rang darajani bildiradi.
            Sozlamada yashirilsa ko'rinmaydi (ekran ulashishda qulay) — lekin budjet
            ogohlantirishi baribir tasmaga tushadi. */}
        {showCost && totalCost > 0 && (
          <div
            title={budgetUsd > 0 ? `${t("budget.tip")} · ${Math.round(budget.frac * 100)}% ${t("budget.used")}` : `${t("hud.costTip")} (${PRICING_AS_OF})`}
            style={{
              display: "flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 12, fontSize: 11, fontWeight: 700,
              background: `${budget.color}29`, color: budget.color, border: `1px solid ${budget.color}66`,
            }}
          >
            {budget.level === "over" ? "🚨" : budget.level === "warn" ? "⚠️" : null}
            ~{fmtCost(totalCost)}
            {budgetUsd > 0 && <span style={{ opacity: 0.7, fontWeight: 600 }}>/ {fmtCost(budgetUsd)}</span>}
          </div>
        )}
        {/* Aniqlash rejimi — jonli hook yoki JSONL zaxira */}
        <div
          title={hookActive ? t("hud.hookTip") : t("hud.jsonlTip")}
          style={{
            display: "flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 12, fontSize: 11, fontWeight: 600,
            background: hookActive ? "rgba(48,209,88,0.16)" : "rgba(255,159,10,0.16)",
            color: hookActive ? "#30d158" : "#ff9f0a", border: `1px solid ${hookActive ? "rgba(48,209,88,0.4)" : "rgba(255,159,10,0.4)"}`,
          }}
        >
          {hookActive ? "🔗 Hook" : "📄 JSONL"}
        </div>
        {/* Ovoz + kun/tun endi FAQAT sozlamalar panelida (⚙) */}
        {/* Sozlamalar (til + toggle'lar) */}
        <SettingsPanel />
        {/* Agent qidiruvi — ko'p agent bo'lganda chiplar sig'maydi */}
        {order.length > 1 && <AgentSearch />}
        {/* Surat / klip — 3D bo'lmasa suratga oladigan narsa ham yo'q */}
        {!textMode && <CaptureButton />}
        {/* Matn rejimi (a11y) */}
        <button
          onClick={() => toggleSetting("textMode")}
          aria-label={t("text.toggle")}
          aria-pressed={textMode}
          title={t("text.toggle")}
          style={{
            pointerEvents: "auto", display: "flex", alignItems: "center", padding: "3px 7px", borderRadius: 8,
            cursor: "pointer", fontSize: 12,
            border: `1px solid ${textMode ? "rgba(94,155,255,0.6)" : "rgba(255,255,255,0.14)"}`,
            background: textMode ? "rgba(94,155,255,0.22)" : "rgba(20,24,32,0.8)", color: "#e8ecf2",
          }}
        >
          📋
        </button>
        {/* Faoliyat tasmasi toggle */}
        <button
          onClick={() => setFeed((f) => !f)}
          aria-label={t("hud.feed")}
          aria-pressed={feed}
          title={t("hud.feed")}
          style={{
            pointerEvents: "auto", display: "flex", alignItems: "center", padding: "3px 7px", borderRadius: 8,
            cursor: "pointer", fontSize: 12,
            border: `1px solid ${feed ? "rgba(94,155,255,0.6)" : "rgba(255,255,255,0.14)"}`,
            background: feed ? "rgba(94,155,255,0.22)" : "rgba(20,24,32,0.8)", color: "#e8ecf2",
          }}
        >
          📜
        </button>
        {/* Analitika dashboard — ogohlantirish bo'lsa nishon (badge) */}
        <button
          onClick={() => setDash((d) => !d)}
          data-tour="dash"
          aria-label={warnCount > 0 ? `${t("dash.open")} — ${warnCount} ${t("insight.title")}` : t("dash.open")}
          aria-pressed={dash}
          title={t("dash.open")}
          style={{
            position: "relative",
            pointerEvents: "auto", display: "flex", alignItems: "center", padding: "3px 7px", borderRadius: 8,
            cursor: "pointer", fontSize: 12,
            border: `1px solid ${dash ? "rgba(94,155,255,0.6)" : "rgba(255,255,255,0.14)"}`,
            background: dash ? "rgba(94,155,255,0.22)" : "rgba(20,24,32,0.8)", color: "#e8ecf2",
          }}
        >
          📊
          {warnCount > 0 && (
            <span style={{ position: "absolute", top: -5, right: -5, minWidth: 15, height: 15, padding: "0 3px", borderRadius: 8, background: "#ff9f0a", color: "#1a1300", fontSize: 9.5, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 0 1.5px rgba(16,20,27,0.9)" }}>
              {warnCount}
            </span>
          )}
        </button>
      </div>

      {/* ── Analitika dashboard ── */}
      {dash && <Dashboard onClose={() => setDash(false)} />}

      {/* ── Faoliyat tasmasi paneli ── */}
      {feed && (
        <div
          style={{
            position: "absolute", top: "var(--hud-top, 52px)", right: 14, width: 262, maxHeight: "62vh", pointerEvents: "auto",
            display: "flex", flexDirection: "column",
            background: "rgba(16,20,27,0.96)", border: "1px solid rgba(255,255,255,0.12)",
            borderRadius: 12, boxShadow: "0 8px 28px rgba(0,0,0,0.5)", overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 12px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
            <span style={{ fontSize: 12, fontWeight: 700 }}>{t("feed.title")}</span>
            <button onClick={() => setFeed(false)} aria-label={t("feed.close")} style={{ border: "none", background: "transparent", color: "#9aa3af", cursor: "pointer", fontSize: 16, lineHeight: 1 }}>×</button>
          </div>
          <div role="log" aria-label={t("hud.feed")} aria-live="polite" style={{ overflowY: "auto", padding: "4px 0" }}>
            {events.length === 0 ? (
              <div style={{ padding: "14px 12px", fontSize: 12, opacity: 0.55, textAlign: "center" }}>{t("hud.feedEmpty")}</div>
            ) : (
              events.map((e) => (
                <div key={e.seq} style={{ display: "flex", alignItems: "baseline", gap: 7, padding: "4px 12px", fontSize: 11.5, lineHeight: 1.35 }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: e.color, flexShrink: 0, transform: "translateY(1px)" }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ color: "#cdd6e2" }}>{e.who}</b>{" "}
                    <span style={{ opacity: 0.82 }}>{e.key ? t(e.key) + (e.count && e.count > 1 ? ` ×${e.count}` : "") : e.text}</span>
                  </span>
                  <span style={{ opacity: 0.45, fontSize: 10, flexShrink: 0 }}>{fmtAgo(e.at, Date.now())}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Yuqori agent-bar (namunadek — ismlar + status nuqta) + holat filtri */}
      {order.length > 0 && (
        <div ref={centerBarRef} style={{ position: "absolute", top: dropBar ? hudTop + 2 : 10, left: "50%", transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: 5, maxWidth: dropBar ? "calc(100% - 28px)" : "62vw", pointerEvents: "auto" }}>
          {/* Holat filtri — faqat ko'p agent bo'lganda (keraklilarini topish oson). */}
          {order.length >= 4 && (
            <div style={{ display: "flex", gap: 3, padding: 3, borderRadius: 20, background: "rgba(20,24,32,0.85)", border: "1px solid rgba(255,255,255,0.1)" }}>
              {([
                { key: "all", icon: "" },
                { key: "attn", icon: "🔔" },
                { key: "active", icon: "🟢" },
                { key: "idle", icon: "💤" },
              ] as const).map((f) => {
                const active = statusFilter === f.key;
                const n = filterInfo.counts[f.key];
                return (
                  <button
                    key={f.key}
                    onClick={() => setStatusFilter(f.key)}
                    title={t(`filter.${f.key}` as Key)}
                    style={{
                      display: "flex", alignItems: "center", gap: 4, padding: "3px 9px", borderRadius: 16, cursor: "pointer",
                      fontSize: 11, fontWeight: 600, border: "none",
                      color: active ? "#0b0e13" : "#cbd3de", background: active ? "#5e9bff" : "transparent",
                      opacity: f.key !== "all" && n === 0 ? 0.4 : 1,
                    }}
                  >
                    {f.icon && <span>{f.icon}</span>}{t(`filter.${f.key}` as Key)} {n}
                  </button>
                );
              })}
            </div>
          )}
          {/* Chip'lar (filtrlangan) */}
          <div data-tour="agents" role="group" aria-label={t("hud.agentBar")} style={{ display: "flex", gap: 6, maxWidth: "62vw", overflowX: "auto", padding: 4 }}>
            {filterInfo.shown.length === 0 ? (
              <span style={{ fontSize: 11, opacity: 0.6, color: "#e8ecf2", padding: "4px 8px", whiteSpace: "nowrap" }}>{t("filter.none")}</span>
            ) : filterInfo.shown.map((id) => {
              const a = agents[id];
              if (!a) return null;
              const c = STATUS_COLOR[a.status];
              const on = selectedId === id;
              return (
                <button
                  key={id}
                  onClick={() => { select(a.id); send({ type: "focusAgent", id: a.id }); }}
                  aria-pressed={on}
                  aria-label={`${a.customName || a.folderName} · ${t(`status.${a.status}` as Key)}`}
                  title={`${a.folderName} · ${t(`status.${a.status}` as Key)}`}
                  style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "4px 11px", borderRadius: 20,
                    cursor: "pointer", whiteSpace: "nowrap", fontSize: 12, fontWeight: 600, color: "#e8ecf2",
                    border: `1px solid ${on ? c : "rgba(255,255,255,0.14)"}`,
                    background: on ? "rgba(94,155,255,0.22)" : "rgba(20,24,32,0.8)",
                  }}
                >
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: c }} />
                  {t(`role.${roleKeyFor(a.role, a.seatIndex)}` as Key)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Kamera rejimi toggle — matn rejimida 3D yo'q, kamera ham yo'q */}
      {!textMode && (
      <div ref={camBtnRef} style={{ position: "absolute", top: rightTop ?? 12, right: 108, pointerEvents: "auto" }}>
        <button
          onClick={() => setCameraMode(cameraMode === "iso" ? "fpv" : "iso")}
          aria-label={cameraMode === "iso" ? t("cam.insideTip") : t("cam.topTip")}
          title={cameraMode === "iso" ? t("cam.insideTip") : t("cam.topTip")}
          style={{
            padding: "7px 12px", borderRadius: 9, cursor: "pointer",
            border: "1px solid rgba(255,255,255,0.2)", background: "rgba(20,24,32,0.85)",
            color: "#fff", fontSize: 13, fontWeight: 600,
          }}
        >
          {cameraMode === "iso" ? t("cam.inside") : t("cam.top")}
        </button>
      </div>

      )}

      {/* Tahrirlash (Layout editor) toggle — faqat iso rejimda */}
      {!textMode && cameraMode === "iso" && (
        <div ref={editBtnRef} style={{ position: "absolute", top: rightTop ?? 12, right: 200, pointerEvents: "auto" }}>
          <button
            onClick={() => setEditMode(!editMode)}
            aria-label={t("edit.tip")}
            aria-pressed={editMode}
            title={t("edit.tip")}
            style={{
              padding: "7px 12px", borderRadius: 9, cursor: "pointer", fontSize: 13, fontWeight: 600,
              border: `1px solid ${editMode ? "rgba(76,139,245,0.7)" : "rgba(255,255,255,0.2)"}`,
              background: editMode ? "rgba(76,139,245,0.25)" : "rgba(20,24,32,0.85)", color: "#fff",
            }}
          >
            {editMode ? t("edit.done") : t("edit.start")}
          </button>
        </div>
      )}

      {/* ── Layout editor paneli ── */}
      {!textMode && editMode && cameraMode === "iso" && <LayoutEditor />}

      {/* Ichkarida: ekran markazidagi nuqta — qayerga qarayotgani (va nima bosilishi) */}
      {!textMode && cameraMode === "fpv" && (
        <div aria-hidden style={{ position: "absolute", top: "50%", left: "50%", width: 5, height: 5, margin: "-2.5px 0 0 -2.5px", borderRadius: "50%", background: "rgba(255,255,255,0.85)", boxShadow: "0 0 0 1px rgba(0,0,0,0.45)", pointerEvents: "none" }} />
      )}

      {/* Kamera maslahati (rejimga qarab) */}
      {!textMode && (
      <div data-tour="camera" style={{ position: "absolute", bottom: 16, left: "50%", transform: "translateX(-50%)", padding: "6px 14px", borderRadius: 10, background: "rgba(16,20,27,0.85)", color: "#c9d0da", fontSize: 12, whiteSpace: "nowrap", opacity: 0.9 }}>
        {cameraMode === "fpv" ? t("hint.fpv") : t("hint.iso")}
      </div>
      )}

      {/* Ekran o'quvchi uchun jonli e'lon — muhim hodisa (ruxsat / xato / uzoq
          kutish) sodir bo'lsa, panelga qaramasdan ham eshitiladi. */}
      {(() => {
        const IMPORTANT: Key[] = ["event.permission", "event.blocked", "event.stuck"];
        const e = events.find((x) => x.key && IMPORTANT.includes(x.key));
        return (
          <div role="status" aria-live="polite" style={{ position: "absolute", width: 1, height: 1, margin: -1, padding: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 }}>
            {e ? `${e.who} — ${t(e.key as Key)}` : ""}
          </div>
        );
      })()}

      {/* +Agent */}
      <div ref={menuRef} style={{ position: "absolute", top: rightTop ?? 12, right: 14, pointerEvents: "auto" }}>
        <button
          onClick={() => setMenu((m) => !m)}
          title={t("agent.addTitle")}
          data-tour="add-agent"
          aria-label={t("agent.addTitle")}
          style={{
            padding: "7px 14px", borderRadius: 9, cursor: "pointer",
            border: "1px solid rgba(94,155,255,0.5)", background: "rgba(94,155,255,0.18)",
            color: "#fff", fontSize: 13, fontWeight: 600,
          }}
        >
          {t("agent.add")}
        </button>
        {menu && (
          <div
            style={{
              position: "absolute", top: 40, right: 0, minWidth: 170,
              background: "rgba(18,22,29,0.97)", border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 10, padding: 6, boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
            }}
          >
            {/* Papka tanlash — faqat multi-root ish maydonida */}
            {multiRoot && (
              <>
                <div style={{ fontSize: 11, opacity: 0.6, padding: "4px 8px" }}>{t("agent.folder")}</div>
                {folders.map((f) => (
                  <button
                    key={f.path}
                    onClick={() => setFolderPath(f.path)}
                    title={f.path}
                    style={{
                      display: "flex", alignItems: "center", gap: 6, width: "100%", textAlign: "left",
                      padding: "6px 8px", borderRadius: 7, border: "none", cursor: "pointer",
                      background: activeFolder === f.path ? "rgba(94,155,255,0.22)" : "transparent",
                      color: "#e8ecf2", fontSize: 12,
                    }}
                  >
                    <span style={{ opacity: activeFolder === f.path ? 1 : 0.3 }}>📁</span>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</span>
                  </button>
                ))}
                <div style={{ height: 1, background: "rgba(255,255,255,0.1)", margin: "5px 4px" }} />
              </>
            )}
            {/* Rol tanlanmaydi — agent qo'shiladi, roli terminaldagi ishga
                qarab avtomatik aniqlanadi (roleInference). */}
            <button
              onClick={() => launch()}
              style={{
                display: "block", width: "100%", textAlign: "center", padding: "8px 10px",
                borderRadius: 7, border: "none", background: "rgba(94,155,255,0.2)",
                color: "#e8ecf2", fontSize: 13, fontWeight: 600, cursor: "pointer",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(94,155,255,0.32)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "rgba(94,155,255,0.2)")}
            >
              {t("agent.launch")}
            </button>
            <div style={{ fontSize: 10, opacity: 0.5, padding: "6px 8px 2px", lineHeight: 1.35 }}>
              {t("agent.roleAuto")}
            </div>
            {/* Ruxsatsiz rejim (--dangerously-skip-permissions) */}
            <div style={{ height: 1, background: "rgba(255,255,255,0.1)", margin: "5px 4px" }} />
            <label
              title="Yangi agent ruxsat so'ramaydi (--dangerously-skip-permissions). Ehtiyot bo'ling."
              style={{ display: "flex", alignItems: "center", gap: 7, padding: "6px 8px", cursor: "pointer", fontSize: 12, color: bypass ? "#ff9f0a" : "#9aa3af" }}
            >
              <input type="checkbox" checked={bypass} onChange={(e) => setBypass(e.target.checked)} style={{ cursor: "pointer" }} />
              ⚡ Ruxsatsiz rejim
            </label>
          </div>
        )}
      </div>

      {/* Bo'sh holat — to'q karta ustida: ofis endi panelni to'ldiradi va matn
          och pol ustiga tushib, o'qilmay qolardi. */}
      {order.length === 0 && (
        <div
          style={{
            position: "absolute", left: "50%", top: "58%", transform: "translate(-50%,-50%)",
            textAlign: "center", maxWidth: 340, padding: "14px 18px", borderRadius: 12,
            background: "rgba(16,20,27,0.82)", border: "1px solid rgba(255,255,255,0.12)",
            boxShadow: "0 6px 20px rgba(0,0,0,0.35)", pointerEvents: "none",
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>{t("empty.title")}</div>
          <div style={{ fontSize: 13, opacity: 0.7, lineHeight: 1.5 }}>
            {t("empty.body")}
          </div>
        </div>
      )}

      {/* Agent inspektor paneli (personaj tanlanganda) — matn rejimida ro'yxatning
          o'zida hamma narsa bor, takrorlamaymiz. */}
      {sel && !textMode && (
        <div
          role="dialog"
          aria-label={`${sel.customName || sel.folderName} — ${t(`status.${sel.status}` as Key)}`}
          style={{
            position: "absolute", bottom: 16, left: 16, width: 250, pointerEvents: "auto",
            background: "rgba(16,20,27,0.95)", border: "1px solid rgba(255,255,255,0.12)",
            borderRadius: 12, padding: 14, boxShadow: "0 8px 28px rgba(0,0,0,0.5)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
            {/* Nom — qo'lda o'zgartirsa bo'ladi (bir repoda bir nechta agent
                bir xil ko'rinmasin). Bo'sh qoldirilsa — papka nomiga qaytadi. */}
            {renaming ? (
              <input
                autoFocus
                value={nameDraft}
                maxLength={32}
                placeholder={sel.folderName}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitRename();
                  if (e.key === "Escape") { e.stopPropagation(); setRenaming(false); }
                }}
                aria-label={t("insp.rename")}
                style={{ flex: 1, minWidth: 0, padding: "3px 7px", borderRadius: 7, fontSize: 14, fontWeight: 700, color: "#e8ecf2", background: "rgba(0,0,0,0.35)", border: "1px solid rgba(94,155,255,0.6)", outline: "none" }}
              />
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
                <span style={{ fontWeight: 700, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{displayName(sel)}</span>
                <button
                  onClick={() => { setNameDraft(sel.customName ?? ""); setRenaming(true); }}
                  title={t("insp.rename")}
                  aria-label={t("insp.rename")}
                  style={{ border: "none", background: "transparent", color: "#9aa3af", cursor: "pointer", fontSize: 11, padding: "2px 3px", lineHeight: 1 }}
                >
                  ✏️
                </button>
              </div>
            )}
            <button
              onClick={() => select(null)}
              title="Yopish"
              aria-label="Inspektorni yopish"
              style={{ border: "none", background: "transparent", color: "#9aa3af", cursor: "pointer", fontSize: 18, lineHeight: 1, padding: "2px 6px", borderRadius: 6 }}
            >
              ×
            </button>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, opacity: 0.75, marginTop: 1 }}>
            <span>{t(`role.${roleKeyFor(sel.role, sel.seatIndex)}` as Key)}</span>
            {/* Rolni QO'LDA tuzatish — avtomatik aniqlash noto'g'ri bo'lsa */}
            <button
              onClick={() => setRoleEdit((v) => !v)}
              title={t("role.editTip")}
              aria-label={t("role.editTip")}
              style={{ border: "none", background: "transparent", color: "#9aa3af", cursor: "pointer", fontSize: 11, padding: "2px 3px", lineHeight: 1 }}
            >
              🎭
            </button>
            {/* Nom berilgan bo'lsa — qaysi repo ekani baribir ko'rinib tursin */}
            {sel.customName && <span style={{ opacity: 0.7 }}> · 📁 {sel.folderName}</span>}
          </div>
          {roleEdit && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6, padding: 7, borderRadius: 8, background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.12)" }}>
              {ROLE_KEYS.map((rk) => {
                const active = sel.role === rk;
                return (
                  <button
                    key={rk}
                    onClick={() => { setRole(sel.id, rk); send({ type: "setRole", id: sel.id, role: rk }); setRoleEdit(false); }}
                    style={{ padding: "3px 9px", borderRadius: 12, cursor: "pointer", fontSize: 11, fontWeight: 600, color: active ? "#0b0e13" : "#cbd3de", border: "none", background: active ? "#5e9bff" : "rgba(255,255,255,0.08)" }}
                  >
                    {t(`role.${rk}` as Key)}
                  </button>
                );
              })}
              <button
                onClick={() => { setRole(sel.id, ""); send({ type: "setRole", id: sel.id, role: "" }); setRoleEdit(false); }}
                title={t("role.autoTip")}
                style={{ padding: "3px 9px", borderRadius: 12, cursor: "pointer", fontSize: 11, fontWeight: 600, color: !sel.role ? "#0b0e13" : "#cbd3de", border: "1px solid rgba(255,255,255,0.18)", background: !sel.role ? "#8ec7ff" : "transparent" }}
              >
                ↺ {t("role.auto")}
              </button>
            </div>
          )}
          {/* Kelib chiqishi — +Agent bilan ochilgan (ichki) vs avto-topilgan (tashqi).
              Neytral belgi: ba'zi tugmalar (Terminal) tashqi agentda boshqacha ishlaydi. */}
          <div style={{ marginTop: 5 }}>
            <span
              title={sel.isExternal ? t("origin.externalTip") : t("origin.internalTip")}
              style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10, padding: "1px 7px", borderRadius: 10, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: "#cbd3de" }}
            >
              {sel.isExternal ? `🔎 ${t("origin.external")}` : `➕ ${t("origin.internal")}`}
            </span>
          </div>
          <div style={{ fontSize: 12, marginTop: 8 }}>
            <span style={{ color: STATUS_COLOR[sel.status] }}>●</span> {t(`status.${sel.status}` as Key)}
            {sel.toolLabel ? ` · ${sel.toolLabel}` : ""}
          </div>
          {/* Fonda ishlayotgan vazifa (run_in_background) — bash/tool ajralib
              ketgan, agent boshqa ish qilyapti. O'lchangan bayroq. */}
          {sel.background && (
            <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, marginTop: 6, padding: "2px 8px", borderRadius: 10, color: "#8ec7ff", background: "rgba(94,155,255,0.12)", border: "1px solid rgba(94,155,255,0.28)" }}>
              🔄 {t("insp.background")}
            </div>
          )}
          {/* XAVFSIZLIK — --dangerously-skip-permissions rejimi. Tool tasdiq
              so'ramaydi, shuning uchun aniq ko'zga tashlansin (amber quti). */}
          {sel.permissionMode === "bypassPermissions" && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, marginTop: 8, padding: "7px 9px", borderRadius: 8, color: "#ffd8a8", background: "rgba(255,159,10,0.12)", border: "1px solid rgba(255,159,10,0.4)" }}>
              <span style={{ fontSize: 14 }}>🔓</span>
              <span><b>{t("insp.bypass")}</b><br /><span style={{ opacity: 0.7, fontFamily: "ui-monospace, monospace", fontSize: 10 }}>--dangerously-skip-permissions</span></span>
            </div>
          )}
          {/* NEGA bloklandi — xatoning HAQIQIY matni (transkriptdan). Bu yerda
              bo'lmasa, foydalanuvchi qizil nuqtani ko'rib, sababini bilmasdi. */}
          {sel.blocked && sel.blockedReason && (
            <div style={{ marginTop: 8, padding: "7px 9px", borderRadius: 8, background: "rgba(255,69,58,0.1)", border: "1px solid rgba(255,69,58,0.3)" }}>
              <div style={{ fontSize: 10.5, fontWeight: 600, color: "#ff453a", marginBottom: 3 }}>⛔ {t("insp.error")}</div>
              <div style={{ fontSize: 10.5, lineHeight: 1.45, color: "#e8ecf2", opacity: 0.85, fontFamily: "ui-monospace, monospace", maxHeight: 78, overflowY: "auto", wordBreak: "break-word" }}>
                {sel.blockedReason}
              </div>
            </div>
          )}

          {/* Git holati — branch · ahead/behind · staged/unstaged. Satr-darajadagi
              +/- YO'Q (git diff = child_process, xavfsizlik siyosati taqiqlaydi);
              faqat Git API'dagi fayl-darajasidagi hisoblar. */}
          {(() => {
            const g = gitRepos[sel.folderName];
            if (!g?.branch) return null;
            const hasSplit = g.staged !== undefined || g.unstaged !== undefined;
            return (
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, marginTop: 5, opacity: 0.85, flexWrap: "wrap" }}>
                <span title="Git branch" style={{ display: "flex", alignItems: "center", gap: 3, padding: "1px 7px", borderRadius: 10, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)" }}>
                  ⑂ {g.branch}
                </span>
                {(g.ahead ?? 0) > 0 && (
                  <span title={t("insp.ahead")} style={{ color: "#5e9bff", fontVariantNumeric: "tabular-nums" }}>↑{g.ahead}</span>
                )}
                {(g.behind ?? 0) > 0 && (
                  <span title={t("insp.behind")} style={{ color: "#bf7bff", fontVariantNumeric: "tabular-nums" }}>↓{g.behind}</span>
                )}
                {(g.staged ?? 0) > 0 && (
                  <span title={t("insp.staged")} style={{ color: "#30d158" }}>✓ {g.staged}</span>
                )}
                {(g.unstaged ?? 0) > 0 && (
                  <span title={t("insp.unstaged")} style={{ color: "#ff9f0a" }}>● {g.unstaged}</span>
                )}
                {/* Orqaga moslik: eski (split'siz) ma'lumot kelsa — jami sonni ko'rsatamiz. */}
                {!hasSplit && g.changed > 0 && (
                  <span title={t("insp.changedFiles")} style={{ color: "#ff9f0a" }}>● {g.changed} {t("insp.changed")}</span>
                )}
              </div>
            );
          })()}
          {sel.task && (
            <div style={{ fontSize: 11, opacity: 0.6, marginTop: 4, lineHeight: 1.4 }}>📋 {sel.task}</div>
          )}
          {/* Token kontekst */}
          {sel.inputTokens > 0 && (() => {
            const win = sel.contextWindow || MAX_CONTEXT_TOKENS;
            const bar = tokenBar(sel.inputTokens, win);
            const winLabel = win >= 1000000 ? "1M" : `${Math.round(win / 1000)}k`;
            // <1k → butun son, aks holda "N.Xk" (juda katta bo'lsa butun "Nk")
            const kfmt = (n: number) => (n < 1000 ? `${n}` : n < 100000 ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n / 1000)}k`);
            return (
              <div style={{ marginTop: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, opacity: 0.7, marginBottom: 3 }}>
                  <span>{t("insp.context")} · {winLabel}</span>
                  <span>{Math.round(bar.pct * 100)}% · {kfmt(sel.inputTokens)} / {kfmt(sel.outputTokens)} {t("insp.output")}</span>
                </div>
                <div style={{ height: 6, borderRadius: 4, background: "rgba(255,255,255,0.14)", overflow: "hidden" }}>
                  <div style={{ width: `${Math.max(3, bar.pct * 100)}%`, height: "100%", background: bar.color }} />
                </div>
              </div>
            );
          })()}
          {/* Kontekst to'lyapti — TURG'UN ogohlantirish (🥵 emote atigi 6s). Kirish
              tokenlari oyna chegarasiga yaqin → /compact kerak. O'lchangan nisbat. */}
          {sel.inputTokens > 0 && (() => {
            const win = sel.contextWindow || MAX_CONTEXT_TOKENS;
            const ratio = sel.inputTokens / win;
            if (ratio < CONTEXT_HOT) return null;
            const pct = Math.round(ratio * 100);
            const critical = ratio >= 0.95;
            return (
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, marginTop: 8, padding: "7px 9px", borderRadius: 8, color: critical ? "#ffb4a8" : "#ffd8a8", background: critical ? "rgba(255,69,58,0.12)" : "rgba(255,159,10,0.12)", border: `1px solid ${critical ? "rgba(255,69,58,0.4)" : "rgba(255,159,10,0.4)"}` }}>
                <span style={{ fontSize: 14 }}>🌡️</span>
                <span>{fill(t("insp.contextHot"), { n: pct })}</span>
              </div>
            );
          })()}
          {/* Taxminiy xarajat + model */}
          {showCost && sel.costUsd > 0 && (
            <div title={`${t("insp.costTip")} (${PRICING_AS_OF})`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, padding: "6px 9px", borderRadius: 8, background: "rgba(48,209,88,0.1)", border: "1px solid rgba(48,209,88,0.25)" }}>
              <span style={{ fontSize: 11, opacity: 0.75 }}>{t("insp.cost")}{sel.model ? ` · ${shortModel(sel.model)}` : ""}</span>
              <span style={{ fontSize: 14, fontWeight: 700, color: "#30d158" }}>~{fmtCost(sel.costUsd)}</span>
            </div>
          )}
          {/* Sub-agent daraxti — ota agent va uning FAOL yordamchilari.
              Nom/vazifa Task tool'idan olinadi; bo'lmasa umumiy yorliq. */}
          {sel.subagents.length > 0 && (
            <div style={{ marginTop: 10, padding: "7px 9px", borderRadius: 8, background: "rgba(255,214,10,0.08)", border: "1px solid rgba(255,214,10,0.28)" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "#ffd60a", marginBottom: 5 }}>
                🌳 {t("insp.subagents")} ({sel.subagents.length})
              </div>
              <div style={{ fontSize: 11, opacity: 0.85, lineHeight: 1.5 }}>
                <div style={{ fontWeight: 600 }}>{sel.folderName}</div>
                {sel.subagents.map((s, i) => {
                  const last = i === sel.subagents.length - 1;
                  return (
                    <div key={s.key} style={{ display: "flex", gap: 5, minWidth: 0 }}>
                      <span style={{ opacity: 0.5, fontFamily: "ui-monospace, monospace" }}>{last ? "└─" : "├─"}</span>
                      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {s.kind && <b style={{ color: "#ffd60a" }}>{s.kind}</b>}
                        {s.kind && s.label ? " · " : ""}
                        {s.label || (!s.kind && t("bubble.helper"))}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sessiya statistikasi */}
          <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
            {[
              { label: t("insp.queue"), value: `${sel.turns}` },
              { label: t("insp.tool"), value: `${sel.toolCalls}` },
              { label: t("insp.active"), value: fmtDur(sel.activeMs + (sel.activeSince != null ? Date.now() - sel.activeSince : 0)) },
            ].map((st) => (
              <div key={st.label} style={{ flex: 1, textAlign: "center", padding: "6px 2px", borderRadius: 8, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: 14, fontWeight: 700 }}>{st.value}</div>
                <div style={{ fontSize: 9.5, opacity: 0.6, marginTop: 1 }}>{st.label}</div>
              </div>
            ))}
          </div>
          {/* Faollik ritmi — sparkline (o'lchangan: har namunada faol/idle) */}
          {sel.activity.length >= 2 && (
            <div style={{ marginTop: 8, padding: "6px 9px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <div style={{ fontSize: 9.5, opacity: 0.6, marginBottom: 4 }}>{t("insp.activity")}</div>
              <ActivitySparkline data={sel.activity} />
            </div>
          )}
          {/* Status-barga qadash — panel yopiq bo'lsa ham shu agent + xarajati ko'rinadi */}
          <button
            onClick={() => pin(sel.id)}
            aria-pressed={pinnedId === sel.id}
            title={t("insp.pinTip")}
            style={{
              width: "100%", marginTop: 8, padding: "6px 0", borderRadius: 8, cursor: "pointer", fontSize: 11.5, fontWeight: 600,
              border: `1px solid ${pinnedId === sel.id ? "rgba(94,155,255,0.6)" : "rgba(255,255,255,0.14)"}`,
              background: pinnedId === sel.id ? "rgba(94,155,255,0.2)" : "rgba(255,255,255,0.04)", color: "#cdd6e2",
            }}
          >
            📌 {pinnedId === sel.id ? t("insp.unpin") : t("insp.pin")}
          </button>
          {/* Tool tarixi (yig'iladigan) */}
          {sel.toolHistory.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <button
                onClick={() => setHistOpen((v) => !v)}
                aria-expanded={histOpen}
                style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 8px", borderRadius: 7, cursor: "pointer", fontSize: 11, fontWeight: 600, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#cdd6e2" }}
              >
                <span>{t("insp.toolHistory")} ({sel.toolHistory.length})</span>
                <span style={{ opacity: 0.6 }}>{histOpen ? "▴" : "▾"}</span>
              </button>
              {histOpen && (
                <div style={{ marginTop: 4, maxHeight: 132, overflowY: "auto", borderRadius: 7, border: "1px solid rgba(255,255,255,0.08)" }}>
                  {sel.toolHistory.map((h, i) => (
                    <div key={`${h.at}-${i}`} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "3px 8px", fontSize: 11, borderTop: i ? "1px solid rgba(255,255,255,0.05)" : "none" }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.label}</span>
                      <span style={{ opacity: 0.45, fontSize: 10, flexShrink: 0 }}>{fmtAgo(h.at, Date.now())}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button
              onClick={() => send({ type: "focusAgent", id: sel.id })}
              style={{
                flex: 1, padding: "7px 0", borderRadius: 8, cursor: "pointer", fontSize: 12, fontWeight: 600,
                border: "1px solid rgba(94,155,255,0.5)", background: "rgba(94,155,255,0.18)", color: "#fff",
              }}
            >
              {t("insp.terminal")}
            </button>
            <button
              onClick={() => setMoving(sel.id)}
              title={t("insp.moveTip")}
              style={{
                flex: 1, padding: "7px 0", borderRadius: 8, cursor: "pointer", fontSize: 12, fontWeight: 600,
                border: "1px solid rgba(255,255,255,0.2)", background: "rgba(30,35,44,0.9)", color: "#fff",
              }}
            >
              {t("insp.move")}
            </button>
            <button
              onClick={() => { send({ type: "closeAgent", id: sel.id }); select(null); }}
              style={{
                flex: 1, padding: "7px 0", borderRadius: 8, cursor: "pointer", fontSize: 12, fontWeight: 600,
                border: "1px solid rgba(255,69,58,0.5)", background: "rgba(255,69,58,0.15)", color: "#fff",
              }}
            >
              {t("insp.close")}
            </button>
          </div>
        </div>
      )}

      {/* Kirish qo'llanmasi — birinchi ochilishda (yoki sozlamadan qayta) */}
      {tour.open && <Tour onClose={tour.close} />}

      {/* Ko'chirish maslahati */}
      {movingId != null && (
        <div style={{ position: "absolute", top: 52, left: "50%", transform: "translateX(-50%)", pointerEvents: "auto", padding: "6px 14px", borderRadius: 10, background: "rgba(48,209,88,0.18)", border: "1px solid rgba(48,209,88,0.5)", color: "#8ff0b0", fontSize: 12, fontWeight: 600, display: "flex", gap: 10, alignItems: "center" }}>
          {t("move.hint")}
          <button onClick={() => setMoving(null)} style={{ border: "1px solid rgba(255,255,255,0.2)", background: "transparent", color: "#e8ecf2", borderRadius: 6, padding: "2px 8px", cursor: "pointer", fontSize: 11 }}>{t("common.cancel")}</button>
        </div>
      )}
    </div>
  );
}

// ── Faollik sparkline'i — har namunada faol (baland+yorqin) yoki idle (past+xira).
//    Ma'lumot O'LCHANGAN (store.sample har 10s faol/idle yozadi), to'qib chiqarilmagan.
function ActivitySparkline({ data }: { data: number[] }) {
  const n = data.length;
  const W = 220, H = 22, gap = 1;
  const bw = Math.max(1, (W - (n - 1) * gap) / n);
  return (
    <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-hidden="true" style={{ display: "block" }}>
      {data.map((v, i) => {
        const h = v ? H : 3;
        return <rect key={i} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={0.5} fill={v ? "#5e9bff" : "rgba(255,255,255,0.18)"} />;
      })}
    </svg>
  );
}

// ── Layout editor paneli (jihoz palitrasi + boshqaruv) ──
function LayoutEditor() {
  const t = useT();
  const paletteType = useLayout((s) => s.paletteType);
  const setPalette = useLayout((s) => s.setPalette);
  const selectedId = useLayout((s) => s.selectedId);
  const rotate = useLayout((s) => s.rotate);
  const remove = useLayout((s) => s.remove);
  const undo = useLayout((s) => s.undo);
  const redo = useLayout((s) => s.redo);
  const clearAll = useLayout((s) => s.clearAll);
  const canUndo = useLayout((s) => s.past.length > 0);
  const canRedo = useLayout((s) => s.future.length > 0);
  const count = useLayout((s) => s.items.length);
  const floorColor = useLayout((s) => s.floorColor);
  const setFloorColor = useLayout((s) => s.setFloorColor);
  const wallColor = useLayout((s) => s.wallColor);
  const setWallColor = useLayout((s) => s.setWallColor);
  const applyTheme = useLayout((s) => s.applyTheme);
  const exportJSON = useLayout((s) => s.exportJSON);
  const importJSON = useLayout((s) => s.importJSON);
  const packs = useLayout((s) => s.packs);
  const setPalette2 = useLayout((s) => s.setPalette);
  const addPack = useLayout((s) => s.addPack);
  const removePack = useLayout((s) => s.removePack);
  const [json, setJson] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const [assets, setAssets] = useState(false);
  const [packText, setPackText] = useState("");
  const [packMsg, setPackMsg] = useState("");

  const pill = (active: boolean, disabled = false): React.CSSProperties => ({
    display: "flex", alignItems: "center", justifyContent: "center", minWidth: 30, height: 30, padding: "0 8px",
    borderRadius: 8, cursor: disabled ? "default" : "pointer", fontSize: 15, opacity: disabled ? 0.35 : 1,
    border: `1px solid ${active ? "#4c8bf5" : "rgba(255,255,255,0.14)"}`,
    background: active ? "rgba(76,139,245,0.3)" : "rgba(30,35,44,0.9)", color: "#e8ecf2",
  });
  const sep: React.CSSProperties = { width: 1, height: 22, background: "rgba(255,255,255,0.14)", margin: "0 3px" };

  return (
    <>
      <div style={{ position: "absolute", bottom: 54, left: "50%", transform: "translateX(-50%)", pointerEvents: "auto", display: "flex", alignItems: "center", gap: 5, padding: "7px 10px", borderRadius: 12, background: "rgba(16,20,27,0.96)", border: "1px solid rgba(255,255,255,0.12)", boxShadow: "0 8px 24px rgba(0,0,0,0.5)", maxWidth: "92vw", flexWrap: "wrap", fontFamily: "system-ui" }}>
        <span style={{ fontSize: 11, opacity: 0.6, marginRight: 2 }}>{t("le.place")}</span>
        {CATALOG.map((d) => (
          <button key={d.type} title={t(`furniture.${d.type}` as Key)} onClick={() => setPalette(paletteType === d.type ? null : d.type)} style={pill(paletteType === d.type)}>
            {d.emoji}
          </button>
        ))}
        {packs.map((d) => (
          <button key={d.type} title={`${d.label} (${t("le.pack")})`} onClick={() => setPalette2(paletteType === d.type ? null : d.type)} style={pill(paletteType === d.type)}>
            {d.emoji}
          </button>
        ))}
        <button title={t("le.addPack")} onClick={() => { setAssets(true); setPackMsg(""); }} style={{ ...pill(assets), fontSize: 15 }}>📦</button>
        {selectedId && (
          <>
            <div style={sep} />
            <button title={t("le.rotate")} onClick={() => rotate(selectedId)} style={pill(false)}>🔄</button>
            <button title={t("le.delete")} onClick={() => remove(selectedId)} style={{ ...pill(false), color: "#ff6b6b" }}>🗑️</button>
          </>
        )}
        <div style={sep} />
        {/* Pol rangi */}
        <label title={t("le.floorColor")} style={{ ...pill(false), padding: 0, overflow: "hidden", position: "relative" }}>
          <input type="color" value={floorColor ?? "#d8c7a8"} onChange={(e) => setFloorColor(e.target.value)} style={{ position: "absolute", inset: -4, width: 40, height: 40, border: "none", padding: 0, cursor: "pointer" }} />
        </label>
        <button title={t("le.floorReset")} onClick={() => floorColor && setFloorColor(null)} style={{ ...pill(false, !floorColor), fontSize: 11, minWidth: 0 }}>↺</button>
        {/* Devor rangi */}
        <label title={t("le.wallColor")} style={{ ...pill(false), padding: 0, overflow: "hidden", position: "relative" }}>
          <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, pointerEvents: "none", opacity: 0.5 }}>▢</span>
          <input type="color" value={wallColor ?? "#dcd3c2"} onChange={(e) => setWallColor(e.target.value)} style={{ position: "absolute", inset: -4, width: 40, height: 40, border: "none", padding: 0, cursor: "pointer", opacity: 0.85 }} />
        </label>
        <button title={t("le.wallReset")} onClick={() => wallColor && setWallColor(null)} style={{ ...pill(false, !wallColor), fontSize: 11, minWidth: 0 }}>↺</button>
        <div style={sep} />
        {/* Mavzular (pol + devor palitrasi) */}
        <span style={{ fontSize: 11, opacity: 0.6, marginRight: 1 }}>{t("le.theme")}</span>
        {THEMES.map((th) => {
          const active = floorColor === th.floor && wallColor === th.wall;
          return (
            <button key={th.key} title={t(`theme.${th.key}` as Key)} onClick={() => applyTheme(th.key)} style={{ ...pill(active), padding: 0, overflow: "hidden", minWidth: 30 }}>
              <span style={{ display: "flex", width: "100%", height: "100%" }}>
                <span style={{ flex: 1, background: th.floor }} />
                <span style={{ flex: 1, background: th.wall }} />
              </span>
            </button>
          );
        })}
        <div style={sep} />
        <button title={t("le.undo")} onClick={() => canUndo && undo()} style={pill(false, !canUndo)}>↶</button>
        <button title={t("le.redo")} onClick={() => canRedo && redo()} style={pill(false, !canRedo)}>↷</button>
        <button title="JSON" onClick={() => { setErr(false); setJson(exportJSON()); }} style={{ ...pill(false), fontSize: 12, minWidth: 0 }}>⇄ JSON</button>
        <button title={t("le.clear")} onClick={() => count && clearAll()} style={{ ...pill(false, !count), fontSize: 12, minWidth: 0 }}>{t("le.clearShort")}</button>
      </div>

      {/* JSON eksport/import paneli */}
      {json !== null && (
        <div style={{ position: "absolute", bottom: 108, left: "50%", transform: "translateX(-50%)", pointerEvents: "auto", width: 380, padding: 12, borderRadius: 12, background: "rgba(16,20,27,0.98)", border: "1px solid rgba(255,255,255,0.14)", boxShadow: "0 10px 28px rgba(0,0,0,0.6)", fontFamily: "system-ui" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>{t("le.layoutJson")}</span>
            <button onClick={() => setJson(null)} title={t("common.close")} style={{ border: "none", background: "transparent", color: "#9aa3af", cursor: "pointer", fontSize: 16 }}>×</button>
          </div>
          <textarea
            value={json}
            onChange={(e) => { setJson(e.target.value); setErr(false); }}
            spellCheck={false}
            style={{ width: "100%", height: 150, resize: "vertical", boxSizing: "border-box", fontFamily: "ui-monospace, monospace", fontSize: 11, borderRadius: 8, padding: 8, background: "rgba(0,0,0,0.35)", color: "#dfe6ee", border: `1px solid ${err ? "#ff6b6b" : "rgba(255,255,255,0.14)"}` }}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 8, fontSize: 10, opacity: 0.6 }}>
            <span>{t("le.copyHint")}</span>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button onClick={() => { if (importJSON(json)) setJson(null); else setErr(true); }} style={{ flex: 1, padding: "7px 0", borderRadius: 8, cursor: "pointer", fontSize: 12, fontWeight: 600, border: "1px solid rgba(76,139,245,0.6)", background: "rgba(76,139,245,0.2)", color: "#fff" }}>{t("le.apply")}</button>
            <button onClick={() => setJson(null)} style={{ padding: "7px 12px", borderRadius: 8, cursor: "pointer", fontSize: 12, border: "1px solid rgba(255,255,255,0.14)", background: "transparent", color: "#e8ecf2" }}>{t("common.cancel")}</button>
          </div>
        </div>
      )}

      {/* Asset paket paneli */}
      {assets && (
        <div style={{ position: "absolute", bottom: 108, left: "50%", transform: "translateX(-50%)", pointerEvents: "auto", width: 400, padding: 12, borderRadius: 12, background: "rgba(16,20,27,0.98)", border: "1px solid rgba(255,255,255,0.14)", boxShadow: "0 10px 28px rgba(0,0,0,0.6)", fontFamily: "system-ui" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>{t("le.assetPacks")}</span>
            <button onClick={() => setAssets(false)} title={t("common.close")} style={{ border: "none", background: "transparent", color: "#9aa3af", cursor: "pointer", fontSize: 16 }}>×</button>
          </div>
          {packs.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 8 }}>
              {packs.map((d) => (
                <span key={d.type} style={{ display: "flex", alignItems: "center", gap: 4, padding: "2px 6px", borderRadius: 8, background: "rgba(30,35,44,0.9)", border: "1px solid rgba(255,255,255,0.12)", fontSize: 11 }}>
                  {d.emoji} {d.label}
                  <button onClick={() => removePack(d.type)} title={t("le.delete")} style={{ border: "none", background: "transparent", color: "#ff6b6b", cursor: "pointer", fontSize: 12, padding: 0 }}>×</button>
                </span>
              ))}
            </div>
          )}
          <textarea
            value={packText}
            onChange={(e) => { setPackText(e.target.value); setPackMsg(""); }}
            spellCheck={false}
            placeholder={'{ "items": [ { "type": "myLamp", "label": "Lampa", "emoji": "🏮", "hx": 0.3, "hz": 0.3, "parts": [ { "shape":"cylinder","size":[0.05,1.4],"pos":[0,0.7,0],"color":"#888" }, { "shape":"sphere","size":[0.25],"pos":[0,1.5,0],"color":"#ffcc66","emissive":"#ffaa33" } ] } ] }'}
            style={{ width: "100%", height: 130, resize: "vertical", boxSizing: "border-box", fontFamily: "ui-monospace, monospace", fontSize: 10.5, borderRadius: 8, padding: 8, background: "rgba(0,0,0,0.35)", color: "#dfe6ee", border: "1px solid rgba(255,255,255,0.14)" }}
          />
          <div style={{ fontSize: 10, opacity: 0.6, marginTop: 6 }}>
            Primitivlardan mebel: <b>box</b>[w,h,d] · <b>cylinder</b>/<b>cone</b>[r,h] · <b>sphere</b>[r]. {packMsg && <span style={{ color: packMsg.startsWith("✓") ? "#30d158" : "#ff6b6b" }}>{packMsg}</span>}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <label style={{ padding: "7px 12px", borderRadius: 8, cursor: "pointer", fontSize: 12, border: "1px solid rgba(255,255,255,0.14)", background: "transparent", color: "#e8ecf2" }}>
              {t("le.file")}
              <input type="file" accept=".json,application/json" style={{ display: "none" }} onChange={(e) => {
                const f = e.target.files?.[0]; if (!f) return;
                f.text().then((txt) => { const n = addPack(txt); setPackMsg(n ? `✓ ${n} ${t("le.itemsAdded")}` : `✗ ${t("le.invalidJson")}`); if (n) setPackText(""); });
              }} />
            </label>
            <button onClick={() => { const n = addPack(packText); setPackMsg(n ? `✓ ${n} ${t("le.itemsAdded")}` : `✗ ${t("le.invalidJson")}`); if (n) setPackText(""); }} style={{ flex: 1, padding: "7px 0", borderRadius: 8, cursor: "pointer", fontSize: 12, fontWeight: 600, border: "1px solid rgba(76,139,245,0.6)", background: "rgba(76,139,245,0.2)", color: "#fff" }}>{t("le.load")}</button>
          </div>
        </div>
      )}
    </>
  );
}
