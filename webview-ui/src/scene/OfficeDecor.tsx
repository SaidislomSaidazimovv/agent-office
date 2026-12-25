import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { JSX } from "react";
import * as THREE from "three";
import { buildInsights } from "../insights";
import { useLayout } from "../layoutStore";
import { fmtCost } from "../pricing";
import { useSettings } from "../settings";
import { type AgentView, useOffice } from "../store";
import { useDaylight } from "./daylight";
import { ContactShade, type ShadeSet } from "./contactShade";
import { type Key, translate, useLang } from "../i18n";
import { baseboardBoxes, isoSignPlacements, SIGN, signPlacements, thresholdBoxes } from "./architecture";
import { BUILDING, CLUSTERS, type DecorItem, doorLeaf, DESK_W, furnitureShadeRects, type DeskCluster, DISTRICT, type FurnitureItem, ISO_WALL_H, isoCutHides, OPEN_FURNITURE, type PerimSide, perimeterOpenCoord, perimeterSide, WALL_HUNG, PERIM_VIS_HALF, ROOM_DECOR, ROOM_FURNITURE, ROOM_LINE, type RoomDef, ROOMS, roomZ, WALL_VIS_HALF, wallRects } from "./officeLayout";
import { LightPools, type Pool } from "./lightPools";
import { StaticBatch } from "./StaticBatch";
import { FLOOR_TEX_SIZE, type FloorKind, floorGeometry, floorTexture } from "./textures";
import { plantLeavesInner, plantLeavesOuter, plantPot } from "./plantGeometry";
import { cone, cyl, FABRIC_ROUGH, METAL_ROUGH, METALNESS, rbox, sphere, stdMat, UNIT_BOX, WOOD_ROUGH } from "./resources";
import { visiblePoint } from "./visibility";

// ── Katta ko'p-xonali ofis (server/xojatxona/kutubxona/shisha) ──
// Hammasi qutı/silindr/konus — yengil. Xona: x[-23,23], z[-16,16].

type V3 = [number, number, number];
const M = (color: string, rough = 0.9) => <meshStandardMaterial color={color} roughness={rough} />;
// Metall/chrome (zamonaviy oyoq-ramkalar uchun)
const MM = (color: string, rough = METAL_ROUGH, metal = METALNESS) => <meshStandardMaterial color={color} roughness={rough} metalness={metal} />;
const WALL_H = 2.6;
const WALL_T = WALL_VIS_HALF * 2; // chizilgan ichki devor qalinligi (officeLayout)
// ── Zamonaviy palitra ──
const WALL_C = "#e6e3dd"; // toza och kul-oq devor
const DOORW = "#3a3f47"; // matte charcoal eshik
const FRAME = "#2a2e35"; // qora ramka
const STEEL = "#8b929c"; // chrome/po'lat oyoq
const DESKTOP = "#f2efe9"; // oq stol usti
const ACCENT = "#4c8bf5"; // ko'k aksent

// Barcha qutilar — BITTA birlik geometriya (scale bilan) + KESHLANGAN material.
// `r` (S9-4) — qirralari yumaloq (o'lchami bo'yicha keshlangan geometriya):
// ko'zga tashlanadigan mebel tanasi va ustlari uchun; mayda detallar oddiy quti.
function Box({ p, s, c, rough = 0.9, metal = 0, r }: { p: V3; s: V3; c: string; rough?: number; metal?: number; r?: number }) {
  if (r) return <mesh position={p} geometry={rbox(s[0], s[1], s[2], r)} material={stdMat(c, { roughness: rough, metalness: metal })} castShadow receiveShadow />;
  return <mesh position={p} scale={s} geometry={UNIT_BOX} material={stdMat(c, { roughness: rough, metalness: metal })} castShadow receiveShadow />;
}

// Xona poli — protsedural naqsh (S8-3) × xona rangi. UV dunyo koordinatasida
// (floorGeometry): bir xil naqshli pollar StaticBatch'da bitta mesh'ga birlashadi.
const SURFACE_ROUGH: Record<FloorKind, number> = { carpet: 1, wood: 0.6, tile: 0.4, concrete: 0.75 };
function Floor({ x0, x1, z0, z1, c, kind, scale = 1 }: { x0: number; x1: number; z0: number; z1: number; c: string; kind: FloorKind; scale?: number }) {
  const geo = useMemo(() => floorGeometry(x0, x1, z0, z1, FLOOR_TEX_SIZE[kind] * scale), [x0, x1, z0, z1, kind, scale]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh position={[0, 0.02, 0]} geometry={geo} receiveShadow>
      <meshStandardMaterial color={c} roughness={SURFACE_ROUGH[kind]} map={floorTexture(kind)} />
    </mesh>
  );
}

// Dekorativ gilam — poldan ozgina baland (z-fight yo'q), ikki qatlamli (chegara
// + ichki rang). Yassi, shu bois agentlar ustidan bemalol yuradi (collision yo'q).
function Rug({ p, w, d, c = "#9c4a38", accent = "#c1735c" }: { p: V3; w: number; d: number; c?: string; accent?: string }) {
  return (
    <group position={[p[0], 0.028, p[2]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[w, d]} />{M(c, 1)}</mesh>
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[w - 0.45, d - 0.45]} />{M(accent, 1)}</mesh>
    </group>
  );
}

// Devor (X bo'ylab) — eshik + ramka + tavaqa.
// Eshik HAR DOIM markaziy yo'lak (tashqi) tomonga ochiladi — tavaqa geometriyasi
// ofis rejasidan (doorLeaf): yuqori xonalar (z<0) +z ga, pastki xonalar −z ga.
// `cut` (iso): devor ISO_WALL_H gacha past, eshik tavaqasi va to'sin yo'q —
// xona ichi ko'rinadi. FPV'da to'liq balandlik va eshik.
function WallX({ room, cut }: { room: RoomDef; cut: boolean }) {
  const { front: z } = roomZ(room);
  const { x0, x1, doorW: door } = room;
  const cx = room.doorX;
  const segL = Math.max(0.01, cx - door / 2 - x0);
  const segR = Math.max(0.01, x1 - (cx + door / 2));
  const wc = useLayout((s) => s.wallColor) ?? WALL_C; // mavzu devor rangi
  const leaf = doorLeaf(room);
  const swing = leaf.swing;
  const W = leaf.w; // tavaqa eni — teshik eniga mos (deyarli to'ldiradi)
  const openH = WALL_H - 0.3; // teshik balandligi (pol → lintel)
  if (cut) {
    const h = ISO_WALL_H;
    return (
      <group>
        <Box p={[cx - (door / 2 + segL / 2), h / 2, z]} s={[segL, h, WALL_T]} c={wc} />
        <Box p={[cx + (door / 2 + segR / 2), h / 2, z]} s={[segR, h, WALL_T]} c={wc} />
        <Box p={[cx - door / 2, h / 2, z]} s={[0.1, h, WALL_T + 0.06]} c={FRAME} />
        <Box p={[cx + door / 2, h / 2, z]} s={[0.1, h, WALL_T + 0.06]} c={FRAME} />
      </group>
    );
  }
  return (
    <group>
      <Box p={[cx - (door / 2 + segL / 2), WALL_H / 2, z]} s={[segL, WALL_H, WALL_T]} c={wc} />
      <Box p={[cx + (door / 2 + segR / 2), WALL_H / 2, z]} s={[segR, WALL_H, WALL_T]} c={wc} />
      <Box p={[cx, WALL_H - 0.15, z]} s={[door, 0.3, WALL_T]} c={wc} />
      <Box p={[cx - door / 2, openH / 2, z]} s={[0.1, openH, WALL_T + 0.06]} c={FRAME} />
      <Box p={[cx + door / 2, openH / 2, z]} s={[0.1, openH, WALL_T + 0.06]} c={FRAME} />
      {/* Rom tepasi (S8-4) — ilgari faqat yon romlar bor edi, tepada devor rangi turardi */}
      <Box p={[cx, openH + 0.05, z]} s={[door + 0.1, 0.1, WALL_T + 0.06]} c={FRAME} />
      {/* Tavaqa deyarli tekis ochiladi (devorga taqaladi) — yo'lakka chiqib
          turmaydi, agent undan "arvohdek" o'tmaydi. Yo'lak tomon 0.1 siljigan
          (devor bilan z-fight bo'lmasin). */}
      <group position={[leaf.hx, openH / 2, leaf.hz]} rotation={[0, leaf.ry, 0]}>
        <mesh position={[W / 2, 0, 0]} castShadow>
          <boxGeometry args={[W, openH - 0.04, 0.05]} />
          <meshStandardMaterial color={DOORW} roughness={0.5} metalness={0.2} />
        </mesh>
        {/* shisha chizig'i */}
        <mesh position={[W / 2, 0.1, 0.02 * swing]}>
          <boxGeometry args={[door * 0.16, WALL_H - 0.9, 0.04]} />
          <meshStandardMaterial color="#bfe0ff" transparent opacity={0.35} roughness={0.1} metalness={0.1} />
        </mesh>
        {/* zamonaviy uzun tutqich (erkin chetda) */}
        <mesh position={[W - 0.12, -0.05, 0.05 * swing]}>
          <boxGeometry args={[0.04, 0.4, 0.04]} />
          {MM("#c8ccd2")}
        </mesh>
      </group>
    </group>
  );
}

// Bo'luvchi devor (X qat'iy, eshiksiz)
function DividerZ({ x, z0, z1, cut }: { x: number; z0: number; z1: number; cut: boolean }) {
  const wc = useLayout((s) => s.wallColor) ?? WALL_C;
  const h = cut ? ISO_WALL_H : WALL_H;
  return <Box p={[x, h / 2, (z0 + z1) / 2]} s={[WALL_T, h, z1 - z0]} c={wc} />;
}

