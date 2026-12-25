import { Html, OrbitControls, OrthographicCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { ACESFilmicToneMapping, SRGBColorSpace } from "three";
import { budgetCrossing } from "./budget";
import { useLayout } from "./layoutStore";
import AgentAvatar from "./scene/AgentAvatar";
import { clampTargetDelta, fitIsoView, groundStep } from "./scene/cameraFit";
import { setActiveSeats, setPlacedRects } from "./scene/collision";
import ConflictLinks from "./scene/ConflictLinks";
import LabelDeclutter from "./scene/LabelDeclutter";
import NightBloom from "./scene/NightBloom";
import { useDaylight } from "./scene/daylight";
import FirstPersonView from "./scene/FirstPersonView";
import { footprint } from "./scene/furniture";
import OfficeDecor from "./scene/OfficeDecor";
import { presenceOf } from "./scene/presence";
import { clutterLevel } from "./scene/clutter";
import { autoStep, FrameWindow, initialAuto, useAutoTier } from "./qualityAuto";
import { dprFor, shadowEvery, shadowSignature, useSettings } from "./settings";
import PlacedFurniture from "./scene/PlacedFurniture";
import SeatMarkers from "./scene/SeatMarkers";
import GalleryStation, { type GalleryPose } from "./scene/GalleryStation";
import Room from "./scene/Room";
import { DESK_COUNT, ROLE_PRESETS, SEAT_COUNT } from "./scene/roles";
import { updateFrustum } from "./scene/visibility";
import Workstation from "./scene/Workstation";
import { StaticBatch } from "./scene/StaticBatch";
import { useOffice } from "./store";
import { send } from "./transport";
import Hud from "./ui/Hud";
import { PerfOverlay, PerfProbe, PERF_ENABLED } from "./ui/PerfHud";
import TextOffice from "./ui/TextOffice";
import { useExtensionMessages } from "./useExtensionMessages";

// Soya xaritasi HODISAGA bog'liq yangilanadi. Soya tashlaydiganlar faqat statik
// narsalar (mebel, stol buyumlari, layout) — agentlar emas (ularda kontakt-soya
// bor). Shuning uchun xarita faqat shular o'zgarganda qayta chiziladi: band
// o'rindiqlar / rol / stol tartibsizligi (shadowSignature) yoki layout. Avval
// har 4 freymda butun sahna soya o'tishida qayta chizilardi (~+50% draw call).
// `every` — sekin zaxira yangilanish (o'simlik barglari kabi mayda harakat).
// Hujjat yashirin (document.hidden) bo'lsa — 3D umuman chizilmaydi; ko'rinishi
// bilan davom etadi. Holat (agentlar, xarajat, tarix) render'ga bog'liq emas —
// ular xabarlar va taymerlar bilan yangilanadi, faqat chizish to'xtaydi.
function PauseWhenHidden() {
  const setFrameloop = useThree((s) => s.setFrameloop);
  useEffect(() => {
    const apply = () => setFrameloop(document.hidden ? "never" : "always");
    apply();
    document.addEventListener("visibilitychange", apply);
    return () => {
      document.removeEventListener("visibilitychange", apply);
      setFrameloop("always");
    };
  }, [setFrameloop]);
  return null;
}

// Avto sifat (S8-8): har ~1 s o'rtacha kadr vaqtini o'lchab darajani tanlaydi
// (qualityAuto.ts). Faqat "auto" sozlamasida ishlaydi; yashirin panel / pauza
// kadrlari hisobga olinmaydi. Har yoqilganda "Yuqori"dan boshlaydi.
function AutoQuality() {
  const setTier = useAutoTier((s) => s.setTier);
  const state = useRef(initialAuto());
  const win = useRef(new FrameWindow());
  useEffect(() => { setTier(state.current.tier); }, [setTier]);
  useFrame((_, delta) => {
    const now = performance.now();
    const avg = win.current.push(delta * 1000, now);
    if (avg == null) return;
    state.current = autoStep(state.current, avg, now);
    setTier(state.current.tier);
  });
  return null;
}

function ShadowUpdater({ every }: { every: number }) {
  const gl = useThree((s) => s.gl);
  const f = useRef(0);
  const dirty = useRef(true);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  }, [gl]);
  useEffect(() => {
    const sig = (s: ReturnType<typeof useOffice.getState>) =>
      shadowSignature(s.order.map((id) => s.agents[id]).filter(Boolean).map((a) => ({ seatIndex: a!.seatIndex, role: a!.role, clutter: clutterLevel(a!.toolCalls) })));
    let last = sig(useOffice.getState());
    const offOffice = useOffice.subscribe((s) => {
      const next = sig(s);
      if (next !== last) {
        last = next;
        dirty.current = true;
      }
    });
    const offLayout = useLayout.subscribe(() => {
      dirty.current = true;
    });
    return () => {
      offOffice();
      offLayout();
    };
  }, []);
  useFrame((state) => {
    updateFrustum(state.camera); // perf culling — har agent shundan foydalanadi
    const periodic = ++f.current % every === 0;
    if (dirty.current || periodic) {
      gl.shadowMap.needsUpdate = true;
      if (PERF_ENABLED) {
        // Faqat ?perf: nechta soya yangilanishi va nima sababdan (o'lchov uchun).
        const w = window as unknown as { __shadowUpdates?: Record<string, number> };
        const k = dirty.current ? "event" : "periodic";
        w.__shadowUpdates = { ...(w.__shadowUpdates ?? {}), [k]: (w.__shadowUpdates?.[k] ?? 0) + 1 };
      }
      dirty.current = false;
    }
  });
  return null;
}

