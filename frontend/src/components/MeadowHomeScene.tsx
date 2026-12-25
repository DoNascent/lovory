import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, useGLTF, useProgress } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { getModelUrl } from '../data/furnitureCatalog';

export type MeadowMood = 'sunny' | 'golden';

interface MeadowHomeSceneProps {
  mood: MeadowMood;
  onEnterCottage: () => void;
}

/**
 * Rolling Ghibli / Sky / Genshin hillside terrain height function.
 * Keeps a calm plateau around (0, 0) for the cottage & walkway, then rolls into sweeping hills.
 */
function terrainHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  const plateau = THREE.MathUtils.smoothstep(dist, 5.2, 14.5);
  const h1 = Math.sin(x * 0.08 + 0.5) * Math.cos(z * 0.07 - 0.3) * 2.25;
  const h2 = Math.sin((x - z) * 0.042) * 1.65;
  const h3 = Math.cos(x * 0.14 + z * 0.12) * 0.45;
  const backSlope = THREE.MathUtils.smoothstep(-z, 8, 42) * 4.8;
  return (h1 + h2 + h3) * plateau + backSlope * plateau;
}

function isClearedForCottageOrPath(x: number, z: number): boolean {
  if (x > -2.55 && x < 2.55 && z > -2.15 && z < 3.55) return true;
  if (Math.hypot(x - 3.97, z + 0.45) < 0.72) return true;
  if (z >= 3.2 && z <= 6.4) {
    const pathX = -0.68 + THREE.MathUtils.smoothstep(z, 3.4, 6.2) * 0.92;
    if (Math.abs(x - pathX) < 0.66) return true;
  }
  return false;
}

// ==============================================================================
// 1. ANIME / SKY: CHILDREN OF THE LIGHT SKY DOME + VOLUMETRIC PAINTED CLOUDS
// ==============================================================================
const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uZenithColor;
  uniform vec3 uMidSkyColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uCloudLitColor;
  uniform vec3 uCloudShadowColor;

  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += amp * noise(p);
      p = rot * p * 2.02 + vec2(13.1, 7.7);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float elev = clamp(dir.y, 0.0, 1.0);

    // Three-stop ethereal anime sky gradient
    vec3 sky = mix(uHorizonColor, uMidSkyColor, pow(elev, 0.48));
    sky = mix(sky, uZenithColor, smoothstep(0.28, 0.92, elev));

    // Soft Mie scattering glow + bright Bloom-triggering sun disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float mieHalo = pow(sunDot, 7.0) * 0.45 + pow(sunDot, 42.0) * 0.75;
    float sunDisc = smoothstep(0.9968, 0.9992, sunDot) * 2.2;
    sky += uSunColor * (mieHalo + sunDisc);

    // Painted volumetric FBM cloud sea projected onto upper sky hemisphere
    if (dir.y > 0.015) {
      vec2 cloudUv = dir.xz / (dir.y + 0.24) * 1.15;
      vec2 wind = vec2(uTime * 0.022, uTime * 0.008);
      float baseN = fbm(cloudUv + wind);
      float detailN = fbm(cloudUv * 2.3 - wind * 1.4 + vec2(baseN * 0.65));
      float cloudDensity = smoothstep(0.46, 0.78, baseN * 0.68 + detailN * 0.36);

      // Soft horizon fade so cloud sea melts seamlessly into Sky mist
      float horizonFade = smoothstep(0.02, 0.24, dir.y);
      cloudDensity *= horizonFade;

      // Directional sunlight shading on clouds (bright sunlit silver-gold rims!)
      float lightSample = fbm(cloudUv + wind + normalize(uSunDir.xz) * 0.14);
      float cloudLight = clamp((baseN - lightSample) * 2.4 + 0.58 + pow(sunDot, 3.0) * 0.45, 0.0, 1.25);
      vec3 cloudCol = mix(uCloudShadowColor, uCloudLitColor, clamp(cloudLight, 0.0, 1.0));
      cloudCol += uSunColor * pow(sunDot, 6.0) * 0.35;

      sky = mix(sky, cloudCol, cloudDensity * 0.92);
    }

    // Horizon creamy luminous band (iconic Sky: Children of the Light look)
    float horizonGlow = exp(-abs(dir.y) * 9.5);
    sky = mix(sky, uHorizonColor * 1.08, horizonGlow * 0.55);

    gl_FragColor = vec4(sky, 1.0);
  }
