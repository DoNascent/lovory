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

// Shared scenic coordinates (aligned with level carved terrain basin in MeadowHomeScene.tsx)
export const POND_CENTER: [number, number] = [-9.4, -2.2];
export const POND_RADII: [number, number] = [3.85, 3.05];
export const POND_FLOOR_Y = -0.82;
export const POND_WATER_Y = -0.36;
export const CLIFF_CENTER: [number, number] = [-12.2, -5.8];

interface RockAccum {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
}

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

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 =
      Math.sin(v.x * 2.9 + phaseX) * Math.cos(v.y * 2.4 + phaseY) * Math.sin(v.z * 2.7 + phaseZ);
    const n2 = Math.cos(v.x * 5.2 - v.z * 4.7 + phaseY) * 0.5;
    const disp = 1.0 + n1 * 0.2 + n2 * 0.08;
    v.multiplyScalar(disp);

    if (flatTop && v.y > 0.45) {
      v.y = 0.45 + (v.y - 0.45) * 0.3;
    }
    const taper = 1.0 - Math.max(0, v.y) * 0.14;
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

/**
 * Builds a physically parabolic waterfall sheet with an upper horizontal "tongue" feeding
 * smoothly over the cliff lip (v < 0) and landing at the EXACT world-space strike point (v = 1).
 * Inspired by MIT-licensed threejs-webgl-waterfall-effect (nicksonthc/ghibli-threejs).
 */
function buildParabolicSheetGeometry(
  lipWorld: THREE.Vector3,
  fallDir: THREE.Vector3, // unit XZ direction from cliff toward pond
  rightDir: THREE.Vector3, // unit XZ perpendicular to fallDir
  pondY: number,
  throwDist: number,
  width: number,
  zOffset: number,
  spread: number,
  bow: number,
): THREE.BufferGeometry {
  const segU = 12;
  const tongueRows = 4;
  const dropRows = 32;
  const totalRows = tongueRows + dropRows;
  const dropH = lipWorld.y - (pondY - 0.06);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pt = new THREE.Vector3();

  for (let r = 0; r <= totalRows; r++) {
    let v: number;
    let y: number;
    let fwd: number;
    let rowWidth: number;
    let rowBow: number;

    if (r < tongueRows) {
      // Horizontal feed stream sliding over the mossy cliff ledge toward the lip (v in [-0.14, 0))
      const t = r / tongueRows; // 0 = back on ledge, 1 = at lip
      v = -0.14 * (1 - t);
      y = lipWorld.y + 0.08 * (1 - t);
      fwd = zOffset - 0.85 * (1 - t);
      rowWidth = width * (0.86 + 0.14 * t);
      rowBow = bow * 0.15 * t;
    } else {
      // Parabolic gravity drop from lip (v = 0) straight to pond strike point (v = 1)
      v = (r - tongueRows) / dropRows;
      y = lipWorld.y - v * dropH;
      // Exact sqrt(v) gravity trajectory -> at v=1, fwd = zOffset + throwDist!
      fwd = zOffset + throwDist * Math.sqrt(v);
      rowWidth = width * (1.0 + v * spread);
      rowBow = bow * (0.22 + 0.78 * v);
    }

    for (let c = 0; c <= segU; c++) {
      const u = c / segU;
      const centered = (u - 0.5) * 2.0; // -1..1
      const arch = (1.0 - centered * centered) * rowBow;
      const lateral = (u - 0.5) * rowWidth;

      pt.copy(lipWorld)
        .addScaledVector(fallDir, fwd + arch)
        .addScaledVector(rightDir, lateral);
      pt.y = y;

      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < segU; c++) {
      const a = r * stride + c;
      const b = (r + 1) * stride + c;
      const d = (r + 1) * stride + (c + 1);
      const e = r * stride + (c + 1);
      indices.push(a, b, e, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ==============================================================================
// 1. STYLIZED MOSSY ANIME ROCK & WET CLIFF SHADER (Strict GLSL ES, NaN-safe)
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
  uniform vec3 uImpactWorld;
  uniform float uPondY;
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

    float strata = noise2D(vec2(vWorldPos.x * 0.45 + vWorldPos.z * 0.45, vWorldPos.y * 1.4));
    float rockBand = smoothstep(0.28, 0.72, ndl + (strata - 0.5) * 0.24);
    vec3 rockCol = mix(uRockShadow, uRockLight, rockBand) * vTone;

    // Soaked dark glistening cliff face immediately behind & around the waterfall plunge
    float fallProx = 1.0 - smoothstep(1.2, 3.8, length(vWorldPos.xz - uImpactWorld.xz));
    float splashH = 1.0 - smoothstep(uPondY + 3.2, uPondY + 5.2, vWorldPos.y);
    float cliffWet = fallProx * splashH;

    // Stylized lush moss / grass cap on upward-facing cliff ledges (less moss in soaked chute)
    float mossNoise = noise2D(vWorldPos.xz * 0.65);
    float mossMask = smoothstep(0.46, 0.72, N.y + (mossNoise - 0.5) * 0.26);
    float shoreWet = 1.0 - smoothstep(uPondY - 0.2, uPondY + 0.65, vWorldPos.y);
    mossMask *= (1.0 - shoreWet * 0.88) * (1.0 - cliffWet * 0.55);

    vec3 mossCol = mix(uMossShadow, uMossLit, smoothstep(0.32, 0.78, ndl));
    vec3 col = mix(rockCol, mossCol, mossMask);

    // Darken wet rock behind waterfall & along pond waterline for crisp white-water contrast
    float totalWet = clamp(max(shoreWet * 0.65, cliffWet * 0.82), 0.0, 1.0);
    col = mix(col, col * vec3(0.52, 0.58, 0.62), totalWet);

    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.9)), 1.0);
  }
