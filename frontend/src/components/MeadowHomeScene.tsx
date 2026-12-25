import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Sparkles, useGLTF, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import { getModelUrl } from '../data/furnitureCatalog';

export type MeadowMood = 'sunny' | 'golden';

interface MeadowHomeSceneProps {
  mood: MeadowMood;
  onEnterCottage: () => void;
}

/**
 * Shared rolling Ghibli hillside height function.
 * Keeps a smooth flat plateau around (0, 0) for the cottage, porch, fence, path & shade tree,
 * then rolls gently into scenic meadows in all directions.
 */
function terrainHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  const plateauFactor = THREE.MathUtils.smoothstep(dist, 5.2, 14.5);
  const h1 = Math.sin(x * 0.085 + 0.6) * Math.cos(z * 0.075 - 0.4) * 2.1;
  const h2 = Math.sin((x + z) * 0.045) * 1.45;
  const h3 = Math.cos(x * 0.16 - z * 0.14) * 0.42;
  // Slightly rise behind the cottage (negative Z) for a picturesque storybook backdrop
  const backHill = THREE.MathUtils.smoothstep(-z, 8, 38) * 4.2;
  return (h1 + h2 + h3) * plateauFactor + backHill * plateauFactor;
}

/**
 * Returns true if (x, z) is inside the cottage footprint or stone walkway where grass should part.
 */
function isClearedForCottageOrPath(x: number, z: number): boolean {
  // Cottage + porch main rectangle (Three.js: front is +Z, back is -Z)
  if (x > -2.55 && x < 2.55 && z > -2.15 && z < 3.55) return true;
  // Shade tree trunk area (Blender x=3.97, y=0.45 -> Three.js x=3.97, z=-0.45)
  if (Math.hypot(x - 3.97, z + 0.45) < 0.72) return true;
  // Curving stepping-stone walkway leading forward (+Z)
  if (z >= 3.2 && z <= 6.4) {
    const pathX = -0.68 + THREE.MathUtils.smoothstep(z, 3.4, 6.2) * 0.92;
    if (Math.abs(x - pathX) < 0.68) return true;
  }
  return false;
}

