import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, useGLTF, useProgress } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { getModelUrl } from '../data/furnitureCatalog';

export type MeadowMood = 'sunny' | 'golden' | 'night';

interface MeadowHomeSceneProps {
  mood: MeadowMood;
}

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

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

// ==============================================================================
// 1. ANIME SKY DOME (NaN-Safe GLSL: Sunny Cloud Sea / Golden Sunset / Starry Night)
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
  uniform float uNightMix;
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
    float elev = clamp(dir.y, 0.0001, 1.0);

    vec3 sky = mix(uHorizonColor, uMidSkyColor, pow(elev, 0.48));
    sky = mix(sky, uZenithColor, smoothstep(0.28, 0.92, elev));

    // Twinkling anime starfield at night
    if (uNightMix > 0.01 && dir.y > 0.04) {
      vec2 starUv = dir.xz / (dir.y + 0.35) * 42.0;
      vec2 cell = floor(starUv);
      vec2 f = fract(starUv) - 0.5;
      float rnd = hash(cell);
      if (rnd > 0.962) {
        float dist = length(f - (vec2(hash(cell + 1.3), hash(cell + 7.1)) - 0.5) * 0.55);
        float twinkle = 0.65 + 0.35 * sin(uTime * (2.5 + rnd * 4.0) + rnd * 40.0);
        float star = smoothstep(0.16, 0.01, dist) * twinkle * smoothstep(0.04, 0.25, dir.y);
        vec3 starCol = mix(vec3(0.82, 0.90, 1.0), vec3(1.0, 0.93, 0.78), fract(rnd * 17.3));
        sky += starCol * star * 1.55 * uNightMix;
      }
    }

    // Sun / Moon Halo (strictly guarded against pow(0, x))
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0001);
    float mieHalo = pow(sunDot, 7.0) * (0.42 - uNightMix * 0.16) + pow(sunDot, 42.0) * 0.68;
    float disc = smoothstep(0.9968, 0.9992, sunDot) * (1.85 - uNightMix * 0.3);
    sky += uSunColor * (mieHalo + disc);

    // Painted Volumetric FBM Cloud Sea
    if (dir.y > 0.015) {
      vec2 cloudUv = dir.xz / (dir.y + 0.24) * 1.15;
      vec2 wind = vec2(uTime * 0.022, uTime * 0.008);
      float baseN = fbm(cloudUv + wind);
      float detailN = fbm(cloudUv * 2.3 - wind * 1.4 + vec2(baseN * 0.65));
      float cloudDensity = smoothstep(0.47 + uNightMix * 0.07, 0.78, baseN * 0.68 + detailN * 0.36);
      float horizonFade = smoothstep(0.02, 0.24, dir.y);
      cloudDensity *= horizonFade;

      vec2 sunXZ = length(uSunDir.xz) > 0.001 ? normalize(uSunDir.xz) : vec2(1.0, 0.0);
      float lightSample = fbm(cloudUv + wind + sunXZ * 0.14);
      float cloudLight = clamp((baseN - lightSample) * 2.4 + 0.58 + pow(sunDot, 3.0) * 0.42, 0.0, 1.2);
      vec3 cloudCol = mix(uCloudShadowColor, uCloudLitColor, clamp(cloudLight, 0.0, 1.0));
      cloudCol += uSunColor * pow(sunDot, 6.0) * 0.30;

      sky = mix(sky, cloudCol, cloudDensity * (0.90 - uNightMix * 0.28));
    }

    float horizonGlow = exp(-abs(dir.y) * 9.5);
    sky = mix(sky, uHorizonColor * (1.06 - uNightMix * 0.05), horizonGlow * 0.50);

    gl_FragColor = vec4(clamp(sky, vec3(0.0), vec3(3.5)), 1.0);
  }
