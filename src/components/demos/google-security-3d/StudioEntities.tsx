import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Float, Line, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import type { StudioTexturePack } from './proceduralTextures'

/* ============================================================================
   1. ARTICULATED SEATED HUMAN BUILDER (Stylized Industrial-Design Character)
   Replaces primitive pills with articulated legs, tailored torso/shoulders,
   sculpted neck/head, hair or hoodie cowl, glasses/visor, and bent arms typing
============================================================================ */

function SeatedHumanFigure({
  variant,
  paused,
}: {
  variant: 'employee' | 'hacker' | 'developer'
  paused: boolean
}) {
  const headRef = useRef<THREE.Group | null>(null)
  const leftHandRef = useRef<THREE.Mesh | null>(null)
  const rightHandRef = useRef<THREE.Mesh | null>(null)

  const jacketColor =
    variant === 'employee' ? '#0f766e' : variant === 'developer' ? '#1d4ed8' : '#18181b'
  const accentColor =
    variant === 'employee' ? '#5eead4' : variant === 'developer' ? '#38bdf8' : '#ef4444'
  const pantsColor = variant === 'hacker' ? '#0f172a' : '#1e293b'
  const skinColor = variant === 'hacker' ? '#334155' : '#e2c4a8'

  useFrame(({ clock }) => {
    if (paused) return
    const t = clock.getElapsedTime()
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(t * 1.1 + (variant === 'hacker' ? 2 : 0)) * 0.08
      headRef.current.rotation.x = 0.08 + Math.sin(t * 1.8) * 0.03
    }
    if (leftHandRef.current && rightHandRef.current) {
      leftHandRef.current.position.y = 0.565 + Math.sin(t * 12) * 0.008
      rightHandRef.current.position.y = 0.565 + Math.cos(t * 13.5) * 0.008
    }
  })

  return (
    <group position={[-0.36, 0, 0]}>
      {/* Ergonomic Chair (Seat + Curved Backrest + Base + 4 Angled Legs) */}
      <group position={[-0.04, 0, 0]}>
        <RoundedBox args={[0.38, 0.055, 0.38]} radius={0.025} position={[0, 0.36, 0]} castShadow>
          <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.2} />
        </RoundedBox>
        {/* Backrest spine + cushioned pad */}
        <mesh position={[-0.19, 0.55, 0]} rotation={[0, 0, 0.14]} castShadow>
          <boxGeometry args={[0.045, 0.36, 0.07]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
        </mesh>
        <RoundedBox
          args={[0.055, 0.32, 0.34]}
          radius={0.025}
          position={[-0.18, 0.62, 0]}
          rotation={[0, 0, 0.14]}
          castShadow
        >
          <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.25} />
        </RoundedBox>
        {/* Central pneumatic cylinder + 4 star feet */}
        <mesh position={[0, 0.19, 0]}>
          <cylinderGeometry args={[0.03, 0.035, 0.34, 14]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
        </mesh>
        {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((ang, i) => (
          <mesh key={i} position={[Math.cos(ang) * 0.13, 0.03, Math.sin(ang) * 0.13]} rotation={[0, -ang, 0.12]}>
            <boxGeometry args={[0.26, 0.028, 0.032]} />
            <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.25} />
          </mesh>
        ))}
      </group>

      {/* Seated Hips & Articulated Legs (Thighs + Lower Legs + Shoes) */}
      <RoundedBox args={[0.24, 0.11, 0.32]} radius={0.04} position={[0, 0.42, 0]} castShadow>
        <meshStandardMaterial color={pantsColor} roughness={0.7} />
      </RoundedBox>
      {[-0.085, 0.085].map((zOff, i) => (
        <group key={i} position={[0, 0, zOff]}>
          {/* Thigh */}
          <mesh position={[0.16, 0.42, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <capsuleGeometry args={[0.055, 0.22, 8, 12]} />
            <meshStandardMaterial color={pantsColor} roughness={0.72} />
          </mesh>
          {/* Calf */}
          <mesh position={[0.28, 0.22, 0]} rotation={[0, 0, -0.08]} castShadow>
            <capsuleGeometry args={[0.046, 0.26, 8, 12]} />
            <meshStandardMaterial color={pantsColor} roughness={0.72} />
          </mesh>
          {/* Shoe */}
          <RoundedBox args={[0.15, 0.06, 0.08]} radius={0.025} position={[0.33, 0.04, 0]}>
            <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.3} />
          </RoundedBox>
        </group>
      ))}

      {/* Sculpted Tailored Torso / Jacket / Hoodie */}
      <group position={[-0.02, 0.68, 0]} rotation={[0, 0, variant === 'hacker' ? -0.18 : -0.07]}>
        <RoundedBox args={[0.22, 0.4, 0.34]} radius={0.07} castShadow>
          <meshStandardMaterial color={jacketColor} roughness={0.55} metalness={0.12} />
        </RoundedBox>
        {/* Collar / Shirt V-neck detail */}
        <mesh position={[0.08, 0.16, 0]}>
          <boxGeometry args={[0.08, 0.1, 0.14]} />
          <meshStandardMaterial color={accentColor} roughness={0.4} emissive={accentColor} emissiveIntensity={variant === 'hacker' ? 0.45 : 0.15} />
        </mesh>
        {/* Shoulder caps */}
        {[-0.175, 0.175].map((zOff, idx) => (
          <mesh key={idx} position={[0, 0.13, zOff]} castShadow>
            <sphereGeometry args={[0.072, 14, 14]} />
            <meshStandardMaterial color={jacketColor} roughness={0.55} />
          </mesh>
        ))}

        {/* Neck + Articulated Head */}
        <mesh position={[0.01, 0.23, 0]}>
          <cylinderGeometry args={[0.052, 0.06, 0.08, 12]} />
          <meshStandardMaterial color={skinColor} roughness={0.5} />
        </mesh>
        <group ref={headRef} position={[0.02, 0.35, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.118, 22, 22]} />
            <meshStandardMaterial color={skinColor} roughness={0.42} />
          </mesh>
          {variant === 'hacker' ? (
            <>
              {/* Draped Dark Hoodie Cowl */}
              <mesh position={[-0.025, 0.02, 0]} castShadow>
                <sphereGeometry args={[0.138, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.68]} />
                <meshStandardMaterial color="#111116" roughness={0.78} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0.02, -0.01, 0]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[0.12, 0.024, 10, 24]} />
                <meshStandardMaterial color="#18181b" roughness={0.75} />
              </mesh>
              {/* Glowing Crimson AR Cyber Visor */}
              <RoundedBox args={[0.05, 0.044, 0.17]} radius={0.015} position={[0.095, 0.01, 0]}>
                <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={2.2} roughness={0.1} metalness={0.8} />
              </RoundedBox>
            </>
          ) : (
            <>
              {/* Styled Hair Cap */}
              <mesh position={[-0.015, 0.032, 0]} castShadow>
                <sphereGeometry args={[0.124, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
                <meshStandardMaterial color={variant === 'employee' ? '#1e293b' : '#312e81'} roughness={0.65} />
              </mesh>
              {/* Sleek Modern Glasses Frame */}
              <group position={[0.105, 0.01, 0]}>
                <mesh position={[0, 0, -0.042]}>
                  <boxGeometry args={[0.018, 0.036, 0.052]} />
                  <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.2} />
                </mesh>
                <mesh position={[0, 0, 0.042]}>
                  <boxGeometry args={[0.018, 0.036, 0.052]} />
                  <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.2} />
                </mesh>
                <mesh>
                  <boxGeometry args={[0.016, 0.01, 0.04]} />
                  <meshStandardMaterial color="#64748b" metalness={0.9} roughness={0.2} />
                </mesh>
              </group>
            </>
          )}
        </group>
      </group>

      {/* Bent Upper Arms + Forearms Reaching Keyboard */}
      {[-0.175, 0.175].map((zOff, idx) => (
        <group key={idx}>
          {/* Upper arm */}
          <mesh position={[0.07, 0.68, zOff]} rotation={[0, 0, 0.42]} castShadow>
            <capsuleGeometry args={[0.042, 0.2, 8, 12]} />
            <meshStandardMaterial color={jacketColor} roughness={0.55} />
          </mesh>
          {/* Forearm resting forward onto desk */}
          <mesh position={[0.24, 0.57, zOff * 0.65]} rotation={[0, zOff > 0 ? 0.25 : -0.25, Math.PI / 2]} castShadow>
            <capsuleGeometry args={[0.036, 0.22, 8, 12]} />
            <meshStandardMaterial color={jacketColor} roughness={0.55} />
          </mesh>
        </group>
      ))}
      {/* Animated Hands Typing */}
      <mesh ref={leftHandRef} position={[0.37, 0.565, -0.095]}>
        <sphereGeometry args={[0.034, 12, 12]} />
        <meshStandardMaterial color={skinColor} roughness={0.45} />
      </mesh>
      <mesh ref={rightHandRef} position={[0.37, 0.565, 0.095]}>
        <sphereGeometry args={[0.034, 12, 12]} />
        <meshStandardMaterial color={skinColor} roughness={0.45} />
      </mesh>
    </group>
  )
}