// Shisha devor (X bo'ylab, eshik teshigi bilan)
// Matli (frosted) xavfsizlik chizig'i balandligi — real ofislarda shisha devorda
// ko'z darajasida majburiy (odam shishaga urilib ketmasin).
const FROST_Y = 1.15;
// `full` — devor bo'lagi (pastki rels + matli chiziq); false — eshik ustidagi
// kichik shisha (transom), unga ikkalasi ham kerak emas.
function GlassPanel({ p, s, full = true }: { p: V3; s: V3; full?: boolean }) {
  // Vertikal profillar — shisha bo'laklari ≤1.5 m (haqiqiy shisha devor kabi)
  const panes = Math.max(1, Math.ceil(s[0] / 1.5));
  const mullions = Array.from({ length: panes - 1 }, (_, i) => -s[0] / 2 + (s[0] / panes) * (i + 1));
  return (
    <group position={p}>
      <mesh>
        <boxGeometry args={s} />
        <meshStandardMaterial color="#bfe0ff" transparent opacity={0.16} roughness={0.08} metalness={0.1} />
      </mesh>
      <Box p={[0, s[1] / 2 - 0.03, 0]} s={[s[0] + 0.02, 0.06, s[2] + 0.02]} c={FRAME} />
      {mullions.map((x) => <Box key={x} p={[x, 0, 0]} s={[0.04, s[1], s[2] + 0.02]} c={FRAME} />)}
      {full && (
        <>
          {/* Pastki rels (plintus o'rnida) */}
          <Box p={[0, -s[1] / 2 + 0.04, 0]} s={[s[0] + 0.02, 0.08, s[2] + 0.02]} c={FRAME} />
          {/* Matli chiziq — shaffof emas (statik birlashmaga qo'shiladi) */}
          <Box p={[0, FROST_Y - p[1], 0]} s={[s[0], 0.07, s[2] + 0.01]} c="#e4e9ed" rough={0.7} />
        </>
      )}
    </group>
  );
}
function GlassWallX({ room, cut }: { room: RoomDef; cut: boolean }) {
  const { front: z } = roomZ(room);
  const { x0, x1, doorW: door } = room;
  const cx = room.doorX;
  const segL = Math.max(0.01, cx - door / 2 - x0);
  const segR = Math.max(0.01, x1 - (cx + door / 2));
  const openH = WALL_H - 0.3;
  const leaf = doorLeaf(room); // WallX bilan bir xil (yo'lakka ochiladi)
  const swing = leaf.swing;
  const W = leaf.w;
  if (cut) {
    const h = ISO_WALL_H;
    return (
      <group>
        <GlassPanel p={[cx - (door / 2 + segL / 2), h / 2, z]} s={[segL, h, 0.08]} />
        <GlassPanel p={[cx + (door / 2 + segR / 2), h / 2, z]} s={[segR, h, 0.08]} />
        <Box p={[cx - door / 2, h / 2, z]} s={[0.1, h, 0.14]} c={FRAME} />
        <Box p={[cx + door / 2, h / 2, z]} s={[0.1, h, 0.14]} c={FRAME} />
      </group>
    );
  }
  return (
    <group>
      <GlassPanel p={[cx - (door / 2 + segL / 2), WALL_H / 2, z]} s={[segL, WALL_H, 0.08]} />
      <GlassPanel p={[cx + (door / 2 + segR / 2), WALL_H / 2, z]} s={[segR, WALL_H, 0.08]} />
      <Box p={[cx - door / 2, openH / 2, z]} s={[0.1, openH, 0.14]} c={FRAME} />
      <Box p={[cx + door / 2, openH / 2, z]} s={[0.1, openH, 0.14]} c={FRAME} />
      {/* Eshik ustidagi shisha (transom) va rom tepasi */}
      <GlassPanel p={[cx, openH + 0.15, z]} s={[door, 0.3, 0.08]} full={false} />
      <Box p={[cx, openH + 0.03, z]} s={[door + 0.1, 0.06, 0.14]} c={FRAME} />
      {/* Oynali eshik tavaqasi (S8-4) — ingichka rom + shisha, deyarli tekis ochilgan */}
      <group position={[leaf.hx, openH / 2, leaf.hz]} rotation={[0, leaf.ry, 0]}>
        <mesh position={[W / 2, 0, 0]}>
          <boxGeometry args={[W - 0.08, openH - 0.12, 0.02]} />
          <meshStandardMaterial color="#bfe0ff" transparent opacity={0.18} roughness={0.08} metalness={0.1} />
        </mesh>
        <Box p={[0.03, 0, 0]} s={[0.06, openH - 0.04, 0.05]} c={FRAME} />
        <Box p={[W - 0.03, 0, 0]} s={[0.06, openH - 0.04, 0.05]} c={FRAME} />
        <Box p={[W / 2, (openH - 0.04) / 2 - 0.03, 0]} s={[W, 0.06, 0.05]} c={FRAME} />
        <Box p={[W / 2, -(openH - 0.04) / 2 + 0.05, 0]} s={[W, 0.1, 0.05]} c={FRAME} />
        <Box p={[W / 2, FROST_Y - openH / 2, 0]} s={[W - 0.12, 0.07, 0.03]} c="#e4e9ed" rough={0.7} />
        <Box p={[W - 0.14, -0.05, 0.05 * swing]} s={[0.04, 0.4, 0.04]} c="#c8ccd2" rough={0.35} />
      </group>
    </group>
  );
}

// Akustik reykali devor (S8-4) — to'q namatli taglik ustida ingichka vertikal
// yog'och reykalar, bo'luvchi devorning +x yuzida (iso kameraga qaragan tomon).
// (Birinchi urinish — 3×2 kvadrat panellar oraliq bilan — DERAZAga o'xshab qoldi;
// derazalar rad etilgan.) Shaffof emas — statik birlashmaga tushadi.
const SLAT_W = 2.0; // taglik eni (z bo'ylab)
const SLAT_H = 1.8; // balandligi
function AcousticPanels({ x, zc, felt, wood }: { x: number; zc: number; felt: string; wood: string }) {
  const face = x + WALL_T / 2; // devor yuzi
  const yc = 0.35 + SLAT_H / 2;
  const n = 14;
  const step = SLAT_W / n;
  return (
    <group>
      <Box p={[face + 0.01, yc, zc]} s={[0.02, SLAT_H, SLAT_W]} c={felt} rough={1} />
      {Array.from({ length: n }, (_, i) => (
        <Box key={i} p={[face + 0.035, yc, zc - SLAT_W / 2 + step * (i + 0.5)]} s={[0.03, SLAT_H, 0.05]} c={wood} rough={0.7} />
      ))}
    </group>
  );
}

