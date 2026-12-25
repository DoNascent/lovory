import React, { Suspense, useEffect, useMemo } from 'react';
import { Canvas, ThreeEvent } from '@react-three/fiber';
import {
  ContactShadows,
  OrbitControls,
  Sparkles,
  useGLTF,
} from '@react-three/drei';
import * as THREE from 'three';
import { RoomData, RoomItem, SurfaceZone, ThemeConfig } from '../types/room';
import { Sticker3D } from './Sticker3D';

const DEFAULT_BLENDER_ROOM_URL = '/models/lovory_room.glb';

interface RoomSceneProps {
  room: RoomData;
  theme: ThemeConfig;
  selectedItemId: string | null;
  isEditMode: boolean;
  onSelectItem: (item: RoomItem) => void;
  onSurfacePlace?: (zone: SurfaceZone, localPos: [number, number, number]) => void;
}

/**
 * Loads the handcrafted Blender-sculpted miniature room (.glb),
 * enables full soft shadows, maps interactive click-to-place surfaces,
 * and dynamically harmonizes key room materials when switching themes!
 */
const BlenderHeroRoom: React.FC<{
  url: string;
  theme: ThemeConfig;
  isEditMode: boolean;
  onSurfacePlace?: (zone: SurfaceZone, localPos: [number, number, number]) => void;
}> = ({ url, theme, isEditMode, onSurfacePlace }) => {
  const { scene } = useGLTF(url);

  // Clone scene once per URL so multiple renders never mutate shared cached materials unexpectedly
  const clonedScene = useMemo(() => scene.clone(true), [scene]);

  // Enable shadows and clone materials so theme tinting works smoothly
  useEffect(() => {
    clonedScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const nextMats = mats.map((m) => m.clone());
          mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
        }
      }
    });
  }, [clonedScene]);

  // Dynamically harmonize Blender PBR materials with the active Lovory theme!
  useEffect(() => {
    const wallColor = new THREE.Color(theme.wallColor);
    const trimColor = new THREE.Color(theme.wallAccentColor);
    const skyColor = new THREE.Color(theme.windowSkyColor);
    const lampColor = new THREE.Color(theme.lampColor);
    const blushColor = new THREE.Color(theme.pillowColor);
    const rugColor = new THREE.Color(theme.rugColor);
    const corkColor = new THREE.Color(theme.corkColor);

    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (!std || !std.name) return;
        const name = std.name;

        if (name.startsWith('Wall_Cream')) {
          std.color.copy(wallColor);
        } else if (name.startsWith('Wall_Trim')) {
          std.color.copy(trimColor);
        } else if (name.startsWith('Cork_Board')) {
          std.color.copy(corkColor);
        } else if (name.startsWith('Fabric_Blush')) {
          std.color.copy(blushColor);
        } else if (name.startsWith('Fabric_Oat')) {
          std.color.copy(rugColor);
        } else if (name.startsWith('Window_Sky')) {
          std.color.copy(skyColor);
          std.emissive.copy(skyColor);
          std.emissiveIntensity = theme.isDark ? 0.55 : 1.05;
        } else if (name.startsWith('Lamp_Glow')) {
          std.emissive.copy(lampColor);
          std.emissiveIntensity = theme.isDark ? 2.4 : 1.1;
        } else if (name.startsWith('Fairy_Glow')) {
          std.emissive.copy(lampColor);
          std.emissiveIntensity = theme.isDark ? 3.8 : 1.6;
        }
      });
    });
  }, [clonedScene, theme]);

  // Smart click-to-place detection on Blender mesh names in Edit Mode
  const handleRoomClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isEditMode || !onSurfacePlace) return;
    const hitName = e.object?.name || '';
    const p = e.point;
    // Account for outer group offset [0, -1.05, 0]
    const localY = p.y + 1.05;

    if (hitName.startsWith('Wall_Back') || hitName.startsWith('Cork_')) {
      e.stopPropagation();
      onSurfacePlace('back-wall', [p.x, localY, 0]);
    } else if (hitName.startsWith('Wall_Left') || hitName.startsWith('Left_Wainscot')) {
      e.stopPropagation();
      onSurfacePlace('left-wall', [p.z, localY, 0]);
    } else if (hitName.startsWith('Desk_Top')) {
      e.stopPropagation();
      onSurfacePlace('desk', [(p.x + 1.82) / 0.34, 0, (p.z - 0.95) / 0.72]);
    } else if (hitName.startsWith('Wall_Shelf')) {
      e.stopPropagation();
      onSurfacePlace('shelf', [(p.z + 0.35) / 0.65, 0, 0]);
    } else if (hitName.startsWith('Floor_Plank') || hitName.startsWith('Rug_')) {
      e.stopPropagation();
      onSurfacePlace('floor', [(p.x - 0.35) / 1.15, 0, (p.z - 0.55) / 1.1]);
    }
  };

  return (
    <group onClick={handleRoomClick}>
      <primitive object={clonedScene} />

      {/* Warm desk mushroom lamp point light illuminating user standees */}
      <pointLight
        position={[-1.96, 1.24, 0.28]}
        color={theme.lampColor}
        intensity={theme.lampIntensity}
        distance={5.2}
        decay={1.8}
      />

      {/* Soft fairy-light warm accent along the cork memory wall */}
      <pointLight
        position={[-0.92, 2.55, -2.05]}
        color={theme.lampColor}
        intensity={theme.isDark ? 1.4 : 0.45}
        distance={3.2}
        decay={2}
      />
    </group>
  );
};

