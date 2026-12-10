"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useEffect, useImperativeHandle, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { insideSolid, romanHour, type District } from "@apollo/sim-core";
import type { Live, NpcPublic } from "@/lib/live";
import { BuildingMesh } from "./buildings";

export interface SceneHandle {
  /** The Historian's Note id for whatever is at the centre of the view, if anything. */
  inspect(): string | null;
}

const EYE = 1.65;
const WALK = 3.6;
const RUN = 6.4;
const TALK_RANGE = 5;

const NIGHT = new THREE.Color("#0b1226");
const DAWN = new THREE.Color("#e9a26b");
const DAY = new THREE.Color("#a9cbe6");
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Sun, sky colour, haze and torches, driven by the Roman seasonal clock. */
function Heavens({ live }: { live: RefObject<Live> }) {
  const sun = useRef<THREE.DirectionalLight>(null!);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const torches = useRef<THREE.Group>(null!);
  const stars = useRef<THREE.Group>(null!);
  const { scene } = useThree();
  const sky = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    scene.background = sky;
    scene.fog = new THREE.Fog(sky, 90, 520);
  }, [scene, sky]);

  useFrame(() => {
    const f = romanHour(live.current.clock).dayFraction;
    const e = Math.sin(Math.PI * f); // sun elevation proxy: >0 by day, <0 at night
    const light = smooth(-0.1, 0.25, e);
    sky.copy(NIGHT).lerp(DAWN, smooth(-0.12, 0.06, e)).lerp(DAY, smooth(0.02, 0.3, e));
    (scene.fog as THREE.Fog).color.copy(sky);
    if (e > -0.05) {
      // Rises in the east (+x), culminates to the south (+z), sets in the west.
      sun.current.position.set(Math.cos(Math.PI * f) * 220, Math.max(e, 0.04) * 200, 90);
      sun.current.color.set(e < 0.3 ? "#ffcf9a" : "#fff4de");
      sun.current.intensity = 0.25 + light * 2.4;
    } else {
      sun.current.position.set(-80, 160, -60); // moonlight
      sun.current.color.set("#8fa6d8");
      sun.current.intensity = 0.35;
    }
    hemi.current.intensity = 0.38 + light * 0.75;
    torches.current.visible = light < 0.5;
    stars.current.visible = light < 0.2;
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={["#dfe9f5", "#6b5a44", 1]} />
      <directionalLight ref={sun} />
      <group ref={stars}>
        <Stars radius={400} depth={40} count={1500} factor={6} fade speed={0} />
      </group>
      <group ref={torches}>
        {[[-58, 6], [-42, -30], [91, 30], [20, -24]].map(([x, z], i) => (
          <group key={i} position={[x!, 0, z!]}>
            <mesh position={[0, 1.1, 0]}>
              <cylinderGeometry args={[0.06, 0.08, 2.2, 6]} />
              <meshStandardMaterial color="#3b2c1c" />
            </mesh>
            <mesh position={[0, 2.35, 0]}>
              <sphereGeometry args={[0.18, 8, 8]} />
              <meshBasicMaterial color="#ffb347" />
            </mesh>
            <pointLight position={[0, 2.5, 0]} color="#ff9a3c" intensity={60} distance={32} decay={1.6} />
          </group>
        ))}
      </group>
    </>
  );
}