// ── Jihozlar ──
// `still` — tebranmaydi: barglar statik birlashmaga tushadi (o'simlik guruhlarida —
// har tebranadigan o'simlik 6 ta alohida draw call).
export function Plant({ p, scale = 1, still = false }: { p: V3; scale?: number; still?: boolean }) {
  const leaves = useRef<THREE.Group>(null);
  const ph = useMemo(() => Math.random() * Math.PI * 2, []); // har o'simlik boshqa fazada
  // Yumshoq shamol tebranishi — barglar tuvak ustidan (y=0.4) chayqaladi.
  useFrame((state) => {
    const g = leaves.current;
    if (!g || still) return;
    // Kamaytirilgan harakat — barglar tik turadi (bir marta nolga qaytariladi).
    if (useSettings.getState().reducedMotion) {
      if (g.rotation.z !== 0 || g.rotation.x !== 0) { g.rotation.z = 0; g.rotation.x = 0; }
      return;
    }
    if (!visiblePoint(p[0], 0.6, p[2])) return; // ekrandan tashqari — tebranishni o'tkazamiz
    const t = state.clock.elapsedTime;
    g.rotation.z = Math.sin(t * 1.1 + ph) * 0.05;
    g.rotation.x = Math.cos(t * 0.85 + ph) * 0.04;
  });
  // Har o'simlik barglari boshqa tomonga burilgan (joyidan — har safar bir xil)
  const turn = (((p[0] * 7.31 + p[2] * 3.17) % 6.283) + 6.283) % 6.283;
  return (
    <group position={p} scale={scale}>
      {/* S9-4: profilli tuvak + tuproq; barglar — egilgan tasmalar, 2 mesh (ilgari 6 konus) */}
      <mesh geometry={plantPot()} material={stdMat("#b5643c", { roughness: 0.85 })} castShadow receiveShadow />
      <mesh position={[0, 0.375, 0]} geometry={cyl(0.195, 0.195, 0.01, 14)} material={stdMat("#3b2a1e", { roughness: 1 })} />
      <group ref={leaves} position={[0, 0.38, 0]} rotation={[0, turn, 0]} userData={still ? undefined : { noBatch: true }}>
        <mesh geometry={plantLeavesOuter()} material={stdMat("#3c7444", { roughness: 0.8 })} castShadow />
        <mesh geometry={plantLeavesInner()} material={stdMat("#579a5e", { roughness: 0.8 })} castShadow />
      </group>
    </group>
  );
}
export function Sofa({ p, ry = 0, c = "#3d4756" }: { p: V3; ry?: number; c?: string }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      {/* pastki blok + yumshoq yostiqlar */}
      <Box p={[0, 0.22, 0]} s={[2.2, 0.24, 0.9]} r={0.03} c={c} rough={FABRIC_ROUGH} />
      <Box p={[-0.55, 0.4, 0.05]} s={[1.0, 0.16, 0.78]} r={0.06} c={c} rough={FABRIC_ROUGH} />
      <Box p={[0.55, 0.4, 0.05]} s={[1.0, 0.16, 0.78]} r={0.06} c={c} rough={FABRIC_ROUGH} />
      {/* suyanchiq: past ramka + ikki yostiq, orqaga qiya (S9-4) */}
      <Box p={[0, 0.5, -0.37]} s={[2.2, 0.32, 0.16]} r={0.04} c={c} rough={FABRIC_ROUGH} />
      {[-0.53, 0.53].map((x) => (
        <group key={x} position={[x, 0.46, -0.31]} rotation={[-0.18, 0, 0]}>
          <Box p={[0, 0.2, 0]} s={[0.98, 0.4, 0.16]} r={0.06} c={c} rough={FABRIC_ROUGH} />
        </group>
      ))}
      <Box p={[-1.05, 0.42, 0]} s={[0.16, 0.44, 0.9]} r={0.05} c={c} rough={FABRIC_ROUGH} />
      <Box p={[1.05, 0.42, 0]} s={[0.16, 0.44, 0.9]} r={0.05} c={c} rough={FABRIC_ROUGH} />
      {/* nozik chrome oyoqlar */}
      {[[-0.95, -0.35], [0.95, -0.35], [-0.95, 0.35], [0.95, 0.35]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.06, z]}><cylinderGeometry args={[0.03, 0.03, 0.12, 8]} />{MM(STEEL)}</mesh>
      ))}
    </group>
  );
}
export function CoffeeTable({ p }: { p: V3 }) {
  return (
    <group position={p}>
      {/* shisha usti + chrome ramka */}
      <mesh position={[0, 0.38, 0]}><boxGeometry args={[1.1, 0.04, 0.6]} /><meshStandardMaterial color="#cfeaff" transparent opacity={0.4} roughness={0.05} metalness={0.2} /></mesh>
      <Box p={[0, 0.2, 0]} s={[0.95, 0.03, 0.45]} c="#e8e6e0" />
      {[[-0.48, -0.23], [0.48, -0.23], [-0.48, 0.23], [0.48, 0.23]].map(([x, z], i) => <mesh key={i} position={[x, 0.19, z]}><cylinderGeometry args={[0.025, 0.025, 0.38, 8]} />{MM(STEEL)}</mesh>)}
    </group>
  );
}
export function MeetingTable({ p, r = 1.1 }: { p: V3; r?: number }) {
  return (
    <group position={p}>
      {/* oq yaltiroq usti + chrome ustun-oyoq */}
      <mesh position={[0, 0.72, 0]} castShadow><cylinderGeometry args={[r, r, 0.07, 28]} /><meshStandardMaterial color={DESKTOP} roughness={0.3} metalness={0.1} /></mesh>
      <mesh position={[0, 0.68, 0]}><cylinderGeometry args={[r - 0.04, r - 0.04, 0.02, 28]} />{M(ACCENT, 0.5)}</mesh>
      <mesh position={[0, 0.35, 0]} castShadow><cylinderGeometry args={[0.09, 0.09, 0.68, 12]} />{MM("#6a7078")}</mesh>
      <mesh position={[0, 0.03, 0]}><cylinderGeometry args={[0.42, 0.42, 0.05, 20]} />{MM("#5a6068")}</mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        // Stul stol markaziga QARASHI kerak (ModChair +z ga qaraydi) → -a - π/2.
        return <group key={i} position={[Math.cos(a) * (r + 0.4), 0, Math.sin(a) * (r + 0.4)]} rotation={[0, -a - Math.PI / 2, 0]}><ModChair /></group>;
      })}
    </group>
  );
}
// Zamonaviy ergonomik stul (oq qobiq + chrome oyoq)
function ModChair({ c = "#2c313a" }: { c?: string }) {
  return (
    <group>
      <Box p={[0, 0.44, 0]} s={[0.44, 0.07, 0.44]} r={0.03} c={c} rough={FABRIC_ROUGH} />
      {/* suyanchiq orqaga biroz qiya (S9-4) */}
      <group position={[0, 0.47, -0.18]} rotation={[-0.12, 0, 0]}>
        <Box p={[0, 0.23, 0]} s={[0.44, 0.46, 0.06]} r={0.03} c={c} rough={FABRIC_ROUGH} />
      </group>
      <mesh position={[0, 0.22, 0]}><cylinderGeometry args={[0.03, 0.03, 0.4, 8]} />{MM(STEEL)}</mesh>
      {[0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.2]}><boxGeometry args={[0.2, 0.04, 0.05]} />{MM("#4a4f57")}</mesh>; })}
    </group>
  );
}
export function Bookshelf({ p, ry = 0 }: { p: V3; ry?: number }) {
  const books = useMemo(() => {
    const cols = ["#c0392b", "#2980b9", "#27ae60", "#e67e22", "#8e44ad", "#16a085", "#c99a2e"];
    const rows: JSX.Element[] = [];
    for (let shelf = 0; shelf < 4; shelf++) {
      let x = -0.5;
      let k = 0;
      while (x < 0.5) {
        const w = 0.05 + ((shelf * 7 + k) % 4) * 0.02;
        const h = 0.28 + ((shelf * 3 + k) % 3) * 0.05;
        rows.push(<Box key={`${shelf}-${k}`} p={[x + w / 2, 0.42 + shelf * 0.55 + h / 2, 0.02]} s={[w, h, 0.22]} c={cols[(shelf * 5 + k) % cols.length]} rough={0.7} />);
        x += w + 0.012;
        k++;
      }
    }
    return rows;
  }, []);
  return (
    <group position={p} rotation={[0, ry, 0]}>
      {/* Korpus — panellardan, OLD TOMONI OCHIQ. Ilgari yaxlit quti edi: uning
          oq old yuzi (z +0.175) kitoblar va taxtalarni to'liq yopib qo'yardi —
          javonlar oq taxta bo'lib ko'rinardi. */}
      <Box p={[0, 1.3, -0.16]} s={[1.2, 2.6, 0.03]} c="#dfdcd4" rough={0.6} />
      {[-0.585, 0.585].map((x) => <Box key={x} p={[x, 1.3, 0]} s={[0.03, 2.6, 0.35]} c="#dfdcd4" rough={0.6} />)}
      <Box p={[0, 2.585, 0]} s={[1.2, 0.03, 0.35]} c="#dfdcd4" rough={0.6} />
      <Box p={[0, 0.06, 0]} s={[1.2, 0.12, 0.35]} c="#dfdcd4" rough={0.6} />
      {/* to'q ichki orqa fon */}
      <Box p={[0, 1.3, -0.135]} s={[1.14, 2.5, 0.02]} c="#33373e" />
      {/* javon taxtalari */}
      {[0.4, 0.95, 1.5, 2.05].map((y) => <Box key={y} p={[0, y, 0.03]} s={[1.1, 0.03, 0.28]} c="#c8c5bd" />)}
      {books}
    </group>
  );
}
// `part` (S9-2): devorga osilgan qismi bor buyumlar ikkiga bo'linadi — "floor"
// (poldagi qismi, umumiy birlashmada) va "wall" (devordagi qismi, devor tomoni
// guruhida: devor shaffof bo'lsa yashiriladi). undefined — hammasi birga.
type Part = "floor" | "wall" | undefined;
function Kitchen({ p, ry = 0, part }: { p: V3; ry?: number; part?: Part }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      {part !== "wall" && <>
      {/* matte kabinetlar + qora granit usti */}
      <Box p={[0, 0.45, 0]} s={[5, 0.9, 0.7]} r={0.015} c="#e8e6e0" rough={0.5} />
      {[-2, -1, 0, 1, 2].map((x) => <Box key={x} p={[x, 0.45, 0.36]} s={[0.02, 0.86, 0.02]} c="#b8b5ad" />)}
      <Box p={[0, 0.92, 0]} s={[5.05, 0.07, 0.75]} r={0.02} c="#20242b" rough={0.3} />
      <mesh position={[-1.6, 0.94, 0]}><boxGeometry args={[0.7, 0.03, 0.5]} />{MM("#7a8290", 0.2)}</mesh>
      {/* jomkalik kran */}
      <mesh position={[-1.6, 1.1, -0.1]}><cylinderGeometry args={[0.02, 0.02, 0.3, 8]} />{MM("#c8ccd2")}</mesh>
      {/* baland shkaf + aksent */}
      <Box p={[2.9, 0.95, 0]} s={[0.75, 1.9, 0.7]} r={0.02} c="#eceae4" rough={0.5} />
      <Box p={[2.9, 0.95, 0.36]} s={[0.5, 0.02, 0.02]} c={ACCENT} />
      </>}
      {part !== "floor" && <>
      {/* NEON yozuv — "retro diner" districtining imzosi. Faqat emissive
          (pointLight EMAS) → perf narxi nol, lekin kechasi kuchli porlaydi. */}
      <mesh position={[0, 1.78, -0.3]}><boxGeometry args={[2.1, 0.54, 0.06]} /><meshStandardMaterial color="#191216" roughness={0.5} /></mesh>
      <mesh position={[0, 1.78, -0.26]}><boxGeometry args={[1.78, 0.24, 0.03]} /><meshStandardMaterial color="#ff4d8d" emissive="#ff4d8d" emissiveIntensity={2.8} toneMapped={false} /></mesh>
      </>}
    </group>
  );
}
// Boardroom prezentatsiya ekrani (avval oddiy oq doska edi) — "majlis"
// districtining imzosi. Emissive displey: qorong'i shifer-ko'k polda porlaydi.
function Whiteboard({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 1.4, 0]} s={[1.95, 1.12, 0.07]} c="#161a20" rough={0.4} />
      {/* Endi JONLI statistika taxtasi (kameraga qaraydi — asosiy displey). */}
      <group position={[0, 1.4, 0.05]}><StatsBoard size={[1.74, 0.92]} /></group>
    </group>
  );
}
export function EmptyDesk({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      {/* oq usti + qora aksent qirra */}
      <Box p={[0, 0.72, 0]} s={[1.4, 0.06, 0.75]} r={0.015} c={DESKTOP} rough={0.4} />
      <Box p={[0, 0.68, 0]} s={[1.42, 0.03, 0.77]} c="#2a2e35" />
      {/* nozik chrome A-oyoqlar */}
      {[-0.6, 0.6].map((x) => <mesh key={x} position={[x, 0.34, 0]}><boxGeometry args={[0.05, 0.68, 0.64]} />{MM("#4a4f57")}</mesh>)}
      {/* ingichka slim monitor + stend */}
      <Box p={[0, 1.04, -0.22]} s={[0.66, 0.4, 0.03]} c="#12151a" rough={0.3} />
      <mesh position={[0, 1.04, -0.2]}><planeGeometry args={[0.6, 0.34]} /><meshBasicMaterial color="#1c3350" /></mesh>
      <Box p={[0, 0.82, -0.22]} s={[0.05, 0.2, 0.05]} c="#3a3f47" />
      <Box p={[0, 0.76, -0.22]} s={[0.24, 0.02, 0.14]} c="#2a2e35" />
      {/* klaviatura */}
      <Box p={[0, 0.76, 0.12]} s={[0.44, 0.02, 0.15]} c="#e2e2e0" />
      {/* stul stolga (monitorga, -z) qarasin */}
      <ModChairAt p={[0, 0, 0.58]} ry={Math.PI} />
    </group>
  );
}
function ModChairAt({ p, ry = 0 }: { p: V3; ry?: number }) {
  return <group position={p} rotation={[0, ry, 0]}><ModChair /></group>;
}
export function Painting({ p, ry = 0, c }: { p: V3; ry?: number; c: string }) {
  return <group position={p} rotation={[0, ry, 0]}><Box p={[0, 0, 0]} s={[1.1, 0.8, 0.06]} c="#3a2e22" rough={0.6} /><mesh position={[0, 0, 0.04]}><planeGeometry args={[0.9, 0.6]} /><meshBasicMaterial color={c} /></mesh></group>;
}
// Devor soati — yuzi +z (Painting kabi), ry bilan devorga buriladi. Strelkalar
// HAQIQIY joriy vaqtni ko'rsatadi va jonli yuradi (useFrame — React re-render
// yo'q). Avval qotib turardi (statik 10:10 — "soxta") — endi tirik.
export function WallClock({ p, ry = 0 }: { p: V3; ry?: number }) {
  const hourRef = useRef<THREE.Group>(null);
  const minRef = useRef<THREE.Group>(null);
  useFrame(() => {
    const d = new Date();
    const min = d.getMinutes() + d.getSeconds() / 60;
    const hr = (d.getHours() % 12) + min / 60;
    if (hourRef.current) hourRef.current.rotation.z = -(hr / 12) * Math.PI * 2; // soat oqimida
    if (minRef.current) minRef.current.rotation.z = -(min / 60) * Math.PI * 2;
  });
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.3, 0.3, 0.06, 22]} />{M("#2a2e35", 0.6)}</mesh>
      <mesh position={[0, 0, 0.035]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.26, 0.26, 0.01, 22]} />{M("#f4f1ea", 0.5)}</mesh>
      {/* Strelkalar markazdan +y (12 tomon) chiqadi; group z bo'ylab buriladi. */}
      <group ref={hourRef} userData={{ noBatch: true }}><Box p={[0, 0.07, 0.05]} s={[0.028, 0.14, 0.012]} c="#23262b" /></group>
      <group ref={minRef} userData={{ noBatch: true }}><Box p={[0, 0.1, 0.052]} s={[0.02, 0.2, 0.012]} c="#3a3f47" /></group>
      <mesh position={[0, 0, 0.055]}><cylinderGeometry args={[0.022, 0.022, 0.02, 8]} />{M("#c0392b", 0.4)}</mesh>
    </group>
  );
}
// ── Jonli statistika taxtasi (TV ekrani) ────────────────────
// Ofis TV'si endi JONLI raqamlar ko'rsatadi: faol/jami agentlar, jami xarajat,
// ogohlantirishlar soni. WebGL matni CSP tufayli drei <Text> orqali emas — 2D
// canvas → CanvasTexture (Monitor ekrani bilan bir xil usul). Hammasi
// O'LCHANGAN holatdan (store + buildInsights); hech narsa to'qib chiqarilmaydi.
// Taxta soniqlari — store SNAPSHOT'idan (obuna'siz), buildInsights bilan.
function computeBoardStats() {
  const s = useOffice.getState();
  const list = s.order.map((id) => s.agents[id]).filter(Boolean) as AgentView[];
  let active = 0, cost = 0;
  for (const a of list) { if (a.active) active++; cost += a.costUsd; }
  const warns = buildInsights(list, s.samples, Date.now()).filter((i) => i.level === "warn").length;
  return { total: list.length, active, cost, warns };
}
function StatsBoard({ size = [1.85, 1.0] as [number, number] }: { size?: [number, number] }) {
  // PERF: store-churn'ga OBUNA BO'LMAYMIZ (har token yangilanishda emas) — taxta
  // 2s'da bir yangilanadi (soniqlar sub-soniya yangilikni talab qilmaydi), shu
  // bilan doim-mount TV+doska buildInsights'ni ortiqcha chaqirmaydi. Faqat qiymat
  // O'ZGARSA setState (aks holda qayta chizmaymiz).
  const [stats, setStats] = useState(computeBoardStats);
  useEffect(() => {
    const tick = () => setStats((prev) => {
      const n = computeBoardStats();
      return prev.active === n.active && prev.total === n.total && prev.cost === n.cost && prev.warns === n.warns ? prev : n;
    });
    tick();
    const t = setInterval(tick, 2000);
    return () => clearInterval(t);
  }, []);

  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 288;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => {
    const c = tex.image as HTMLCanvasElement;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const W = 512, H = 288;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0d1016"; ctx.fillRect(0, 0, W, H);
    // Sarlavha paneli
    ctx.fillStyle = "#3987e5"; ctx.fillRect(0, 0, W, 44);
    ctx.fillStyle = "#f2f5fa"; ctx.font = "bold 26px system-ui, sans-serif";
    ctx.fillText("AGENT OFFICE", 18, 32);
    // "jonli" nuqta
    ctx.fillStyle = "#0d1016"; ctx.beginPath(); ctx.arc(W - 30, 22, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#30d158"; ctx.beginPath(); ctx.arc(W - 30, 22, 4, 0, Math.PI * 2); ctx.fill();
    // 3 ta ustun: agentlar / xarajat / ogohlantirish
    const tile = (x: number, val: string, label: string, color: string) => {
      ctx.textAlign = "center";
      ctx.fillStyle = color; ctx.font = "bold 54px system-ui, sans-serif";
      ctx.fillText(val, x, 168);
      ctx.fillStyle = "#8b929c"; ctx.font = "600 18px system-ui, sans-serif";
      ctx.fillText(label, x, 210);
      ctx.textAlign = "left";
    };
    tile(96, `${stats.active}/${stats.total}`, "ACTIVE", "#f2f5fa");
    tile(256, `~${fmtCost(stats.cost)}`, "COST", "#5ac8fa");
    if (stats.warns > 0) tile(416, `${stats.warns}`, "ALERTS", "#ff9f0a");
    else tile(416, "✓", "ALL CLEAR", "#30d158");
    // pastki chiziq
    ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.fillRect(18, 244, W - 36, 2);
    tex.needsUpdate = true;
  }, [tex, stats]);
  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <mesh>
      <planeGeometry args={size} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

export function TV({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0, 0]} s={[2, 1.15, 0.08]} c="#15181d" rough={0.4} />
      <group position={[0, 0, 0.05]}><StatsBoard /></group>
    </group>
  );
}
export function StandingLamp({ p }: { p: V3 }) {
  const lampsOn = useDaylight((s) => s.params.lamps);
  return (
    <group position={p} userData={{ noBatch: true }}>
      <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.2, 0.22, 0.08, 12]} />{M("#3a3f48")}</mesh>
      <mesh position={[0, 0.9, 0]}><cylinderGeometry args={[0.025, 0.025, 1.7, 8]} />{M("#6a6f78", 0.4)}</mesh>
      <mesh position={[0, 1.75, 0]}><coneGeometry args={[0.28, 0.35, 12, 1, true]} /><meshStandardMaterial color="#f0e6c8" emissive="#fff0c0" emissiveIntensity={lampsOn ? 1.7 : 0.35} side={2} /></mesh>
      {/* Shade ostini yopadigan yorug' disk — ilgari konus OCHIQ edi, ichi
          ko'rinib "tugallanmagandek" turardi. Endi u yerdan nur chiqadi. */}
      <mesh position={[0, 1.6, 0]} rotation={[Math.PI / 2, 0, 0]}><circleGeometry args={[0.25, 16]} /><meshStandardMaterial color="#fff4d0" emissive="#ffe6a0" emissiveIntensity={lampsOn ? 2.2 : 0.6} side={2} toneMapped={false} /></mesh>
      {/* Tunda yumshoq porlash + poldagi nur dog'i (pointLight emas — S8-3) */}
      {lampsOn && <mesh position={[0, 1.7, 0]}><sphereGeometry args={[0.36, 10, 8]} /><meshBasicMaterial color="#ffe9b0" transparent opacity={0.22} depthWrite={false} /></mesh>}
      <LightPools pools={STANDING_LAMP_POOL} />
    </group>
  );
}

