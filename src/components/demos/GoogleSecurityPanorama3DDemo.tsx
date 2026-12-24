import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
type OrbitControlsImpl = React.ComponentRef<typeof OrbitControls>

interface StoryAct {
  id: string
  step: number
  shortTitle: string
  headline: string
  actorTag: string
  defenseTag: string
  caption: string
  cameraPos: [number, number, number]
  cameraTarget: [number, number, number]
  deepLinks: Array<{ label: string; href: string }>
}

const STORY_ACTS: StoryAct[] = [
  {
    id: 'edge_access',
    step: 1,
    shortTitle: '1. 员工 vs 黑客',
    headline: '边缘接入防线：GFE 挡住黑客 DDoS，BeyondCorp 校验员工身份与设备',
    actorTag: '普通员工（咖啡厅笔记本） · 外部黑客（DDoS / 偷密码）',
    defenseTag: 'GFE 边缘防护 + BeyondCorp / IAP + Titan 硬件密钥',
    caption:
      '黑客发起 DDoS 洪水并用盗来的密码撞库 → GFE 吸收 DDoS，BeyondCorp 发现其缺少企业设备证书直接拒之门外；咖啡厅员工凭合规笔记本 + Titan 密钥，免 VPN 安全直连。',
    cameraPos: [-5.1, 4.1, 8.2],
    cameraTarget: [-4.4, 0.75, 0.2],
    deepLinks: [{ label: '深入：BeyondCorp 零信任接入 (3D)', href: '/google-security/beyondcorp/' }],
  },
  {
    id: 'supply_chain',
    step: 2,
    shortTitle: '2. 开发者代码上线',
    headline: '供应链防线：BAB 强制双人评审与可信构建，拦下未签名篡改镜像',
    actorTag: '正常开发者 · 失陷内部账号（本地篡改镜像）',
    defenseTag: 'Binary Authorization for Borg (BAB) + OpenSSF SLSA',
    caption:
      '开发者提交代码必须经双人评审并由隔离构建机签发 SLSA 证明，才能穿过 BAB 闸门部署为容器；失陷账号试图偷偷上传本地篡改的红色镜像，在 BAB 处被当场拦截。',
    cameraPos: [-1.1, 4.4, 4.8],
    cameraTarget: [-1.1, 1.0, -2.4],
    deepLinks: [{ label: '深入：BAB 与 SLSA 供应链安全 (3D)', href: '/google-security/supply-chain-bab/' }],
  },
  {
    id: 'server_containers',
    step: 3,
    shortTitle: '3. 服务器与容器内战',
    headline: '物理机与容器防线：Titan 芯片验签启动，gVisor 与 ALTS 遏制失陷容器',
    actorTag: '物理服务器机柜 · 前端容器 A（假设失陷） · 核心容器 B',
    defenseTag: 'Titan 芯片 + gVisor 沙箱 + ALTS (后量子 ML-KEM) + EUC',
    caption:
      '机柜底部 Titan 芯片逐级验签启动系统；即便前端容器 A 被漏洞攻破变红，gVisor 沙箱罩阻止其逃逸宿主机内核，ALTS 双向加密与 EUC 控制点阻断其越权访问核心容器 B。',
    cameraPos: [0.25, 3.0, 6.7],
    cameraTarget: [0.2, 0.95, 0.2],
    deepLinks: [
      { label: '深入：BeyondProd 云原生架构 (3D)', href: '/google-security/beyondprod/' },
      { label: '深入：ALTS 与后量子加密 (3D)', href: '/google-security/alts/' },
    ],
  },
  {
    id: 'storage_tee',
    step: 4,
    shortTitle: '4. 磁盘被盗与内存防窥',
    headline: '数据与运行时防线：AES-256 分片落盘、独立密钥库与硬件加密内存',
    actorTag: '存储磁盘阵列 · Keystore 保险库 · 物理偷盘 / 宿主机窥探',
    defenseTag: 'AES-256 DEK/KEK 四级密钥 + 机密计算 (AMD SEV-SNP / Intel TDX)',
    caption:
      '文件落盘时自动裂变为多块独立加密分片写入不同磁盘，钥匙锁在独立 Keystore 保险库中——偷走硬盘只剩乱码；计算中的内存受机密计算 TEE 硬件加密保护，宿主机也无法明文读取。',
    cameraPos: [4.8, 3.9, 6.8],
    cameraTarget: [4.55, 0.95, -0.55],
    deepLinks: [
      { label: '深入：静态四级信封加密 (3D)', href: '/google-security/core-technologies/' },
      { label: '深入：WSR 与机密计算 (3D)', href: '/google-security/runtime-confidential/' },
    ],
  },
  {
    id: 'ai_agent',
    step: 5,
    shortTitle: '5. AI 智能体防越权',
    headline: 'AI 时代新防线：Model Armor 拦截注入，PAB 与 VPC-SC 锁死数据外泄',
    actorTag: 'AI Agent · 恶意提示词攻击者 · 外部窃密桶',
    defenseTag: 'Google SAIF + Model Armor + SPIFFE Agent Identity + VPC-SC',
    caption:
      '攻击者发送恶意提示词诱导 AI Agent 偷运企业机密：Model Armor 双向过滤提示词注入；即便模型被间接诱导，Agent 独立身份 + PAB 硬边界 + VPC-SC 围栏彻底阻断数据外泄到外部桶。',
    cameraPos: [3.5, 3.5, 8.2],
    cameraTarget: [3.3, 0.65, 2.85],
    deepLinks: [{ label: '深入：Google SAIF 与 AI / Agent 安全 (3D)', href: '/google-security/saif-ai-security/' }],
  },
  {
    id: 'full_panorama',
    step: 6,
    shortTitle: '6. 全貌鸟瞰',
    headline: '谷歌安全体系全貌：从外部终端、边缘网关到物理芯片、容器、存储与 AI',
    actorTag: '全链路业务实体协同运转',
    defenseTag: 'BeyondCorp + BeyondProd + Titan + ALTS + BAB + 四级加密 + SAIF',
    caption:
      '全景总览：每一类业务实体（用户、开发者、服务器、容器、磁盘、AI Agent）都被多层独立安全机制紧密包裹——任何单一防线被突破，攻击者依然寸步难行。',
    cameraPos: [0.0, 8.6, 15.2],
    cameraTarget: [-0.35, 0.55, -0.2],
    deepLinks: [
      { label: '全部 10 个 3D 实验大厅', href: '/demos/' },
      { label: '东西向微隔离对比 (3D)', href: '/architecture/microsegmentation/' },
    ],
  },
]