`;

const AnimeSkyDome: React.FC<{ mood: MeadowMood; sunDir: THREE.Vector3 }> = ({ mood, sunDir }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uZenithColor: { value: new THREE.Color('#2B7BE4') },
      uMidSkyColor: { value: new THREE.Color('#7CC8FA') },
      uHorizonColor: { value: new THREE.Color('#E3F6FF') },
      uSunDir: { value: sunDir.clone() },
      uSunColor: { value: new THREE.Color('#FFF3D1') },
      uCloudLitColor: { value: new THREE.Color('#FFFFFF') },
      uCloudShadowColor: { value: new THREE.Color('#A8CBE8') },
    }),
    [],
  );

  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uSunDir.value.copy(sunDir);
    if (mood === 'golden') {
      matRef.current.uniforms.uZenithColor.value.set('#3E4D85');
      matRef.current.uniforms.uMidSkyColor.value.set('#D9877C');
      matRef.current.uniforms.uHorizonColor.value.set('#FFE0B2');
      matRef.current.uniforms.uSunColor.value.set('#FFD485');
      matRef.current.uniforms.uCloudLitColor.value.set('#FFF0D4');
      matRef.current.uniforms.uCloudShadowColor.value.set('#9E758A');
    } else {
      matRef.current.uniforms.uZenithColor.value.set('#2B7BE4');
      matRef.current.uniforms.uMidSkyColor.value.set('#7CC8FA');
      matRef.current.uniforms.uHorizonColor.value.set('#E3F6FF');
      matRef.current.uniforms.uSunColor.value.set('#FFF5D6');
      matRef.current.uniforms.uCloudLitColor.value.set('#FFFFFF');
      matRef.current.uniforms.uCloudShadowColor.value.set('#A7CBE8');
    }
  }, [mood, sunDir]);

  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    }
  });

  return (
    <mesh scale={[115, 115, 115]} frustumCulled={false}>
      <sphereGeometry args={[1, 32, 24]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={SKY_VERTEX_SHADER}
        fragmentShader={SKY_FRAGMENT_SHADER}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
};

// ==============================================================================
// 2. SHARED CLOUD-SHADOW ROLLING TERRAIN SHADER (Seamless Under 65k Grass!)
// ==============================================================================
const TERRAIN_VERTEX_SHADER = /* glsl */ `
  attribute float aPathMask;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vPathMask;
  varying float vDist;

  void main() {
    vPathMask = aPathMask;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 mvPos = viewMatrix * wp;
    vDist = length(mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const TERRAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uGrassNearColor;
  uniform vec3 uGrassFarColor;
  uniform vec3 uShadowTint;
  uniform vec3 uPathColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vPathMask;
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
  float cloudShadow(vec2 xz, float t) {
    vec2 uv = xz * 0.038 - vec2(0.85, 0.35) * (t * 0.16);
    float n = noise2D(uv) * 0.65 + noise2D(uv * 2.1 + 4.3) * 0.35;
    return smoothstep(0.36, 0.72, n);
  }

  void main() {
    float ndl = dot(normalize(vNormal), normalize(uSunDir)) * 0.5 + 0.5;
    float cs = cloudShadow(vWorldPos.xz, uTime);

    // Smooth blend from deep shaded root green near camera to lush sunlit velvet hills afar
    float farMix = smoothstep(14.0, 34.0, length(vWorldPos.xz));
    vec3 col = mix(uGrassNearColor, uGrassFarColor, farMix);
    col = mix(col, uPathColor, vPathMask);

    // Soft anime directional shading + rolling cloud shadow sweeps!
    float lightFactor = mix(0.76, 1.12, smoothstep(0.25, 0.85, ndl));
    col *= lightFactor;
    col = mix(col * uShadowTint, col, mix(0.45, 1.0, cs));

    // Seamless atmospheric fog matching sky horizon
    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const RollingAnimeTerrain: React.FC<{ mood: MeadowMood; sunDir: THREE.Vector3 }> = ({
  mood,
  sunDir,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(130, 130, 110, 110);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const pathMask = new Float32Array(pos.count);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, terrainHeight(x, z));
      pathMask[i] = isClearedForCottageOrPath(x, z) && z > 2.2 ? 1.0 : 0.0;
    }
    g.setAttribute('aPathMask', new THREE.BufferAttribute(pathMask, 1));
    g.computeVertexNormals();
    return g;
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone() },
      uGrassNearColor: { value: new THREE.Color('#2B6E3A') },
      uGrassFarColor: { value: new THREE.Color('#6BB84C') },
      uShadowTint: { value: new THREE.Color('#5E96A8') },
      uPathColor: { value: new THREE.Color('#CDB18A') },
      uFogColor: { value: new THREE.Color('#DDF3FF') },
      uFogNear: { value: 28.0 },
      uFogFar: { value: 78.0 },
    }),
    [],
  );

  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uSunDir.value.copy(sunDir);
    if (mood === 'golden') {
      matRef.current.uniforms.uGrassNearColor.value.set('#3A592A');
      matRef.current.uniforms.uGrassFarColor.value.set('#9E9A42');
      matRef.current.uniforms.uShadowTint.value.set('#7A667E');
      matRef.current.uniforms.uPathColor.value.set('#C99F78');
      matRef.current.uniforms.uFogColor.value.set('#FFDAB0');
    } else {
      matRef.current.uniforms.uGrassNearColor.value.set('#2B6E3A');
      matRef.current.uniforms.uGrassFarColor.value.set('#6BB84C');
      matRef.current.uniforms.uShadowTint.value.set('#5C95AC');
      matRef.current.uniforms.uPathColor.value.set('#CDB18A');
      matRef.current.uniforms.uFogColor.value.set('#DDF3FF');
    }
  }, [mood, sunDir]);

  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    }
  });

  return (
    <mesh geometry={geo} receiveShadow>
      <shaderMaterial
        ref={matRef}
        vertexShader={TERRAIN_VERTEX_SHADER}
        fragmentShader={TERRAIN_FRAGMENT_SHADER}
        uniforms={uniforms}
      />
    </mesh>
  );
};