// Fokus rejimi — tanlangan agent atrofi yorug', qolgani qorayadi. Yorug'lik
// BILAN emas, DOM qoplamasi bilan qilinadi: hech qanday material qayta
// kompilyatsiya qilinmaydi va sahna narxi o'zgarmaydi (radial gradient — tekin).
const _v = new THREE.Vector3();
function FocusSpot({ el }: { el: React.RefObject<HTMLDivElement | null> }) {
  const focus = useSettings((s) => s.focusMode);
  const selectedId = useOffice((s) => s.selectedId);
  const cameraMode = useOffice((s) => s.cameraMode);
  const size = useThree((s) => s.size);
  useFrame(({ camera }) => {
    const d = el.current;
    if (!d) return;
    const p = focus && cameraMode === "iso" && selectedId != null ? presenceOf(selectedId) : undefined;
    if (!p) {
      if (d.style.opacity !== "0") d.style.opacity = "0";
      return;
    }
    _v.set(p.x, 1.1, p.z).project(camera); // ko'krak balandligi
    const x = (_v.x * 0.5 + 0.5) * size.width;
    const y = (-_v.y * 0.5 + 0.5) * size.height;
    d.style.opacity = "1";
    d.style.background = `radial-gradient(circle at ${x.toFixed(0)}px ${y.toFixed(0)}px, rgba(0,0,0,0) 96px, rgba(0,0,0,0.66) 300px)`;
  });
  return null;
}