`;

// ==============================================================================
// 2. 3-LAYER ACCELERATING PARABOLIC WATERFALL SHADER (Strict GLSL ES)
//    - Glassy teal at lip -> gravity-stretched aerated streaks -> tearing spray at strike
// ==============================================================================
const WATERFALL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vDist;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float drop = max(uv.y, 0.0);
    // Subtle organic liquid ripple along the falling curtain
    float ripple = sin(drop * 12.0 - uTime * uSpeed * 4.5 + uv.x * 6.0) * 0.032 * drop;
    pos += normal * ripple;

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vec4 mvPos = viewMatrix * wp;
    vDist = length(mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const WATERFALL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec4 uLayer; // x=speed, y=alphaScale, z=streakDensity, w=seed
  uniform vec3 uWaterDeep;
  uniform vec3 uWaterLight;
  uniform vec3 uFoamColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vDist;

  float h1(float n) {
    return fract(sin(n) * 43758.5453123);
  }
  float vn1(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = h1(i.x + i.y * 57.0);
    float b = h1(i.x + 1.0 + i.y * 57.0);
    float c = h1(i.x + (i.y + 1.0) * 57.0);
    float d = h1(i.x + 1.0 + (i.y + 1.0) * 57.0);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float v = max(vUv.y, 0.0);
    float x = vUv.x;
    // Gravity-accelerated streak coordinate: sqrt(v) stretches streaks as water accelerates!
    float f = sqrt(v + 0.0001) * 2.6;
    float sp = uTime * uLayer.x;

    float streak =
      vn1(vec2(x * 18.0 * uLayer.z + uLayer.w, f * 3.0 - sp * 2.2)) * 0.50 +
      vn1(vec2(x * 44.0 * uLayer.z + uLayer.w, f * 6.5 - sp * 3.4)) * 0.32 +
      vn1(vec2(x * 96.0 * uLayer.z, f * 13.0 - sp * 4.8)) * 0.18;

    // Glassy translucent teal at the lip (v=0) -> white aerated streaks below
    float aer = smoothstep(0.0, 0.24, v);
    float fray = vn1(vec2(x * 7.0 + uLayer.w, v * 5.0 - sp * 1.5));

    // Strictly ascending smoothsteps (edge0 < edge1) for NaN-free WebGL ES compliance!
    float edgeW = 0.09 + 0.17 * fray * aer;
    float edgeL = smoothstep(0.0, edgeW, x);
    float edgeR = 1.0 - smoothstep(1.0 - edgeW, 1.0, x);
    float edge = edgeL * edgeR;
    if (edge < 0.01) discard;

    // Tongue fades in smoothly behind the mossy cliff lip (vUv.y in [-0.14, 0])
    float tongueFade = smoothstep(-0.14, -0.02, vUv.y);

    // Tear gently into spray filaments over the bottom 20% near plunge strike
    float sprayNoise = vn1(vec2(x * 26.0 + uLayer.w, v * 20.0 - sp * 6.2));
    float bottomTear = 1.0 - smoothstep(0.80, 1.0, v) * smoothstep(0.32, 0.78, sprayNoise) * 0.55;

    float alpha = edge * tongueFade * bottomTear * mix(0.62, 0.30 + 0.70 * smoothstep(0.26, 0.68, streak), aer);

    // Ghibli stylized cel-water palette + bright specular crest roll (strict NaN-safe square!)
    float foamAmt = clamp(aer * smoothstep(0.36, 0.80, streak) * 1.18 + v * 0.36, 0.0, 1.0);
    float crestD = (vUv.y - 0.018) / 0.028;
    float crestRoll = exp(-(crestD * crestD)) * 0.72;
    float footFroth = smoothstep(0.82, 1.0, v) * 0.78;

    vec3 body = mix(uWaterDeep, uWaterLight, 0.3 + 0.55 * aer);
    vec3 col = mix(body, uFoamColor, clamp(foamAmt + crestRoll + footFroth, 0.0, 1.0));

    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.2)), clamp(alpha * uLayer.y, 0.0, 0.98));
  }
`;

