import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { FurnitureInstance, RoomItem, SurfaceZone } from '../types/room';

interface Sticker3DProps {
  item: RoomItem;
  furniture?: FurnitureInstance[];
  /** Compact 0..N-1 depth stack rank among items on the same wall to prevent Z-fighting */
  wallLayerIndex?: number;
  isSelected: boolean;
  isEditMode: boolean;
  celebrateAt?: number;
  onSelect: (item: RoomItem) => void;
  onStartBodyDrag?: (id: string, clientX: number, clientY: number) => void;
}

const WALL_LAYER_STEP = 0.006;
const BED_LAYER_STEP = 0.005;

/**
 * Computes a deterministic, compact 0..N-1 layer rank per flat surface ('back-wall', 'left-wall', 'bed').
 * Uses persisted position[2] for walls and position[1] for bed (auto-bumped on drag/add) with deterministic
 * fallback by createdAt/index, guaranteeing no two overlapping stickers ever Z-fight.
 */
export function computeWallLayerMap(items: RoomItem[]): Map<string, number> {
  const map = new Map<string, number>();
  const flatZones: SurfaceZone[] = ['back-wall', 'left-wall', 'bed'];
  for (const z of flatZones) {
    const isBed = z === 'bed';
    const zoneItems = items
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => item.zone === z);
    zoneItems.sort((a, b) => {
      const la = isBed
        ? Number.isFinite(a.item.position?.[1])
          ? a.item.position[1]
          : 0
        : Number.isFinite(a.item.position?.[2])
          ? a.item.position[2]
          : 0;
      const lb = isBed
        ? Number.isFinite(b.item.position?.[1])
          ? b.item.position[1]
          : 0
        : Number.isFinite(b.item.position?.[2])
          ? b.item.position[2]
          : 0;
      if (la !== lb) return la - lb;
      const ca = a.item.createdAt || 0;
      const cb = b.item.createdAt || 0;
      if (ca !== cb) return ca - cb;
      return a.idx - b.idx;
    });
    zoneItems.forEach(({ item }, rank) => {
      map.set(item.id, rank);
    });
  }
  return map;
}

export function getEffectiveTilt(zone: SurfaceZone, tilt?: number): number {
  if (zone === 'back-wall' || zone === 'left-wall') return 0;
  if (typeof tilt === 'number' && Number.isFinite(tilt)) {
    return THREE.MathUtils.clamp(tilt, 0, Math.PI / 2);
  }
  return zone === 'bed' ? Math.PI / 2 : 0;
}

/**
 * Computes exact world transform for an item based on its snapped SurfaceZone.
 * Desk, coffee table, bed & shelf zones dynamically follow their modular furniture instances whenever moved/rotated!
 */
