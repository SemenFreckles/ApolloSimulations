"use client";

import { useMemo } from "react";
import * as THREE from "three";
import type { Building } from "@apollo/sim-core";

// Roman public buildings were painted and gilded. These are the base tones.
const MARBLE = "#e9e2d0";
const TRAVERTINE = "#d6ccb6";
const STUCCO = "#d9c7a3";
const TILE = "#a8553a";
const BRONZE = "#7a5a2c";
const WOOD = "#6e5236";
const TUFA = "#8c8274";
const DADO = "#8a3b2e";

type V3 = [number, number, number];

function Box({ p, s, c, r }: { p: V3; s: V3; c: string; r?: number }) {
  return (
    <mesh position={p} rotation-y={r ?? 0}>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={0.92} />
    </mesh>
  );
}

function Col({ p, h, r = 0.55, c = MARBLE }: { p: V3; h: number; r?: number; c?: string }) {
  return (
    <mesh position={[p[0], p[1] + h / 2, p[2]]}>
      <cylinderGeometry args={[r * 0.85, r, h, 10]} />
      <meshStandardMaterial color={c} roughness={0.8} />
    </mesh>
  );
}

/** A pitched roof: triangular prism with its ridge running front to back (local z). */
function Gable({ w, h, len, y, c = TILE, tympanum, ridgeAlongX }: { w: number; h: number; len: number; y: number; c?: string; tympanum?: string; ridgeAlongX?: boolean }) {
  const geo = useMemo(() => {
    const shape = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
    g.translate(0, 0, -len / 2);
    return g;
  }, [w, h, len]);
  const face = useMemo(() => {
    const shape = new THREE.Shape([new THREE.Vector2(-w / 2 + 0.6, 0.3), new THREE.Vector2(w / 2 - 0.6, 0.3), new THREE.Vector2(0, h - 0.5)]);
    return new THREE.ShapeGeometry(shape);
  }, [w, h]);
  return (
    <group position={[0, y, 0]} rotation-y={ridgeAlongX ? Math.PI / 2 : 0}>
      <mesh geometry={geo}>
        <meshStandardMaterial color={c} roughness={0.95} />
      </mesh>
      {tympanum && (
        <>
          <mesh geometry={face} position={[0, 0, len / 2 + 0.03]}>
            <meshStandardMaterial color={tympanum} />
          </mesh>
          <mesh position={[0, h + 0.5, len / 2 - 0.3]}>
            <coneGeometry args={[0.5, 1.4, 6]} />
            <meshStandardMaterial color="#d4a93a" metalness={0.6} roughness={0.4} />
          </mesh>
        </>
      )}
    </group>
  );
}

/** Evenly spaced positions across a span, centred on zero. */
const spread = (n: number, span: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -span / 2 + (span * i) / (n - 1)));

function Scaffold({ w, d, h }: { w: number; d: number; h: number }) {
  const xs = spread(Math.max(3, Math.round(w / 9)), w - 2);
  return (
    <group>
      {xs.map((x, i) => (
        <group key={i}>
          <Box p={[x, h / 2, d / 2 + 1]} s={[0.25, h, 0.25]} c={WOOD} />
          <Box p={[x, h / 2, d / 2 + 2.6]} s={[0.25, h, 0.25]} c={WOOD} />
          <Box p={[x, h * 0.55, d / 2 + 1.8]} s={[0.2, 0.2, 1.8]} c={WOOD} />
        </group>
      ))}
      <Box p={[0, h * 0.55 + 0.15, d / 2 + 1.8]} s={[w - 2, 0.12, 1.6]} c="#8a6a45" />
      <Box p={[0, h * 0.98, d / 2 + 1.8]} s={[w - 2, 0.2, 0.2]} c={WOOD} />
    </group>
  );
}