// ==============================================================================
// 1. GPU-INSTANCED GHIBLI SWAYING GRASS MEADOW (32,000 Blades · 1 Draw Call!)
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
  varying float vDist;

  // Fast 2D smooth value noise for traveling Ghibli wind gusts
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float h = clamp(position.y, 0.0, 1.0);
    vHeight = h;
    vColorMix = aColorMix;

    // Tapered curved grass blade local space
    vec3 localPos = position;
    localPos.x *= aScale.x;
    localPos.y *= aScale.y;
    // Gentle natural arc backward along local Z
    localPos.z += h * h * 0.14 * aScale.y;

    // Rotate blade around Y
    float c = cos(aRotation);
    float s = sin(aRotation);
    vec3 rotated = vec3(
      localPos.x * c - localPos.z * s,
      localPos.y,
      localPos.x * s + localPos.z * c
    );

    // Traveling multi-octave wind gusts sweeping diagonally across the meadow!
    vec2 windDir = normalize(vec2(0.92, 0.38));
    vec2 gustUv = aOffset.xz * 0.13 - windDir * (uTime * 0.85);
    float gust1 = noise2D(gustUv);
    float gust2 = noise2D(aOffset.xz * 0.31 - windDir * (uTime * 1.45));
    float wave = gust1 * 0.72 + gust2 * 0.28; // 0..1 sweeping wind wave

    // Smooth sway + fine individual blade flutter
    float lean = (wave * 1.15 - 0.18) * uWindStrength;
    float flutter = sin(uTime * 3.1 + aPhase + aOffset.x * 0.6) * 0.09;
    float bend = (lean + flutter) * (h * h) * aScale.y;

    vec3 worldPos = rotated + aOffset;
    worldPos.x += windDir.x * bend;
    worldPos.z += windDir.y * bend;
    // Preserve blade length slightly when bending down in strong gusts
    worldPos.y -= abs(bend) * 0.22 * h;

    vWindWave = wave;
    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    vDist = length(mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GRASS_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uMidColor;
  uniform vec3 uTipColor;
  uniform vec3 uSunHighlight;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying float vHeight;
  varying float vWindWave;
  varying float vColorMix;
  varying float vDist;

  void main() {
    // Rich Ghibli layered green gradient from shaded roots to sunlit golden tips
    vec3 col = mix(uBaseColor, uMidColor, smoothstep(0.0, 0.58, vHeight));
    col = mix(col, uTipColor, smoothstep(0.45, 1.0, vHeight));

    // Subtle organic meadow patch tint
    col *= mix(0.88, 1.10, vColorMix);

    // Sunlit shimmering wind wave ripples rolling across the meadow!
    float waveCrest = smoothstep(0.46, 0.92, vWindWave) * smoothstep(0.25, 1.0, vHeight);
    col = mix(col, uSunHighlight, waveCrest * 0.42);

    // Soft atmospheric perspective distance fog
    float fogFactor = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFogColor, fogFactor);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const GhibliGrassMeadow: React.FC<{ mood: MeadowMood }> = ({ mood }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    // Build a 4-segment tapered curved grass blade (base width 0.075, height 1.0)
    const segs = 4;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const halfW = 0.042 * (1.0 - t * 0.88);
      if (i < segs) {
        positions.push(-halfW, t, 0);
        positions.push(halfW, t, 0);
      } else {
        positions.push(0, 1.0, 0);
      }
    }

    for (let i = 0; i < segs - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const lastPair = (segs - 1) * 2;
    const tipIdx = segs * 2;
    indices.push(lastPair, lastPair + 1, tipIdx);

    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    instGeo.setIndex(indices);

    // Populate 28,000 grass blades distributed richly near the cottage & rolling hills!
    const TARGET_COUNT = 28000;
    const offsets = new Float32Array(TARGET_COUNT * 3);
    const scales = new Float32Array(TARGET_COUNT * 2);
    const rotations = new Float32Array(TARGET_COUNT);
    const phases = new Float32Array(TARGET_COUNT);
    const colorMix = new Float32Array(TARGET_COUNT);

    // Deterministic seeded PRNG so meadow looks consistently art-directed
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    let placed = 0;
    let attempts = 0;
    while (placed < TARGET_COUNT && attempts < TARGET_COUNT * 3) {
      attempts++;
      // Concentrate denser blades within 22m, tapering softly out to 42m
      const r = Math.pow(rand(), 0.72) * 40.0 + 1.8;
      const theta = rand() * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;

      if (isClearedForCottageOrPath(x, z)) continue;

      const y = terrainHeight(x, z) - 0.04;
      offsets[placed * 3] = x;
      offsets[placed * 3 + 1] = y;
      offsets[placed * 3 + 2] = z;

      const nearGarden = THREE.MathUtils.smoothstep(Math.hypot(x, z), 3.0, 9.0);
      const bladeH = (0.38 + rand() * 0.56) * (0.72 + nearGarden * 0.48);
      const bladeW = 0.85 + rand() * 0.55;
      scales[placed * 2] = bladeW;
      scales[placed * 2 + 1] = bladeH;

      rotations[placed] = rand() * Math.PI * 2;
      phases[placed] = rand() * Math.PI * 2;
      colorMix[placed] =
        0.5 + 0.35 * Math.sin(x * 0.18 + z * 0.14) + (rand() - 0.5) * 0.25;
      placed++;
    }

    instGeo.instanceCount = placed;
    instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    instGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 2));
    instGeo.setAttribute('aRotation', new THREE.InstancedBufferAttribute(rotations, 1));
    instGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    instGeo.setAttribute('aColorMix', new THREE.InstancedBufferAttribute(colorMix, 1));

    // Large bounding sphere so frustum culling never clips grass
    instGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 65);
    return instGeo;
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWindStrength: { value: 0.72 },
      uBaseColor: { value: new THREE.Color('#205431') },
      uMidColor: { value: new THREE.Color('#4E943B') },
      uTipColor: { value: new THREE.Color('#B5E05A') },
      uSunHighlight: { value: new THREE.Color('#F2F794') },
      uFogColor: { value: new THREE.Color('#CFEAFF') },
      uFogNear: { value: 24.0 },
      uFogFar: { value: 62.0 },
    }),
    [],
  );

  useEffect(() => {
    if (!matRef.current) return;
    if (mood === 'golden') {
      matRef.current.uniforms.uBaseColor.value.set('#284326');
      matRef.current.uniforms.uMidColor.value.set('#6E8A33');
      matRef.current.uniforms.uTipColor.value.set('#E3B857');
      matRef.current.uniforms.uSunHighlight.value.set('#FFE38F');
      matRef.current.uniforms.uFogColor.value.set('#FAD4A8');
    } else {
      matRef.current.uniforms.uBaseColor.value.set('#205431');
      matRef.current.uniforms.uMidColor.value.set('#4E943B');
      matRef.current.uniforms.uTipColor.value.set('#B5E05A');
      matRef.current.uniforms.uSunHighlight.value.set('#F2F794');
      matRef.current.uniforms.uFogColor.value.set('#CFEAFF');
    }
  }, [mood]);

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
// 2. SWAYING MEADOW WILDFLOWERS (650 Instanced Blossom Heads)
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
      new THREE.Color('#FFFDF5'), // White daisy
      new THREE.Color('#FFE066'), // Buttercup yellow
      new THREE.Color('#FFB3C1'), // Soft blush cosmos
      new THREE.Color('#D8C2FF'), // Lavender speck
    ];
    const list: { x: number; y: number; z: number; s: number; phase: number; color: THREE.Color }[] = [];
    for (let i = 0; i < 650; i++) {
      const r = Math.pow(rand(), 0.78) * 28.0 + 2.6;
      const theta = rand() * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      if (isClearedForCottageOrPath(x, z)) continue;
      list.push({
        x,
        y: terrainHeight(x, z) + 0.42 + rand() * 0.25,
        z,
        s: 0.065 + rand() * 0.055,
        phase: rand() * Math.PI * 2,
        color: palette[Math.floor(rand() * palette.length)],
      });
    }
    return list;
  }, []);

  useEffect(() => {
    if (!meshRef.current) return;
    flowers.forEach((f, idx) => {
      meshRef.current!.setColorAt(idx, f.color);
    });
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, [flowers]);

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      const sway = Math.sin(t * 2.1 + f.phase + f.x * 0.25) * 0.14;
      dummy.position.set(f.x + sway, f.y, f.z + sway * 0.4);
      dummy.rotation.set(sway * 1.4, f.phase, -sway);
      dummy.scale.set(f.s, f.s * 0.45, f.s);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, flowers.length]}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial roughness={0.55} />
    </instancedMesh>
  );
};

