import React, { Suspense, useMemo } from 'react';
import { Canvas, ThreeEvent } from '@react-three/fiber';
import {
  ContactShadows,
  OrbitControls,
  RoundedBox,
  Sparkles,
  useGLTF,
} from '@react-three/drei';
import * as THREE from 'three';
import { RoomData, RoomItem, SurfaceZone, ThemeConfig } from '../types/room';
import { Sticker3D } from './Sticker3D';

interface RoomSceneProps {
  room: RoomData;
  theme: ThemeConfig;
  selectedItemId: string | null;
  isEditMode: boolean;
  onSelectItem: (item: RoomItem) => void;
  onSurfacePlace?: (zone: SurfaceZone, localPos: [number, number, number]) => void;
}

/**
 * Optional Blender-exported GLB room loader.
 * Once a Blender .glb asset is exported to /models/*.glb, setting room.customGlbUrl loads it directly.
 */
const CustomBlenderRoom: React.FC<{ url: string }> = ({ url }) => {
  const { scene } = useGLTF(url);
  return <primitive object={scene} />;
};

/**
 * High-craft procedural miniature 3D cutaway room (Diorama aesthetic).
 * Built with exact coordinates synced to Sticker3D surface zones.
 */
const ProceduralDioramaRoom: React.FC<{
  theme: ThemeConfig;
  isEditMode: boolean;
  onSurfacePlace?: (zone: SurfaceZone, localPos: [number, number, number]) => void;
}> = ({ theme, isEditMode, onSurfacePlace }) => {
  const plankOffsets = useMemo(() => [-2.0, -1.2, -0.4, 0.4, 1.2, 2.0], []);

  const handleWallClick = (
    e: ThreeEvent<MouseEvent>,
    zone: SurfaceZone,
  ) => {
    if (!isEditMode || !onSurfacePlace) return;
    e.stopPropagation();
    const p = e.point;
    if (zone === 'back-wall') {
      onSurfacePlace('back-wall', [p.x, p.y, 0]);
    } else if (zone === 'left-wall') {
      onSurfacePlace('left-wall', [p.z, p.y, 0]);
    } else if (zone === 'desk') {
      onSurfacePlace('desk', [(p.x + 1.82) / 0.34, 0, (p.z - 0.95) / 0.72]);
    } else if (zone === 'shelf') {
      onSurfacePlace('shelf', [(p.z + 0.35) / 0.65, 0, 0]);
    } else if (zone === 'floor') {
      onSurfacePlace('floor', [(p.x - 0.35) / 1.15, 0, (p.z - 0.55) / 1.1]);
    }
  };

  return (
    <group>
      {/* === FLOOR & DIORAMA BASE === */}
      <RoundedBox
        args={[5.28, 0.32, 5.28]}
        radius={0.08}
        smoothness={4}
        position={[0, -0.16, 0]}
        receiveShadow
        onClick={(e) => handleWallClick(e, 'floor')}
      >
        <meshStandardMaterial color={theme.floorColor} roughness={0.78} />
      </RoundedBox>

      {/* Subtle wood plank seams on floor */}
      {plankOffsets.map((z) => (
        <mesh key={z} position={[0, 0.002, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[4.8, 0.025]} />
          <meshStandardMaterial color={theme.floorPlankColor} roughness={0.9} transparent opacity={0.45} />
        </mesh>
      ))}

      {/* Diorama outer base plinth */}
      <RoundedBox
        args={[5.42, 0.14, 5.42]}
        radius={0.05}
        smoothness={3}
        position={[0, -0.35, 0]}
      >
        <meshStandardMaterial color={theme.woodDarkColor} roughness={0.82} />
      </RoundedBox>

      {/* === BACK WALL (Z = -2.4 inner face) === */}
      <RoundedBox
        args={[5.28, 3.45, 0.26]}
        radius={0.06}
        smoothness={4}
        position={[0, 1.56, -2.53]}
        castShadow
        receiveShadow
        onClick={(e) => handleWallClick(e, 'back-wall')}
      >
        <meshStandardMaterial color={theme.wallColor} roughness={0.86} />
      </RoundedBox>

      {/* Back wall wainscoting / baseboard */}
      <mesh position={[0, 0.12, -2.39]} receiveShadow>
        <boxGeometry args={[4.95, 0.24, 0.04]} />
        <meshStandardMaterial color={theme.wallAccentColor} roughness={0.75} />
      </mesh>

      {/* === LEFT WALL (X = -2.4 inner face) === */}
      <RoundedBox
        args={[0.26, 3.45, 5.28]}
        radius={0.06}
        smoothness={4}
        position={[-2.53, 1.56, 0]}
        castShadow
        receiveShadow
        onClick={(e) => handleWallClick(e, 'left-wall')}
      >
        <meshStandardMaterial color={theme.wallColor} roughness={0.86} />
      </RoundedBox>

      {/* Left wall baseboard */}
      <mesh position={[-2.39, 0.12, 0]} receiveShadow>
        <boxGeometry args={[0.04, 0.24, 4.95]} />
        <meshStandardMaterial color={theme.wallAccentColor} roughness={0.75} />
      </mesh>

      {/* === CORK / MEMORY DISPLAY BOARD ON BACK WALL === */}
      <group position={[-0.92, 1.98, -2.37]} onClick={(e) => handleWallClick(e, 'back-wall')}>
        {/* Wooden outer frame */}
        <RoundedBox args={[2.12, 1.48, 0.06]} radius={0.03} smoothness={3} castShadow receiveShadow>
          <meshStandardMaterial color={theme.woodColor} roughness={0.7} />
        </RoundedBox>
        {/* Warm cork inner surface */}
        <mesh position={[0, 0, 0.028]} receiveShadow>
          <boxGeometry args={[1.94, 1.3, 0.02]} />
          <meshStandardMaterial color={theme.corkColor} roughness={0.95} />
        </mesh>
        {/* Cute warm fairy-light wire along top of corkboard */}
        {[-0.72, -0.36, 0, 0.36, 0.72].map((bx, i) => (
          <mesh key={bx} position={[bx, 0.62 - Math.abs(i - 2) * 0.025, 0.055]}>
            <sphereGeometry args={[0.032, 12, 12]} />
            <meshStandardMaterial
              color="#FFF6D6"
              emissive={theme.lampColor}
              emissiveIntensity={theme.isDark ? 3.2 : 1.5}
            />
          </mesh>
        ))}
      </group>

      {/* === SUNLIT WINDOW ON BACK-RIGHT WALL === */}
      <group position={[1.22, 1.92, -2.38]}>
        {/* Outer wooden window frame */}
        <RoundedBox args={[1.48, 1.56, 0.09]} radius={0.03} smoothness={3} castShadow>
          <meshStandardMaterial color={theme.woodColor} roughness={0.68} />
        </RoundedBox>
        {/* Sky glow glass */}
        <mesh position={[0, 0, 0.02]}>
          <planeGeometry args={[1.28, 1.36]} />
          <meshStandardMaterial
            color={theme.windowSkyColor}
            emissive={theme.windowSkyColor}
            emissiveIntensity={theme.isDark ? 0.45 : 0.75}
            roughness={0.2}
          />
        </mesh>
        {/* Mullion crossbars */}
        <mesh position={[0, 0, 0.045]}>
          <boxGeometry args={[0.055, 1.38, 0.04]} />
          <meshStandardMaterial color={theme.woodColor} roughness={0.68} />
        </mesh>
        <mesh position={[0, 0.06, 0.045]}>
          <boxGeometry args={[1.3, 0.055, 0.04]} />
          <meshStandardMaterial color={theme.woodColor} roughness={0.68} />
        </mesh>
        {/* Window sill */}
        <RoundedBox args={[1.64, 0.09, 0.22]} radius={0.02} position={[0, -0.8, 0.06]} castShadow receiveShadow>
          <meshStandardMaterial color={theme.woodColor} roughness={0.65} />
        </RoundedBox>
        {/* Tiny decorative succulent pot on windowsill */}
        <group position={[-0.45, -0.68, 0.08]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.08, 0.062, 0.13, 16]} />
            <meshStandardMaterial color="#D98A6C" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.1, 0]} castShadow>
            <dodecahedronGeometry args={[0.085, 1]} />
            <meshStandardMaterial color="#7BA67E" roughness={0.85} />
          </mesh>
        </group>
      </group>

      {/* === FLOATING DISPLAY SHELF ON LEFT WALL (top at y = 1.555) === */}
      <group
        position={[-2.14, 1.52, -0.35]}
        onClick={(e) => handleWallClick(e, 'shelf')}
      >
        <RoundedBox args={[0.52, 0.07, 1.62]} radius={0.02} smoothness={3} castShadow receiveShadow>
          <meshStandardMaterial color={theme.woodColor} roughness={0.66} />
        </RoundedBox>
        {/* Two cute wooden shelf brackets */}
        {[-0.55, 0.55].map((zOff) => (
          <mesh key={zOff} position={[-0.08, -0.1, zOff]} castShadow>
            <boxGeometry args={[0.32, 0.14, 0.045]} />
            <meshStandardMaterial color={theme.woodDarkColor} roughness={0.72} />
          </mesh>
        ))}
        {/* Small stacked hardcover books on shelf */}
        <group position={[0.04, 0.075, -0.58]}>
          <RoundedBox args={[0.24, 0.06, 0.18]} radius={0.01} castShadow>
            <meshStandardMaterial color="#E2A898" roughness={0.8} />
          </RoundedBox>
          <RoundedBox args={[0.22, 0.055, 0.16]} radius={0.01} position={[0, 0.058, 0.01]} rotation={[0, 0.12, 0]} castShadow>
            <meshStandardMaterial color="#9BB6A4" roughness={0.8} />
          </RoundedBox>
        </group>
      </group>

      {/* === COZY WORK / MEMORY DESK (top surface at y = 0.92) === */}
      <group position={[-1.85, 0, 0.88]}>
        {/* Desktop plank */}
        <RoundedBox
          args={[0.96, 0.08, 1.88]}
          radius={0.025}
          smoothness={3}
          position={[0, 0.88, 0]}
          castShadow
          receiveShadow
          onClick={(e) => handleWallClick(e, 'desk')}
        >
          <meshStandardMaterial color={theme.woodColor} roughness={0.62} />
        </RoundedBox>
        {/* Four rounded wooden desk legs */}
        {[
          [-0.38, -0.82],
          [0.38, -0.82],
          [-0.38, 0.82],
          [0.38, 0.82],
        ].map(([lx, lz], idx) => (
          <mesh key={idx} position={[lx, 0.42, lz]} castShadow receiveShadow>
            <cylinderGeometry args={[0.036, 0.028, 0.84, 14]} />
            <meshStandardMaterial color={theme.woodDarkColor} roughness={0.72} />
          </mesh>
        ))}
        {/* Cute desk drawer box */}
        <RoundedBox args={[0.78, 0.22, 0.56]} radius={0.02} position={[0.02, 0.72, 0.56]} castShadow receiveShadow>
          <meshStandardMaterial color={theme.wallAccentColor} roughness={0.75} />
        </RoundedBox>
        {/* Brass drawer knob */}
        <mesh position={[0.42, 0.72, 0.56]}>
          <sphereGeometry args={[0.03, 12, 12]} />
          <meshStandardMaterial color="#D9A760" metalness={0.5} roughness={0.35} />
        </mesh>

        {/* === VINTAGE GLOWING MUSHROOM TABLE LAMP === */}
        <group position={[-0.22, 0.92, -0.68]}>
          {/* Base */}
          <mesh position={[0, 0.08, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.11, 0.16, 20]} />
            <meshStandardMaterial color="#F2E4D4" roughness={0.45} />
          </mesh>
          {/* Brass stem */}
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.18, 12]} />
            <meshStandardMaterial color="#D9A760" metalness={0.45} roughness={0.35} />
          </mesh>
          {/* Glowing dome lampshade */}
          <mesh position={[0, 0.34, 0]} castShadow>
            <sphereGeometry args={[0.19, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial
              color="#FFF2DC"
              emissive={theme.lampColor}
              emissiveIntensity={theme.isDark ? 1.8 : 0.75}
              roughness={0.35}
            />
          </mesh>
          {/* Warm point light radiating onto desk stickers */}
          <pointLight
            position={[0.14, 0.26, 0.14]}
            color={theme.lampColor}
            intensity={theme.lampIntensity}
            distance={4.8}
            decay={1.8}
          />
        </group>

        {/* Cozy round wooden stool tucked slightly under desk */}
        <group position={[0.78, 0, 0.15]}>
          <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.25, 0.25, 0.06, 24]} />
            <meshStandardMaterial color={theme.pillowColor} roughness={0.85} />
          </mesh>
          {[0, 1, 2, 3].map((i) => {
            const a = (i * Math.PI) / 2 + Math.PI / 4;
            return (
              <mesh
                key={i}
                position={[Math.cos(a) * 0.14, 0.24, Math.sin(a) * 0.14]}
                castShadow
              >
                <cylinderGeometry args={[0.024, 0.02, 0.48, 10]} />
                <meshStandardMaterial color={theme.woodDarkColor} roughness={0.75} />
              </mesh>
            );
          })}
        </group>
      </group>

      {/* === COZY DAYBED / WINDOW SOFA (back-right corner) === */}
      <group position={[1.18, 0, -1.52]}>
        {/* Wooden bed base */}
        <RoundedBox args={[1.92, 0.28, 1.18]} radius={0.05} smoothness={3} position={[0, 0.24, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={theme.bedFrameColor} roughness={0.72} />
        </RoundedBox>
        {/* Legs */}
        {[
          [-0.84, -0.48],
          [0.84, -0.48],
          [-0.84, 0.48],
          [0.84, 0.48],
        ].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.08, z]} castShadow>
            <cylinderGeometry args={[0.04, 0.03, 0.16, 12]} />
            <meshStandardMaterial color={theme.woodDarkColor} roughness={0.75} />
          </mesh>
        ))}
        {/* Soft plush mattress */}
        <RoundedBox args={[1.82, 0.24, 1.08]} radius={0.09} smoothness={4} position={[0, 0.46, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={theme.bedSheetColor} roughness={0.92} />
        </RoundedBox>
        {/* Cozy folded blanket throw */}
        <RoundedBox args={[0.85, 0.26, 1.12]} radius={0.08} smoothness={4} position={[0.42, 0.47, 0.01]} castShadow receiveShadow>
          <meshStandardMaterial color={theme.pillowColor} roughness={0.92} />
        </RoundedBox>
        {/* Two plush pillows */}
        <RoundedBox
          args={[0.52, 0.22, 0.36]}
          radius={0.09}
          smoothness={4}
          position={[-0.56, 0.65, -0.22]}
          rotation={[0.22, 0.1, 0]}
          castShadow
        >
          <meshStandardMaterial color={theme.pillowColor} roughness={0.92} />
        </RoundedBox>
        <RoundedBox
          args={[0.42, 0.18, 0.3]}
          radius={0.08}
          smoothness={4}
          position={[-0.14, 0.63, -0.28]}
          rotation={[0.28, -0.15, 0]}
          castShadow
        >
          <meshStandardMaterial color={theme.rugColor} roughness={0.92} />
        </RoundedBox>
      </group>

      {/* === WOVEN ROUND RUG (center floor) === */}
      <group position={[0.38, 0.012, 0.58]} onClick={(e) => handleWallClick(e, 'floor')}>
        <mesh receiveShadow>
          <cylinderGeometry args={[1.18, 1.2, 0.024, 48]} />
          <meshStandardMaterial color={theme.rugRimColor} roughness={0.96} />
        </mesh>
        <mesh position={[0, 0.004, 0]} receiveShadow>
          <cylinderGeometry args={[1.02, 1.02, 0.022, 48]} />
          <meshStandardMaterial color={theme.rugColor} roughness={0.96} />
        </mesh>
      </group>

      {/* === POTTED FLOOR PLANT (front-right corner) === */}
      <group position={[1.92, 0, 1.62]}>
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.18, 0.44, 20]} />
          <meshStandardMaterial color="#D68C6B" roughness={0.82} />
        </mesh>
        <mesh position={[0, 0.42, 0]}>
          <cylinderGeometry args={[0.21, 0.21, 0.04, 20]} />
          <meshStandardMaterial color="#5E4536" roughness={0.95} />
        </mesh>
        {[
          [0, 0.68, 0, 0.24],
          [-0.14, 0.56, 0.1, 0.17],
          [0.14, 0.6, -0.08, 0.18],
          [0.08, 0.84, 0.06, 0.15],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} castShadow>
            <dodecahedronGeometry args={[r, 1]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#76A57B' : '#8DB88A'} roughness={0.85} />
          </mesh>
        ))}
      </group>
    </group>
  );
};