// Osma chiziqli LED chiroq (S8-4) — stol qatorlari bo'ylab (z), shiftdan ikki
// trosda osilgan. Ilgari bitta qisqa sim + konus + shar edi: 1.78 m da (kalla
// balandligida) turar, sim shiftga yetmasdi (2.8 m da tugardi) — iso'da havoda
// "suzib" turgan cho'p, FPV'da ko'z oldida bo'lardi.
const LAMP_Y = 2.7; // korpus balandligi (stol ustidan ~1.9 m)
const LAMP_L = 1.6; // uzunligi
export function PendantLight({ p, ry = 0 }: { p: V3; ry?: number }) {
  const lampsOn = useDaylight((s) => s.params.lamps);
  const cable = BUILDING.WH - LAMP_Y - 0.03;
  return (
    <group position={p} rotation={[0, ry, 0]}>
      {/* Korpus va troslar — statik (birlashmaga tushadi). Soya TASHLAMAYDI:
          derazasiz binoda shift chirog'idan ~3 m uzoqqa tushgan "quyosh" soyasi
          polda yolg'iz suzib yurgan chiziq bo'lib ko'rinardi. */}
      <mesh position={[0, LAMP_Y, 0]} scale={[0.14, 0.05, LAMP_L]} geometry={UNIT_BOX} material={stdMat("#2a2e35", { roughness: 0.4 })} receiveShadow />
      {[-0.6, 0.6].map((z) => (
        <mesh key={z} position={[0, LAMP_Y + 0.03 + cable / 2, z]}><cylinderGeometry args={[0.006, 0.006, cable, 5]} />{M("#4a4f57", 0.5)}</mesh>
      ))}
      {/* Diffuzor — kun/tunga bog'liq porlash (birlashmaga tushmaydi) */}
      <group userData={{ noBatch: true }}>
        <mesh position={[0, LAMP_Y - 0.03, 0]}>
          <boxGeometry args={[0.1, 0.012, LAMP_L - 0.06]} />
          <meshStandardMaterial color="#fff8ec" emissive="#fff0d0" emissiveIntensity={lampsOn ? 2.4 : 1.1} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

// Shift yoritgich paneli (recessed office light) — pol lampasi o'rniga. Ofisdek
// tepadan yoritadi: yassi porlab turgan panel + qora ramka, WH=3.4 shift ostida.
// Emissive TEKIN (yorug' hisoblanmaydi); kechasi polda nur dog'i (NIGHT_POOLS).
export function CeilingPanel({ p, w = 2.6, d = 1.3 }: { p: V3; w?: number; d?: number }) {
  const lampsOn = useDaylight((s) => s.params.lamps);
  // Fixtura FAQAT ichkaridan (FPV) ko'rinadi — shift kabi tepadan (iso) yashirin
  // (ilgari oq panel bo'shliqda "osilib" ko'rinardi). Iso'da faqat pol yorug'ligi
  // (kechasi nur dog'i) qoladi — bu aynan recessed downlight ko'rinishi.
  const fpv = useOffice((s) => s.cameraMode === "fpv");
  return (
    <group position={p} userData={{ noBatch: true }}>
      {fpv && (
        <>
          {/* Ramka — panel USTIDA (pastdan faqat chekkasi ko'rinadi). Ilgari
              panel ostida edi va porlovchi yuzani pastdan to'liq yopib, FPV'da
              qora plita bo'lib ko'rinardi. Soya tashlamaydi (shift chirog'i). */}
          <mesh position={[0, 3.37, 0]} scale={[w + 0.14, 0.04, d + 0.14]} geometry={UNIT_BOX} material={stdMat("#2a2e35", { roughness: 0.4 })} />
          {/* Porlab turgan panel */}
          <mesh position={[0, 3.34, 0]}>
            <boxGeometry args={[w, 0.05, d]} />
            <meshStandardMaterial color="#fff8ec" emissive="#fff2d4" emissiveIntensity={lampsOn ? 2.3 : 0.85} toneMapped={false} />
          </mesh>
        </>
      )}
    </group>
  );
}

// Stol klasteri ajratkichi (S8-5) — qatorlar orasida, stol ustidan 0.43 m baland
// matoli ekran + alyumin qirra. Monitorlar orqama-orqa uning ikki tomonida.
function ClusterDivider({ c }: { c: DeskCluster }) {
  const len = c.cols * DESK_W - 0.06;
  const y0 = 0.72; // stol usti (Workstation DESK_TOP)
  const h = 0.43;
  return (
    <group position={[c.cx, 0, c.cz]}>
      <Box p={[0, y0 + h / 2, 0]} s={[len, h, 0.02]} c="#5f6b73" rough={1} />
      <Box p={[0, y0 + h + 0.01, 0]} s={[len + 0.02, 0.02, 0.03]} c="#b8bcc2" rough={0.35} />
    </group>
  );
}

// ── Ochiq maydon mebeli (ma'lumotdan) ──
function Reception({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.5, 0]} s={[3.2, 1.0, 0.8]} r={0.03} c="#eceae4" rough={0.5} />
      <Box p={[0, 0.5, 0.42]} s={[2.9, 0.7, 0.02]} c={ACCENT} rough={0.6} />
      <Box p={[0, 1.06, 0]} s={[3.5, 0.07, 1.05]} r={0.025} c="#20242b" rough={0.3} />
      {/* logo bloklari */}
      {[-0.5, 0, 0.5].map((x) => <Box key={x} p={[x, 0.55, 0.44]} s={[0.12, 0.12, 0.02]} c="#ffffff" rough={0.4} />)}
    </group>
  );
}
// ── S8-5: ochiq maydon jihozlari (lokal old tomoni +z; aylanish rejadan) ──
const METAL = "#8b929c";
const DARK = "#2a2e35";
const CAB = "#d9d6cf"; // shkaf korpusi (stol shkafchalari bilan bir xil)
const OAK = "#a0784e";
function CollabTable({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 1.05, 0]} s={[2.4, 0.05, 0.9]} r={0.02} c="#e8e4dc" rough={0.4} />
      <Box p={[0, 1.02, 0]} s={[2.42, 0.02, 0.92]} c={DARK} rough={0.4} />
      {[-0.85, 0.85].map((x) => <Box key={x} p={[x, 0.51, 0]} s={[0.08, 1.0, 0.6]} c="#4a4f57" rough={0.45} />)}
      <Box p={[0, 0.25, 0]} s={[1.7, 0.04, 0.04]} c="#4a4f57" rough={0.45} />
      {/* Bar stullari — har tomonda 3 ta */}
      {[-0.78, 0.78].flatMap((z) => [-0.75, 0, 0.75].map((x) => (
        <group key={`${x},${z}`} position={[x, 0, z]}>
          <mesh position={[0, 0.76, 0]} castShadow geometry={cyl(0.18, 0.18, 0.05, 14)} material={stdMat("#3a3f47", { roughness: 0.6 })} />
          <mesh position={[0, 0.38, 0]} geometry={cyl(0.025, 0.025, 0.72, 8)} material={stdMat(METAL, { roughness: METAL_ROUGH, metalness: METALNESS })} />
          <mesh position={[0, 0.015, 0]} geometry={cyl(0.2, 0.2, 0.03, 14)} material={stdMat("#4a4f57", { roughness: 0.45 })} />
        </group>
      )))}
    </group>
  );
}
// Mobil stend-up doska — toza (ofisda "soxta faoliyat" ko'rsatilmaydi).
function StandBoard({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 1.35, -0.006]} s={[1.66, 1.06, 0.02]} c="#b8bcc2" rough={0.35} />
      <Box p={[0, 1.35, 0.006]} s={[1.6, 1.0, 0.012]} c="#f4f4f2" rough={0.3} />
      {[-0.85, 0.85].map((x) => (
        <group key={x}>
          <Box p={[x, 0.9, 0]} s={[0.04, 1.8, 0.04]} c={METAL} rough={METAL_ROUGH} metal={METALNESS} />
          <Box p={[x, 0.025, 0]} s={[0.06, 0.04, 0.46]} c="#4a4f57" rough={0.45} />
        </group>
      ))}
      <Box p={[0, 0.83, 0.05]} s={[1.2, 0.03, 0.08]} c="#b8bcc2" rough={0.35} />
    </group>
  );
}
function CoffeePoint({ p, ry = 0, shelf = true }: { p: V3; ry?: number; shelf?: boolean }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.45, 0]} s={[2.0, 0.9, 0.6]} r={0.015} c={CAB} rough={0.5} />
      {[-0.33, 0.33].map((x) => <Box key={x} p={[x, 0.45, 0.302]} s={[0.006, 0.8, 0.004]} c="#8a8f96" rough={0.6} />)}
      <Box p={[0, 0.92, 0]} s={[2.04, 0.04, 0.64]} r={0.015} c="#3a3f47" rough={0.3} />
      {/* Kofe mashinasi */}
      <Box p={[-0.55, 1.15, -0.05]} s={[0.32, 0.42, 0.36]} c="#1f2329" rough={0.35} />
      <Box p={[-0.55, 1.24, 0.135]} s={[0.22, 0.1, 0.01]} c="#4a4f57" rough={0.4} />
      <Box p={[-0.55, 0.96, 0.08]} s={[0.2, 0.02, 0.14]} c="#4a4f57" rough={0.4} />
      {/* Krujkalar */}
      {[0.05, 0.22, 0.39].map((x) => <mesh key={x} position={[x, 0.99, 0.08]} castShadow geometry={cyl(0.045, 0.04, 0.1, 12)} material={stdMat("#f2efe9", { roughness: 0.5 })} />)}
      {/* Devordagi tokcha — ichki devorda; iso kesimda (devor 1.2 m) havoda qolardi */}
      {shelf && <Box p={[0, 1.75, -0.17]} s={[1.6, 0.04, 0.26]} c={OAK} rough={WOOD_ROUGH} />}
      {shelf && [-0.5, -0.3, 0.45].map((x, i) => <mesh key={x} position={[x, 1.85, -0.17]} geometry={cyl(0.06, 0.06, 0.16, 12)} material={stdMat(["#c8a47a", "#e8e4dc", "#5a7a8c"][i], { roughness: 0.5 })} />)}
    </group>
  );
}
function PrinterCorner({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[-0.3, 0.33, 0]} s={[0.7, 0.66, 0.6]} r={0.015} c={CAB} rough={0.5} />
      <Box p={[-0.3, 0.88, 0]} s={[0.62, 0.44, 0.52]} r={0.03} c="#e8e8e6" rough={0.5} />
      <Box p={[-0.3, 1.105, -0.05]} s={[0.62, 0.01, 0.4]} c="#3a3f47" rough={0.4} />
      <Box p={[-0.3, 0.8, 0.28]} s={[0.4, 0.02, 0.1]} c="#c8ccd2" rough={0.4} />
      <Box p={[-0.05, 1.0, 0.262]} s={[0.12, 0.08, 0.01]} c="#1b1f27" rough={0.3} />
      {/* Yonidagi baland shkaf */}
      <Box p={[0.45, 0.7, 0]} s={[0.6, 1.4, 0.6]} r={0.015} c="#cfccc4" rough={0.5} />
      <Box p={[0.45, 0.7, 0.302]} s={[0.006, 1.3, 0.004]} c="#8a8f96" rough={0.6} />
    </group>
  );
}
function Lockers({ p, ry = 0 }: { p: V3; ry?: number }) {
  const cols = 6, rows = 3, W = 3.0, H = 1.8;
  const out: JSX.Element[] = [];
  for (let c = 1; c < cols; c++) out.push(<Box key={`v${c}`} p={[-W / 2 + (W / cols) * c, 0.9, 0.226]} s={[0.006, H - 0.02, 0.004]} c="#8a8f96" rough={0.6} />);
  for (let r = 1; r < rows; r++) out.push(<Box key={`h${r}`} p={[0, 0.08 + ((H - 0.08) / rows) * r, 0.226]} s={[W - 0.02, 0.006, 0.004]} c="#8a8f96" rough={0.6} />);
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    out.push(<Box key={`k${c},${r}`} p={[-W / 2 + (W / cols) * (c + 0.8), 0.08 + ((H - 0.08) / rows) * (r + 0.5), 0.236]} s={[0.02, 0.08, 0.015]} c="#5a5f66" rough={0.4} />);
  }
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.94, 0]} s={[W, H - 0.08, 0.45]} r={0.015} c="#c9ccd0" rough={0.5} />
      <Box p={[0, 0.04, 0.01]} s={[W, 0.08, 0.44]} c="#3a3f47" rough={0.5} />
      <Box p={[0, 1.81, 0]} s={[W + 0.02, 0.02, 0.47]} c="#9aa0a8" rough={0.4} />
      {out}
    </group>
  );
}
function PhoneBooth({ p, ry = 0 }: { p: V3; ry?: number }) {
  const felt = "#4c5f70";
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 1.1, -0.525]} s={[1.1, 2.2, 0.05]} c={felt} rough={1} />
      {[-0.525, 0.525].map((x) => <Box key={x} p={[x, 1.1, 0]} s={[0.05, 2.2, 1.1]} c={felt} rough={1} />)}
      <Box p={[0, 2.225, 0]} s={[1.12, 0.05, 1.12]} r={0.02} c={DARK} rough={0.4} />
      <Box p={[0, 0.03, 0]} s={[1.1, 0.06, 1.1]} c="#3a3f47" rough={0.5} />
      {/* Ichki yorug'lik chizig'i (doimiy) */}
      <mesh position={[0, 2.19, 0]} scale={[0.6, 0.01, 0.1]} geometry={UNIT_BOX} material={stdMat("#fff8ec", { emissive: "#fff0d0", emissiveIntensity: 0.9 })} />
      {/* Ichkarida: tokcha-stol va stul */}
      <Box p={[0, 0.95, -0.36]} s={[0.9, 0.04, 0.32]} c={OAK} rough={WOOD_ROUGH} />
      <mesh position={[0, 0.6, 0.05]} castShadow geometry={cyl(0.17, 0.17, 0.05, 14)} material={stdMat("#3a3f47", { roughness: 0.6 })} />
      <mesh position={[0, 0.3, 0.05]} geometry={cyl(0.025, 0.025, 0.58, 8)} material={stdMat(METAL, { roughness: METAL_ROUGH, metalness: METALNESS })} />
      {/* Old tomoni — oynali eshik */}
      {[-0.53, 0.53].map((x) => <Box key={`f${x}`} p={[x, 1.1, 0.53]} s={[0.04, 2.2, 0.04]} c={DARK} rough={0.4} />)}
      <mesh position={[0, 1.12, 0.53]}>
        <boxGeometry args={[1.02, 2.1, 0.02]} />
        <meshStandardMaterial color="#bfe0ff" transparent opacity={0.2} roughness={0.08} metalness={0.1} />
      </mesh>
      <Box p={[0.4, 1.05, 0.56]} s={[0.03, 0.35, 0.03]} c="#c8ccd2" rough={0.35} />
    </group>
  );
}
// Uzun past gultuvak — klaster bilan markaz orasida ajratkich (lokal x bo'ylab).
function Planter({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.25, 0]} s={[2.6, 0.5, 0.4]} r={0.03} c="#3a3f47" rough={0.6} />
      <Box p={[0, 0.5, 0]} s={[2.5, 0.02, 0.32]} c="#4a3a2a" rough={1} />
      {/* S9-4: har buta — bitta shar o'rniga to'rtta yonma-yon shar (keng, notekis tup) */}
      {[-0.95, -0.32, 0.32, 0.95].flatMap((x, i) => {
        const rr = 0.26 + (i % 2) * 0.04, m = stdMat(i % 2 ? "#5c8a52" : "#4f7d4a", { roughness: 0.9 });
        return ([[-0.19, 0.6, 0.03, 0.7], [0.19, 0.61, -0.03, 0.66], [-0.05, 0.67, -0.05, 0.78], [0.08, 0.65, 0.06, 0.72]] as const).map(([dx, y, dz, k], j) => (
          <mesh key={`${x},${j}`} position={[x + dx, y, dz]} castShadow geometry={sphere(rr * k, 10, 7)} material={m} />
        ));
      })}
    </group>
  );
}
function PlantGroup({ p }: { p: V3 }) {
  return (
    <group>
      <Plant p={[p[0] - 0.3, 0, p[2] - 0.25]} scale={1.2} still />
      <Plant p={[p[0] + 0.35, 0, p[2] - 0.1]} scale={0.9} still />
      <Plant p={[p[0], 0, p[2] + 0.35]} scale={0.75} still />
    </group>
  );
}