function Ground({ district }: { district: District }) {
  const b = district.bounds;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, -40]}>
        <planeGeometry args={[900, 900]} />
        <meshStandardMaterial color="#8d7f66" roughness={1} />
      </mesh>
      {/* Travertine paving of the Forum square; white marble in the Forum of Augustus. */}
      <mesh rotation-x={-Math.PI / 2} position={[2, 0, -1]}>
        <planeGeometry args={[150, 62]} />
        <meshStandardMaterial color="#cfc6b0" roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[40, 0.01, -140]}>
        <planeGeometry args={[60, 96]} />
        <meshStandardMaterial color="#ddd5c6" roughness={0.9} />
      </mesh>
      {/* Sacra Via: dark basalt paving */}
      <mesh rotation-x={-Math.PI / 2} position={[105, 0.01, 20]}>
        <planeGeometry args={[58, 7]} />
        <meshStandardMaterial color="#5f5a55" roughness={1} />
      </mesh>
      {/* Capitoline hill to the west with the great temple of Jupiter; Palatine to the south. */}
      <mesh position={[-185, 14, -10]}>
        <boxGeometry args={[120, 28, 260]} />
        <meshStandardMaterial color="#7d7a5c" roughness={1} />
      </mesh>
      <group position={[-170, 28, 60]}>
        <mesh position={[0, 9, 0]}>
          <boxGeometry args={[50, 18, 56]} />
          <meshStandardMaterial color="#e3d9c2" />
        </mesh>
        <mesh position={[0, 22, 0]} rotation-x={-Math.PI / 2} scale={[1, 1, 0.4]}>
          <cylinderGeometry args={[30, 30, 58, 3]} />
          <meshStandardMaterial color="#a8553a" />
        </mesh>
      </group>
      <mesh position={[40, 10, b.maxZ + 80]}>
        <boxGeometry args={[320, 20, 140]} />
        <meshStandardMaterial color="#84805e" roughness={1} />
      </mesh>
      {[-40, 10, 70, 120].map((x, i) => (
        <mesh key={i} position={[x, 24, b.maxZ + 40 + (i % 2) * 14]}>
          <boxGeometry args={[26, 8, 18]} />
          <meshStandardMaterial color={i % 2 ? "#d8c6a4" : "#cdb48c"} />
        </mesh>
      ))}
    </group>
  );
}

function Figure({ color, accent, toga, skin = "#c69a78" }: { color: string; accent: string | null; toga: boolean; skin?: string }) {
  return (
    <group>
      <mesh position={[0, 0.78, 0]}>
        <capsuleGeometry args={[0.24, toga ? 0.95 : 0.8, 4, 10]} />
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
      {accent && (
        <mesh position={[toga ? 0.06 : 0, toga ? 0.8 : 1.12, toga ? 0.2 : 0]} rotation-z={toga ? 0.5 : 0}>
          <boxGeometry args={toga ? [0.1, 1.15, 0.12] : [0.56, 0.16, 0.5]} />
          <meshStandardMaterial color={accent} />
        </mesh>
      )}
      <mesh position={[0, 1.56, 0]}>
        <sphereGeometry args={[0.16, 10, 10]} />
        <meshStandardMaterial color={skin} />
      </mesh>
    </group>
  );
}

