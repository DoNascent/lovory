import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Html,
  OrbitControls,
  Sparkles,
  useGLTF,
  useProgress,
} from '@react-three/drei';
import { Disc3, Move } from 'lucide-react';
import * as THREE from 'three';
import {
  CameraMode,
  DoorplateStyle,
  FurnitureInstance,
  RoomData,
  RoomItem,
  SurfaceZone,
  ThemeConfig,
  TimeOfDay,
} from '../types/room';
import {
  DEFAULT_ROOM_FURNITURE,
  DOORPLATE_STYLES,
  FURNITURE_BY_ID,
  getModelUrl,
} from '../data/furnitureCatalog';
import { computeItemWorldTransform, computeWallLayerMap, Sticker3D } from './Sticker3D';

export type FurnitureInteractionType = 'lamp' | 'vinyl' | 'bowl' | 'petbed' | 'fairy' | 'sleep' | 'window';
export type FairyMode = 'warm' | 'breathe' | 'off';

interface RoomSceneProps {
  room: RoomData;
  theme: ThemeConfig;
  cameraMode: CameraMode;
  lampOn: boolean;
  vinylPlaying: boolean;
  /** 白天 / 夜晚氛围 */
  timeOfDay: TimeOfDay;
  /** 软木板串灯：常亮 / 呼吸 / 熄灭 */
  fairyMode?: FairyMode;
  /** 晚安模式：全屋再暗一档，只留月光 */
  sleepMode?: boolean;
  isFinaleWarm?: boolean;
  selectedItemId: string | null;
  selectedFurnitureId: string | null;
  celebratingItem?: { id: string; at: number } | null;
  isEditMode: boolean;
  autoRotate?: boolean;
  onSelectItem: (item: RoomItem) => void;
  onSelectFurniture?: (furn: FurnitureInstance) => void;
  onClearSelection?: () => void;
  onFurnitureInteract?: (type: FurnitureInteractionType) => void;
  onDoorplateClick?: () => void;
  onSurfacePlace?: (zone: SurfaceZone, localPos: [number, number, number]) => void;
  onDragFurniture?: (id: string, position: [number, number, number]) => void;
  onDragEnd?: () => void;
  onOpenVinyl?: () => void;
  onRoomReady?: (roomId: string) => void;
  onProjectCelebrateTarget?: (pos: { x: number; y: number; at: number }) => void;
}

function applyThemeAndTintToObject(
  root: THREE.Object3D,
  theme: ThemeConfig,
  lampOn: boolean,
  customColor?: string,
  isNight = false,
  fairyMode: FairyMode = 'warm',
) {
  const wallColor = new THREE.Color(theme.wallColor);
  const trimColor = new THREE.Color(theme.wallAccentColor);
  const skyColor = new THREE.Color(isNight ? theme.night.windowSkyColor : theme.windowSkyColor);
  const windowGlowColor = new THREE.Color(isNight ? theme.night.windowGlowColor : theme.windowSkyColor);
  const lampColor = new THREE.Color(theme.lampColor);
  const blushColor = new THREE.Color(theme.pillowColor);
  const rugColor = new THREE.Color(theme.rugColor);
  const corkColor = new THREE.Color(theme.corkColor);
  const tintColor = customColor ? new THREE.Color(customColor) : null;

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    mats.forEach((m) => {
      const std = m as THREE.MeshStandardMaterial;
      if (!std) return;
      if (!std.userData.origColor && std.color) {
        std.userData.origColor = std.color.clone();
      }
      const name = std.name || '';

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
        std.emissive.copy(windowGlowColor);
        std.emissiveIntensity = isNight ? 0.92 : theme.isDark ? 0.55 : 1.05;
      } else if (name.startsWith('Lamp_Glow')) {
        std.emissive.copy(lampColor);
        std.emissiveIntensity = lampOn
          ? isNight
            ? 3.1
            : theme.isDark
              ? 2.5
              : 1.25
          : 0.05;
      } else if (name.startsWith('Fairy_Glow')) {
        std.emissive.copy(lampColor);
        const baseFairy = isNight ? 4.3 : theme.isDark ? 3.8 : 1.6;
        // 'breathe' is animated per-frame on the corkboard piece; here we only handle steady states
        std.emissiveIntensity = fairyMode === 'off' ? 0.04 : baseFairy;
      } else if (std.userData.origColor) {
        std.color.copy(std.userData.origColor as THREE.Color);
      }

      // Apply user's custom furniture recolor harmoniously (skip water, lamps, vinyl disc, greenery leaves)
      if (
        tintColor &&
        std.color &&
        !name.startsWith('Lamp_Glow') &&
        !name.startsWith('Fairy_Glow') &&
        !name.startsWith('Water_') &&
        !name.startsWith('Leaf_') &&
        !name.startsWith('Plant_Leaf')
      ) {
        const orig = (std.userData.origColor as THREE.Color) || std.color;
        const hsl = { h: 0, s: 0, l: 0 };
        orig.getHSL(hsl);
        // Preserve light/dark shading hierarchy across parts of the same furniture piece
        const shadeFactor = THREE.MathUtils.clamp(0.68 + hsl.l * 0.52, 0.58, 1.16);
        std.color.copy(tintColor).multiplyScalar(shadeFactor);
      }
    });
  });
}

function disposeClonedMaterials(root: THREE.Object3D) {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      }
    }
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
        const nextMats = mats.map((m) => {
          const clonedMat = m.clone();
          const std = clonedMat as THREE.MeshStandardMaterial;
          if (std.color) {
            std.userData.origColor = std.color.clone();
          }
          return clonedMat;
        });
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      }
    }
  });
  return clone;
}

/** True only when the clicked mesh belongs to the desk's mushroom lamp (not the desk top, mug, legs, etc.) */
function isDeskLampPart(obj: THREE.Object3D | null): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if ((cur.name || '').startsWith('Lamp')) return true;
    const mat = (cur as THREE.Mesh).material;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    if (mats.some((m) => ((m && m.name) || '').startsWith('Lamp_Glow'))) return true;
    cur = cur.parent;
  }
  return false;
}