// ==============================================================================
// 3. 65,000-BLADE VELVET GENSHIN/SKY GRASS SEA (Cloud Shadows + Backlit Glow!)
// ==============================================================================
const GRASS_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWindStrength;

  attribute vec3 aOffset;
  attribute vec2 aScale;
  attribute float aRotation;
  attribute float aPhase;
  attribute float aColorMix;

  varying float vHeight;
  varying float vWindWave;
  varying float vColorMix;
  varying vec3 vWorldPos;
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
    float h = clamp(position.y, 0.0, 1.0);
    vHeight = h;
    vColorMix = aColorMix;

    vec3 localPos = position;
    localPos.x *= aScale.x;
    localPos.y *= aScale.y;
    // Graceful organic curve along blade length
    localPos.z += h * h * 0.16 * aScale.y;

    float c = cos(aRotation);
    float s = sin(aRotation);
    vec3 rotated = vec3(
      localPos.x * c - localPos.z * s,
      localPos.y,
      localPos.x * s + localPos.z * c
    );

    // Sweeping anime wind waves rolling diagonally across the grass sea
    vec2 windDir = normalize(vec2(0.88, 0.42));
    float gust1 = noise2D(aOffset.xz * 0.12 - windDir * (uTime * 0.92));
    float gust2 = noise2D(aOffset.xz * 0.28 - windDir * (uTime * 1.55));
    float wave = gust1 * 0.72 + gust2 * 0.28;

    float lean = (wave * 1.25 - 0.22) * uWindStrength;
    float flutter = sin(uTime * 3.4 + aPhase + aOffset.x * 0.5) * 0.08;
    float bend = (lean + flutter) * (h * h) * aScale.y;

    vec3 worldPos = rotated + aOffset;
    worldPos.x += windDir.x * bend;
    worldPos.z += windDir.y * bend;
    worldPos.y -= abs(bend) * 0.24 * h;

    vWindWave = wave;
    vWorldPos = worldPos;

    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    vDist = length(mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GRASS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uBaseColor;
  uniform vec3 uMidColor;
  uniform vec3 uTipColor;
  uniform vec3 uSunHighlight;
  uniform vec3 uShadowTint;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying float vHeight;
  varying float vWindWave;
  varying float vColorMix;
  varying vec3 vWorldPos;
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
  float cloudShadow(vec2 xz, float t) {
    vec2 uv = xz * 0.038 - vec2(0.85, 0.35) * (t * 0.16);
    float n = noise2D(uv) * 0.65 + noise2D(uv * 2.1 + 4.3) * 0.35;
    return smoothstep(0.36, 0.72, n);
  }

  void main() {
    // Rich Sky/Genshin painted jade -> sunlit chartreuse gradient
    vec3 col = mix(uBaseColor, uMidColor, smoothstep(0.0, 0.54, vHeight));
    col = mix(col, uTipColor, smoothstep(0.42, 1.0, vHeight));
    col *= mix(0.88, 1.12, vColorMix);

    // Sunlit wind-wave crest sheen
    float waveCrest = smoothstep(0.42, 0.92, vWindWave) * smoothstep(0.22, 1.0, vHeight);
    col = mix(col, uSunHighlight, waveCrest * 0.45);

    // Subsurface backlit translucency when looking toward the sun!
    vec3 viewDir = normalize(vWorldPos - cameraPosition);
    float backlit = pow(max(dot(viewDir, normalize(uSunDir)), 0.0), 3.0);
    col += uSunHighlight * backlit * vHeight * 0.28;

    // Shared rolling cloud shadows sweeping across the meadow!
    float cs = cloudShadow(vWorldPos.xz, uTime);
    col = mix(col * uShadowTint, col, mix(0.45, 1.0, cs));

    // Seamless atmospheric haze blending into horizon
    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const VelvetGrassSea: React.FC<{ mood: MeadowMood; sunDir: THREE.Vector3 }> = ({
  mood,
  sunDir,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const segs = 4;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const halfW = 0.052 * (1.0 - t * 0.88);
      if (i < segs) {
        positions.push(-halfW, t, 0);
        positions.push(halfW, t, 0);
      } else {
        positions.push(0, 1.0, 0);
      }
    }
    for (let i = 0; i < segs - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const lp = (segs - 1) * 2;
    indices.push(lp, lp + 1, segs * 2);

    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    instGeo.setIndex(indices);

    // 65,000 lush blades tightly packed across r = 2..30m (1 single GPU draw call!)
    const TARGET = 65000;
    const offsets = new Float32Array(TARGET * 3);
    const scales = new Float32Array(TARGET * 2);
    const rotations = new Float32Array(TARGET);
    const phases = new Float32Array(TARGET);
    const colorMix = new Float32Array(TARGET);

    let seed = 2026;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    let placed = 0;
    let attempts = 0;
    while (placed < TARGET && attempts < TARGET * 2.5) {
      attempts++;
      const r = Math.pow(rand(), 0.62) * 30.0 + 1.8;
      const theta = rand() * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      if (isClearedForCottageOrPath(x, z)) continue;

      offsets[placed * 3] = x;
      offsets[placed * 3 + 1] = terrainHeight(x, z) - 0.05;
      offsets[placed * 3 + 2] = z;

      const nearGarden = THREE.MathUtils.smoothstep(Math.hypot(x, z), 3.0, 8.0);
      scales[placed * 2] = 0.85 + rand() * 0.65;
      scales[placed * 2 + 1] = (0.42 + rand() * 0.58) * (0.68 + nearGarden * 0.45);
      rotations[placed] = rand() * Math.PI * 2;
      phases[placed] = rand() * Math.PI * 2;
      colorMix[placed] =
        0.5 + 0.35 * Math.sin(x * 0.16 + z * 0.14) + (rand() - 0.5) * 0.25;
      placed++;
    }

    instGeo.instanceCount = placed;
    instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    instGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 2));
    instGeo.setAttribute('aRotation', new THREE.InstancedBufferAttribute(rotations, 1));
    instGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    instGeo.setAttribute('aColorMix', new THREE.InstancedBufferAttribute(colorMix, 1));
    instGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 65);
    return instGeo;
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWindStrength: { value: 0.78 },
      uSunDir: { value: sunDir.clone() },
      uBaseColor: { value: new THREE.Color('#22633A') },
      uMidColor: { value: new THREE.Color('#57A843') },
      uTipColor: { value: new THREE.Color('#BFE862') },
      uSunHighlight: { value: new THREE.Color('#F7FFA3') },
      uShadowTint: { value: new THREE.Color('#5894AE') },
      uFogColor: { value: new THREE.Color('#DDF3FF') },
      uFogNear: { value: 24.0 },
      uFogFar: { value: 60.0 },
    }),
    [],
  );

  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uSunDir.value.copy(sunDir);
    if (mood === 'golden') {
      matRef.current.uniforms.uBaseColor.value.set('#314C24');
      matRef.current.uniforms.uMidColor.value.set('#809638');
      matRef.current.uniforms.uTipColor.value.set('#F2C15A');
      matRef.current.uniforms.uSunHighlight.value.set('#FFE89E');
      matRef.current.uniforms.uShadowTint.value.set('#7A6680');
      matRef.current.uniforms.uFogColor.value.set('#FFDAB0');
    } else {
      matRef.current.uniforms.uBaseColor.value.set('#22633A');
      matRef.current.uniforms.uMidColor.value.set('#57A843');
      matRef.current.uniforms.uTipColor.value.set('#BFE862');
      matRef.current.uniforms.uSunHighlight.value.set('#F7FFA3');
      matRef.current.uniforms.uShadowTint.value.set('#5894AE');
      matRef.current.uniforms.uFogColor.value.set('#DDF3FF');
    }
  }, [mood, sunDir]);

  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    }
  });

  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={matRef}
        vertexShader={GRASS_VERTEX_SHADER}
        fragmentShader={GRASS_FRAGMENT_SHADER}
        uniforms={uniforms}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
};