// ── S8-5: xona jihozlari (yuqori qator) ──
const STEEL_C = "#c8ccd2";
function Fridge({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.95, 0]} s={[0.8, 1.9, 0.7]} r={0.03} c="#e4e6e8" rough={0.35} />
      <Box p={[0, 1.25, 0.352]} s={[0.78, 0.006, 0.004]} c="#9aa0a8" rough={0.5} />
      <Box p={[0, 0.95, 0.352]} s={[0.006, 1.86, 0.004]} c="#9aa0a8" rough={0.5} />
      {[-0.06, 0.06].map((x) => <Box key={x} p={[x, 1.1, 0.37]} s={[0.025, 0.5, 0.03]} c={STEEL_C} rough={METAL_ROUGH} metal={METALNESS} />)}
    </group>
  );
}
// Peshtaxta ustidagi jihozlar (Kitchen komponenti bilan bir xil markaz, lokal x bo'yicha)
function KitchenAppliances({ p, ry = 0 }: { p: V3; ry?: number }) {
  const top = 0.955;
  return (
    <group position={p} rotation={[0, ry, 0]}>
      {/* Mikroto'lqinli pech */}
      <Box p={[1.3, top + 0.16, -0.1]} s={[0.5, 0.32, 0.38]} r={0.02} c="#2a2e35" rough={0.4} />
      <Box p={[1.22, top + 0.16, 0.092]} s={[0.3, 0.2, 0.006]} c="#11151a" rough={0.2} />
      <Box p={[1.48, top + 0.16, 0.092]} s={[0.08, 0.2, 0.006]} c="#4a4f57" rough={0.4} />
      {/* Kofe mashinasi */}
      <Box p={[0.4, top + 0.2, -0.12]} s={[0.3, 0.4, 0.34]} r={0.02} c="#1f2329" rough={0.35} />
      <Box p={[0.4, top + 0.03, 0.05]} s={[0.18, 0.02, 0.12]} c="#4a4f57" rough={0.4} />
      {/* Choynak */}
      <mesh position={[-0.3, top + 0.1, -0.1]} castShadow geometry={cyl(0.08, 0.1, 0.2, 12)} material={stdMat(STEEL_C, { roughness: METAL_ROUGH, metalness: METALNESS })} />
    </group>
  );
}
function KitchenIsland({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.45, 0]} s={[2.2, 0.9, 0.9]} r={0.015} c="#e8e6e0" rough={0.5} />
      <Box p={[0, 0.93, 0.05]} s={[2.3, 0.06, 1.05]} r={0.02} c="#20242b" rough={0.3} />
      {/* Bar stullari — +z tomonda (oyoq uchun peshtaxta 15 sm chiqib turadi) */}
      {[-0.7, 0, 0.7].map((x) => (
        <group key={x} position={[x, 0, 0.8]}>
          <mesh position={[0, 0.7, 0]} castShadow geometry={cyl(0.17, 0.17, 0.05, 14)} material={stdMat("#b87a52", { roughness: 0.6 })} />
          <mesh position={[0, 0.35, 0]} geometry={cyl(0.025, 0.025, 0.68, 8)} material={stdMat(METAL, { roughness: METAL_ROUGH, metalness: METALNESS })} />
          <mesh position={[0, 0.015, 0]} geometry={cyl(0.19, 0.19, 0.03, 14)} material={stdMat("#4a4f57", { roughness: 0.45 })} />
        </group>
      ))}
    </group>
  );
}
function BistroTable({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <mesh position={[0, 0.74, 0]} castShadow geometry={cyl(0.42, 0.42, 0.04, 20)} material={stdMat("#f2efe9", { roughness: 0.4 })} />
      <mesh position={[0, 0.37, 0]} geometry={cyl(0.04, 0.04, 0.72, 8)} material={stdMat("#4a4f57", { roughness: 0.45 })} />
      <mesh position={[0, 0.015, 0]} geometry={cyl(0.26, 0.26, 0.03, 16)} material={stdMat("#4a4f57", { roughness: 0.45 })} />
      {[-0.6, 0.6].map((x) => <group key={x} position={[x, 0, 0]} rotation={[0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0]}><ModChair /></group>)}
    </group>
  );
}
// Kredensa + devorga o'rnatilgan ekran (o'chiq — soxta tasvir yo'q)
function Credenza({ p, ry = 0, part }: { p: V3; ry?: number; part?: Part }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      {part !== "wall" && <>
      <Box p={[0, 0.36, 0]} s={[1.6, 0.72, 0.45]} r={0.015} c="#3a3f47" rough={0.5} />
      {[-0.4, 0.4].map((x) => <Box key={x} p={[x, 0.38, 0.227]} s={[0.006, 0.62, 0.004]} c="#22262c" rough={0.6} />)}
      <Box p={[0, 0.735, 0]} s={[1.62, 0.03, 0.47]} r={0.012} c={OAK} rough={WOOD_ROUGH} />
      </>}
      {/* Ekran: ochroq hoshiya — usiz o'chiq ekran devorda qora teshik/eshikdek ko'rinardi */}
      {part !== "floor" && <>
      <Box p={[0, 1.55, -0.205]} s={[1.56, 0.96, 0.04]} c="#7a7f87" rough={0.4} />
      <Box p={[0, 1.55, -0.18]} s={[1.4, 0.8, 0.02]} c="#262c35" rough={0.2} />
      </>}
    </group>
  );
}
function HandDryer({ p, ry = 0, part }: { p: V3; ry?: number; part?: Part }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      {part !== "floor" && <>
      <Box p={[0, 1.25, 0.06]} s={[0.28, 0.32, 0.12]} c="#eef2f4" rough={0.3} />
      <Box p={[0, 1.12, 0.1]} s={[0.18, 0.03, 0.05]} c="#9aa0a8" rough={0.4} />
      </>}
      {/* axlat qutisi */}
      {part !== "wall" && <mesh position={[0.45, 0.25, 0.2]} castShadow geometry={cyl(0.16, 0.14, 0.5, 14)} material={stdMat("#9aa0a8", { roughness: 0.4, metalness: 0.3 })} />}
    </group>
  );
}
// Kabel lotogi — javon qatori ustida (havoda suzmaydi: javonlarga tayangan)
function CableTray({ p, ry = 0 }: { p: V3; ry?: number }) {
  const L = 11;
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 2.08, 0]} s={[L, 0.03, 0.3]} c="#9aa0a8" rough={0.4} />
      {[-0.15, 0.15].map((z) => <Box key={z} p={[0, 2.13, z]} s={[L, 0.08, 0.015]} c="#9aa0a8" rough={0.4} />)}
      {/* kabel to'plami */}
      <Box p={[0, 2.12, -0.04]} s={[L - 0.1, 0.05, 0.08]} c="#2f5d8a" rough={0.7} />
      <Box p={[0, 2.12, 0.06]} s={[L - 0.1, 0.04, 0.06]} c="#c9a227" rough={0.7} />
    </group>
  );
}
function Ups({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.55, 0]} s={[0.55, 1.1, 0.65]} r={0.02} c="#1f2329" rough={0.4} />
      <Box p={[0, 0.85, 0.327]} s={[0.22, 0.12, 0.006]} c="#0d1a12" rough={0.2} />
      {[-0.1, 0, 0.1].map((y) => <Box key={y} p={[0, 0.4 + y, 0.327]} s={[0.4, 0.02, 0.006]} c="#3a3f47" rough={0.5} />)}
    </group>
  );
}