// ==============================================================================
// 3. EXACT WORLD-SPACE ALIGNED POND SHADER (Ripples Centered AT uImpactWorld!)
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
  uniform vec3 uImpactWorld;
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
    float edgeWobble = (noise2D(p * 3.4 + 1.2) - 0.5) * 0.16;
    float radial = r + edgeWobble;
    if (radial > 1.0) discard;

    // 100% EXACT WORLD-SPACE DISTANCE from where the parabolic waterfall strikes the pond!
    vec2 toImpact = vWorldPos.xz - uImpactWorld.xz;
    float impDist = length(toImpact);
    float wob = (noise2D(vWorldPos.xz * 2.4 - uTime * 0.9) - 0.5) * 0.32;

    // Boiling frothy white plunge collar directly at the strike line (0..1.25m)
    float plungeCore = 1.0 - smoothstep(0.45, 1.35, impDist + wob);
    // Concentric expanding ripple rings radiating outward from EXACT impact center!
    float ringPhase = impDist * 4.6 - uTime * 3.2 + wob * 1.4;
    float ringWave = sin(ringPhase) * 0.5 + 0.5;
    float ringAtten = (1.0 - smoothstep(0.6, 4.6, impDist)) * smoothstep(0.35, 0.95, impDist);
    float plungeRings = smoothstep(0.76, 0.95, ringWave) * ringAtten;

    // Stylized Wind-Waker / Ghibli caustic light web
    float c1 = noise2D(vWorldPos.xz * 1.35 + vec2(uTime * 0.28, uTime * 0.22));
    float c2 = noise2D(vWorldPos.xz * 2.2 - vec2(uTime * 0.24, -uTime * 0.18));
    float caustics = smoothstep(0.58, 0.86, c1 * 0.55 + c2 * 0.55);

    // Crisp white shoreline foam ring
    float shoreFoam = smoothstep(0.81, 0.95, radial + (c1 - 0.5) * 0.08);
    float alpha = (1.0 - smoothstep(0.92, 1.0, radial)) * 0.92;

    vec3 water = mix(uDeepColor, uShallowColor, smoothstep(0.22, 0.88, radial));
    water += uGlintColor * caustics * 0.26;

    // Sparkling sun/moon surface glints
    float sparkle = smoothstep(
      0.83,
      0.97,
      noise2D(vWorldPos.xz * 3.6 + vec2(uTime * 0.52, -uTime * 0.38))
    );
    water += uGlintColor * sparkle * 0.58;

    float foam = clamp(shoreFoam * 0.72 + plungeRings * 0.78 + plungeCore * 0.96, 0.0, 1.0);
    vec3 col = mix(water, uFoamColor, foam);

    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.2)), alpha);
  }
