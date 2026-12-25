import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls, PointMaterial, Points } from '@react-three/drei';
import * as THREE from 'three';
import { useTheme } from '../../context/ThemeContext';

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function CoreFallback() {
  return (
    <div className="w-full h-full flex items-center justify-center relative">
      <div className="relative w-48 h-48 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-[var(--border-strong)] opacity-60 animate-spin" style={{ animationDuration: '18s' }} />
        <div className="absolute inset-4 rounded-full border border-dashed border-[var(--accent-border)] animate-spin" style={{ animationDuration: '12s', animationDirection: 'reverse' }} />
        <div className="w-20 h-20 rounded-full bg-[var(--accent)] shadow-[var(--shadow-lg)] flex items-center justify-center text-[var(--accent-ink)] font-mono font-bold text-xl">
          JG
        </div>
      </div>
    </div>
  );
}

// Layered precision core: glowing inner nucleus + faceted crystal shell + wireframe geodesic cage
function NucleusCore({ isDark }) {
  const innerRef = useRef(null);
  const cageRef = useRef(null);
  const pulseRef = useRef(null);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (innerRef.current) {
      innerRef.current.rotation.y += delta * 0.42;
      innerRef.current.rotation.x += delta * 0.22;
    }
    if (cageRef.current) {
      cageRef.current.rotation.y -= delta * 0.18;
      cageRef.current.rotation.z += delta * 0.12;
    }
    if (pulseRef.current) {
      const s = 1 + Math.sin(t * 2.1) * 0.06;
      pulseRef.current.scale.set(s, s, s);
    }
  });

  const wireGeo = useMemo(() => new THREE.IcosahedronGeometry(1.16, 1), []);
  const edgeGeo = useMemo(() => new THREE.EdgesGeometry(wireGeo), [wireGeo]);

  useEffect(() => {
    return () => {
      wireGeo.dispose();
      edgeGeo.dispose();
    };
  }, [wireGeo, edgeGeo]);

  return (
    <Float speed={1.9} rotationIntensity={0.45} floatIntensity={0.8}>
      <group>
        {/* Solid luminous inner nucleus */}
        <mesh ref={pulseRef}>
          <octahedronGeometry args={[0.48, 2]} />
          <meshStandardMaterial
            color={isDark ? '#3ecf8e' : '#0f766e'}
            emissive={isDark ? '#10b981' : '#144533'}
            emissiveIntensity={isDark ? 0.95 : 0.72}
            roughness={0.22}
            metalness={0.4}
          />
        </mesh>

        {/* Faceted emerald obsidian crystal */}
        <mesh ref={innerRef}>
          <icosahedronGeometry args={[0.92, 0]} />
          <meshPhysicalMaterial
            color={isDark ? '#14261f' : '#144533'}
            emissive={isDark ? '#0b2219' : '#0b261c'}
            emissiveIntensity={isDark ? 0.42 : 0.22}
            roughness={0.18}
            metalness={0.82}
            clearcoat={1}
            clearcoatRoughness={0.14}
            flatShading
            transparent
            opacity={0.93}
          />
        </mesh>

        {/* Crisp glass outer envelope */}
        <mesh>
          <icosahedronGeometry args={[1.06, 2]} />
          <meshPhysicalMaterial
            color={isDark ? '#6ee7b7' : '#d1fae5'}
            roughness={0.08}
            metalness={0.1}
            clearcoat={1}
            transparent
            opacity={isDark ? 0.1 : 0.2}
            depthWrite={false}
          />
        </mesh>

        {/* Architectural geodesic wireframe cage */}
        <lineSegments ref={cageRef} geometry={edgeGeo}>
          <lineBasicMaterial
            color={isDark ? '#3ecf8e' : '#0e3325'}
            transparent
            opacity={isDark ? 0.48 : 0.42}
          />
        </lineSegments>
      </group>
    </Float>
  );
}