/* ---------- Crafted 3D Recognizable Business Entities ---------- */

function PersonWithLaptop({
  position,
  shirtColor,
  visorColor,
  screenColor,
  isHostile = false,
}: {
  position: [number, number, number]
  shirtColor: string
  visorColor?: string
  screenColor: string
  isHostile?: boolean
}) {
  return (
    <group position={position}>
      {/* Floor pedestal */}
      <mesh position={[0, -0.02, 0]}>
        <cylinderGeometry args={[0.78, 0.85, 0.08, 24]} />
        <meshStandardMaterial color={isHostile ? '#3b1116' : '#10252b'} roughness={0.7} />
      </mesh>
      {/* Person Torso */}
      <mesh position={[-0.18, 0.45, 0]}>
        <capsuleGeometry args={[0.21, 0.34, 8, 16]} />
        <meshStandardMaterial color={shirtColor} roughness={0.45} metalness={0.15} />
      </mesh>
      {/* Person Head */}
      <mesh position={[-0.18, 0.96, 0]}>
        <sphereGeometry args={[0.18, 20, 20]} />
        <meshStandardMaterial color={isHostile ? '#1e293b' : '#cbd5e1'} roughness={0.4} />
      </mesh>
      {/* Hostile Red Visor / Hood accent */}
      {isHostile && (
        <mesh position={[-0.04, 0.98, 0]}>
          <boxGeometry args={[0.14, 0.07, 0.24]} />
          <meshStandardMaterial color={visorColor ?? '#ef4444'} emissive="#ef4444" emissiveIntensity={1.6} />
        </mesh>
      )}
      {/* Desk + Open Laptop */}
      <mesh position={[0.25, 0.34, 0]}>
        <boxGeometry args={[0.42, 0.04, 0.54]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[0.42, 0.5, 0]} rotation={[0, 0, -0.22]}>
        <boxGeometry args={[0.04, 0.32, 0.48]} />
        <meshStandardMaterial
          color={screenColor}
          emissive={screenColor}
          emissiveIntensity={0.85}
          roughness={0.2}
        />
      </mesh>
    </group>
  )
}

function EdgeGatewayArch({ active, attackHighlight }: { active: boolean; attackHighlight: boolean }) {
  const ringRef = useRef<THREE.Mesh | null>(null)
  useFrame((_, d) => {
    if (ringRef.current) ringRef.current.rotation.z += d * (attackHighlight ? 1.5 : 0.6)
  })
  return (
    <group position={[-2.9, 0, 0.2]}>
      {/* Twin Edge Pillars */}
      <RoundedBox args={[0.28, 2.0, 0.32]} radius={0.05} position={[0, 1.0, -1.35]}>
        <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.25} />
      </RoundedBox>
      <RoundedBox args={[0.28, 2.0, 0.32]} radius={0.05} position={[0, 1.0, 1.35]}>
        <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.25} />
      </RoundedBox>
      {/* Top Arch Beam */}
      <RoundedBox args={[0.34, 0.28, 3.05]} radius={0.06} position={[0, 2.05, 0]}>
        <meshStandardMaterial
          color="#0284c7"
          emissive="#0ea5e9"
          emissiveIntensity={active ? 0.75 : 0.3}
          metalness={0.5}
        />
      </RoundedBox>
      {/* Translucent Security Energy Gate */}
      <mesh position={[0, 1.0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[2.5, 1.85]} />
        <meshStandardMaterial
          color={attackHighlight ? '#0ea5e9' : '#14b8a6'}
          transparent
          opacity={active ? 0.22 : 0.1}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Center Inspection Ring */}
      <mesh ref={ringRef} position={[0, 1.05, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.58, 0.045, 14, 40]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.1} />
      </mesh>
    </group>
  )
}