export function computeItemWorldTransform(
  zone: SurfaceZone,
  localPos: [number, number, number],
  rotation: number,
  width: number,
  height: number,
  furniture?: FurnitureInstance[],
  wallLayerIndex = 0,
  elevation = 0,
  tilt?: number,
): {
  position: [number, number, number];
  rotation: [number, number, number];
  tiltAngle: number;
  elevation: number;
  isWall: boolean;
  isFlat: boolean;
} {
  const [lx, ly, lz] = localPos;
  const wallDepthOffset = Math.max(0, wallLayerIndex) * WALL_LAYER_STEP;
  const elev = Math.max(0, Number.isFinite(elevation) ? elevation : 0);
  const tiltAngle = getEffectiveTilt(zone, tilt);
  const isFlat = tiltAngle >= Math.PI / 2 - 0.08;
  // Base clearance keeps the bottom edge flush on any surface at every tilt angle 0°..90°
  const showBase = tiltAngle < 0.22 && elev < 0.05;
  const verticalHalf = (height / 2) * Math.cos(tiltAngle) + (showBase ? 0.032 : 0.006);

  switch (zone) {
    case 'back-wall':
      return {
        position: [
          THREE.MathUtils.clamp(lx, -2.12, 2.10),
          THREE.MathUtils.clamp(ly, 0.45, 2.78),
          -2.31 + wallDepthOffset,
        ],
        rotation: [0, 0, rotation],
        tiltAngle: 0,
        elevation: 0,
        isWall: true,
        isFlat: false,
      };
    case 'left-wall':
      return {
        position: [
          -2.33 + wallDepthOffset,
          THREE.MathUtils.clamp(ly, 0.45, 2.78),
          THREE.MathUtils.clamp(lx, -2.10, 2.10),
        ],
        rotation: [0, Math.PI / 2, rotation],
        tiltAngle: 0,
        elevation: 0,
        isWall: true,
        isFlat: false,
      };
    case 'desk': {
      const desk = furniture?.find((f) => f.catalogId === 'furn_desk');
      // If the room has no desk (e.g. blank room or desk was removed), land cleanly on the floor instead of floating in mid-air!
      if (!desk) {
        return {
          position: [
            THREE.MathUtils.clamp(lx * 0.9, -2.12, 2.12),
            0.02 + elev + verticalHalf,
            THREE.MathUtils.clamp(lz * 0.9, -2.12, 2.12),
          ],
          rotation: [0, -Math.PI / 8 + rotation, 0],
          tiltAngle,
          elevation: elev,
          isWall: false,
          isFlat,
        };
      }
      const dx = desk.position[0];
      const dy = desk.position[1];
      const dz = desk.position[2];
      const ry = desk.rotation;
      const s = desk.scale;

      const ox = THREE.MathUtils.clamp(lx * 0.34, -0.34, 0.34) * s;
      const oz = THREE.MathUtils.clamp(lz * 0.72, -0.68, 0.68) * s;
      const cosR = Math.cos(ry);
      const sinR = Math.sin(ry);
      const wx = dx + ox * cosR + oz * sinR;
      const wz = dz - ox * sinR + oz * cosR;
      return {
        position: [wx, dy + 0.92 * s + elev + verticalHalf, wz],
        rotation: [0, ry + Math.PI / 4 + rotation, 0],
        tiltAngle,
        elevation: elev,
        isWall: false,
        isFlat,
      };
    }
    case 'coffee-table': {
      const table = furniture?.find((f) => f.catalogId === 'furn_coffee_table');
      if (!table) {
        return {
          position: [
            THREE.MathUtils.clamp(lx * 0.9, -2.12, 2.12),
            0.02 + elev + verticalHalf,
            THREE.MathUtils.clamp(lz * 0.9, -2.12, 2.12),
          ],
          rotation: [0, -Math.PI / 8 + rotation, 0],
          tiltAngle,
          elevation: elev,
          isWall: false,
          isFlat,
        };
      }
      const tx = table.position[0];
      const ty = table.position[1];
      const tz = table.position[2];
      const ry = table.rotation;
      const s = table.scale;

      const ox = THREE.MathUtils.clamp(lx * 0.44, -0.44, 0.44) * s;
      const oz = THREE.MathUtils.clamp(lz * 0.24, -0.24, 0.24) * s;
      const cosR = Math.cos(ry);
      const sinR = Math.sin(ry);
      const wx = tx + ox * cosR + oz * sinR;
      const wz = tz - ox * sinR + oz * cosR;
      // Table_Top top surface is exact y = 0.450 in furn_coffee_table.glb
      return {
        position: [wx, ty + 0.45 * s + elev + verticalHalf, wz],
        rotation: [0, ry + rotation, 0],
        tiltAngle,
        elevation: elev,
        isWall: false,
        isFlat,
      };
    }
    case 'bed': {
      const bed = furniture?.find((f) => f.catalogId === 'furn_bed');
      if (!bed) {
        return {
          position: [
            THREE.MathUtils.clamp(lx * 0.9, -2.12, 2.12),
            0.02 + elev + verticalHalf,
            THREE.MathUtils.clamp(lz * 0.9, -2.12, 2.12),
          ],
          rotation: [0, -Math.PI / 8 + rotation, 0],
          tiltAngle,
          elevation: elev,
          isWall: false,
          isFlat,
        };
      }
      const bx = bed.position[0];
      const by = bed.position[1];
      const bz = bed.position[2];
      const ry = bed.rotation;
      const s = bed.scale;

      // Stay comfortably on mattress & blanket (headboard is at +0.96, pillows around +0.35..+0.85)
      const ox = THREE.MathUtils.clamp(lx * 0.72, -0.78, 0.56) * s;
      const oz = THREE.MathUtils.clamp(lz * 0.46, -0.46, 0.46) * s;
      const cosR = Math.cos(ry);
      const sinR = Math.sin(ry);
      const wx = bx + ox * cosR + oz * sinR;
      const wz = bz - ox * sinR + oz * cosR;
      // Mattress top is 0.591, draped blanket peaks at 0.683 -> 0.704 clears blanket wrinkles cleanly with zero clipping!
      const blanketBlend = THREE.MathUtils.clamp((0.18 * s - ox) / (0.22 * s), 0, 1);
      const bedSurfaceY = THREE.MathUtils.lerp(0.614, 0.704, blanketBlend);
      const bedLayerOffset = Math.max(0, wallLayerIndex) * BED_LAYER_STEP;
      return {
        position: [wx, by + bedSurfaceY * s + bedLayerOffset + elev + verticalHalf, wz],
        rotation: [0, ry + rotation, 0],
        tiltAngle,
        elevation: elev,
        isWall: false,
        isFlat,
      };
    }
    case 'shelf': {
      const shelf = furniture?.find((f) => f.catalogId === 'furn_shelf');
      if (!shelf) {
        return {
          position: [
            THREE.MathUtils.clamp(lx * 0.9, -2.12, 2.12),
            0.02 + elev + verticalHalf,
            THREE.MathUtils.clamp(lz * 0.9, -2.12, 2.12),
          ],
          rotation: [0, -Math.PI / 8 + rotation, 0],
          tiltAngle,
          elevation: elev,
          isWall: false,
          isFlat,
        };
      }
      const sx = shelf.position[0];
      const sy = shelf.position[1];
      const sz = shelf.position[2];
      const ry = shelf.rotation;
      const s = shelf.scale;

      const ox = 0.04 * s;
      const oz = THREE.MathUtils.clamp(lx * 0.65, -0.66, 0.66) * s;
      const cosR = Math.cos(ry);
      const sinR = Math.sin(ry);
      const wx = sx + ox * cosR + oz * sinR;
      const wz = sz - ox * sinR + oz * cosR;
      return {
        position: [wx, sy + 0.035 * s + elev + verticalHalf, wz],
        rotation: [0, ry + Math.PI / 2 + rotation, 0],
        tiltAngle,
        elevation: elev,
        isWall: false,
        isFlat,
      };
    }
    case 'floor':
    default:
      return {
        position: [
          THREE.MathUtils.clamp(0.35 + lx * 1.15, -2.12, 2.12),
          0.02 + elev + verticalHalf,
          THREE.MathUtils.clamp(0.55 + lz * 1.1, -2.12, 2.12),
        ],
        rotation: [0, -Math.PI / 8 + rotation, 0],
        tiltAngle,
        elevation: elev,
        isWall: false,
        isFlat,
      };
  }
}