// ==============================================================================
// GENERIC 3D WALL DOORPLATE (Synced to room.name & room.doorplateStyle!)
// ==============================================================================
const RoomDoorplate3D: React.FC<{
  name: string;
  styleId: DoorplateStyle;
  canEdit: boolean;
  onClick?: () => void;
}> = ({ name, styleId, canEdit, onClick }) => {
  const styleCfg = useMemo(
    () => DOORPLATE_STYLES.find((d) => d.id === styleId) || DOORPLATE_STYLES[0],
    [styleId],
  );

  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const ctx = canvas.getContext('2d')!;

    // Plaque fill
    ctx.fillStyle = styleCfg.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle inner vintage border
    ctx.strokeStyle = styleCfg.border;
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    ctx.strokeStyle = styleCfg.text;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, canvas.width - 52, canvas.height - 52);
    ctx.globalAlpha = 1;

    // Room name typography
    const clean = (name || '爱物集屋').trim().slice(0, 12);
    const fontSize = clean.length > 8 ? 42 : clean.length > 5 ? 50 : 58;
    ctx.fillStyle = styleCfg.text;
    ctx.font = `bold ${fontSize}px Georgia, "Noto Serif SC", "PingFang SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, canvas.width / 2, canvas.height / 2 + 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }, [name, styleCfg]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <group
      position={[-2.34, 2.58, 0.28]}
      rotation={[0, Math.PI / 2, 0]}
      onClick={(e) => {
        if (e.delta > 5 || !onClick) return;
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={() => {
        if (canEdit) document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Wooden/Metal plaque backing */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.78, 0.30, 0.026]} />
        <meshStandardMaterial color={styleCfg.border} roughness={0.55} metalness={styleId === 'brass' ? 0.45 : 0.08} />
      </mesh>
      {/* Front painted / enameled face */}
      <mesh position={[0, 0, 0.015]}>
        <planeGeometry args={[0.74, 0.265]} />
        <meshStandardMaterial
          map={texture}
          roughness={styleId === 'enamel' ? 0.25 : styleId === 'brass' ? 0.35 : 0.72}
          metalness={styleId === 'brass' ? 0.35 : 0.05}
        />
      </mesh>
      {/* 4 corner brass rivets */}
      {[
        [-0.33, 0.105],
        [0.33, 0.105],
        [-0.33, -0.105],
        [0.33, -0.105],
      ].map(([rx, ry], idx) => (
        <mesh key={idx} position={[rx, ry, 0.018]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.011, 0.011, 0.008, 12]} />
          <meshStandardMaterial color="#D8B36A" roughness={0.3} metalness={0.6} />
        </mesh>
      ))}
    </group>
  );
};

// ==============================================================================
// FIRST-PERSON ENCLOSURE WALLS & CEILING (Only visible in First-Person mode!)
// ==============================================================================
const FirstPersonEnclosure: React.FC<{ theme: ThemeConfig }> = ({ theme }) => {
  return (
    <group>
      {/* Front wall (+Z) sized cleanly inside side walls -> zero corner Z-fighting */}
      <mesh position={[0, 1.56, 2.46]} receiveShadow>
        <boxGeometry args={[4.78, 3.16, 0.12]} />
        <meshStandardMaterial color={theme.wallColor} roughness={0.92} />
      </mesh>
      {/* Front wainscot trim */}
      <mesh position={[0, 0.45, 2.38]} receiveShadow>
        <boxGeometry args={[4.74, 0.9, 0.04]} />
        <meshStandardMaterial color={theme.wallAccentColor} roughness={0.85} />
      </mesh>
      {/* Right wall (+X) */}
      <mesh position={[2.46, 1.56, 0]} receiveShadow>
        <boxGeometry args={[0.12, 3.16, 4.92]} />
        <meshStandardMaterial color={theme.wallColor} roughness={0.92} />
      </mesh>
      {/* Right wainscot trim */}
      <mesh position={[2.38, 0.45, 0]} receiveShadow>
        <boxGeometry args={[0.04, 0.9, 4.74]} />
        <meshStandardMaterial color={theme.wallAccentColor} roughness={0.85} />
      </mesh>
      {/* Soft warm ceiling seated cleanly above walls */}
      <mesh position={[0, 3.24, 0]} receiveShadow>
        <boxGeometry args={[5.1, 0.1, 5.1]} />
        <meshStandardMaterial color={theme.isDark ? '#2B2231' : '#F8EFE3'} roughness={0.95} />
      </mesh>
    </group>
  );
};

// ==============================================================================
// FLOATING MUSICAL NOTES (When Vinyl Record Player is playing!)
// ==============================================================================
const VinylNotesEffect: React.FC<{ active: boolean }> = ({ active }) => {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current || !active) return;
    const t = state.clock.elapsedTime;
    groupRef.current.children.forEach((child, idx) => {
      const p = (t * 0.45 + idx * 0.33) % 1;
      child.position.y = 0.62 + p * 0.68;
      child.position.x = Math.sin(t * 2.4 + idx * 2.1) * 0.14;
      child.position.z = Math.cos(t * 2.0 + idx * 1.7) * 0.12;
      const s = Math.sin(p * Math.PI) * 0.055;
      child.scale.setScalar(Math.max(0.001, s));
    });
  });

  if (!active) return null;
  return (
    <group ref={groupRef}>
      {[0, 1, 2].map((i) => (
        <mesh key={i}>
          <octahedronGeometry args={[1, 0]} />
          <meshBasicMaterial color={i % 2 === 0 ? '#FFD480' : '#F6A596'} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
  );
};

// ==============================================================================
// WATER BOWL RIPPLE EFFECT (Expanding soft water rings on click!)
// ==============================================================================
const WaterRippleEffect: React.FC<{ triggerAt: number }> = ({ triggerAt }) => {
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const elapsed = (performance.now() - triggerAt) / 1000;
    const updateRing = (mesh: THREE.Mesh | null, delay: number) => {
      if (!mesh) return;
      const t = elapsed - delay;
      if (t <= 0 || t >= 1.35 || triggerAt === 0) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      const p = t / 1.35;
      const sc = 0.35 + p * 1.65;
      mesh.scale.set(sc, sc, 1);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - p) * 0.78;
    };
    updateRing(ring1Ref.current, 0);
    updateRing(ring2Ref.current, 0.28);
  });

  return (
    <group position={[0, 0.105, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh ref={ring1Ref} visible={false}>
        <ringGeometry args={[0.06, 0.082, 28]} />
        <meshBasicMaterial color="#BCEBFF" transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={ring2Ref} visible={false}>
        <ringGeometry args={[0.055, 0.072, 28]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

const RoomShellModel: React.FC<{
  theme: ThemeConfig;
  isNight: boolean;
  cameraMode: CameraMode;
  isEditMode: boolean;
  onClearSelection?: () => void;
  onFloorWalkTarget?: (x: number, z: number) => void;
  onWindowClick?: () => void;
}> = ({
  theme,
  isNight,
  cameraMode,
  isEditMode,
  onClearSelection,
  onFloorWalkTarget,
  onWindowClick,
}) => {
  const shellUrl = useMemo(() => getModelUrl('room_shell.glb'), []);
  const { scene } = useGLTF(shellUrl);
  const cloned = useMemo(() => cloneWithIsolatedMaterials(scene), [scene]);

  useEffect(() => {
    return () => disposeClonedMaterials(cloned);
  }, [cloned]);

  useEffect(() => {
    applyThemeAndTintToObject(cloned, theme, true, undefined, isNight);
  }, [cloned, theme, isNight]);

  // 定位窗玻璃在房间里的位置：夜晚在窗外点一片会闪的星光
  const windowCenter = useMemo<[number, number, number] | null>(() => {
    cloned.updateMatrixWorld(true);
    let found: THREE.Object3D | null = null;
    cloned.traverse((obj) => {
      if (!found && (obj as THREE.Mesh).isMesh && (obj.name || '').startsWith('Window_Sky')) {
        found = obj;
      }
    });
    if (!found) return null;
    const box = new THREE.Box3().setFromObject(found);
    if (box.isEmpty()) return null;
    const c = box.getCenter(new THREE.Vector3());
    return [c.x, c.y, c.z];
  }, [cloned]);

  const handleShellClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5) return;
    const hitName = e.object?.name || '';
    const p = e.point;

    // Unified Edit Mode (Sims / Genshin / Figma standard):
    // Clicking empty floor or walls deselects the active object instead of teleporting it!
    if (isEditMode) {
      e.stopPropagation();
      onClearSelection?.();
      return;
    }

    // Browse mode: clicking the window toggles day / night directly in the room
    if (hitName.startsWith('Window') && onWindowClick) {
      e.stopPropagation();
      onWindowClick();
      return;
    }

    // First-Person click-floor-to-walk (Matterport style!)
    if (cameraMode === 'first-person' && hitName.startsWith('Floor_Plank') && onFloorWalkTarget) {
      e.stopPropagation();
      onFloorWalkTarget(p.x, p.z);
    }
  };

  return (
    <>
      <primitive
        object={cloned}
        onClick={handleShellClick}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          if (!isEditMode && (e.object?.name || '').startsWith('Window') && onWindowClick) {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
          }
        }}
        onPointerOut={(e: ThreeEvent<PointerEvent>) => {
          if (!isEditMode && (e.object?.name || '').startsWith('Window')) {
            document.body.style.cursor = 'auto';
          }
        }}
      />
      {/* 夜晚：窗外的星点与清冷月色光晕 */}
      {isNight && windowCenter && (
        <>
          <Sparkles
            position={windowCenter}
            count={44}
            scale={[1.7, 1.35, 0.6]}
            size={2.6}
            speed={0.17}
            opacity={0.95}
            color="#D7E4FF"
          />
          <pointLight
            position={[windowCenter[0] * 0.82, Math.max(1.35, windowCenter[1]), windowCenter[2] * 0.82]}
            color={theme.night.windowGlowColor}
            intensity={0.9}
            distance={5.6}
            decay={1.8}
          />
        </>
      )}
    </>
  );
};

const ModularFurniturePiece: React.FC<{
  instance: FurnitureInstance;
  theme: ThemeConfig;
  cameraMode: CameraMode;
  lampOn: boolean;
  vinylPlaying: boolean;
  isNight?: boolean;
  fairyMode?: FairyMode;
  isSelected: boolean;
  isEditMode: boolean;
  onSelectFurniture?: (furn: FurnitureInstance) => void;
  onStartBodyDrag?: (id: string, clientX: number, clientY: number) => void;
  onFurnitureInteract?: (type: FurnitureInteractionType) => void;
  onFloorWalkTarget?: (x: number, z: number) => void;
}> = ({
  instance,
  theme,
  cameraMode,
  lampOn,
  vinylPlaying,
  isNight = false,
  fairyMode = 'warm',
  isSelected,
  isEditMode,
  onSelectFurniture,
  onStartBodyDrag,
  onFurnitureInteract,
  onFloorWalkTarget,
}) => {
  const catalog = FURNITURE_BY_ID[instance.catalogId];
  const url = useMemo(
    () => getModelUrl(catalog ? catalog.glbFile : 'furn_pouf.glb'),
    [catalog],
  );
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => cloneWithIsolatedMaterials(scene), [scene]);
  const [waterRippleAt, setWaterRippleAt] = useState(0);
  const [petCuddleAt, setPetCuddleAt] = useState(0);
  const fairyLightRef = useRef<THREE.PointLight>(null);
  const fairyGlowMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);

  useEffect(() => {
    return () => disposeClonedMaterials(cloned);
  }, [cloned]);

  useEffect(() => {
    applyThemeAndTintToObject(cloned, theme, lampOn, instance.color, isNight, fairyMode);
  }, [cloned, theme, lampOn, instance.color, isNight, fairyMode]);

  // Collect Fairy_Glow materials once so 'breathe' mode can pulse them smoothly per-frame
  useEffect(() => {
    if (instance.catalogId !== 'furn_corkboard') {
      fairyGlowMatsRef.current = [];
      return;
    }
    const list: THREE.MeshStandardMaterial[] = [];
    cloned.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const raw = (obj as THREE.Mesh).material;
      const mats = Array.isArray(raw) ? raw : raw ? [raw] : [];
      mats.forEach((m) => {
        if (m && (m.name || '').startsWith('Fairy_Glow')) list.push(m as THREE.MeshStandardMaterial);
      });
    });
    fairyGlowMatsRef.current = list;
  }, [cloned, instance.catalogId]);

  // Subtle spinning animation on vinyl platter mesh when playing
  const vinylDiscRef = useRef<THREE.Object3D | null>(null);
  useEffect(() => {
    if (instance.catalogId !== 'furn_nightstand') return;
    let found: THREE.Object3D | null = null;
    cloned.traverse((obj) => {
      if (obj.name.toLowerCase().includes('vinyl') || obj.name.toLowerCase().includes('disc')) {
        found = obj;
      }
    });
    vinylDiscRef.current = found;
  }, [cloned, instance.catalogId]);

  useFrame((state, delta) => {
    if (vinylPlaying && vinylDiscRef.current) {
      vinylDiscRef.current.rotation.y += Math.min(delta, 0.05) * 1.8;
    }
    if (instance.catalogId === 'furn_corkboard') {
      const t = state.clock.elapsedTime;
      const baseLight = theme.isDark || isNight ? 1.4 : 0.45;
      const baseFairy = isNight ? 4.3 : theme.isDark ? 3.8 : 1.6;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
      if (fairyLightRef.current) {
        fairyLightRef.current.intensity =
          fairyMode === 'off' ? 0 : fairyMode === 'breathe' ? baseLight * (0.3 + 0.7 * pulse) : baseLight;
      }
      if (fairyMode === 'breathe') {
        fairyGlowMatsRef.current.forEach((m) => {
          m.emissiveIntensity = baseFairy * (0.4 + 0.6 * pulse);
        });
      }
    }
  });

  const isInteractiveProp =
    instance.catalogId === 'furn_desk' ||
    instance.catalogId === 'furn_nightstand' ||
    instance.catalogId === 'furn_pet_bowl' ||
    instance.catalogId === 'furn_pet_bed' ||
    instance.catalogId === 'furn_corkboard' ||
    instance.catalogId === 'furn_bed' ||
    instance.catalogId === 'furn_sofa';

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5) return;

    // Unified Edit Mode: clicking ANY furniture ALWAYS selects it, even if a keepsake was previously selected!
    if (isEditMode) {
      if (onSelectFurniture) {
        e.stopPropagation();
        onSelectFurniture(instance);
      }
      return;
    }

    // Browse mode: generic interactive furniture!
    if (instance.catalogId === 'furn_desk') {
      // Only the lamp itself toggles the light — clicking the desk top, drawer or mug should stay calm
      if (onFurnitureInteract && isDeskLampPart(e.object)) {
        e.stopPropagation();
        onFurnitureInteract('lamp');
      }
      return;
    }
    if (instance.catalogId === 'furn_nightstand' && onFurnitureInteract) {
      e.stopPropagation();
      onFurnitureInteract('vinyl');
    } else if (instance.catalogId === 'furn_pet_bowl' && onFurnitureInteract) {
      e.stopPropagation();
      setWaterRippleAt(performance.now());
      onFurnitureInteract('bowl');
    } else if (instance.catalogId === 'furn_pet_bed' && onFurnitureInteract) {
      e.stopPropagation();
      setPetCuddleAt(performance.now());
      onFurnitureInteract('petbed');
    } else if (instance.catalogId === 'furn_corkboard' && onFurnitureInteract) {
      e.stopPropagation();
      onFurnitureInteract('fairy');
    } else if (
      (instance.catalogId === 'furn_bed' || instance.catalogId === 'furn_sofa') &&
      onFurnitureInteract
    ) {
      e.stopPropagation();
      onFurnitureInteract('sleep');
    } else if (
      cameraMode === 'first-person' &&
      instance.catalogId === 'furn_rug' &&
      onFloorWalkTarget
    ) {
      e.stopPropagation();
      onFloorWalkTarget(e.point.x, e.point.z);
    }
  };

  return (
    <group
      userData={{ furnitureId: instance.id, catalogId: instance.catalogId }}
      position={instance.position}
      rotation={[0, instance.rotation, 0]}
      scale={instance.scale}
      onClick={handleClick}
      onPointerDown={(e) => {
        if (isEditMode && isSelected && cameraMode === 'global' && onStartBodyDrag) {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.stopPropagation();
          onStartBodyDrag(instance.id, e.clientX, e.clientY);
        }
      }}
      onPointerOver={(e) => {
        const deskHoverOnLamp =
          instance.catalogId === 'furn_desk' && isDeskLampPart(e.object);
        const hoverIsInteractive =
          !isEditMode &&
          (instance.catalogId === 'furn_desk' ? deskHoverOnLamp : isInteractiveProp);
        if (hoverIsInteractive || isEditMode) {
          e.stopPropagation();
          document.body.style.cursor =
            isEditMode && isSelected && cameraMode === 'global' ? 'grab' : 'pointer';
        }
      }}
      onPointerMove={(e) => {
        // Moving from the lamp across the desk top should drop the pointer cursor immediately
        if (!isEditMode && instance.catalogId === 'furn_desk') {
          document.body.style.cursor = isDeskLampPart(e.object) ? 'pointer' : 'auto';
        }
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      <primitive object={cloned} />

      {/* Warm desk mushroom lamp follows the desk wherever the user moves it, toggleable on click / L! */}
      {instance.catalogId === 'furn_desk' && (
        <pointLight
          position={[-0.12, 1.24, -0.60]}
          color={theme.lampColor}
          intensity={lampOn ? theme.lampIntensity * (isNight ? 1.25 : 1) : 0}
          distance={isNight ? 6.0 : 5.2}
          decay={1.8}
        />
      )}

      {/* Vinyl player floating notes when active */}
      {instance.catalogId === 'furn_nightstand' && <VinylNotesEffect active={vinylPlaying} />}

      {/* Ceramic bowl water ripple effect on click */}
      {instance.catalogId === 'furn_pet_bowl' && <WaterRippleEffect triggerAt={waterRippleAt} />}

      {/* Tiny rising hearts when the visitor pets the pet bed */}
      {instance.catalogId === 'furn_pet_bed' && <PetBedCuddleEffect triggerAt={petCuddleAt} />}

      {/* Fairy light glow follows the cork memory board! (warm / breathe / off) */}
      {instance.catalogId === 'furn_corkboard' && (
        <pointLight
          ref={fairyLightRef}
          position={[0, 0.55, 0.3]}
          color={theme.lampColor}
          intensity={fairyMode === 'off' ? 0 : theme.isDark || isNight ? 1.4 : 0.45}
          distance={3.2}
          decay={2}
        />
      )}

      {/* Solid invisible raycast proxy for coffee table & bed so clicking/selecting them and dropping keepsakes on top never misses */}
      {instance.catalogId === 'furn_coffee_table' && (
        <mesh position={[0, 0.225, 0]} name="Hitbox_CoffeeTable">
          <boxGeometry args={[1.08, 0.45, 0.62]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}
      {instance.catalogId === 'furn_bed' && (
        <mesh position={[0, 0.31, 0]} name="Hitbox_Bed">
          <boxGeometry args={[1.92, 0.62, 1.22]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}

      {/* Soft selection halo in Edit Mode */}
      {isSelected && isEditMode && (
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

// ==============================================================================
// PET BED CUDDLE HEARTS (Three soft hearts drifting up when clicked)
// ==============================================================================
const PetBedCuddleEffect: React.FC<{ triggerAt: number }> = ({ triggerAt }) => {
  const groupRef = useRef<THREE.Group>(null);
  const heartGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.3);
    shape.bezierCurveTo(0, 0.56, -0.44, 0.66, -0.44, 0.26);
    shape.bezierCurveTo(-0.44, -0.05, -0.12, -0.24, 0, -0.5);
    shape.bezierCurveTo(0.12, -0.24, 0.44, -0.05, 0.44, 0.26);
    shape.bezierCurveTo(0.44, 0.66, 0, 0.56, 0, 0.3);
    return new THREE.ShapeGeometry(shape, 12);
  }, []);
  useEffect(() => () => heartGeometry.dispose(), [heartGeometry]);

  useFrame(() => {
    if (!groupRef.current) return;
    const elapsed = triggerAt ? (performance.now() - triggerAt) / 1000 : 99;
    groupRef.current.children.forEach((child, idx) => {
      const local = elapsed - idx * 0.17;
      const show = local > 0 && local < 1.9;
      child.visible = show;
      if (!show) return;
      const p = local / 1.9;
      child.position.set(
        (idx - 1) * 0.1 + Math.sin(local * 2.6 + idx * 1.9) * 0.12,
        0.42 + p * 0.62,
        Math.cos(local * 2.2 + idx) * 0.08,
      );
      const pop = Math.sin(Math.min(1, p * 1.25) * Math.PI);
      child.scale.setScalar(Math.max(0.001, pop * (0.15 + idx * 0.016)));
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.opacity = Math.min(1, (1 - p) * 1.9) * 0.9;
    });
  });

  return (
    <group ref={groupRef}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={heartGeometry} visible={false}>
          <meshBasicMaterial
            color={i % 2 === 0 ? '#F28B76' : '#F7B2A0'}
            transparent
            opacity={0.9}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
};

// ==============================================================================
// DUAL-VIEW CAMERA RIG (Smooth Global Orbit <-> First-Person Exploration)
// ==============================================================================
const RoomCameraRig: React.FC<{
  cameraMode: CameraMode;
  isPortrait: boolean;
  autoRotate: boolean;
  dragLocked?: boolean;
  joystickRef: React.MutableRefObject<{ x: number; y: number }>;
  walkTargetRef: React.MutableRefObject<THREE.Vector2 | null>;
}> = ({ cameraMode, isPortrait, autoRotate, dragLocked = false, joystickRef, walkTargetRef }) => {
  const { camera, gl } = useThree();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const orbitRef = useRef<any>(null);

  const fpPosRef = useRef(new THREE.Vector3(0.55, 0.45, 0.95));
  const fpYawRef = useRef(Math.PI * 0.24); // Facing back-left corner (desk + corkboard + window)
  const fpPitchRef = useRef(-0.08);
  const fpFovRef = useRef(isPortrait ? 68 : 64);

  const keysRef = useRef<Set<string>>(new Set());
  const draggingLookRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const transitionRef = useRef<{
    active: boolean;
    t: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromFov: number;
    toFov: number;
  } | null>(null);

  const prevModeRef = useRef<CameraMode>(cameraMode);

  // Smooth fly-in / fly-out camera transition on mode toggle
  useEffect(() => {
    if (prevModeRef.current === cameraMode) return;
    prevModeRef.current = cameraMode;
    walkTargetRef.current = null;

    const persp = camera as THREE.PerspectiveCamera;
    if (cameraMode === 'first-person') {
      fpPosRef.current.set(0.62, 0.45, 1.02);
      fpYawRef.current = Math.PI * 0.22;
      fpPitchRef.current = -0.06;
      fpFovRef.current = isPortrait ? 68 : 64;
      transitionRef.current = {
        active: true,
        t: 0,
        fromPos: camera.position.clone(),
        toPos: fpPosRef.current.clone(),
        fromFov: persp.fov,
        toFov: fpFovRef.current,
      };
    } else {
      const targetGlobal = isPortrait
        ? new THREE.Vector3(8.4, 6.4, 8.9)
        : new THREE.Vector3(5.7, 4.6, 6.1);
      const targetFov = isPortrait ? 42 : 35;
      transitionRef.current = {
        active: true,
        t: 0,
        fromPos: camera.position.clone(),
        toPos: targetGlobal,
        fromFov: persp.fov,
        toFov: targetFov,
      };
    }
  }, [cameraMode, camera, isPortrait, walkTargetRef]);

  // Keyboard WASD / Arrow movement + drag-to-look + wheel zoom in First-Person mode
  useEffect(() => {
    if (cameraMode !== 'first-person') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current.add(k);
        walkTargetRef.current = null;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    const dom = gl.domElement;
    let activePointerId: number | null = null;
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (activePointerId !== null) return;
      activePointerId = e.pointerId;
      draggingLookRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingLookRef.current || e.pointerId !== activePointerId) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      const sens = e.pointerType === 'touch' ? 0.0046 : 0.0036;
      fpYawRef.current += dx * sens;
      fpPitchRef.current = THREE.MathUtils.clamp(fpPitchRef.current + dy * sens, -0.82, 0.72);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      activePointerId = null;
      draggingLookRef.current = false;
    };
    const onWheel = (e: WheelEvent) => {
      fpFovRef.current = THREE.MathUtils.clamp(fpFovRef.current + e.deltaY * 0.025, 48, 76);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      keysRef.current.clear();
      activePointerId = null;
      draggingLookRef.current = false;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [cameraMode, gl, walkTargetRef]);

  const euler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const persp = camera as THREE.PerspectiveCamera;

    // 1. Handle smooth fly-in / fly-out transition
    if (transitionRef.current?.active) {
      const tr = transitionRef.current;
      tr.t = Math.min(1, tr.t + dt / 0.62);
      const ease = 1 - Math.pow(1 - tr.t, 3);
      camera.position.lerpVectors(tr.fromPos, tr.toPos, ease);
      persp.fov = THREE.MathUtils.lerp(tr.fromFov, tr.toFov, ease);
      persp.updateProjectionMatrix();

      if (cameraMode === 'first-person') {
        euler.set(fpPitchRef.current, fpYawRef.current, 0, 'YXZ');
        camera.quaternion.slerp(new THREE.Quaternion().setFromEuler(euler), Math.min(1, dt * 8));
      } else if (orbitRef.current) {
        orbitRef.current.target.lerp(new THREE.Vector3(0, 0.12, 0), ease);
        orbitRef.current.update();
      }

      if (tr.t >= 1) {
        tr.active = false;
      }
      return;
    }

    // 2. Active First-Person locomotion & gaze
    if (cameraMode === 'first-person') {
      const keys = keysRef.current;
      let moveForward = 0;
      let moveRight = 0;
      if (keys.has('w') || keys.has('arrowup')) moveForward += 1;
      if (keys.has('s') || keys.has('arrowdown')) moveForward -= 1;
      if (keys.has('d') || keys.has('arrowright')) moveRight += 1;
      if (keys.has('a') || keys.has('arrowleft')) moveRight -= 1;

      // Mobile thumb joystick input
      moveRight += joystickRef.current.x;
      moveForward += -joystickRef.current.y;

      const forwardX = -Math.sin(fpYawRef.current);
      const forwardZ = -Math.cos(fpYawRef.current);
      const rightX = Math.cos(fpYawRef.current);
      const rightZ = -Math.sin(fpYawRef.current);

      const speed = 1.95;
      if (Math.hypot(moveForward, moveRight) > 0.04) {
        walkTargetRef.current = null;
        const len = Math.max(1, Math.hypot(moveForward, moveRight));
        const nf = moveForward / len;
        const nr = moveRight / len;
        fpPosRef.current.x += (forwardX * nf + rightX * nr) * speed * dt;
        fpPosRef.current.z += (forwardZ * nf + rightZ * nr) * speed * dt;
      } else if (walkTargetRef.current) {
        const dx = walkTargetRef.current.x - fpPosRef.current.x;
        const dz = walkTargetRef.current.y - fpPosRef.current.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.08) {
          walkTargetRef.current = null;
        } else {
          const step = Math.min(dist, 2.05 * dt);
          fpPosRef.current.x += (dx / dist) * step;
          fpPosRef.current.z += (dz / dist) * step;
        }
      }

      // Clamp smoothly inside room walkable floor bounds (never clip into walls!)
      fpPosRef.current.x = THREE.MathUtils.clamp(fpPosRef.current.x, -1.72, 1.78);
      fpPosRef.current.z = THREE.MathUtils.clamp(fpPosRef.current.z, -1.72, 1.78);
      fpPosRef.current.y = 0.45; // 1.50m above room floor (floor is at y = -1.05)

      camera.position.lerp(fpPosRef.current, Math.min(1, dt * 12));
      euler.set(fpPitchRef.current, fpYawRef.current, 0, 'YXZ');
      camera.quaternion.slerp(new THREE.Quaternion().setFromEuler(euler), Math.min(1, dt * 14));

      if (Math.abs(persp.fov - fpFovRef.current) > 0.05) {
        persp.fov = THREE.MathUtils.lerp(persp.fov, fpFovRef.current, Math.min(1, dt * 10));
        persp.updateProjectionMatrix();
      }
    }
  });

  return (
    <OrbitControls
      ref={orbitRef}
      makeDefault
      enabled={cameraMode === 'global' && !dragLocked}
      enableDamping
      dampingFactor={0.07}
      enablePan={false}
      autoRotate={cameraMode === 'global' && autoRotate}
      autoRotateSpeed={0.6}
      minDistance={3.6}
      maxDistance={isPortrait ? 15.5 : 11.0}
      minPolarAngle={Math.PI / 6}
      maxPolarAngle={Math.PI / 2 - 0.08}
      minAzimuthAngle={-0.12}
      maxAzimuthAngle={Math.PI / 2 + 0.12}
      target={[0, 0.12, 0]}
    />
  );
};

// ==============================================================================
// MOBILE VIRTUAL THUMB JOYSTICK (Only rendered on Mobile + First-Person mode!)
// ==============================================================================
const MobileWalkJoystick: React.FC<{
  joystickRef: React.MutableRefObject<{ x: number; y: number }>;
}> = ({ joystickRef }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activeIdRef = useRef<number | null>(null);
  const maxR = 30;

  const updateFromClient = (clientX: number, clientY: number) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    joystickRef.current = { x: dx / maxR, y: dy / maxR };
  };

  const reset = () => {
    activeIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    joystickRef.current = { x: 0, y: 0 };
  };

  return (
    <div
      ref={baseRef}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        e.stopPropagation();
        activeIdRef.current = e.pointerId;
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (activeIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (activeIdRef.current === e.pointerId) reset();
      }}
      onPointerCancel={reset}
      className="fixed bottom-24 left-5 z-20 flex h-24 w-24 select-none items-center justify-center rounded-full border border-white/45 bg-[#3A2E28]/30 shadow-soft backdrop-blur-md"
      aria-label="移动摇杆"
    >
      <div
        className="h-10 w-10 rounded-full border border-white/80 bg-white/75 shadow-md"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
};

const SceneLoadingCurtain: React.FC<{ isDark: boolean; structureReady: boolean }> = ({
  isDark,
  structureReady,
}) => {
  const { active, progress } = useProgress();
  const stillLoading = !structureReady || active;
  if (!stillLoading) return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center transition-opacity duration-300"
      style={{
        background: isDark ? 'rgba(26, 20, 30, 0.88)' : 'rgba(248, 240, 229, 0.90)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#D97B66]/25 border-t-[#D97B66]" />
        <p className={`font-serif text-sm font-semibold ${isDark ? 'text-[#F8EFE6]' : 'text-[#3A2E28]'}`}>
          正在布置 3D 小屋… {structureReady ? 100 : Math.min(99, Math.max(8, Math.round(progress)))}%
        </p>
        <div className="h-1.5 w-44 overflow-hidden rounded-full bg-[#D97B66]/20">
          <div
            className="h-full rounded-full bg-[#D97B66] transition-all duration-200"
            style={{ width: `${structureReady ? 100 : Math.max(12, Math.round(progress))}%` }}
          />
        </div>
      </div>
    </div>
  );
};

/**
 * Mounted inside the exact <Suspense> boundary alongside RoomShellModel and all ModularFurniturePieces.
 * Its useEffect ONLY executes once the entire room shell + every piece of furniture have resolved and mounted!
 */
const RoomStructureReadyBeacon: React.FC<{ roomId: string; onReady: (roomId: string) => void }> = ({
  roomId,
  onReady,
}) => {
  useEffect(() => {
    onReady(roomId);
  }, [roomId, onReady]);
  return null;
};

// ==============================================================================
// DAY / NIGHT ATMOSPHERE LIGHTS (smoothly lerped between 白天 & 夜晚 palettes)
// ==============================================================================
const AtmosphereLights: React.FC<{
  theme: ThemeConfig;
  timeOfDay: TimeOfDay;
  isFinaleWarm: boolean;
  shadowSize: number;
  sleepMode: boolean;
}> = ({ theme, timeOfDay, isFinaleWarm, shadowSize, sleepMode }) => {
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const fillRef = useRef<THREE.PointLight>(null);
  const gl = useThree((s) => s.gl);
  const mixRef = useRef(timeOfDay === 'night' ? 1 : 0);
  const sleepRef = useRef(sleepMode ? 1 : 0);

  const palette = useMemo(() => {
    const day = {
      ambI: theme.ambientIntensity * (isFinaleWarm ? 0.88 : 0.72),
      ambC: new THREE.Color(isFinaleWarm ? '#FFE4C0' : theme.ambientColor),
      sunI: theme.sunIntensity * (isFinaleWarm ? 1.32 : 1.15),
      sunC: new THREE.Color(isFinaleWarm ? '#FFD29B' : theme.sunColor),
      sunPos: new THREE.Vector3(6.2, 8.8, 5.0),
      fillI: isFinaleWarm ? 1.75 : theme.isDark ? 0.65 : 1.35,
      fillC: new THREE.Color(isFinaleWarm ? '#FFD69E' : theme.windowSkyColor),
      exposure: isFinaleWarm ? 1.15 : theme.isDark ? 1.02 : 1.08,
      hemiI: 0.55,
      hemiSky: new THREE.Color(theme.ambientColor),
      hemiGround: new THREE.Color(theme.floorColor),
    };
    const night = {
      ambI: Math.max(0.4, theme.ambientIntensity * 0.46),
      ambC: new THREE.Color(theme.night.ambientColor),
      sunI: 0.32,
      sunC: new THREE.Color(theme.night.sunColor),
      sunPos: new THREE.Vector3(-4.8, 7.4, -4.6),
      fillI: 0.95,
      fillC: new THREE.Color(theme.night.windowGlowColor),
      exposure: Math.max(0.82, (theme.isDark ? 1.02 : 1.08) - 0.14),
      hemiI: 0.3,
      hemiSky: new THREE.Color(theme.night.ambientColor),
      hemiGround: new THREE.Color('#1C1A2C'),
    };
    return { day, night };
  }, [theme, isFinaleWarm]);

  const tmpPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const rawTarget = timeOfDay === 'night' ? 1 : 0;
    mixRef.current = THREE.MathUtils.damp(mixRef.current, rawTarget, 2.2, Math.min(delta, 0.1));
    // 结局暖光里保留大部分白天的暖意，只稍微压暗
    const k = isFinaleWarm ? mixRef.current * 0.25 : mixRef.current;
    const { day, night } = palette;

    const amb = ambientRef.current;
    if (amb) {
      amb.intensity = THREE.MathUtils.lerp(day.ambI, night.ambI, k);
      amb.color.copy(day.ambC).lerp(night.ambC, k);
    }
    const hemi = hemiRef.current;
    if (hemi) {
      hemi.intensity = THREE.MathUtils.lerp(day.hemiI, night.hemiI, k);
      hemi.color.copy(day.hemiSky).lerp(night.hemiSky, k);
      hemi.groundColor.copy(day.hemiGround).lerp(night.hemiGround, k);
    }
    const sun = sunRef.current;
    if (sun) {
      sun.intensity = THREE.MathUtils.lerp(day.sunI, night.sunI, k);
      sun.color.copy(day.sunC).lerp(night.sunC, k);
      tmpPos.copy(day.sunPos).lerp(night.sunPos, k);
      sun.position.copy(tmpPos);
    }
    const fill = fillRef.current;
    if (fill) {
      fill.intensity = THREE.MathUtils.lerp(day.fillI, night.fillI, k);
      fill.color.copy(day.fillC).lerp(night.fillC, k);
    }
    // 晚安模式：整体再暗一档，只留下月光与窗外星点
    sleepRef.current = THREE.MathUtils.damp(sleepRef.current, sleepMode ? 1 : 0, 3, Math.min(delta, 0.1));
    const sk = sleepRef.current;
    if (amb) amb.intensity *= 1 - 0.3 * sk;
    if (hemi) hemi.intensity *= 1 - 0.3 * sk;
    if (sun) sun.intensity *= 1 - 0.5 * sk;
    if (fill) fill.intensity *= 1 - 0.25 * sk;
    if (gl) {
      gl.toneMappingExposure = THREE.MathUtils.lerp(day.exposure, night.exposure, k) - 0.09 * sk;
    }
  });

  return (
    <>
      <ambientLight ref={ambientRef} intensity={palette.day.ambI} color={theme.ambientColor} />
      <hemisphereLight ref={hemiRef} args={[theme.ambientColor, theme.floorColor, 0.55]} />

      <directionalLight
        ref={sunRef}
        position={[6.2, 8.8, 5.0]}
        intensity={palette.day.sunI}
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
        ref={fillRef}
        position={[1.25, 2.0, -1.75]}
        color={theme.windowSkyColor}
        intensity={palette.day.fillI}
        distance={6.8}
        decay={1.8}
      />
    </>
  );
};

type ActiveDragTarget = {
  kind: 'furniture' | 'sticker';
  id: string;
  startClientX: number;
  startClientY: number;
};

const FLOOR_DRAG_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.05); // world y = -1.05
const BACK_WALL_DRAG_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), 2.28); // world z = -2.28
const LEFT_WALL_DRAG_PLANE = new THREE.Plane(new THREE.Vector3(1, 0, 0), 2.14); // world x = -2.14

function getFurnitureHandleOffsetY(catalogId: string): number {
  switch (catalogId) {
    case 'furn_rug':
    case 'furn_pet_bowl':
      return 0.45;
    case 'furn_pouf':
    case 'furn_coffee_table':
      return 0.65;
    case 'furn_bed':
      return 1.05;
    case 'furn_shelf':
    case 'furn_corkboard':
      return 0.55;
    default:
      return 1.25;
  }
}

/**
 * Zero-jump relative-offset drag controller (Scheme C):
 * Supports BOTH dragging the floating "按住拖动" pill AND directly grabbing the selected 3D object body.
 * Computes exact screen-space offset between the object's surface anchor and pointer-down coordinates,
 * so the object NEVER teleports on drag start and smoothly glides 1:1 across floor, desk, shelf & walls.
 */
const DragRaycastController: React.FC<{
  dragTarget: ActiveDragTarget | null;
  furnitureList: FurnitureInstance[];
  items: RoomItem[];
  interactiveGroupRef: React.RefObject<THREE.Group | null>;
  onDragFurniture?: (id: string, position: [number, number, number]) => void;
  onSurfacePlace?: (zone: SurfaceZone, localPos: [number, number, number]) => void;
  onEndDrag: () => void;
}> = ({
  dragTarget,
  furnitureList,
  items,
  interactiveGroupRef,
  onDragFurniture,
  onSurfacePlace,
  onEndDrag,
}) => {
  const { camera, gl } = useThree();
  const furnitureRef = useRef(furnitureList);
  furnitureRef.current = furnitureList;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onDragFurnRef = useRef(onDragFurniture);
  onDragFurnRef.current = onDragFurniture;
  const onSurfaceRef = useRef(onSurfacePlace);
  onSurfaceRef.current = onSurfacePlace;
  const onEndRef = useRef(onEndDrag);
  onEndRef.current = onEndDrag;

  useEffect(() => {
    if (!dragTarget) return;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hitPoint = new THREE.Vector3();

    // Compute exact screen-space grab offset (anchorClient - startClient) once at drag start => 0.00mm jump!
    let screenOffsetX = 0;
    let screenOffsetY = 0;
    const initRect = gl.domElement.getBoundingClientRect();
    if (initRect.width > 0 && initRect.height > 0) {
      let anchorWorld: THREE.Vector3 | null = null;
      if (dragTarget.kind === 'furniture') {
        const furn = furnitureRef.current.find((f) => f.id === dragTarget.id);
        if (furn) {
          const cat = FURNITURE_BY_ID[furn.catalogId];
          anchorWorld = new THREE.Vector3(
            furn.position[0],
            cat?.category === 'wall' ? furn.position[1] - 1.05 : -1.05,
            furn.position[2],
          );
        }
      } else {
        const item = itemsRef.current.find((it) => it.id === dragTarget.id);
        if (item) {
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
          const tf = computeItemWorldTransform(
            item.zone,
            item.position,
            item.rotation,
            w,
            h,
            furnitureRef.current,
            0,
            item.elevation ?? 0,
            item.tilt,
          );
          const anchorY = tf.isWall
            ? tf.position[1] - 1.05
            : item.zone === 'floor'
              ? -1.05
              : tf.position[1] - h / 2 - 1.05;
          anchorWorld = new THREE.Vector3(tf.position[0], anchorY, tf.position[2]);
        }
      }

      if (anchorWorld) {
        anchorWorld.project(camera);
        const anchorClientX = initRect.left + (anchorWorld.x * 0.5 + 0.5) * initRect.width;
        const anchorClientY = initRect.top + (-anchorWorld.y * 0.5 + 0.5) * initRect.height;
        screenOffsetX = anchorClientX - dragTarget.startClientX;
        screenOffsetY = anchorClientY - dragTarget.startClientY;
      }
    }

    let hasMoved = false;

    const updateFromClient = (clientX: number, clientY: number) => {
      if (!hasMoved) {
        if (
          Math.hypot(clientX - dragTarget.startClientX, clientY - dragTarget.startClientY) < 3
        ) {
          return;
        }
        hasMoved = true;
      }

      const rect = gl.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const targetX = clientX + screenOffsetX;
      const targetY = clientY + screenOffsetY;
      ndc.x = ((targetX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((targetY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      if (dragTarget.kind === 'furniture') {
        const furn = furnitureRef.current.find((f) => f.id === dragTarget.id);
        if (!furn || !onDragFurnRef.current) return;
        const cat = FURNITURE_BY_ID[furn.catalogId];
        if (cat?.category === 'wall') {
          const isLeftWall = furn.catalogId === 'furn_shelf' || Math.abs(furn.position[0] + 2.14) < 0.25;
          if (isLeftWall) {
            if (raycaster.ray.intersectPlane(LEFT_WALL_DRAG_PLANE, hitPoint)) {
              onDragFurnRef.current(furn.id, [
                furn.position[0],
                THREE.MathUtils.clamp(hitPoint.y + 1.05, 1.1, 2.55),
                THREE.MathUtils.clamp(hitPoint.z, -1.65, 1.65),
              ]);
            }
          } else if (raycaster.ray.intersectPlane(BACK_WALL_DRAG_PLANE, hitPoint)) {
            onDragFurnRef.current(furn.id, [
              THREE.MathUtils.clamp(hitPoint.x, -1.9, 1.9),
              THREE.MathUtils.clamp(hitPoint.y + 1.05, 1.1, 2.55),
              furn.position[2],
            ]);
          }
        } else if (raycaster.ray.intersectPlane(FLOOR_DRAG_PLANE, hitPoint)) {
          onDragFurnRef.current(furn.id, [
            THREE.MathUtils.clamp(hitPoint.x, -2.12, 2.12),
            0,
            THREE.MathUtils.clamp(hitPoint.z, -2.12, 2.12),
          ]);
        }
        return;
      }

      // Sticker dragging: raycast smoothly across room floor (wall-to-wall, zero air wall!), desk, shelf & upper walls
      if (dragTarget.kind === 'sticker' && interactiveGroupRef.current && onSurfaceRef.current) {
        const hits = raycaster.intersectObjects(interactiveGroupRef.current.children, true);
        const toFloorLocal = (wx: number, wz: number): [number, number, number] => [
          (THREE.MathUtils.clamp(wx, -2.12, 2.12) - 0.35) / 1.15,
          0,
          (THREE.MathUtils.clamp(wz, -2.12, 2.12) - 0.55) / 1.1,
        ];

        for (const h of hits) {
          if (!h.object.visible) continue;
          const p = h.point;
          const localY = p.y + 1.05;
          const hitName = h.object.name || '';

          // Walk up ancestor chain to check if hit belongs to a modular furniture piece
          let cur: THREE.Object3D | null = h.object;
          let hitCatalogId = '';
          let hitFurnId = '';
          while (cur && cur !== interactiveGroupRef.current) {
            if (cur.userData?.catalogId) {
              hitCatalogId = String(cur.userData.catalogId);
              hitFurnId = String(cur.userData.furnitureId || '');
              break;
            }
            cur = cur.parent;
          }

          if (hitCatalogId === 'furn_desk') {
            const desk = furnitureRef.current.find((f) => f.id === hitFurnId || f.catalogId === 'furn_desk');
            if (desk) {
              const dx = p.x - desk.position[0];
              const dz = p.z - desk.position[2];
              const cosR = Math.cos(desk.rotation);
              const sinR = Math.sin(desk.rotation);
              const s = desk.scale || 1;
              const localX = (dx * cosR - dz * sinR) / s;
              const localZ = (dx * sinR + dz * cosR) / s;
              onSurfaceRef.current('desk', [localX / 0.34, 0, localZ / 0.72]);
              return;
            }
          }
          if (hitCatalogId === 'furn_coffee_table') {
            const table = furnitureRef.current.find(
              (f) => f.id === hitFurnId || f.catalogId === 'furn_coffee_table',
            );
            if (table) {
              const dx = p.x - table.position[0];
              const dz = p.z - table.position[2];
              const cosR = Math.cos(table.rotation);
              const sinR = Math.sin(table.rotation);
              const s = table.scale || 1;
              const localX = (dx * cosR - dz * sinR) / s;
              const localZ = (dx * sinR + dz * cosR) / s;
              onSurfaceRef.current('coffee-table', [localX / 0.44, 0, localZ / 0.24]);
              return;
            }
          }
          if (hitCatalogId === 'furn_bed') {
            const bed = furnitureRef.current.find(
              (f) => f.id === hitFurnId || f.catalogId === 'furn_bed',
            );
            if (bed) {
              const dx = p.x - bed.position[0];
              const dz = p.z - bed.position[2];
              const cosR = Math.cos(bed.rotation);
              const sinR = Math.sin(bed.rotation);
              const s = bed.scale || 1;
              const localX = (dx * cosR - dz * sinR) / s;
              const localZ = (dx * sinR + dz * cosR) / s;
              onSurfaceRef.current('bed', [localX / 0.72, 0, localZ / 0.46]);
              return;
            }
          }
          if (hitCatalogId === 'furn_shelf') {
            const shelf = furnitureRef.current.find((f) => f.id === hitFurnId || f.catalogId === 'furn_shelf');
            if (shelf) {
              const dx = p.x - shelf.position[0];
              const dz = p.z - shelf.position[2];
              const cosR = Math.cos(shelf.rotation);
              const sinR = Math.sin(shelf.rotation);
              const s = shelf.scale || 1;
              const localZ = (dx * sinR + dz * cosR) / s;
              onSurfaceRef.current('shelf', [localZ / 0.65, 0, 0]);
              return;
            }
          }
          if (
            hitCatalogId === 'furn_corkboard' ||
            hitName.startsWith('Wall_Back') ||
            hitName.startsWith('Back_Wainscot')
          ) {
            // Only snap vertically onto the back wall when clearly dragged up onto the wall (or corkboard);
            // dragging low near the baseboard slides smoothly along the floor edge instead of jumping!
            if (hitCatalogId === 'furn_corkboard' || localY >= 0.85) {
              onSurfaceRef.current('back-wall', [p.x, localY, 0]);
            } else {
              onSurfaceRef.current('floor', toFloorLocal(p.x, -2.08));
            }
            return;
          }
          if (hitName.startsWith('Wall_Left') || hitName.startsWith('Left_Wainscot')) {
            if (localY >= 0.85) {
              onSurfaceRef.current('left-wall', [p.z, localY, 0]);
            } else {
              onSurfaceRef.current('floor', toFloorLocal(-2.08, p.z));
            }
            return;
          }
          if (hitCatalogId === 'furn_rug' || hitName.startsWith('Floor_Plank') || hitCatalogId) {
            onSurfaceRef.current('floor', toFloorLocal(p.x, p.z));
            return;
          }
        }

        // Seamless floor-plane fallback when pointer sweeps slightly past the front-right diorama edges
        if (raycaster.ray.intersectPlane(FLOOR_DRAG_PLANE, hitPoint)) {
          onSurfaceRef.current('floor', toFloorLocal(hitPoint.x, hitPoint.z));
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      e.preventDefault();
      updateFromClient(e.clientX, e.clientY);
    };
    const onPointerUp = () => {
      onEndRef.current();
    };

    document.body.style.cursor = 'grabbing';
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      document.body.style.cursor = 'auto';
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [dragTarget, camera, gl, interactiveGroupRef]);

  return null;
};

declare global {
  interface Window {
    __lovoryCaptureCanonicalCover?: () => Promise<Blob | null>;
  }
}

/**
 * Silent canonical 45° isometric cover renderer.
 * Regardless of where the owner moved/zoomed the camera (or portrait mobile viewport / first-person mode),
 * renders 1 synchronous frame from the fixed golden 45° camera [5.7, 4.6, 6.1] -> [0, 0.12, 0]
 * with matching theme sky backdrop, then restores the live camera before the browser paints (zero flicker!).
 */
const CanonicalCoverBridge: React.FC<{
  themeId: string;
  isNight: boolean;
}> = ({ themeId, isNight }) => {
  const { gl, scene, camera } = useThree();
  const stateRef = useRef({ themeId, isNight });
  stateRef.current = { themeId, isNight };

  useEffect(() => {
    const capture = (): Promise<Blob | null> => {
      const sourceCanvas = gl.domElement;
      if (!sourceCanvas || sourceCanvas.width < 100 || sourceCanvas.height < 100) {
        return Promise.resolve(null);
      }

      const targetW = 640;
      const targetH = 400;
      const targetRatio = targetW / targetH;
      const srcW = sourceCanvas.width;
      const srcH = sourceCanvas.height;
      const srcRatio = srcW / srcH;

      // Compute center 16:10 crop box inside the live canvas
      let sx = 0;
      let sy = 0;
      let sw = srcW;
      let sh = srcH;
      if (srcRatio > targetRatio) {
        sw = Math.round(srcH * targetRatio);
        sx = Math.round((srcW - sw) / 2);
      } else {
        sh = Math.round(srcW / targetRatio);
        sy = Math.round((srcH - sh) / 2);
      }

      // Compute vertical FOV so the center 16:10 crop ALWAYS matches the exact desktop fov=35° framing,
      // even when the owner is on a narrow portrait phone!
      const baseVerticalTan = Math.tan(THREE.MathUtils.degToRad(35) / 2);
      const effectiveVerticalTan =
        srcRatio < targetRatio ? baseVerticalTan * (targetRatio / srcRatio) : baseVerticalTan;
      const canonicalFov = THREE.MathUtils.radToDeg(2 * Math.atan(effectiveVerticalTan));

      const canonicalCam = new THREE.PerspectiveCamera(canonicalFov, srcRatio, 0.08, 50);
      canonicalCam.position.set(5.7, 4.6, 6.1);
      canonicalCam.lookAt(0, 0.12, 0);
      canonicalCam.updateProjectionMatrix();
      canonicalCam.updateMatrixWorld(true);

      const out = document.createElement('canvas');
      out.width = targetW;
      out.height = targetH;
      const ctx = out.getContext('2d');
      if (!ctx) return Promise.resolve(null);

      // Paint matching soft theme sky backdrop behind transparent WebGL pixels
      const { themeId: tid, isNight: night } = stateRef.current;
      const bgGrad = ctx.createLinearGradient(0, 0, 0, targetH);
      if (night) {
        bgGrad.addColorStop(0, '#0E1532');
        bgGrad.addColorStop(0.55, '#22284E');
        bgGrad.addColorStop(1, '#1A1A32');
      } else if (tid === 'starlight-oshi') {
        bgGrad.addColorStop(0, '#C7BAEE');
        bgGrad.addColorStop(0.55, '#E7D8F5');
        bgGrad.addColorStop(1, '#F3DCE9');
      } else if (tid === 'midnight-study') {
        bgGrad.addColorStop(0, '#1E192D');
        bgGrad.addColorStop(0.55, '#30253E');
        bgGrad.addColorStop(1, '#241B29');
      } else {
        bgGrad.addColorStop(0, '#DFCBB9');
        bgGrad.addColorStop(0.55, '#F4E2CD');
        bgGrad.addColorStop(1, '#E8D3BE');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, targetW, targetH);

      // Synchronous 1-frame canonical render -> grab -> immediately restore live user camera (0ms screen flicker!)
      const prevTarget = gl.getRenderTarget();
      try {
        gl.setRenderTarget(null);
        gl.render(scene, canonicalCam);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, targetW, targetH);
      } finally {
        gl.setRenderTarget(prevTarget);
        gl.render(scene, camera);
      }

      return new Promise((resolve) => {
        out.toBlob(
          (blob) => {
            if (blob && blob.size > 500) {
              resolve(blob);
              return;
            }
            out.toBlob((jpgBlob) => resolve(jpgBlob), 'image/jpeg', 0.84);
          },
          'image/webp',
          0.84,
        );
      });
    };

    window.__lovoryCaptureCanonicalCover = capture;
    return () => {
      if (window.__lovoryCaptureCanonicalCover === capture) {
        delete window.__lovoryCaptureCanonicalCover;
      }
    };
  }, [gl, scene, camera]);

  return null;
};

/**
 * Projects a celebrated item's 3D world position to 2D viewport coordinates so closing the
 * memory card launches starlight motes directly from the card edges onto that exact 3D keepsake!
 */
const CelebrateTargetProjector: React.FC<{
  celebratingItem: { id: string; at: number } | null;
  items: RoomItem[];
  furnitureList: FurnitureInstance[];
  onProjected?: (pos: { x: number; y: number; at: number }) => void;
}> = ({ celebratingItem, items, furnitureList, onProjected }) => {
  const { camera, gl } = useThree();
  const lastAtRef = useRef(0);

  useEffect(() => {
    if (!celebratingItem || celebratingItem.at === lastAtRef.current || !onProjected) return;
    const item = items.find((it) => it.id === celebratingItem.id);
    if (!item) return;
    lastAtRef.current = celebratingItem.at;

    const baseHeight = item.zone === 'shelf' ? 0.68 : item.zone === 'floor' ? 1.05 : 0.86;
    const h = baseHeight * item.scale;
    const ratio = Math.max(0.35, Math.min(2.6, item.aspectRatio || 1));
    const w = h * ratio;
    const tf = computeItemWorldTransform(
      item.zone,
      item.position,
      item.rotation,
      w,
      h,
      furnitureList,
      0,
      item.elevation ?? 0,
      item.tilt,
    );
    // Room group is offset by [0, -1.05, 0]
    const worldVec = new THREE.Vector3(tf.position[0], tf.position[1] - 1.05, tf.position[2]);
    worldVec.project(camera);

    const rect = gl.domElement.getBoundingClientRect();
    const x = rect.left + (worldVec.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-worldVec.y * 0.5 + 0.5) * rect.height;
    onProjected({ x, y, at: celebratingItem.at });
  }, [celebratingItem, items, furnitureList, camera, gl, onProjected]);

  return null;
};

export const RoomScene: React.FC<RoomSceneProps> = ({
  room,
  theme,
  cameraMode,
  lampOn,
  vinylPlaying,
  timeOfDay,
  fairyMode = 'warm',
  sleepMode = false,
  isFinaleWarm = false,
  selectedItemId,
  selectedFurnitureId,
  celebratingItem = null,
  isEditMode,
  autoRotate = false,
  onSelectItem,
  onSelectFurniture,
  onClearSelection,
  onFurnitureInteract,
  onDoorplateClick,
  onSurfacePlace,
  onDragFurniture,
  onDragEnd,
  onOpenVinyl,
  onRoomReady,
  onProjectCelebrateTarget,
}) => {
  const furnitureList = room.furniture ?? DEFAULT_ROOM_FURNITURE;
  const wallLayerMap = useMemo(() => computeWallLayerMap(room.items), [room.items]);
  const joystickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const walkTargetRef = useRef<THREE.Vector2 | null>(null);
  const interactiveGroupRef = useRef<THREE.Group | null>(null);
  const [walkMarker, setWalkMarker] = useState<[number, number] | null>(null);
  const [dragTarget, setDragTarget] = useState<ActiveDragTarget | null>(null);
  const [readyStructureRoomId, setReadyStructureRoomId] = useState<string | null>(null);
  const [visibleItemsRoomId, setVisibleItemsRoomId] = useState<string | null>(null);

  useEffect(() => {
    if (!isEditMode) setDragTarget(null);
  }, [isEditMode, room.id]);

  // Unified selection handle: decoupled from editTab so whichever single object is selected gets [按住拖动] + [设置]
  const activeDragHandle = useMemo(() => {
    if (!isEditMode || cameraMode !== 'global') return null;
    if (selectedFurnitureId) {
      const furn = furnitureList.find((f) => f.id === selectedFurnitureId);
      if (!furn) return null;
      const offsetY = getFurnitureHandleOffsetY(furn.catalogId) * (furn.scale || 1);
      return {
        target: { kind: 'furniture' as const, id: furn.id },
        catalogId: furn.catalogId,
        position: [furn.position[0], furn.position[1] + offsetY, furn.position[2]] as [number, number, number],
      };
    }
    if (selectedItemId) {
      const item = room.items.find((it) => it.id === selectedItemId);
      if (!item) return null;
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
      const tf = computeItemWorldTransform(
        item.zone,
        item.position,
        item.rotation,
        w,
        h,
        furnitureList,
        wallLayerMap.get(item.id) ?? 0,
        item.elevation ?? 0,
        item.tilt,
      );
      return {
        target: { kind: 'sticker' as const, id: item.id },
        catalogId: undefined,
        position: [
          tf.position[0],
          tf.position[1] + (h / 2) * Math.cos(tf.tiltAngle) + 0.28,
          tf.position[2],
        ] as [number, number, number],
      };
    }
    return null;
  }, [isEditMode, cameraMode, selectedFurnitureId, selectedItemId, furnitureList, room.items, wallLayerMap]);

  const handleEndDrag = useCallback(() => {
    setDragTarget(null);
    onDragEnd?.();
  }, [onDragEnd]);

  const structureReady = readyStructureRoomId === room.id;
  const itemsVisible = visibleItemsRoomId === room.id;

  const handleStructureReady = useCallback((id: string) => {
    setReadyStructureRoomId(id);
  }, []);

  // Staged reveal:
  // 1) Room shell + all furniture + doorplate finish loading first
  // 2) Only THEN mount user-uploaded keepsakes (never spoil floating items before the room appears!)
  useEffect(() => {
    if (!structureReady) return;
    const revealTimer = window.setTimeout(() => {
      setVisibleItemsRoomId(room.id);
    }, 120);
    return () => window.clearTimeout(revealTimer);
  }, [structureReady, room.id]);

  // Notify parent (for accurate 3D cover capture) ONLY after room shell + furniture + keepsakes have rendered!
  useEffect(() => {
    if (!structureReady || !itemsVisible || !onRoomReady) return;
    let raf1 = 0;
    let raf2 = 0;
    let settleTimer = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        settleTimer = window.setTimeout(() => {
          onRoomReady(room.id);
        }, 550);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      if (settleTimer) window.clearTimeout(settleTimer);
    };
  }, [structureReady, itemsVisible, room.id, onRoomReady]);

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

  const handleFloorWalkTarget = useCallback((x: number, z: number) => {
    const cx = THREE.MathUtils.clamp(x, -1.72, 1.78);
    const cz = THREE.MathUtils.clamp(z, -1.72, 1.78);
    walkTargetRef.current = new THREE.Vector2(cx, cz);
    setWalkMarker([cx, cz]);
    window.setTimeout(() => {
      setWalkMarker((cur) => (cur && cur[0] === cx && cur[1] === cz ? null : cur));
    }, 900);
  }, []);

  const isNight = timeOfDay === 'night';
  const backdropTheme = useMemo(() => {
    if (isNight) {
      return {
        sky: 'linear-gradient(180deg, #0E1532 0%, #1B244B 44%, #2B2A52 74%, #1A1A32 100%)',
        orbA: 'rgba(118, 146, 255, 0.42)',
        orbB: 'rgba(182, 118, 224, 0.34)',
        orbC: 'rgba(255, 198, 128, 0.24)',
        hillBack: '#21294E',
        hillFront: '#171C38',
      };
    }
    if (theme.id === 'starlight-oshi') {
      return {
        sky: 'linear-gradient(180deg, #C7BAEE 0%, #E2D5F7 42%, #F6DFEA 74%, #E6D6EE 100%)',
        orbA: 'rgba(166, 134, 240, 0.55)',
        orbB: 'rgba(246, 166, 206, 0.52)',
        orbC: 'rgba(160, 210, 255, 0.44)',
        hillBack: '#C9B7E4',
        hillFront: '#B6A2D6',
      };
    }
    if (theme.id === 'midnight-study') {
      return {
        sky: 'linear-gradient(180deg, #1E192D 0%, #2D233D 46%, #3E2D3C 78%, #221A26 100%)',
        orbA: 'rgba(232, 144, 86, 0.42)',
        orbB: 'rgba(148, 102, 182, 0.38)',
        orbC: 'rgba(104, 136, 206, 0.32)',
        hillBack: '#2C2236',
        hillFront: '#1E1726',
      };
    }
    // cream-wood: warm sunset-meadow sky echoing Lovory's open-world grass hill!
    return {
      sky: 'linear-gradient(180deg, #D9C4B4 0%, #F2DEC8 38%, #F9E8D2 66%, #E5CFBA 100%)',
      orbA: 'rgba(242, 168, 116, 0.55)',
      orbB: 'rgba(234, 138, 122, 0.44)',
      orbC: 'rgba(166, 204, 142, 0.46)',
      hillBack: '#D8BFA4',
      hillFront: '#C8AC8E',
    };
  }, [isNight, theme.id]);

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none"
      style={{ background: backdropTheme.sky }}
    >
      {/* 柔和草原远山 + 流光氛围 + 夜晚星空背景（纯 CSS/SVG，0 WebGL 性能开销，清晰可见！） */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {/* Top-left warm sunlit / nebula aura */}
        <div
          className="absolute -left-[8%] -top-[10%] h-[52vmax] w-[52vmax] rounded-full blur-[65px] transition-colors duration-1000"
          style={{
            background: `radial-gradient(circle, ${backdropTheme.orbA} 0%, transparent 68%)`,
            animation: 'lovoryHaloDriftA 16s ease-in-out infinite',
          }}
        />
        {/* Bottom-right soft blush / violet aura */}
        <div
          className="absolute -bottom-[12%] -right-[8%] h-[56vmax] w-[56vmax] rounded-full blur-[70px] transition-colors duration-1000"
          style={{
            background: `radial-gradient(circle, ${backdropTheme.orbB} 0%, transparent 68%)`,
            animation: 'lovoryHaloDriftB 20s ease-in-out infinite',
          }}
        />
        {/* Center-top sunlit halo behind the diorama */}
        <div
          className="absolute left-1/2 top-[16%] h-[38vmax] w-[38vmax] -translate-x-1/2 rounded-full blur-[60px] transition-colors duration-1000"
          style={{
            background: `radial-gradient(circle, ${backdropTheme.orbC} 0%, transparent 70%)`,
            animation: 'lovoryHaloDriftA 24s ease-in-out reverse infinite',
          }}
        />

        {/* Soft distant rolling hills silhouette echoing the Lovory meadow world */}
        <svg
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-[34vh] w-full opacity-55 transition-all duration-1000"
        >
          <path
            d="M0,192 C240,118 460,235 740,168 C1010,104 1240,185 1440,132 L1440,320 L0,320 Z"
            fill={backdropTheme.hillBack}
            fillOpacity="0.65"
          />
          <path
            d="M0,248 C290,188 520,278 840,218 C1120,164 1300,235 1440,196 L1440,320 L0,320 Z"
            fill={backdropTheme.hillFront}
            fillOpacity="0.72"
          />
        </svg>

        {/* Nighttime twinkling starfield + soft moon glow */}
        <div
          className="absolute inset-0 transition-opacity duration-[1200ms]"
          style={{ opacity: isNight ? 1 : 0 }}
        >
          <div
            className="absolute right-[14%] top-[10%] h-20 w-20 rounded-full blur-[18px]"
            style={{ background: 'radial-gradient(circle, rgba(226,238,255,0.65) 0%, transparent 70%)' }}
          />
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                'radial-gradient(2px 2px at 12% 18%, rgba(255,250,234,0.95), transparent), radial-gradient(1.5px 1.5px at 26% 11%, rgba(215,232,255,0.9), transparent), radial-gradient(2.2px 2.2px at 76% 16%, rgba(255,242,208,0.95), transparent), radial-gradient(1.5px 1.5px at 88% 28%, rgba(210,226,255,0.88), transparent), radial-gradient(2px 2px at 9% 46%, rgba(255,244,218,0.85), transparent), radial-gradient(1.6px 1.6px at 92% 52%, rgba(220,236,255,0.85), transparent), radial-gradient(1.8px 1.8px at 62% 9%, rgba(255,248,228,0.9), transparent), radial-gradient(1.5px 1.5px at 42% 14%, rgba(225,238,255,0.85), transparent), radial-gradient(1.8px 1.8px at 18% 72%, rgba(255,240,210,0.72), transparent), radial-gradient(1.6px 1.6px at 84% 74%, rgba(220,234,255,0.75), transparent)',
            }}
          />
        </div>
        <style>{`
          @keyframes lovoryHaloDriftA {
            0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
            50% { transform: translate3d(3%, 4%, 0) scale(1.07); }
          }
          @keyframes lovoryHaloDriftB {
            0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
            50% { transform: translate3d(-4%, -3%, 0) scale(1.06); }
          }
        `}</style>
      </div>

      {/* 晚安模式暗角：把注意力收进屋里的一点灯光 */}
      <div
        className="pointer-events-none absolute inset-0 z-[5] transition-opacity duration-[1200ms] ease-out"
        style={{
          background:
            'radial-gradient(circle at 50% 46%, rgba(8,11,30,0) 34%, rgba(8,11,30,0.52) 100%)',
          opacity: sleepMode ? 1 : 0,
        }}
      />

      <SceneLoadingCurtain isDark={theme.isDark || isNight} structureReady={structureReady} />

      <Canvas
        id="lovory-room-canvas"
        shadows
        dpr={isMobile ? [1, 1.5] : [1, 2]}
        onPointerMissed={() => {
          if (isEditMode && !dragTarget) onClearSelection?.();
        }}
        camera={{
          position: isPortrait ? [8.4, 6.4, 8.9] : [5.7, 4.6, 6.1],
          fov: isPortrait ? 42 : 35,
          near: 0.08,
          far: 50,
        }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: isFinaleWarm
            ? 1.15
            : theme.isDark
              ? 1.02
              : 1.08,
        }}
      >
        <AtmosphereLights
          theme={theme}
          timeOfDay={timeOfDay}
          isFinaleWarm={isFinaleWarm}
          shadowSize={shadowSize}
          sleepMode={sleepMode}
        />

        <group position={[0, -1.05, 0]}>
          {/* Lightweight Modular Blender Architecture Shell + Furniture + ContactShadows inside shared Suspense so shadows NEVER bake blank! */}
          <Suspense fallback={null}>
            <group ref={interactiveGroupRef}>
              <RoomShellModel
                theme={theme}
                isNight={isNight}
                cameraMode={cameraMode}
                isEditMode={isEditMode}
                onClearSelection={onClearSelection}
                onFloorWalkTarget={handleFloorWalkTarget}
                onWindowClick={onFurnitureInteract ? () => onFurnitureInteract('window') : undefined}
              />

              {furnitureList.map((furn) => (
                <ModularFurniturePiece
                  key={furn.id}
                  instance={furn}
                  theme={theme}
                  cameraMode={cameraMode}
                  lampOn={lampOn}
                  vinylPlaying={vinylPlaying}
                  isNight={isNight}
                  fairyMode={fairyMode}
                  isSelected={furn.id === selectedFurnitureId}
                  isEditMode={isEditMode}
                  onSelectFurniture={onSelectFurniture}
                  onStartBodyDrag={(id, cx, cy) =>
                    setDragTarget({ kind: 'furniture', id, startClientX: cx, startClientY: cy })
                  }
                  onFurnitureInteract={onFurnitureInteract}
                  onFloorWalkTarget={handleFloorWalkTarget}
                />
              ))}
            </group>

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

            {/* Generic 3D Wall Doorplate inside Suspense so it NEVER floats without its wall */}
            <RoomDoorplate3D
              name={room.name}
              styleId={room.doorplateStyle || 'wood'}
              canEdit={Boolean(room.isOwner)}
              onClick={room.isOwner ? onDoorplateClick : undefined}
            />

            <RoomStructureReadyBeacon key={room.id} roomId={room.id} onReady={handleStructureReady} />
          </Suspense>

          {/* First-Person 4-Wall & Ceiling Enclosure (Zero void clipping when turning around!) */}
          {cameraMode === 'first-person' && <FirstPersonEnclosure theme={theme} />}

          {/* Subtle footstep ring when clicking floor to walk in First-Person mode */}
          {cameraMode === 'first-person' && walkMarker && (
            <mesh position={[walkMarker[0], 0.025, walkMarker[1]]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.14, 0.20, 28]} />
              <meshBasicMaterial color="#E0836D" transparent opacity={0.78} side={THREE.DoubleSide} />
            </mesh>
          )}

          {/* User Uploaded Keepsakes: strictly mounted AFTER room shell + furniture are ready so visitors NEVER see floating answers first! */}
          {structureReady &&
            itemsVisible &&
            room.items.map((item) => (
              <Sticker3D
                key={item.id}
                item={item}
                furniture={furnitureList}
                wallLayerIndex={wallLayerMap.get(item.id) ?? 0}
                isSelected={item.id === selectedItemId}
                isEditMode={isEditMode}
                celebrateAt={celebratingItem?.id === item.id ? celebratingItem.at : 0}
                onSelect={onSelectItem}
                onStartBodyDrag={
                  cameraMode === 'global'
                    ? (id, cx, cy) =>
                        setDragTarget({ kind: 'sticker', id, startClientX: cx, startClientY: cy })
                    : undefined
                }
              />
            ))}

          {/* Floating 3D "按住拖动" pill (+ "唱片机" button when selecting the vinyl nightstand in Edit Mode!) */}
          {activeDragHandle && (
            <Html
              position={activeDragHandle.position}
              center
              zIndexRange={[18, 0]}
              style={{ pointerEvents: 'auto' }}
            >
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setDragTarget({
                      ...activeDragHandle.target,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                    });
                  }}
                  style={{ touchAction: 'none' }}
                  className={`inline-flex select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-bold shadow-[0_8px_24px_rgba(35,20,14,0.38)] transition ${
                    dragTarget
                      ? 'scale-105 cursor-grabbing border-white bg-[#C45944] text-white ring-4 ring-[#D97B66]/45'
                      : 'cursor-grab border-white/85 bg-[#D97B66] text-white hover:scale-105 hover:bg-[#C96752]'
                  }`}
                >
                  <Move className="h-3.5 w-3.5 shrink-0" />
                  <span>{dragTarget ? '拖动中…' : '按住拖动'}</span>
                </button>

                {!dragTarget && activeDragHandle.catalogId === 'furn_nightstand' && onOpenVinyl && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenVinyl();
                    }}
                    className="inline-flex select-none items-center gap-1 whitespace-nowrap rounded-full border border-[#E7D8C5] bg-[#FFFDF9]/95 px-3 py-2 text-xs font-bold text-[#3A2E28] shadow-[0_8px_20px_rgba(35,20,14,0.25)] backdrop-blur-md transition hover:scale-105 hover:bg-white"
                    title="打开黑胶唱片机选歌"
                  >
                    <Disc3 className="h-3.5 w-3.5 shrink-0 text-[#D97B66]" />
                    <span>唱片机</span>
                  </button>
                )}
              </div>
            </Html>
          )}

          <Sparkles
            count={isFinaleWarm ? 72 : isNight ? 52 : 36}
            scale={[4.2, 2.8, 4.2]}
            position={[0.2, 1.5, 0.2]}
            size={isFinaleWarm ? 3.2 : isNight ? 2.7 : 2.2}
            speed={isFinaleWarm ? 0.34 : isNight ? 0.16 : 0.22}
            opacity={isFinaleWarm ? 0.85 : isNight ? 0.62 : theme.isDark ? 0.65 : 0.45}
            color={isFinaleWarm ? '#FFE099' : isNight ? theme.night.particleColor : theme.particleColor}
          />
        </group>

        <CanonicalCoverBridge themeId={theme.id} isNight={isNight} />

        <CelebrateTargetProjector
          celebratingItem={celebratingItem}
          items={room.items}
          furnitureList={furnitureList}
          onProjected={onProjectCelebrateTarget}
        />

        <DragRaycastController
          dragTarget={dragTarget}
          furnitureList={furnitureList}
          items={room.items}
          interactiveGroupRef={interactiveGroupRef}
          onDragFurniture={onDragFurniture}
          onSurfacePlace={onSurfacePlace}
          onEndDrag={handleEndDrag}
        />

        <RoomCameraRig
          cameraMode={cameraMode}
          isPortrait={isPortrait}
          autoRotate={autoRotate}
          dragLocked={Boolean(dragTarget)}
          joystickRef={joystickRef}
          walkTargetRef={walkTargetRef}
        />
      </Canvas>

      {/* 夜晚暗角：让中心的暖灯和窗光更聚焦 */}
      <div
        className="pointer-events-none absolute inset-0 z-[5] transition-opacity duration-[1400ms] ease-out"
        style={{
          background:
            'radial-gradient(ellipse at 50% 46%, rgba(6,6,20,0) 42%, rgba(6,6,20,0.52) 100%)',
          opacity: isNight ? 1 : 0,
        }}
      />

      {/* Mobile-only translucent walking joystick in First-Person mode */}
      {cameraMode === 'first-person' && isMobile && !isEditMode && (
        <MobileWalkJoystick joystickRef={joystickRef} />
      )}
    </div>
  );
};