useGLTF.preload(DEFAULT_BLENDER_ROOM_URL);

export const RoomScene: React.FC<RoomSceneProps> = ({
  room,
  theme,
  selectedItemId,
  isEditMode,
  onSelectItem,
  onSurfacePlace,
}) => {
  const modelUrl = room.customGlbUrl || DEFAULT_BLENDER_ROOM_URL;

  return (
    <div
      className="relative h-full w-full select-none"
      style={{ background: theme.bgGradient }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [5.7, 4.6, 6.1], fov: 35, near: 0.1, far: 50 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: theme.isDark ? 1.02 : 1.08,
        }}
      >
        {/* Warm atmospheric studio lighting */}
        <ambientLight intensity={theme.ambientIntensity * 0.72} color={theme.ambientColor} />
        <hemisphereLight args={[theme.ambientColor, theme.floorColor, 0.55]} />

        {/* Afternoon sun / moonlight primary shadow caster */}
        <directionalLight
          position={[6.2, 8.8, 5.0]}
          intensity={theme.sunIntensity * 1.15}
          color={theme.sunColor}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={1}
          shadow-camera-far={24}
          shadow-camera-left={-4.6}
          shadow-camera-right={4.6}
          shadow-camera-top={4.6}
          shadow-camera-bottom={-4.6}
          shadow-bias={-0.0004}
        />

        {/* Soft rim fill light from window alcove */}
        <pointLight
          position={[1.25, 2.0, -1.75]}
          color={theme.windowSkyColor}
          intensity={theme.isDark ? 0.65 : 1.35}
          distance={6.5}
          decay={1.8}
        />

        <group position={[0, -1.05, 0]}>
          <Suspense fallback={null}>
            <BlenderHeroRoom
              url={modelUrl}
              theme={theme}
              isEditMode={isEditMode}
              onSurfacePlace={onSurfacePlace}
            />
          </Suspense>

          {/* All user 2D stickers & acrylic standees inside the Blender room */}
          {room.items.map((item) => (
            <Sticker3D
              key={item.id}
              item={item}
              isSelected={item.id === selectedItemId}
              isEditMode={isEditMode}
              onSelect={onSelectItem}
            />
          ))}

          {/* Floating warm sunlit dust motes */}
          <Sparkles
            count={36}
            scale={[4.2, 2.8, 4.2]}
            position={[0.2, 1.5, 0.2]}
            size={2.2}
            speed={0.22}
            opacity={theme.isDark ? 0.65 : 0.45}
            color={theme.particleColor}
          />

          <ContactShadows
            position={[0, -0.43, 0]}
            opacity={theme.isDark ? 0.55 : 0.30}
            scale={11.5}
            blur={2.2}
            far={4.2}
            color={theme.isDark ? '#0A070C' : '#5A3E2B'}
          />
        </group>

        {/* Smooth desktop left-drag + mobile single-finger orbit & pinch-zoom */}
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.07}
          enablePan={false}
          minDistance={3.6}
          maxDistance={11.0}
          minPolarAngle={Math.PI / 6}
          maxPolarAngle={Math.PI / 2 - 0.08}
          minAzimuthAngle={-0.12}
          maxAzimuthAngle={Math.PI / 2 + 0.12}
          target={[0, 0.12, 0]}
        />
      </Canvas>
    </div>
  );
};
