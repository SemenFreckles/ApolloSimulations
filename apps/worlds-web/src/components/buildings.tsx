"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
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


// ── Helpers for the Subura and the docks ────────────────────────

const DARK = "#2b241d";
const PLASTER = ["#cdb48c", "#c9a77c", "#d8c6a4", "#b98f6a", "#c2ae90", "#d3b9a0", "#bfa98a"];
const CLOTH = ["#e8e2d2", "#d8d0bd", "#b9a27a", "#8a3b2e", "#5d6b5a", "#c9b06a"];

function seeded(id: string) {
  let seed = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 233280;
  return () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
}

/** Many small boxes drawn as one mesh. */
function Boxes({ list, c }: { list: { p: V3; s: V3 }[]; c: string }) {
  const geo = useMemo(() => (list.length ? mergeGeometries(list.map((b) => new THREE.BoxGeometry(...b.s).translate(...b.p))) : null), [list]);
  if (!geo) return null;
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color={c} roughness={0.95} />
    </mesh>
  );
}

function Merged({ make, c, metal }: { make: () => THREE.BufferGeometry[]; c: string; metal?: boolean }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(() => mergeGeometries(make()), []);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color={c} roughness={metal ? 0.5 : 0.95} metalness={metal ? 0.5 : 0} flatShading />
    </mesh>
  );
}

/** Painted or scratched lettering on a wall. Roman signs were painted in red and black capitals. */
function Sign({ lines, w, h, p, ink = "#7a2418", bg = "#e9dfc8", scratched }: { lines: string[]; w: number; h: number; p: V3; ink?: string; bg?: string | null; scratched?: boolean }) {
  const tex = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = Math.max(64, Math.round((1024 * h) / w));
    const ctx = canvas.getContext("2d")!;
    if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lineH = canvas.height / (lines.length + 0.4);
    lines.forEach((line, i) => {
      let size = lineH * (scratched ? 0.62 : 0.78);
      ctx.font = `${scratched ? "italic " : "bold "}${size}px Georgia, "Times New Roman", serif`;
      const width = ctx.measureText(line).width;
      if (width > canvas.width * 0.94) {
        size *= (canvas.width * 0.94) / width;
        ctx.font = `${scratched ? "italic " : "bold "}${size}px Georgia, "Times New Roman", serif`;
      }
      ctx.fillText(line, canvas.width / 2 + (scratched ? (i % 2 ? 14 : -10) : 0), lineH * (i + 0.7));
    });
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [lines, w, h, ink, bg, scratched]);
  return (
    <mesh position={p}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial map={tex} transparent={!bg} roughness={1} />
    </mesh>
  );
}

