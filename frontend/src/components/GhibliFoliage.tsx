import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MeadowMood } from './MeadowHomeScene';

// Deterministic PRNG so every tree, branch, and leaf placement is reproducible & art-directed
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a crisp 512x512 hand-painted Ghibli/Genshin botanical leaf-cluster alpha texture
 * (0 KB network download!). Sharp organic pointed-leaf silhouette with subtle sunlit tip accents.
 */
function createGhibliLeafClusterTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const rand = mulberry32(20261226);

  const drawPaintedLeaf = (
    cx: number,
    cy: number,
    len: number,
    wid: number,
    angle: number,
    tone: number,
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Subtle painterly radial/linear tonal variation across each leaf (modulated by shader palette)
    const grad = ctx.createLinearGradient(0, len * 0.45, 0, -len * 0.55);
    const baseLum = Math.round(178 + tone * 42);
    const tipLum = Math.round(228 + tone * 27);
    grad.addColorStop(0, `rgb(${baseLum - 18}, ${baseLum}, ${baseLum - 22})`);
    grad.addColorStop(0.65, `rgb(${tipLum - 12}, ${tipLum}, ${tipLum - 18})`);
    grad.addColorStop(1, `rgb(${Math.min(255, tipLum + 10)}, 255, ${tipLum - 10})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, len * 0.48);
    ctx.bezierCurveTo(wid * 0.95, len * 0.22, wid * 0.88, -len * 0.22, 0, -len * 0.54);
    ctx.bezierCurveTo(-wid * 0.88, -len * 0.22, -wid * 0.95, len * 0.22, 0, len * 0.48);
    ctx.closePath();
    ctx.fill();

    // Soft central leaf rib highlight for painterly detail up close
    ctx.strokeStyle = `rgba(255, 255, 240, 0.22)`;
    ctx.lineWidth = Math.max(1.2, wid * 0.06);
    ctx.beginPath();
    ctx.moveTo(0, len * 0.36);
    ctx.lineTo(0, -len * 0.34);
    ctx.stroke();

    ctx.restore();
  };

  // Back layer of fuller leaves (creates dense lush core)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const dist = 38 + rand() * 88;
    const cx = size * 0.5 + Math.cos(a) * dist;
    const cy = size * 0.5 + Math.sin(a) * dist;
    const len = 108 + rand() * 54;
    const wid = len * (0.42 + rand() * 0.14);
    drawPaintedLeaf(cx, cy, len, wid, a + Math.PI * 0.5 + (rand() - 0.5) * 0.55, 0.1 + rand() * 0.35);
  }

  // Mid layer of outward-radiating painterly oak/birch leaves (creates ragged botanical edge!)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    const dist = 82 + rand() * 82;
    const cx = size * 0.5 + Math.cos(a) * dist;
    const cy = size * 0.5 + Math.sin(a) * dist;
    const len = 94 + rand() * 48;
    const wid = len * (0.36 + rand() * 0.12);
    drawPaintedLeaf(cx, cy, len, wid, a + Math.PI * 0.5 + (rand() - 0.5) * 0.45, 0.45 + rand() * 0.4);
  }

  // Front crisp accent leaves near center-top
  for (let i = 0; i < 8; i++) {
    const a = rand() * Math.PI * 2;
    const dist = rand() * 58;
    const cx = size * 0.5 + Math.cos(a) * dist;
    const cy = size * 0.5 + Math.sin(a) * dist;
    const len = 82 + rand() * 42;
    const wid = len * 0.38;
    drawPaintedLeaf(cx, cy, len, wid, a + (rand() - 0.5) * 0.8, 0.72 + rand() * 0.28);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle organic hand-painted tree bark texture (0 KB external download).
 */
function createBarkTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(90210);

  ctx.fillStyle = '#6D4F3B';
  ctx.fillRect(0, 0, w, h);

  // Organic vertical bark furrows & warm moss flecks
  for (let i = 0; i < 140; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const bw = 2 + rand() * 9;
    const bh = 38 + rand() * 140;
    const dark = rand() > 0.42;
    ctx.fillStyle = dark
      ? `rgba(42, 27, 19, ${0.18 + rand() * 0.24})`
      : `rgba(148, 114, 86, ${0.14 + rand() * 0.2})`;
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, bw * 0.5);
    ctx.fill();
  }

  // Subtle warm lichen/moss hints near base
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = `rgba(104, 134, 78, ${0.08 + rand() * 0.14})`;
    ctx.beginPath();
    ctx.ellipse(rand() * w, h * (0.68 + rand() * 0.32), 10 + rand() * 18, 6 + rand() * 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Helper to append a smoothly tapered organic Catmull-Rom branch tube into merged arrays
interface TubeAccumulator {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

function appendTaperedBranch(
  acc: TubeAccumulator,
  controlPoints: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  baseDarken = 0.58,
  tipBrighten = 1.04,
) {
  const curve = new THREE.CatmullRomCurve3(controlPoints);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const baseVertex = acc.positions.length / 3;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    // Slight organic root flare at the very bottom if baseDarken < 0.7
    const flare = baseDarken < 0.7 ? Math.pow(Math.max(0, 1 - t * 4.5), 2) * rStart * 0.45 : 0;
    const radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85)) + flare;
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const shade = THREE.MathUtils.lerp(baseDarken, tipBrighten, Math.pow(t, 0.65));

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      // Subtle organic fluting near base
      const flute = flare > 0.001 ? 1 + 0.14 * Math.sin(theta * 5 + t * 3) * (1 - t) : 1;
      n.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z,
      ).normalize();

      acc.positions.push(
        p.x + n.x * radius * flute,
        p.y + n.y * radius * flute,
        p.z + n.z * radius * flute,
      );
      acc.normals.push(n.x, n.y, n.z);
      acc.uvs.push(u, t * 2.2);
      acc.colors.push(shade, shade * 0.97, shade * 0.93);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = baseVertex + i * stride + j;
      const b = baseVertex + (i + 1) * stride + j;
      const c = baseVertex + (i + 1) * stride + (j + 1);
      const d = baseVertex + i * stride + (j + 1);
      acc.indices.push(a, b, d, b, c, d);
    }
  }
}

interface CanopyLobe {
  center: THREE.Vector3;
  rx: number;
  ry: number;
  rz: number;
  cardCount: number;
  cardScale: number;
  tintBias: number; // -1..1 warm/cool subtle shift per lobe
}

interface TreePlacement {
  pos: [number, number, number];
  scale: number;
  yaw: number;
  isHero: boolean;
  seed: number;
}

function buildTreeStructure(
  acc: TubeAccumulator,
  placement: TreePlacement,
): { lobes: CanopyLobe[]; canopyCenter: THREE.Vector3 } {
  const rand = mulberry32(placement.seed);
  const s = placement.scale;
  const cosY = Math.cos(placement.yaw);
  const sinY = Math.sin(placement.yaw);
  const ox = placement.pos[0];
  const oy = placement.pos[1];
  const oz = placement.pos[2];

  const toWorld = (lx: number, ly: number, lz: number) =>
    new THREE.Vector3(
      ox + (lx * cosY - lz * sinY) * s,
      oy + ly * s,
      oz + (lx * sinY + lz * cosY) * s,
    );

  // Main organically leaning trunk (gracefully rises tall & clear beside cottage eaves!)
  const leanX = placement.isHero ? -0.22 : (rand() - 0.5) * 0.35;
  const leanZ = placement.isHero ? 0.08 : (rand() - 0.5) * 0.35;
  const trunkH = placement.isHero ? 3.85 : 3.1 + rand() * 0.7;

  const trunkPts = [
    toWorld(0, -0.25, 0),
    toWorld(leanX * 0.15, trunkH * 0.28, leanZ * 0.2),
    toWorld(leanX * 0.58, trunkH * 0.65, leanZ * 0.62),
    toWorld(leanX * 0.92, trunkH, leanZ * 0.85),
  ];
  appendTaperedBranch(
    acc,
    trunkPts,
    (placement.isHero ? 0.35 : 0.28) * s,
    (placement.isHero ? 0.14 : 0.11) * s,
    placement.isHero ? 12 : 7,
    placement.isHero ? 9 : 6,
    0.55,
    0.96,
  );

  // Buttress roots gripping into the meadow soil (hero tree gets 5 sculpted roots)
  const rootCount = placement.isHero ? 5 : 3;
  for (let i = 0; i < rootCount; i++) {
    const a = (i / rootCount) * Math.PI * 2 + rand() * 0.45;
    const len = (0.76 + rand() * 0.34);
    const rootPts = [
      toWorld(Math.cos(a) * 0.14, 0.55, Math.sin(a) * 0.14),
      toWorld(Math.cos(a) * len * 0.55, 0.16, Math.sin(a) * len * 0.55),
      toWorld(Math.cos(a) * len, -0.22, Math.sin(a) * len),
    ];
    appendTaperedBranch(acc, rootPts, 0.15 * s, 0.045 * s, 5, 5, 0.52, 0.76);
  }

  // Primary arching boughs + secondary forks + sculpted canopy crown lobes!
  // Hero tree cottage-side bough arches HIGH above the terracotta roof ridge -> intimate framing, ZERO clipping!
  const lobes: CanopyLobe[] = [];
  const branchSpecs = placement.isHero
    ? [
        // High overhanging bough hovering cleanly ABOVE the cottage right roof eave!
        { ax: -1.45, ay: 5.35, az: 0.22, rx: 1.38, ry: 0.92, rz: 1.28, cards: 135, tint: 0.38 },
        // Sunlit crown peak framing the sky
        { ax: -0.15, ay: 5.85, az: -0.22, rx: 1.68, ry: 1.18, rz: 1.52, cards: 165, tint: 0.55 },
        // Right sweeping sunlit bough
        { ax: 1.65, ay: 4.72, az: 0.48, rx: 1.52, ry: 1.08, rz: 1.42, cards: 140, tint: 0.2 },
        // Back-right lush fullness
        { ax: 1.15, ay: 5.1, az: -1.25, rx: 1.48, ry: 1.15, rz: 1.4, cards: 120, tint: -0.22 },
        // Back-left deep canopy balance (clear behind the cottage roof)
        { ax: -1.15, ay: 5.15, az: -1.35, rx: 1.35, ry: 1.05, rz: 1.28, cards: 115, tint: -0.18 },
        // Lower right-front airy cluster well clear of the cottage & fence
        { ax: 0.85, ay: 4.05, az: 1.28, rx: 1.15, ry: 0.85, rz: 1.08, cards: 95, tint: 0.15 },
      ]
    : [
        { ax: 0, ay: trunkH + 1.55, az: 0, rx: 1.68, ry: 1.28, rz: 1.62, cards: 72, tint: 0.4 },
        { ax: -1.15, ay: trunkH + 0.95, az: 0.45, rx: 1.28, ry: 0.95, rz: 1.25, cards: 52, tint: 0.1 },
        { ax: 1.18, ay: trunkH + 0.88, az: -0.35, rx: 1.25, ry: 0.95, rz: 1.22, cards: 50, tint: -0.15 },
        { ax: 0.25, ay: trunkH + 1.0, az: -1.05, rx: 1.2, ry: 0.92, rz: 1.15, cards: 46, tint: -0.2 },
      ];

  for (let i = 0; i < branchSpecs.length; i++) {
    const b = branchSpecs[i];
    const startY = trunkH * (0.64 + (i % 3) * 0.12);
    const startPt = toWorld(leanX * (startY / trunkH), startY, leanZ * (startY / trunkH));
    const midPt = toWorld(
      THREE.MathUtils.lerp(leanX * 0.7, b.ax, 0.52),
      THREE.MathUtils.lerp(startY, b.ay, 0.48) + 0.28,
      THREE.MathUtils.lerp(leanZ * 0.7, b.az, 0.52),
    );
    const tipPt = toWorld(b.ax * 0.86, b.ay - 0.18, b.az * 0.86);

    appendTaperedBranch(
      acc,
      [startPt, midPt, tipPt],
      (placement.isHero ? 0.145 : 0.105) * s,
      (placement.isHero ? 0.042 : 0.032) * s,
      placement.isHero ? 7 : 4,
      placement.isHero ? 6 : 5,
      0.72,
      1.02,
    );

    // Secondary twig forks on hero tree for authentic silhouette gaps
    if (placement.isHero) {
      for (let f = 0; f < 2; f++) {
        const sign = f === 0 ? 1 : -1;
        const forkTip = toWorld(
          b.ax + sign * (0.45 + rand() * 0.35),
          b.ay + 0.25 + rand() * 0.35,
          b.az + (rand() - 0.5) * 0.65,
        );
        appendTaperedBranch(acc, [midPt.clone().lerp(tipPt, 0.45), forkTip], 0.068 * s, 0.022 * s, 4, 4, 0.82, 1.05);
      }
    }

    lobes.push({
      center: toWorld(b.ax, b.ay, b.az),
      rx: b.rx * s,
      ry: b.ry * s,
      rz: b.rz * s,
      cardCount: b.cards,
      cardScale: (placement.isHero ? 0.82 : 1.08) * s,
      tintBias: b.tint,
    });
  }

  return {
    lobes,
    canopyCenter: toWorld(leanX * 0.5, trunkH + 1.15, leanZ * 0.5),
  };
}

// ==============================================================================
// GHIBLI / GENSHIN ANIME LEAF-CLUSTER FOLIAGE SHADER (100% NaN-Safe GLSL ES)
// ==============================================================================
const FOLIAGE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWindStrength;

  attribute vec3 aOffset;
  attribute vec3 aLobeNormal;
  attribute float aScale;
  attribute float aRotation;
  attribute float aPhase;
  attribute float aTint;

  varying vec2 vUv;
  varying vec3 vLobeNormal;
  varying vec3 vWorldPos;
  varying float vTint;
  varying float vDist;

  void main() {
    vUv = uv;
    vLobeNormal = normalize(aLobeNormal);
    vTint = aTint;

    // Gentle Ghibli breeze sway + individual leaf flutter synced to world coordinates
    float gust = sin(uTime * 1.35 + aOffset.x * 0.28 + aOffset.z * 0.22 + aPhase * 6.2831);
    float flutter = sin(uTime * 3.1 + aPhase * 19.3 + aOffset.y * 1.4) * 0.45;
    float swayAmt = uWindStrength * (0.045 + 0.022 * clamp(aOffset.y * 0.2, 0.0, 1.0));

    vec3 center = aOffset;
    center.x += (gust + flutter * 0.35) * swayAmt;
    center.z += (gust * 0.55 - flutter * 0.25) * swayAmt;
    center.y += sin(uTime * 2.1 + aPhase * 11.7) * swayAmt * 0.35;

    // Camera-facing painterly leaf-cluster billboard with subtle wind-tilt spin
    float angle = aRotation + (gust * 0.07 + flutter * 0.05) * uWindStrength;
    float c = cos(angle);
    float s = sin(angle);
    vec2 rotPos = vec2(
      position.x * c - position.y * s,
      position.x * s + position.y * c
    ) * aScale;

    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

    // Push slightly toward camera along lobe normal to preserve soft volumetric depth
    vec3 worldPos = center + camRight * rotPos.x + camUp * rotPos.y;
    vWorldPos = worldPos;

    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    vDist = length(mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FOLIAGE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uLeafMap;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uShadowColor;
  uniform vec3 uMidColor;
  uniform vec3 uLitColor;
  uniform vec3 uRimColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uNightMix;

  varying vec2 vUv;
  varying vec3 vLobeNormal;
  varying vec3 vWorldPos;
  varying float vTint;
  varying float vDist;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec4 tex = texture2D(uLeafMap, vUv);
    if (tex.a < 0.42) discard;

    vec3 N = normalize(vLobeNormal);
    vec3 L = normalize(uSunDir);
    float ndl = dot(N, L) * 0.5 + 0.5;
    float upBias = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);

    // Painterly 3-band Ghibli anime cel lighting with soft brush transitions
    float litFactor = ndl * 0.72 + upBias * 0.28 + (tex.g - 0.78) * 0.35 + vTint * 0.08;
    vec3 col = mix(uShadowColor, uMidColor, smoothstep(0.24, 0.54, litFactor));
    col = mix(col, uLitColor, smoothstep(0.58, 0.84, litFactor));

    // Preserve painterly brush variation from the leaf cluster canvas
    col *= mix(0.86, 1.14, clamp(tex.g, 0.0, 1.0));

    // Translucent sunlit subsurface rim glow when backlit by the setting sun
    vec3 viewVec = vWorldPos - cameraPosition;
    vec3 viewDir = length(viewVec) > 0.001 ? normalize(viewVec) : vec3(0.0, 0.0, 1.0);
    float backDot = max(dot(viewDir, L), 0.0001);
    float sss = pow(backDot, 3.2) * smoothstep(0.35, 0.92, litFactor);
    col += uRimColor * sss * (0.42 - uNightMix * 0.18);

    // Warm cottage window & lantern bounce on lower branches near the cottage
    float cottageDist = length(vWorldPos - vec3(1.1, 2.2, 1.4));
    float warmBounce = (1.0 - smoothstep(1.5, 6.2, cottageDist)) * (0.14 + uNightMix * 0.34);
    col += vec3(1.0, 0.68, 0.32) * warmBounce * (1.0 - upBias * 0.65);

    // Subtle moving cloud shadows matching the meadow grass sea
    vec2 cloudUv = vWorldPos.xz * 0.038 - vec2(0.85, 0.35) * (uTime * 0.16);
    float cs = smoothstep(0.36, 0.72, noise2D(cloudUv) * 0.65 + noise2D(cloudUv * 2.1 + 4.3) * 0.35);
    col *= mix(0.82, 1.04, cs);

    // Atmospheric distance fog
    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.0)), 1.0);
  }
`;

// ==============================================================================
// DRIFTING SUNLIT LEAVES FLOATING FROM THE HERO TREE IN THE BREEZE
// ==============================================================================
const DriftingTreeLeaves: React.FC<{ mood: MeadowMood; isMobile: boolean }> = ({
  mood,
  isMobile,
}) => {
  const count = isMobile ? 20 : 38;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const seeds = useMemo(() => {
    const rand = mulberry32(424242);
    return Array.from({ length: count }).map(() => ({
      startX: 2.2 + (rand() - 0.5) * 3.8,
      startY: 3.4 + rand() * 2.4,
      startZ: -0.6 + (rand() - 0.5) * 3.0,
      speed: 0.075 + rand() * 0.055,
      phase: rand(),
      driftX: -5.2 - rand() * 3.8,
      driftZ: 1.4 + (rand() - 0.5) * 2.6,
      spinX: 1.4 + rand() * 2.2,
      spinY: 1.1 + rand() * 2.0,
      scale: 0.065 + rand() * 0.05,
    }));
  }, [count]);

  const leafGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.5);
    shape.bezierCurveTo(0.42, 0.25, 0.38, -0.25, 0, -0.5);
    shape.bezierCurveTo(-0.38, -0.25, -0.42, 0.25, 0, 0.5);
    return new THREE.ShapeGeometry(shape, 4);
  }, []);

  useEffect(() => () => leafGeo.dispose(), [leafGeo]);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      const u = (t * s.speed + s.phase) % 1;
      const arc = Math.sin(u * Math.PI);
      const x = s.startX + u * s.driftX + Math.sin(t * 1.9 + s.phase * 14) * 0.35;
      const y = Math.max(0.25, s.startY - u * (s.startY - 0.3) + Math.sin(t * 2.7 + s.phase * 10) * 0.22);
      const z = s.startZ + u * s.driftZ + Math.cos(t * 1.5 + s.phase * 12) * 0.28;

      dummy.position.set(x, y, z);
      dummy.rotation.set(
        t * s.spinX + s.phase * 6,
        t * s.spinY + s.phase * 4,
        Math.sin(t * 2.2 + s.phase * 8) * 0.8,
      );
      dummy.scale.setScalar(s.scale * Math.min(1, arc * 3.2));
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  const color = mood === 'night' ? '#8ED0E0' : mood === 'golden' ? '#F6CA6A' : '#A9DF5B';

  return (
    <instancedMesh ref={meshRef} args={[leafGeo, undefined, count]} frustumCulled={false}>
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={mood === 'night' ? 0.35 : 0.14}
        roughness={0.75}
        side={THREE.DoubleSide}
      />
    </instancedMesh>
  );
};