function Temple({ w, d, h, b }: { w: number; d: number; h: number; b: Building }) {
  const podium = h * 0.2;
  const colH = h * 0.5;
  const entab = h * 0.08;
  const roofH = h * 0.22;
  const steps = Math.min(8, d * 0.18);
  const frontZ = d / 2 - steps - 0.9;
  const n = Math.max(4, Math.round(w / 4.2));
  const sideN = Math.max(3, Math.round((d - steps) / 5));
  const wall = b.colors?.wall ?? STUCCO;
  return (
    <group>
      <Box p={[0, podium / 2, -steps / 2]} s={[w, podium, d - steps]} c={TRAVERTINE} />
      {[0, 1, 2, 3].map((i) => (
        <Box key={i} p={[0, (podium * (4 - i)) / 8, d / 2 - steps + (steps * (i + 0.5)) / 4]} s={[w * 0.8, (podium * (4 - i)) / 4, steps / 4]} c={MARBLE} />
      ))}
      <Box p={[0, podium + colH / 2, -steps / 2 - d * 0.1]} s={[w * 0.78, colH, (d - steps) * 0.68]} c={wall} />
      <Box p={[0, podium + colH * 0.35, -steps / 2 - d * 0.1 + ((d - steps) * 0.68) / 2 + 0.05]} s={[w * 0.2, colH * 0.7, 0.2]} c={BRONZE} />
      {spread(n, w - 2).map((x, i) => <Col key={`f${i}`} p={[x, podium, frontZ]} h={colH} />)}
      {spread(sideN, d - steps - 4).slice(0, -1).map((z, i) => (
        <group key={`s${i}`}>
          <Col p={[-w / 2 + 1, podium, z - steps / 2 - 1]} h={colH} />
          <Col p={[w / 2 - 1, podium, z - steps / 2 - 1]} h={colH} />
        </group>
      ))}
      <Box p={[0, podium + colH + entab / 2, -steps / 2]} s={[w, entab, d - steps]} c={MARBLE} />
      <Box p={[0, podium + colH + entab * 0.5, d / 2 - steps + 0.02]} s={[w, entab * 0.4, 0.1]} c={b.colors?.pediment ?? DADO} />
      <group position={[0, 0, -steps / 2]}>
        <Gable w={w + 0.8} h={roofH} len={d - steps + 0.6} y={podium + colH + entab} tympanum={b.colors?.pediment ?? "#2f4f7a"} />
      </group>
    </group>
  );
}

function Curia({ w, d, h }: { w: number; d: number; h: number }) {
  const body = h * 0.82;
  return (
    <group>
      <Box p={[0, body / 2, 0]} s={[w, body, d]} c="#cdbb9b" />
      <Box p={[0, body * 0.16, 0]} s={[w + 0.1, body * 0.32, d + 0.1]} c={MARBLE} />
      <Box p={[0, body * 0.24, d / 2 + 0.1]} s={[3.2, body * 0.42, 0.3]} c={BRONZE} />
      {[-w * 0.28, 0, w * 0.28].map((x, i) => <Box key={i} p={[x, body * 0.78, d / 2 + 0.05]} s={[1.8, 3, 0.2]} c="#3b3128" />)}
      {spread(6, w + 6).map((x, i) => <Col key={i} p={[x, 0, d / 2 + 3]} h={body * 0.3} r={0.4} />)}
      <Box p={[0, body * 0.31, d / 2 + 1.8]} s={[w + 8, 0.5, 4]} c={TILE} />
      <Gable w={w + 0.8} h={h * 0.18} len={d + 0.8} y={body} tympanum="#cdbb9b" />
    </group>
  );
}