function PhysicalServerCutaway({
  actIdx,
  paused,
}: {
  actIdx: number
  paused: boolean
}) {
  const gvisorRef = useRef<THREE.Mesh | null>(null)
  const altsRingRef = useRef<THREE.Mesh | null>(null)
  const titanPulseRef = useRef<THREE.Mesh | null>(null)

  const focusServer = actIdx === 2
  const containerACompromised = actIdx === 2

  useFrame((state, d) => {
    if (paused) return
    if (gvisorRef.current) gvisorRef.current.rotation.y += d * (containerACompromised ? 1.1 : 0.3)
    if (altsRingRef.current) altsRingRef.current.rotation.z -= d * 0.9
    if (titanPulseRef.current) {
      const s = 1 + Math.sin(state.clock.elapsedTime * 3.5) * 0.14
      titanPulseRef.current.scale.set(s, 1, s)
    }
  })

  return (
    <group position={[0.2, 0, 0.2]}>
      {/* Open-Frame Physical Server Chassis Base & Motherboard */}
      <RoundedBox args={[3.5, 0.24, 2.2]} radius={0.05} position={[0, 0.12, 0]}>
        <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.25} />
      </RoundedBox>
      {/* Server Rack Vertical Frame Rails (Cutaway so interior containers are clearly visible!) */}
      {[
        [-1.65, -1.0],
        [1.65, -1.0],
        [-1.65, 1.0],
        [1.65, 1.0],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 1.1, z]}>
          <boxGeometry args={[0.09, 1.95, 0.09]} />
          <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.25} />
        </mesh>
      ))}
      {/* Top Server Lid Frame (thin wireframe glass top) */}
      <mesh position={[0, 2.08, 0]}>
        <boxGeometry args={[3.45, 0.06, 2.15]} />
        <meshStandardMaterial color="#334155" transparent opacity={0.35} />
      </mesh>

      {/* Bottom Motherboard: Glowing Titan Hardware Security Chip */}
      <group position={[0, 0.3, 0]}>
        <RoundedBox args={[0.72, 0.14, 0.72]} radius={0.03}>
          <meshStandardMaterial
            color="#0284c7"
            emissive="#38bdf8"
            emissiveIntensity={focusServer ? 1.25 : 0.65}
            metalness={0.7}
            roughness={0.2}
          />
        </RoundedBox>
        <mesh ref={titanPulseRef} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
          <torusGeometry args={[0.52, 0.025, 10, 32]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.2} />
        </mesh>
      </group>

      {/* Container A (Left inside server — Shipping-container ribbed style + gVisor Glass Sandbox!) */}
      <group position={[-0.88, 1.08, 0]}>
        <RoundedBox args={[0.92, 0.74, 0.84]} radius={0.06}>
          <meshStandardMaterial
            color={containerACompromised ? '#b45309' : '#0f766e'}
            emissive={containerACompromised ? '#f59e0b' : '#14b8a6'}
            emissiveIntensity={containerACompromised ? 0.65 : 0.3}
            metalness={0.4}
            roughness={0.3}
          />
        </RoundedBox>
        {/* gVisor Sandbox Translucent Cage */}
        <mesh ref={gvisorRef}>
          <boxGeometry args={[1.18, 1.02, 1.1]} />
          <meshStandardMaterial
            color={containerACompromised ? '#fbbf24' : '#2dd4bf'}
            wireframe
            transparent
            opacity={containerACompromised ? 0.85 : 0.38}
          />
        </mesh>
      </group>

      {/* ALTS Post-Quantum Encrypted Pipe between Container A and Container B */}
      <group position={[0, 1.08, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.07, 0.07, 0.82, 16]} />
          <meshStandardMaterial
            color={containerACompromised ? '#ef4444' : '#14b8a6'}
            emissive={containerACompromised ? '#dc2626' : '#0d9488'}
            emissiveIntensity={0.9}
          />
        </mesh>
        <mesh ref={altsRingRef} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.28, 0.038, 12, 32]} />
          <meshStandardMaterial
            color={containerACompromised ? '#ef4444' : '#2dd4bf'}
            emissive={containerACompromised ? '#ef4444' : '#14b8a6'}
            emissiveIntensity={1.25}
          />
        </mesh>
      </group>

      {/* Container B (Right inside server — Core Protected Microservice) */}
      <group position={[0.88, 1.08, 0]}>
        <RoundedBox args={[0.92, 0.78, 0.86]} radius={0.06}>
          <meshStandardMaterial
            color="#0f766e"
            emissive="#10b981"
            emissiveIntensity={0.38}
            metalness={0.45}
            roughness={0.28}
          />
        </RoundedBox>
      </group>
    </group>
  )
}