// ==============================================================================
// 4. AERIAL-PERSPECTIVE DISTANT MOUNTAIN SILHOUETTES (Sky / Genshin Horizon!)
// ==============================================================================
const DistantMountains: React.FC<{ mood: MeadowMood }> = ({ mood }) => {
  const { innerGeo, outerGeo } = useMemo(() => {
    const buildRing = (radius: number, baseH: number, peakH: number, seedPhase: number) => {
      const segs = 128;
      const positions: number[] = [];
      const indices: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const x = Math.cos(a) * radius;
        const z = Math.sin(a) * radius;
        const ridge =
          Math.pow(0.5 + 0.5 * Math.sin(a * 5.0 + seedPhase), 1.6) * peakH * 0.65 +
          Math.pow(0.5 + 0.5 * Math.cos(a * 9.0 - seedPhase * 1.4), 1.8) * peakH * 0.45 +
          Math.sin(a * 17.0 + seedPhase * 2.0) * peakH * 0.12;
        // Keep front-viewer opening slightly lower so sky feels wide open
        const frontDip = 0.65 + 0.35 * THREE.MathUtils.smoothstep(-Math.sin(a), -0.8, 0.6);
        positions.push(x, baseH - 6.0, z);
        positions.push(x, baseH + ridge * frontDip, z);
      }
      for (let i = 0; i < segs; i++) {
        const b = i * 2;
        indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    };
    return {
      innerGeo: buildRing(64, 0.0, 12.5, 0.8),
      outerGeo: buildRing(84, 1.5, 22.0, 2.7),
    };
  }, []);

  const nearCol = mood === 'golden' ? '#C48A8A' : '#85C3DE';
  const farCol = mood === 'golden' ? '#DEAB9A' : '#B3DDF2';

  return (
    <group>
      <mesh geometry={innerGeo}>
        <meshBasicMaterial color={nearCol} side={THREE.DoubleSide} transparent opacity={0.78} />
      </mesh>
      <mesh geometry={outerGeo}>
        <meshBasicMaterial color={farCol} side={THREE.DoubleSide} transparent opacity={0.58} />
      </mesh>
    </group>
  );
};

