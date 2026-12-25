import { PerspectiveCamera, PointerLockControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useSettings } from "../settings";
import { useOffice } from "../store";
import { blocked, slide } from "./collision";
import { entrySpot, fovFor, glide, RUN_SPEED, WALK_SPEED, type Spot, WalkKeys } from "./fpvMotion";
import { FPV_BOUNDS, FPV_START } from "./officeLayout";

// ── Ichki "yurib kuzatish" (birinchi shaxs) + QATTIQ to'qnashuv ──
// Sichqoncha bilan qarash (bosib lock), WASD yurish. Devor/oyna/mebeldan
// o'tmaydi (AABB to'siqlar), devor bo'ylab sirg'anadi.

// Chegara — ofis rejasidan (perimetrdan 0.6 ichkarida).
const BOUND_X = FPV_BOUNDS.x;
const BOUND_Z = FPV_BOUNDS.z;
const EYE = 1.65;
const RAD = 0.4;

// Standart kirish joyi — biroz pastga qaragan (pitch −0.22)
const ENTRY: Spot = { ...FPV_START, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.22, 0, 0)).toArray() as Spot["q"] };
// Oxirgi turgan joy — panel ochiq turguncha (diskka yozilmaydi)
let lastSpot: Spot | null = null;

export default function FirstPersonView() {
  const [start] = useState(() => entrySpot(lastSpot, ENTRY, (x, z) => !blocked(x, z, RAD)));
  const keys = useRef(new WalkKeys());
  const setCameraMode = useOffice((s) => s.setCameraMode);
  const lookSpeed = useSettings((s) => s.lookSpeed);
  const fov = useThree((s) => fovFor(s.size.width / s.size.height));
  useEffect(() => {
    const k = keys.current;
    const down = (e: KeyboardEvent) => k.down(e);
    const up = (e: KeyboardEvent) => k.up(e);
    const clear = () => k.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
    };
  }, []);

  // Esc (pointer-lock chiqishi) → iso'ga qaytamiz — "Esc chiqish" maslahati
  // haqiqatan ishlasin (avval faqat sichqonni ozod qilardi).
  useEffect(() => {
    let wasLocked = false;
    const onChange = () => {
      if (document.pointerLockElement) wasLocked = true;
      else if (wasLocked) {
        wasLocked = false;
        setCameraMode("iso");
      }
    };
    document.addEventListener("pointerlockchange", onChange);
    return () => document.removeEventListener("pointerlockchange", onChange);
  }, [setCameraMode]);

  const dir = useRef(new THREE.Vector3());
  const right = useRef(new THREE.Vector3());
  const move = useRef(new THREE.Vector3());
  const vel = useRef({ x: 0, z: 0 }); // joriy tezlik (m/s)

  useFrame(({ camera }, delta) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return; // iso kamera hali almashmagan
    const { fwd, side } = keys.current.axes();
    const dt = Math.min(delta, 0.05);
    camera.getWorldDirection(dir.current);
    dir.current.y = 0;
    dir.current.normalize();
    right.current.crossVectors(dir.current, camera.up).normalize();

    move.current.set(0, 0, 0);
    move.current.addScaledVector(dir.current, fwd).addScaledVector(right.current, side);

    if (move.current.lengthSq() > 1e-6) move.current.normalize().multiplyScalar(keys.current.running ? RUN_SPEED : WALK_SPEED);
    const v = vel.current;
    v.x = glide(v.x, move.current.x, dt);
    v.z = glide(v.z, move.current.z, dt);

    if (v.x !== 0 || v.z !== 0) {
      const res = slide(camera.position.x, camera.position.z, v.x * dt, v.z * dt, RAD);
      // Devorga tiralganda o'sha o'qdagi tezlik yo'qoladi (burilganda "otilib" ketmasin)
      if (res.x === camera.position.x) v.x = 0;
      if (res.z === camera.position.z) v.z = 0;
      camera.position.x = THREE.MathUtils.clamp(res.x, -BOUND_X, BOUND_X);
      camera.position.z = THREE.MathUtils.clamp(res.z, -BOUND_Z, BOUND_Z);
    }
    camera.position.y = EYE;
    lastSpot = { x: camera.position.x, z: camera.position.z, q: camera.quaternion.toArray() as Spot["q"] };
  });

  return (
    <>
      <PerspectiveCamera makeDefault fov={fov} position={[start.x, EYE, start.z]} quaternion={start.q} near={0.1} far={200} />
      {/* Faqat SAHNAGA bosilganda qulflanadi: usiz butun hujjatdagi bosish (sozlamalar,
          qidiruv tugmasi) ham sichqonchani qulflab qo'yardi */}
      <PointerLockControls selector="[data-scene] canvas" pointerSpeed={lookSpeed} />
    </>
  );
}