function StorageAndKeyVault({ focusStorage, paused }: { focusStorage: boolean; paused: boolean }) {
  const vaultDialRef = useRef<THREE.Mesh | null>(null)
  const stolenDiskRef = useRef<THREE.Group | null>(null)
  const teeShieldRef = useRef<THREE.Mesh | null>(null)

  useFrame((_, d) => {
    if (!paused) {
      if (vaultDialRef.current) vaultDialRef.current.rotation.z += d * 0.8
      if (teeShieldRef.current) teeShieldRef.current.rotation.y += d * 0.55
    }
    if (stolenDiskRef.current) {
      const targetZ = focusStorage ? 1.15 : 0.25
      stolenDiskRef.current.position.z = THREE.MathUtils.lerp(stolenDiskRef.current.position.z, targetZ, 0.07)
    }
  })

  return (
    <group position={[4.5, 0, -0.35]}>
      {/* Encrypted Storage Disk Array (3 Disks with AES-256 Encrypted Chunks) */}
      <group position={[0, 0, 0.2]}>
        {[0.25, 0.68].map((y, i) => (
          <mesh key={i} position={[0, y, 0]}>
            <cylinderGeometry args={[0.68, 0.68, 0.26, 28]} />
            <meshStandardMaterial
              color="#0f766e"
              emissive="#10b981"
              emissiveIntensity={focusStorage ? 0.5 : 0.25}
              metalness={0.5}
              roughness={0.28}
            />
          </mesh>
        ))}
        {/* Top Disk slides out slightly during Act 4 to illustrate physical disk theft yielding useless ciphertext */}
        <group ref={stolenDiskRef} position={[0, 1.11, 0.25]}>
          <mesh>
            <cylinderGeometry args={[0.68, 0.68, 0.26, 28]} />
            <meshStandardMaterial
              color={focusStorage ? '#b45309' : '#0f766e'}
              emissive={focusStorage ? '#f59e0b' : '#10b981'}
              emissiveIntensity={focusStorage ? 0.65 : 0.25}
              metalness={0.5}
              roughness={0.28}
            />
          </mesh>
        </group>
        {/* Confidential Computing TEE Crystal Wireframe around Storage/Memory */}
        <mesh ref={teeShieldRef} position={[0, 0.72, 0]}>
          <icosahedronGeometry args={[1.08, 1]} />
          <meshStandardMaterial
            color="#2dd4bf"
            wireframe
            transparent
            opacity={focusStorage ? 0.55 : 0.22}
          />
        </mesh>
      </group>

      {/* Isolated Keystore Vault Safe (Elevated Behind Disks) */}
      <group position={[0.15, 1.85, -1.65]}>
        <RoundedBox args={[1.15, 1.05, 0.95]} radius={0.1}>
          <meshStandardMaterial
            color="#0369a1"
            emissive="#0284c7"
            emissiveIntensity={focusStorage ? 0.65 : 0.3}
            metalness={0.65}
            roughness={0.22}
          />
        </RoundedBox>
        {/* Vault Locking Wheel */}
        <mesh ref={vaultDialRef} position={[0, 0, 0.51]}>
          <torusGeometry args={[0.24, 0.045, 12, 24]} />
          <meshStandardMaterial color="#7dd3fc" emissive="#38bdf8" emissiveIntensity={1.1} />
        </mesh>
      </group>

      {/* Key-Wrapping Beam from Keystore Vault to Storage Array */}
      <Line
        points={[new THREE.Vector3(0.15, 1.5, -1.2), new THREE.Vector3(0, 1.0, 0.1)]}
        color="#38bdf8"
        lineWidth={1.8}
        dashed
        dashSize={0.14}
        gapSize={0.08}
      />
    </group>
  )
}

function SupplyChainWing({ focusBab, paused }: { focusBab: boolean; paused: boolean }) {
  const gateRef = useRef<THREE.Mesh | null>(null)
  useFrame((_, d) => {
    if (!paused && gateRef.current) gateRef.current.rotation.z += d * (focusBab ? 1.4 : 0.6)
  })
  return (
    <group position={[-0.2, 0, -2.6]}>
      {/* Developer Workstation */}
      <PersonWithLaptop position={[-2.2, 0, 0]} shirtColor="#0284c7" screenColor="#38bdf8" />
      {/* BAB Admission Ring Gate */}
      <group position={[0.15, 0.95, 0.15]}>
        <mesh ref={gateRef} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.62, 0.06, 14, 40]} />
          <meshStandardMaterial
            color={focusBab ? '#38bdf8' : '#0ea5e9'}
            emissive="#0ea5e9"
            emissiveIntensity={focusBab ? 1.25 : 0.55}
          />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.56, 32]} />
          <meshStandardMaterial color="#38bdf8" transparent opacity={focusBab ? 0.25 : 0.1} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* Insider / Rogue Local Build Box (visible & glowing red in Act 2) */}
      <group position={[-0.95, 1.75, -0.55]}>
        <RoundedBox args={[0.65, 0.44, 0.55]} radius={0.06}>
          <meshStandardMaterial
            color={focusBab ? '#991b1b' : '#334155'}
            emissive={focusBab ? '#ef4444' : '#000000'}
            emissiveIntensity={focusBab ? 0.8 : 0}
          />
        </RoundedBox>
      </group>
    </group>
  )
}

function AiAgentWing({ focusAi, paused }: { focusAi: boolean; paused: boolean }) {
  const coreRef = useRef<THREE.Mesh | null>(null)
  const fenceRef = useRef<THREE.Mesh | null>(null)
  useFrame((_, d) => {
    if (paused) return
    if (coreRef.current) {
      coreRef.current.rotation.y += d * 0.8
      coreRef.current.rotation.x += d * 0.3
    }
    if (fenceRef.current) fenceRef.current.rotation.y -= d * 0.35
  })
  return (
    <group position={[2.6, 0, 2.75]}>
      {/* Model Armor Shield Ring */}
      <mesh position={[-1.45, 0.72, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.52, 0.05, 14, 36]} />
        <meshStandardMaterial
          color={focusAi ? '#f59e0b' : '#0ea5e9'}
          emissive={focusAi ? '#f59e0b' : '#0284c7'}
          emissiveIntensity={focusAi ? 1.25 : 0.5}
        />
      </mesh>
      {/* AI Agent Core inside VPC-SC Perimeter */}
      <Float speed={paused ? 0 : 1.5} rotationIntensity={0.05} floatIntensity={0.1}>
        <mesh ref={coreRef} position={[0, 0.78, 0]}>
          <octahedronGeometry args={[0.45, 0]} />
          <meshStandardMaterial
            color="#14b8a6"
            emissive="#2dd4bf"
            emissiveIntensity={focusAi ? 1.0 : 0.45}
            metalness={0.55}
            roughness={0.2}
          />
        </mesh>
      </Float>
      {/* VPC-SC Perimeter Fence Ring */}
      <mesh ref={fenceRef} position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.02, 0.04, 12, 48]} />
        <meshStandardMaterial
          color={focusAi ? '#ef4444' : '#10b981'}
          emissive={focusAi ? '#ef4444' : '#10b981'}
          emissiveIntensity={focusAi ? 1.15 : 0.5}
        />
      </mesh>
      {/* External Rogue Bucket Outside VPC-SC */}
      <group position={[2.15, 0.45, 0.35]}>
        <mesh>
          <cylinderGeometry args={[0.36, 0.32, 0.55, 20]} />
          <meshStandardMaterial
            color={focusAi ? '#991b1b' : '#334155'}
            emissive={focusAi ? '#ef4444' : '#000000'}
            emissiveIntensity={focusAi ? 0.7 : 0}
          />
        </mesh>
      </group>
    </group>
  )
}