// ==============================================================================
// 5. GENSHIN / ZELDA VISIBLE WIND RIBBON STREAKS SWEEPING ABOVE THE MEADOW!
// ==============================================================================
const WindRibbons: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const ribbons = useMemo(() => {
    return Array.from({ length: 7 }).map((_, i) => {
      const pts: THREE.Vector3[] = [];
      const len = 7.5 + (i % 3) * 2.5;
      for (let k = 0; k <= 20; k++) {
        const t = k / 20;
        pts.push(
          new THREE.Vector3(
            (t - 0.5) * len,
            Math.sin(t * Math.PI * 2.0) * 0.32 + Math.sin(t * Math.PI) * 0.25,
            Math.cos(t * Math.PI * 1.5) * 0.45,
          ),
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 28, 0.022, 6, false);
      return {
        geo,
        baseX: -14 + i * 4.5,
        baseY: 1.6 + (i % 4) * 1.15,
        baseZ: -8 + ((i * 5) % 18),
        speed: 3.4 + (i % 3) * 1.1,
        phase: i * 1.7,
      };
    });
  }, []);

  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.elapsedTime;
    groupRef.current.children.forEach((child, i) => {
      const r = ribbons[i];
      const cycle = ((t * 0.22 + r.phase * 0.17) % 1.0);
      const travel = (cycle - 0.5) * 28.0;
      child.position.set(r.baseX + travel * 0.88, r.baseY + Math.sin(t * 1.4 + r.phase) * 0.25, r.baseZ + travel * 0.42);
      child.rotation.y = -0.44;
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      if (mat) {
        mat.opacity = Math.sin(cycle * Math.PI) * 0.34;
      }
    });
  });

  return (
    <group ref={groupRef}>
      {ribbons.map((r, i) => (
        <mesh key={i} geometry={r.geo}>
          <meshBasicMaterial
            color="#FFFFFF"
            transparent
            opacity={0.28}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
};

// ==============================================================================
// 6. SKY: CHILDREN OF THE LIGHT FLOATING LUMINOUS SPIRIT MOTES (Triggers Bloom!)
// ==============================================================================
const LuminousLightMotes: React.FC<{ mood: MeadowMood }> = ({ mood }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const count = 90;

  const motes = useMemo(() => {
    let seed = 4421;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    return Array.from({ length: count }).map(() => {
      const r = 3.0 + rand() * 22.0;
      const a = rand() * Math.PI * 2;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        yOffset: 0.6 + rand() * 5.2,
        speed: 0.28 + rand() * 0.45,
        phase: rand() * Math.PI * 2,
        size: 0.035 + rand() * 0.045,
      };
    });
  }, []);

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const m = motes[i];
      const baseH = terrainHeight(m.x, m.z);
      const lift = ((t * m.speed + m.phase) % 5.5);
      const driftX = m.x + Math.sin(t * 0.7 + m.phase) * 0.8 + lift * 0.35;
      const driftZ = m.z + Math.cos(t * 0.6 + m.phase) * 0.6;
      const pulse = Math.sin((lift / 5.5) * Math.PI);
      dummy.position.set(driftX, baseH + 0.5 + lift, driftZ);
      dummy.scale.setScalar(m.size * (0.4 + pulse * 0.9));
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial
        color={mood === 'golden' ? new THREE.Color(2.4, 1.85, 0.9) : new THREE.Color(2.2, 2.1, 1.5)}
        toneMapped={false}
      />
    </instancedMesh>
  );
};

// ==============================================================================
// 7. DELICATE SWAYING MEADOW WILDFLOWERS (850 Blossoms)
// ==============================================================================
const SwayingWildflowers: React.FC = () => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const flowers = useMemo(() => {
    let seed = 9001;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const palette = [
      new THREE.Color('#FFFDF6'),
      new THREE.Color('#FFE875'),
      new THREE.Color('#FFB8C8'),
      new THREE.Color('#D5EEFF'),
    ];
    const list: { x: number; y: number; z: number; s: number; phase: number; color: THREE.Color }[] = [];
    for (let i = 0; i < 850; i++) {
      const r = Math.pow(rand(), 0.7) * 24.0 + 2.4;
      const theta = rand() * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      if (isClearedForCottageOrPath(x, z)) continue;
      list.push({
        x,
        y: terrainHeight(x, z) + 0.44 + rand() * 0.24,
        z,
        s: 0.055 + rand() * 0.045,
        phase: rand() * Math.PI * 2,
        color: palette[Math.floor(rand() * palette.length)],
      });
    }
    return list;
  }, []);

  useEffect(() => {
    if (!meshRef.current) return;
    flowers.forEach((f, idx) => meshRef.current!.setColorAt(idx, f.color));
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, [flowers]);

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      const sway = Math.sin(t * 2.2 + f.phase + f.x * 0.22) * 0.14;
      dummy.position.set(f.x + sway, f.y, f.z + sway * 0.45);
      dummy.rotation.set(sway * 1.3, f.phase, -sway);
      dummy.scale.set(f.s, f.s * 0.42, f.s);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, flowers.length]}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial roughness={0.65} />
    </instancedMesh>
  );
};