/** A tenement: shops at street level, rows of small windows above, timber balconies, tiled roof. */
function Insula({ w, d, h, b, shops = true }: { w: number; d: number; h: number; b: Building; shops?: boolean }) {
  const look = useMemo(() => {
    const rnd = seeded(b.id);
    const wall = PLASTER[Math.floor(rnd() * PLASTER.length)]!;
    const floors = Math.max(1, Math.floor((h - 3.6) / 3.05));
    const dark: { p: V3; s: V3 }[] = [];
    const wood: { p: V3; s: V3 }[] = [];
    const cloth: { p: V3; s: V3; c: string }[] = [];
    const nShops = Math.max(1, Math.round(w / 4.6));
    if (shops) {
      for (let i = 0; i < nShops; i++) {
        const x = -w / 2 + (w / nShops) * (i + 0.5);
        dark.push({ p: [x, 1.4, d / 2 - 0.2], s: [(w / nShops) * 0.72, 2.8, 0.6] });
        if (rnd() < 0.55) cloth.push({ p: [x, 3.05, d / 2 + 0.75], s: [(w / nShops) * 0.8, 0.06, 1.5], c: CLOTH[Math.floor(rnd() * CLOTH.length)]! });
      }
      wood.push({ p: [0, 2.95, d / 2 + 0.04], s: [w - 0.4, 0.28, 0.2] });
    }
    for (let f = 0; f < floors; f++) {
      const y = 4.6 + f * 3.05;
      const n = Math.max(2, Math.round(w / 2.9));
      for (let i = 0; i < n; i++) if (rnd() > 0.12) dark.push({ p: [-w / 2 + (w / n) * (i + 0.5), y, d / 2], s: [0.8, 1.15, 0.12] });
      const side = Math.max(2, Math.round(d / 3.4));
      for (let i = 0; i < side; i++) {
        const z = -d / 2 + (d / side) * (i + 0.5);
        if (rnd() > 0.3) dark.push({ p: [w / 2, y, z], s: [0.12, 1.1, 0.75] });
        if (rnd() > 0.3) dark.push({ p: [-w / 2, y, z], s: [0.12, 1.1, 0.75] });
      }
      // Timber balconies (maeniana) hung on the street front of some floors.
      if (rnd() < 0.4 && y + 1 < h) {
        const bw = w * (0.3 + rnd() * 0.4);
        const bx = (rnd() - 0.5) * (w - bw);
        wood.push({ p: [bx, y - 0.75, d / 2 + 0.55], s: [bw, 0.14, 1.1] }, { p: [bx, y - 0.2, d / 2 + 1.05], s: [bw, 0.08, 0.08] });
        for (let k = 0; k <= 4; k++) wood.push({ p: [bx - bw / 2 + (bw * k) / 4, y - 0.45, d / 2 + 1.05], s: [0.08, 0.6, 0.08] });
      }
    }
    return { wall, dark, wood, cloth, upper: rnd() < 0.5 };
  }, [b.id, w, d, h, shops]);
  return (
    <group>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c={look.wall} />
      <Box p={[0, 0.5, 0]} s={[w + 0.06, 1, d + 0.06]} c={DADO} />
      <Boxes list={look.dark} c={DARK} />
      <Boxes list={look.wood} c={WOOD} />
      {look.cloth.map((a, i) => (
        <mesh key={i} position={a.p} rotation-x={0.28}>
          <boxGeometry args={a.s} />
          <meshStandardMaterial color={a.c} roughness={1} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <Box p={[0, h + 0.22, 0]} s={[w + 0.7, 0.45, d + 0.7]} c={TILE} />
      {look.upper && <Box p={[w * 0.15, h + 1.4, -d * 0.1]} s={[w * 0.4, 2.2, d * 0.5]} c="#9b7f5e" />}
      {b.text && shops && <Sign lines={b.text} w={Math.min(w * 0.5, 2.2 * b.text.length + 2)} h={0.5 * b.text.length + 0.25} p={[0, 3.55 + 0.25 * b.text.length, d / 2 + 0.06]} />}
    </group>
  );
}

function Amphora({ p, lean = 0 }: { p: V3; lean?: number }) {
  return (
    <group position={p} rotation-z={lean}>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.21, 0.06, 0.9, 8]} />
        <meshStandardMaterial color="#b0683f" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.02, 0]}>
        <cylinderGeometry args={[0.07, 0.17, 0.26, 8]} />
        <meshStandardMaterial color="#a45f3a" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Bakery({ w, d, h, b }: { w: number; d: number; h: number; b: Building }) {
  return (
    <group>
      <Insula w={w} d={d} h={h} b={b} shops={false} />
      <Box p={[0, 1.5, d / 2 - 0.25]} s={[w * 0.8, 3, 0.7]} c={DARK} />
      <Box p={[0, 3.1, d / 2 + 0.05]} s={[w * 0.84, 0.3, 0.2]} c={WOOD} />
      {/* Counter with the morning's loaves */}
      <Box p={[-w * 0.12, 0.5, d / 2 + 0.35]} s={[w * 0.45, 1, 0.7]} c="#b9a88a" />
      {spread(7, w * 0.38).map((x, i) => (
        <mesh key={i} position={[x - w * 0.12, 1.08, d / 2 + 0.35]} scale={[1, 0.45, 1]}>
          <sphereGeometry args={[0.2, 8, 6]} />
          <meshStandardMaterial color={i % 3 ? "#b98545" : "#a06f35"} />
        </mesh>
      ))}
      {/* Hourglass donkey mill of grey lava */}
      <group position={[w * 0.3, 0, d / 2 + 0.2]}>
        <mesh position={[0, 0.55, 0]}>
          <coneGeometry args={[0.55, 1.1, 12]} />
          <meshStandardMaterial color="#5a5856" />
        </mesh>
        <mesh position={[0, 1.15, 0]}>
          <cylinderGeometry args={[0.55, 0.3, 0.6, 12]} />
          <meshStandardMaterial color="#63615f" />
        </mesh>
        <mesh position={[0, 0.75, 0]}>
          <cylinderGeometry args={[0.3, 0.6, 0.6, 12]} />
          <meshStandardMaterial color="#63615f" />
        </mesh>
        <Box p={[0, 1.15, 0]} s={[2.2, 0.12, 0.12]} c={WOOD} />
      </group>
      {b.text && <Sign lines={b.text} w={4.2} h={1.1} p={[0, 3.95, d / 2 + 0.06]} />}
    </group>
  );
}

function Fullonica({ w, d, h, b }: { w: number; d: number; h: number; b: Building }) {
  return (
    <group>
      <Insula w={w} d={d} h={h} b={b} shops={false} />
      <Box p={[0, 1.5, d / 2 - 0.25]} s={[w * 0.82, 3, 0.7]} c={DARK} />
      <Box p={[0, 3.1, d / 2 + 0.05]} s={[w * 0.86, 0.3, 0.2]} c={WOOD} />
      {/* Treading vats set in low masonry stalls */}
      {spread(4, w * 0.5).map((x, i) => (
        <group key={i} position={[x - w * 0.1, 0, d / 2 + 0.35]}>
          <mesh position={[0, 0.3, 0]}>
            <cylinderGeometry args={[0.5, 0.42, 0.6, 12]} />
            <meshStandardMaterial color="#9b8468" />
          </mesh>
          <mesh position={[0, 0.58, 0]}>
            <cylinderGeometry args={[0.42, 0.42, 0.04, 12]} />
            <meshStandardMaterial color="#7f8a80" />
          </mesh>
        </group>
      ))}
      {/* Wicker frame for bleaching cloth over sulphur, and the jar for collecting urine */}
      <mesh position={[w * 0.34, 0.8, d / 2 + 0.5]}>
        <sphereGeometry args={[0.8, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#a58a5c" wireframe />
      </mesh>
      <mesh position={[w * 0.34, 0.86, d / 2 + 0.5]} scale={[1, 1, 1]}>
        <sphereGeometry args={[0.84, 8, 6, 0, Math.PI, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#ece6d6" side={THREE.DoubleSide} />
      </mesh>
      <Amphora p={[-w * 0.44, 0, d / 2 + 0.3]} />
      {b.text && <Sign lines={b.text} w={3} h={0.75} p={[0, 3.75, d / 2 + 0.06]} />}
    </group>
  );
}

function Thermopolium({ w, d, h, b }: { w: number; d: number; h: number; b: Building }) {
  return (
    <group>
      <Insula w={w} d={d} h={h} b={b} shops={false} />
      <Box p={[0, 1.6, d / 2 - 0.3]} s={[w * 0.84, 3.2, 0.8]} c={DARK} />
      <Box p={[0, 3.3, d / 2 + 0.05]} s={[w * 0.9, 0.3, 0.2]} c={WOOD} />
      {/* L-shaped masonry counter faced with coloured stone, storage jars sunk into the top */}
      <Box p={[-w * 0.1, 0.5, d / 2 + 0.15]} s={[w * 0.6, 1, 0.7]} c="#b7a58c" />
      <Box p={[w * 0.2 + 0.35, 0.5, d / 2 - 0.5]} s={[0.7, 1, 1.4]} c="#b7a58c" />
      {spread(5, w * 0.5).map((x, i) => (
        <group key={i}>
          <Box p={[x - w * 0.1, 0.55, d / 2 + 0.51]} s={[w * 0.09, 0.6, 0.03]} c={["#8a3b2e", "#c9a23a", "#4f6d5a", "#d8d0bd", "#8a3b2e"][i]!} />
          <mesh position={[x - w * 0.1, 1.01, d / 2 + 0.15]}>
            <cylinderGeometry args={[0.2, 0.2, 0.03, 12]} />
            <meshStandardMaterial color="#1c1611" />
          </mesh>
        </group>
      ))}
      {[0, 1, 2].map((i) => <Box key={i} p={[-w * 0.38, 1.12 + i * 0.22, d / 2 + 0.15 - i * 0.12]} s={[0.9 - i * 0.1, 0.22, 0.45 - i * 0.1]} c="#a5927a" />)}
      <mesh position={[0, 3.0, d / 2 + 1.1]} rotation-x={0.25}>
        <boxGeometry args={[w * 0.86, 0.06, 2.2]} />
        <meshStandardMaterial color="#8a3b2e" side={THREE.DoubleSide} />
      </mesh>
      {/* Bench for customers who eat in the street */}
      <Box p={[w * 0.36, 0.45, d / 2 + 2.2]} s={[2.6, 0.1, 0.5]} c={WOOD} />
      <Box p={[w * 0.36 - 1.1, 0.22, d / 2 + 2.2]} s={[0.1, 0.44, 0.45]} c={WOOD} />
      <Box p={[w * 0.36 + 1.1, 0.22, d / 2 + 2.2]} s={[0.1, 0.44, 0.45]} c={WOOD} />
      {b.text && <Sign lines={b.text} w={2.6} h={0.75} p={[0, 3.95, d / 2 + 0.06]} />}
    </group>
  );
}

function Shrine({ w, d, h }: { w: number; d: number; h: number }) {
  return (
    <group>
      <Box p={[0, 0.5, 0]} s={[w, 1, d]} c={TRAVERTINE} />
      <Box p={[0, 1.55, -d / 2 + 0.12]} s={[w * 0.9, 1.1, 0.2]} c="#c9a23a" />
      <Box p={[-0.22, 1.5, -d / 2 + 0.24]} s={[0.16, 0.7, 0.05]} c="#8a3b2e" />
      <Box p={[0.22, 1.5, -d / 2 + 0.24]} s={[0.16, 0.7, 0.05]} c="#8a3b2e" />
      <Col p={[-w / 2 + 0.15, 1, d / 2 - 0.2]} h={1.1} r={0.09} />
      <Col p={[w / 2 - 0.15, 1, d / 2 - 0.2]} h={1.1} r={0.09} />
      <Gable w={w + 0.2} h={h - 2.2} len={d + 0.1} y={2.15} tympanum="#2f4f7a" />
      {/* Altar with a garland */}
      <Box p={[0, 0.4, d / 2 + 0.7]} s={[0.6, 0.8, 0.5]} c={MARBLE} />
      <mesh position={[0, 0.62, d / 2 + 0.96]}>
        <torusGeometry args={[0.2, 0.05, 6, 12, Math.PI]} />
        <meshStandardMaterial color="#5e7a3a" />
      </mesh>
    </group>
  );
}

function Fountain({ r, h }: { r: number; h: number }) {
  return (
    <group>
      <mesh position={[0, h / 2, 0]}>
        <cylinderGeometry args={[r, r, h, 16]} />
        <meshStandardMaterial color={TRAVERTINE} />
      </mesh>
      <mesh position={[0, h + 0.01, 0]}>
        <cylinderGeometry args={[r * 0.85, r * 0.85, 0.02, 16]} />
        <meshStandardMaterial color="#6f8f96" roughness={0.3} />
      </mesh>
      <Box p={[0, h + 0.4, -r * 0.8]} s={[0.4, 0.9, 0.3]} c={MARBLE} />
    </group>
  );
}

function Laundry({ w, d, b }: { w: number; d: number; b: Building }) {
  const list = useMemo(() => {
    const rnd = seeded(b.id);
    return spread(Math.round(w / 5), w - 3).map((x) => ({
      x,
      cloths: Array.from({ length: 3 }, (_, i) => ({ z: -d / 2 + 0.9 + i * ((d - 1.8) / 2), len: 1.4 + rnd() * 1.6, c: rnd() < 0.7 ? "#ece6d6" : CLOTH[Math.floor(rnd() * CLOTH.length)]! })),
    }));
  }, [b.id, w, d]);
  return (
    <group>
      {list.map((line, i) => (
        <group key={i} position={[line.x, 0, 0]}>
          <Box p={[0, 0, 0]} s={[0.04, 0.04, d]} c="#4a3c2c" />
          {line.cloths.map((c, k) => (
            <mesh key={k} position={[0, -c.len / 2, c.z]}>
              <boxGeometry args={[0.03, c.len, 1.2]} />
              <meshStandardMaterial color={c.c} roughness={1} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** The great vaulted building behind the quay: a row of parallel barrel-vaulted bays. */
function Warehouse({ w, d, h }: { w: number; d: number; h: number }) {
  const bays = Math.round(w / 8.4);
  const bw = w / bays;
  const vaults = useMemo(() => {
    const out: THREE.BufferGeometry[] = [];
    for (let i = 0; i < bays; i++) {
      for (const tier of [0, 1]) {
        const shape = new THREE.Shape();
        shape.absarc(0, 0, bw / 2, 0, Math.PI, false);
        shape.lineTo(-bw / 2, 0);
        const g = new THREE.ExtrudeGeometry(shape, { depth: d / 2, bevelEnabled: false, curveSegments: 8 });
        g.translate(-w / 2 + bw * (i + 0.5), h * (tier ? 0.62 : 0.78), tier ? 0 : -d / 2);
        out.push(g);
      }
    }
    return mergeGeometries(out);
  }, [bays, bw, w, d, h]);
  const arches = useMemo(() => Array.from({ length: bays }, (_, i) => ({ p: [-w / 2 + bw * (i + 0.5), h * 0.3, d / 2] as V3, s: [bw * 0.55, h * 0.6, 0.5] as V3 })), [bays, bw, w, d, h]);
  return (
    <group>
      <Box p={[0, (h * 0.78) / 2, -d / 4]} s={[w, h * 0.78, d / 2]} c="#b9a88c" />
      <Box p={[0, (h * 0.62) / 2, d / 4]} s={[w, h * 0.62, d / 2]} c="#c2b193" />
      <mesh geometry={vaults}>
        <meshStandardMaterial color="#a8553a" roughness={1} />
      </mesh>
      <Boxes list={arches} c={DARK} />
      <Box p={[0, 0.4, d / 2 + 0.05]} s={[w, 0.8, 0.2]} c={TUFA} />
    </group>
  );
}

function AmphoraStack({ w, d }: { w: number; d: number }) {
  return (
    <Merged
      c="#b0683f"
      make={() => {
        const out: THREE.BufferGeometry[] = [];
        const nx = Math.floor(w / 0.55);
        const nz = Math.floor(d / 0.55);
        for (let layer = 0; layer < 2; layer++) {
          for (let i = 0; i < nx - layer; i++) {
            for (let k = 0; k < nz - layer; k++) {
              const x = -w / 2 + 0.3 + (i + layer * 0.5) * 0.55;
              const z = -d / 2 + 0.3 + (k + layer * 0.5) * 0.55;
              const y = layer * 0.85;
              out.push(new THREE.CylinderGeometry(0.21, 0.07, 0.9, 6).translate(x, y + 0.45, z));
              out.push(new THREE.CylinderGeometry(0.07, 0.17, 0.25, 6).translate(x, y + 1.02, z));
            }
          }
        }
        return out;
      }}
    />
  );
}

function Sacks({ w, d, h }: { w: number; d: number; h: number }) {
  return (
    <Merged
      c="#b9a57c"
      make={() => {
        const out: THREE.BufferGeometry[] = [];
        const layers = Math.max(2, Math.round(h / 0.45));
        for (let l = 0; l < layers; l++) {
          const inset = l * 0.35;
          for (let x = -w / 2 + 0.5 + inset; x <= w / 2 - 0.5 - inset; x += 0.95) {
            for (let z = -d / 2 + 0.4 + inset; z <= d / 2 - 0.4 - inset; z += 0.7) {
              out.push(new THREE.SphereGeometry(0.5, 6, 5).scale(1, 0.45, 0.72).translate(x + (l % 2) * 0.3, 0.24 + l * 0.42, z));
            }
          }
        }
        return out;
      }}
    />
  );
}

function MarbleYard({ w, d, h, b }: { w: number; d: number; h: number; b: Building }) {
  const drums = /drum/i.test(b.name);
  return (
    <group>
      {drums
        ? [-1.4, 0, 1.4].map((x, i) => (
            <mesh key={i} position={[x, 0.75, (i - 1) * 0.5]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.75, 0.75, d * 0.7, 14]} />
              <meshStandardMaterial color={i === 1 ? "#d9c7a8" : "#ebe6da"} roughness={0.6} />
            </mesh>
          ))
        : [
            [-w * 0.22, h * 0.5, 0, w * 0.5, h, d * 0.8, "#ebe6da"],
            [w * 0.27, h * 0.35, d * 0.1, w * 0.4, h * 0.7, d * 0.6, "#d8b9a0"],
            [-w * 0.2, h + 0.35, 0, w * 0.34, 0.7, d * 0.5, "#e2ddd0"],
          ].map(([x, y, z, sx, sy, sz, c], i) => <Box key={i} p={[x as number, y as number, z as number]} s={[sx as number, sy as number, sz as number]} c={c as string} />)}
      <Box p={[0, 0.08, 0]} s={[w, 0.16, 0.2]} c={WOOD} />
    </group>
  );
}

function Crane({ h }: { h: number }) {
  return (
    <group>
      {[-0.7, 0.7].map((x, i) => (
        <mesh key={i} position={[x * 0.55, h / 2, h * 0.16]} rotation-x={0.33} rotation-z={-x * 0.14}>
          <cylinderGeometry args={[0.11, 0.15, h * 1.06, 6]} />
          <meshStandardMaterial color={WOOD} />
        </mesh>
      ))}
      <mesh position={[0, 1.5, -0.9]} rotation-y={Math.PI / 2}>
        <torusGeometry args={[1.3, 0.12, 6, 14]} />
        <meshStandardMaterial color={WOOD} />
      </mesh>
      <Box p={[0, h * 0.5, h * 0.335]} s={[0.04, h * 0.95, 0.04]} c="#4a3c2c" />
      <Box p={[0, 0.5, h * 0.335]} s={[0.7, 0.7, 0.7]} c="#ebe6da" />
      <Box p={[0, h * 0.55, -0.4]} s={[0.04, h * 0.9, 0.04]} c="#4a3c2c" r={0} />
    </group>
  );
}

function Timber({ w, d }: { w: number; d: number }) {
  return (
    <Merged
      c="#7a5c3c"
      make={() => {
        const out: THREE.BufferGeometry[] = [];
        for (let l = 0; l < 3; l++) for (let x = -w / 2 + 0.3 + l * 0.3; x <= w / 2 - 0.3 - l * 0.3; x += 0.58) out.push(new THREE.CylinderGeometry(0.27, 0.27, d, 7).rotateX(Math.PI / 2).translate(x, 0.28 + l * 0.5, 0));
        return out;
      }}
    />
  );
}

function Stall({ w, d, h, b }: { w: number; d: number; h: number; b: Building }) {
  const rnd = seeded(b.id);
  const awning = ["#8a3b2e", "#c9b06a", "#5d6b5a", "#d8d0bd"][Math.floor(rnd() * 4)]!;
  return (
    <group>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Box key={`${sx}${sz}`} p={[(sx * (w - 0.3)) / 2, h / 2, (sz * (d - 0.3)) / 2]} s={[0.14, h, 0.14]} c={WOOD} />))}
      <mesh position={[0, h + 0.1, 0.2]} rotation-x={0.16}>
        <boxGeometry args={[w + 0.5, 0.06, d + 0.9]} />
        <meshStandardMaterial color={awning} side={THREE.DoubleSide} roughness={1} />
      </mesh>
      <Box p={[0, 0.85, d / 2 - 0.5]} s={[w - 0.4, 0.1, 0.9]} c="#8a6a45" />
      <Box p={[0, 0.42, d / 2 - 0.5]} s={[w - 0.6, 0.84, 0.1]} c={WOOD} />
      {spread(Math.max(3, Math.round(w)), w - 1).map((x, i) => (
        <mesh key={i} position={[x, 1.0, d / 2 - 0.5]} scale={[1, 0.5, 1]}>
          <sphereGeometry args={[0.2, 6, 5]} />
          <meshStandardMaterial color={b.id.includes("fish") ? "#9fb0b4" : b.id.includes("rope") ? "#c2a878" : "#a8804f"} />
        </mesh>
      ))}
      {b.text && <Sign lines={b.text} w={w * 0.9} h={0.5} p={[0, h - 0.35, d / 2 + 0.02]} />}
    </group>
  );
}

/** Hull drawn from a plan outline: pointed bow toward local -z, rounded stern. */
function Hull({ w, len, h, c }: { w: number; len: number; h: number; c: string }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, len / 2);
    s.bezierCurveTo(w * 0.55, len * 0.32, w / 2, len * 0.1, w / 2, -len * 0.2);
    s.bezierCurveTo(w / 2, -len * 0.42, w * 0.3, -len / 2, 0, -len / 2);
    s.bezierCurveTo(-w * 0.3, -len / 2, -w / 2, -len * 0.42, -w / 2, -len * 0.2);
    s.bezierCurveTo(-w / 2, len * 0.1, -w * 0.55, len * 0.32, 0, len / 2);
    return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2);
  }, [w, len, h]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color={c} roughness={0.9} />
    </mesh>
  );
}

function Barge({ w, d, h }: { w: number; d: number; h: number }) {
  return (
    <group position={[0, -0.7, 0]}>
      <Hull w={w} len={d} h={h} c="#3b2f25" />
      <Box p={[0, h + 0.03, d * 0.05]} s={[w * 0.74, 0.06, d * 0.72]} c="#8a6a45" />
      {/* Short mast near the bow: the tow-rope is made fast to its top */}
      <Col p={[0, h, -d * 0.24]} h={Math.max(2.5, h * 2.2)} r={0.12} c={WOOD} />
      {d > 12 && <Sacks w={w * 0.6} d={d * 0.36} h={0.9} />}
      {d > 12 && <Box p={[0, h + 0.5, d * 0.36]} s={[w * 0.5, 1, d * 0.12]} c="#6e5236" />}
    </group>
  );
}

function Ship({ w, d, h }: { w: number; d: number; h: number }) {
  const mast = d * 0.42;
  return (
    <group position={[0, -0.9, 0]}>
      <Hull w={w} len={d} h={h} c="#3a2c22" />
      <Box p={[0, h * 0.82, 0]} s={[w * 1.02, 0.25, d * 0.6]} c="#7a2f25" />
      <Box p={[0, h + 0.03, 0]} s={[w * 0.78, 0.06, d * 0.78]} c="#8a6a45" />
      <Col p={[0, h, -d * 0.05]} h={mast} r={0.18} c={WOOD} />
      <mesh position={[0, h + mast * 0.86, -d * 0.05]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.1, 0.1, w * 1.5, 6]} />
        <meshStandardMaterial color={WOOD} />
      </mesh>
      {/* Square sail, brailed up to the yard while in port */}
      <mesh position={[0, h + mast * 0.8, -d * 0.05]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.3, 0.3, w * 1.35, 8]} />
        <meshStandardMaterial color="#d8cfb8" roughness={1} />
      </mesh>
      <Box p={[0, h + 0.9, d * 0.33]} s={[w * 0.5, 1.6, d * 0.14]} c="#6e5236" />
      {/* Goose-neck stern ornament and twin steering oars */}
      <mesh position={[0, h + 1.6, d * 0.47]} rotation-y={Math.PI / 2}>
        <torusGeometry args={[1.1, 0.12, 6, 10, Math.PI * 1.1]} />
        <meshStandardMaterial color="#c9a23a" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * w * 0.48, h * 0.6, d * 0.36]} rotation-x={-0.5}>
          <boxGeometry args={[0.1, 3.6, 0.5]} />
          <meshStandardMaterial color={WOOD} />
        </mesh>
      ))}
    </group>
  );
}