// Kamera kompozitsiyasi (S8-8): ofisni panel o'lchamiga sig'diradi — ochilganda va
// panel o'lchami o'zgarganda (yon panel / pastki panel / to'liq ekran). Foydalanuvchi
// kamerani o'zi qo'zg'atgach (aylantirish / zoom / surish) avtomatik sig'dirish
// to'xtaydi — uning tanlagan ko'rinishi o'lcham o'zgarsa ham saqlanadi.
// FPV'dan izometrikka qaytilganda kamera qayta yaratiladi → yana sig'diriladi.
function CameraFit() {
  const controls = useThree((s) => s.controls) as (THREE.EventDispatcher<{ start: object }> & { target: THREE.Vector3; minZoom: number; update(): void }) | null;
  const camera = useThree((s) => s.camera);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const auto = useRef(true);
  useEffect(() => {
    if (!controls) return;
    const stop = () => { auto.current = false; };
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [controls]);
  useLayoutEffect(() => {
    if (!controls || !(camera instanceof THREE.OrthographicCamera)) return;
    const fit = fitIsoView(width, height);
    // Eng kichik zoom: ofis to'liq ko'rinadigan darajadan biroz pastgacha
    // (tor panelda sig'dirish zoomi avvalgi qat'iy 12 dan kichik bo'ladi).
    controls.minZoom = Math.min(12, fit.zoom * 0.85);
    if (!auto.current) return;
    camera.zoom = fit.zoom;
    camera.position.set(...fit.position);
    camera.updateProjectionMatrix();
    controls.target.set(...fit.target);
    controls.update();
  }, [controls, camera, width, height]);
  // Surishda nishon bino ichida qoladi. OrbitControls o'z useFrame'ida (−1
  // ustuvorlik) yangilanadi; bu undan keyin ishlaydi. Nishon va kamera bir xil
  // siljitiladi — ko'rish burchagi o'zgarmaydi, faqat chegaradan o'tmaydi.
  // Avval nishon pol tekisligiga qaytariladi (ekran tekisligida surish uni
  // yuqoriga ko'taradi), keyin x/z chegaralanadi.
  const dir = useRef(new THREE.Vector3());
  useFrame(() => {
    if (!controls) return;
    dir.current.subVectors(controls.target, camera.position).normalize();
    const k = groundStep(controls.target.y, dir.current.y);
    if (k !== 0) {
      controls.target.addScaledVector(dir.current, k);
      camera.position.addScaledVector(dir.current, k);
    }
    const { dx, dz } = clampTargetDelta(controls.target.x, controls.target.z);
    if (dx === 0 && dz === 0) return;
    controls.target.x += dx;
    controls.target.z += dz;
    camera.position.x += dx;
    camera.position.z += dz;
  });
  return null;
}

// Kamera tanlangan agentni kuzatadi (sozlamada yoqilsa). OrbitControls nishonini
// silliq surib boramiz — foydalanuvchi aylantirish/masshtabni baribir boshqaradi.
function CameraFollow() {
  const controls = useThree((s) => s.controls) as { target: THREE.Vector3; update(): void } | null;
  const follow = useSettings((s) => s.followSelected);
  const selectedId = useOffice((s) => s.selectedId);
  useFrame((_, delta) => {
    if (!follow || selectedId == null || !controls) return;
    const p = presenceOf(selectedId); // jonli joylashuv (presence reyestri)
    if (!p) return;
    const k = 1 - Math.exp(-3 * Math.min(delta, 0.05));
    controls.target.x += (p.x - controls.target.x) * k;
    controls.target.z += (p.z - controls.target.z) * k;
    controls.update();
  });
  return null;
}

// Xarajat/token vaqt qatori — har 10s bir namuna (dashboard grafigi uchun) +
// har agentning JORIY absolyut jamini host'ga yuboramiz (TARIXga yozish uchun;
// host delta olib kunlik jamlanmaga qo'shadi). Sof ma'lumot: render ham, 3D ham yo'q.
// Qadalgan (pin) agentning yorlig'i + JORIY xarajatini host'ga yuboradi — u
// status-bar'da ko'rsatadi (panel yopiq bo'lsa ham kuzatiladi). Xarajat sentgacha
// yaxlitlanib kuzatiladi — har mayda o'zgarishda emas, ~sentda bir yuboriladi.
function PinReporter() {
  const pinnedId = useOffice((s) => s.pinnedId);
  const pinned = useOffice((s) => (s.pinnedId != null ? s.agents[s.pinnedId] : undefined));
  const label = pinned ? pinned.customName || pinned.folderName : null;
  const cost = pinned ? pinned.costUsd : 0;
  const cents = Math.round(cost * 100);
  useEffect(() => {
    send({ type: "pinnedAgent", label, cost });
  }, [pinnedId, label, cents, cost]);
  return null;
}

function CostSampler() {
  const sample = useOffice((s) => s.sample);
  const budgetNotified = useRef(false); // budjetdan oshdi xabari BIR marta (ticklar aro)
  useEffect(() => {
    const tick = () => {
      sample();
      const s = useOffice.getState();
      const now = Date.now();
      const stats = s.order
        .map((id) => s.agents[id])
        .filter(Boolean)
        .map((a) => ({
          id: a!.id,
          project: a!.folderName,
          cost: a!.costUsd,
          inTok: a!.inputTokens,
          outTok: a!.outputTokens,
          tools: a!.toolCalls,
          turns: a!.turns,
          ms: a!.activeMs + (a!.activeSince != null ? now - a!.activeSince : 0),
          model: a!.model,
        }));
      if (stats.length > 0) send({ type: "sessionStats", stats });
      // Budjetdan oshish — chegaradan O'TISHda bir marta host'ga xabar (u toast
      // ko'rsatadi, notifications sozlamasiga bo'ysunadi). FAQAT ogohlantirish.
      const spent = stats.reduce((sum, x) => sum + x.cost, 0);
      const limit = useSettings.getState().budgetUsd;
      const { fire, notified } = budgetCrossing(spent, limit, budgetNotified.current);
      budgetNotified.current = notified;
      if (fire) send({ type: "budgetAlert", spent, limit });
    };
    tick(); // darrov birinchi nuqta
    const t = setInterval(tick, 10000);
    return () => clearInterval(t);
  }, [sample]);
  return null;
}

// Debug/galereya rejimlari (o'zim tekshirish uchun)
const Q = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
const GALLERY = Q.has("gallery");

// Galereyada har rol ish joyida, turli tabiiy o'tirish pozasida (S8-7).
const GALLERY_POSES: Record<string, GalleryPose> = {
  research: { status: "thinking", caption: "o'ylayapti" },
  frontend: { status: "working", caption: "yozyapti" },
  backend: { status: "review", caption: "ekranni o'qiyapti" },
  qa: { status: "idle", idleStyle: 1, caption: "suyanib dam olyapti" },
  docs: { status: "idle", idleStyle: 2, caption: "telefonga qarayapti" },
  data: { status: "idle", idleStyle: 3, caption: "oyoqlarini chalishtirgan" },
};

function Gallery() {
  const roles = Object.entries(ROLE_PRESETS);
  return (
    <Canvas shadows="percentage" dpr={[1, 1.5]} camera={{ position: [0, 2.3, 7.4], fov: 44 }} gl={{ antialias: true, toneMapping: ACESFilmicToneMapping, outputColorSpace: SRGBColorSpace }}>
      <color attach="background" args={["#2a2f38"]} />
      <ambientLight intensity={0.85} />
      <directionalLight position={[3, 7, 5]} intensity={1.1} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={4} shadow-camera-bottom={-4} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[24, 10]} />
        <meshStandardMaterial color="#3a414d" roughness={1} />
      </mesh>
      {roles.map(([key, preset], i) => {
        const x = (i - (roles.length - 1) / 2) * 2.05;
        // Stol yonda, odam kameraga yarim yonboshlab o'tiradi — stol tanani to'smaydi,
        // yuz ham, poza ham ko'rinadi.
        const ry = Math.PI - 0.95;
        return <GalleryStation key={key} skin={preset} pose={GALLERY_POSES[key] ?? { status: "idle", caption: "" }} position={[x, 0, -0.4]} ry={ry} />;
      })}
      <OrbitControls target={[0, 0.75, 0]} enablePan={false} />
    </Canvas>
  );
}