export const RoomScene: React.FC<RoomSceneProps> = ({
  room,
  theme,
  selectedItemId,
  isEditMode,
  onSelectItem,
  onSurfacePlace,
}) => {
  return (
    <div
      className="relative h-full w-full select-none"
      style={{ background: theme.bgGradient }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [5.4, 4.4, 5.8], fov: 36, near: 0.1, far: 50 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.06 }}
      >
        {/* Soft atmospheric lighting */}
        <ambientLight intensity={theme.ambientIntensity} color={theme.ambientColor} />
        <hemisphereLight args={[theme.ambientColor, theme.floorColor, 0.45]} />

        {/* Warm afternoon sun / moonlight directional shadow caster */}
        <directionalLight
          position={[6.5, 9.2, 5.2]}
          intensity={theme.sunIntensity}
          color={theme.sunColor}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-near={1}
          shadow-camera-far={24}
          shadow-camera-left={-5}
          shadow-camera-right={5}
          shadow-camera-top={5}
          shadow-camera-bottom={-5}
          shadow-bias={-0.0005}
        />

        {/* Subtle warm fill light from window side */}
        <pointLight
          position={[1.3, 2.0, -1.6]}
          color={theme.windowSkyColor}
          intensity={theme.isDark ? 0.5 : 1.1}
          distance={6}
        />

        <group position={[0, -1.05, 0]}>
          <Suspense fallback={null}>
            {room.customGlbUrl ? (
              <CustomBlenderRoom url={room.customGlbUrl} />
            ) : (
              <ProceduralDioramaRoom
                theme={theme}
                isEditMode={isEditMode}
                onSurfacePlace={onSurfacePlace}
              />
            )}
          </Suspense>

          {/* All user 2D stickers & acrylic standees inside the room */}
          {room.items.map((item) => (
            <Sticker3D
              key={item.id}
              item={item}
              isSelected={item.id === selectedItemId}
              isEditMode={isEditMode}
              onSelect={onSelectItem}
            />
          ))}

          {/* Floating warm sunlit dust motes for emotional atmosphere */}
          <Sparkles
            count={34}
            scale={[4.2, 2.8, 4.2]}
            position={[0.2, 1.5, 0.2]}
            size={2.2}
            speed={0.25}
            opacity={theme.isDark ? 0.65 : 0.45}
            color={theme.particleColor}
          />

          <ContactShadows
            position={[0, -0.43, 0]}
            opacity={theme.isDark ? 0.55 : 0.28}
            scale={11}
            blur={2.4}
            far={4}
            color={theme.isDark ? '#0A070C' : '#6A4D38'}
          />
        </group>

        {/* Smooth desktop left-drag + mobile single-finger orbit & pinch-zoom */}
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.07}
          enablePan={false}
          minDistance={3.6}
          maxDistance={10.8}
          minPolarAngle={Math.PI / 6}
          maxPolarAngle={Math.PI / 2 - 0.08}
          minAzimuthAngle={-0.12}
          maxAzimuthAngle={Math.PI / 2 + 0.12}
          target={[0, 0.15, 0]}
        />
      </Canvas>
    </div>
  );
};