// ── S8-5: xona jihozlari (pastki qator) + resepshn ──
function Armchair({ p, ry = 0, c = "#7a5a44" }: { p: V3; ry?: number; c?: string }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.22, 0]} s={[0.8, 0.26, 0.75]} r={0.04} c={c} rough={FABRIC_ROUGH} />
      <Box p={[0, 0.4, 0.05]} s={[0.58, 0.12, 0.6]} r={0.05} c={c} rough={FABRIC_ROUGH} />
      {/* suyanchiq orqaga biroz qiya (S9-4) */}
      <group position={[0, 0.34, -0.31]} rotation={[-0.12, 0, 0]}>
        <Box p={[0, 0.28, 0]} s={[0.8, 0.56, 0.14]} r={0.05} c={c} rough={FABRIC_ROUGH} />
      </group>
      {[-0.34, 0.34].map((x) => <Box key={x} p={[x, 0.46, 0]} s={[0.12, 0.22, 0.72]} r={0.04} c={c} rough={FABRIC_ROUGH} />)}
      {[-0.32, 0.32].flatMap((x) => [-0.28, 0.28].map((z) => <Box key={`${x},${z}`} p={[x, 0.04, z]} s={[0.05, 0.08, 0.05]} c="#3a2e22" rough={0.6} />))}
    </group>
  );
}
function SideTable({ p }: { p: V3 }) {
  return (
    <group position={p}>
      <mesh position={[0, 0.5, 0]} castShadow geometry={cyl(0.26, 0.26, 0.04, 18)} material={stdMat(OAK, { roughness: WOOD_ROUGH })} />
      <mesh position={[0, 0.25, 0]} geometry={cyl(0.03, 0.03, 0.48, 8)} material={stdMat("#4a4f57", { roughness: 0.45 })} />
      <mesh position={[0, 0.015, 0]} geometry={cyl(0.18, 0.18, 0.03, 14)} material={stdMat("#4a4f57", { roughness: 0.45 })} />
    </group>
  );
}
function BeanBag({ p, c = "#c46a4a" }: { p: V3; c?: string }) {
  return (
    <group position={p}>
      <mesh position={[0, 0.22, 0]} scale={[1, 0.62, 1]} castShadow geometry={sphere(0.4, 12, 9)} material={stdMat(c, { roughness: 0.95 })} />
      <mesh position={[0, 0.42, -0.12]} scale={[1, 0.6, 0.7]} geometry={sphere(0.26, 10, 8)} material={stdMat(c, { roughness: 0.95 })} />
    </group>
  );
}
function TvConsole({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.26, 0]} s={[1.6, 0.44, 0.42]} r={0.015} c="#3a3f47" rough={0.5} />
      <Box p={[0, 0.49, 0]} s={[1.62, 0.03, 0.44]} r={0.012} c={OAK} rough={WOOD_ROUGH} />
      {[-0.4, 0.4].map((x) => <Box key={x} p={[x, 0.26, 0.212]} s={[0.006, 0.36, 0.004]} c="#22262c" rough={0.6} />)}
      {[-0.7, 0.7].map((x) => <Box key={`l${x}`} p={[x, 0.02, 0]} s={[0.05, 0.04, 0.38]} c="#22262c" rough={0.6} />)}
    </group>
  );
}
// Logotip paneli — mahsulotning abstrakt belgisi (resepshn stolidagi oq
// bloklar bilan bir xil uslub; yozuv yo'q).
function LogoWall({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 1.7, 0]} s={[2.4, 0.9, 0.03]} c={ACCENT} rough={0.6} />
      {[-0.5, 0, 0.5].map((x) => <Box key={x} p={[x, 1.7, 0.025]} s={[0.24, 0.24, 0.02]} c="#ffffff" rough={0.4} />)}
    </group>
  );
}

// ── Xona belgilari (S8-5) — eshik yonidagi osma, ikki tomonlama ──
// Nomlar joriy tilda (i18n "room.<key>"), hammasi BITTA kanvas atlasida va
// BITTA mesh'da (1 draw call); til almashsa atlas qayta chiziladi. Korpus va
// kronshteyn — statik qutilar (birlashmaga tushadi). Matn yorug'likdan
// mustaqil (MeshBasic) — kechasi ham o'qiladi, kunduzi ham bir xil.
const SIGNS = signPlacements();
const ISO_SIGNS = isoSignPlacements(); // atlas qatori SIGNS bilan bir tartibda (ROOMS)
const SIGN_TEXT_W = 0.96;
const SIGN_TEXT_H = 0.24;
const ATLAS_W = 512;
const ATLAS_ROW = 128; // 4:1 — matn maydoni nisbati bilan bir xil (cho'zilmaydi)
// `cut` (iso): belgi devor ustidagi taxtacha (isoSignPlacements) — devor 1.2 m
// bo'lganda 2.32 m dagi osma belgi havoda qolardi. FPV'da yo'lakka chiqib turgan belgi.
function RoomSigns({ cut }: { cut: boolean }) {
  const lang = useLang((s) => s.lang);
  const tex = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = ATLAS_W;
    cv.height = ATLAS_ROW * SIGNS.length;
    const ctx = cv.getContext("2d")!;
    SIGNS.forEach((sg, i) => {
      const y = i * ATLAS_ROW;
      ctx.fillStyle = "#2a2e35";
      ctx.fillRect(0, y, ATLAS_W, ATLAS_ROW);
      // Xona (district) rangidagi chiziq — pol rangi bilan bog'lanadi
      const room = ROOMS.find((r) => r.key === sg.key)!;
      ctx.fillStyle = DISTRICT[room.floor];
      ctx.fillRect(18, y + 22, 14, ATLAS_ROW - 44);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = translate(lang, `room.${sg.key}` as Key);
      // Uzun nomlar sig'sin — shrift o'lchami matn eniga qarab kichrayadi
      let size = 54;
      ctx.font = `600 ${size}px system-ui, "Segoe UI", sans-serif`;
      while (ctx.measureText(label).width > ATLAS_W - 90 && size > 24) {
        size -= 2;
        ctx.font = `600 ${size}px system-ui, "Segoe UI", sans-serif`;
      }
      ctx.fillText(label, ATLAS_W / 2 + 14, y + ATLAS_ROW / 2 + 2);
    });
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [lang]);
  useEffect(() => () => tex.dispose(), [tex]);
  const geo = useMemo(() => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    let n = 0;
    const quad = (p: number[], v0: number, v1: number) => {
      pos.push(...p);
      uv.push(0, v0, 1, v0, 1, v1, 0, v1);
      const b = n * 4;
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      n++;
    };
    if (cut) {
      ISO_SIGNS.forEach((sg, i) => {
        const v0 = 1 - (i + 1) / SIGNS.length, v1 = 1 - i / SIGNS.length;
        const y0 = ISO_WALL_H + (SIGN.h - SIGN_TEXT_H) / 2, y1 = y0 + SIGN_TEXT_H;
        const xL = sg.xc - SIGN_TEXT_W / 2, xR = sg.xc + SIGN_TEXT_W / 2;
        // +z yuzi chapdan o'ngga −x→+x o'qiladi, −z yuzi +x→−x
        quad([xL, y0, sg.z + 0.022, xR, y0, sg.z + 0.022, xR, y1, sg.z + 0.022, xL, y1, sg.z + 0.022], v0, v1);
        quad([xR, y0, sg.z - 0.022, xL, y0, sg.z - 0.022, xL, y1, sg.z - 0.022, xR, y1, sg.z - 0.022], v0, v1);
      });
    }
    if (!cut) SIGNS.forEach((sg, i) => {
      const zc = sg.zWall + sg.dir * (SIGN.depth / 2 + 0.03);
      const v0 = 1 - (i + 1) / SIGNS.length, v1 = 1 - i / SIGNS.length;
      const y0 = SIGN.y - SIGN_TEXT_H / 2, y1 = SIGN.y + SIGN_TEXT_H / 2;
      // +x yuzi: o'quvchining o'ng tomoni −z; −x yuzi: o'ng tomoni +z.
      for (const side of [1, -1]) {
        const x = sg.x + side * 0.022;
        const zL = zc + side * (SIGN_TEXT_W / 2), zR = zc - side * (SIGN_TEXT_W / 2);
        pos.push(x, y0, zL, x, y0, zR, x, y1, zR, x, y1, zL);
        uv.push(0, v0, 1, v0, 1, v1, 0, v1);
        const b = n * 4;
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
        n++;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }, [cut]);
  useEffect(() => () => geo.dispose(), [geo]);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), [tex]);
  useEffect(() => () => mat.dispose(), [mat]);
  if (cut) {
    return (
      <group>
        {ISO_SIGNS.map((sg) => (
          <Box key={sg.key} p={[sg.xc, ISO_WALL_H + SIGN.h / 2, sg.z]} s={[SIGN.depth, SIGN.h, 0.04]} c="#2a2e35" rough={0.5} />
        ))}
        <mesh geometry={geo} material={mat} raycast={() => {}} userData={{ noBatch: true }} />
      </group>
    );
  }
  return (
    <group>
      {SIGNS.map((sg) => {
        const zc = sg.zWall + sg.dir * (SIGN.depth / 2 + 0.03);
        return (
          <group key={sg.key}>
            <Box p={[sg.x, SIGN.y, zc]} s={[0.04, SIGN.h, SIGN.depth]} c="#2a2e35" rough={0.5} />
            {/* devorga mahkamlovchi kronshteyn */}
            <Box p={[sg.x, SIGN.y + SIGN.h / 2 + 0.03, sg.zWall + sg.dir * (SIGN.depth / 2 + 0.03)]} s={[0.025, 0.025, SIGN.depth + 0.06]} c="#9aa0a8" rough={0.4} />
          </group>
        );
      })}
      <mesh geometry={geo} material={mat} raycast={() => {}} userData={{ noBatch: true }} />
    </group>
  );
}