// Equatorial telemetry dial with 28 precision tick marks
function TelemetryDial({ isDark }) {
  const dialRef = useRef(null);
  const ticks = useMemo(() => Array.from({ length: 28 }, (_, i) => (i / 28) * Math.PI * 2), []);

  useFrame((_state, delta) => {
    if (dialRef.current) {
      dialRef.current.rotation.z -= delta * 0.08;
    }
  });

  return (
    <group ref={dialRef} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
      {/* Fine concentric rings */}
      <mesh>
        <ringGeometry args={[1.66, 1.685, 96]} />
        <meshBasicMaterial
          color={isDark ? '#22c55e' : '#144533'}
          transparent
          opacity={isDark ? 0.28 : 0.22}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh>
        <ringGeometry args={[2.16, 2.175, 96]} />
        <meshBasicMaterial
          color={isDark ? '#9aa7a1' : '#6e7772'}
          transparent
          opacity={isDark ? 0.22 : 0.24}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Precision radial dial ticks */}
      {ticks.map((angle, i) => {
        const isMajor = i % 7 === 0;
        const r = isMajor ? 1.94 : 1.9;
        return (
          <mesh
            key={i}
            position={[Math.cos(angle) * r, Math.sin(angle) * r, 0]}
            rotation={[0, 0, angle]}
          >
            <planeGeometry args={[isMajor ? 0.14 : 0.065, isMajor ? 0.022 : 0.012]} />
            <meshBasicMaterial
              color={isMajor ? (isDark ? '#4ade80' : '#144533') : (isDark ? '#9aa7a1' : '#6e7772')}
              transparent
              opacity={isMajor ? 0.8 : 0.35}
              side={THREE.DoubleSide}
            />
          </mesh>
        );
      })}
    </group>
  );
}

