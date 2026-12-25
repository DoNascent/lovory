import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { FurnitureInstance, RoomItem, SurfaceZone } from '../types/room';

interface Sticker3DProps {
  item: RoomItem;
  furniture?: FurnitureInstance[];
  isSelected: boolean;
  isEditMode: boolean;
  onSelect: (item: RoomItem) => void;
}

/**
 * Computes exact world transform for an item based on its snapped SurfaceZone.
 * Desk & shelf zones dynamically follow their modular furniture instances whenever moved/rotated!
 */
export function computeItemWorldTransform(
  zone: SurfaceZone,
  localPos: [number, number, number],
  rotation: number,
  width: number,
  height: number,
  furniture?: FurnitureInstance[],
): {
  position: [number, number, number];
  rotation: [number, number, number];
  isWall: boolean;
} {
  const [lx, ly, lz] = localPos;

  switch (zone) {
    case 'back-wall':
      return {
        position: [THREE.MathUtils.clamp(lx, -2.05, 0.35), THREE.MathUtils.clamp(ly, 0.85, 2.75), -2.31],
        rotation: [0, 0, rotation],
        isWall: true,
      };
    case 'left-wall':
      return {
        position: [-2.33, THREE.MathUtils.clamp(ly, 1.35, 2.75), THREE.MathUtils.clamp(lx, -1.65, 1.65)],
        rotation: [0, Math.PI / 2, rotation],
        isWall: true,
      };
    case 'desk': {
      const desk = furniture?.find((f) => f.catalogId === 'furn_desk');
      const dx = desk ? desk.position[0] : -1.85;
      const dy = desk ? desk.position[1] : 0;
      const dz = desk ? desk.position[2] : 0.88;
      const ry = desk ? desk.rotation : 0;
      const s = desk ? desk.scale : 1;

      const ox = THREE.MathUtils.clamp(lx * 0.34, -0.34, 0.34) * s;
      const oz = THREE.MathUtils.clamp(lz * 0.72, -0.68, 0.68) * s;
      const cosR = Math.cos(ry);
      const sinR = Math.sin(ry);
      const wx = dx + ox * cosR + oz * sinR;
      const wz = dz - ox * sinR + oz * cosR;
      return {
        position: [wx, dy + 0.92 * s + 0.03 + height / 2, wz],
        rotation: [0, ry + Math.PI / 4 + rotation, 0],
        isWall: false,
      };
    }
    case 'shelf': {
      const shelf = furniture?.find((f) => f.catalogId === 'furn_shelf');
      const sx = shelf ? shelf.position[0] : -2.14;
      const sy = shelf ? shelf.position[1] : 1.52;
      const sz = shelf ? shelf.position[2] : -0.35;
      const ry = shelf ? shelf.rotation : 0;
      const s = shelf ? shelf.scale : 1;

      const ox = 0.04 * s;
      const oz = THREE.MathUtils.clamp(lx * 0.65, -0.66, 0.66) * s;
      const cosR = Math.cos(ry);
      const sinR = Math.sin(ry);
      const wx = sx + ox * cosR + oz * sinR;
      const wz = sz - ox * sinR + oz * cosR;
      return {
        position: [wx, sy + 0.035 * s + 0.025 + height / 2, wz],
        rotation: [0, ry + Math.PI / 2 + rotation, 0],
        isWall: false,
      };
    }
    case 'floor':
    default:
      return {
        position: [
          THREE.MathUtils.clamp(0.35 + lx * 1.15, -0.95, 1.75),
          0.02 + 0.035 + height / 2,
          THREE.MathUtils.clamp(0.55 + lz * 1.1, -0.45, 1.75),
        ],
        rotation: [0, -Math.PI / 8 + rotation, 0],
        isWall: false,
      };
  }
}

export const Sticker3D: React.FC<Sticker3DProps> = ({
  item,
  furniture,
  isSelected,
  isEditMode,
  onSelect,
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
      document.body.style.cursor = 'pointer';
    }
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const { width, height } = useMemo(() => {
    const baseHeight = item.zone === 'shelf' ? 0.68 : item.zone === 'floor' ? 1.05 : 0.86;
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
      ),
    [item.zone, item.position, item.rotation, width, height, furniture],
  );

  // Smooth tactile hover / selection float
  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const targetScale = hovered ? 1.045 : isSelected && isEditMode ? 1.06 : 1.0;
    const cur = groupRef.current.scale.x;
    const next = THREE.MathUtils.lerp(cur, targetScale, Math.min(1, delta * 10));
    groupRef.current.scale.setScalar(next);

    if (isSelected && isEditMode) {
      groupRef.current.position.y =
        transform.position[1] + Math.sin(state.clock.elapsedTime * 3.5) * 0.018;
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

  const isAcrylic = item.stickerStyle === 'acrylic';
  const tapeColor = item.tapeColor || '#F2C0AE';

  return (
    <group
      ref={groupRef}
      position={transform.position}
      rotation={transform.rotation}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* Main 2D non-destructive sticker / standee plane */}
      {texture && (
        <mesh castShadow receiveShadow>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial
            map={texture}
            transparent
            alphaTest={0.08}
            side={THREE.DoubleSide}
            roughness={isAcrylic ? 0.18 : 0.72}
            metalness={isAcrylic ? 0.08 : 0.0}
          />
        </mesh>
      )}

      {/* Subtle acrylic backing plate for crystal depth when standing */}
      {!transform.isWall && isAcrylic && (
        <mesh position={[0, 0, -0.012]}>
          <planeGeometry args={[width * 0.96, height * 0.96]} />
          <meshPhysicalMaterial
            map={texture || undefined}
            transparent
            alphaTest={0.12}
            opacity={0.32}
            color="#E8F4FF"
            roughness={0.08}
            transmission={0.2}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Cute translucent Washi Tape on top for wall-mounted stickers */}
      {transform.isWall && (
        <mesh position={[0, height / 2 - 0.02, 0.012]} rotation={[0, 0, -0.04]}>
          <boxGeometry args={[Math.min(0.28, width * 0.42), 0.068, 0.008]} />
          <meshStandardMaterial
            color={tapeColor}
            transparent
            opacity={0.82}
            roughness={0.85}
          />
        </mesh>
      )}

      {/* Translucent Acrylic / Wood Standee Base for desk / shelf / floor items */}
      {!transform.isWall && (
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
          position={[0, transform.isWall ? 0 : -height / 2 + 0.005, transform.isWall ? -0.01 : 0]}
          rotation={transform.isWall ? [0, 0, 0] : [-Math.PI / 2, 0, 0]}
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
  );
};