/* ============================================================================
   2. CAFE EMPLOYEE WORKSTATION (Bistro Table + Steaming Mug + Unibody Laptop + USB-C Titan Key)
============================================================================ */

export function CafeEmployeeWorkstation({
  position,
  textures,
  paused,
  highlight,
}: {
  position: [number, number, number]
  textures: StudioTexturePack
  paused: boolean
  highlight: boolean
}) {
  const titanLedRef = useRef<THREE.MeshStandardMaterial | null>(null)
  const steamRef = useRef<THREE.Group | null>(null)
  const shieldRef = useRef<THREE.Mesh | null>(null)

  useFrame(({ clock }) => {
    if (paused) return
    const t = clock.getElapsedTime()
    if (titanLedRef.current) {
      titanLedRef.current.emissiveIntensity = 1.2 + Math.sin(t * 5) * 0.7
    }
    if (steamRef.current) {
      steamRef.current.position.y = 0.66 + (t * 0.14) % 0.16
      steamRef.current.rotation.y = t * 1.4
    }
    if (shieldRef.current) {
      shieldRef.current.rotation.y = t * 1.2
    }
  })

  return (
    <group position={position}>
      {/* Subtle architectural zone platform pad */}
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <cylinderGeometry args={[0.98, 1.04, 0.05, 36]} />
        <meshStandardMaterial color="#0b2229" metalness={0.45} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.94, 0.99, 48]} />
        <meshStandardMaterial
          color="#10b981"
          emissive="#10b981"
          emissiveIntensity={highlight ? 1.4 : 0.45}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Seated Articulated Employee */}
      <SeatedHumanFigure variant="employee" paused={paused} />

      {/* Warm Walnut Cafe Bistro Table */}
      <group position={[0.26, 0, 0]}>
        {/* Round wooden tabletop */}
        <mesh position={[0, 0.51, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.46, 0.45, 0.045, 32]} />
          <meshStandardMaterial color="#6b442a" roughness={0.42} metalness={0.08} />
        </mesh>
        {/* Brushed chrome central pedestal & weighted base */}
        <mesh position={[0, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.036, 0.042, 0.48, 18]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.025, 0]}>
          <cylinderGeometry args={[0.22, 0.26, 0.04, 24]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
        </mesh>

        {/* Machined Aluminum Unibody Laptop */}
        <group position={[-0.04, 0.54, 0]}>
          {/* Aluminum Base Deck */}
          <RoundedBox args={[0.34, 0.022, 0.44]} radius={0.008} castShadow>
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.2} />
          </RoundedBox>
          {/* Dark Recessed Keyboard Well + Trackpad */}
          <mesh position={[-0.02, 0.012, 0]}>
            <boxGeometry args={[0.17, 0.004, 0.34]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} />
          </mesh>
          <mesh position={[0.1, 0.012, 0]}>
            <boxGeometry args={[0.08, 0.003, 0.14]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.25} />
          </mesh>
          {/* Thin-Bezel Open Screen Lid */}
          <group position={[0.16, 0.01, 0]} rotation={[0, 0, -0.22]}>
            <RoundedBox args={[0.016, 0.31, 0.44]} radius={0.006} position={[0, 0.155, 0]} castShadow>
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
            </RoundedBox>
            {/* Glowing Live BeyondCorp Verified UI Display */}
            <mesh position={[-0.01, 0.155, 0]} rotation={[0, -Math.PI / 2, 0]}>
              <planeGeometry args={[0.41, 0.275]} />
              <meshStandardMaterial
                map={textures.employeeScreen}
                emissive="#10b981"
                emissiveMap={textures.employeeScreen}
                emissiveIntensity={0.75}
                roughness={0.12}
              />
            </mesh>
          </group>

          {/* Physical USB-C Titan Hardware Security Key plugged into right laptop edge */}
          <group position={[0.06, 0.0, 0.26]}>
            <mesh position={[0, 0, -0.035]}>
              <boxGeometry args={[0.032, 0.014, 0.03]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.15} />
            </mesh>
            <RoundedBox args={[0.056, 0.022, 0.09]} radius={0.007} position={[0, 0, 0.02]}>
              <meshStandardMaterial color="#f8fafc" roughness={0.25} metalness={0.15} />
            </RoundedBox>
            {/* Pulsing Gold/Cyan Capacitive Touch Ring on Titan Key */}
            <mesh position={[0, 0.012, 0.025]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.012, 0.021, 18]} />
              <meshStandardMaterial
                ref={titanLedRef}
                color="#38bdf8"
                emissive="#38bdf8"
                emissiveIntensity={1.6}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        </group>

        {/* Porcelain Coffee Cup + Saucer + Rising Steam */}
        <group position={[-0.1, 0.54, 0.31]}>
          <mesh position={[0, 0.006, 0]}>
            <cylinderGeometry args={[0.075, 0.06, 0.012, 20]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.15} metalness={0.05} />
          </mesh>
          <mesh position={[0, 0.05, 0]} castShadow>
            <cylinderGeometry args={[0.048, 0.038, 0.085, 20]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.15} metalness={0.05} />
          </mesh>
          <mesh position={[0, 0.088, 0]}>
            <cylinderGeometry args={[0.042, 0.042, 0.008, 18]} />
            <meshStandardMaterial color="#3b1d0a" roughness={0.12} />
          </mesh>
          <group ref={steamRef} position={[0, 0.13, 0]}>
            <mesh position={[0.01, 0, 0]}>
              <torusGeometry args={[0.018, 0.004, 6, 12]} />
              <meshStandardMaterial color="#e2e8f0" transparent opacity={0.35} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Floating FIDO2 / Device Certificate Holographic Emblem */}
      <Float speed={2.2} floatIntensity={0.22}>
        <mesh ref={shieldRef} position={[0.25, 1.24, -0.35]}>
          <octahedronGeometry args={[0.095, 0]} />
          <meshStandardMaterial
            color="#34d399"
            emissive="#10b981"
            emissiveIntensity={highlight ? 1.5 : 0.7}
            wireframe
          />
        </mesh>
      </Float>
    </group>
  )
}