function Npcs({ live, npcs, onNear, labels }: { live: RefObject<Live>; npcs: NpcPublic[]; onNear: (id: string | null) => void; labels: RefObject<Map<string, HTMLDivElement>> }) {
  const groups = useRef(new Map<string, THREE.Group>());
  const v = useMemo(() => new THREE.Vector3(), []);
  const near = useRef<string | null>(null);

  useFrame((state, dt) => {
    const { player } = live.current;
    let best: string | null = null;
    let bestDist = TALK_RANGE;
    for (const n of npcs) {
      const g = groups.current.get(n.id);
      if (!g) continue;
      const target = live.current.npcs.get(n.id);
      g.visible = !!target;
      const label = labels.current.get(n.id);
      if (!target) {
        if (label) label.style.display = "none";
        continue;
      }
      // First sight, or a long jump (re-entering the district): snap instead of gliding.
      if (Math.hypot(target.x - g.position.x, target.z - g.position.z) > 12) g.position.set(target.x, 0, target.z);
      const k = Math.min(1, dt * 8);
      g.position.x += (target.x - g.position.x) * k;
      g.position.z += (target.z - g.position.z) * k;
      const dist = Math.hypot(g.position.x - player.x, g.position.z - player.z);
      // Standing people turn to face someone who comes up to them.
      const want = !target.m && dist < TALK_RANGE ? Math.atan2(player.x - g.position.x, player.z - g.position.z) : target.h;
      g.rotation.y += Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y)) * k;
      g.position.y = target.m ? Math.abs(Math.sin(state.clock.elapsedTime * 7 + g.position.x)) * 0.05 : 0;
      if (label) {
        // Project the point above the head to the screen and move the DOM label there.
        v.set(g.position.x, 2.05, g.position.z).project(state.camera);
        const shown = dist < 45 && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
        label.style.display = shown ? "block" : "none";
        if (shown) label.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * state.size.width}px, ${((1 - v.y) / 2) * state.size.height}px)`;
      }
      if (dist < bestDist) {
        bestDist = dist;
        best = n.id;
      }
    }
    if (best !== near.current) {
      near.current = best;
      onNear(best);
    }
  });

  return (
    <>
      {npcs.map((n) => (
        <group key={n.id} visible={false} ref={(g) => { if (g) groups.current.set(n.id, g); }}>
          <Figure color={n.color} accent={n.accent} toga={n.toga} />
        </group>
      ))}
    </>
  );
}

const CROWD_ZONES = [
  { minX: -56, maxX: 64, minZ: -24, maxZ: 22, n: 46 },
  { minX: 14, maxX: 66, minZ: -138, maxZ: -98, n: 12 },
];
const TUNICS = ["#a08462", "#8a6f4e", "#b9a27a", "#6f5a44", "#9a7b5c", "#c9b99a", "#7d6a58", "#8c5a44", "#5f6b55"];

/**
 * Background passers-by. They are scenery owned by the renderer, not simulated people:
 * they cannot be spoken to and the simulation core does not know about them.
 */
function Crowd({ live }: { live: RefObject<Live> }) {
  const mesh = useRef<THREE.InstancedMesh>(null!);
  const walkers = useMemo(() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    return CROWD_ZONES.flatMap((z) =>
      Array.from({ length: z.n }, () => {
        const pick = () => ({ x: z.minX + rnd() * (z.maxX - z.minX), z: z.minZ + rnd() * (z.maxZ - z.minZ) });
        const p = pick();
        return { ...p, to: pick(), pick, speed: 0.8 + rnd() * 0.7, pause: rnd() * 20, color: TUNICS[Math.floor(rnd() * TUNICS.length)]!, h: 0.92 + rnd() * 0.16 };
      }),
    );
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  // Body and head in one geometry; vertex colours keep the head skin-toned under the instance tint.
  const geometry = useMemo(() => {
    const body = new THREE.CapsuleGeometry(0.23, 0.8, 3, 8).translate(0, -0.12, 0);
    const head = new THREE.SphereGeometry(0.15, 8, 8).translate(0, 0.72, 0);
    const paint = (g: THREE.BufferGeometry, c: [number, number, number]) =>
      g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position!.count }, () => c).flat(), 3));
    paint(body, [1, 1, 1]);
    paint(head, [1.25, 1.0, 0.85]);
    return mergeGeometries([body, head])!;
  }, []);

  useEffect(() => {
    const c = new THREE.Color();
    walkers.forEach((w, i) => mesh.current.setColorAt(i, c.set(w.color)));
    mesh.current.instanceColor!.needsUpdate = true;
  }, [walkers]);

  useFrame((_, dt) => {
    const hour = romanHour(live.current.clock);
    // Business fills the Forum from the second hour and thins after the ninth; few people at night.
    const busy = hour.period === "night" ? 0.06 : hour.hora <= 1 ? 0.35 : hour.hora <= 8 ? 1 : hour.hora <= 10 ? 0.5 : 0.2;
    const count = Math.round(walkers.length * busy);
    walkers.forEach((w, i) => {
      if (w.pause > 0) w.pause -= dt;
      else {
        const dx = w.to.x - w.x;
        const dz = w.to.z - w.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.5) {
          w.to = w.pick();
          w.pause = 2 + ((i * 37) % 17);
        } else {
          w.x += (dx / dist) * w.speed * dt;
          w.z += (dz / dist) * w.speed * dt;
        }
      }
      dummy.position.set(w.x, i < count ? 0.82 * w.h : -50, w.z);
      dummy.scale.set(1, w.h, 1);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, walkers.length]} frustumCulled={false}>
      <meshStandardMaterial roughness={1} vertexColors />
    </instancedMesh>
  );
}

function Player({ live, district, onMove }: { live: RefObject<Live>; district: District; onMove: (x: number, z: number, heading: number) => void }) {
  const { camera, gl } = useThree();
  const body = useRef<THREE.Group>(null!);
  const lastSent = useRef(0);

  useEffect(() => {
    const el = gl.domElement;
    const onMouse = (e: MouseEvent) => {
      if (document.pointerLockElement !== el) return;
      const p = live.current.player;
      p.heading -= e.movementX * 0.0024;
      p.pitch = Math.max(-1.2, Math.min(1.2, p.pitch - e.movementY * 0.0024));
    };
    const onClick = () => {
      if (!live.current.frozen && document.pointerLockElement !== el) el.requestPointerLock?.();
    };
    document.addEventListener("mousemove", onMouse);
    el.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("mousemove", onMouse);
      el.removeEventListener("click", onClick);
    };
  }, [gl, live]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const { player: p, keys, frozen } = live.current;
    if (live.current.correction) {
      Object.assign(p, live.current.correction);
      live.current.correction = null;
    }
    if (!frozen) {
      if (keys.has("arrowleft")) p.heading += dt * 1.9;
      if (keys.has("arrowright")) p.heading -= dt * 1.9;
      const fwd = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
      const side = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0);
      if (fwd || side) {
        const speed = (keys.has("shift") ? RUN : WALK) * dt / Math.hypot(fwd, side);
        const fx = Math.sin(p.heading);
        const fz = Math.cos(p.heading);
        const dx = (fx * fwd - fz * side) * speed;
        const dz = (fz * fwd + fx * side) * speed;
        const b = district.bounds;
        const ok = (x: number, z: number) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && !insideSolid(district, x, z);
        // Slide along walls: try each axis on its own.
        if (ok(p.x + dx, p.z)) p.x += dx;
        if (ok(p.x, p.z + dz)) p.z += dz;
      }
    }
    const dir = new THREE.Vector3(Math.sin(p.heading) * Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.heading) * Math.cos(p.pitch));
    if (live.current.thirdPerson) {
      camera.position.set(p.x - Math.sin(p.heading) * 5.5, EYE + 2.2 - p.pitch * 2, p.z - Math.cos(p.heading) * 5.5);
      camera.lookAt(p.x, EYE, p.z);
    } else {
      camera.position.set(p.x, EYE, p.z);
      camera.lookAt(p.x + dir.x, EYE + dir.y, p.z + dir.z);
    }
    body.current.visible = live.current.thirdPerson;
    body.current.position.set(p.x, 0, p.z);
    body.current.rotation.y = p.heading;

    if (state.clock.elapsedTime - lastSent.current > 0.1) {
      lastSent.current = state.clock.elapsedTime;
      onMove(p.x, p.z, p.heading);
    }
  });

  return (
    <group ref={body} visible={false}>
      <Figure color="#7c8a6a" accent="#4d5a40" toga={false} />
    </group>
  );
}

function World({ live, district, npcs, onNear, onMove, handle, labels }: SceneProps) {
  const buildings = useRef<THREE.Group>(null!);
  const { camera } = useThree();
  const ray = useMemo(() => new THREE.Raycaster(undefined, undefined, 0.1, 260), []);

  useImperativeHandle(handle, () => ({
    inspect() {
      ray.setFromCamera(new THREE.Vector2(0, live.current.thirdPerson ? 0.15 : 0), camera);
      for (const hit of ray.intersectObjects(buildings.current.children, true)) {
        let o: THREE.Object3D | null = hit.object;
        while (o && !o.userData.noteId) o = o.parent;
        if (o?.userData.noteId) return o.userData.noteId as string;
      }
      return null;
    },
  }));

  return (
    <>
      <Heavens live={live} />
      <Ground district={district} />
      <group ref={buildings}>
        {district.buildings.map((b) => <BuildingMesh key={b.id} b={b} />)}
      </group>
      <Crowd live={live} />
      <Npcs live={live} npcs={npcs} onNear={onNear} labels={labels} />
      <Player live={live} district={district} onMove={onMove} />
    </>
  );
}

interface SceneProps {
  live: RefObject<Live>;
  district: District;
  npcs: NpcPublic[];
  onNear: (id: string | null) => void;
  onMove: (x: number, z: number, heading: number) => void;
  handle: RefObject<SceneHandle | null>;
  labels: RefObject<Map<string, HTMLDivElement>>;
}

export default function Scene(props: SceneProps) {
  return (
    <Canvas camera={{ fov: 68, near: 0.1, far: 900 }} dpr={[1, 1.75]} gl={{ antialias: true }}>
      <World {...props} />
    </Canvas>
  );
}