function Basilica({ w, d, h, b }: { w: number; d: number; h: number; b: Building }) {
  if (b.state === "under_construction") {
    const piers = spread(Math.round(w / 8), w - 6);
    return (
      <group>
        <Box p={[0, 0.5, 0]} s={[w, 1, d]} c={TRAVERTINE} />
        <Box p={[0, 1 + h * 0.3, -d / 2 + 1]} s={[w, h * 0.6, 2]} c={TRAVERTINE} />
        {piers.map((x, i) => <Box key={i} p={[x, 1 + (h * (0.35 + ((i * 7) % 5) / 10)) / 2, d / 2 - 2]} s={[1.8, h * (0.35 + ((i * 7) % 5) / 10), 1.8]} c={MARBLE} />)}
        {piers.filter((_, i) => i % 2 === 0).map((x, i) => <Box key={`m${i}`} p={[x + 3, 1.6, 4]} s={[2.4, 1.2, 1.6]} c={MARBLE} r={i * 0.4} />)}
        <Scaffold w={w} d={d - 6} h={h} />
        {/* A-frame crane with a treadwheel */}
        <group position={[w * 0.3, 1, 0]}>
          <Box p={[-1.5, h * 0.75, 0]} s={[0.35, h * 1.5, 0.35]} c={WOOD} r={0} />
          <Box p={[1.5, h * 0.75, 0]} s={[0.35, h * 1.5, 0.35]} c={WOOD} />
          <mesh position={[0, 2.2, 0]} rotation-y={Math.PI / 2}>
            <torusGeometry args={[2, 0.25, 6, 16]} />
            <meshStandardMaterial color={WOOD} />
          </mesh>
        </group>
      </group>
    );
  }
  const lower = h * 0.5;
  const n = Math.round(w / 5.5);
  return (
    <group>
      <Box p={[0, 0.4, 0]} s={[w, 0.8, d]} c={TRAVERTINE} />
      <Box p={[0, 0.8 + lower / 2, -2]} s={[w - 1, lower, d - 6]} c={STUCCO} />
      {spread(n, w - 2).map((x, i) => <Col key={i} p={[x, 0.8, d / 2 - 1.2]} h={lower - 0.6} r={0.6} />)}
      {spread(n - 1, w - 2 - (w - 2) / (n - 1)).map((x, i) => <Box key={`sh${i}`} p={[x, 0.8 + lower * 0.3, d / 2 - 4.9]} s={[(w / n) * 0.55, lower * 0.6, 0.2]} c="#3b3128" />)}
      <Box p={[0, 0.8 + lower, 0]} s={[w, 0.8, d]} c={MARBLE} />
      <Box p={[0, 0.8 + lower + 0.5, d / 2 - 0.3]} s={[w, 0.5, 0.2]} c="#2f4f7a" />
      <Box p={[0, 1.6 + lower + (h * 0.3) / 2, -2]} s={[w - 6, h * 0.3, d - 10]} c={b.colors?.wall ?? "#d2bf9c"} />
      <Gable w={d - 9} h={h * 0.16} len={w - 5} y={1.6 + lower + h * 0.3} ridgeAlongX />
    </group>
  );
}

function Tabularium({ w, d, h }: { w: number; d: number; h: number }) {
  const n = Math.round(d / 7.5);
  return (
    <group>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c={TUFA} />
      <Box p={[0, h * 0.28, 0.2]} s={[w + 0.3, h * 0.56, d + 0.3]} c="#7b7265" />
      {spread(n, w - 6).map((x, i) => (
        <group key={i}>
          <Box p={[x, h * 0.74, d / 2 + 0.06]} s={[3.4, h * 0.26, 0.2]} c="#2b2620" />
          <Col p={[x + (w - 6) / (n - 1) / 2, h * 0.58, d / 2 + 0.2]} h={h * 0.34} r={0.45} c={TRAVERTINE} />
        </group>
      ))}
      <Box p={[0, h + 0.4, 0]} s={[w + 0.6, 0.8, d + 0.6]} c={TRAVERTINE} />
    </group>
  );
}

function Arch({ w, d, h }: { w: number; d: number; h: number }) {
  const opening = Math.min(6, w * 0.34);
  const pier = (w - opening) / 2;
  return (
    <group>
      <Box p={[-(opening + pier) / 2, (h * 0.7) / 2, 0]} s={[pier, h * 0.7, d]} c={MARBLE} />
      <Box p={[(opening + pier) / 2, (h * 0.7) / 2, 0]} s={[pier, h * 0.7, d]} c={MARBLE} />
      <Box p={[0, h * 0.85, 0]} s={[w + 0.6, h * 0.3, d + 0.4]} c={MARBLE} />
      <Box p={[0, h * 0.86, d / 2 + 0.22]} s={[w * 0.7, h * 0.14, 0.1]} c="#b9b0a0" />
      <Box p={[0, h + 1.1, 0]} s={[3.2, 2.2, 1.6]} c="#d4a93a" />
    </group>
  );
}

function House({ w, d, h }: { w: number; d: number; h: number }) {
  return (
    <group>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c="#d6c4a2" />
      <Box p={[0, h * 0.15, 0]} s={[w + 0.1, h * 0.3, d + 0.1]} c={DADO} />
      <Box p={[0, h * 0.25, d / 2 + 0.08]} s={[1.8, h * 0.5, 0.15]} c={WOOD} />
      <Gable w={Math.min(w, d) + 1} h={h * 0.3} len={Math.max(w, d) + 1} y={h} ridgeAlongX={w > d} />
    </group>
  );
}