`;

const AnimeSkyDome: React.FC<{ mood: MeadowMood; sunDir: THREE.Vector3 }> = ({ mood, sunDir }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uNightMix: { value: 0 },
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
    if (mood === 'night') {
      matRef.current.uniforms.uNightMix.value = 1.0;
      matRef.current.uniforms.uZenithColor.value.set('#0B122B');
      matRef.current.uniforms.uMidSkyColor.value.set('#182852');
      matRef.current.uniforms.uHorizonColor.value.set('#314B75');
      matRef.current.uniforms.uSunColor.value.set('#DCEBFF');
      matRef.current.uniforms.uCloudLitColor.value.set('#5C7AA8');
      matRef.current.uniforms.uCloudShadowColor.value.set('#1C2A4A');
    } else if (mood === 'golden') {
      matRef.current.uniforms.uNightMix.value = 0.0;
      matRef.current.uniforms.uZenithColor.value.set('#3E4D85');
      matRef.current.uniforms.uMidSkyColor.value.set('#D9877C');
      matRef.current.uniforms.uHorizonColor.value.set('#FFE0B2');
      matRef.current.uniforms.uSunColor.value.set('#FFD485');
      matRef.current.uniforms.uCloudLitColor.value.set('#FFF0D4');
      matRef.current.uniforms.uCloudShadowColor.value.set('#9E758A');
    } else {
      matRef.current.uniforms.uNightMix.value = 0.0;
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
// 2. CLOUD-SHADOW ROLLING ANIME TERRAIN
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

    float farMix = smoothstep(14.0, 34.0, length(vWorldPos.xz));
    vec3 col = mix(uGrassNearColor, uGrassFarColor, farMix);
    col = mix(col, uPathColor, vPathMask);

    float lightFactor = mix(0.76, 1.12, smoothstep(0.25, 0.85, ndl));
    col *= lightFactor;
    col = mix(col * uShadowTint, col, mix(0.45, 1.0, cs));

    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.0)), 1.0);
  }
`;

const RollingAnimeTerrain: React.FC<{ mood: MeadowMood; sunDir: THREE.Vector3 }> = ({
  mood,
  sunDir,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(130, 130, 96, 96);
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
    if (mood === 'night') {
      matRef.current.uniforms.uGrassNearColor.value.set('#10262A');
      matRef.current.uniforms.uGrassFarColor.value.set('#1D3B46');
      matRef.current.uniforms.uShadowTint.value.set('#445A80');
      matRef.current.uniforms.uPathColor.value.set('#595763');
      matRef.current.uniforms.uFogColor.value.set('#2B4268');
    } else if (mood === 'golden') {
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
// 3. ADAPTIVE VELVET GRASS SEA (45,000 Desktop / 18,000 Mobile · NaN-Safe!)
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
    localPos.z += h * h * 0.16 * aScale.y;

    float c = cos(aRotation);
    float s = sin(aRotation);
    vec3 rotated = vec3(
      localPos.x * c - localPos.z * s,
      localPos.y,
      localPos.x * s + localPos.z * c
    );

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
    vec3 col = mix(uBaseColor, uMidColor, smoothstep(0.0, 0.54, vHeight));
    col = mix(col, uTipColor, smoothstep(0.42, 1.0, vHeight));
    col *= mix(0.88, 1.12, vColorMix);

    float waveCrest = smoothstep(0.42, 0.92, vWindWave) * smoothstep(0.22, 1.0, vHeight);
    col = mix(col, uSunHighlight, waveCrest * 0.44);

    vec3 viewVec = vWorldPos - cameraPosition;
    vec3 viewDir = length(viewVec) > 0.001 ? normalize(viewVec) : vec3(0.0, 0.0, 1.0);
    float backlitDot = max(dot(viewDir, normalize(uSunDir)), 0.0001);
    float backlit = pow(backlitDot, 3.0);
    col += uSunHighlight * backlit * vHeight * 0.25;

    float cs = cloudShadow(vWorldPos.xz, uTime);
    col = mix(col * uShadowTint, col, mix(0.48, 1.0, cs));

    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fog);

    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.2)), 1.0);
  }