// ==============================================================================
// 8. CHIMNEY SMOKE + INTERACTIVE BLOOM-ENHANCED BLENDER COTTAGE
// ==============================================================================
const ChimneySmoke: React.FC = () => {
  const puffsRef = useRef<THREE.Group>(null);
  const puffCount = 6;

  useFrame((state) => {
    if (!puffsRef.current) return;
    const t = state.clock.elapsedTime;
    puffsRef.current.children.forEach((child, i) => {
      const cycle = (t * 0.34 + i / puffCount) % 1.0;
      child.position.set(
        -1.45 + cycle * 1.65 + Math.sin(t * 1.4 + i) * 0.14,
        5.82 + cycle * 2.8,
        -0.42 + cycle * 0.65,
      );
      child.scale.setScalar(0.18 + cycle * 0.56);
      const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (mat) mat.opacity = Math.sin(cycle * Math.PI) * 0.36;
    });
  });

  return (
    <group ref={puffsRef}>
      {Array.from({ length: puffCount }).map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[1, 12, 10]} />
          <meshStandardMaterial color="#FFFDF9" transparent opacity={0.35} roughness={1} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
};

const HeroCottageModel: React.FC<{ onEnterCottage: () => void }> = ({ onEnterCottage }) => {
  const url = useMemo(() => getModelUrl('lovory_cottage.glb'), []);
  const { scene } = useGLTF(url);
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const cloned = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          const upgraded = mats.map((orig) => {
            const mat = orig.clone() as THREE.MeshStandardMaterial;
            // Make windows & lantern softly trigger the Sky/Genshin Bloom halo!
            if (mat.name?.startsWith('Window_WarmGlow')) {
              mat.emissive = new THREE.Color('#FFC66D');
              mat.emissiveIntensity = 1.9;
              mat.toneMapped = false;
            } else if (mat.name?.startsWith('Lantern_Glow')) {
              mat.emissive = new THREE.Color('#FFD27A');
              mat.emissiveIntensity = 2.6;
              mat.toneMapped = false;
            } else if (mat.name?.startsWith('Foliage_')) {
              mat.roughness = 0.94;
              mat.metalness = 0.0;
            }
            return mat;
          });
          m.material = Array.isArray(m.material) ? upgraded : upgraded[0];
        }
      }
    });
    return c;
  }, [scene]);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const target = hovered ? 1.022 : 1.0;
    const next = THREE.MathUtils.lerp(groupRef.current.scale.x, target, Math.min(1, delta * 8));
    groupRef.current.scale.setScalar(next);
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        onEnterCottage();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <primitive object={cloned} />
      <pointLight
        position={[-0.1, 2.05, 2.65]}
        color="#FFC46B"
        intensity={2.8}
        distance={8.0}
        decay={1.8}
      />
      <pointLight
        position={[1.05, 1.55, 2.3]}
        color="#FFBE66"
        intensity={1.8}
        distance={6.0}
        decay={2.0}
      />
    </group>
  );
};