function RoundTemple({ r, h }: { r: number; h: number }) {
  const podium = h * 0.18;
  const colH = h * 0.5;
  return (
    <group>
      <mesh position={[0, podium / 2, 0]}>
        <cylinderGeometry args={[r, r + 0.4, podium, 24]} />
        <meshStandardMaterial color={TRAVERTINE} />
      </mesh>
      <mesh position={[0, podium + colH / 2, 0]}>
        <cylinderGeometry args={[r * 0.62, r * 0.62, colH, 20]} />
        <meshStandardMaterial color={STUCCO} />
      </mesh>
      {Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return <Col key={i} p={[Math.cos(a) * r * 0.88, podium, Math.sin(a) * r * 0.88]} h={colH} r={0.38} />;
      })}
      <mesh position={[0, podium + colH + 0.3, 0]}>
        <cylinderGeometry args={[r * 0.98, r * 0.98, 0.6, 24]} />
        <meshStandardMaterial color={MARBLE} />
      </mesh>
      <mesh position={[0, podium + colH + 0.6 + (h * 0.26) / 2, 0]}>
        <coneGeometry args={[r * 1.04, h * 0.26, 24]} />
        <meshStandardMaterial color="#8f7a4a" metalness={0.35} roughness={0.6} />
      </mesh>
    </group>
  );
}

function Portico({ w, d, h }: { w: number; d: number; h: number }) {
  const n = Math.round(w / 4.5);
  return (
    <group>
      <Box p={[0, 0.3, 0]} s={[w, 0.6, d]} c={MARBLE} />
      <Box p={[0, h / 2, -d / 2 + 0.6]} s={[w, h, 1.2]} c="#e2d9c6" />
      {spread(n, w - 2).map((x, i) => <Col key={i} p={[x, 0.6, d / 2 - 0.9]} h={h * 0.62} r={0.5} c={i % 2 ? "#e6d9b8" : MARBLE} />)}
      {spread(Math.round(n / 2), w - 8).map((x, i) => <Box key={`st${i}`} p={[x, 2.4, -d / 2 + 1.5]} s={[0.9, 2.6, 0.7]} c="#b99a5a" />)}
      <Box p={[0, 0.6 + h * 0.62 + 0.5, 0]} s={[w, 1, d]} c={MARBLE} />
      <Box p={[0, 0.6 + h * 0.62 + 1.6, 0.6]} s={[w, 1.6, 0.6]} c="#e2d9c6" />
      <Box p={[0, 0.6 + h * 0.62 + 1.3, -0.3]} s={[w, 0.4, d - 0.4]} c={TILE} />
    </group>
  );
}

/** Ordinary city fabric: tenements and shops whose exact form is unknown, so it is drawn generically. */
function Block({ w, d, h, b }: { w: number; d: number; h: number; b: Building }) {
  const parts = useMemo(() => {
    let seed = [...b.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const alongX = w >= d;
    const long = alongX ? w : d;
    const n = Math.max(1, Math.round(long / 14));
    const tones = ["#cdb48c", "#c9a77c", "#d8c6a4", "#b98f6a", "#c2ae90"];
    return Array.from({ length: n }, (_, i) => {
      const hh = h * (0.7 + rnd() * 0.5);
      const off = -long / 2 + (long / n) * (i + 0.5);
      return { x: alongX ? off : 0, z: alongX ? 0 : off, sw: alongX ? long / n : w, sd: alongX ? d : long / n, hh, c: tones[Math.floor(rnd() * tones.length)]! };
    });
  }, [b.id, w, d, h]);
  return (
    <group>
      {parts.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <Box p={[0, p.hh / 2, 0]} s={[p.sw, p.hh, p.sd]} c={p.c} />
          <Box p={[0, p.hh + 0.25, 0]} s={[p.sw + 0.5, 0.5, p.sd + 0.5]} c={TILE} />
        </group>
      ))}
    </group>
  );
}

