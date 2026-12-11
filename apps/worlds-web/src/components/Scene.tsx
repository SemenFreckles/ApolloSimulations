"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useEffect, useImperativeHandle, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { insideSolid, romanHour, type District } from "@apollo/sim-core";
import { busyAt, type Live, type NpcPublic, type SceneInfo } from "@/lib/live";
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
function Heavens({ live, district }: { live: RefObject<Live>; district: District }) {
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
    const hour = romanHour(live.current.clock);
    const f = hour.dayFraction;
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
    const p = live.current.player;
    live.current.audio?.update(p.x, p.z, p.heading, light, busyAt(hour));
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={["#dfe9f5", "#6b5a44", 1]} />
      <directionalLight ref={sun} />
      <group ref={stars}>
        <Stars radius={400} depth={40} count={1500} factor={6} fade speed={0} />
      </group>
      <group ref={torches}>
        {district.dressing.torches.map(([x, z], i) => (
          <group key={i} position={[x, 0, z]}>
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
  const { ground } = district.dressing;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, 0]}>
        <planeGeometry args={[1400, 1400]} />
        <meshStandardMaterial color={ground.color} roughness={1} />
      </mesh>
      {ground.patches.map((p, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[p.x, -0.02 + i * 0.004, p.z]}>
          <planeGeometry args={[p.w, p.d]} />
          <meshStandardMaterial color={p.color} roughness={p.water ? 0.3 : 0.95} />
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

/** Body and head in one geometry; vertex colours keep the head skin-toned under the instance tint. */
function figureGeometry() {
  const body = new THREE.CapsuleGeometry(0.23, 0.8, 3, 8).translate(0, -0.12, 0);
  const head = new THREE.SphereGeometry(0.15, 8, 8).translate(0, 0.72, 0);
  const paint = (g: THREE.BufferGeometry, c: [number, number, number]) =>
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position!.count }, () => c).flat(), 3));
  paint(body, [1, 1, 1]);
  paint(head, [1.25, 1.0, 0.85]);
  return mergeGeometries([body, head])!;
}