// Single inclined orbital track with glowing ATS satellite node(s)
function OrbitalTrack({ radius, tilt, speed, tube = 0.015, ringColor, nodeColor, nodeOffsets, isDark }) {
  const groupRef = useRef(null);

  useFrame((_state, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.z += delta * speed;
    }
  });

  return (
    <group rotation={tilt}>
      <group ref={groupRef}>
        {/* Main precision track */}
        <mesh>
          <torusGeometry args={[radius, tube, 16, 120]} />
          <meshStandardMaterial
            color={ringColor}
            emissive={ringColor}
            emissiveIntensity={isDark ? 0.48 : 0.12}
            metalness={0.72}
            roughness={0.28}
            transparent
            opacity={0.82}
          />
        </mesh>

        {/* Satellite ATS node markers */}
        {nodeOffsets.map((angle, idx) => {
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          return (
            <group key={idx} position={[x, y, 0]}>
              <mesh>
                <sphereGeometry args={[0.075, 20, 20]} />
                <meshStandardMaterial
                  color={nodeColor}
                  emissive={nodeColor}
                  emissiveIntensity={isDark ? 1.55 : 0.65}
                  roughness={0.2}
                  metalness={0.4}
                />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.105, 0.132, 32]} />
                <meshBasicMaterial
                  color={nodeColor}
                  transparent
                  opacity={isDark ? 0.55 : 0.4}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

// Fixed-size Fibonacci-sphere ambient data particles (zero resize buffer errors)
function OrbitalParticles({ isDark }) {
  const ref = useRef(null);
  const count = 128;

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r = 2.45 + ((i * 23) % 100) / 52;
      const theta = i * 2.39996;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.cos(phi);
      arr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    return arr;
  }, []);

  useFrame((_state, delta) => {
    if (ref.current) {
      ref.current.rotation.y += delta * 0.04;
      ref.current.rotation.x += delta * 0.015;
    }
  });

  return (
    <Points ref={ref} positions={positions} stride={3} frustumCulled={false}>
      <PointMaterial
        transparent
        color={isDark ? '#4ade80' : '#144533'}
        size={0.038}
        sizeAttenuation
        depthWrite={false}
        opacity={isDark ? 0.55 : 0.3}
      />
    </Points>
  );
}

function CoreRig({ isMobile, isDark }) {
  const rigRef = useRef(null);

  useFrame((state) => {
    if (!rigRef.current) return;
    const t = state.clock.getElapsedTime();
    const targetX = (state.pointer.x * Math.PI) / 11 + Math.cos(t * 0.35) * 0.05;
    const targetY = (state.pointer.y * Math.PI) / 11 + Math.sin(t * 0.45) * 0.05;
    rigRef.current.rotation.x = THREE.MathUtils.lerp(rigRef.current.rotation.x, -targetY, 0.05);
    rigRef.current.rotation.y = THREE.MathUtils.lerp(rigRef.current.rotation.y, targetX, 0.05);
  });

  return (
    <group ref={rigRef} scale={isMobile ? 0.68 : 0.65}>
      <hemisphereLight
        args={[isDark ? '#d1fae5' : '#ffffff', isDark ? '#07140c' : '#d6d3c8', isDark ? 0.75 : 1.1]}
      />
      <directionalLight position={[7, 9, 6]} intensity={isDark ? 1.55 : 2.25} color="#ffffff" />
      <pointLight position={[-5, -4, -4]} intensity={isDark ? 2.2 : 1.0} color={isDark ? '#22c55e' : '#0f766e'} />
      <pointLight position={[5, 2, 5]} intensity={isDark ? 1.35 : 0.9} color={isDark ? '#5eead4' : '#c7c4b8'} />

      <NucleusCore isDark={isDark} />
      <TelemetryDial isDark={isDark} />

      {/* 3 tilted gyroscopic rings holding 6 orbiting ATS platform nodes */}
      <OrbitalTrack
        radius={1.58}
        tilt={[Math.PI / 3.4, Math.PI / 7, 0]}
        speed={0.42}
        tube={0.017}
        ringColor={isDark ? '#3ecf8e' : '#144533'}
        nodeColor={isDark ? '#3ecf8e' : '#15803d'}
        nodeOffsets={[0, Math.PI]}
        isDark={isDark}
      />
      <OrbitalTrack
        radius={1.98}
        tilt={[-Math.PI / 3.1, 0.2, Math.PI / 4]}
        speed={-0.29}
        tube={0.013}
        ringColor={isDark ? '#76807b' : '#525b56'}
        nodeColor={isDark ? '#5eead4' : '#0f4c5c'}
        nodeOffsets={[Math.PI / 3, (4 * Math.PI) / 3]}
        isDark={isDark}
      />
      <OrbitalTrack
        radius={2.34}
        tilt={[0.25, Math.PI / 2.7, -Math.PI / 5]}
        speed={0.21}
        tube={0.011}
        ringColor={isDark ? '#3b5c52' : '#0f766e'}
        nodeColor={isDark ? '#d97706' : '#b45309'}
        nodeOffsets={[Math.PI / 6, (7 * Math.PI) / 6]}
        isDark={isDark}
      />

      <OrbitalParticles isDark={isDark} />
    </group>
  );
}

export default function HeroScene() {
  const { isDark } = useTheme();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return (
    <div className="w-full h-full min-h-[280px] sm:min-h-[340px] relative select-none touch-pan-y">
      <WebGLErrorBoundary fallback={<CoreFallback />}>
        <Suspense fallback={<CoreFallback />}>
          <Canvas
            dpr={[1, 2]}
            camera={{ position: [0, 0.35, isMobile ? 7.2 : 6.7], fov: isMobile ? 42 : 35 }}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            className="w-full h-full"
          >
            <OrbitControls
              enableZoom={false}
              enablePan={false}
              autoRotate
              autoRotateSpeed={isMobile ? 1.8 : 1.3}
              rotateSpeed={0.65}
              dampingFactor={0.05}
              enableDamping
            />
            <CoreRig isMobile={isMobile} isDark={isDark} />
          </Canvas>
        </Suspense>
      </WebGLErrorBoundary>
    </div>
  );
}
