import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MeadowMood } from './MeadowHomeScene';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pond & Waterfall shared world coordinates (framed cleanly to the left of the cottage!)
export const POND_CENTER: [number, number] = [-9.4, -2.2];
export const POND_RADII: [number, number] = [3.75, 2.95];
export const CLIFF_CENTER: [number, number] = [-12.2, -5.8];

interface RockAccum {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
}

/**
 * Appends a sculpted faceted-organic Genshin/Ghibli boulder or cliff crag slab into merged arrays.
 */
function appendStylizedRock(
  acc: RockAccum,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  yaw: number,
  seed: number,
  detail = 2,
  flatTop = false,
) {
  const rand = mulberry32(seed);
  const src = new THREE.IcosahedronGeometry(1, detail);
  const nonIdx = src.toNonIndexed();
  src.dispose();

  const pos = nonIdx.attributes.position;
  const phaseX = rand() * 10;
  const phaseY = rand() * 10;
  const phaseZ = rand() * 10;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const v = new THREE.Vector3();

  // Organic layered crag displacement (deterministic per rock)
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = Math.sin(v.x * 2.9 + phaseX) * Math.cos(v.y * 2.4 + phaseY) * Math.sin(v.z * 2.7 + phaseZ);
    const n2 = Math.cos(v.x * 5.2 - v.z * 4.7 + phaseY) * 0.5;
    const disp = 1.0 + n1 * 0.22 + n2 * 0.09;
    v.multiplyScalar(disp);

    // Flatten top slightly for terraced cliff plateaus (allows cliff-top tree & waterfall ledge!)
    if (flatTop && v.y > 0.45) {
      v.y = 0.45 + (v.y - 0.45) * 0.32;
    }
    // Slight inward taper toward top so cliff feels sturdy & monumental
    const taper = 1.0 - Math.max(0, v.y) * 0.16;
    v.x *= sx * taper;
    v.y *= sy;
    v.z *= sz * taper;

    const rx = v.x * cosY - v.z * sinY;
    const rz = v.x * sinY + v.z * cosY;
    pos.setXYZ(i, cx + rx, cy + v.y, cz + rz);
  }

  nonIdx.computeVertexNormals();
  const norm = nonIdx.attributes.normal;
  const baseV = acc.positions.length / 3;
  const toneShift = 0.88 + rand() * 0.22;

  for (let i = 0; i < pos.count; i++) {
    acc.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    acc.normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    acc.colors.push(toneShift, toneShift, toneShift);
    acc.indices.push(baseV + i);
  }
  nonIdx.dispose();
}

// ==============================================================================
// 1. STYLIZED MOSSY ANIME ROCK & CLIFF SHADER (100% NaN-Safe GLSL ES)
// ==============================================================================
const ROCK_VERTEX_SHADER = /* glsl */ `
  attribute vec3 color;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vTone;
  varying float vDist;

  void main() {
    vTone = color.r;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 mvPos = viewMatrix * wp;
    vDist = length(mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ROCK_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uRockLight;
  uniform vec3 uRockShadow;
  uniform vec3 uMossLit;
  uniform vec3 uMossShadow;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vTone;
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
    vec3 N = normalize(vNormal);
    vec3 L = normalize(uSunDir);
    float ndl = dot(N, L) * 0.5 + 0.5;

    // Subtle geological strata bands & painterly rock grain
    float strata = noise2D(vec2(vWorldPos.x * 0.45 + vWorldPos.z * 0.45, vWorldPos.y * 1.4));
    float rockBand = smoothstep(0.28, 0.72, ndl + (strata - 0.5) * 0.24);
    vec3 rockCol = mix(uRockShadow, uRockLight, rockBand) * vTone;

    // Stylized lush moss / grass cap on upward-facing cliff ledges & boulder tops
    float mossNoise = noise2D(vWorldPos.xz * 0.65);
    float mossMask = smoothstep(0.46, 0.72, N.y + (mossNoise - 0.5) * 0.26);
    // Keep very bottom wet shoreline rocks darker & moss-free
    float wetBand = 1.0 - smoothstep(-0.35, 0.45, vWorldPos.y);
    mossMask *= (1.0 - wetBand * 0.85);

    vec3 mossCol = mix(uMossShadow, uMossLit, smoothstep(0.32, 0.78, ndl));
    vec3 col = mix(rockCol, mossCol, mossMask);

    // Subtle wet darkening near pond water surface
    col *= mix(1.0, 0.72, wetBand * 0.55);

    // Distance atmospheric fog
    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.9)), 1.0);
  }
`;