function Rostra({ w, d, h }: { w: number; d: number; h: number }) {
  return (
    <group>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c={MARBLE} />
      {spread(7, w - 4).map((x, i) => (
        <mesh key={i} position={[x, h * 0.55, d / 2 + 0.5]} rotation-x={Math.PI / 2}>
          <coneGeometry args={[0.35, 1.3, 6]} />
          <meshStandardMaterial color={BRONZE} metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
      {spread(9, w - 1).map((x, i) => <Box key={`r${i}`} p={[x, h + 0.5, d / 2 - 0.3]} s={[0.15, 1, 0.15]} c={BRONZE} />)}
      <Box p={[0, h + 1, d / 2 - 0.3]} s={[w - 1, 0.1, 0.12]} c={BRONZE} />
      {[-w / 2 + 1.5, w / 2 - 1.5].map((x, i) => (
        <group key={`c${i}`}>
          <Col p={[x, h, -d / 2 + 1.5]} h={5} r={0.4} />
          <Box p={[x, h + 5.9, -d / 2 + 1.5]} s={[0.7, 1.8, 0.5]} c="#d4a93a" />
        </group>
      ))}
      {[0, 1, 2].map((i) => <Box key={`s${i}`} p={[0, (h * (3 - i)) / 6, -d / 2 - 0.6 - i * 0.9]} s={[w * 0.6, (h * (3 - i)) / 3, 0.9]} c={TRAVERTINE} />)}
    </group>
  );
}

function Trees() {
  return (
    <group>
      {[[-1.6, 0, 0.8, 3.2, "#5e7a3a"], [1.4, 0, -0.6, 2.6, "#7a8a5a"], [0.3, 0, 1.8, 1.6, "#4f6d32"]].map(([x, , z, s, c], i) => (
        <group key={i} position={[x as number, 0, z as number]}>
          <Col p={[0, 0, 0]} h={(s as number) * 0.7} r={0.18} c="#5a4630" />
          <mesh position={[0, (s as number) * 0.95, 0]}>
            <icosahedronGeometry args={[(s as number) * 0.55, 0]} />
            <meshStandardMaterial color={c as string} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const FACING: Record<string, number> = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };

/** One building, drawn in a local frame whose front faces +z and then turned to its real facing. */
export function BuildingMesh({ b }: { b: Building }) {
  const sideways = b.facing === "e" || b.facing === "w";
  const w = sideways ? b.d : b.w;
  const d = sideways ? b.w : b.d;
  const h = b.h;
  let body: React.ReactNode;
  switch (b.kind) {
    case "temple": body = <Temple w={w} d={d} h={h} b={b} />; break;
    case "curia": body = <Curia w={w} d={d} h={h} />; break;
    case "basilica": body = <Basilica w={w} d={d} h={h} b={b} />; break;
    case "tabularium": body = <Tabularium w={w} d={d} h={h} />; break;
    case "arch": body = <Arch w={w} d={d} h={h} />; break;
    case "house": body = <House w={w} d={d} h={h} />; break;
    case "round_temple": body = <RoundTemple r={b.r ?? w / 2} h={h} />; break;
    case "portico": body = <Portico w={w} d={d} h={h} />; break;
    case "rostra": body = <Rostra w={w} d={d} h={h} />; break;
    case "block": body = <Block w={w} d={d} h={h} b={b} />; break;
    case "trees": body = <Trees />; break;
    case "site":
      body = (
        <group>
          <Box p={[0, h * 0.15, 0]} s={[w, h * 0.3, d]} c={TRAVERTINE} />
          <Box p={[-w * 0.2, h * 0.5, -d * 0.2]} s={[w * 0.4, h * 0.4, d * 0.4]} c={MARBLE} />
          <Scaffold w={w} d={d - 4} h={h} />
        </group>
      );
      break;
    case "monument":
      body = (
        <group>
          <Box p={[0, 0.1, 0]} s={[w, 0.2, d]} c="#b9b0a0" />
          <mesh position={[0, h / 2, 0]}>
            <cylinderGeometry args={[1.2, 1.2, h, 12, 1, true]} />
            <meshStandardMaterial color={TRAVERTINE} side={THREE.DoubleSide} />
          </mesh>
        </group>
      );
      break;
    case "column":
      body = <Col p={[0, 0, 0]} h={h} r={w / 2} c={b.colors?.wall ?? "#c9a23a"} />;
      break;
    default:
      body = <Box p={[0, h / 2, 0]} s={[w, h, d]} c={b.colors?.wall ?? TUFA} />;
  }
  return (
    <group position={[b.x, 0, b.z]} rotation-y={FACING[b.facing ?? "s"]} userData={{ noteId: b.noteId, name: b.name }}>
      {body}
    </group>
  );
}