function Bridge({ w, d, h }: { w: number; d: number; h: number }) {
  return (
    <group>
      <Box p={[0, h - 0.3, 0]} s={[w, 0.6, d]} c="#6e5236" />
      <Box p={[0, h + 0.5, d / 2 - 0.2]} s={[w, 0.12, 0.12]} c="#6e5236" />
      <Box p={[0, h + 0.5, -d / 2 + 0.2]} s={[w, 0.12, 0.12]} c="#6e5236" />
      <Boxes list={spread(Math.round(w / 11), w - 8).flatMap((x) => [{ p: [x, h / 2 - 1, d / 2 - 1] as V3, s: [0.6, h + 2, 0.6] as V3 }, { p: [x, h / 2 - 1, -d / 2 + 1] as V3, s: [0.6, h + 2, 0.6] as V3 }])} c="#5a4630" />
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
    case "none": return null;
    case "hill": body = <Box p={[0, h / 2, 0]} s={[w, h, d]} c={b.colors?.wall ?? "#7d7a5c"} />; break;
    case "insula": body = <Insula w={w} d={d} h={h} b={b} />; break;
    case "bakery": body = <Bakery w={w} d={d} h={h} b={b} />; break;
    case "fullonica": body = <Fullonica w={w} d={d} h={h} b={b} />; break;
    case "thermopolium": body = <Thermopolium w={w} d={d} h={h} b={b} />; break;
    case "shrine": body = <Shrine w={w} d={d} h={h} />; break;
    case "fountain": body = <Fountain r={b.r ?? w / 2} h={h} />; break;
    case "laundry": body = <Laundry w={w} d={d} b={b} />; break;
    case "graffiti": body = <Sign lines={b.text ?? []} w={w} h={h} p={[0, h / 2, d / 2 + 0.02]} bg={null} ink="#5a1f16" scratched />; break;
    case "warehouse": body = <Warehouse w={w} d={d} h={h} />; break;
    case "amphorae": body = <AmphoraStack w={w} d={d} />; break;
    case "sacks": body = <Sacks w={w} d={d} h={h} />; break;
    case "marble": body = <MarbleYard w={w} d={d} h={h} b={b} />; break;
    case "crane": body = <Crane h={h} />; break;
    case "timber": body = <Timber w={w} d={d} />; break;
    case "stall": body = <Stall w={w} d={d} h={h} b={b} />; break;
    case "barge": body = <Barge w={w} d={d} h={h} />; break;
    case "ship": body = <Ship w={w} d={d} h={h} />; break;
    case "bridge": body = <Bridge w={w} d={d} h={h} />; break;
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
    <group position={[b.x, b.y ?? 0, b.z]} rotation-y={FACING[b.facing ?? "s"]} userData={{ noteId: b.noteId, name: b.name }}>
      {body}
    </group>
  );
}