// ==============================================================================
// 2. ANIMATED GHIBLI WATERFALL SHEET SHADER (Scrolling Foam Streaks + Plunge Spray)
// ==============================================================================
const WATERFALL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vDist;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Gentle liquid breathing ripple along the cascading sheet
    float wave = sin(uv.y * 10.0 + uTime * 5.2 + uv.x * 5.0) * 0.045;
    pos.z += wave * (1.0 - uv.y * 0.6);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vDist = length(mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const WATERFALL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uWaterDeep;
  uniform vec3 uWaterLight;
  uniform vec3 uFoamColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec2 vUv;
  varying float vDist;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.12);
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
    // Organic tapered stream edges so waterfall looks natural, never a hard rectangle!
    float edgeDist = abs(vUv.x - 0.5) * 2.0;
    float edgeNoise = noise2D(vec2(vUv.x * 4.0, vUv.y * 3.0 + uTime * 1.1)) * 0.16;
    float edgeFade = 1.0 - smoothstep(0.68 - edgeNoise, 1.0, edgeDist);
    if (edgeFade < 0.02) discard;

    // Two layers of vertical rushing anime foam streaks
    float streak1 = noise2D(vec2(vUv.x * 11.0, vUv.y * 4.2 + uTime * 1.95));
    float streak2 = noise2D(vec2(vUv.x * 20.0 + 3.1, vUv.y * 6.5 + uTime * 2.85));
    float streaks = smoothstep(0.42, 0.78, streak1 * 0.62 + streak2 * 0.48);

    // Bright frothy lip at crest (vUv.y near 1) & turbulent splash foam at plunge base (vUv.y near 0)
    float topFoam = smoothstep(0.80, 0.98, vUv.y + streak2 * 0.12);
    float bottomFoam = 1.0 - smoothstep(0.04, 0.28, vUv.y - streak1 * 0.12);
    float sideFoam = smoothstep(0.55, 0.88, edgeDist + streak2 * 0.12);

    float foam = clamp(streaks * 0.58 + topFoam * 0.85 + bottomFoam * 0.95 + sideFoam * 0.45, 0.0, 1.0);

    vec3 body = mix(uWaterDeep, uWaterLight, 0.35 + 0.65 * vUv.y);
    vec3 col = mix(body, uFoamColor, foam);

    // Soft fade at very top & very bottom for seamless blending
    float topCap = 1.0 - smoothstep(0.94, 1.0, vUv.y);
    float alpha = edgeFade * topCap * mix(0.84, 0.98, foam);

    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.2)), alpha);
  }
`;

// ==============================================================================
// 3. SHIMMERING ANIME MOUNTAIN POND SHADER (Caustics + Plunge Ripples + Shore Foam)
// ==============================================================================
const POND_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vDist;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 mvPos = viewMatrix * wp;
    vDist = length(mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const POND_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform vec3 uGlintColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vDist;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.12);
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
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float edgeWobble = (noise2D(p * 3.5 + 1.2) - 0.5) * 0.18;
    float radial = r + edgeWobble;
    if (radial > 1.0) discard;

    // Animated expanding plunge ripples originating near waterfall impact point (-0.38, -0.45)
    vec2 impact = p - vec2(-0.34, -0.42);
    float impDist = length(impact);
    float ringWave = sin(impDist * 22.0 - uTime * 3.8) * 0.5 + 0.5;
    float plungeRings = smoothstep(0.74, 0.96, ringWave) * (1.0 - smoothstep(0.05, 0.95, impDist));
    float plungeCore = 1.0 - smoothstep(0.08, 0.34, impDist + (noise2D(p * 6.0 - uTime) - 0.5) * 0.14);

    // Stylized caustic light web
    float c1 = noise2D(vWorldPos.xz * 1.45 + vec2(uTime * 0.32, uTime * 0.24));
    float c2 = noise2D(vWorldPos.xz * 2.35 - vec2(uTime * 0.28, -uTime * 0.19));
    float caustics = smoothstep(0.60, 0.88, c1 * 0.55 + c2 * 0.55);

    // Shoreline crisp anime foam ring
    float shoreFoam = smoothstep(0.80, 0.95, radial + (c1 - 0.5) * 0.08);
    float alpha = (1.0 - smoothstep(0.91, 1.0, radial)) * 0.90;

    vec3 water = mix(uDeepColor, uShallowColor, smoothstep(0.25, 0.88, radial));
    water += uGlintColor * caustics * 0.24;

    // Sparkling sun/moon water glints
    float sparkle = smoothstep(0.84, 0.98, noise2D(vWorldPos.xz * 3.8 + vec2(uTime * 0.55, -uTime * 0.42)));
    water += uGlintColor * sparkle * 0.55;

    float foam = clamp(shoreFoam * 0.72 + plungeRings * 0.65 + plungeCore * 0.88, 0.0, 1.0);
    vec3 col = mix(water, uFoamColor, foam);

    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.2)), alpha);
  }
`;