export default function App() {
  useExtensionMessages();
  const order = useOffice((s) => s.order);
  const agents = useOffice((s) => s.agents);
  const select = useOffice((s) => s.select);
  const setMoving = useOffice((s) => s.setMoving);
  const cameraMode = useOffice((s) => s.cameraMode);
  const quality = useSettings((s) => s.quality);
  const autoTier = useAutoTier((s) => s.tier);
  const tier = quality === "auto" ? autoTier : quality;
  const lampsOn = useDaylight((s) => s.params.lamps);
  const textMode = useSettings((s) => s.textMode);
  const focusEl = useRef<HTMLDivElement>(null);

  // Collision: asosiy (SEAT_COUNT = 24, klasterlarda) stollar DOIM turadi (band
  // bo'lmasa ham) — shuning uchun ular doim to'siq. Overflow agentlarning
  // stollari esa faqat band bo'lganda qo'shiladi. (Nav grafi barcha asosiy
  // o'rindiqlar band holatda tekshirilgan.)
  const seatKey = order.map((id) => agents[id]?.seatIndex).join(",");
  // Stollarning statik ko'rinishi imzosi (StaticBatch qayta qurilishi uchun) —
  // soya imzosi bilan aynan bir xil holat (o'rindiq + rol + tartibsizlik).
  const deskSig = useOffice((s) =>
    shadowSignature(s.order.map((id) => s.agents[id]).filter(Boolean).map((a) => ({ seatIndex: a!.seatIndex, role: a!.role, clutter: clutterLevel(a!.toolCalls) }))),
  );
  useEffect(() => {
    const base = Array.from({ length: SEAT_COUNT }, (_, i) => i);
    const overflow = order
      .map((id) => agents[id]?.seatIndex)
      // Stolsiz (tik turuvchi, DESK_COUNT dan keyingi) agentlarda stol to'sig'i yo'q
      .filter((i): i is number => typeof i === "number" && i >= SEAT_COUNT && i < DESK_COUNT);
    setActiveSeats([...base, ...overflow]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seatKey]);

  // Joylashtirilgan mebel collision'i (personaj/kamera ular orqali o'tmasin).
  const placed = useLayout((s) => s.items);
  const dragging = useLayout((s) => s.draggingId);
  useEffect(() => {
    setPlacedRects(placed.map((it) => {
      const f = footprint(it.type, it.ry);
      return { x0: it.x - f.hx, x1: it.x + f.hx, z0: it.z - f.hz, z1: it.z + f.hz };
    }));
  }, [placed]);

  if (GALLERY) return <Gallery />;

  // Matn rejimi (a11y): 3D UMUMAN chizilmaydi — ekran o'quvchi uchun WebGL tuvali
  // mazmunsiz, GPU'ni behuda ishlatishning ham hojati yo'q.
  if (textMode) {
    return (
      <div style={{ position: "relative", width: "100%", height: "100%", background: "#0d1117" }}>
        <TextOffice />
        <CostSampler />
        <PinReporter />
        <Hud />
      </div>
    );
  }

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <Canvas
        data-scene="" // FirstPersonView sichqonchani faqat shu ichidagi canvas bosilganda qulflaydi
        // "percentage" = PCFShadowMap. `shadows` (true) R3F'da PCFSoftShadowMap
        // beradi — three 0.185 uni eskirgan deb PCF'ga almashtiradi va har
        // Canvas qayta konfiguratsiyasida (App re-render) tur farqi tufayli
        // shadowMap.needsUpdate=true bo'lib, butun sahna soya o'tishida qayta
        // chizilardi (+ konsolda ogohlantirish). Ko'rinish o'zgarmaydi.
        shadows="percentage"
        dpr={dprFor(tier)}
        // preserveDrawingBuffer — 📸 surat olish uchun shart (aks holda toDataURL
        // bo'sh kadr qaytaradi). Narxi kichik: bufer freym oxirida tozalanmaydi.
        gl={{ antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance", toneMapping: ACESFilmicToneMapping, outputColorSpace: SRGBColorSpace }}
        onPointerMissed={() => { select(null); setMoving(null); }}
      >
        {quality === "auto" && <AutoQuality />}
        <ShadowUpdater every={shadowEvery(tier)} />
        <PauseWhenHidden />
        {/* S9-3: tungi porlash — faqat High sifatda va lampalar yonganda */}
        {tier === "high" && lampsOn && <NightBloom />}
        {/* Fon rangi Room ichidagi Daylight'da (kun/tun sikli) */}
        {cameraMode === "iso" ? (
          <>
            <OrthographicCamera makeDefault position={[34, 27, 34]} zoom={20} near={-300} far={800} />
            <OrbitControls makeDefault enabled={!dragging} target={[0, 0.8, 0]} enablePan minZoom={12} maxZoom={70} maxPolarAngle={Math.PI * 0.44} minPolarAngle={Math.PI * 0.18} />
            <CameraFit />
            <CameraFollow />
            <FocusSpot el={focusEl} />
          </>
        ) : (
          <FirstPersonView />
        )}

        <Room mode={cameraMode} />
        <OfficeDecor />
        <PlacedFurniture />
        <SeatMarkers />
        {/* Asosiy stollar (SEAT_COUNT) DOIM turadi (band bo'lsa yonadi, bo'sh bo'lsa
            o'chiq) — ofis haqiqiy ofisdek to'la ko'rinadi, agent mebel emas,
            ODAM bo'lib "ishga keladi". */}
        {/* Stollar statik qismi birlashtiriladi (draw call). Stol ko'rinishi faqat
            band/bo'shlik, rol buyumi va tartibsizlik darajasiga bog'liq (deskSig) —
            shu o'zgarganda qayta quriladi. Monitor ekrani (tekstura) va porlash
            (MeshBasic) avtomatik chetda qoladi — holat rangi jonli. */}
        <StaticBatch deps={[deskSig]}>
          {Array.from({ length: SEAT_COUNT }, (_, i) => {
            const occ = order.map((id) => agents[id]).find((a) => a && a.seatIndex === i);
            return <Workstation key={`seat-${i}`} seatIndex={i} agent={occ} />;
          })}
          {/* Overflow agentlar (SEAT_COUNT … DESK_COUNT−1) — o'z stollari bilan (band bo'lganda).
              Undan keyingilar stolsiz — hamkorlik zonasida tik turadi (S8-6). */}
          {order.map((id) => agents[id]).filter((a) => a && a.seatIndex >= SEAT_COUNT && a.seatIndex < DESK_COUNT).map((a) => (
            <Workstation key={`ov-${a!.id}`} seatIndex={a!.seatIndex} agent={a!} />
          ))}
        </StaticBatch>
        {order.map((id) => {
          const a = agents[id];
          return a ? <AgentAvatar key={`av-${id}`} agent={a} /> : null;
        })}
        {/* Fayl to'qnashuvi — bir faylni bir nechta agent tahrirlasa, ularni
            poldan bog'lab ko'rsatamiz (izometrikda o'qiladi). */}
        {cameraMode === "iso" && <ConflictLinks />}
        {/* Yorliq/emotsiya ko'rinishi — masofa + ustma-ust tushish (S8-6) */}
        <LabelDeclutter />
        {PERF_ENABLED && <PerfProbe />}
      </Canvas>
      {/* Fokus qoplamasi — FocusSpot uni har freym yangilaydi (React render'siz).
          DOM tartibi muhim: Canvas'dan KEYIN (sahnani qoraytiradi), HUD'dan OLDIN
          (boshqaruv elementlari qorayib qolmaydi). */}
      <div ref={focusEl} style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0, transition: "opacity 220ms ease" }} />
      <CostSampler />
      <PinReporter />
      <Hud />
      {PERF_ENABLED && <PerfOverlay />}
    </div>
  );
}
