import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { useLayout } from "../layoutStore";
import type { CameraMode } from "../store";
import { useDaylight } from "./daylight";
import { BUILDING, PERIM_VIS_HALF, perimeterOpenCoord } from "./officeLayout";
import { FLOOR_TEX_SIZE, floorGeometry, floorTexture } from "./textures";

// ── Ofis xonasi — dollhouse (yopiq bino, iso'da near-devorlar yashirin) ──
// Bino o'lchami — ofis rejasidan (officeLayout.ts).
export const ROOM = BUILDING;

// Rangni och/to'q qilish (mavzu devorlari uchun).
function shade(hex: string, amt: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const cl = (v: number) => Math.max(0, Math.min(255, v));
  const r = cl(((n >> 16) & 255) + amt), g = cl(((n >> 8) & 255) + amt), b = cl((n & 255) + amt);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

// Atrof-muhit xaritasi (IBL) — three'ning RoomEnvironment sahnasidan BIR MARTA
// yasaladi (lokal, tarmoq/tekstura fayli yo'q → CSP bilan mos). PBR
// materiallarga yumshoq to'ldiruvchi yorug'lik va aks beradi: "yassi" ambient
// o'rnini egallaydi. Kuchi kun/tun bo'yicha (scene.environmentIntensity).
function EnvironmentLight({ intensity }: { intensity: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const tex = pmrem.fromScene(room, 0.04).texture;
    scene.environment = tex;
    pmrem.dispose();
    room.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) (m.material as THREE.Material).dispose();
    });
    return () => {
      if (scene.environment === tex) scene.environment = null;
      tex.dispose();
    };
  }, [gl, scene]);
  useEffect(() => {
    scene.environmentIntensity = intensity;
  }, [scene, intensity]);
  return null;
}

// Kun/tun yorug'ligi — parametrlar useDaylight store'dan, real soatdan ~30s'da
// yangilanadi (soat sekin o'zgargani uchun snap sezilmaydi). Fon rangi ham shundan.
function Daylight() {
  const params = useDaylight((s) => s.params);
  const refresh = useDaylight((s) => s.refresh);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 30000);
    return () => clearInterval(t);
  }, [refresh]);
  return (
    <>
      <color attach="background" args={[params.sky]} />
      <EnvironmentLight intensity={params.env} />
      <ambientLight intensity={params.ambient} />
      <hemisphereLight args={["#ffffff", "#c9c2b2", params.hemi]} />
      <directionalLight
        // Quyosh YONDAN (−x, +z), ~38° balandlik. Iso kamera (+x, +z) tomonida —
        // avval quyosh ham shu tomonda edi: har soya obyekt ORTIGA yashirinardi
        // va ko'rinadigan ikki yon yuz bir xil yorug' (yassi) edi. Endi soyalar
        // obyektning o'ng tomoniga tushadi, +z yuzi yorug', +x yuzi soyada.
        position={[-8, 13, 14]}
        intensity={params.dirI}
        color={params.dir}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-radius={4}
        shadow-normalBias={0.02}
        shadow-bias={-0.0002}
      />
      {/* Iliq qaytaruvchi nur (pol/devordan aks — CG "yassi" ko'rinishni yumshatadi) */}
      <directionalLight position={[-10, 6, -8]} intensity={params.dirI * 0.2} color="#ffe6c4" />
    </>
  );
}