/* ============================================================================
   3. HACKER ATTACK WORKSTATION (Dual Curved Monitors + RGB Tower + Hooded Attacker)
============================================================================ */

export function HackerAttackStation({
  position,
  textures,
  paused,
  highlight,
}: {
  position: [number, number, number]
  textures: StudioTexturePack
  paused: boolean
  highlight: boolean
}) {
  const fanRef = useRef<THREE.Mesh | null>(null)
  const botnetRef = useRef<THREE.Group | null>(null)

  useFrame(({ clock }, d) => {
    if (paused) return
    if (fanRef.current) fanRef.current.rotation.x += d * 8.5
    if (botnetRef.current) {
      botnetRef.current.rotation.y = clock.getElapsedTime() * 1.4
    }
  })

  return (
    <group position={position}>
      {/* Crimson Threat Zone Pad */}
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <cylinderGeometry args={[0.98, 1.04, 0.05, 36]} />
        <meshStandardMaterial color="#2a0a10" metalness={0.45} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.94, 0.99, 48]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive="#ef4444"
          emissiveIntensity={highlight ? 1.6 : 0.55}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Seated Hooded Attacker */}
      <SeatedHumanFigure variant="hacker" paused={paused} />

      {/* Industrial Carbon Cyber-Attack Desk */}
      <group position={[0.26, 0, 0]}>
        <RoundedBox args={[0.58, 0.042, 0.98]} radius={0.015} position={[0, 0.51, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#18181b" roughness={0.35} metalness={0.65} />
        </RoundedBox>
        {/* Glowing Crimson Desk Edge Strip */}
        <mesh position={[-0.292, 0.51, 0]}>
          <boxGeometry args={[0.008, 0.018, 0.94]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.5} />
        </mesh>
        {/* Steel Z-Frame Legs */}
        {[-0.42, 0.42].map((zOff, i) => (
          <group key={i} position={[0, 0, zOff]}>
            <mesh position={[0, 0.25, 0]}>
              <boxGeometry args={[0.045, 0.5, 0.045]} />
              <meshStandardMaterial color="#27272a" metalness={0.85} roughness={0.25} />
            </mesh>
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[0.52, 0.035, 0.055]} />
              <meshStandardMaterial color="#27272a" metalness={0.85} roughness={0.25} />
            </mesh>
          </group>
        ))}

        {/* Red-Backlit Mechanical Keyboard */}
        <RoundedBox args={[0.14, 0.022, 0.34]} radius={0.006} position={[-0.1, 0.542, 0]}>
          <meshStandardMaterial color="#09090b" roughness={0.4} metalness={0.5} />
        </RoundedBox>
        <mesh position={[-0.1, 0.554, 0]}>
          <boxGeometry args={[0.11, 0.004, 0.3]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.95} />
        </mesh>

        {/* Dual Angled Ultrawide Monitors */}
        {[
          { z: -0.22, rotY: 0.24 },
          { z: 0.22, rotY: -0.24 },
        ].map((m, idx) => (
          <group key={idx} position={[0.16, 0.78, m.z]} rotation={[0, m.rotY, 0]}>
            {/* Monitor Stand */}
            <mesh position={[0.04, -0.15, 0]}>
              <boxGeometry args={[0.03, 0.22, 0.045]} />
              <meshStandardMaterial color="#3f3f46" metalness={0.85} roughness={0.25} />
            </mesh>
            {/* Bezel Frame */}
            <RoundedBox args={[0.028, 0.32, 0.44]} radius={0.01} castShadow>
              <meshStandardMaterial color="#18181b" metalness={0.75} roughness={0.25} />
            </RoundedBox>
            {/* Live Red Kali / DDoS Console Screen */}
            <mesh position={[-0.016, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
              <planeGeometry args={[0.405, 0.285]} />
              <meshStandardMaterial
                map={textures.hackerScreen}
                emissive="#ef4444"
                emissiveMap={textures.hackerScreen}
                emissiveIntensity={0.85}
                roughness={0.14}
              />
            </mesh>
          </group>
        ))}

        {/* Under-Desk ATX Liquid-Cooled Tower with Spinning Red Fan */}
        <group position={[0.08, 0.23, 0.32]}>
          <RoundedBox args={[0.36, 0.42, 0.18]} radius={0.014} castShadow>
            <meshStandardMaterial color="#0f172a" metalness={0.78} roughness={0.28} />
          </RoundedBox>
          <mesh ref={fanRef} position={[0.184, 0.06, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.065, 0.065, 0.01, 6]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.6} wireframe />
          </mesh>
        </group>
      </group>

      {/* Orbiting Botnet Zombie Nodes */}
      <group ref={botnetRef} position={[0.15, 1.32, 0]}>
        {[0, 2.1, 4.2].map((ang, i) => (
          <mesh key={i} position={[Math.cos(ang) * 0.42, Math.sin(ang * 2) * 0.06, Math.sin(ang) * 0.42]}>
            <octahedronGeometry args={[0.055, 0]} />
            <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={1.8} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/* ============================================================================
   4. ARCHITECTURAL GFE + BEYONDCORP EDGE SECURITY PORTAL
============================================================================ */

export function EdgeSecurityPortal({
  active,
  attackHighlight,
  paused,
}: {
  active: boolean
  attackHighlight: boolean
  paused: boolean
}) {
  const scannerRef = useRef<THREE.Mesh | null>(null)
  const rippleRef = useRef<THREE.Mesh | null>(null)
  const radarRef = useRef<THREE.Group | null>(null)

  useFrame(({ clock }, d) => {
    if (paused) return
    const t = clock.getElapsedTime()
    if (scannerRef.current) {
      scannerRef.current.rotation.z += d * (attackHighlight ? 1.5 : 0.55)
    }
    if (rippleRef.current) {
      const cycle = (t * 1.45) % 1
      const s = 0.25 + cycle * 1.1
      rippleRef.current.scale.set(s, s, 1)
      const mat = rippleRef.current.material as THREE.MeshStandardMaterial
      mat.opacity = (1 - cycle) * (attackHighlight ? 0.85 : 0.35)
    }
    if (radarRef.current) {
      radarRef.current.rotation.y = Math.sin(t * 1.3) * 0.55
    }
  })

  return (
    <group position={[-2.9, 0, 0.2]}>
      {/* Ground concrete/steel security threshold */}
      <RoundedBox args={[0.62, 0.08, 3.6]} radius={0.02} position={[0, 0.02, 0]} receiveShadow>
        <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.32} />
      </RoundedBox>

      {/* Twin Chamfered Titanium Structural Pillars */}
      {[-1.58, 1.58].map((zOff, idx) => (
        <group key={idx} position={[0, 1.15, zOff]}>
          <RoundedBox args={[0.38, 2.3, 0.34]} radius={0.04} castShadow>
            <meshStandardMaterial color="#1e293b" metalness={0.86} roughness={0.22} />
          </RoundedBox>
          {/* Vertical Glowing Cyan Optical Light-Bar */}
          <mesh position={[-0.195, 0, 0]}>
            <boxGeometry args={[0.025, 1.92, 0.06]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={active ? 1.8 : 0.7}
            />
          </mesh>
          {/* Status Indicator Beacon on Pillar Cap */}
          <mesh position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.09, 0.11, 0.08, 18]} />
            <meshStandardMaterial
              color={idx === 1 ? '#f59e0b' : '#10b981'}
              emissive={idx === 1 ? '#f59e0b' : '#10b981'}
              emissiveIntensity={1.4}
            />
          </mesh>
        </group>
      ))}

      {/* Overhead Scanner Gantry Bridge */}
      <RoundedBox args={[0.48, 0.34, 3.65]} radius={0.045} position={[0, 2.34, 0]} castShadow>
        <meshStandardMaterial color="#0f172a" metalness={0.88} roughness={0.22} />
      </RoundedBox>
      <mesh position={[-0.245, 2.34, 0]}>
        <boxGeometry args={[0.02, 0.1, 3.2]} />
        <meshStandardMaterial color="#0ea5e9" emissive="#0ea5e9" emissiveIntensity={active ? 1.6 : 0.5} />
      </mesh>

      {/* Top Optical Threat-Intel Radar Scanner */}
      <group ref={radarRef} position={[0, 2.66, 0]}>
        <mesh>
          <cylinderGeometry args={[0.08, 0.12, 0.28, 16]} />
          <meshStandardMaterial color="#475569" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[-0.08, 0.08, 0]} rotation={[0, 0, Math.PI / 2.2]}>
          <cylinderGeometry args={[0.22, 0.06, 0.12, 20]} />
          <meshStandardMaterial color="#38bdf8" metalness={0.8} roughness={0.2} emissive="#0284c7" emissiveIntensity={0.4} />
        </mesh>
      </group>

      {/* Semi-Transparent Glass Holographic Inspection Curtain */}
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[0.045, 2.1, 2.86]} />
        <meshPhysicalMaterial
          color="#0284c7"
          emissive="#0ea5e9"
          emissiveIntensity={active ? 0.55 : 0.2}
          transparent
          opacity={active ? 0.28 : 0.14}
          roughness={0.08}
          metalness={0.15}
          clearcoat={1}
        />
      </mesh>

      {/* Rotating Precision BeyondCorp Iris Aperture (Upper Employee Lane) */}
      <group position={[0, 1.05, -0.58]} rotation={[0, Math.PI / 2, 0]}>
        <mesh ref={scannerRef}>
          <torusGeometry args={[0.48, 0.042, 16, 48]} />
          <meshStandardMaterial
            color="#34d399"
            emissive="#10b981"
            emissiveIntensity={active ? 1.5 : 0.55}
            metalness={0.85}
            roughness={0.18}
          />
        </mesh>
        <mesh>
          <torusGeometry args={[0.36, 0.015, 12, 36]} />
          <meshStandardMaterial color="#7dd3fc" emissive="#38bdf8" emissiveIntensity={1.1} />
        </mesh>
      </group>

      {/* Live DDoS Deflection Energy Shockwave Ring (Lower Hacker Lane) */}
      <mesh ref={rippleRef} position={[-0.06, 0.92, 0.85]} rotation={[0, Math.PI / 2, 0]}>
        <ringGeometry args={[0.26, 0.34, 32]} />
        <meshStandardMaterial
          color="#f87171"
          emissive="#ef4444"
          emissiveIntensity={2.1}
          transparent
          opacity={0.7}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  )
}

/* ============================================================================
   5. DEVELOPER + SLSA HERMETIC BUILD CHAMBER + BAB CRYPTOGRAPHIC GATE
============================================================================ */

export function SupplyChainWorkshop({
  focusBab,
  textures,
  paused,
}: {
  focusBab: boolean
  textures: StudioTexturePack
  paused: boolean
}) {
  const signedCrateRef = useRef<THREE.Group | null>(null)
  const rogueCrateRef = useRef<THREE.Group | null>(null)
  const laserRef = useRef<THREE.Mesh | null>(null)

  useFrame(({ clock }) => {
    if (paused) return
    const t = clock.getElapsedTime()
    const goodCycle = (t * 0.34) % 1
    if (signedCrateRef.current) {
      signedCrateRef.current.position.x = -1.6 + goodCycle * 2.55
      signedCrateRef.current.position.y = 0.54 + Math.sin(t * 4) * 0.015
    }
    const badCycle = (t * 0.42 + 0.5) % 1
    if (rogueCrateRef.current) {
      if (badCycle < 0.52) {
        const p = badCycle / 0.52
        rogueCrateRef.current.position.set(-1.3 + p * 0.95, 0.54, 0.52)
        rogueCrateRef.current.rotation.set(0, 0, 0)
      } else {
        const p = (badCycle - 0.52) / 0.48
        rogueCrateRef.current.position.set(-0.35 - p * 0.65, 0.54 + Math.sin(p * Math.PI) * 0.35, 0.52 + p * 0.55)
        rogueCrateRef.current.rotation.set(p * 3, p * 4, 0)
      }
    }
    if (laserRef.current) {
      laserRef.current.position.z = Math.sin(t * 3.5) * 0.42
    }
  })

  return (
    <group position={[0, 0, -2.65]}>
      {/* Developer Workstation on Left */}
      <group position={[-2.45, 0, 0]}>
        <mesh position={[0, -0.02, 0]} receiveShadow>
          <cylinderGeometry args={[0.92, 0.98, 0.05, 32]} />
          <meshStandardMaterial color="#0c1c36" metalness={0.45} roughness={0.55} />
        </mesh>
        <SeatedHumanFigure variant="developer" paused={paused} />

        {/* Sleek Engineer Desk + Dual IDE Monitors */}
        <group position={[0.25, 0, 0]}>
          <RoundedBox args={[0.52, 0.04, 0.86]} radius={0.014} position={[0, 0.51, 0]} castShadow>
            <meshStandardMaterial color="#1e293b" roughness={0.38} metalness={0.55} />
          </RoundedBox>
          {[-0.36, 0.36].map((zOff, i) => (
            <mesh key={i} position={[0, 0.25, zOff]}>
              <boxGeometry args={[0.04, 0.5, 0.04]} />
              <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.25} />
            </mesh>
          ))}
          <group position={[0.14, 0.77, 0]}>
            <mesh position={[0.03, -0.15, 0]}>
              <boxGeometry args={[0.03, 0.22, 0.05]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
            </mesh>
            <RoundedBox args={[0.026, 0.32, 0.54]} radius={0.01} castShadow>
              <meshStandardMaterial color="#0f172a" metalness={0.78} roughness={0.22} />
            </RoundedBox>
            <mesh position={[-0.015, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
              <planeGeometry args={[0.5, 0.285]} />
              <meshStandardMaterial
                map={textures.devScreen}
                emissive="#38bdf8"
                emissiveMap={textures.devScreen}
                emissiveIntensity={0.8}
                roughness={0.14}
              />
            </mesh>
          </group>
        </group>
      </group>

      {/* Automated Conveyor Track into BAB Cryptographic Gate */}
      <RoundedBox args={[2.9, 0.14, 0.56]} radius={0.02} position={[-0.35, 0.34, 0]} receiveShadow>
        <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.32} />
      </RoundedBox>
      {/* Glowing Track Guide Rails */}
      {[-0.24, 0.24].map((zOff, i) => (
        <mesh key={i} position={[-0.35, 0.42, zOff]}>
          <boxGeometry args={[2.86, 0.02, 0.025]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={focusBab ? 1.4 : 0.5} />
        </mesh>
      ))}

      {/* SLSA Hermetic Build Chamber Glass Hood */}
      <group position={[-1.12, 0.72, 0]}>
        <RoundedBox args={[0.66, 0.62, 0.72]} radius={0.03}>
          <meshPhysicalMaterial
            color="#0ea5e9"
            transparent
            opacity={0.16}
            roughness={0.08}
            metalness={0.2}
            clearcoat={1}
          />
        </RoundedBox>
        <mesh position={[0, 0.33, 0]}>
          <boxGeometry args={[0.7, 0.06, 0.76]} />
          <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.22} />
        </mesh>
      </group>

      {/* BAB Cryptographic Verification Scanner Arch */}
      <group position={[0.1, 0, 0]}>
        {[-0.58, 0.58].map((zOff, i) => (
          <RoundedBox key={i} args={[0.26, 1.65, 0.22]} radius={0.03} position={[0, 0.82, zOff]} castShadow>
            <meshStandardMaterial color="#0f172a" metalness={0.86} roughness={0.22} />
          </RoundedBox>
        ))}
        <RoundedBox args={[0.34, 0.24, 1.45]} radius={0.035} position={[0, 1.68, 0]} castShadow>
          <meshStandardMaterial color="#1e293b" metalness={0.86} roughness={0.22} />
        </RoundedBox>
        {/* Active Scanning Laser Plane */}
        <mesh ref={laserRef} position={[0, 0.9, 0]}>
          <boxGeometry args={[0.02, 1.38, 0.04]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#38bdf8"
            emissiveIntensity={focusBab ? 2.2 : 0.9}
            transparent
            opacity={0.75}
          />
        </mesh>
      </group>

      {/* Signed SLSA Artifact Crate Passing Through BAB */}
      <group ref={signedCrateRef} position={[-1.2, 0.54, 0]}>
        <RoundedBox args={[0.28, 0.24, 0.28]} radius={0.025} castShadow>
          <meshStandardMaterial color="#0284c7" metalness={0.6} roughness={0.22} emissive="#0ea5e9" emissiveIntensity={0.45} />
        </RoundedBox>
        {/* Golden Cryptographic Seal Ring */}
        <mesh position={[0, 0.13, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.08, 0.018, 10, 20]} />
          <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={1.6} />
        </mesh>
      </group>

      {/* Tampered Unsigned Rogue Binary Rejected at BAB */}
      <group ref={rogueCrateRef} position={[-0.75, 0.54, 0.52]}>
        <RoundedBox args={[0.24, 0.22, 0.24]} radius={0.02} castShadow>
          <meshStandardMaterial color="#b91c1c" emissive="#ef4444" emissiveIntensity={1.2} roughness={0.3} />
        </RoundedBox>
      </group>
    </group>
  )
}

/* ============================================================================
   6. 42U CUTAWAY BORG PHYSICAL SERVER RACK (Motherboard + Titan Chip + Containers + gVisor + ALTS)
============================================================================ */

export function BorgServerRackCutaway({
  actIdx,
  textures,
  paused,
}: {
  actIdx: number
  textures: StudioTexturePack
  paused: boolean
}) {
  const focus = actIdx === 2
  const bootScanRef = useRef<THREE.Mesh | null>(null)
  const fan1Ref = useRef<THREE.Mesh | null>(null)
  const fan2Ref = useRef<THREE.Mesh | null>(null)
  const valveRef = useRef<THREE.Mesh | null>(null)
  const escapeSparksRef = useRef<THREE.Group | null>(null)

  useFrame(({ clock }, d) => {
    if (paused) return
    const t = clock.getElapsedTime()
    if (fan1Ref.current) fan1Ref.current.rotation.y += d * 7.5
    if (fan2Ref.current) fan2Ref.current.rotation.y -= d * 7.5
    if (valveRef.current) valveRef.current.rotation.x += d * (focus ? 2.4 : 0.8)
    if (bootScanRef.current) {
      const p = (t * 0.42) % 1
      bootScanRef.current.position.y = 0.28 + p * 1.65
      const mat = bootScanRef.current.material as THREE.MeshStandardMaterial
      mat.opacity = Math.sin(p * Math.PI) * (focus ? 0.42 : 0.16)
    }
    if (escapeSparksRef.current) {
      escapeSparksRef.current.children.forEach((child, idx) => {
        const a = t * 3.8 + idx * 1.57
        child.position.set(
          Math.cos(a) * 0.34,
          Math.sin(a * 1.7) * 0.26,
          Math.sin(a * 1.3) * 0.34,
        )
      })
    }
  })

  return (
    <group position={[0.2, 0, 0.2]}>
      {/* Heavy Data Center Server Rack Base Plinth */}
      <RoundedBox args={[3.25, 0.12, 2.05]} radius={0.025} position={[0, 0.04, 0]} receiveShadow castShadow>
        <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.28} />
      </RoundedBox>

      {/* Four 42U Anodized Aluminum Corner Rack Posts + Silver Mounting Rails */}
      {[
        [-1.52, -0.92],
        [1.52, -0.92],
        [-1.52, 0.92],
        [1.52, 0.92],
      ].map(([px, pz], idx) => (
        <group key={idx} position={[px, 1.12, pz]}>
          <RoundedBox args={[0.11, 2.16, 0.11]} radius={0.018} castShadow>
            <meshStandardMaterial color="#1e293b" metalness={0.88} roughness={0.24} />
          </RoundedBox>
          {/* Vertical LED Status Strip on Front Posts */}
          {pz > 0 && (
            <mesh position={[0, 0, 0.058]}>
              <boxGeometry args={[0.02, 1.88, 0.008]} />
              <meshStandardMaterial color="#14b8a6" emissive="#14b8a6" emissiveIntensity={focus ? 1.5 : 0.65} />
            </mesh>
          )}
        </group>
      ))}

      {/* Top Exhaust Fan Roof Deck + Dual Spinning Axial Fans */}
      <RoundedBox args={[3.25, 0.14, 2.05]} radius={0.025} position={[0, 2.22, 0]} castShadow>
        <meshStandardMaterial color="#0f172a" metalness={0.88} roughness={0.24} />
      </RoundedBox>
      {[-0.75, 0.75].map((fx, i) => (
        <group key={i} position={[fx, 2.3, 0]}>
          <mesh>
            <cylinderGeometry args={[0.42, 0.44, 0.04, 24]} />
            <meshStandardMaterial color="#334155" metalness={0.88} roughness={0.25} />
          </mesh>
          <mesh ref={i === 0 ? fan1Ref : fan2Ref} position={[0, 0.025, 0]}>
            <cylinderGeometry args={[0.34, 0.34, 0.018, 6]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.7} roughness={0.25} wireframe />
          </mesh>
        </group>
      ))}

      {/* Side Tempered-Glass Cutaway Panels (Left & Right) */}
      {[-1.56, 1.56].map((sx, i) => (
        <mesh key={i} position={[sx, 1.12, 0]}>
          <boxGeometry args={[0.02, 1.98, 1.72]} />
          <meshPhysicalMaterial
            color="#94a3b8"
            transparent
            opacity={0.14}
            roughness={0.06}
            metalness={0.15}
            clearcoat={1}
          />
        </mesh>
      ))}

      {/* ===== LOWER CHASSIS: CUSTOM SERVER MOTHERBOARD + TITAN ROOT-OF-TRUST CHIP ===== */}
      <group position={[0, 0.2, 0]}>
        {/* Detailed Green-Gold PCB Board */}
        <RoundedBox args={[2.86, 0.06, 1.68]} radius={0.012} receiveShadow>
          <meshStandardMaterial map={textures.motherboard} metalness={0.32} roughness={0.42} />
        </RoundedBox>

        {/* 4 Vertical ECC DDR5 RAM DIMMs (Left Side) */}
        {[-1.08, -0.94, -0.8, -0.66].map((rx, i) => (
          <mesh key={i} position={[rx, 0.12, -0.35]} castShadow>
            <boxGeometry args={[0.032, 0.18, 0.56]} />
            <meshStandardMaterial color="#0f172a" metalness={0.72} roughness={0.25} />
          </mesh>
        ))}

        {/* Finned Copper/Aluminum CPU Heatsink (Right Side) */}
        <group position={[0.92, 0.13, -0.25]}>
          <RoundedBox args={[0.52, 0.16, 0.52]} radius={0.015} castShadow>
            <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.2} />
          </RoundedBox>
          {[-0.18, -0.06, 0.06, 0.18].map((cz, i) => (
            <mesh key={i} position={[0, 0.09, cz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.018, 0.018, 0.56, 12]} />
              <meshStandardMaterial color="#d97706" metalness={0.92} roughness={0.18} />
            </mesh>
          ))}
        </group>

        {/* PROMINENT LASER-ETCHED GOOGLE TITAN HARDWARE SECURITY CHIP */}
        <group position={[0, 0.08, 0.22]}>
          {/* Ceramic IC Package + Laser-Etched Top Die */}
          <RoundedBox args={[0.56, 0.09, 0.56]} radius={0.015} castShadow>
            <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.28} />
          </RoundedBox>
          <mesh position={[0, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.5, 0.5]} />
            <meshStandardMaterial
              map={textures.titanChip}
              emissive="#38bdf8"
              emissiveMap={textures.titanChip}
              emissiveIntensity={focus ? 0.9 : 0.45}
              metalness={0.65}
              roughness={0.2}
            />
          </mesh>
          {/* Metallic Silver Gull-Wing IC Pins Around All 4 Sides */}
          {[-0.2, -0.1, 0, 0.1, 0.2].map((off, i) => (
            <React.Fragment key={i}>
              <mesh position={[off, -0.015, 0.31]}>
                <boxGeometry args={[0.032, 0.025, 0.075]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.96} roughness={0.15} />
              </mesh>
              <mesh position={[off, -0.015, -0.31]}>
                <boxGeometry args={[0.032, 0.025, 0.075]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.96} roughness={0.15} />
              </mesh>
              <mesh position={[0.31, -0.015, off]}>
                <boxGeometry args={[0.075, 0.025, 0.032]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.96} roughness={0.15} />
              </mesh>
              <mesh position={[-0.31, -0.015, off]}>
                <boxGeometry args={[0.075, 0.025, 0.032]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.96} roughness={0.15} />
              </mesh>
            </React.Fragment>
          ))}
        </group>
      </group>

      {/* Upward Verified Boot Cryptographic Scan Wave from Titan Chip */}
      <mesh ref={bootScanRef} position={[0, 0.9, 0]}>
        <boxGeometry args={[2.9, 0.03, 1.7]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#38bdf8"
          emissiveIntensity={1.6}
          transparent
          opacity={0.28}
        />
      </mesh>

      {/* Mid-Rack Steel Blade Shelf */}
      <RoundedBox args={[2.92, 0.06, 1.72]} radius={0.012} position={[0, 0.72, 0]} receiveShadow>
        <meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.3} />
      </RoundedBox>

      {/* ===== UPPER COMPUTE BAY: CONTAINER A (COMPROMISED + gVisor) -> ALTS -> CONTAINER B (CORE) ===== */}
      {/* Container A: Corrugated Microservice Pod (Breached in Act 3) inside gVisor Containment Cage */}
      <group position={[-0.78, 1.24, 0]}>
        <RoundedBox args={[0.74, 0.62, 0.74]} radius={0.025} castShadow>
          <meshStandardMaterial
            map={focus ? textures.corrugatedBreach : textures.corrugatedSafe}
            metalness={0.62}
            roughness={0.3}
            emissive={focus ? '#b91c1c' : '#0d9488'}
            emissiveIntensity={focus ? 0.55 : 0.25}
          />
        </RoundedBox>

        {/* gVisor Multi-Layer Glass + Titanium Wireframe Sandbox Containment Cage */}
        <RoundedBox args={[0.98, 0.86, 0.98]} radius={0.04}>
          <meshPhysicalMaterial
            color={focus ? '#f59e0b' : '#38bdf8'}
            transparent
            opacity={focus ? 0.18 : 0.1}
            roughness={0.08}
            metalness={0.2}
            clearcoat={1}
          />
        </RoundedBox>
        <mesh>
          <boxGeometry args={[1.01, 0.89, 1.01]} />
          <meshStandardMaterial
            color={focus ? '#fbbf24' : '#38bdf8'}
            emissive={focus ? '#f59e0b' : '#0284c7'}
            emissiveIntensity={focus ? 1.4 : 0.45}
            wireframe
          />
        </mesh>

        {/* Red Container-Escape Probe Sparks Trapped Inside gVisor Cage */}
        {focus && (
          <group ref={escapeSparksRef}>
            {[0, 1, 2, 3].map((idx) => (
              <mesh key={idx}>
                <octahedronGeometry args={[0.045, 0]} />
                <meshStandardMaterial color="#fca5a5" emissive="#ef4444" emissiveIntensity={2.2} />
              </mesh>
            ))}
          </group>
        )}
      </group>

      {/* Armored ALTS Post-Quantum Optical Conduit + Rotating ML-KEM / EUC Valve */}
      <group position={[0, 1.24, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.068, 0.068, 0.76, 20]} />
          <meshPhysicalMaterial
            color={focus ? '#ef4444' : '#10b981'}
            emissive={focus ? '#ef4444' : '#10b981'}
            emissiveIntensity={0.85}
            transparent
            opacity={0.72}
            roughness={0.12}
            metalness={0.3}
          />
        </mesh>
        {/* Rotating Golden/Emerald ML-KEM + EUC Authorization Collar */}
        <mesh ref={valveRef} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.17, 0.032, 14, 28]} />
          <meshStandardMaterial
            color="#fbbf24"
            emissive="#f59e0b"
            emissiveIntensity={focus ? 1.6 : 0.65}
            metalness={0.88}
            roughness={0.18}
          />
        </mesh>
      </group>

      {/* Container B: Pristine Core Microservice Pod */}
      <group position={[0.78, 1.24, 0]}>
        <RoundedBox args={[0.78, 0.66, 0.78]} radius={0.025} castShadow>
          <meshStandardMaterial
            map={textures.corrugatedSafe}
            metalness={0.62}
            roughness={0.28}
            emissive="#0d9488"
            emissiveIntensity={0.35}
          />
        </RoundedBox>
        {/* Healthy Green Status Bar on Front */}
        <mesh position={[0, 0.24, 0.398]}>
          <boxGeometry args={[0.48, 0.032, 0.012]} />
          <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={1.6} />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
   7. ENTERPRISE 4-BAY STORAGE ARRAY + STOLEN DISK + ARMORED KEYSTORE VAULT + TEE DIMM
============================================================================ */

export function StorageAndVaultComplex({
  focusStorage,
  textures,
  paused,
}: {
  focusStorage: boolean
  textures: StudioTexturePack
  paused: boolean
}) {
  const stolenDriveRef = useRef<THREE.Group | null>(null)
  const vaultWheelRef = useRef<THREE.Group | null>(null)
  const teeCageOuterRef = useRef<THREE.Mesh | null>(null)
  const teeCageInnerRef = useRef<THREE.Mesh | null>(null)

  useFrame(({ clock }, d) => {
    if (paused) return
    const t = clock.getElapsedTime()
    if (stolenDriveRef.current) {
      const pull = focusStorage ? 0.55 + Math.sin(t * 1.9) * 0.32 : 0.14
      stolenDriveRef.current.position.z = pull
    }
    if (vaultWheelRef.current) {
      vaultWheelRef.current.rotation.z += d * (focusStorage ? 1.4 : 0.45)
    }
    if (teeCageOuterRef.current && teeCageInnerRef.current) {
      teeCageOuterRef.current.rotation.y += d * 0.65
      teeCageOuterRef.current.rotation.x += d * 0.25
      teeCageInnerRef.current.rotation.y -= d * 0.85
    }
  })

  return (
    <group position={[4.55, 0, 0]}>
      {/* ===== FRONT-LEFT: 4-BAY ENTERPRISE NVMe STORAGE CHASSIS ===== */}
      <group position={[-0.25, 0, 0.15]}>
        {/* Heavy Brushed Aluminum Enclosure */}
        <RoundedBox args={[1.32, 1.38, 1.18]} radius={0.04} position={[0, 0.69, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#1e293b" metalness={0.86} roughness={0.24} />
        </RoundedBox>
        {/* 3 Seated Encrypted Drive Caddies */}
        {[0.24, 0.52, 0.8].map((yPos, idx) => (
          <group key={idx} position={[0, yPos, 0.04]}>
            <RoundedBox args={[1.1, 0.2, 1.14]} radius={0.018} castShadow>
              <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.28} />
            </RoundedBox>
            {/* Stainless Handle Latch + Blinking Green Activity LED */}
            <mesh position={[0, 0, 0.58]}>
              <boxGeometry args={[0.72, 0.036, 0.025]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.94} roughness={0.18} />
            </mesh>
            <mesh position={[-0.45, 0, 0.58]}>
              <sphereGeometry args={[0.024, 10, 10]} />
              <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={1.7} />
            </mesh>
          </group>
        ))}

        {/* TOP DRIVE BAY: PHYSICALLY SLIDING OUT ON STEEL RAILS (STOLEN DISK -> CIPHERTEXT ONLY) */}
        <group ref={stolenDriveRef} position={[0, 1.09, 0.45]}>
          {/* Twin Slide Rails */}
          {[-0.56, 0.56].map((rx, i) => (
            <mesh key={i} position={[rx, 0, -0.35]}>
              <boxGeometry args={[0.024, 0.045, 0.95]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.95} roughness={0.16} />
            </mesh>
          ))}
          <RoundedBox args={[1.08, 0.21, 1.06]} radius={0.018} castShadow>
            <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.24} />
          </RoundedBox>
          {/* High-DPI AES-256 Encrypted Hex Label on Top Face of Extracted Drive */}
          <mesh position={[0, 0.109, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.0, 0.96]} />
            <meshStandardMaterial
              map={textures.encryptedDrive}
              emissive="#f59e0b"
              emissiveMap={textures.encryptedDrive}
              emissiveIntensity={focusStorage ? 0.5 : 0.2}
              roughness={0.25}
              metalness={0.35}
            />
          </mesh>
          {/* Amber/Red Physical Removal Alert LED */}
          <mesh position={[-0.44, 0, 0.54]}>
            <sphereGeometry args={[0.028, 12, 12]} />
            <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={2.2} />
          </mesh>
        </group>
      </group>

      {/* ===== BACK-ELEVATED: ARMORED KEYSTORE BANK VAULT SAFE (KEK SEPARATED FROM DISKS) ===== */}
      <group position={[0.22, 0, -1.95]}>
        {/* Architectural Steel & Glass Isolation Pedestal */}
        <mesh position={[0, 0.62, 0]} castShadow>
          <cylinderGeometry args={[0.38, 0.52, 1.24, 24]} />
          <meshStandardMaterial color="#0f172a" metalness={0.86} roughness={0.26} />
        </mesh>
        <mesh position={[0, 1.22, 0]}>
          <cylinderGeometry args={[0.68, 0.56, 0.08, 24]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.8} metalness={0.7} roughness={0.2} />
        </mesh>

        {/* Heavy Beveled Gunmetal Armored Safe Body */}
        <group position={[0, 1.82, 0]}>
          <RoundedBox args={[1.18, 1.12, 1.06]} radius={0.07} castShadow>
            <meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.22} />
          </RoundedBox>
          {/* Glowing Golden HSM Key Core Window on Top */}
          <mesh position={[0, 0.57, 0]}>
            <cylinderGeometry args={[0.24, 0.24, 0.04, 24]} />
            <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.6} />
          </mesh>
          {/* Circular Armored Vault Door with Procedural Dial Face */}
          <mesh position={[0, 0, 0.54]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.42, 0.44, 0.06, 32]} />
            <meshStandardMaterial color="#475569" metalness={0.92} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0, 0.575]}>
            <circleGeometry args={[0.39, 32]} />
            <meshStandardMaterial map={textures.vaultDoor} metalness={0.8} roughness={0.25} />
          </mesh>

          {/* Motorized Rotating 6-Spoke Brushed-Titanium Vault Wheel */}
          <group ref={vaultWheelRef} position={[0, 0, 0.61]}>
            <mesh>
              <torusGeometry args={[0.24, 0.026, 12, 28]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.96} roughness={0.14} />
            </mesh>
            {[0, Math.PI / 3, (2 * Math.PI) / 3].map((ang, i) => (
              <mesh key={i} rotation={[0, 0, ang]}>
                <cylinderGeometry args={[0.018, 0.018, 0.46, 10]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.95} roughness={0.16} />
              </mesh>
            ))}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.065, 0.065, 0.05, 16]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.2} metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Audited Ephemeral Key Optical Beam from Keystore Vault to Storage Array */}
      <Line
        points={[
          [0.22, 1.8, -1.4],
          [-0.25, 1.05, 0.15],
        ]}
        color="#38bdf8"
        lineWidth={focusStorage ? 2.8 : 1.3}
        dashed
        dashSize={0.18}
        gapSize={0.12}
      />

      {/* ===== RIGHT: CONFIDENTIAL COMPUTING TEE HARDWARE-ENCRYPTED MEMORY ENCLAVE ===== */}
      <group position={[1.18, 0.96, 0.1]}>
        {/* Floating ECC Memory DIMM Module Inside Faraday Cage */}
        <Float speed={2.0} floatIntensity={0.14}>
          <group rotation={[0, 0.35, 0]}>
            <RoundedBox args={[0.52, 0.24, 0.045]} radius={0.01} castShadow>
              <meshStandardMaterial color="#065f46" metalness={0.45} roughness={0.35} />
            </RoundedBox>
            {/* Gold Edge Connector Pins */}
            <mesh position={[0, -0.125, 0]}>
              <boxGeometry args={[0.48, 0.028, 0.048]} />
              <meshStandardMaterial color="#eab308" metalness={0.95} roughness={0.16} />
            </mesh>
            {/* 4 Black DRAM Chips */}
            {[-0.17, -0.06, 0.06, 0.17].map((dx, i) => (
              <mesh key={i} position={[dx, 0.01, 0]}>
                <boxGeometry args={[0.085, 0.13, 0.06]} />
                <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.25} />
              </mesh>
            ))}
          </group>
        </Float>

        {/* Counter-Rotating Precision Gold/Teal Hardware Encryption Faraday Shield */}
        <mesh ref={teeCageOuterRef}>
          <icosahedronGeometry args={[0.56, 1]} />
          <meshStandardMaterial
            color="#34d399"
            emissive="#10b981"
            emissiveIntensity={focusStorage ? 1.15 : 0.45}
            wireframe
          />
        </mesh>
        <mesh ref={teeCageInnerRef}>
          <torusGeometry args={[0.46, 0.018, 12, 32]} />
          <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.2} metalness={0.9} roughness={0.2} />
        </mesh>
      </group>
    </group>
  )
}