// ==============================================================================
// 4. SOFT LUMINOUS BILLBOARD WATERFALL MIST (Zero polygon sphere edges!)
// ==============================================================================
const MIST_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec4 centerWorld = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float sx = length(vec3(modelMatrix[0][0], modelMatrix[0][1], modelMatrix[0][2]));
    vec3 worldPos = centerWorld.xyz + camRight * (position.x * sx) + camUp * (position.y * sx);
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const MIST_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d2 = dot(p, p);
    if (d2 > 1.0) discard;
    float soft = exp(-d2 * 3.6) * (1.0 - smoothstep(0.65, 1.0, d2));
    gl_FragColor = vec4(uColor, soft * uOpacity);
  }
`;

const WaterfallMist: React.FC<{
  origin: [number, number, number];
  mood: MeadowMood;
  isMobile: boolean;
}> = ({ origin, mood, isMobile }) => {
  const count = isMobile ? 9 : 14;
  const groupRef = useRef<THREE.Group>(null);

  const puffs = useMemo(() => {
    const rand = mulberry32(889911);
    return Array.from({ length: count }).map((_, i) => ({
      offsetX: (rand() - 0.5) * 1.9,
      offsetZ: (rand() - 0.5) * 1.2,
      phase: i / count + rand() * 0.15,
      speed: 0.24 + rand() * 0.12,
      driftX: 0.28 + rand() * 0.5,
      driftZ: 0.35 + rand() * 0.55,
      maxScale: 1.15 + rand() * 0.85,
    }));
  }, [count]);

  const mistCol = useMemo(
    () =>
      new THREE.Color(
        mood === 'night' ? '#B9E2FF' : mood === 'golden' ? '#FFF4E6' : '#FFFFFF',
      ),
    [mood],
  );

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    groupRef.current.children.forEach((child, i) => {
      const p = puffs[i];
      const u = (t * p.speed + p.phase) % 1;
      child.position.set(
        origin[0] + p.offsetX + u * p.driftX,
        origin[1] + 0.12 + u * 1.15,
        origin[2] + p.offsetZ + u * p.driftZ,
      );
      child.scale.setScalar(0.65 + u * p.maxScale);
      const mat = (child as THREE.Mesh).material as THREE.ShaderMaterial;
      if (mat?.uniforms) {
        mat.uniforms.uColor.value.copy(mistCol);
        mat.uniforms.uOpacity.value = Math.sin(u * Math.PI) * (mood === 'night' ? 0.26 : 0.42);
      }
    });
  });

  return (
    <group ref={groupRef}>
      {puffs.map((_, i) => (
        <mesh key={i}>
          <planeGeometry args={[1, 1]} />
          <shaderMaterial
            vertexShader={MIST_VERTEX_SHADER}
            fragmentShader={MIST_FRAGMENT_SHADER}
            uniforms={{
              uColor: { value: mistCol.clone() },
              uOpacity: { value: 0.35 },
            }}
            transparent
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
};

// ==============================================================================
// MAIN SCENIC WATERFALL CLIFF, MOUNTAIN POND & MOSSY BOULDERS COMPONENT
// ==============================================================================
interface GhibliWaterfallCliffProps {
  mood: MeadowMood;
  sunDir: THREE.Vector3;
  isMobile: boolean;
  terrainHeight: (x: number, z: number) => number;
}

export const GhibliWaterfallCliff: React.FC<GhibliWaterfallCliffProps> = ({
  mood,
  sunDir,
  isMobile,
  terrainHeight,
}) => {
  const rockMatRef = useRef<THREE.ShaderMaterial>(null);
  const wfMatRef = useRef<THREE.ShaderMaterial>(null);
  const pondMatRef = useRef<THREE.ShaderMaterial>(null);

  // Base terrain elevation at the cliff & pond
  const pondY = useMemo(
    () => terrainHeight(POND_CENTER[0], POND_CENTER[1]) + 0.14,
    [terrainHeight],
  );
  const cliffBaseY = useMemo(
    () => terrainHeight(CLIFF_CENTER[0], CLIFF_CENTER[1]),
    [terrainHeight],
  );

  // Build ALL cliff crags + pond shore boulders + meadow accent stones into ONE merged BufferGeometry!
  const rocksGeometry = useMemo(() => {
    const acc: RockAccum = { positions: [], normals: [], colors: [], indices: [] };

    // A. Main Multi-Tier Mossy Waterfall Cliff Crag at [-10.4, cliffBaseY, -6.2]
    const cx = CLIFF_CENTER[0];
    const cz = CLIFF_CENTER[1];
    // Core monumental cliff plateau (supports cliff-top Ghibli tree!)
    appendStylizedRock(acc, cx - 0.6, cliffBaseY + 2.1, cz - 0.7, 3.6, 3.85, 3.2, 0.4, 501, 2, true);
    // Left flanking crag shoulder
    appendStylizedRock(acc, cx - 3.2, cliffBaseY + 1.5, cz + 0.4, 2.55, 2.95, 2.4, 1.1, 502, 2, true);
    // Right crag shoulder framing the waterfall chute
    appendStylizedRock(acc, cx + 2.1, cliffBaseY + 1.35, cz - 1.3, 2.25, 2.85, 2.2, 2.2, 503, 2, true);
    // Upper recessed waterfall lip shelf
    appendStylizedRock(acc, cx + 0.55, cliffBaseY + 2.45, cz + 0.45, 2.0, 2.4, 1.9, 0.7, 504, 2, true);
    // Lower stepped rock terraces plunging into the pond
    appendStylizedRock(acc, cx - 1.5, cliffBaseY + 0.55, cz + 1.9, 1.85, 1.45, 1.65, 1.7, 505, 1, false);
    appendStylizedRock(acc, cx + 2.4, cliffBaseY + 0.45, cz + 0.85, 1.65, 1.35, 1.55, 0.3, 506, 1, false);

    // B. Sculpted Pond Shoreline Boulders framing the shifted pond [-9.4, -2.2] organically
    const shoreRocks: [number, number, number, number, number, number][] = [
      [-12.6, -2.2, 1.15, 0.78, 0.95, 601],
      [-11.9, 0.1, 0.85, 0.55, 0.78, 602],
      [-6.5, -4.1, 1.05, 0.72, 0.92, 603],
      [-5.9, -2.3, 0.75, 0.46, 0.68, 604],
      [-7.1, 0.35, 0.68, 0.42, 0.62, 605],
      [-10.4, 0.75, 0.78, 0.48, 0.66, 606],
      [-11.2, -3.4, 0.95, 0.68, 0.85, 607],
    ];
    for (const [rx, rz, sx, sy, sz, sd] of shoreRocks) {
      const ry = terrainHeight(rx, rz);
      appendStylizedRock(acc, rx, ry + sy * 0.25, rz, sx, sy, sz, sd * 0.7, sd, 1, false);
    }

    // C. Scenic Mossy Boulders dotted around the meadow & garden edges (zero blocking camera!)
    const meadowBoulders: [number, number, number, number, number, number][] = [
      [-4.35, 2.35, 0.72, 0.46, 0.62, 701],
      [-4.95, 1.75, 0.45, 0.32, 0.42, 702],
      [5.55, 2.15, 0.82, 0.52, 0.72, 703],
      [6.2, 1.55, 0.48, 0.34, 0.44, 704],
      [-7.2, 8.8, 1.15, 0.72, 0.98, 705],
      [11.8, 7.6, 1.25, 0.78, 1.05, 706],
      [9.4, -8.5, 1.35, 0.88, 1.15, 707],
      [-15.2, 2.8, 1.55, 1.05, 1.32, 708],
    ];
    for (const [rx, rz, sx, sy, sz, sd] of meadowBoulders) {
      const ry = terrainHeight(rx, rz);
      appendStylizedRock(acc, rx, ry + sy * 0.22, rz, sx, sy, sz, sd * 1.1, sd, 1, false);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(acc.colors, 3));
    geo.setIndex(acc.indices);
    geo.computeBoundingSphere();
    return geo;
  }, [cliffBaseY, terrainHeight]);

  // Curved cascading waterfall sheet geometry spilling over the cliff ledge into the pond!
  const waterfallGeometry = useMemo(() => {
    const w = 1.95;
    const h = 4.65;
    const geo = new THREE.PlaneGeometry(w, h, 10, 22);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = (y + h / 2) / h; // 0 = bottom plunge, 1 = top lip
      // Graceful parabolic water arc curving outward as it spills off the ledge
      const arcZ = Math.sin((1 - t) * Math.PI * 0.62) * 0.95 - (1 - t) * 0.15;
      // Gently widens slightly as it splashes down
      const x = pos.getX(i) * (0.82 + (1 - t) * 0.36);
      pos.setXYZ(i, x, y, arcZ);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      rocksGeometry.dispose();
      waterfallGeometry.dispose();
    };
  }, [rocksGeometry, waterfallGeometry]);

  const rockUniforms = useMemo(
    () => ({
      uSunDir: { value: sunDir.clone() },
      uRockLight: { value: new THREE.Color('#B09A88') },
      uRockShadow: { value: new THREE.Color('#575261') },
      uMossLit: { value: new THREE.Color('#9AA948') },
      uMossShadow: { value: new THREE.Color('#395638') },
      uFogColor: { value: new THREE.Color('#FFDAB0') },
      uFogNear: { value: 30.0 },
      uFogFar: { value: 86.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const wfUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWaterDeep: { value: new THREE.Color('#478CA8') },
      uWaterLight: { value: new THREE.Color('#A2DFEB') },
      uFoamColor: { value: new THREE.Color('#FFF4E4') },
      uFogColor: { value: new THREE.Color('#FFDAB0') },
      uFogNear: { value: 30.0 },
      uFogFar: { value: 86.0 },
    }),
    [],
  );

  const pondUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone() },
      uDeepColor: { value: new THREE.Color('#2E6F88') },
      uShallowColor: { value: new THREE.Color('#6BB7BE') },
      uFoamColor: { value: new THREE.Color('#FFF4E4') },
      uGlintColor: { value: new THREE.Color('#FFE09E') },
      uFogColor: { value: new THREE.Color('#FFDAB0') },
      uFogNear: { value: 30.0 },
      uFogFar: { value: 86.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (rockMatRef.current) {
      const u = rockMatRef.current.uniforms;
      u.uSunDir.value.copy(sunDir);
      if (mood === 'night') {
        u.uRockLight.value.set('#647696');
        u.uRockShadow.value.set('#222C45');
        u.uMossLit.value.set('#2A5864');
        u.uMossShadow.value.set('#122836');
        u.uFogColor.value.set('#2B4268');
      } else if (mood === 'golden') {
        u.uRockLight.value.set('#BA9C87');
        u.uRockShadow.value.set('#5A5263');
        u.uMossLit.value.set('#A5AA45');
        u.uMossShadow.value.set('#3A5934');
        u.uFogColor.value.set('#FFDAB0');
      } else {
        u.uRockLight.value.set('#A6AEAE');
        u.uRockShadow.value.set('#586B78');
        u.uMossLit.value.set('#7AC24E');
        u.uMossShadow.value.set('#2A6B46');
        u.uFogColor.value.set('#DDF3FF');
      }
    }

    if (wfMatRef.current) {
      const u = wfMatRef.current.uniforms;
      if (mood === 'night') {
        u.uWaterDeep.value.set('#1B486B');
        u.uWaterLight.value.set('#64B1D6');
        u.uFoamColor.value.set('#D5EEFF');
        u.uFogColor.value.set('#2B4268');
      } else if (mood === 'golden') {
        u.uWaterDeep.value.set('#4D8BA3');
        u.uWaterLight.value.set('#C5DCE0');
        u.uFoamColor.value.set('#FFF2DF');
        u.uFogColor.value.set('#FFDAB0');
      } else {
        u.uWaterDeep.value.set('#2B91C2');
        u.uWaterLight.value.set('#8FE6F7');
        u.uFoamColor.value.set('#FFFFFF');
        u.uFogColor.value.set('#DDF3FF');
      }
    }

    if (pondMatRef.current) {
      const u = pondMatRef.current.uniforms;
      u.uSunDir.value.copy(sunDir);
      if (mood === 'night') {
        u.uDeepColor.value.set('#143554');
        u.uShallowColor.value.set('#2D6E8E');
        u.uFoamColor.value.set('#C9E8FF');
        u.uGlintColor.value.set('#A6DCFF');
        u.uFogColor.value.set('#2B4268');
      } else if (mood === 'golden') {
        u.uDeepColor.value.set('#366D87');
        u.uShallowColor.value.set('#7BB8BD');
        u.uFoamColor.value.set('#FFF2DF');
        u.uGlintColor.value.set('#FFE39B');
        u.uFogColor.value.set('#FFDAB0');
      } else {
        u.uDeepColor.value.set('#1E7EAE');
        u.uShallowColor.value.set('#68D4DF');
        u.uFoamColor.value.set('#FFFFFF');
        u.uGlintColor.value.set('#FFFCE0');
        u.uFogColor.value.set('#DDF3FF');
      }
    }
  }, [mood, sunDir]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (wfMatRef.current) wfMatRef.current.uniforms.uTime.value += dt;
    if (pondMatRef.current) pondMatRef.current.uniforms.uTime.value += dt;
  });

  // Waterfall plunge position right at the back-left edge of the mountain pond
  const wfPos: [number, number, number] = [CLIFF_CENTER[0] + 1.35, pondY + 2.15, CLIFF_CENTER[1] + 1.75];
  const plungeOrigin: [number, number, number] = [wfPos[0] + 0.55, pondY + 0.05, wfPos[2] + 0.62];

  return (
    <group>
      {/* 1. Merged Stylized Mossy Cliff & Meadow Boulders (1 draw call!) */}
      <mesh geometry={rocksGeometry} castShadow receiveShadow>
        <shaderMaterial
          ref={rockMatRef}
          vertexShader={ROCK_VERTEX_SHADER}
          fragmentShader={ROCK_FRAGMENT_SHADER}
          uniforms={rockUniforms}
        />
      </mesh>

      {/* 2. Animated Ghibli Waterfall Sheet */}
      <mesh geometry={waterfallGeometry} position={wfPos} rotation={[0, 0.68, 0]}>
        <shaderMaterial
          ref={wfMatRef}
          vertexShader={WATERFALL_VERTEX_SHADER}
          fragmentShader={WATERFALL_FRAGMENT_SHADER}
          uniforms={wfUniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 3. Shimmering Mountain Pond Surface */}
      <mesh
        position={[POND_CENTER[0], pondY, POND_CENTER[1]]}
        rotation={[-Math.PI / 2, 0, 0.35]}
      >
        <planeGeometry args={[POND_RADII[0] * 2.15, POND_RADII[1] * 2.15, 1, 1]} />
        <shaderMaterial
          ref={pondMatRef}
          vertexShader={POND_VERTEX_SHADER}
          fragmentShader={POND_FRAGMENT_SHADER}
          uniforms={pondUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* 4. Rising Billowing Waterfall Mist Puffs */}
      <WaterfallMist origin={plungeOrigin} mood={mood} isMobile={isMobile} />
    </group>
  );
};