// ==============================================================================
// 3. ROLLING HILLSIDE TERRAIN MESH
// ==============================================================================
const RollingTerrain: React.FC<{ mood: MeadowMood }> = ({ mood }) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(120, 120, 96, 96);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cMeadow = new THREE.Color('#357336');
    const cHill = new THREE.Color('#2A6132');
    const cPath = new THREE.Color('#BFA47E');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = terrainHeight(x, z);
      pos.setY(i, y);

      const isPath = isClearedForCottageOrPath(x, z) && z > 2.2;
      if (isPath) {
        tmp.copy(cPath);
      } else {
        tmp.copy(cMeadow).lerp(cHill, THREE.MathUtils.clamp((y + 1.5) / 6.0, 0, 1));
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);

  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial
        vertexColors
        roughness={0.96}
        color={mood === 'golden' ? '#D6C08A' : '#FFFFFF'}
      />
    </mesh>
  );
};

// ==============================================================================
// 4. DRIFTING FLUFFY GHIBLI CLOUDS & CHIMNEY SMOKE PUFFS
// ==============================================================================
const DriftingClouds: React.FC<{ mood: MeadowMood }> = ({ mood }) => {
  const groupRef = useRef<THREE.Group>(null);
  const clouds = useMemo(
    () => [
      { pos: [-18, 16, -28] as [number, number, number], scale: 2.3 },
      { pos: [14, 18, -32] as [number, number, number], scale: 2.8 },
      { pos: [-2, 20, -40] as [number, number, number], scale: 3.2 },
      { pos: [28, 15, -18] as [number, number, number], scale: 2.1 },
      { pos: [-28, 15, -14] as [number, number, number], scale: 2.0 },
    ],
    [],
  );

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    groupRef.current.children.forEach((child, idx) => {
      child.position.x += delta * (0.35 + (idx % 3) * 0.14);
      if (child.position.x > 46) child.position.x = -46;
    });
  });

  const cloudColor = mood === 'golden' ? '#FFE6C7' : '#FFFFFF';
  return (
    <group ref={groupRef}>
      {clouds.map((c, idx) => (
        <group key={idx} position={c.pos} scale={c.scale}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[1.15, 16, 12]} />
            <meshStandardMaterial color={cloudColor} roughness={0.95} />
          </mesh>
          <mesh position={[-1.0, -0.25, 0.1]}>
            <sphereGeometry args={[0.82, 14, 10]} />
            <meshStandardMaterial color={cloudColor} roughness={0.95} />
          </mesh>
          <mesh position={[1.05, -0.2, -0.05]}>
            <sphereGeometry args={[0.9, 14, 10]} />
            <meshStandardMaterial color={cloudColor} roughness={0.95} />
          </mesh>
          <mesh position={[0.35, 0.55, 0.1]}>
            <sphereGeometry args={[0.75, 14, 10]} />
            <meshStandardMaterial color={cloudColor} roughness={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const ChimneySmoke: React.FC = () => {
  const puffsRef = useRef<THREE.Group>(null);
  const puffCount = 6;

  useFrame((state) => {
    if (!puffsRef.current) return;
    const t = state.clock.elapsedTime;
    puffsRef.current.children.forEach((child, i) => {
      const cycle = ((t * 0.38 + i / puffCount) % 1.0);
      // Chimney top in Three.js coords: Blender (-1.45, 0.42, 5.75) -> Three.js (-1.45, 5.75, -0.42)
      child.position.set(
        -1.45 + cycle * 1.35 + Math.sin(t * 1.4 + i) * 0.12,
        5.82 + cycle * 2.5,
        -0.42 + cycle * 0.45,
      );
      const sc = 0.16 + cycle * 0.48;
      child.scale.setScalar(sc);
      const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (mat) {
        mat.opacity = Math.sin(cycle * Math.PI) * 0.52;
      }
    });
  });

  return (
    <group ref={puffsRef}>
      {Array.from({ length: puffCount }).map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[1, 12, 10]} />
          <meshStandardMaterial color="#FFFDF9" transparent opacity={0.4} roughness={1} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
};

// ==============================================================================
// 5. DISTANT STORYBOOK HILL TREES (Framing the Open Meadow Horizon)
// ==============================================================================
const DistantMeadowTrees: React.FC<{ mood: MeadowMood }> = ({ mood }) => {
  const trees = useMemo(
    () => [
      { x: -12, z: -13, s: 1.35 },
      { x: -16, z: -8, s: 1.05 },
      { x: 14, z: -15, s: 1.45 },
      { x: 19, z: -9, s: 1.1 },
      { x: -8, z: -22, s: 1.6 },
      { x: 7, z: -24, s: 1.5 },
      { x: -22, z: 4, s: 1.2 },
      { x: 22, z: 6, s: 1.25 },
    ],
    [],
  );

  const canopyA = mood === 'golden' ? '#587A34' : '#3E8242';
  const canopyB = mood === 'golden' ? '#7E993C' : '#5EA84A';

  return (
    <group>
      {trees.map((tr, idx) => {
        const y = terrainHeight(tr.x, tr.z);
        return (
          <group key={idx} position={[tr.x, y, tr.z]} scale={tr.s}>
            <mesh position={[0, 1.0, 0]} castShadow>
              <cylinderGeometry args={[0.16, 0.28, 2.0, 10]} />
              <meshStandardMaterial color="#6D4B34" roughness={0.92} />
            </mesh>
            <mesh position={[0, 2.5, 0]} castShadow>
              <sphereGeometry args={[1.15, 14, 12]} />
              <meshStandardMaterial color={canopyA} roughness={0.85} />
            </mesh>
            <mesh position={[0.45, 3.0, 0.25]}>
              <sphereGeometry args={[0.78, 12, 10]} />
              <meshStandardMaterial color={canopyB} roughness={0.82} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

// ==============================================================================
// 6. HERO INTERACTIVE BLENDER COTTAGE EXTERIOR
// ==============================================================================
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
      {/* Warm Porch Lantern Point Light */}
      <pointLight
        position={[-0.1, 2.05, 2.65]}
        color="#FFC46B"
        intensity={2.6}
        distance={7.5}
        decay={1.8}
      />
      {/* Warm Window Radiance Spill */}
      <pointLight
        position={[1.05, 1.55, 2.3]}
        color="#FFBE66"
        intensity={1.6}
        distance={5.5}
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
            ? 'linear-gradient(180deg, #F5A56F 0%, #FCE0B0 100%)'
            : 'linear-gradient(180deg, #7CC4F8 0%, #E2F4FF 100%)',
      }}
    >
      <div className="flex flex-col items-center gap-3 rounded-3xl bg-white/80 px-7 py-5 shadow-paper backdrop-blur-md">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#D97B66]/25 border-t-[#D97B66]" />
        <p className="font-serif text-sm font-bold text-[#3A2E28]">
          正在吹来草原的微风… {Math.round(progress)}%
        </p>
      </div>
    </div>
  );
};

export const MeadowHomeScene: React.FC<MeadowHomeSceneProps> = ({
  mood,
  onEnterCottage,
}) => {
  const skyBg =
    mood === 'golden'
      ? 'linear-gradient(180deg, #E38B6D 0%, #F7B87E 45%, #FDE2B3 100%)'
      : 'linear-gradient(180deg, #5BAEEB 0%, #99D4FA 48%, #DFF4FF 100%)';

  const fogColor = mood === 'golden' ? '#FAD4A8' : '#CFEAFF';

  return (
    <div className="relative h-full w-full select-none" style={{ background: skyBg }}>
      <MeadowLoadingCurtain mood={mood} />

      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [7.8, 4.4, 11.8], fov: 38, near: 0.2, far: 140 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: mood === 'golden' ? 1.06 : 1.04,
        }}
      >
        <fog attach="fog" args={[fogColor, 26, 68]} />

        {/* Sky & Warm Sun Lighting */}
        <ambientLight
          intensity={mood === 'golden' ? 0.62 : 0.72}
          color={mood === 'golden' ? '#FFD7B5' : '#EBF6FF'}
        />
        <hemisphereLight
          args={[
            mood === 'golden' ? '#FFCC99' : '#BBE4FF',
            mood === 'golden' ? '#6B7D38' : '#4E8C44',
            0.75,
          ]}
        />
        <directionalLight
          position={mood === 'golden' ? [18, 10, 12] : [14, 20, 14]}
          intensity={mood === 'golden' ? 2.4 : 2.15}
          color={mood === 'golden' ? '#FFB56B' : '#FFF4D6'}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={1}
          shadow-camera-far={55}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
          shadow-bias={-0.0005}
        />

        {/* Stylized Glowing Sun Disc in the Distance */}
        <mesh position={mood === 'golden' ? [26, 12, -40] : [22, 24, -42]}>
          <sphereGeometry args={[3.2, 24, 24]} />
          <meshBasicMaterial color={mood === 'golden' ? '#FFE299' : '#FFFBE0'} />
        </mesh>

        {/* Rolling Ghibli Meadow World */}
        <RollingTerrain mood={mood} />
        <GhibliGrassMeadow mood={mood} />
        <SwayingWildflowers />
        <DistantMeadowTrees mood={mood} />
        <DriftingClouds mood={mood} />
        <ChimneySmoke />

        {/* Interactive Blender Storybook Cottage */}
        <Suspense fallback={null}>
          <HeroCottageModel onEnterCottage={onEnterCottage} />
        </Suspense>

        {/* Drifting Dandelion Seeds & Sunlit Motes */}
        <Sparkles
          count={75}
          scale={[26, 7, 24]}
          position={[0, 3.2, 0]}
          size={2.6}
          speed={0.45}
          opacity={0.75}
          color={mood === 'golden' ? '#FFE8A3' : '#FFFDF2'}
        />

        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.06}
          enablePan={false}
          autoRotate
          autoRotateSpeed={0.28}
          minDistance={6.5}
          maxDistance={21}
          minPolarAngle={Math.PI / 5.5}
          maxPolarAngle={Math.PI / 2 - 0.1}
          target={[0.2, 1.9, 0.2]}
        />
      </Canvas>
    </div>
  );
};
