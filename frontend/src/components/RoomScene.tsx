import React, { Suspense, useEffect, useMemo } from 'react';
import { Canvas, ThreeEvent } from '@react-three/fiber';
import {
  ContactShadows,
  OrbitControls,
  Sparkles,
  useGLTF,
  useProgress,
} from '@react-three/drei';
import * as THREE from 'three';
import {
  FurnitureInstance,
  RoomData,
  RoomItem,
  SurfaceZone,
  ThemeConfig,
} from '../types/room';
import {
  DEFAULT_ROOM_FURNITURE,
  FURNITURE_BY_ID,
  getModelUrl,
} from '../data/furnitureCatalog';
import { Sticker3D } from './Sticker3D';

interface RoomSceneProps {
  room: RoomData;
  theme: ThemeConfig;
  selectedItemId: string | null;
  selectedFurnitureId: string | null;
  isEditMode: boolean;
  editTab: 'furniture' | 'stickers';
  autoRotate?: boolean;
  onSelectItem: (item: RoomItem) => void;
  onSelectFurniture?: (furn: FurnitureInstance) => void;
  onSurfacePlace?: (zone: SurfaceZone, localPos: [number, number, number]) => void;
}

function applyThemeToObject(root: THREE.Object3D, theme: ThemeConfig) {
  const wallColor = new THREE.Color(theme.wallColor);
  const trimColor = new THREE.Color(theme.wallAccentColor);
  const skyColor = new THREE.Color(theme.windowSkyColor);
  const lampColor = new THREE.Color(theme.lampColor);
  const blushColor = new THREE.Color(theme.pillowColor);
  const rugColor = new THREE.Color(theme.rugColor);
  const corkColor = new THREE.Color(theme.corkColor);

  root.traverse((obj) => {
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
}

function cloneWithIsolatedMaterials(scene: THREE.Object3D): THREE.Object3D {
  const clone = scene.clone(true);
  clone.traverse((obj) => {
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
  return clone;
}

const RoomShellModel: React.FC<{
  theme: ThemeConfig;
  isEditMode: boolean;
  editTab: 'furniture' | 'stickers';
  onSurfacePlace?: (zone: SurfaceZone, localPos: [number, number, number]) => void;
}> = ({ theme, isEditMode, editTab, onSurfacePlace }) => {
  const shellUrl = useMemo(() => getModelUrl('room_shell.glb'), []);
  const { scene } = useGLTF(shellUrl);
  const cloned = useMemo(() => cloneWithIsolatedMaterials(scene), [scene]);

  useEffect(() => {
    applyThemeToObject(cloned, theme);
  }, [cloned, theme]);

  const handleShellClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isEditMode || !onSurfacePlace || e.delta > 5) return;
    const hitName = e.object?.name || '';
    const p = e.point;
    const localY = p.y + 1.05;

    if (editTab === 'stickers') {
      if (hitName.startsWith('Wall_Back')) {
        e.stopPropagation();
        onSurfacePlace('back-wall', [p.x, localY, 0]);
      } else if (hitName.startsWith('Wall_Left') || hitName.startsWith('Left_Wainscot')) {
        e.stopPropagation();
        onSurfacePlace('left-wall', [p.z, localY, 0]);
      } else if (hitName.startsWith('Floor_Plank')) {
        e.stopPropagation();
        onSurfacePlace('floor', [(p.x - 0.35) / 1.15, 0, (p.z - 0.55) / 1.1]);
      }
    } else if (editTab === 'furniture' && hitName.startsWith('Floor_Plank')) {
      e.stopPropagation();
      onSurfacePlace('floor', [p.x, 0, p.z]);
    }
  };

  return <primitive object={cloned} onClick={handleShellClick} />;
};

const ModularFurniturePiece: React.FC<{
  instance: FurnitureInstance;
  theme: ThemeConfig;
  isSelected: boolean;
  isEditMode: boolean;
  editTab: 'furniture' | 'stickers';
  onSelectFurniture?: (furn: FurnitureInstance) => void;
  onSurfacePlace?: (zone: SurfaceZone, localPos: [number, number, number]) => void;
}> = ({
  instance,
  theme,
  isSelected,
  isEditMode,
  editTab,
  onSelectFurniture,
  onSurfacePlace,
}) => {
  const catalog = FURNITURE_BY_ID[instance.catalogId];
  const url = useMemo(
    () => getModelUrl(catalog ? catalog.glbFile : 'furn_pouf.glb'),
    [catalog],
  );
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => cloneWithIsolatedMaterials(scene), [scene]);

  useEffect(() => {
    applyThemeToObject(cloned, theme);
  }, [cloned, theme]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isEditMode || e.delta > 5) return;

    if (editTab === 'furniture' && onSelectFurniture) {
      e.stopPropagation();
      onSelectFurniture(instance);
      return;
    }

    if (editTab === 'stickers' && onSurfacePlace) {
      const p = e.point;
      const localY = p.y + 1.05;
      if (instance.catalogId === 'furn_desk') {
        e.stopPropagation();
        const dx = p.x - instance.position[0];
        const dz = p.z - instance.position[2];
        const cosR = Math.cos(instance.rotation);
        const sinR = Math.sin(instance.rotation);
        const s = instance.scale || 1;
        const localX = (dx * cosR - dz * sinR) / s;
        const localZ = (dx * sinR + dz * cosR) / s;
        onSurfacePlace('desk', [localX / 0.34, 0, localZ / 0.72]);
      } else if (instance.catalogId === 'furn_shelf') {
        e.stopPropagation();
        const dx = p.x - instance.position[0];
        const dz = p.z - instance.position[2];
        const cosR = Math.cos(instance.rotation);
        const sinR = Math.sin(instance.rotation);
        const s = instance.scale || 1;
        const localZ = (dx * sinR + dz * cosR) / s;
        onSurfacePlace('shelf', [localZ / 0.65, 0, 0]);
      } else if (instance.catalogId === 'furn_corkboard') {
        e.stopPropagation();
        onSurfacePlace('back-wall', [p.x, localY, 0]);
      } else if (instance.catalogId === 'furn_rug') {
        e.stopPropagation();
        onSurfacePlace('floor', [(p.x - 0.35) / 1.15, 0, (p.z - 0.55) / 1.1]);
      }
    }
  };

  return (
    <group
      position={instance.position}
      rotation={[0, instance.rotation, 0]}
      scale={instance.scale}
      onClick={handleClick}
    >
      <primitive object={cloned} />

      {/* Warm desk mushroom lamp follows the desk wherever the user moves it! */}
      {instance.catalogId === 'furn_desk' && (
        <pointLight
          position={[-0.12, 1.24, -0.60]}
          color={theme.lampColor}
          intensity={theme.lampIntensity}
          distance={5.2}
          decay={1.8}
        />
      )}

      {/* Fairy light glow follows the cork memory board! */}
      {instance.catalogId === 'furn_corkboard' && (
        <pointLight
          position={[0, 0.55, 0.3]}
          color={theme.lampColor}
          intensity={theme.isDark ? 1.4 : 0.45}
          distance={3.2}
          decay={2}
        />
      )}

      {/* Soft selection halo in Furniture Edit Mode */}
      {isSelected && isEditMode && editTab === 'furniture' && (
        <mesh
          position={[0, catalog?.category === 'wall' ? 0 : 0.04, 0]}
          rotation={catalog?.category === 'wall' ? [0, 0, 0] : [-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.58, 0.66, 36]} />
          <meshBasicMaterial color="#D97B66" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
};

const SceneLoadingCurtain: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const { active, progress } = useProgress();
  if (!active && progress >= 100) return null;

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center transition-opacity duration-500 ${
        active ? 'opacity-100' : 'opacity-0'
      }`}
      style={{
        background: isDark ? 'rgba(26, 20, 30, 0.85)' : 'rgba(248, 240, 229, 0.86)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#D97B66]/25 border-t-[#D97B66]" />
        <p className={`font-serif text-sm font-semibold ${isDark ? 'text-[#F8EFE6]' : 'text-[#3A2E28]'}`}>
          正在推开爱物集屋的门… {Math.round(progress)}%
        </p>
        <div className="h-1.5 w-44 overflow-hidden rounded-full bg-[#D97B66]/20">
          <div
            className="h-full rounded-full bg-[#D97B66] transition-all duration-200"
            style={{ width: `${Math.max(10, Math.round(progress))}%` }}
          />
        </div>
      </div>
    </div>
  );
};

export const RoomScene: React.FC<RoomSceneProps> = ({
  room,
  theme,
  selectedItemId,
  selectedFurnitureId,
  isEditMode,
  editTab,
  autoRotate = false,
  onSelectItem,
  onSelectFurniture,
  onSurfacePlace,
}) => {
  const furnitureList = room.furniture ?? DEFAULT_ROOM_FURNITURE;
  const { isMobile, isPortrait } = useMemo(() => {
    if (typeof window === 'undefined') return { isMobile: false, isPortrait: false };
    return {
      isMobile: window.innerWidth < 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent),
      isPortrait: window.innerHeight > window.innerWidth && window.innerWidth < 768,
    };
  }, []);
  const shadowSize = isMobile ? 1024 : 2048;
  const furnitureSig = useMemo(
    () =>
      furnitureList
        .map((f) => `${f.id}:${f.position.join(',')}:${f.rotation.toFixed(2)}:${f.scale}`)
        .join('|'),
    [furnitureList],
  );

  return (
    <div
      className="relative h-full w-full select-none"
      style={{ background: theme.bgGradient }}
    >
      <SceneLoadingCurtain isDark={theme.isDark} />

      <Canvas
        id="lovory-room-canvas"
        shadows
        dpr={isMobile ? [1, 1.5] : [1, 2]}
        camera={{
          position: isPortrait ? [8.4, 6.4, 8.9] : [5.7, 4.6, 6.1],
          fov: isPortrait ? 42 : 35,
          near: 0.1,
          far: 50,
        }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: theme.isDark ? 1.02 : 1.08,
        }}
      >
        <ambientLight intensity={theme.ambientIntensity * 0.72} color={theme.ambientColor} />
        <hemisphereLight args={[theme.ambientColor, theme.floorColor, 0.55]} />

        <directionalLight
          position={[6.2, 8.8, 5.0]}
          intensity={theme.sunIntensity * 1.15}
          color={theme.sunColor}
          castShadow
          shadow-mapSize-width={shadowSize}
          shadow-mapSize-height={shadowSize}
          shadow-camera-near={1}
          shadow-camera-far={24}
          shadow-camera-left={-4.6}
          shadow-camera-right={4.6}
          shadow-camera-top={4.6}
          shadow-camera-bottom={-4.6}
          shadow-bias={-0.0004}
        />

        <pointLight
          position={[1.25, 2.0, -1.75]}
          color={theme.windowSkyColor}
          intensity={theme.isDark ? 0.65 : 1.35}
          distance={6.5}
          decay={1.8}
        />

        <group position={[0, -1.05, 0]}>
          {/* Lightweight Modular Blender Architecture Shell (272 KB) */}
          <Suspense fallback={null}>
            <RoomShellModel
              theme={theme}
              isEditMode={isEditMode}
              editTab={editTab}
              onSurfacePlace={onSurfacePlace}
            />
          </Suspense>

          {/* Movable / Rotatable Modular Official Blender Furniture */}
          {furnitureList.map((furn) => (
            <Suspense key={furn.id} fallback={null}>
              <ModularFurniturePiece
                instance={furn}
                theme={theme}
                isSelected={furn.id === selectedFurnitureId}
                isEditMode={isEditMode}
                editTab={editTab}
                onSelectFurniture={onSelectFurniture}
                onSurfacePlace={onSurfacePlace}
              />
            </Suspense>
          ))}

          {/* User Uploaded Non-Destructive 2D Stickers & Acrylic Standees */}
          {room.items.map((item) => (
            <Sticker3D
              key={item.id}
              item={item}
              furniture={furnitureList}
              isSelected={item.id === selectedItemId && editTab === 'stickers'}
              isEditMode={isEditMode}
              onSelect={onSelectItem}
            />
          ))}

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
            key={furnitureSig}
            frames={1}
            resolution={isMobile ? 256 : 512}
            position={[0, -0.43, 0]}
            opacity={theme.isDark ? 0.55 : 0.30}
            scale={11.5}
            blur={2.2}
            far={4.2}
            color={theme.isDark ? '#0A070C' : '#5A3E2B'}
          />
        </group>

        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.07}
          enablePan={false}
          autoRotate={autoRotate}
          autoRotateSpeed={0.6}
          minDistance={3.6}
          maxDistance={isPortrait ? 15.5 : 11.0}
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