/* ============================================================================
   8. AI AGENT GIMBAL CORE + MODEL ARMOR PRISM + VPC-SC LASER FENCE + ROGUE BUCKET
============================================================================ */

export function AiAgentSecurityComplex({
  focusAi,
  paused,
}: {
  focusAi: boolean
  paused: boolean
}) {
  const outerRingRef = useRef<THREE.Mesh | null>(null)
  const innerRingRef = useRef<THREE.Mesh | null>(null)
  const coreRef = useRef<THREE.Mesh | null>(null)
  const exfilRef = useRef<THREE.Mesh | null>(null)

  const fencePosts = useMemo(() => {
    const pts: Array<[number, number]> = []
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6
      pts.push([Math.cos(a) * 1.15, Math.sin(a) * 1.15])
    }
    return pts
  }, [])

  const fencePolyline = useMemo(() => {
    const arr: Array<[number, number, number]> = fencePosts.map(([x, z]) => [x, 0.48, z])
    arr.push([fencePosts[0][0], 0.48, fencePosts[0][1]])
    return arr
  }, [fencePosts])

  useFrame(({ clock }, d) => {
    if (paused) return
    const t = clock.getElapsedTime()
    if (outerRingRef.current) {
      outerRingRef.current.rotation.x += d * 0.85
      outerRingRef.current.rotation.y += d * 0.55
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.y -= d * 1.25
      innerRingRef.current.rotation.z += d * 0.65
    }
    if (coreRef.current) {
      coreRef.current.rotation.y += d * 0.9
    }
    if (exfilRef.current) {
      const p = (t * 0.72) % 1
      if (p < 0.62) {
        const k = p / 0.62
        exfilRef.current.position.set(k * 1.12, 0.76 + Math.sin(k * Math.PI) * 0.18, k * 0.22)
      } else {
        const k = (p - 0.62) / 0.38
        exfilRef.current.position.set(1.12 - k * 0.25, 0.76 - k * 0.42, 0.22 + k * 0.15)
      }
    }
  })

  return (
    <group position={[2.6, 0, 2.78]}>
      {/* AI Security Zone Floor Pad */}
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <cylinderGeometry args={[1.25, 1.32, 0.05, 36]} />
        <meshStandardMaterial color="#1a1409" metalness={0.5} roughness={0.5} />
      </mesh>

      {/* VPC-SC Hexagonal Armored Security Stanchion Fence + Laser Rails */}
      {fencePosts.map(([px, pz], idx) => (
        <group key={idx} position={[px, 0.32, pz]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.042, 0.055, 0.64, 12]} />
            <meshStandardMaterial color="#334155" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.34, 0]}>
            <sphereGeometry args={[0.045, 12, 12]} />
            <meshStandardMaterial
              color="#2dd4bf"
              emissive="#14b8a6"
              emissiveIntensity={focusAi ? 2.0 : 0.8}
            />
          </mesh>
        </group>
      ))}
      <Line points={fencePolyline} color="#2dd4bf" lineWidth={focusAi ? 3.2 : 1.8} />
      <Line
        points={fencePolyline.map(([x, y, z]) => [x, y - 0.24, z] as [number, number, number])}
        color="#0d9488"
        lineWidth={1.6}
      />

      {/* Sculpted AI Agent Gyroscopic Gimbal Core + SPIFFE Identity Halo */}
      <group position={[0, 0.86, 0]}>
        <mesh ref={coreRef} castShadow>
          <octahedronGeometry args={[0.32, 1]} />
          <meshStandardMaterial
            color="#fbbf24"
            emissive="#f59e0b"
            emissiveIntensity={focusAi ? 1.4 : 0.65}
            metalness={0.75}
            roughness={0.18}
          />
        </mesh>
        <mesh ref={outerRingRef}>
          <torusGeometry args={[0.52, 0.026, 14, 36]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.1} metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh ref={innerRingRef}>
          <torusGeometry args={[0.42, 0.02, 12, 32]} />
          <meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={1.0} metalness={0.9} roughness={0.18} />
        </mesh>
      </group>

      {/* Model Armor Dual Frosted-Glass Optical Prompt-Scrubbing Filter */}
      <group position={[-0.96, 0.78, 0.12]} rotation={[0, 0.25, 0]}>
        <RoundedBox args={[0.08, 0.82, 0.78]} radius={0.02} castShadow>
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={focusAi ? 0.85 : 0.3}
            transparent
            opacity={0.42}
            roughness={0.08}
            metalness={0.25}
            clearcoat={1}
          />
        </RoundedBox>
        <mesh position={[0, 0.44, 0]}>
          <boxGeometry args={[0.14, 0.06, 0.84]} />
          <meshStandardMaterial color="#0f172a" metalness={0.88} roughness={0.22} />
        </mesh>
      </group>

      {/* Exfiltration Data Packet Deflected by VPC-SC Perimeter Wall */}
      <mesh ref={exfilRef} position={[0.6, 0.78, 0.1]}>
        <octahedronGeometry args={[0.085, 0]} />
        <meshStandardMaterial color="#fca5a5" emissive="#ef4444" emissiveIntensity={2.2} />
      </mesh>

      {/* External Rogue Cloud Bucket (Industrial Metallic Silo Outside VPC-SC Fence) */}
      <group position={[2.22, 0.42, 0.36]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.38, 0.34, 0.82, 24]} />
          <meshStandardMaterial color="#27272a" metalness={0.82} roughness={0.28} />
        </mesh>
        {/* Top Rim + Hazard Red Ring */}
        <mesh position={[0, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.38, 0.035, 12, 24]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={focusAi ? 1.5 : 0.55} />
        </mesh>
        <mesh position={[0, 0.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.365, 0.02, 10, 24]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.6} roughness={0.3} />
        </mesh>
      </group>
    </group>
  )
}