/** Ofis rejasidagi buyum → komponent. Yangi tur qo'shilsa shu yerga ham. */
function FurniturePiece({ it, cut, part }: { it: FurnitureItem; cut: boolean; part?: Part }) {
  if (cut && isoCutHides(it)) return null;
  const p: V3 = [it.x, 0, it.z];
  switch (it.type) {
    case "reception": return <Reception p={p} ry={it.ry} />;
    case "plant": return <Plant p={p} scale={it.scale} />;
    case "collabTable": return <CollabTable p={p} ry={it.ry} />;
    case "standBoard": return <StandBoard p={p} ry={it.ry} />;
    case "coffeePoint": return <CoffeePoint p={p} ry={it.ry} shelf={!cut} />;
    case "printer": return <PrinterCorner p={p} ry={it.ry} />;
    case "lockers": return <Lockers p={p} ry={it.ry} />;
    case "phoneBooth": return <PhoneBooth p={p} ry={it.ry} />;
    case "planter": return <Planter p={p} ry={it.ry} />;
    case "plantGroup": return <PlantGroup p={p} />;
    case "fridge": return <Fridge p={p} ry={it.ry} />;
    case "kitchenAppliances": return <KitchenAppliances p={p} ry={it.ry} />;
    case "kitchenIsland": return <KitchenIsland p={p} ry={it.ry} />;
    case "bistroTable": return <BistroTable p={p} ry={it.ry} />;
    case "credenza": return <Credenza p={p} ry={it.ry} part={part} />;
    case "handDryer": return <HandDryer p={p} ry={it.ry} part={part} />;
    case "cableTray": return <CableTray p={p} ry={it.ry} />;
    case "ups": return <Ups p={p} ry={it.ry} />;
    case "armchair": return <Armchair p={p} ry={it.ry} />;
    case "sideTable": return <SideTable p={p} />;
    case "floorLamp": return <StandingLamp p={p} />;
    case "beanBag": return <BeanBag p={p} />;
    case "tvConsole": return <TvConsole p={p} ry={it.ry} />;
    case "wallTV": return <TV p={[it.x, 1.55, it.z]} ry={it.ry} />;
    case "logoWall": return <LogoWall p={p} ry={it.ry} />;
    case "bookshelf": return <Bookshelf p={p} ry={it.ry} />;
  }
}

/** Xona dekori (ROOM_DECOR) → komponent. */
function DecorPiece({ it, cut, part }: { it: DecorItem; cut: boolean; part?: Part }) {
  if (cut && isoCutHides(it)) return null;
  // Butunlay devordagi buyumlar — poldagi qismi yo'q
  if (part === "floor" && (it.type === "painting" || it.type === "wallClock" || it.type === "whiteboard")) return null;
  const p: V3 = [it.x, 0, it.z];
  switch (it.type) {
    case "serverRack": return <ServerRack p={p} ry={it.ry} />;
    case "coolingUnit": return <CoolingUnit p={p} ry={it.ry} />;
    case "kitchen": return <Kitchen p={p} ry={it.ry} part={part} />;
    case "meetingTable": return <MeetingTable p={p} r={it.r} />;
    case "whiteboard": return <Whiteboard p={p} ry={it.ry} />;
    case "stall": return <Stall p={p} />;
    case "sink": return <Sink p={p} ry={it.ry} part={part} />;
    case "bookshelf": return <Bookshelf p={p} ry={it.ry} />;
    case "readingTable": return <ReadingTable p={p} />;
    case "emptyDesk": return <EmptyDesk p={p} ry={it.ry} />;
    case "plant": return <Plant p={p} scale={it.scale} />;
    case "sofa": return <Sofa p={p} ry={it.ry} c={it.color} />;
    case "coffeeTable": return <CoffeeTable p={p} />;
    case "painting": return <Painting p={[it.x, it.y ?? 1.6, it.z]} ry={it.ry} c={it.color ?? "#c85a3c"} />;
    case "wallClock": return <WallClock p={[it.x, it.y ?? 2.35, it.z]} ry={it.ry} />;
  }
}

// ── YANGI: server rack ──
function ServerRack({ p, ry = 0 }: { p: V3; ry?: number }) {
  const lights = useMemo(() => {
    const out: JSX.Element[] = [];
    for (let i = 0; i < 8; i++) {
      out.push(<Box key={`s${i}`} p={[0, 0.35 + i * 0.2, 0.42]} s={[0.62, 0.14, 0.02]} c="#2a2e35" />);
      const col = ["#33d158", "#5aa0e0", "#33d158", "#ffd60a"][i % 4];
      // LED — kattaroq + ANCHA yorqinroq. Qora "g'or" polida portlab turadi.
      // toneMapped=false → ACES tone-mapping'ni chetlab o'tadi, haqiqatan porlaydi.
      out.push(<mesh key={`l${i}`} position={[0.24, 0.35 + i * 0.2, 0.44]}><boxGeometry args={[0.06, 0.05, 0.02]} /><meshStandardMaterial color={col} emissive={col} emissiveIntensity={3} toneMapped={false} /></mesh>);
    }
    return out;
  }, []);
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 1.1, 0]} s={[0.8, 2.2, 0.9]} r={0.012} c="#15181d" rough={0.5} />
      {/* Vertikal porlash chizig'i — rack'ni qorong'i polda ajratib turadi (1 mesh) */}
      <mesh position={[-0.3, 1.1, 0.46]}><boxGeometry args={[0.03, 1.9, 0.02]} /><meshStandardMaterial color="#4fa8ff" emissive="#4fa8ff" emissiveIntensity={2.2} toneMapped={false} /></mesh>
      {lights}
    </group>
  );
}
function CoolingUnit({ p, ry = 0 }: { p: V3; ry?: number }) {
  return <group position={p} rotation={[0, ry, 0]}><Box p={[0, 0.8, 0]} s={[1.0, 1.6, 0.5]} c="#c4c8cc" />{[0.5, 0.9, 1.3].map((y) => <Box key={y} p={[0, y, 0.26]} s={[0.8, 0.1, 0.02]} c="#8a8f98" />)}</group>;
}

// ── YANGI: xojatxona ──
function Toilet({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <mesh position={[0, 0.25, 0]} castShadow><cylinderGeometry args={[0.22, 0.17, 0.42, 12]} />{M("#eef2f4", 0.4)}</mesh>
      <Box p={[0, 0.38, -0.28]} s={[0.42, 0.55, 0.16]} c="#eef2f4" />
      <mesh position={[0, 0.48, 0.02]}><cylinderGeometry args={[0.24, 0.24, 0.05, 12]} />{M("#e2e6e8", 0.4)}</mesh>
    </group>
  );
}
function Sink({ p, ry = 0, part }: { p: V3; ry?: number; part?: Part }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      {/* Lavabo usti 0.85 m (standart balandlik), oyog'i polgacha */}
      {part !== "wall" && <Box p={[0, 0.77, 0]} s={[0.5, 0.16, 0.4]} c="#eef2f4" />}
      {part !== "wall" && <Box p={[0, 0.345, 0]} s={[0.1, 0.69, 0.1]} c="#dfe3e8" />}
      {part !== "floor" && <Box p={[0, 1.25, -0.16]} s={[0.5, 0.6, 0.03]} c="#a8c8d8" rough={0.2} />}
    </group>
  );
}
// Kabina orqasi — bino devori (lokal z −0.85): unitaz bachogi unga taqaladi,
// yon panellar devordan oldinga chiqadi (hojatxona kabinasidagidek).
function Stall({ p }: { p: V3 }) {
  return (
    <group position={p}>
      <Toilet p={[0, 0, -0.49]} />
      <Box p={[-0.75, 0.9, -0.125]} s={[0.06, 1.8, 1.45]} c="#c8d0d4" />
      <Box p={[0.75, 0.9, -0.125]} s={[0.06, 1.8, 1.45]} c="#c8d0d4" />
    </group>
  );
}

// ── YANGI: kutubxona o'qish stoli ──
function ReadingTable({ p }: { p: V3 }) {
  return (
    <group position={p}>
      <Box p={[0, 0.72, 0]} s={[2.2, 0.06, 1.0]} r={0.015} c={DESKTOP} rough={0.4} />
      <Box p={[0, 0.68, 0]} s={[2.22, 0.03, 1.02]} c="#2a2e35" />
      {[[-0.95, -0.4], [0.95, -0.4], [-0.95, 0.4], [0.95, 0.4]].map(([x, z], i) => <mesh key={i} position={[x, 0.35, z]}><cylinderGeometry args={[0.035, 0.035, 0.7, 10]} />{MM(STEEL)}</mesh>)}
      {[[-0.6, -0.78], [0.6, -0.78], [-0.6, 0.78], [0.6, 0.78]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, z > 0 ? Math.PI : 0, 0]}><ModChair /></group>
      ))}
    </group>
  );
}

