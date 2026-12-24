import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  ContactShadows,
  Environment,
  Html,
  Lightformer,
  Line,
  OrbitControls,
  Sparkles,
} from '@react-three/drei'
import * as THREE from 'three'
import DemoViewport from './DemoViewport'
import { getStudioTextures } from './google-security-3d/proceduralTextures'
import {
  AiAgentSecurityComplex,
  BorgServerRackCutaway,
  CafeEmployeeWorkstation,
  EdgeSecurityPortal,
  HackerAttackStation,
  StorageAndVaultComplex,
  SupplyChainWorkshop,
} from './google-security-3d/StudioEntities'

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
    actorTag: '咖啡厅普通员工（笔记本 + USB Titan 密钥） · 暗黑终端外部黑客（DDoS / 撞库）',
    defenseTag: 'GFE 边缘防护 + BeyondCorp / IAP + Titan FIDO2 硬件密钥',
    caption:
      '黑客在双屏终端发起 DDoS 洪水并用盗来的密码撞库 → GFE 吸收 DDoS 并在光幕处弹出红色冲击波，BeyondCorp 发现其缺少企业设备证书直接返回 403；咖啡厅员工凭合规笔记本与插在侧面的 Titan 硬件密钥，免 VPN 绿色直连。',
    cameraPos: [-5.1, 3.8, 7.9],
    cameraTarget: [-4.45, 0.78, 0.2],
    deepLinks: [{ label: '深入：BeyondCorp 零信任接入 (3D)', href: '/google-security/beyondcorp/' }],
  },
  {
    id: 'supply_chain',
    step: 2,
    shortTitle: '2. 开发者代码上线',
    headline: '供应链防线：SLSA 隔离构建 + BAB 激光闸门，当场拦下未签名篡改镜像',
    actorTag: '正常开发者（双人评审 PR） · 隔离构建室 · 篡改镜像',
    defenseTag: 'Binary Authorization for Borg (BAB) + OpenSSF SLSA L3',
    caption:
      '开发者提交代码经 2/2 双人评审后进入玻璃隔离构建室，签发 SLSA 加密证明并穿过 BAB 激光验签闸门；未经签名或私自篡改的红色镜像一接近闸门即被弹飞拦截。',
    cameraPos: [-1.15, 3.9, 4.4],
    cameraTarget: [-1.1, 0.9, -2.55],
    deepLinks: [{ label: '深入：BAB 与 SLSA 供应链安全 (3D)', href: '/google-security/supply-chain-bab/' }],
  },
  {
    id: 'server_containers',
    step: 3,
    shortTitle: '3. 服务器与容器内战',
    headline: '物理机与容器防线：Titan 芯片验签启动，gVisor 锁死失陷容器，ALTS 阻断横向越权',
    actorTag: '42U 透视物理机柜 · 主板 Titan 芯片 · 失陷容器 A · 核心容器 B',
    defenseTag: 'Titan Root of Trust + gVisor 沙箱罩 + ALTS (后量子 ML-KEM) + EUC',
    caption:
      '机柜底层自研主板上的 Titan 芯片向上扫描验签启动；即便前端容器 A 被攻破亮红，外层玻璃与钛网 gVisor 沙箱把逃逸火花死死锁在笼内，ALTS 加密管道中段的金色 EUC 阀门彻底阻断其越权访问核心容器 B。',
    cameraPos: [0.25, 2.75, 6.2],
    cameraTarget: [0.2, 1.0, 0.2],
    deepLinks: [
      { label: '深入：BeyondProd 云原生架构 (3D)', href: '/google-security/beyondprod/' },
      { label: '深入：ALTS 与后量子加密 (3D)', href: '/google-security/alts/' },
    ],
  },
  {
    id: 'storage_tee',
    step: 4,
    shortTitle: '4. 磁盘被盗与内存防窥',
    headline: '数据与运行时防线：AES-256 分片落盘、物理隔离 Keystore 保险库与 TEE 加密内存',
    actorTag: '4 盘位 NVMe 阵列（顶盘滑出被盗） · 独立装甲 Keystore 金库 · TEE 内存条',
    defenseTag: 'AES-256 DEK/KEK 四级密钥分离 + 机密计算 (AMD SEV-SNP / Intel TDX)',
    caption:
      '哪怕顶部 NVMe 硬盘被物理抽出盗走，盘面只有 AES-256 密文十六进制乱码——解密密钥被物理隔离锁在后方高架装甲 Keystore 金库内；右侧运行中的 ECC 内存条被 TEE 硬件加密法拉第笼包裹，宿主机也无法窥探。',
    cameraPos: [4.85, 3.65, 6.4],
    cameraTarget: [4.65, 1.02, -0.45],
    deepLinks: [
      { label: '深入：静态四级信封加密 (3D)', href: '/google-security/core-technologies/' },
      { label: '深入：WSR 与机密计算 (3D)', href: '/google-security/runtime-confidential/' },
    ],
  },
  {
    id: 'ai_agent',
    step: 5,
    shortTitle: '5. AI 智能体防越权',
    headline: 'AI 时代新防线：Model Armor 光学过滤注入，VPC-SC 激光围栏锁死外部窃密桶',
    actorTag: 'AI Agent 陀螺核心 · Model Armor 滤镜 · VPC-SC 六边形激光围栏 · 外部窃密桶',
    defenseTag: 'Google SAIF + Model Armor + SPIFFE Agent Identity + VPC-SC',
    caption:
      '恶意提示词先撞上左侧 Model Armor 磨砂光学滤镜被清洗；即便 Agent 被间接诱导尝试外发企业机密，携带独立 SPIFFE 身份与 PAB 边界的数据包也在 VPC-SC 六边形激光围栏处被弹落，无法到达右侧外部桶。',
    cameraPos: [3.4, 3.3, 7.8],
    cameraTarget: [3.2, 0.72, 2.8],
    deepLinks: [{ label: '深入：Google SAIF 与 AI / Agent 安全 (3D)', href: '/google-security/saif-ai-security/' }],
  },
  {
    id: 'full_panorama',
    step: 6,
    shortTitle: '6. 全貌鸟瞰',
    headline: '谷歌安全体系全貌：从咖啡厅终端、边缘检门到 42U 物理机柜、装甲金库与 AI 围栏',
    actorTag: '全链路 6 大区域具象业务实体协同运转',
    defenseTag: 'BeyondCorp + BeyondProd + Titan + ALTS + BAB + 四级加密 + SAIF',
    caption:
      '全景俯瞰：每一类业务实体（员工笔记本、黑客终端、开发者构建室、物理机柜与容器、存储盘阵与金库、AI Agent）均受独立纵深防线保护；点击右上角「全屏演示」可沉浸式自由缩放细节。',
    cameraPos: [0.0, 8.5, 14.9],
    cameraTarget: [-0.3, 0.65, -0.15],
    deepLinks: [
      { label: '全部 10 个 3D 实验大厅', href: '/demos/' },
      { label: '东西向微隔离对比 (3D)', href: '/architecture/microsegmentation/' },
    ],
  },
]