const MeadowLoadingCurtain: React.FC<{ mood: MeadowMood }> = ({ mood }) => {
  const { active, progress } = useProgress();
  if (!active && progress >= 100) return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center transition-opacity duration-500"
      style={{
        background:
          mood === 'golden'
            ? 'linear-gradient(180deg, #D9877C 0%, #FFE0B2 100%)'
            : 'linear-gradient(180deg, #5EB4F5 0%, #E3F6FF 100%)',
      }}
    >
      <div className="flex flex-col items-center gap-3 rounded-3xl bg-white/82 px-7 py-5 shadow-paper backdrop-blur-md">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#D97B66]/25 border-t-[#D97B66]" />
        <p className="font-serif text-sm font-bold text-[#3A2E28]">
          正在步入云野草原… {Math.round(progress)}%
        </p>
      </div>
    </div>
  );
};

export const MeadowHomeScene: React.FC<MeadowHomeSceneProps> = ({
  mood,
  onEnterCottage,
}) => {
  const sunDir = useMemo(
    () =>
      mood === 'golden'
        ? new THREE.Vector3(0.55, 0.22, -0.80).normalize()
        : new THREE.Vector3(0.45, 0.44, -0.77).normalize(),
    [mood],
  );

  const fogColor = mood === 'golden' ? '#FFDAB0' : '#DDF3FF';

  return (
    <div className="relative h-full w-full select-none bg-[#89C8F7]">
      <MeadowLoadingCurtain mood={mood} />

      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [7.6, 3.8, 12.2], fov: 39, near: 0.2, far: 180 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: mood === 'golden' ? 1.04 : 1.02,
        }}
      >
        <fog attach="fog" args={[fogColor, 32, 92]} />

        {/* Anime Atmospheric Sky Dome with Painted Scrolling Clouds & Mie Sun Halo */}
        <AnimeSkyDome mood={mood} sunDir={sunDir} />

        {/* Balanced Sky / Genshin Directional & Hemisphere Lighting */}
        <ambientLight
          intensity={mood === 'golden' ? 0.52 : 0.65}
          color={mood === 'golden' ? '#FFD5B0' : '#EAF6FF'}
        />
        <hemisphereLight
          args={[
            mood === 'golden' ? '#FFCAA0' : '#BCE6FF',
            mood === 'golden' ? '#6D7A36' : '#4C9345',
            0.78,
          ]}
        />
        <directionalLight
          position={[sunDir.x * 26, sunDir.y * 26 + 8, sunDir.z * 26 + 18]}
          intensity={mood === 'golden' ? 2.45 : 2.1}
          color={mood === 'golden' ? '#FFB56E' : '#FFF4D8'}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={1}
          shadow-camera-far={60}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
          shadow-bias={-0.0004}
        />

        {/* Open-World Layers */}
        <DistantMountains mood={mood} />
        <RollingAnimeTerrain mood={mood} sunDir={sunDir} />
        <VelvetGrassSea mood={mood} sunDir={sunDir} />
        <SwayingWildflowers />
        <WindRibbons />
        <LuminousLightMotes mood={mood} />
        <ChimneySmoke />

        {/* Hero Interactive Blender Cottage */}
        <Suspense fallback={null}>
          <HeroCottageModel onEnterCottage={onEnterCottage} />
        </Suspense>

        {/* Dreamy Sky: Children of the Light / Genshin Post-Processing Bloom! */}
        <EffectComposer multisampling={0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={0.92}
            luminanceSmoothing={0.35}
            intensity={mood === 'golden' ? 0.68 : 0.52}
          />
          <Vignette eskil={false} offset={0.18} darkness={0.28} />
        </EffectComposer>

        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.055}
          enablePan={false}
          autoRotate
          autoRotateSpeed={0.22}
          minDistance={6.5}
          maxDistance={21}
          minPolarAngle={Math.PI / 5.2}
          maxPolarAngle={Math.PI / 2 - 0.12}
          target={[0.2, 1.85, 0.2]}
        />
      </Canvas>
    </div>
  );
};