const DISCOVERY_BURST_DIRS: [number, number, number][] = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  const r = 0.65 + (i % 3) * 0.28;
  return [Math.cos(a) * r, Math.sin(a) * r + 0.18, (i % 2 === 0 ? 1 : -1) * 0.22];
});

const DiscoverySparkleBurst: React.FC<{ triggerAt: number; radius: number }> = ({
  triggerAt,
  radius,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const elapsed = triggerAt > 0 ? (performance.now() - triggerAt) / 1000 : 99;
    // Slight 0.24s arrival delay so the 3D burst erupts right as the card's edge starlight lands!
    const t = elapsed - 0.24;
    const dur = 0.95;

    if (ringRef.current) {
      if (t <= 0 || t >= dur) {
        ringRef.current.visible = false;
      } else {
        ringRef.current.visible = true;
        const p = t / dur;
        const ease = 1 - Math.pow(1 - p, 3);
        const s = 0.45 + ease * 1.65;
        ringRef.current.scale.set(s, s, 1);
        const mat = ringRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - p) * 0.85;
      }
    }

    if (!meshRef.current) return;
    if (t <= 0 || t >= dur) {
      meshRef.current.visible = false;
      return;
    }
    meshRef.current.visible = true;
    const p = t / dur;
    const ease = 1 - Math.pow(1 - p, 3);
    for (let i = 0; i < DISCOVERY_BURST_DIRS.length; i++) {
      const [dx, dy, dz] = DISCOVERY_BURST_DIRS[i];
      const spread = radius * (0.25 + ease * 1.15);
      dummy.position.set(dx * spread, dy * spread + p * 0.14, dz * spread);
      const starScale = Math.sin(p * Math.PI) * (0.036 + (i % 3) * 0.012);
      dummy.scale.setScalar(Math.max(0.001, starScale));
      dummy.rotation.set(p * 3, p * 4 + i, 0);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={[0, 0, 0.04]}>
      <mesh ref={ringRef} visible={false}>
        <ringGeometry args={[radius * 0.42, radius * 0.5, 32]} />
        <meshBasicMaterial color="#FFE29A" transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>
      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, DISCOVERY_BURST_DIRS.length]}
        visible={false}
        frustumCulled={false}
      >
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#FFE6A3" toneMapped={false} />
      </instancedMesh>
    </group>
  );
};