/* ---------- Live Animated Request & Attack Particle Flows ---------- */

function StoryTrafficFlows({ actIdx, paused }: { actIdx: number; paused: boolean }) {
  const empPacket1 = useRef<THREE.Mesh | null>(null)
  const empPacket2 = useRef<THREE.Mesh | null>(null)
  const hackerBolt1 = useRef<THREE.Mesh | null>(null)
  const hackerBolt2 = useRef<THREE.Mesh | null>(null)
  const storagePacket = useRef<THREE.Mesh | null>(null)
  const promptBolt = useRef<THREE.Mesh | null>(null)

  useFrame(({ clock }) => {
    if (paused) return
    const t = clock.getElapsedTime()

    // Employee verified encrypted beam: Laptop -> BeyondCorp Iris -> Container A -> Container B
    const p1 = (t * 0.45) % 1
    if (empPacket1.current) {
      empPacket1.current.position.set(-5.25 + p1 * 4.68, 0.92 + Math.sin(p1 * Math.PI) * 0.14, -0.9 + p1 * 1.1)
    }
    const p2 = (t * 0.45 + 0.5) % 1
    if (empPacket2.current) {
      empPacket2.current.position.set(-5.25 + p2 * 4.68, 0.92 + Math.sin(p2 * Math.PI) * 0.14, -0.9 + p2 * 1.1)
    }

    // Hacker DDoS / credential-stuffing red diamond projectiles hitting GFE shield & deflecting back
    ;[
      { ref: hackerBolt1, offset: 0 },
      { ref: hackerBolt2, offset: 0.5 },
    ].forEach(({ ref, offset }) => {
      if (!ref.current) return
      const c = (t * 0.78 + offset) % 1
      if (c < 0.65) {
        const k = c / 0.65
        ref.current.position.set(-5.25 + k * 2.24, 0.88 + Math.sin(k * Math.PI) * 0.12, 1.32 - k * 0.25)
      } else {
        const k = (c - 0.65) / 0.35
        ref.current.position.set(-3.01 - k * 0.7, 0.88 + k * 0.65, 1.07 + k * 0.45)
      }
      ref.current.rotation.y = t * 5
    })

    // Container B -> Encrypted Storage Array write stream
    const sp = (t * 0.5) % 1
    if (storagePacket.current) {
      storagePacket.current.position.set(1.4 + sp * 2.45, 1.12 - sp * 0.16, 0.2)
    }

    // Malicious prompt injection hitting Model Armor prism
    const ap = (t * 0.72) % 1
    if (promptBolt.current) {
      if (ap < 0.62) {
        const k = ap / 0.62
        promptBolt.current.position.set(0.35 + k * 1.22, 0.82, 2.95)
      } else {
        const k = (ap - 0.62) / 0.38
        promptBolt.current.position.set(1.57 - k * 0.3, 0.82 + k * 0.45, 2.95 + k * 0.25)
      }
      promptBolt.current.rotation.z = t * 6
    }
  })

  return (
    <group>
      {/* Employee -> GFE -> Server clean green TLS channel */}
      <Line
        points={[
          [-5.25, 0.92, -0.9],
          [-2.9, 1.04, -0.38],
          [-0.58, 1.22, 0.2],
        ]}
        color="#34d399"
        lineWidth={actIdx === 0 ? 2.6 : 1.4}
      />
      <mesh ref={empPacket1}>
        <sphereGeometry args={[0.085, 16, 16]} />
        <meshStandardMaterial color="#6ee7b7" emissive="#10b981" emissiveIntensity={2.0} />
      </mesh>
      <mesh ref={empPacket2}>
        <sphereGeometry args={[0.085, 16, 16]} />
        <meshStandardMaterial color="#6ee7b7" emissive="#10b981" emissiveIntensity={2.0} />
      </mesh>

      {/* Hacker -> GFE blocked red attack line */}
      <Line
        points={[
          [-5.25, 0.88, 1.32],
          [-3.01, 0.92, 1.07],
        ]}
        color="#ef4444"
        lineWidth={actIdx === 0 ? 2.2 : 1.1}
        dashed
        dashSize={0.18}
        gapSize={0.12}
      />
      <mesh ref={hackerBolt1}>
        <octahedronGeometry args={[0.085, 0]} />
        <meshStandardMaterial color="#fca5a5" emissive="#ef4444" emissiveIntensity={2.2} />
      </mesh>
      <mesh ref={hackerBolt2}>
        <octahedronGeometry args={[0.07, 0]} />
        <meshStandardMaterial color="#fca5a5" emissive="#ef4444" emissiveIntensity={2.2} />
      </mesh>

      {/* Core Container B -> Encrypted Disk Array */}
      <Line
        points={[
          [1.4, 1.12, 0.2],
          [3.85, 0.96, 0.2],
        ]}
        color="#14b8a6"
        lineWidth={actIdx === 3 ? 2.6 : 1.4}
      />
      <mesh ref={storagePacket}>
        <boxGeometry args={[0.13, 0.13, 0.13]} />
        <meshStandardMaterial color="#5eead4" emissive="#14b8a6" emissiveIntensity={1.8} />
      </mesh>

      {/* Prompt Injection -> Model Armor filter */}
      <Line
        points={[
          [0.35, 0.82, 2.95],
          [1.57, 0.82, 2.95],
        ]}
        color="#f97316"
        lineWidth={actIdx === 4 ? 2.2 : 1.1}
        dashed
        dashSize={0.14}
        gapSize={0.1}
      />
      <mesh ref={promptBolt}>
        <octahedronGeometry args={[0.075, 0]} />
        <meshStandardMaterial color="#fdba74" emissive="#f97316" emissiveIntensity={2.0} />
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

/* ---------- Main Studio-Lit 3D World Stage ---------- */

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
  const textures = useMemo(() => getStudioTextures(), [])

  return (
    <>
      <color attach="background" args={['#050b16']} />
      <fog attach="fog" args={['#050b16', 17, 38]} />

      {/* Studio Procedural HDR Environment Map (Gives Brushed Metal, Glass & Chrome Real Reflections!) */}
      <Environment resolution={256}>
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#e0f2fe"
          position={[0, 8, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[18, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#38bdf8"
          position={[-10, 4, -4]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[10, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.5}
          color="#14b8a6"
          position={[10, 4, 4]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[10, 4, 1]}
        />
        <Lightformer
          form="ring"
          intensity={1.2}
          color="#fbbf24"
          position={[5, 6, -8]}
          scale={[4, 4, 1]}
        />
      </Environment>

      {/* Sculpted 3-Point + Zone Accent Studio Lighting with Real Shadows */}
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[7, 13, 9]}
        intensity={1.7}
        color="#f8fafc"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-9, 6, -6]} intensity={0.65} color="#38bdf8" />
      <pointLight position={[-4.5, 2.5, 1.5]} intensity={1.1} color="#38bdf8" distance={9} />
      <pointLight position={[0.2, 2.6, 1.8]} intensity={1.2} color="#14b8a6" distance={9} />
      <pointLight position={[4.8, 2.8, 1.0]} intensity={1.1} color="#34d399" distance={9} />

      {/* Architectural Raised Data-Center Floor with Procedural Perforated Tile Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[32, 22]} />
        <meshStandardMaterial
          map={textures.dcFloor}
          roughness={0.42}
          metalness={0.55}
        />
      </mesh>
      <ContactShadows position={[0, -0.035, 0]} opacity={0.55} scale={24} blur={2.2} far={6} />

      {/* Subtle Ambient Data Center Atmosphere Motes */}
      <Sparkles count={45} scale={[16, 4.5, 10]} size={1.6} speed={0.25} opacity={0.35} color="#38bdf8" />

      {/* 1. Left Outside Zone: Articulated Cafe Employee + Dual-Monitor Hooded Hacker */}
      <CafeEmployeeWorkstation
        position={[-5.75, 0, -0.95]}
        textures={textures}
        paused={paused}
        highlight={actIdx === 0}
      />
      <HackerAttackStation
        position={[-5.75, 0, 1.38]}
        textures={textures}
        paused={paused}
        highlight={actIdx === 0}
      />

      {/* 2. Edge Perimeter: Architectural GFE + BeyondCorp Security Portal */}
      <EdgeSecurityPortal active={actIdx === 0 || showAll} attackHighlight={actIdx === 0} paused={paused} />

      {/* 3. Back Supply Chain Zone: Developer IDE Workstation + SLSA Build Room + BAB Laser Arch */}
      <SupplyChainWorkshop focusBab={actIdx === 1} textures={textures} paused={paused} />

      {/* 4. Center Cloud Core: 42U Cutaway Borg Rack + Motherboard/Titan + Corrugated Containers + gVisor + ALTS */}
      <BorgServerRackCutaway actIdx={actIdx} textures={textures} paused={paused} />

      {/* 5. Right Data Zone: 4-Bay NVMe Chassis + Sliding Stolen Drive + Armored Keystore Vault + TEE DIMM */}
      <StorageAndVaultComplex focusStorage={actIdx === 3} textures={textures} paused={paused} />

      {/* 6. Front-Right AI Zone: AI Agent Gimbal + Model Armor Prism + VPC-SC Laser Fence + Rogue Bucket */}
      <AiAgentSecurityComplex focusAi={actIdx === 4} paused={paused} />

      {/* Animated Entity Interactions */}
      <StoryTrafficFlows actIdx={actIdx} paused={paused} />

      {/* Crisp Fixed-Pixel Screen-Space 3D Callouts (Zero Close-Up Bloat & Zero Overlap) */}
      {(actIdx === 0 || showAll) && (
        <>
          <Html
            position={[showAll ? -5.95 : -5.35, showAll ? 1.85 : 1.62, showAll ? -1.15 : -0.95]}
            center
            zIndexRange={[10, 0]}
          >
            <div className="pointer-events-none whitespace-nowrap rounded border border-emerald-500/50 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-emerald-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">{showAll ? '普通员工' : '普通员工（咖啡厅）'}</div>
              {actIdx === 0 && <div className="text-[9px] text-emerald-300">合规笔记本 + USB Titan 密钥 ✓</div>}
            </div>
          </Html>
          <Html position={[-5.55, showAll ? -0.15 : 1.38, showAll ? 2.38 : 1.72]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-rose-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-rose-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">外部黑客</div>
              {actIdx === 0 && <div className="text-[9px] text-rose-300">DDoS + 盗密撞库 → 403 拦截 ✕</div>}
            </div>
          </Html>
          <Html
            position={[showAll ? -3.2 : -2.85, showAll ? 2.45 : 2.85, showAll ? 0.45 : 0.2]}
            center
            zIndexRange={[10, 0]}
          >
            <div className="pointer-events-none whitespace-nowrap rounded border border-sky-500/50 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-sky-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">GFE + BeyondCorp 检门</div>
              {actIdx === 0 && <div className="text-[9px] text-sky-300">吸收 DDoS · 强制设备证书校验</div>}
            </div>
          </Html>
        </>
      )}

      {(actIdx === 1 || showAll) && (
        <>
          <Html
            position={[showAll ? -2.45 : -2.55, showAll ? 3.25 : 1.72, showAll ? -2.85 : -2.65]}
            center
            zIndexRange={[10, 0]}
          >
            <div className="pointer-events-none whitespace-nowrap rounded border border-sky-500/50 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-sky-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">开发者</div>
              {actIdx === 1 && <div className="text-[9px] text-sky-300">2/2 双人评审 + SLSA 构建 ✓</div>}
            </div>
          </Html>
          <Html position={[0.15, showAll ? 2.9 : 2.1, showAll ? -2.95 : -2.6]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-sky-500/55 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-sky-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">BAB / SLSA 激光闸门</div>
              {actIdx === 1 && <div className="text-[9px] text-rose-300">弹飞未签名篡改镜像 ✕</div>}
            </div>
          </Html>
        </>
      )}

      {(actIdx === 2 || showAll) && (
        <>
          <Html position={[0.2, showAll ? 2.55 : 2.68, showAll ? 0.55 : 0.2]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-teal-500/55 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-teal-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">{showAll ? '42U 物理机柜（Borg / Titan）' : '42U 透视物理机柜（Borg）'}</div>
              {actIdx === 2 && <div className="text-[9px] text-teal-300">主板 Titan 芯片 + 容器 A/B 隔离</div>}
            </div>
          </Html>
          {actIdx === 2 && (
            <>
              <Html position={[-1.78, 1.5, 0.55]} center zIndexRange={[10, 0]}>
                <div className="pointer-events-none whitespace-nowrap rounded border border-amber-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-amber-200 shadow-md backdrop-blur-sm">
                  失陷容器 A · gVisor 笼锁逃逸
                </div>
              </Html>
              <Html position={[0.2, 0.62, 1.18]} center zIndexRange={[10, 0]}>
                <div className="pointer-events-none whitespace-nowrap rounded border border-sky-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-sky-200 shadow-md backdrop-blur-sm">
                  底层主板：Titan 芯片验签启动
                </div>
              </Html>
              <Html position={[2.05, 1.5, 0.55]} center zIndexRange={[10, 0]}>
                <div className="pointer-events-none whitespace-nowrap rounded border border-emerald-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-emerald-200 shadow-md backdrop-blur-sm">
                  核心容器 B · ALTS + EUC 阻越权
                </div>
              </Html>
            </>
          )}
        </>
      )}

      {(actIdx === 3 || showAll) && (
        <>
          <Html
            position={[showAll ? 4.75 : 3.2, showAll ? 2.68 : 1.18, showAll ? -0.55 : 1.15]}
            center
            zIndexRange={[10, 0]}
          >
            <div className="pointer-events-none whitespace-nowrap rounded border border-emerald-500/55 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-emerald-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">
                {showAll ? '加密盘阵 + Keystore 金库 + TEE' : 'NVMe 加密盘阵 + TEE 内存'}
              </div>
              {actIdx === 3 && <div className="text-[9px] text-amber-300">抽出硬盘仅见 AES-256 乱码</div>}
            </div>
          </Html>
          {actIdx === 3 && (
            <Html position={[4.75, 2.92, -1.95]} center zIndexRange={[10, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded border border-sky-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-sky-200 shadow-md backdrop-blur-sm">
                物理隔离装甲 Keystore 金库（KEK）
              </div>
            </Html>
          )}
        </>
      )}

      {(actIdx === 4 || showAll) && (
        <>
          <Html position={[2.45, showAll ? 1.82 : 1.92, 2.72]} center zIndexRange={[10, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-amber-500/55 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-amber-100 shadow-md backdrop-blur-sm">
              <div className="font-semibold">AI Agent + VPC-SC 激光围栏</div>
              {actIdx === 4 && <div className="text-[9px] text-amber-300">Model Armor 滤镜 + PAB 阻断外泄</div>}
            </div>
          </Html>
          {actIdx === 4 && (
            <Html position={[4.85, 1.32, 3.15]} center zIndexRange={[10, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded border border-rose-500/60 bg-slate-950/88 px-2 py-0.5 text-center text-[10px] leading-tight text-rose-200 shadow-md backdrop-blur-sm">
                外部窃密桶（激光围栏阻断 ✕）
              </div>
            </Html>
          )}
        </>
      )}

      <CameraDirector act={act} userInteracting={userInteracting} controlsRef={controlsRef} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={3.2}
        maxDistance={22}
        maxPolarAngle={Math.PI / 2 - 0.05}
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
    }, 6800)
    return () => window.clearInterval(timer)
  }, [autoPlay, paused])

  const jumpToAct = (idx: number) => {
    userInteracting.current = false
    setActIdx(idx)
  }

  const fullscreenToolbar = (
    <div className="flex flex-wrap items-center gap-1">
      {STORY_ACTS.map((act, idx) => (
        <button
          key={act.id}
          type="button"
          onClick={() => {
            setAutoPlay(false)
            jumpToAct(idx)
          }}
          className={`cursor-pointer rounded px-2 py-1 text-[11px] font-medium transition-colors ${
            actIdx === idx
              ? 'bg-teal-500 text-slate-950'
              : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
          }`}
        >
          {act.shortTitle}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setPaused((v) => !v)}
        className="ml-1 cursor-pointer rounded border border-slate-600 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 hover:border-teal-400"
      >
        {paused ? '继续' : '暂停'}
      </button>
    </div>
  )

  return (
    <div className="zt-lab-root not-content my-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60">
      {/* Top Storyboard Bar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              谷歌安全体系全景 3D 攻防实景动画（6 幕工业级实体演示）
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              具象建模<strong>咖啡厅员工与 USB Titan 密钥、双屏黑客终端、GFE 检门、开发者与 SLSA 构建室、42U 透视机柜与主板 Titan 芯片、抽出加密盘阵、装甲 Keystore 金库与 AI 激光围栏</strong>；支持点击右上角「全屏演示」沉浸缩放观察。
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

      {/* 3D Interactive Cinema Viewport with Native + Fallback Fullscreen */}
      <DemoViewport
        className="h-[460px] bg-[#050b16] sm:h-[510px]"
        fullscreenTitle="谷歌安全体系 3D 攻防实景"
        fullscreenToolbar={fullscreenToolbar}
      >
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: STORY_ACTS[0].cameraPos, fov: 42 }}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.15,
          }}
        >
          <GoogleSecurityWorld
            actIdx={actIdx}
            paused={paused}
            userInteracting={userInteracting}
            controlsRef={controlsRef}
          />
        </Canvas>

        {/* Cinema Subtitle / Live Director Narration Bar */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 rounded-lg border border-slate-700/80 bg-slate-950/88 px-3.5 py-2.5 text-slate-100 shadow-xl backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-mono font-bold text-teal-300">
              ACT {currentAct.step} / {STORY_ACTS.length} · {currentAct.shortTitle}
            </span>
            <span className="text-slate-400">支持鼠标拖拽 360° 观察 · 滚轮缩放 · 右上角全屏</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-200">{currentAct.caption}</p>
        </div>
      </DemoViewport>

      {/* Structured Act Breakdown & Jump Links */}
      <div className="space-y-3 p-4 sm:p-5">
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/75">
          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{currentAct.headline}</h4>
          <div className="mt-2.5 grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-md bg-slate-100/90 px-3 py-2 text-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-slate-100">本幕角色与实体：</span>
              {currentAct.actorTag}
            </div>
            <div className="rounded-md bg-teal-50/90 px-3 py-2 text-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
              <span className="font-semibold">核心安全机制：</span>
              {currentAct.defenseTag}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {currentAct.deepLinks.map((lnk) => (
              <a
                key={lnk.href}
                href={lnk.href}
                className="inline-flex items-center gap-1 rounded-md border border-teal-500/40 bg-teal-500/10 px-3 py-1.5 text-xs font-semibold text-teal-700 no-underline transition-colors hover:bg-teal-500/20 dark:text-teal-300"
              >
                {lnk.label} →
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