`;

// ==============================================================================
// 4. RISING WATERFALL SPRAY MIST WITH SUBTLE 42-DEGREE SUN RAINBOW + WATER FADE
// ==============================================================================
const SPRAY_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform vec3 uImpactWorld;
  uniform vec3 uRightDir;
  uniform vec3 uFallDir;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vFade;
  varying float vSeed;

  void main() {
    vUv = uv;
    vSeed = aSeed.w;

    float ph = fract(uTime * (0.16 + 0.12 * aSeed.z) + aSeed.w);
    float sz = (0.75 + ph * 1.95) * (0.72 + 0.52 * aSeed.z);

    // Born right along the exact waterfall strike line, billowing gently forward & upward
    vec3 c = uImpactWorld
      + uRightDir * (aSeed.x * 1.05 * (1.0 + ph * 0.55) + sin(uTime * 0.5 + aSeed.w * 9.0) * 0.18)
      + uFallDir * (0.12 + ph * 1.45)
      + vec3(0.0, 0.05 + ph * ph * 2.15 + aSeed.y * 0.25, 0.0);

    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vWorldPos = c + (camRight * position.x + camUp * position.y) * sz;

    vFade = smoothstep(0.0, 0.15, ph) * (1.0 - smoothstep(0.48, 1.0, ph));
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
  }
`;

const SPRAY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uMistColor;
  uniform vec3 uSunDir;
  uniform float uPondY;
  uniform float uDayFactor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vFade;
  varying float vSeed;

  float h2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float vn2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x),
      mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    if (r > 1.0) discard;

    float n = vn2(p * 3.2 + vSeed * 17.0) * 0.6 + vn2(p * 7.2 + vSeed * 5.0) * 0.4;
    // Soft radial falloff + gentle fade near water surface so zero hard line at pond plane!
    float radialFade = 1.0 - smoothstep(0.12, 1.0, r);
    float waterFade = smoothstep(uPondY - 0.08, uPondY + 0.45, vWorldPos.y);
    float m = radialFade * (0.42 + 0.58 * n) * vFade * waterFade;

    // Subtle physical 42-degree rainbow shimmer in sunlit mist (NaN-safe normalize!)
    vec3 toFrag = vWorldPos - cameraPosition;
    vec3 vDir = toFrag / max(length(toFrag), 0.0001);
    float th = acos(clamp(dot(vDir, -normalize(uSunDir)), -1.0, 1.0));
    float k = (th - 0.706) / 0.045;
    vec3 bow = clamp(
      abs(fract(vec3(1.0, 2.0 / 3.0, 1.0 / 3.0) + (1.0 - clamp(k, 0.0, 1.0)) * 0.78) * 6.0 - 3.0) - 1.0,
      0.0,
      1.0
    );
    float bw = smoothstep(-0.4, 0.15, k) * (1.0 - smoothstep(0.85, 1.4, k)) * uDayFactor;

    vec3 col = mix(uMistColor, bow * 1.25, bw * 0.45);
    gl_FragColor = vec4(col, m * (0.28 + 0.22 * bw));
  }