`;

const VelvetGrassSea: React.FC<{ mood: MeadowMood; sunDir: THREE.Vector3; isMobile: boolean }> = ({
  mood,
  sunDir,
  isMobile,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const segs = 4;
    const positions: number[] = [];
    const indices: number[] = [];
    const baseHalfW = isMobile ? 0.072 : 0.056;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const halfW = baseHalfW * (1.0 - t * 0.88);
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

    const TARGET = isMobile ? 18000 : 45000;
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
      const r = Math.pow(rand(), 0.62) * (isMobile ? 26.0 : 30.0) + 1.8;
      const theta = rand() * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      if (isClearedForCottageOrPath(x, z)) continue;

      offsets[placed * 3] = x;
      offsets[placed * 3 + 1] = terrainHeight(x, z) - 0.05;
      offsets[placed * 3 + 2] = z;

      const nearGarden = THREE.MathUtils.smoothstep(Math.hypot(x, z), 3.0, 8.0);
      scales[placed * 2] = 0.88 + rand() * 0.65;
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
  }, [isMobile]);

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
    if (mood === 'night') {
      matRef.current.uniforms.uBaseColor.value.set('#0D232A');
      matRef.current.uniforms.uMidColor.value.set('#1C464F');
      matRef.current.uniforms.uTipColor.value.set('#4A7E8C');
      matRef.current.uniforms.uSunHighlight.value.set('#AEE0FF');
      matRef.current.uniforms.uShadowTint.value.set('#445A80');
      matRef.current.uniforms.uFogColor.value.set('#2B4268');
    } else if (mood === 'golden') {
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
// 4. DISTANT ATMOSPHERIC MOUNTAIN SILHOUETTES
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
          Math.pow(Math.max(0.0001, 0.5 + 0.5 * Math.sin(a * 5.0 + seedPhase)), 1.6) * peakH * 0.65 +
          Math.pow(Math.max(0.0001, 0.5 + 0.5 * Math.cos(a * 9.0 - seedPhase * 1.4)), 1.8) * peakH * 0.45 +
          Math.sin(a * 17.0 + seedPhase * 2.0) * peakH * 0.12;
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

  const nearCol = mood === 'night' ? '#192B47' : mood === 'golden' ? '#C48A8A' : '#85C3DE';
  const farCol = mood === 'night' ? '#233859' : mood === 'golden' ? '#DEAB9A' : '#B3DDF2';

  return (
    <group>
      <mesh geometry={innerGeo}>
        <meshBasicMaterial color={nearCol} side={THREE.DoubleSide} transparent opacity={0.82} />
      </mesh>
      <mesh geometry={outerGeo}>
        <meshBasicMaterial color={farCol} side={THREE.DoubleSide} transparent opacity={0.62} />
      </mesh>
    </group>
  );
};

// ==============================================================================
// 5. GENSHIN / ZELDA FLOWING WIND TRAILS (100% NaN-Free! Luminous Head + Silky Tail!)
// ==============================================================================
const WIND_TRAIL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    // Subtle living breeze ripple along the ribbon path
    float ripple = sin(uv.x * 10.0 - uTime * 3.8 + uPhase * 6.2831) * 0.08;
    p.y += ripple * sin(uv.x * 3.14159265);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const WIND_TRAIL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uSpeed;
  uniform float uMaxOpacity;
  uniform vec3 uColor;

  varying vec2 vUv;

  void main() {
    float cycle = fract(uTime * uSpeed + uPhase);
    float head = mix(-0.08, 1.48, cycle);
    float tailLen = 0.44;

    float distBehindHead = head - vUv.x;
    if (distBehindHead <= 0.0 || distBehindHead >= tailLen) discard;

    // 100% NaN-safe smooth fade from bright wind head to vanishing silk tail
    float t = clamp(1.0 - distBehindHead / tailLen, 0.0, 1.0);
    float tailFade = t * t;
    float headTip = smoothstep(0.0, 0.045, distBehindHead);
    float pathEnds = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.88, vUv.x);

    float edgeDist = 1.0 - abs(vUv.y * 2.0 - 1.0);
    float crossFade = smoothstep(0.0, 0.65, edgeDist);

    float alpha = clamp(tailFade * headTip * pathEnds * crossFade * uMaxOpacity, 0.0, 1.0);
    if (alpha < 0.008) discard;

    float headBoost = smoothstep(0.16, 0.0, distBehindHead) * 0.55;
    vec3 col = clamp(uColor * (1.0 + headBoost), vec3(0.0), vec3(1.65));
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Builds a tilted 3D silk wind ribbon (angled 42 deg around tangent so it's clearly visible from every angle!).
 */
function buildWindRibbonGeometry(points: THREE.Vector3[], width = 0.16, segments = 64): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const horiz = new THREE.Vector3().crossVectors(tangent, up);
    if (horiz.lengthSq() < 0.001) horiz.set(1, 0, 0);
    horiz.normalize();
    const vert = new THREE.Vector3().crossVectors(horiz, tangent).normalize();
    // Tilt ribbon 42 deg between horizontal & vertical so it never disappears edge-on!
    const side = horiz.multiplyScalar(0.72).add(vert.multiplyScalar(0.69)).normalize();

    const taper = Math.sin(t * Math.PI) * 0.72 + 0.28;
    const halfW = width * 0.5 * taper;

    positions.push(p.x - side.x * halfW, p.y - side.y * halfW, p.z - side.z * halfW);
    positions.push(p.x + side.x * halfW, p.y + side.y * halfW, p.z + side.z * halfW);
    uvs.push(t, 0, t, 1);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

const WindRibbons: React.FC<{ mood: MeadowMood }> = ({ mood }) => {
  const matsRef = useRef<(THREE.ShaderMaterial | null)[]>([]);
  const trails = useMemo(() => {
    // Placed right across the foreground/midground green meadow & sky with crisp swooping speeds!
    const configs = [
      { origin: [-6.5, 1.45, 5.8], dir: [0.95, 0.18], len: 12.5, curl: 0.72, width: 0.15, speed: 0.42, phase: 0.00 },
      { origin: [-8.0, 2.35, 3.2], dir: [0.94, 0.25], len: 13.5, curl: 0.82, width: 0.17, speed: 0.36, phase: 0.21 },
      { origin: [-2.5, 1.25, 7.2], dir: [0.92, 0.22], len: 11.0, curl: 0.65, width: 0.14, speed: 0.46, phase: 0.45 },
      { origin: [-9.5, 3.45, -1.5], dir: [0.95, 0.28], len: 15.0, curl: 0.90, width: 0.18, speed: 0.34, phase: 0.67 },
      { origin: [0.5, 1.85, 5.4], dir: [0.90, 0.28], len: 11.5, curl: 0.70, width: 0.15, speed: 0.40, phase: 0.83 },
      { origin: [-4.5, 4.10, -5.0], dir: [0.96, 0.22], len: 15.0, curl: 0.92, width: 0.18, speed: 0.32, phase: 0.33 },
      { origin: [-10.0, 1.75, 4.6], dir: [0.92, 0.30], len: 12.5, curl: 0.68, width: 0.15, speed: 0.39, phase: 0.12 },
      { origin: [2.4, 2.75, 2.0], dir: [0.89, 0.32], len: 12.0, curl: 0.78, width: 0.16, speed: 0.37, phase: 0.58 },
      { origin: [-3.0, 1.95, 8.2], dir: [0.96, 0.16], len: 10.5, curl: 0.60, width: 0.13, speed: 0.44, phase: 0.91 },
    ];

    return configs.map((cfg, idx) => {
      const pts: THREE.Vector3[] = [];
      const [ox, oy, oz] = cfg.origin;
      const dx = cfg.dir[0];
      const dz = cfg.dir[1];
      const steps = 16;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        let x = ox + dx * t * cfg.len;
        let z = oz + dz * t * cfg.len + Math.sin(t * Math.PI * 1.4 + idx) * 0.75;
        let y = oy + Math.sin(t * Math.PI) * 0.72 + Math.cos(t * Math.PI * 2.0) * 0.16;
        if (t > 0.72) {
          const ct = (t - 0.72) / 0.28;
          const ang = ct * Math.PI * 1.75;
          y += Math.sin(ang) * cfg.curl * 0.58 + ct * 0.30;
          x += (Math.cos(ang) - 1.0) * cfg.curl * 0.48;
        }
        pts.push(new THREE.Vector3(x, y, z));
      }
      // Persistent memoized uniforms object so uTime NEVER resets on React re-render!
      const uniforms = {
        uTime: { value: 0 },
        uPhase: { value: cfg.phase },
        uSpeed: { value: cfg.speed },
        uMaxOpacity: { value: 0.78 },
        uColor: { value: new THREE.Color('#FFFFFF') },
      };
      return {
        geo: buildWindRibbonGeometry(pts, cfg.width, 64),
        uniforms,
      };
    });
  }, []);

  useEffect(() => {
    const col =
      mood === 'night' ? '#C4E2FF' : mood === 'golden' ? '#FFF4D6' : '#FFFFFF';
    const op = mood === 'night' ? 0.54 : 0.78;
    matsRef.current.forEach((m) => {
      if (!m) return;
      m.uniforms.uColor.value.set(col);
      m.uniforms.uMaxOpacity.value = op;
    });
  }, [mood, trails]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    for (let i = 0; i < matsRef.current.length; i++) {
      const m = matsRef.current[i];
      if (m) m.uniforms.uTime.value += dt;
    }
  });

  return (
    <group>
      {trails.map((tr, i) => (
        <mesh key={i} geometry={tr.geo}>
          <shaderMaterial
            ref={(el) => {
              matsRef.current[i] = el;
            }}
            vertexShader={WIND_TRAIL_VERTEX_SHADER}
            fragmentShader={WIND_TRAIL_FRAGMENT_SHADER}
            uniforms={tr.uniforms}
            transparent
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
};

// ==============================================================================
// 6. LUMINOUS SKY LIGHT MOTES & NIGHT FIREFLIES
// ==============================================================================
const LuminousLightMotes: React.FC<{ mood: MeadowMood }> = ({ mood }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const count = 110;

  const motes = useMemo(() => {
    let seed = 4421;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    return Array.from({ length: count }).map(() => {
      const r = 3.2 + rand() * 21.0;
      const a = rand() * Math.PI * 2;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        speed: 0.22 + rand() * 0.42,
        phase: rand() * Math.PI * 2,
        size: 0.032 + rand() * 0.042,
      };
    });
  }, []);

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.elapsedTime;
    const isNight = mood === 'night';
    for (let i = 0; i < count; i++) {
      const m = motes[i];
      const baseH = terrainHeight(m.x, m.z);
      const lift = (t * m.speed + m.phase) % 5.2;
      const driftX = m.x + Math.sin(t * 0.8 + m.phase) * 0.9 + lift * 0.28;
      const driftZ = m.z + Math.cos(t * 0.7 + m.phase) * 0.7;
      const pulse = isNight
        ? 0.45 + 0.55 * Math.sin(t * 3.2 + m.phase * 4.0)
        : Math.sin((lift / 5.2) * Math.PI);
      const y = isNight ? baseH + 0.65 + lift * 0.65 : baseH + 0.5 + lift;
      dummy.position.set(driftX, y, driftZ);
      dummy.scale.setScalar(m.size * (isNight ? 1.25 : 0.92) * (0.35 + pulse * 0.85));
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  const moteColor = useMemo(() => {
    if (mood === 'night') return new THREE.Color(2.6, 2.1, 0.7);
    if (mood === 'golden') return new THREE.Color(2.1, 1.65, 0.85);
    return new THREE.Color(1.9, 1.85, 1.4);
  }, [mood]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial color={moteColor} toneMapped={false} />
    </instancedMesh>
  );
};

// ==============================================================================
// 7. SWAYING WILDFLOWERS & CHIMNEY SMOKE
// ==============================================================================
const SwayingWildflowers: React.FC<{ isMobile: boolean }> = ({ isMobile }) => {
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
    const target = isMobile ? 380 : 750;
    const list: { x: number; y: number; z: number; s: number; phase: number; color: THREE.Color }[] = [];
    for (let i = 0; i < target; i++) {
      const r = Math.pow(rand(), 0.7) * 24.0 + 2.4;
      const theta = rand() * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      if (isClearedForCottageOrPath(x, z)) continue;
      list.push({
        x,
        y: terrainHeight(x, z) + 0.44 + rand() * 0.24,
        z,
        s: 0.052 + rand() * 0.042,
        phase: rand() * Math.PI * 2,
        color: palette[Math.floor(rand() * palette.length)],
      });
    }
    return list;
  }, [isMobile]);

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
      if (mat) mat.opacity = Math.sin(cycle * Math.PI) * 0.34;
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

// ==============================================================================
// 8. HERO BLENDER COTTAGE (Zero Door/Window Z-Fighting!)
// ==============================================================================
const HeroCottageModel: React.FC<{ mood: MeadowMood }> = ({ mood }) => {
  const url = useMemo(() => getModelUrl('lovory_cottage.glb'), []);
  const { scene } = useGLTF(url);

  const cloned = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;

        // Eliminate ALL Z-fighting on overlapping door/window meshes!
        if (m.name === 'Door_Panel') {
          m.position.z += 0.028;
        } else if (m.name === 'Door_Window') {
          m.position.z += 0.048;
        } else if (m.name === 'Door_Knob') {
          m.position.z += 0.03;
        } else if (m.name.endsWith('_Glow') && m.name.startsWith('Win_')) {
          m.position.z += 0.018;
        } else if (m.name.endsWith('_MulV') && m.name.startsWith('Win_')) {
          m.position.z += 0.034;
        } else if (m.name.endsWith('_MulH') && m.name.startsWith('Win_')) {
          m.position.z += 0.028;
        } else if (m.name === 'Dormer_Win_Glow') {
          m.position.z += 0.025;
        } else if (m.name === 'Dormer_Win_MulV') {
          m.position.z += 0.044;
        } else if (m.name === 'Dormer_Win_MulH') {
          m.position.z += 0.038;
        } else if (m.name === 'Attic_Round_Glow') {
          m.position.x += 0.025;
        }

        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          const upgraded = mats.map((orig) => {
            const mat = orig.clone() as THREE.MeshStandardMaterial;
            if (mat.name?.startsWith('Foliage_')) {
              mat.roughness = 0.94;
              mat.metalness = 0.0;
            }
            if (mat.name?.startsWith('Window_WarmGlow') || mat.name?.startsWith('Door_HoneyOak')) {
              mat.polygonOffset = true;
              mat.polygonOffsetFactor = -2;
              mat.polygonOffsetUnits = -2;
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
    const isNight = mood === 'night';
    cloned.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const m = obj as THREE.Mesh;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((raw) => {
        const mat = raw as THREE.MeshStandardMaterial;
        if (mat.name?.startsWith('Window_WarmGlow')) {
          mat.emissive = new THREE.Color(isNight ? '#FFB64D' : '#FFC66D');
          mat.emissiveIntensity = isNight ? 2.6 : 1.55;
          mat.toneMapped = false;
        } else if (mat.name?.startsWith('Lantern_Glow')) {
          mat.emissive = new THREE.Color('#FFC85E');
          mat.emissiveIntensity = isNight ? 3.4 : 2.2;
          mat.toneMapped = false;
        }
      });
    });
  }, [cloned, mood]);

  return (
    <group>
      <primitive object={cloned} />
      <pointLight
        position={[-0.1, 2.05, 2.65]}
        color="#FFBE63"
        intensity={mood === 'night' ? 6.2 : 2.6}
        distance={mood === 'night' ? 12.0 : 8.0}
        decay={1.7}
      />
      <pointLight
        position={[1.05, 1.55, 2.3]}
        color="#FFB55A"
        intensity={mood === 'night' ? 4.2 : 1.7}
        distance={mood === 'night' ? 9.5 : 6.0}
        decay={1.9}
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
          mood === 'night'
            ? 'linear-gradient(180deg, #0D1633 0%, #2B4268 100%)'
            : mood === 'golden'
              ? 'linear-gradient(180deg, #D9877C 0%, #FFE0B2 100%)'
              : 'linear-gradient(180deg, #5EB4F5 0%, #E3F6FF 100%)',
      }}
    >
      <div className="flex flex-col items-center gap-3 rounded-3xl bg-white/85 px-7 py-5 shadow-paper backdrop-blur-md">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#D97B66]/25 border-t-[#D97B66]" />
        <p className="font-serif text-sm font-bold text-[#3A2E28]">
          正在步入爱物草原… {Math.round(progress)}%
        </p>
      </div>
    </div>
  );
};

export const MeadowHomeScene: React.FC<MeadowHomeSceneProps> = ({ mood }) => {
  const isMobile = useMemo(() => isMobileViewport(), []);

  const sunDir = useMemo(() => {
    if (mood === 'night') return new THREE.Vector3(-0.38, 0.42, -0.82).normalize();
    if (mood === 'golden') return new THREE.Vector3(0.55, 0.22, -0.80).normalize();
    return new THREE.Vector3(0.45, 0.44, -0.77).normalize();
  }, [mood]);

  const fogColor = mood === 'night' ? '#2B4268' : mood === 'golden' ? '#FFDAB0' : '#DDF3FF';
  const shadowSize = isMobile ? 1024 : 2048;

  return (
    <div className="relative h-full w-full select-none bg-[#182852]">
      <MeadowLoadingCurtain mood={mood} />

      <Canvas
        shadows
        dpr={isMobile ? [1, 1.5] : [1, 2]}
        camera={{ position: [7.6, 3.8, 12.2], fov: 39, near: 0.5, far: 180 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: mood === 'night' ? 1.06 : mood === 'golden' ? 1.04 : 1.02,
        }}
      >
        <fog attach="fog" args={[fogColor, 32, 92]} />

        <AnimeSkyDome mood={mood} sunDir={sunDir} />

        <ambientLight
          intensity={mood === 'night' ? 0.34 : mood === 'golden' ? 0.52 : 0.65}
          color={mood === 'night' ? '#7FA2D9' : mood === 'golden' ? '#FFD5B0' : '#EAF6FF'}
        />
        <hemisphereLight
          args={[
            mood === 'night' ? '#4C74B3' : mood === 'golden' ? '#FFCAA0' : '#BCE6FF',
            mood === 'night' ? '#122630' : mood === 'golden' ? '#6D7A36' : '#4C9345',
            mood === 'night' ? 0.55 : 0.78,
          ]}
        />
        <directionalLight
          position={[sunDir.x * 26, sunDir.y * 26 + 8, sunDir.z * 26 + 18]}
          intensity={mood === 'night' ? 0.85 : mood === 'golden' ? 2.45 : 2.1}
          color={mood === 'night' ? '#B9D6FF' : mood === 'golden' ? '#FFB56E' : '#FFF4D8'}
          castShadow
          shadow-mapSize-width={shadowSize}
          shadow-mapSize-height={shadowSize}
          shadow-camera-near={1}
          shadow-camera-far={60}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
          shadow-bias={-0.0004}
        />

        <DistantMountains mood={mood} />
        <RollingAnimeTerrain mood={mood} sunDir={sunDir} />
        <VelvetGrassSea mood={mood} sunDir={sunDir} isMobile={isMobile} />
        <SwayingWildflowers isMobile={isMobile} />
        <WindRibbons mood={mood} />
        <LuminousLightMotes mood={mood} />
        <ChimneySmoke />

        <Suspense fallback={null}>
          <HeroCottageModel mood={mood} />
        </Suspense>

        <EffectComposer multisampling={0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={mood === 'night' ? 0.85 : 0.96}
            luminanceSmoothing={0.35}
            intensity={mood === 'night' ? 0.82 : mood === 'golden' ? 0.62 : 0.45}
          />
          <Vignette eskil={false} offset={0.18} darkness={mood === 'night' ? 0.36 : 0.24} />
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