/** Other real people. Their names are drawn by the HUD in white, to tell them from simulated people. */
function Others({ live, others, onNear, labels }: { live: RefObject<Live>; others: { id: string; color: string }[]; onNear: (id: string | null) => void; labels: RefObject<Map<string, HTMLDivElement>> }) {
  const groups = useRef(new Map<string, THREE.Group>());
  const v = useMemo(() => new THREE.Vector3(), []);
  const near = useRef<string | null>(null);

  useFrame((state, dt) => {
    const { player } = live.current;
    let best: string | null = null;
    let bestDist = TALK_RANGE;
    for (const o of others) {
      const g = groups.current.get(o.id);
      const target = live.current.others.get(o.id);
      const label = labels.current.get(o.id);
      // Someone inside our personal space, when the boundary is on, fades from view.
      const shown = !!target && !live.current.hidden.has(o.id);
      if (g) g.visible = shown;
      if (!g || !target || !shown) {
        if (label) label.style.display = "none";
        continue;
      }
      if (Math.hypot(target.x - g.position.x, target.z - g.position.z) > 12) g.position.set(target.x, 0, target.z);
      const k = Math.min(1, dt * 10);
      const moved = Math.hypot(target.x - g.position.x, target.z - g.position.z) > 0.05;
      g.position.x += (target.x - g.position.x) * k;
      g.position.z += (target.z - g.position.z) * k;
      g.rotation.y += Math.atan2(Math.sin(target.h - g.rotation.y), Math.cos(target.h - g.rotation.y)) * k;
      g.position.y = moved ? Math.abs(Math.sin(state.clock.elapsedTime * 8 + g.position.x)) * 0.05 : 0;
      const dist = Math.hypot(g.position.x - player.x, g.position.z - player.z);
      if (label) {
        v.set(g.position.x, 2.05, g.position.z).project(state.camera);
        const visible = dist < 60 && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
        label.style.display = visible ? "block" : "none";
        if (visible) label.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * state.size.width}px, ${((1 - v.y) / 2) * state.size.height}px)`;
      }
      if (dist < bestDist) {
        bestDist = dist;
        best = o.id;
      }
    }
    if (best !== near.current) {
      near.current = best;
      onNear(best);
    }
  });

  return (
    <>
      {others.map((o) => (
        <group key={o.id} visible={false} ref={(g) => { if (g) groups.current.set(o.id, g); else groups.current.delete(o.id); }}>
          <Figure color={o.color} accent={null} toga={false} />
        </group>
      ))}
    </>
  );
}

/**
 * The crowd at a staged public event: scenery, like the passers-by. Its size and where it
 * stands are part of the reconstruction described in the scene's Historian's Note.
 */
function Gathering({ district, crowd }: { district: District; crowd: SceneInfo["crowd"] }) {
  const mesh = useRef<THREE.InstancedMesh>(null!);
  const geometry = useMemo(figureGeometry, []);
  const people = useMemo(() => {
    let seed = 99;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const list: { x: number; z: number; h: number; face: number; color: string; phase: number }[] = [];
    for (let tries = 0; list.length < crowd.n && tries < crowd.n * 6; tries++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * crowd.r;
      const x = crowd.x + Math.cos(a) * d;
      const z = crowd.z + Math.sin(a) * d;
      if (insideSolid(district, x, z, 0.6)) continue;
      // Mostly togas and holiday whites, with working clothes among them.
      const color = rnd() < 0.45 ? "#e4dccb" : TUNICS[Math.floor(rnd() * TUNICS.length)]!;
      list.push({ x, z, h: 0.92 + rnd() * 0.16, face: Math.atan2(crowd.x - x, crowd.z - z) + (rnd() - 0.5), color, phase: rnd() * 6 });
    }
    return list;
  }, [district, crowd]);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const c = new THREE.Color();
    people.forEach((p, i) => mesh.current.setColorAt(i, c.set(p.color)));
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [people]);

  useFrame((state) => {
    people.forEach((p, i) => {
      dummy.position.set(p.x, 0.82 * p.h + Math.max(0, Math.sin(state.clock.elapsedTime * 1.3 + p.phase) - 0.92) * 0.6, p.z);
      dummy.rotation.y = p.face + Math.sin(state.clock.elapsedTime * 0.4 + p.phase) * 0.25;
      dummy.scale.set(1, p.h, 1);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, people.length]} frustumCulled={false}>
      <meshStandardMaterial roughness={1} vertexColors />
    </instancedMesh>
  );
}

/** Where your work wants you next: an interface aid, not part of the city. */
function Marker({ at }: { at: { x: number; z: number } }) {
  const g = useRef<THREE.Group>(null!);
  useFrame((state) => {
    g.current.position.y = 2.9 + Math.sin(state.clock.elapsedTime * 2.5) * 0.18;
    g.current.rotation.y = state.clock.elapsedTime;
  });
  return (
    <group position={[at.x, 0, at.z]}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.04, 0]}>
        <ringGeometry args={[1.5, 1.8, 32]} />
        <meshBasicMaterial color="#e0a83a" transparent opacity={0.8} />
      </mesh>
      <group ref={g}>
        <mesh rotation-x={Math.PI}>
          <coneGeometry args={[0.35, 0.8, 4]} />
          <meshBasicMaterial color="#e0a83a" />
        </mesh>
      </group>
    </group>
  );
}

const TUNICS = ["#a08462", "#8a6f4e", "#b9a27a", "#6f5a44", "#9a7b5c", "#c9b99a", "#7d6a58", "#8c5a44", "#5f6b55"];

/**
 * Background passers-by. They are scenery owned by the renderer, not simulated people:
 * they cannot be spoken to and the simulation core does not know about them.
 */
function Crowd({ live, district }: { live: RefObject<Live>; district: District }) {
  const mesh = useRef<THREE.InstancedMesh>(null!);
  const walkers = useMemo(() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    return district.dressing.crowd.flatMap((z) =>
      Array.from({ length: z.n }, () => {
        const pick = () => ({ x: z.minX + rnd() * (z.maxX - z.minX), z: z.minZ + rnd() * (z.maxZ - z.minZ) });
        const p = pick();
        return { ...p, to: pick(), pick, speed: 0.8 + rnd() * 0.7, pause: rnd() * 20, color: TUNICS[Math.floor(rnd() * TUNICS.length)]!, h: 0.92 + rnd() * 0.16 };
      }),
    );
  }, [district]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const geometry = useMemo(figureGeometry, []);

  useEffect(() => {
    const c = new THREE.Color();
    walkers.forEach((w, i) => mesh.current.setColorAt(i, c.set(w.color)));
    mesh.current.instanceColor!.needsUpdate = true;
  }, [walkers]);

  useFrame((_, dt) => {
    const busy = busyAt(romanHour(live.current.clock));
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

function Player({ live, district, onMove, color }: { live: RefObject<Live>; district: District; onMove: (x: number, z: number, heading: number) => void; color: string }) {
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
      <Figure color={color} accent={null} toga={false} />
    </group>
  );
}

function World({ live, district, npcs, onNear, onMove, handle, labels, others, onNearPlayer, otherLabels, gathering, marker, selfColor }: SceneProps) {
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
      <Heavens live={live} district={district} />
      <Ground district={district} />
      <group ref={buildings}>
        {district.buildings.map((b) => <BuildingMesh key={b.id} b={b} />)}
      </group>
      <Crowd live={live} district={district} />
      <Npcs live={live} npcs={npcs} onNear={onNear} labels={labels} />
      <Others live={live} others={others} onNear={onNearPlayer} labels={otherLabels} />
      {gathering && <Gathering district={district} crowd={gathering} />}
      {marker && <Marker at={marker} />}
      <Player live={live} district={district} onMove={onMove} color={selfColor} />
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
  others: { id: string; color: string }[];
  onNearPlayer: (id: string | null) => void;
  otherLabels: RefObject<Map<string, HTMLDivElement>>;
  gathering: SceneInfo["crowd"] | null;
  marker: { x: number; z: number } | null;
  selfColor: string;
}

export default function Scene(props: SceneProps) {
  return (
    <Canvas camera={{ fov: 68, near: 0.1, far: 900 }} dpr={[1, 1.75]} gl={{ antialias: true }}>
      <World key={props.district.id} {...props} />
    </Canvas>
  );
}