`;

// ==============================================================================
// 5. BALLISTIC SPLASH DROPLETS LEAPING OUT FROM THE EXACT PLUNGE STRIKE LINE
// ==============================================================================
const WaterfallDroplets: React.FC<{
  impactWorld: THREE.Vector3;
  fallDir: THREE.Vector3;
  rightDir: THREE.Vector3;
  mood: MeadowMood;
  isMobile: boolean;
}> = ({ impactWorld, fallDir, rightDir, mood, isMobile }) => {
  const count = isMobile ? 22 : 42;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpPos = useMemo(() => new THREE.Vector3(), []);

  const drops = useMemo(() => {
    const rand = mulberry32(733199);
    return Array.from({ length: count }).map(() => ({
      lat: (rand() - 0.5) * 1.9,
      vx: (rand() - 0.5) * 1.4,
      vf: 0.7 + rand() * 1.75,
      vy: 1.6 + rand() * 1.9,
      phase: rand(),
      rate: 0.75 + rand() * 0.55,
      size: 0.042 + rand() * 0.042,
    }));
  }, [count]);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const t = clock.getElapsedTime();
    const g = 7.4;
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      const age = ((t * d.rate + d.phase) % 1) * 0.72;
      const y = d.vy * age - 0.5 * g * age * age;
      if (y < -0.05) {
        dummy.scale.setScalar(0.0001);
      } else {
        tmpPos
          .copy(impactWorld)
          .addScaledVector(rightDir, d.lat + d.vx * age)
          .addScaledVector(fallDir, d.vf * age);
        tmpPos.y = impactWorld.y + y + 0.06;
        dummy.position.copy(tmpPos);
        dummy.scale.setScalar(d.size * (1.0 - age * 0.55));
      }
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  const col = mood === 'night' ? '#CDEEFF' : mood === 'golden' ? '#FFF6E8' : '#FFFFFF';

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false} renderOrder={5}>
      <icosahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color={col} transparent opacity={0.88} depthWrite={false} />
    </instancedMesh>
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
  const pondMatRef = useRef<THREE.ShaderMaterial>(null);
  const sprayMatRef = useRef<THREE.ShaderMaterial>(null);
  const sheetMatRefs = useRef<(THREE.ShaderMaterial | null)[]>([]);

  const pondY = POND_WATER_Y;
  const cliffBaseY = useMemo(
    () => terrainHeight(CLIFF_CENTER[0], CLIFF_CENTER[1]),
    [terrainHeight],
  );

  // SINGLE SOURCE OF TRUTH for waterfall lip, trajectory, and EXACT pond strike point!
  const fallLayout = useMemo(() => {
    const lipWorld = new THREE.Vector3(CLIFF_CENTER[0] + 1.05, cliffBaseY + 3.72, CLIFF_CENTER[1] + 1.05);
    const pondCenterVec = new THREE.Vector3(POND_CENTER[0], pondY, POND_CENTER[1]);
    const fallDir = new THREE.Vector3(
      pondCenterVec.x - lipWorld.x,
      0,
      pondCenterVec.z - lipWorld.z,
    ).normalize();
    const rightDir = new THREE.Vector3(-fallDir.z, 0, fallDir.x).normalize();

    // Horizontal parabolic throw distance from cliff lip into the back half of the pond!
    const throwDist = 1.65;
    const impactWorld = lipWorld.clone().addScaledVector(fallDir, throwDist);
    impactWorld.y = pondY;

    return { lipWorld, fallDir, rightDir, throwDist, impactWorld };
  }, [cliffBaseY, pondY]);

  // Build 3 volumetric parabolic waterfall layers + 2 delicate side water threads
  const waterfallLayers = useMemo(() => {
    const { lipWorld, fallDir, rightDir, throwDist } = fallLayout;
    const specs: {
      geo: THREE.BufferGeometry;
      layerVec: THREE.Vector4;
    }[] = [
      // Back wide deep-water backing curtain
      {
        geo: buildParabolicSheetGeometry(lipWorld, fallDir, rightDir, pondY, throwDist, 2.08, -0.18, 0.34, 0.16),
        layerVec: new THREE.Vector4(0.88, 0.86, 0.9, 1.3),
      },
      // Main energetic aerated cascade sheet
      {
        geo: buildParabolicSheetGeometry(lipWorld, fallDir, rightDir, pondY, throwDist, 1.82, 0.0, 0.26, 0.28),
        layerVec: new THREE.Vector4(1.12, 0.94, 1.15, 7.9),
      },
      // Front airy frothy white veil
      {
        geo: buildParabolicSheetGeometry(lipWorld, fallDir, rightDir, pondY, throwDist, 1.38, 0.14, 0.18, 0.34),
        layerVec: new THREE.Vector4(1.36, 0.72, 1.45, 19.4),
      },
      // Left delicate side water thread trickling off flanking rock ledge
      {
        geo: buildParabolicSheetGeometry(
          lipWorld.clone().addScaledVector(rightDir, -1.25).add(new THREE.Vector3(0, -0.35, 0)),
          fallDir,
          rightDir,
          pondY,
          throwDist * 0.85,
          0.32,
          -0.06,
          0.16,
          0.12,
        ),
        layerVec: new THREE.Vector4(1.05, 0.68, 1.8, 31.2),
      },
      // Right delicate side water thread
      {
        geo: buildParabolicSheetGeometry(
          lipWorld.clone().addScaledVector(rightDir, 1.22).add(new THREE.Vector3(0, -0.25, 0)),
          fallDir,
          rightDir,
          pondY,
          throwDist * 0.88,
          0.3,
          -0.04,
          0.16,
          0.12,
        ),
        layerVec: new THREE.Vector4(1.18, 0.65, 1.9, 47.6),
      },
    ];
    return specs;
  }, [fallLayout, pondY]);

  // Instanced rising spray geometry (28 view-facing soft mist sprites born at EXACT impactWorld!)
  const sprayGeometry = useMemo(() => {
    const count = isMobile ? 16 : 28;
    const rand = mulberry32(991188);
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('uv', base.getAttribute('uv'));
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds[i * 4] = rand() * 2 - 1;
      seeds[i * 4 + 1] = rand();
      seeds[i * 4 + 2] = rand();
      seeds[i * 4 + 3] = rand();
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = count;
    base.dispose();
    return g;
  }, [isMobile]);

  // Build ALL cliff crags + pond shore boulders + meadow accent stones into ONE merged BufferGeometry!
  const rocksGeometry = useMemo(() => {
    const acc: RockAccum = { positions: [], normals: [], colors: [], indices: [] };
    const cx = CLIFF_CENTER[0];
    const cz = CLIFF_CENTER[1];

    // A. Multi-Tier Mossy Cliff Crag framing the recessed waterfall chute!
    appendStylizedRock(acc, cx - 0.6, cliffBaseY + 2.15, cz - 0.7, 3.65, 3.85, 3.25, 0.4, 501, 2, true);
    appendStylizedRock(acc, cx - 3.2, cliffBaseY + 1.55, cz + 0.4, 2.55, 2.95, 2.4, 1.1, 502, 2, true);
    appendStylizedRock(acc, cx + 2.25, cliffBaseY + 1.45, cz - 1.15, 2.2, 2.85, 2.15, 2.2, 503, 2, true);
    // Upper recessed waterfall lip shelf supporting the horizontal feed tongue solidly
    appendStylizedRock(acc, cx + 0.65, cliffBaseY + 2.48, cz + 0.55, 2.05, 2.25, 1.95, 0.7, 504, 2, true);
    // Flanking plunge-foot boulders embracing the waterfall sides
    appendStylizedRock(acc, cx - 1.35, cliffBaseY + 0.55, cz + 2.1, 1.75, 1.35, 1.55, 1.7, 505, 1, false);
    appendStylizedRock(acc, cx + 2.45, cliffBaseY + 0.5, cz + 0.95, 1.6, 1.3, 1.48, 0.3, 506, 1, false);

    // B. Pond Shoreline Boulders framing the mountain pool organically
    const shoreRocks: [number, number, number, number, number, number][] = [
      [-12.7, -2.1, 1.12, 0.76, 0.94, 601],
      [-11.9, 0.15, 0.85, 0.55, 0.78, 602],
      [-6.4, -4.0, 1.02, 0.7, 0.9, 603],
      [-5.8, -2.2, 0.74, 0.46, 0.66, 604],
      [-7.0, 0.45, 0.68, 0.42, 0.62, 605],
      [-10.4, 0.82, 0.78, 0.48, 0.66, 606],
    ];
    for (const [rx, rz, sx, sy, sz, sd] of shoreRocks) {
      const ry = terrainHeight(rx, rz);
      appendStylizedRock(acc, rx, ry + sy * 0.25, rz, sx, sy, sz, sd * 0.7, sd, 1, false);
    }

    // C. Scenic Mossy Meadow Boulders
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

  useEffect(() => {
    return () => {
      rocksGeometry.dispose();
      sprayGeometry.dispose();
      waterfallLayers.forEach((l) => l.geo.dispose());
    };
  }, [rocksGeometry, sprayGeometry, waterfallLayers]);

  const rockUniforms = useMemo(
    () => ({
      uSunDir: { value: sunDir.clone() },
      uRockLight: { value: new THREE.Color('#BA9C87') },
      uRockShadow: { value: new THREE.Color('#5A5263') },
      uMossLit: { value: new THREE.Color('#A5AA45') },
      uMossShadow: { value: new THREE.Color('#3A5934') },
      uFogColor: { value: new THREE.Color('#FFDAB0') },
      uImpactWorld: { value: fallLayout.impactWorld.clone() },
      uPondY: { value: pondY },
      uFogNear: { value: 30.0 },
      uFogFar: { value: 86.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fallLayout, pondY],
  );

  const pondUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uImpactWorld: { value: fallLayout.impactWorld.clone() },
      uDeepColor: { value: new THREE.Color('#366D87') },
      uShallowColor: { value: new THREE.Color('#7BB8BD') },
      uFoamColor: { value: new THREE.Color('#FFF4E6') },
      uGlintColor: { value: new THREE.Color('#FFE39B') },
      uFogColor: { value: new THREE.Color('#FFDAB0') },
      uFogNear: { value: 30.0 },
      uFogFar: { value: 86.0 },
    }),
    [fallLayout],
  );

  const sprayUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uImpactWorld: { value: fallLayout.impactWorld.clone() },
      uRightDir: { value: fallLayout.rightDir.clone() },
      uFallDir: { value: fallLayout.fallDir.clone() },
      uMistColor: { value: new THREE.Color('#FFF5E8') },
      uSunDir: { value: sunDir.clone() },
      uPondY: { value: pondY },
      uDayFactor: { value: 0.7 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fallLayout, pondY],
  );

  const sheetUniformsList = useMemo(
    () =>
      waterfallLayers.map((l) => ({
        uTime: { value: 0 },
        uSpeed: { value: l.layerVec.x },
        uLayer: { value: l.layerVec.clone() },
        uWaterDeep: { value: new THREE.Color('#42829C') },
        uWaterLight: { value: new THREE.Color('#BFE0E4') },
        uFoamColor: { value: new THREE.Color('#FFF6EA') },
        uFogColor: { value: new THREE.Color('#FFDAB0') },
        uFogNear: { value: 30.0 },
        uFogFar: { value: 86.0 },
      })),
    [waterfallLayers],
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

    sheetMatRefs.current.forEach((mat) => {
      if (!mat) return;
      const u = mat.uniforms;
      if (mood === 'night') {
        u.uWaterDeep.value.set('#1B486B');
        u.uWaterLight.value.set('#64B1D6');
        u.uFoamColor.value.set('#DCF1FF');
        u.uFogColor.value.set('#2B4268');
      } else if (mood === 'golden') {
        u.uWaterDeep.value.set('#44829E');
        u.uWaterLight.value.set('#C4DFE2');
        u.uFoamColor.value.set('#FFF6EA');
        u.uFogColor.value.set('#FFDAB0');
      } else {
        u.uWaterDeep.value.set('#268BC0');
        u.uWaterLight.value.set('#8EE5F7');
        u.uFoamColor.value.set('#FFFFFF');
        u.uFogColor.value.set('#DDF3FF');
      }
    });

    if (pondMatRef.current) {
      const u = pondMatRef.current.uniforms;
      if (mood === 'night') {
        u.uDeepColor.value.set('#143554');
        u.uShallowColor.value.set('#2D6E8E');
        u.uFoamColor.value.set('#CFEAFF');
        u.uGlintColor.value.set('#A6DCFF');
        u.uFogColor.value.set('#2B4268');
      } else if (mood === 'golden') {
        u.uDeepColor.value.set('#366D87');
        u.uShallowColor.value.set('#7BB8BD');
        u.uFoamColor.value.set('#FFF5E8');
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

    if (sprayMatRef.current) {
      const u = sprayMatRef.current.uniforms;
      u.uSunDir.value.copy(sunDir);
      u.uDayFactor.value = mood === 'night' ? 0.0 : mood === 'golden' ? 0.65 : 1.0;
      u.uMistColor.value.set(
        mood === 'night' ? '#B9E2FF' : mood === 'golden' ? '#FFF5E8' : '#FFFFFF',
      );
    }
  }, [mood, sunDir]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (pondMatRef.current) pondMatRef.current.uniforms.uTime.value += dt;
    if (sprayMatRef.current) sprayMatRef.current.uniforms.uTime.value += dt;
    sheetMatRefs.current.forEach((mat) => {
      if (mat) mat.uniforms.uTime.value += dt;
    });
  });

  return (
    <group>
      {/* 1. Merged Stylized Mossy Cliff (with wet dark rock behind waterfall!) & Meadow Boulders */}
      <mesh geometry={rocksGeometry} castShadow receiveShadow>
        <shaderMaterial
          ref={rockMatRef}
          vertexShader={ROCK_VERTEX_SHADER}
          fragmentShader={ROCK_FRAGMENT_SHADER}
          uniforms={rockUniforms}
        />
      </mesh>

      {/* 2. 3-Layer Volumetric Parabolic Waterfall Sheets + 2 Side Threads (exact strike at impactWorld!) */}
      {waterfallLayers.map((layer, idx) => (
        <mesh key={idx} geometry={layer.geo} renderOrder={4}>
          <shaderMaterial
            ref={(el) => {
              sheetMatRefs.current[idx] = el;
            }}
            vertexShader={WATERFALL_VERTEX_SHADER}
            fragmentShader={WATERFALL_FRAGMENT_SHADER}
            uniforms={sheetUniformsList[idx]}
            transparent
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* 3. Shimmering Mountain Pond Surface (World-Space Ripples Centered EXACTLY at impactWorld!) */}
      <mesh
        position={[POND_CENTER[0], pondY, POND_CENTER[1]]}
        rotation={[-Math.PI / 2, 0, 0.35]}
        renderOrder={2}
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

      {/* 4. Instanced Rising Spray Mist (with subtle 42° sun rainbow & soft water fade) */}
      <mesh geometry={sprayGeometry} frustumCulled={false} renderOrder={6}>
        <shaderMaterial
          ref={sprayMatRef}
          vertexShader={SPRAY_VERTEX_SHADER}
          fragmentShader={SPRAY_FRAGMENT_SHADER}
          uniforms={sprayUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* 5. Ballistic Water Splash Droplets leaping from EXACT strike line */}
      <WaterfallDroplets
        impactWorld={fallLayout.impactWorld}
        fallDir={fallLayout.fallDir}
        rightDir={fallLayout.rightDir}
        mood={mood}
        isMobile={isMobile}
      />
    </group>
  );
};