// ==============================================================================
// MAIN GHIBLI GROVE & GARDEN SHRUBS COMPONENT (1 Bark Draw Call + 1 Foliage Draw Call!)
// ==============================================================================
interface GhibliMeadowTreesProps {
  mood: MeadowMood;
  sunDir: THREE.Vector3;
  isMobile: boolean;
  terrainHeight: (x: number, z: number) => number;
}

export const GhibliMeadowTrees: React.FC<GhibliMeadowTreesProps> = ({
  mood,
  sunDir,
  isMobile,
  terrainHeight,
}) => {
  const foliageMatRef = useRef<THREE.ShaderMaterial>(null);

  const leafTexture = useMemo(() => createGhibliLeafClusterTexture(), []);
  const barkTexture = useMemo(() => createBarkTexture(), []);

  useEffect(() => {
    return () => {
      leafTexture.dispose();
      barkTexture.dispose();
    };
  }, [leafTexture, barkTexture]);

  const { barkGeometry, foliageGeometry, blossomPositions } = useMemo(() => {
    const acc: TubeAccumulator = {
      positions: [],
      normals: [],
      uvs: [],
      colors: [],
      indices: [],
    };
    const allLobes: CanopyLobe[] = [];

    // 1. Hero Ghibli Oak Tree framing the right-rear side of the cottage (intimate yet 100% zero-clipping!)
    // Cliff-top tree is deeply seated into the mossy rock plateau at [-12.8, -6.5] so zero root gaps appear!
    const cliffTopY = terrainHeight(-12.8, -6.5) + 3.85;
    const treePlacements: TreePlacement[] = [
      { pos: [4.25, 0.0, -0.95], scale: 0.94, yaw: 0.06, isHero: true, seed: 1001 },
      // 2. Iconic Cliff-Top Ghibli Tree firmly rooted on the mossy waterfall cliff plateau!
      { pos: [-12.8, cliffTopY, -6.5], scale: 0.9, yaw: 0.85, isHero: false, seed: 1555 },
      // 3. Full 360-degree Scenic Open-World Valley Groves (r >= 20m -> zero camera orbit collisions!)
      // Front-left meadow knolls
      {
        pos: [-15.8, terrainHeight(-15.8, 14.2) - 0.15, 14.2],
        scale: 1.32,
        yaw: 1.9,
        isHero: false,
        seed: 2101,
      },
      {
        pos: [-21.5, terrainHeight(-21.5, 5.8) - 0.15, 5.8],
        scale: 1.42,
        yaw: 0.4,
        isHero: false,
        seed: 2102,
      },
      {
        pos: [-5.2, terrainHeight(-5.2, 22.5) - 0.15, 22.5],
        scale: 1.38,
        yaw: 2.8,
        isHero: false,
        seed: 2103,
      },
      // Front-right & right wide valley (outside orbit ring r=14.3)
      {
        pos: [17.8, terrainHeight(17.8, 12.2) - 0.15, 12.2],
        scale: 1.34,
        yaw: 3.6,
        isHero: false,
        seed: 2104,
      },
      {
        pos: [21.2, terrainHeight(21.2, -1.5) - 0.15, -1.5],
        scale: 1.45,
        yaw: 1.1,
        isHero: false,
        seed: 2105,
      },
      {
        pos: [10.2, terrainHeight(10.2, 23.2) - 0.15, 23.2],
        scale: 1.48,
        yaw: 5.1,
        isHero: false,
        seed: 2106,
      },
      // Back & ridge companions
      {
        pos: [14.2, terrainHeight(14.2, -15.2) - 0.15, -15.2],
        scale: 1.38,
        yaw: 2.5,
        isHero: false,
        seed: 3003,
      },
      {
        pos: [-21.5, terrainHeight(-21.5, -17.5) - 0.15, -17.5],
        scale: 1.55,
        yaw: 4.1,
        isHero: false,
        seed: 4004,
      },
      {
        pos: [5.4, terrainHeight(5.4, -22.0) - 0.15, -22.0],
        scale: 1.48,
        yaw: 0.7,
        isHero: false,
        seed: 5005,
      },
      {
        pos: [-5.8, terrainHeight(-5.8, -24.2) - 0.15, -24.2],
        scale: 1.58,
        yaw: 3.3,
        isHero: false,
        seed: 6006,
      },
    ];

    for (const tp of treePlacements) {
      const { lobes } = buildTreeStructure(acc, tp);
      allLobes.push(...lobes);
    }

    // 4. Lush Ghibli Flowering Garden Shrubs placed cleanly OUTSIDE picket fence & stone walls (zero clipping!)
    const shrubSites: [number, number, number, number][] = [
      [-2.85, 0.34, 2.38, 0.56],
      [-2.95, 0.32, 0.55, 0.52],
      [2.85, 0.34, 2.28, 0.54],
      [3.12, 0.32, 0.72, 0.5],
      [-7.0, terrainHeight(-7.0, -3.8) + 0.32, -3.8, 0.58],
      [-11.2, terrainHeight(-11.2, 0.3) + 0.3, 0.3, 0.54],
    ];

    const blossomPts: { pos: [number, number, number]; color: string; scale: number }[] = [];
    const flowerPalette = ['#FFF7EA', '#F9B8B0', '#FFE08A', '#F6C7DF'];
    const flowerRand = mulberry32(778899);

    for (let i = 0; i < shrubSites.length; i++) {
      const [sx, sy, sz, sr] = shrubSites[i];
      allLobes.push({
        center: new THREE.Vector3(sx, sy, sz),
        rx: sr * 1.18,
        ry: sr * 0.85,
        rz: sr * 1.12,
        cardCount: isMobile ? 20 : 32,
        cardScale: sr * 0.72,
        tintBias: (flowerRand() - 0.5) * 0.45,
      });

      // Soft painterly blossoms tucked onto the sunlit outer surface of each shrub
      const bCount = isMobile ? 4 : 6;
      for (let b = 0; b < bCount; b++) {
        const a = flowerRand() * Math.PI * 2;
        const el = 0.25 + flowerRand() * 0.95;
        const r = sr * (0.78 + flowerRand() * 0.22);
        blossomPts.push({
          pos: [
            sx + Math.cos(a) * Math.cos(el) * r * 1.1,
            sy + Math.sin(el) * r * 0.82,
            sz + Math.sin(a) * Math.cos(el) * r * 1.05,
          ],
          color: flowerPalette[(i + b) % flowerPalette.length],
          scale: 0.065 + flowerRand() * 0.035,
        });
      }
    }

    // Build merged Bark BufferGeometry
    const barkGeo = new THREE.BufferGeometry();
    barkGeo.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
    barkGeo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
    barkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2));
    barkGeo.setAttribute('color', new THREE.Float32BufferAttribute(acc.colors, 3));
    barkGeo.setIndex(acc.indices);
    barkGeo.computeBoundingSphere();

    // Build single InstancedBufferGeometry for ALL leaf-cluster cards across trees + shrubs!
    const densityFactor = isMobile ? 0.62 : 1.0;
    const totalCards = allLobes.reduce(
      (sum, lobe) => sum + Math.max(8, Math.round(lobe.cardCount * densityFactor)),
      0,
    );

    const baseQuad = new THREE.PlaneGeometry(1, 1);
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseQuad.index;
    instGeo.setAttribute('position', baseQuad.getAttribute('position'));
    instGeo.setAttribute('uv', baseQuad.getAttribute('uv'));

    const offsets = new Float32Array(totalCards * 3);
    const lobeNormals = new Float32Array(totalCards * 3);
    const scales = new Float32Array(totalCards);
    const rotations = new Float32Array(totalCards);
    const phases = new Float32Array(totalCards);
    const tints = new Float32Array(totalCards);

    const cardRand = mulberry32(314159);
    const tmpN = new THREE.Vector3();
    let idx = 0;

    for (const lobe of allLobes) {
      const count = Math.max(8, Math.round(lobe.cardCount * densityFactor));
      for (let i = 0; i < count; i++) {
        // Fibonacci-jittered ellipsoid shell distribution -> zero bald spots, lush fluffy volume!
        const u = (i + 0.5) / count;
        const phi = Math.acos(1 - 2 * u) + (cardRand() - 0.5) * 0.28;
        const theta = i * 2.3999632 + (cardRand() - 0.5) * 0.45;
        const radial = 0.55 + 0.48 * Math.pow(cardRand(), 0.42);

        const nx = Math.sin(phi) * Math.cos(theta);
        const ny = Math.cos(phi);
        const nz = Math.sin(phi) * Math.sin(theta);

        let px = lobe.center.x + nx * lobe.rx * radial;
        let py = lobe.center.y + ny * lobe.ry * radial;
        let pz = lobe.center.z + nz * lobe.rz * radial;

        // Strict 3D Cottage + Sloped Roof + Dormer Volume Guard -> mathematically ZERO leaf clipping!
        if (px > -2.95 && px < 2.98 && pz > -2.55 && pz < 2.65) {
          const roofPlaneY = 4.95 - Math.abs(pz) * 0.72;
          const dormerClearY = px > 0.0 && pz > -0.1 ? 4.88 : 0;
          const minClearY = Math.max(roofPlaneY, dormerClearY, 3.15);
          if (py > 1.2 && py < minClearY) {
            // Lift canopy leaves gently above the roof slope & nudge slightly outward
            py = minClearY + 0.12 + cardRand() * 0.35;
            if (px > 1.4) px += 0.32;
          } else if (py <= 1.2 && Math.abs(px) < 2.62 && Math.abs(pz) < 2.15) {
            // Keep shrub cards cleanly outside the cottage walls
            px = px >= 0 ? 2.75 + cardRand() * 0.25 : -2.75 - cardRand() * 0.25;
          }
        }

        offsets[idx * 3] = px;
        offsets[idx * 3 + 1] = py;
        offsets[idx * 3 + 2] = pz;

        // Transferred spherical lobe normal biased gently upward for studio anime shading!
        tmpN.set(nx, ny * 0.85 + 0.35, nz).normalize();
        lobeNormals[idx * 3] = tmpN.x;
        lobeNormals[idx * 3 + 1] = tmpN.y;
        lobeNormals[idx * 3 + 2] = tmpN.z;

        scales[idx] = lobe.cardScale * (0.72 + cardRand() * 0.56);
        rotations[idx] = cardRand() * Math.PI * 2;
        phases[idx] = cardRand();
        tints[idx] = lobe.tintBias + (cardRand() - 0.5) * 0.45;
        idx++;
      }
    }

    instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    instGeo.setAttribute('aLobeNormal', new THREE.InstancedBufferAttribute(lobeNormals, 3));
    instGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 1));
    instGeo.setAttribute('aRotation', new THREE.InstancedBufferAttribute(rotations, 1));
    instGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    instGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 1));
    instGeo.instanceCount = idx;
    instGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, -8), 45);
    baseQuad.dispose();

    return {
      barkGeometry: barkGeo,
      foliageGeometry: instGeo,
      blossomPositions: blossomPts,
    };
  }, [isMobile, terrainHeight]);

  useEffect(() => {
    return () => {
      barkGeometry.dispose();
      foliageGeometry.dispose();
    };
  }, [barkGeometry, foliageGeometry]);

  const foliageUniforms = useMemo(
    () => ({
      uLeafMap: { value: leafTexture },
      uTime: { value: 0 },
      uWindStrength: { value: 1.0 },
      uSunDir: { value: sunDir.clone() },
      uShadowColor: { value: new THREE.Color('#244236') },
      uMidColor: { value: new THREE.Color('#789A3F') },
      uLitColor: { value: new THREE.Color('#F0C869') },
      uRimColor: { value: new THREE.Color('#FFE094') },
      uFogColor: { value: new THREE.Color('#FFDAB0') },
      uFogNear: { value: 32.0 },
      uFogFar: { value: 92.0 },
      uNightMix: { value: 0.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [leafTexture],
  );

  useEffect(() => {
    if (!foliageMatRef.current) return;
    const u = foliageMatRef.current.uniforms;
    u.uSunDir.value.copy(sunDir);

    if (mood === 'night') {
      u.uShadowColor.value.set('#0D1D33');
      u.uMidColor.value.set('#1C4454');
      u.uLitColor.value.set('#5A9CB6');
      u.uRimColor.value.set('#9DD4EB');
      u.uFogColor.value.set('#2B4268');
      u.uNightMix.value = 1.0;
    } else if (mood === 'golden') {
      u.uShadowColor.value.set('#244236');
      u.uMidColor.value.set('#73943C');
      u.uLitColor.value.set('#EBC364');
      u.uRimColor.value.set('#FFE39B');
      u.uFogColor.value.set('#FFDAB0');
      u.uNightMix.value = 0.0;
    } else {
      u.uShadowColor.value.set('#1E5A52');
      u.uMidColor.value.set('#4CA44B');
      u.uLitColor.value.set('#AEE15B');
      u.uRimColor.value.set('#F5FFBA');
      u.uFogColor.value.set('#DDF3FF');
      u.uNightMix.value = 0.0;
    }
  }, [mood, sunDir]);

  useFrame((_, delta) => {
    if (foliageMatRef.current) {
      foliageMatRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    }
  });

  return (
    <group>
      {/* Sculpted Organic Multi-Branched Trunks & Roots */}
      <mesh geometry={barkGeometry} castShadow receiveShadow>
        <meshStandardMaterial
          map={barkTexture}
          vertexColors
          color={mood === 'night' ? '#8EA3BD' : mood === 'golden' ? '#E4C2A6' : '#D5BBA6'}
          roughness={0.92}
          metalness={0.0}
        />
      </mesh>

      {/* Painterly Ghibli / Genshin Instanced Leaf-Cluster Canopy & Garden Shrubs */}
      <mesh geometry={foliageGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={foliageMatRef}
          vertexShader={FOLIAGE_VERTEX_SHADER}
          fragmentShader={FOLIAGE_FRAGMENT_SHADER}
          uniforms={foliageUniforms}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Soft Blossoms nestled in the garden shrubs */}
      {blossomPositions.map((b, i) => (
        <mesh key={i} position={b.pos} scale={b.scale}>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial
            color={b.color}
            emissive={b.color}
            emissiveIntensity={mood === 'night' ? 0.25 : 0.08}
            roughness={0.85}
          />
        </mesh>
      ))}

      {/* Drifting Sunlit Leaves floating across the cottage in the wind */}
      <DriftingTreeLeaves mood={mood} isMobile={isMobile} />
    </group>
  );
};