// ── Dinamik devor shaffofligi (Sims/Habbo "dollhouse cutaway") ──────
// Kvadrat bino: 4 perimetr devor. Iso kamera aylanadi — QAYSI 2 devor kamera
// bilan ofis o'rtasi orasida qolsa (ya'ni bizga TASHQI yuzi qaragan), o'shalar
// shaffof bo'ladi (ichi ko'rinsin). Qolgan 2 devorning ICHKI yuzi bizga
// qaragani uchun ular QATTIQ fon bo'lib turadi. FPV'da hammasi zich.
const GHOST = 0.16; // ochiq (near) devor shaffofligi
const SOLID = 1.0; // yopiq (far) devor
// Shift butun ichkini QOPLAYDI — shuning uchun devor GHOST'idan pastroq (aks
// holda butun ofis xira ko'rinardi). Faqat "yopiq bino" hissi + lampalar joyi.
const CEIL_GHOST = 0.28;
const FADE = 7; // silliq o'tish oralig'i (kamera koordinatasi bo'yicha)
function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
// openCoord > 0 → devorning tashqi yuzi kameraga qaragan (near) → shaffof.
function applyWall(m: THREE.MeshStandardMaterial | null, openCoord: number): void {
  if (!m) return;
  const t = smoothstep(-FADE, FADE, openCoord);
  const op = SOLID + (GHOST - SOLID) * t;
  m.opacity = op;
  const tr = op < 0.985;
  if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } // toggle → recompile
  m.depthWrite = op > 0.6; // qattiq bo'lsa chuqurlik yozadi (fon), shaffofda yo'q
}