// ── Tungi yorug'lik (S8-3) ──
// Lampalar joylashuvi — BIR ro'yxat: lampaning o'zi ham, poldagi nur dog'i ham
// shundan chiziladi. Ilgari har lampa kechasi haqiqiy pointLight edi (11 ta).
// S8-5: osma chiziqli lampalar — har stol klasteri ustida 2 ta, qatorlar bo'ylab
// (x); shift panellari — markaziy zona va yon tomonlar.
const PENDANTS: V3[] = CLUSTERS.flatMap((c): V3[] => [[c.cx - 1.2, 0, c.cz], [c.cx + 1.2, 0, c.cz]]);
const CEILING_PANELS: V3[] = [[-6, 0, 0], [6, 0, 0], [-19.5, 0, 0], [19.5, 0, 0]];
const FLOOR_Y = 0.03; // xona pollari (0.02) dan yuqori
// Dog' kesish chegaralari — ofis rejasidan (CHIZILGAN devor yuzigacha).
const OPEN_AREA = { x0: -BUILDING.W / 2 + PERIM_VIS_HALF, x1: BUILDING.W / 2 - PERIM_VIS_HALF, z0: -ROOM_LINE + WALL_VIS_HALF, z1: ROOM_LINE - WALL_VIS_HALF };
function roomClip(key: string): Pool["clip"] {
  const r = ROOMS.find((x) => x.key === key)!;
  const { z0, z1 } = roomZ(r);
  return { x0: r.x0 + WALL_VIS_HALF, x1: r.x1 - WALL_VIS_HALF, z0: z0 + WALL_VIS_HALF, z1: z1 - WALL_VIS_HALF };
}
const NIGHT_POOLS: Pool[] = [
  ...CEILING_PANELS.map(([x, , z]): Pool => ({ x, y: FLOOR_Y, z, r: 4.4, color: "#ffe9c0", k: 0.16, clip: OPEN_AREA })),
  ...PENDANTS.map(([x, , z]): Pool => ({ x, y: FLOOR_Y, z, r: 3.2, color: "#ffd98a", k: 0.14, clip: OPEN_AREA })),
  // Server: sovuq ko'k "ma'lumot g'ori" hovuzi
  { x: -16, y: FLOOR_Y, z: -12.8, r: 6.5, color: "#4fa8ff", k: 0.2, clip: roomClip("server") },
  // Oshxona: neon yozuvdan pushti porlash — polda va orqa devorda
  { x: -5, y: FLOOR_Y, z: -13.6, r: 4.2, color: "#ff5c9d", k: 0.16, clip: roomClip("kitchen") },
  { x: -5, y: 1.9, z: -15.78, r: 3.2, color: "#ff5c9d", k: 0.2, face: "south" },
  // Kutubxona: to'q yog'och ustida iliq amber "sobor" nuri
  { x: -17, y: FLOOR_Y, z: 13, r: 6.5, color: "#ffb463", k: 0.2, clip: roomClip("library") },
];
const STANDING_LAMP_POOL: Pool[] = [{ x: 0, y: FLOOR_Y, z: 0, r: 3, color: "#ffd98a", k: 0.2 }];

// Bino ichki chegarasi — CHIZILGAN perimetr devor yuzigacha.
const INTERIOR = { x0: -BUILDING.W / 2 + PERIM_VIS_HALF, x1: BUILDING.W / 2 - PERIM_VIS_HALF, z0: -BUILDING.D / 2 + PERIM_VIS_HALF, z1: BUILDING.D / 2 - PERIM_VIS_HALF };
// Devor va mebel tagidagi kontakt qorong'iligi (arzon AO) — ofis rejasidan.
// Devorlar chizilgan yuzidan boshlanadi (to'qnashuv qalinligidan emas — aks
// holda devor bilan qorong'i tasma orasida ~4 sm yorug' chiziq qolardi).
// Mebel (S9-3): to'qnashuv to'rtburchaklari emas (ular zaxira bilan katta —
// tasma mebeldan uzoqda "suzib" turardi), KO'RINADIGAN taglik (SHADE_BASE);
// faqat polga yaxlit tegadigan buyumlar, torroq va yengilroq tasma.
const SHADE_SETS: ShadeSet[] = [
  { rects: wallRects(WALL_VIS_HALF, PERIM_VIS_HALF), width: 0.55, k: 0.28 },
  { rects: furnitureShadeRects(), width: 0.3, k: 0.22, fill: true },
];
// Plintus (qattiq devorlar — shisha old devorlarda pastki rels bor) va eshik ostonalari.
const BASEBOARD_C = "#6f6a63";
const BASEBOARDS = baseboardBoxes(wallRects(WALL_VIS_HALF, PERIM_VIS_HALF, false), INTERIOR);
const THRESHOLDS = thresholdBoxes();

// ── District palitrasi (0.1.5) ───────────────────────────────
// Muammo: eski pol ranglari hammasi och pastel edi — iso kameradan bir xil
// bej/kul bo'lib ko'rinardi ("generic quti" hissi). Yechim: har xonaga
// XARAKTERLI, kontrastli, lekin uyg'un pol. Pol rangi BEPUL (nur emas) va
// KUNDUZi ham ishlaydi — shu bois district identikasining asosi shu.
// Ranglar va xona chegaralari — ofis rejasidan (officeLayout.ts).
function RoomFloor({ k }: { k: string }) {
  const r = ROOMS.find((x) => x.key === k);
  if (!r) throw new Error(`unknown room ${k}`);
  const { z0, z1 } = roomZ(r);
  return <Floor x0={r.x0} x1={r.x1} z0={z0} z1={z1} c={DISTRICT[r.floor]} kind={r.surface} scale={r.surfaceScale} />;
}

// ── S9-2: tashqi devorga osilgan buyumlar devor bilan birga yashiriladi ──
const SIDES: PerimSide[] = ["back", "front", "left", "right"];
function hungSide(it: { type: string; x: number; z: number; ry?: number }): PerimSide | null {
  return WALL_HUNG.has(it.type) ? perimeterSide(it) : null;
}
// Iso'da kamera devor tashqarisiga o'tganda (devor shaffoflashganda, Room.tsx bilan
// bir qoida) guruh yashirinadi. Ichida o'z statik birlashmasi — draw call oz.
function WallSide({ side, deps, children }: { side: PerimSide; deps: unknown[]; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const fpv = useOffice((s) => s.cameraMode === "fpv");
  useFrame(({ camera }) => {
    const g = ref.current;
    if (g) g.visible = fpv || perimeterOpenCoord(side, camera.position.x, camera.position.z) <= 0;
  });
  return (
    <group ref={ref} userData={{ noBatch: true }}>
      <StaticBatch deps={deps}>{children}</StaticBatch>
    </group>
  );
}

export default function OfficeDecor() {
  // Devor rangi (mavzu) o'zgarsa — statik birlashma yangi rang bilan qayta quriladi.
  const wallColor = useLayout((st) => st.wallColor);
  // S9-2: iso'da ichki devorlar kesiladi (rejim almashganda birlashma qayta quriladi)
  const cut = useOffice((st) => st.cameraMode !== "fpv");
  return (
    <StaticBatch deps={[wallColor, cut]}>
      {/* Xonalarning old devorlari eshik bilan — ofis rejasidan (ROOMS) */}
      {ROOMS.map((r) => (r.glass ? <GlassWallX key={r.key} room={r} cut={cut} /> : <WallX key={r.key} room={r} cut={cut} />))}
      {/* ══════ YUQORI QATOR (z[-16,-9.5]) ══════ */}
      {/* Dividerlar */}
      {[-9, -1, 8, 15].map((x) => <DividerZ key={x} x={x} z0={-16} z1={-9.5} cut={cut} />)}

      {/* SERVER XONASI [-23,-9] */}
      <RoomFloor k="server" />

      {/* OSHXONA [-9,-1] */}
      <RoomFloor k="kitchen" />

      {/* MAJLIS [-1,8] */}
      <RoomFloor k="meeting" />
      {/* Akustik panellar bo'luvchi devorda (0.35–2.15 m) — iso kesimda yo'q */}
      {!cut && <AcousticPanels x={-1} zc={-12.75} felt="#2f3a44" wood="#a0784e" />}

      {/* XOJATXONA [8,15] */}
      <RoomFloor k="bathroom" />

      {/* SHISHA XONA A [15,23] */}
      <RoomFloor k="glassA" />

      {/* ══════ PAST QATOR (z[9.5,16]) ══════ */}
      {[-11, -3, 7, 15].map((x) => <DividerZ key={`b${x}`} x={x} z0={9.5} z1={16} cut={cut} />)}

      {/* KUTUBXONA [-23,-11] */}
      <RoomFloor k="library" />

      {/* FOKUS [-11,-3] */}
      <RoomFloor k="focus" />
      {!cut && <AcousticPanels x={-11} zc={12.75} felt="#3a463c" wood="#b08a5e" />}

      {/* DAM OLISH [-3,7] */}
      <RoomFloor k="lounge" />
      {/* TV — chap devorda (ROOM_FURNITURE "wallTV"; ilgari bu yerda, divan ortida edi) */}

      {/* SHISHA XONA B [7,15] — ofis */}
      <RoomFloor k="glassB" />

      {/* SHISHA XONA C [15,23] — majlis */}
      <RoomFloor k="glassC" />

      {/* ══════ MARKAZ — ochiq ish maydoni ══════ */}
      {/* Ochiq maydon mebeli — ofis rejasidan (OPEN_FURNITURE; to'siqlar ham shundan) */}
      {OPEN_FURNITURE.map((it, i) => <FurniturePiece key={`of${i}`} it={it} cut={cut} />)}
      {/* Xona belgilari — eshik yonida, joriy tilda */}
      <RoomSigns cut={cut} />
      {/* Xona jihozlari — ofis rejasidan (ROOM_FURNITURE) */}
      {ROOM_FURNITURE.map((it, i) => <FurniturePiece key={`rf${i}`} it={it} cut={cut} part={hungSide(it) ? "floor" : undefined} />)}
      {/* Xona dekori va devordagi rasmlar/soat — ofis rejasidan (ROOM_DECOR) */}
      {ROOM_DECOR.map((it, i) => <DecorPiece key={`rd${i}`} it={it} cut={cut} part={hungSide(it) ? "floor" : undefined} />)}
      {/* Tashqi devorlarga osilgan qismlar — har devor o'z guruhida (S9-2) */}
      {SIDES.map((side) => (
        <WallSide key={side} side={side} deps={[wallColor]}>
          {ROOM_FURNITURE.map((it, i) => (hungSide(it) === side ? <FurniturePiece key={`rfw${i}`} it={it} cut={cut} part="wall" /> : null))}
          {ROOM_DECOR.map((it, i) => (hungSide(it) === side ? <DecorPiece key={`rdw${i}`} it={it} cut={cut} part="wall" /> : null))}
        </WallSide>
      ))}
      {/* Agent stollari 4 ta klasterda (officeLayout CLUSTERS → SEATS) —
          Workstation chizadi. Shift panellari markaziy zona va yon tomonlarda
          (klasterlar ustida osma chiziqli lampalar bor). */}
      {CEILING_PANELS.map((p) => <CeilingPanel key={p.join()} p={p} />)}

      {/* Shift chiroqlari — ochiq ofis ustida (kechasi porlaydi) */}
      {PENDANTS.map((p) => <PendantLight key={p.join()} p={p} ry={Math.PI / 2} />)}
      {/* Stol klasterlari o'rtasidagi ajratkich ekranlar (o'rindiqlar Workstation'da) */}
      {CLUSTERS.map((c) => <ClusterDivider key={`${c.cx},${c.cz}`} c={c} />)}
      {/* Tungi nur dog'lari — barcha lampalar uchun BITTA mesh */}
      <LightPools pools={NIGHT_POOLS} />
      {/* Plintus + eshik ostonalari (statik — birlashmaga qo'shiladi) */}
      {BASEBOARDS.map((b, i) => <Box key={`bb${i}`} p={b.p} s={b.s} c={BASEBOARD_C} rough={0.6} />)}
      {THRESHOLDS.map((b, i) => <Box key={`th${i}`} p={b.p} s={b.s} c="#9aa0a8" rough={0.35} />)}
      {/* Devor tagidagi kontakt qorong'iligi — BITTA mesh */}
      <ContactShade sets={SHADE_SETS} y={0.026} clip={INTERIOR} />

      {/* Dekorativ gilamlar — xona mebeli ostida (yassi, yurishga xalaqit yo'q) */}
      <Rug p={[3, 0, 13.6]} w={5} d={3.6} c="#7d4a6b" accent="#a06a8c" />
      <Rug p={[-13.5, 0, 13]} w={4.2} d={3.2} c="#8a5a2e" accent="#b0824a" />
      <Rug p={[3.5, 0, -12.5]} w={4.6} d={3.6} c="#3f5e7a" accent="#5c82a0" />
      <Rug p={[19, 0, -12.8]} w={3.4} d={3} c="#4a6b4f" accent="#6a8f70" />
      <Rug p={[19, 0, 13]} w={3.4} d={3} c="#8a4038" accent="#ac5c52" />
    </StaticBatch>
  );
}