export const Sticker3D: React.FC<Sticker3DProps> = ({
  item,
  furniture,
  wallLayerIndex = 0,
  isSelected,
  isEditMode,
  celebrateAt = 0,
  onSelect,
  onStartBodyDrag,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();
    loader.load(
      item.imageUrl,
      (tex) => {
        if (!active) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        setTexture(tex);
      },
      undefined,
      (err) => {
        console.warn('[Lovory] Failed to load sticker texture:', err);
      },
    );
    return () => {
      active = false;
    };
  }, [item.imageUrl]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  useEffect(() => {
    if (hovered) {
      document.body.style.cursor = isEditMode && isSelected ? 'grab' : 'pointer';
    }
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered, isEditMode, isSelected]);

  const { width, height } = useMemo(() => {
    const baseHeight =
      item.zone === 'shelf' || item.zone === 'coffee-table'
        ? 0.68
        : item.zone === 'bed'
          ? 0.78
          : item.zone === 'floor'
            ? 1.05
            : 0.86;
    const h = baseHeight * item.scale;
    const ratio = Math.max(0.35, Math.min(2.6, item.aspectRatio || 1));
    const w = h * ratio;
    return { width: w, height: h };
  }, [item.aspectRatio, item.scale, item.zone]);

  const transform = useMemo(
    () =>
      computeItemWorldTransform(
        item.zone,
        item.position,
        item.rotation,
        width,
        height,
        furniture,
        wallLayerIndex,
        item.elevation ?? 0,
        item.tilt,
      ),
    [
      item.zone,
      item.position,
      item.rotation,
      width,
      height,
      furniture,
      wallLayerIndex,
      item.elevation,
      item.tilt,
    ],
  );

  // Smooth tactile hover / selection float + Stage-2 discovery bounce when starlight lands!
  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const burstT = celebrateAt > 0 ? (performance.now() - celebrateAt) / 1000 - 0.24 : 99;
    const celebrateBoost =
      burstT > 0 && burstT < 0.72 ? Math.sin((burstT / 0.72) * Math.PI) * 0.14 : 0;
    const targetScale =
      (hovered ? 1.045 : isSelected && isEditMode ? 1.06 : 1.0) + celebrateBoost;
    const cur = groupRef.current.scale.x;
    const next = THREE.MathUtils.lerp(cur, targetScale, Math.min(1, delta * 12));
    groupRef.current.scale.setScalar(next);

    if (isSelected && isEditMode) {
      groupRef.current.position.y =
        transform.position[1] + Math.sin(state.clock.elapsedTime * 3.5) * 0.018;
    } else if (celebrateBoost > 0.001) {
      groupRef.current.position.y = transform.position[1] + celebrateBoost * 0.35;
    } else {
      groupRef.current.position.y = THREE.MathUtils.lerp(
        groupRef.current.position.y,
        transform.position[1],
        Math.min(1, delta * 10),
      );
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5) return;
    e.stopPropagation();
    onSelect(item);
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!isEditMode || !isSelected || !onStartBodyDrag) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    onStartBodyDrag(item.id, e.clientX, e.clientY);
  };

  const isAcrylic = item.stickerStyle === 'acrylic';
  const tapeColor = item.tapeColor || '#F2C0AE';
  const showStandeeBase = !transform.isWall && transform.tiltAngle < 0.22 && transform.elevation < 0.05;

  return (
    <group
      ref={groupRef}
      position={transform.position}
      rotation={transform.rotation}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* Inner backward-tilt group (0° upright -> 90° flat face-up) rotates cleanly inside outer Y-yaw! */}
      <group rotation={[-transform.tiltAngle, 0, 0]}>
        {/* Main 2D non-destructive sticker / standee plane */}
        {texture && (
          <mesh
            castShadow={!transform.isFlat}
            receiveShadow
            renderOrder={transform.isWall || transform.isFlat ? 10 + wallLayerIndex * 2 : 0}
          >
            <planeGeometry args={[width, height]} />
            <meshStandardMaterial
              map={texture}
              transparent
              alphaTest={0.08}
              side={THREE.DoubleSide}
              roughness={isAcrylic ? 0.18 : 0.72}
              metalness={isAcrylic ? 0.08 : 0.0}
              polygonOffset={transform.isWall || transform.isFlat}
              polygonOffsetFactor={transform.isWall || transform.isFlat ? -1 - wallLayerIndex : 0}
              polygonOffsetUnits={transform.isWall || transform.isFlat ? -1 - wallLayerIndex : 0}
            />
          </mesh>
        )}

        {/* Subtle acrylic backing plate for crystal depth when standing (never shown on wall or leaning/lying flat) */}
        {showStandeeBase && isAcrylic && (
          <mesh position={[0, 0, -0.012]}>
            <planeGeometry args={[width * 0.96, height * 0.96]} />
            <meshPhysicalMaterial
              map={texture || undefined}
              transparent
              alphaTest={0.12}
              opacity={0.32}
              color="#E8F4FF"
              roughness={0.08}
              clearcoat={1}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        {/* Cute translucent Washi Tape on top for wall-mounted stickers (ultra-thin so it never pokes through stacked layers) */}
        {transform.isWall && (
          <mesh
            position={[0, height / 2 - 0.02, 0.002]}
            rotation={[0, 0, -0.04]}
            renderOrder={10 + wallLayerIndex * 2 + 1}
          >
            <boxGeometry args={[Math.min(0.28, width * 0.42), 0.068, 0.002]} />
            <meshStandardMaterial
              color={tapeColor}
              transparent
              opacity={0.82}
              roughness={0.85}
              polygonOffset
              polygonOffsetFactor={-2 - wallLayerIndex}
              polygonOffsetUnits={-2 - wallLayerIndex}
            />
          </mesh>
        )}

        {/* Translucent Acrylic / Wood Standee Base for upright horizontal-surface items (auto-hidden when leaning, lying flat, or floating!) */}
        {showStandeeBase && (
          <group position={[0, -height / 2 - 0.012, 0]}>
            {/* Main oval standee base */}
            <mesh castShadow receiveShadow>
              <cylinderGeometry
                args={[
                  Math.max(0.14, width * 0.34),
                  Math.max(0.15, width * 0.36),
                  0.026,
                  28,
                ]}
              />
              {isAcrylic ? (
                <meshPhysicalMaterial
                  color="#F2F8FF"
                  transparent
                  opacity={0.68}
                  roughness={0.1}
                  metalness={0.05}
                  clearcoat={1}
                />
              ) : (
                <meshStandardMaterial color="#DFBA92" roughness={0.65} />
              )}
            </mesh>
            {/* Slot clip holding the cutout */}
            <mesh position={[0, 0.016, 0]}>
              <boxGeometry args={[Math.max(0.12, width * 0.38), 0.014, 0.028]} />
              <meshStandardMaterial
                color={isAcrylic ? '#FFFFFF' : '#C49A6C'}
                transparent={isAcrylic}
                opacity={isAcrylic ? 0.85 : 1}
                roughness={0.3}
              />
            </mesh>
          </group>
        )}

        {/* Soft glowing selection ring in Edit Mode */}
        {isSelected && isEditMode && (
          <mesh
            position={[
              0,
              showStandeeBase ? -height / 2 + 0.005 : 0,
              showStandeeBase ? 0 : -0.002,
            ]}
            rotation={showStandeeBase ? [-Math.PI / 2, 0, 0] : [0, 0, 0]}
          >
            <ringGeometry
              args={[
                Math.max(width, height) * 0.48,
                Math.max(width, height) * 0.53,
                36,
              ]}
            />
            <meshBasicMaterial color="#E07A5F" transparent opacity={0.85} side={THREE.DoubleSide} />
          </mesh>
        )}
      </group>

      {/* Stage-2 discovery 3D starlight burst when memory card closes */}
      {celebrateAt > 0 && (
        <DiscoverySparkleBurst triggerAt={celebrateAt} radius={Math.max(width, height) * 0.72} />
      )}
    </group>
  );
};