export default function Room({ mode }: { mode: CameraMode }) {
  const { W, D, WH } = ROOM;
  const fpv = mode === "fpv";
  const floorColor = useLayout((s) => s.floorColor);
  const wallColor = useLayout((s) => s.wallColor);
  const wallMat = wallColor ?? "#dcd3c2";
  // Yon devorlar biroz to'qroq (chuqurlik hissi) — mavzu rangidan hosila.
  const sideWall = wallColor ? shade(wallColor, -10) : "#d2c9b7";

  const baseFloorGeo = useMemo(() => floorGeometry(-W / 2, W / 2, -D / 2, D / 2, FLOOR_TEX_SIZE.concrete), [W, D]);
  const zoneFloorGeo = useMemo(() => floorGeometry(-15, 15, -7, 7, FLOOR_TEX_SIZE.carpet), []);
  // Shift — dunyo UV'li tekislik (0.6 m panel to'ri uchun; tekstura faqat FPV'da).
  const ceilingGeo = useMemo(() => floorGeometry(-W / 2, W / 2, -D / 2, D / 2, FLOOR_TEX_SIZE.tile * 2), [W, D]);
  const backM = useRef<THREE.MeshStandardMaterial>(null);
  const frontM = useRef<THREE.MeshStandardMaterial>(null);
  const leftM = useRef<THREE.MeshStandardMaterial>(null);
  const rightM = useRef<THREE.MeshStandardMaterial>(null);
  const ceilM = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ camera }) => {
    if (fpv) {
      for (const r of [backM, frontM, leftM, rightM]) {
        const m = r.current;
        if (m) { m.opacity = 1; m.transparent = false; m.depthWrite = true; }
      }
      // FPV'da ichkaridan yuqoriga qaralganda shift QATTIQ ko'rinsin — va
      // osma shift panellari to'ri (S8-4) bilan.
      const c = ceilM.current;
      if (c) {
        c.opacity = 1; c.transparent = false; c.depthWrite = true;
        if (!c.map) { c.map = floorTexture("tile"); c.needsUpdate = true; }
      }
      return;
    }
    // Shift — iso'da kamera DOIM undan yuqorida (tashqi yuzi bizga qaragan) →
    // devorlardagi "near" holat kabi hamisha GHOST. Shunda ofis yopiq bino'dek
    // ko'rinadi va lampalar shiftga o'rnashadi, lekin ichi baribir ko'rinadi.
    if (ceilM.current) { ceilM.current.opacity = CEIL_GHOST; ceilM.current.transparent = true; ceilM.current.depthWrite = false; }
    // Iso'da panel to'ri yo'q: yarim shaffof shift orqali butun sahna ustida xira
    // setka bo'lib ko'rinardi. (Rejim almashganda bir marta qayta kompilyatsiya.)
    if (ceilM.current && ceilM.current.map) { ceilM.current.map = null; ceilM.current.needsUpdate = true; }
    const cx = camera.position.x, cz = camera.position.z;
    // Devor FAQAT kamera uning TASHQARISIGA (±D/2 / ±W/2) o'tganda shaffof
    // bo'ladi (tashqi yuzi ko'ringanda). Aks holda ichki yuzi ko'rinadi → qattiq
    // fon. Chegara 0'da EMAS, devor pozitsiyasida — shu bois face-on ko'rinishda
    // uzoq devorlar to'g'ri qattiq qoladi.
    // (Devorga osilgan buyumlar ham shu qoida bilan yashiriladi — OfficeDecor WallSide.)
    applyWall(backM.current, perimeterOpenCoord("back", cx, cz)); // orqa (z=-D/2): kamera z<-D/2 → shaffof
    applyWall(frontM.current, perimeterOpenCoord("front", cx, cz)); // old  (z=+D/2): kamera z>+D/2 → shaffof
    applyWall(leftM.current, perimeterOpenCoord("left", cx, cz)); // chap (x=-W/2): kamera x<-W/2 → shaffof
    applyWall(rightM.current, perimeterOpenCoord("right", cx, cz)); // o'ng (x=+W/2): kamera x>+W/2 → shaffof
  });

  return (
    <group>
      {/* Yorug'lik — kun/tun sikliga bog'liq (Daylight). Soya-kamerasi butun
          xonani qamraydi (x=±23, z=±16 dan tashqaridagi mebel ham soya beradi). */}
      <Daylight />

      {/* Pol — z-fight bo'lmasin uchun markaziy zona polygonOffset bilan. Naqsh
          (S8-3): umumiy pol — silliqlangan beton, ish zonasi — gilam plitkasi
          (mavzu rangi × naqsh; UV dunyo koordinatasida). */}
      <mesh geometry={baseFloorGeo} receiveShadow>
        <meshStandardMaterial color="#e9e2d2" roughness={0.68} metalness={0.04} map={floorTexture("concrete")} />
      </mesh>
      <mesh geometry={zoneFloorGeo} position={[0, 0.012, 0]} receiveShadow>
        <meshStandardMaterial color={floorColor ?? "#d8c7a8"} roughness={0.95} metalness={0} map={floorTexture("carpet")} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>

      {/* ── Perimetr devorlar (4 tomon) — dinamik shaffoflik useFrame'da ── */}
      <mesh position={[0, WH / 2, -D / 2]} receiveShadow>
        <boxGeometry args={[W, WH, PERIM_VIS_HALF * 2]} />
        <meshStandardMaterial ref={backM} color={wallMat} roughness={1} transparent opacity={SOLID} />
      </mesh>
      <mesh position={[0, WH / 2, D / 2]} receiveShadow>
        <boxGeometry args={[W, WH, PERIM_VIS_HALF * 2]} />
        <meshStandardMaterial ref={frontM} color={wallMat} roughness={1} transparent opacity={GHOST} depthWrite={false} />
      </mesh>
      <mesh position={[-W / 2, WH / 2, 0]} receiveShadow>
        <boxGeometry args={[PERIM_VIS_HALF * 2, WH, D]} />
        <meshStandardMaterial ref={leftM} color={sideWall} roughness={1} transparent opacity={SOLID} />
      </mesh>
      <mesh position={[W / 2, WH / 2, 0]} receiveShadow>
        <boxGeometry args={[PERIM_VIS_HALF * 2, WH, D]} />
        <meshStandardMaterial ref={rightM} color={sideWall} roughness={1} transparent opacity={GHOST} depthWrite={false} />
      </mesh>

      {/* Shift (tepa yuza) — devorlar kabi dollhouse: iso'da GHOST (ichini
          ko'rasiz), FPV'da qattiq. raycast=null → butun ichkini qoplasa ham
          agent/stol bosishlariga xalaqit bermaydi (bosish undan o'tib ketadi). */}
      <mesh position={[0, WH, 0]} geometry={ceilingGeo} raycast={() => null}>
        <meshStandardMaterial ref={ceilM} color="#eae4d6" roughness={1} side={2} transparent opacity={CEIL_GHOST} depthWrite={false} />
      </mesh>
    </group>
  );
}