/* ---------- Animated Attack & Legitimate Flows ---------- */

function StoryTrafficFlows({ actIdx, paused }: { actIdx: number; paused: boolean }) {
  const userFlowRef = useRef<THREE.Mesh | null>(null)
  const hackerFlowRefs = useRef<Array<THREE.Mesh | null>>([])
  const devGoodRef = useRef<THREE.Mesh | null>(null)
  const devBadRef = useRef<THREE.Mesh | null>(null)
  const containerEscapeRef = useRef<THREE.Mesh | null>(null)
  const storageChunkRefs = useRef<Array<THREE.Mesh | null>>([])
  const aiAttackRef = useRef<THREE.Mesh | null>(null)
  const clockRef = useRef(0)

  const userCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-5.5, 0.65, -0.9),
        new THREE.Vector3(-2.9, 1.05, 0.0),
        new THREE.Vector3(-0.65, 1.08, 0.2),
      ]),
    [],
  )
  const hackerCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-5.5, 0.65, 1.35),
        new THREE.Vector3(-4.2, 1.1, 0.9),
        new THREE.Vector3(-3.05, 0.95, 0.4),
      ),
    [],
  )
  const devGoodCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.1, 0.65, -2.5),
        new THREE.Vector3(-0.05, 0.95, -2.45),
        new THREE.Vector3(0.2, 1.15, -0.2),
      ]),
    [],
  )
  const devBadCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-1.15, 1.75, -3.15),
        new THREE.Vector3(-0.5, 1.45, -2.85),
        new THREE.Vector3(-0.08, 0.98, -2.5),
      ),
    [],
  )
  const serverToStorage = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(1.5, 1.05, 0.2),
        new THREE.Vector3(3.0, 1.45, -0.05),
        new THREE.Vector3(4.3, 0.78, -0.15),
      ),
    [],
  )
  const aiExfilCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(2.6, 0.8, 2.75),
        new THREE.Vector3(3.4, 1.25, 2.95),
        new THREE.Vector3(4.65, 0.55, 3.1),
      ),
    [],
  )

  useFrame((_, d) => {
    if (!paused) clockRef.current += d
    const t = clockRef.current

    // 1. Legitimate Employee -> BeyondCorp -> Server
    if (userFlowRef.current) {
      const p = (t * 0.42) % 1
      userFlowRef.current.position.copy(userCurve.getPoint(p))
    }

    // 2. Hacker DDoS / Stolen Password -> Deflected at GFE / BeyondCorp Edge!
    hackerFlowRefs.current.forEach((m, idx) => {
      if (!m) return
      const p = (t * (actIdx === 0 ? 0.85 : 0.48) + idx / 3) % 1
      if (p < 0.65) {
        m.position.copy(hackerCurve.getPoint(p / 0.65))
        m.scale.setScalar(1.0)
      } else {
        const b = (p - 0.65) / 0.35
        m.position.set(-3.1 - b * 1.15, 0.95 + Math.sin(b * Math.PI) * 0.65, 0.4 + b * 1.1 * (idx % 2 === 0 ? 1 : -0.6))
        m.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
      }
    })

    // 3. Developer verified code -> BAB -> Borg Container
    if (devGoodRef.current) {
      const p = (t * 0.42) % 1
      devGoodRef.current.position.copy(devGoodCurve.getPoint(p))
    }

    // 4. Insider tampered image -> Blocked at BAB Gate!
    if (devBadRef.current) {
      const p = (t * (actIdx === 1 ? 0.72 : 0.4)) % 1
      if (p < 0.65) {
        devBadRef.current.position.copy(devBadCurve.getPoint(p / 0.65))
        devBadRef.current.scale.setScalar(1.0)
      } else {
        const b = (p - 0.65) / 0.35
        devBadRef.current.position.set(-0.15 - b * 0.85, 1.05 + b * 0.75, -2.55 - b * 0.7)
        devBadRef.current.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
      }
    }

    // 5. Compromised Container A escape bounce inside gVisor
    if (containerEscapeRef.current) {
      containerEscapeRef.current.visible = actIdx === 2
      if (actIdx === 2) {
        const p = (t * 0.9) % 1
        const bounce = Math.sin(p * Math.PI)
        containerEscapeRef.current.position.set(-0.68 + bounce * 0.55, 1.08 - bounce * 0.35, 0.2 + bounce * 0.25)
      }
    }

    // 6. Server -> Storage Encrypted Chunks
    storageChunkRefs.current.forEach((m, idx) => {
      if (!m) return
      const p = (t * 0.4 + idx / 2) % 1
      m.position.copy(serverToStorage.getPoint(p))
    })

    // 7. AI Agent Exfiltration attempt blocked at VPC-SC ring
    if (aiAttackRef.current) {
      aiAttackRef.current.visible = actIdx === 4 || actIdx === 5
      const p = (t * 0.68) % 1
      if (p < 0.58) {
        aiAttackRef.current.position.copy(aiExfilCurve.getPoint((p / 0.58) * 0.48))
        aiAttackRef.current.scale.setScalar(1.0)
      } else {
        const b = (p - 0.58) / 0.42
        aiAttackRef.current.position.set(3.4 - b * 0.65, 1.15 + Math.sin(b * Math.PI) * 0.55, 2.9 + b * 0.65)
        aiAttackRef.current.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
      }
    }
  })

  return (
    <group>
      <Line points={userCurve.getPoints(32)} color="#10b981" lineWidth={2.0} />
      <Line points={hackerCurve.getPoints(20)} color="#ef4444" lineWidth={1.8} dashed dashSize={0.16} gapSize={0.1} />
      <Line points={devGoodCurve.getPoints(28)} color="#38bdf8" lineWidth={1.8} />
      <Line points={devBadCurve.getPoints(18)} color="#ef4444" lineWidth={1.6} dashed dashSize={0.14} gapSize={0.1} />
      <Line points={serverToStorage.getPoints(24)} color="#14b8a6" lineWidth={2.0} />
      <Line points={aiExfilCurve.getPoints(20)} color="#ef4444" lineWidth={1.6} dashed dashSize={0.14} gapSize={0.1} />

      <mesh ref={userFlowRef}>
        <sphereGeometry args={[0.11, 16, 16]} />
        <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={1.4} />
      </mesh>

      {[0, 1, 2].map((i) => (
        <mesh
          key={`hk-${i}`}
          ref={(el) => {
            hackerFlowRefs.current[i] = el
          }}
        >
          <octahedronGeometry args={[0.11, 0]} />
          <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={1.5} />
        </mesh>
      ))}

      <mesh ref={devGoodRef}>
        <boxGeometry args={[0.16, 0.16, 0.16]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.4} />
      </mesh>

      <mesh ref={devBadRef}>
        <octahedronGeometry args={[0.12, 0]} />
        <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={1.5} />
      </mesh>

      <mesh ref={containerEscapeRef}>
        <octahedronGeometry args={[0.12, 0]} />
        <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.6} />
      </mesh>

      {[0, 1].map((i) => (
        <mesh
          key={`st-${i}`}
          ref={(el) => {
            storageChunkRefs.current[i] = el
          }}
        >
          <boxGeometry args={[0.15, 0.15, 0.15]} />
          <meshStandardMaterial color="#2dd4bf" emissive="#14b8a6" emissiveIntensity={1.35} />
        </mesh>
      ))}

      <mesh ref={aiAttackRef}>
        <octahedronGeometry args={[0.11, 0]} />
        <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={1.5} />
      </mesh>
    </group>
  )
}

/* ---------- Smooth Cinema Camera Director ---------- */

function CameraDirector({
  act,
  userInteracting,
  controlsRef,
}: {
  act: StoryAct
  userInteracting: React.MutableRefObject<boolean>
  controlsRef: React.RefObject<OrbitControlsImpl | null>
}) {
  const { camera } = useThree()
  const desiredPos = useMemo(() => new THREE.Vector3(...act.cameraPos), [act])
  const desiredTarget = useMemo(() => new THREE.Vector3(...act.cameraTarget), [act])

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.target.set(...STORY_ACTS[0].cameraTarget)
      controlsRef.current.update()
    }
  }, [controlsRef])

  useFrame((_, delta) => {
    if (userInteracting.current) return
    const speed = Math.min(1, delta * 3.2)
    camera.position.lerp(desiredPos, speed)
    if (controlsRef.current) {
      controlsRef.current.target.lerp(desiredTarget, speed)
      controlsRef.current.update()
    }
  })

  return null
}

/* ---------- Main 3D World Stage ---------- */

function GoogleSecurityWorld({
  actIdx,
  paused,
  userInteracting,
  controlsRef,
}: {
  actIdx: number
  paused: boolean
  userInteracting: React.MutableRefObject<boolean>
  controlsRef: React.RefObject<OrbitControlsImpl | null>
}) {
  const act = STORY_ACTS[actIdx]
  const showAll = actIdx === 5

  return (
    <>
      <color attach="background" args={['#07101f']} />
      <fog attach="fog" args={['#07101f', 16, 36]} />

      <ambientLight intensity={0.72} />
      <directionalLight position={[8, 12, 9]} intensity={1.4} color="#f1f5f9" />
      <pointLight position={[-3.5, 2.8, 2.0]} intensity={1.1} color="#38bdf8" distance={11} />
      <pointLight position={[0.5, 2.8, 2.0]} intensity={1.1} color="#14b8a6" distance={11} />
      <pointLight position={[4.5, 2.6, 1.5]} intensity={1.0} color="#10b981" distance={10} />

      {/* Ground Platform with subtle zone mats */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <planeGeometry args={[28, 18]} />
        <meshStandardMaterial color="#0b1526" roughness={0.92} metalness={0.08} />
      </mesh>
      <ContactShadows position={[0, -0.03, 0]} opacity={0.45} scale={22} blur={2.4} far={5} />

      {/* 1. Left Outside Zone: Regular Employee + External Hacker */}
      <PersonWithLaptop position={[-5.7, 0, -0.95]} shirtColor="#0d9488" screenColor="#34d399" />
      <PersonWithLaptop
        position={[-5.7, 0, 1.35]}
        shirtColor="#7f1d1d"
        screenColor="#ef4444"
        isHostile
      />

      {/* 2. Edge Perimeter: GFE + BeyondCorp Gateway */}
      <EdgeGatewayArch active={actIdx === 0 || showAll} attackHighlight={actIdx === 0} />

      {/* 3. Back Supply Chain Zone: Developer + BAB Gate */}
      <SupplyChainWing focusBab={actIdx === 1} paused={paused} />

      {/* 4. Center Cloud Core: Open-Frame Physical Server + Titan + Containers + gVisor + ALTS */}
      <PhysicalServerCutaway actIdx={actIdx} paused={paused} />

      {/* 5. Right Data Zone: Encrypted Disk Array + Keystore Vault + TEE */}
      <StorageAndKeyVault focusStorage={actIdx === 3} paused={paused} />

      {/* 6. Front-Right AI Zone: Model Armor + AI Agent + VPC-SC + Rogue Bucket */}
      <AiAgentWing focusAi={actIdx === 4} paused={paused} />

      {/* Animated Entity Interactions */}
      <StoryTrafficFlows actIdx={actIdx} paused={paused} />

      {/* Context-aware crisp screen-space 3D labels (fixed pixel size prevents close-up bloat & occlusion) */}
      {(actIdx === 0 || showAll) && (
        <>
          <Html position={[showAll ? -5.95 : -5.35, showAll ? 1.75 : 1.52, showAll ? -1.15 : -0.9]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-emerald-500/50 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-emerald-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">{showAll ? '普通员工' : '普通员工（咖啡厅）'}</div>
              {actIdx === 0 && <div className="text-[9px] text-emerald-300">合规设备 + Titan 密钥 ✓</div>}
            </div>
          </Html>
          <Html position={[-5.55, showAll ? -0.15 : -0.05, 2.25]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-rose-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-rose-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">外部黑客</div>
              {actIdx === 0 && <div className="text-[9px] text-rose-300">DDoS + 盗密撞库 ✕</div>}
            </div>
          </Html>
          <Html position={[showAll ? -3.2 : -2.85, showAll ? 2.25 : 2.65, showAll ? 0.45 : 0.2]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-sky-500/50 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-sky-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">GFE + BeyondCorp 网关</div>
              {actIdx === 0 && <div className="text-[9px] text-sky-300">挡住 DDoS · 无设备证书拒入</div>}
            </div>
          </Html>
        </>
      )}

      {(actIdx === 1 || showAll) && (
        <>
          <Html position={[showAll ? -2.45 : -2.65, showAll ? 3.2 : 1.65, showAll ? -2.85 : -2.75]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-sky-500/50 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-sky-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">开发者</div>
              {actIdx === 1 && <div className="text-[9px] text-sky-300">双人评审 + 可信构建 ✓</div>}
            </div>
          </Html>
          <Html position={[0.15, showAll ? 2.85 : 2.15, showAll ? -2.95 : -2.45]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-sky-500/55 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-sky-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">BAB / SLSA 准入闸门</div>
              {actIdx === 1 && <div className="text-[9px] text-rose-300">拦下未签名篡改镜像 ✕</div>}
            </div>
          </Html>
        </>
      )}

      {(actIdx === 2 || showAll) && (
        <>
          <Html position={[0.2, showAll ? 2.4 : 2.58, showAll ? 0.55 : 0.2]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-teal-500/55 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-teal-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">{showAll ? '物理服务器（Borg / Titan）' : '物理服务器机柜（Borg）'}</div>
              {actIdx === 2 && <div className="text-[9px] text-teal-300">内含前端容器 A + 核心容器 B</div>}
            </div>
          </Html>
          {actIdx === 2 && (
            <>
              <Html position={[-1.7, 1.48, 0.55]} center zIndexRange={[10, 0]}>
                <div className="pointer-events-none whitespace-nowrap rounded border border-amber-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-amber-200 shadow-md backdrop-blur-sm">
                  失陷容器 A · gVisor 防逃逸
                </div>
              </Html>
              <Html position={[0.2, -0.25, 1.35]} center zIndexRange={[10, 0]}>
                <div className="pointer-events-none whitespace-nowrap rounded border border-sky-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-sky-200 shadow-md backdrop-blur-sm">
                  底座：Titan 硬件芯片验签启动
                </div>
              </Html>
              <Html position={[2.0, 1.48, 0.55]} center zIndexRange={[10, 0]}>
                <div className="pointer-events-none whitespace-nowrap rounded border border-emerald-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-emerald-200 shadow-md backdrop-blur-sm">
                  核心容器 B · ALTS + EUC 阻断越权
                </div>
              </Html>
            </>
          )}
        </>
      )}

      {(actIdx === 3 || showAll) && (
        <>
          <Html position={[showAll ? 4.5 : 3.2, showAll ? 2.55 : 1.15, showAll ? -0.6 : 1.15]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-emerald-500/55 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-emerald-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">
                {showAll ? '加密磁盘 + Keystore + TEE' : '加密磁盘阵列 + TEE 内存'}
              </div>
              {actIdx === 3 && <div className="text-[9px] text-amber-300">偷盘只剩乱码 · 宿主机无法读内存</div>}
            </div>
          </Html>
          {actIdx === 3 && (
            <Html position={[4.65, 2.85, -1.95]} center zIndexRange={[10, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded border border-sky-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-sky-200 shadow-md backdrop-blur-sm">
                独立 Keystore 保险库（KEK）
              </div>
            </Html>
          )}
        </>
      )}

      {(actIdx === 4 || showAll) && (
        <>
          <Html position={[2.45, showAll ? 1.75 : 1.88, 2.7]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-amber-500/55 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-amber-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">AI Agent + VPC-SC 围栏</div>
              {actIdx === 4 && <div className="text-[9px] text-amber-300">Model Armor + PAB 阻断外泄</div>}
            </div>
          </Html>
          {actIdx === 4 && (
            <Html position={[4.9, 1.35, 3.15]} center zIndexRange={[10, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded border border-rose-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-rose-200 shadow-md backdrop-blur-sm">
                外部窃密桶（数据出不去 ✕）
              </div>
            </Html>
          )}
        </>
      )}

      <CameraDirector act={act} userInteracting={userInteracting} controlsRef={controlsRef} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={4.5}
        maxDistance={21}
        maxPolarAngle={Math.PI / 2 - 0.06}
        onStart={() => {
          userInteracting.current = true
        }}
      />
    </>
  )
}

export default function GoogleSecurityPanorama3DDemo() {
  const [actIdx, setActIdx] = useState<number>(0)
  const [autoPlay, setAutoPlay] = useState<boolean>(true)
  const [paused, setPaused] = useState<boolean>(false)
  const userInteracting = useRef<boolean>(false)
  const controlsRef = useRef<OrbitControlsImpl | null>(null)

  const currentAct = STORY_ACTS[actIdx]

  useEffect(() => {
    if (!autoPlay || paused) return
    const timer = window.setInterval(() => {
      userInteracting.current = false
      setActIdx((prev) => (prev + 1) % STORY_ACTS.length)
    }, 6500)
    return () => window.clearInterval(timer)
  }, [autoPlay, paused])

  const jumpToAct = (idx: number) => {
    userInteracting.current = false
    setActIdx(idx)
  }

  return (
    <div className="zt-lab-root not-content my-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60">
      {/* Top Storyboard Bar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              谷歌安全体系全景 3D 攻防故事动画（6 幕交互演示）
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              直接观看<strong>普通员工、黑客、开发者、边缘网关、物理服务器机柜、内部容器、加密磁盘、密钥保险库与 AI Agent</strong>在真实攻防中的全链路运作；镜头会自动平滑切换聚焦每一幕，也可随时点击任意幕或鼠标拖拽自由观察。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                userInteracting.current = false
                setAutoPlay((v) => !v)
                setPaused(false)
              }}
              className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                autoPlay && !paused
                  ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-slate-950'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {autoPlay && !paused ? '自动连播中' : '开启自动连播'}
            </button>
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {paused ? '继续画面' : '暂停画面'}
            </button>
            <button
              type="button"
              onClick={() => {
                userInteracting.current = false
                setActIdx((prev) => (prev + 1) % STORY_ACTS.length)
              }}
              className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              下一幕 →
            </button>
          </div>
        </div>

        {/* 6 Story Act Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {STORY_ACTS.map((act, idx) => {
            const active = actIdx === idx
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  setAutoPlay(false)
                  jumpToAct(idx)
                }}
                className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-slate-950'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {act.shortTitle}
              </button>
            )
          })}
        </div>
      </div>

      {/* 3D Interactive Cinema Viewport */}
      <div className="relative h-[440px] w-full bg-[#07101f] sm:h-[490px]">
        <Canvas
          dpr={[1, 2]}
          camera={{ position: STORY_ACTS[0].cameraPos, fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <GoogleSecurityWorld
            actIdx={actIdx}
            paused={paused}
            userInteracting={userInteracting}
            controlsRef={controlsRef}
          />
        </Canvas>

        {/* Cinema Subtitle / Live Director Narration Bar */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-lg border border-slate-700/80 bg-slate-950/88 px-3.5 py-2.5 text-slate-100 shadow-xl backdrop-blur-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-mono font-bold text-teal-300">
              ACT {currentAct.step} / {STORY_ACTS.length} · {currentAct.shortTitle}
            </span>
            <span className="text-slate-400">可随时鼠标拖拽 360° 自由观察</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-200">{currentAct.caption}</p>
        </div>
      </div>

      {/* Structured Act Breakdown & Jump Links */}
      <div className="space-y-3 p-4 sm:p-5">
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/75">
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {currentAct.headline}
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-md bg-slate-100/90 px-3 py-2 text-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-slate-100">本幕出场实体：</span>
              {currentAct.actorTag}
            </div>
            <div className="rounded-md bg-teal-500/10 px-3 py-2 text-teal-900 dark:bg-teal-400/10 dark:text-teal-200">
              <span className="font-semibold">核心安全机制：</span>
              {currentAct.defenseTag}
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">深入体验本幕专项演示：</span>
            {currentAct.deepLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="font-semibold text-teal-700 no-underline hover:underline dark:text-teal-300"
              >
                {link.label} →
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
