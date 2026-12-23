import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

type FlowMode = 'auto_tour' | 'trust_chain' | 'request_flow'

interface LayerMeta {
  index: number
  id: string
  tier: string
  name: string
  shortLabel: string
  color: string
  baseY: number
  side: 'left' | 'right'
  technologies: string[]
  summary: string
  links: Array<{ label: string; href: string }>
}

const LAYERS: LayerMeta[] = [
  {
    index: 0,
    id: 'hardware',
    tier: 'L1 · 底层基础设施与硬件信任根',
    name: '物理安防 · Titan 芯片 · Verified Boot',
    shortLabel: 'L1 硬件信任根 · Titan',
    color: '#38bdf8',
    baseY: -1.55,
    side: 'left',
    technologies: ['多层物理安防', '自研 Titan 安全芯片', 'Verified Boot', '主机完整性证明'],
    summary:
      '所有信任的起点：自研主板集成 Titan 硬件安全芯片，服务器通电后逐级校验固件、内核与 OS 镜像；只有通过完整性验证的主机，才能解密机器级 ALTS 凭据接入生产网络。',
    links: [{ label: 'ALTS 硬件凭据链 (3D)', href: '/google-security/alts/' }],
  },
  {
    index: 1,
    id: 'isolation_storage',
    tier: 'L2 · 运行时隔离与数据加密层',
    name: 'gVisor · WSR 四环 · 机密计算 · 四级信封加密',
    shortLabel: 'L2 隔离与四级加密',
    color: '#10b981',
    baseY: -0.72,
    side: 'right',
    technologies: ['AES-256 DEK/KEK 四级密钥', 'gVisor 用户态内核', 'WSR 四环物理池', 'AMD SEV-SNP / Intel TDX'],
    summary:
      '同时守住「静态数据」与「使用中数据」：落盘数据按分片使用独立 AES-256 DEK + 四级密钥塔加密；运行时通过 gVisor 沙箱、WSR 物理分池及硬件加密内存（TEE）防范内核逃逸与 Hypervisor 窥探。',
    links: [
      { label: '静态四级信封加密 (3D)', href: '/google-security/core-technologies/' },
      { label: 'WSR 与机密计算 (3D)', href: '/google-security/runtime-confidential/' },
    ],
  },
  {
    index: 2,
    id: 'beyondprod',
    tier: 'L3 · 服务部署与云原生零信任层',
    name: 'BeyondProd · ALTS (ML-KEM) · BAB / SLSA · EUC',
    shortLabel: 'L3 BeyondProd · ALTS',
    color: '#14b8a6',
    baseY: 0.12,
    side: 'left',
    technologies: ['BeyondProd', 'ALTS (后量子 ML-KEM)', 'BAB / OpenSSF SLSA', 'EUC 策略控制点'],
    summary:
      '取消「数据中心内网可信」假设：BAB 强制代码双人评审与隔离可信构建溯源；服务间全部通过 ALTS（含 FIPS 203 ML-KEM 后量子密钥交换）双向认证加密通信，并借助 EUC 票据实现统一策略控制点。',
    links: [
      { label: 'BeyondProd 云原生架构 (3D)', href: '/google-security/beyondprod/' },
      { label: 'BAB 与 SLSA 供应链 (3D)', href: '/google-security/supply-chain-bab/' },
    ],
  },
  {
    index: 3,
    id: 'operations_saif',
    tier: 'L4 · 安全运营治理与 AI 防线',
    name: 'NoPe 双人审批 · Access Transparency · SAIF / PAB',
    shortLabel: 'L4 NoPe 运营 · SAIF',
    color: '#f59e0b',
    baseY: 0.96,
    side: 'right',
    technologies: ['NoPe Safe Proxies / MPA', 'Access Transparency', '24×365 IDS / 红队', 'SAIF · PAB · VPC-SC'],
    summary:
      '遏制内部人威胁与智能体越权：Zero Touch Prod 通过安全代理与双人审批消除常驻人工特权；面向 AI Agent 叠加 SPIFFE 独立身份、Principal Access Boundary（PAB）硬边界与 VPC-SC 防外泄围栏。',
    links: [
      { label: 'SAIF 与 AI / Agent 安全 (3D)', href: '/google-security/saif-ai-security/' },
      { label: 'NoPe 零接触运维 (3D)', href: '/google-security/runtime-confidential/' },
    ],
  },
  {
    index: 4,
    id: 'edge_beyondcorp',
    tier: 'L5 · 全球边缘防护与零信任接入层',
    name: 'GFE 边缘防护 · BeyondCorp / IAP · Model Armor',
    shortLabel: 'L5 GFE · BeyondCorp',
    color: '#0ea5e9',
    baseY: 1.8,
    side: 'left',
    technologies: ['GFE 边缘 TLS & DoS', 'BeyondCorp / IAP', 'Titan FIDO2 密钥', 'Model Armor 双向过滤'],
    summary:
      '面向公网与终端的第一道智能防线：全球 GFE 吸收大规模 DDoS 并终结 TLS；BeyondCorp / Chrome Enterprise Premium 彻底替代 VPN，按用户与设备上下文动态授权；Model Armor 双向拦截 AI 提示词注入与数据外泄。',
    links: [
      { label: 'BeyondCorp 零信任接入 (3D)', href: '/google-security/beyondcorp/' },
      { label: 'Model Armor AI 防护 (3D)', href: '/google-security/saif-ai-security/' },
    ],
  },
]

interface PanoramaSceneProps {
  activeLayer: number
  flowMode: FlowMode
  exploded: boolean
  paused: boolean
  onSelectLayer: (idx: number) => void
}

function SecurityTowerScene({
  activeLayer,
  flowMode,
  exploded,
  paused,
  onSelectLayer,
}: PanoramaSceneProps) {
  const towerRef = useRef<THREE.Group | null>(null)
  const layerGroupRefs = useRef<Array<THREE.Group | null>>([])
  const orbitRingL3Ref = useRef<THREE.Mesh | null>(null)
  const orbitRingL5Ref = useRef<THREE.Mesh | null>(null)
  const satelliteGroupRef = useRef<THREE.Group | null>(null)
  const trustPulsesRef = useRef<Array<THREE.Mesh | null>>([])
  const reqPulsesRef = useRef<Array<THREE.Mesh | null>>([])
  const clockRef = useRef(0)

  const spreadFactor = exploded ? 1.32 : 1.0

  const getTargetY = (baseY: number) => baseY * spreadFactor

  useFrame((_, delta) => {
    if (!paused) {
      clockRef.current += delta
      if (towerRef.current) {
        towerRef.current.rotation.y += delta * 0.16
      }
      if (orbitRingL3Ref.current) {
        orbitRingL3Ref.current.rotation.z += delta * 0.55
      }
      if (orbitRingL5Ref.current) {
        orbitRingL5Ref.current.rotation.z -= delta * 0.45
      }
      if (satelliteGroupRef.current) {
        satelliteGroupRef.current.rotation.y += delta * 0.75
      }
    }

    // Smoothly interpolate exploded/compact Y positions
    LAYERS.forEach((layer, idx) => {
      const grp = layerGroupRefs.current[idx]
      if (!grp) return
      const targetY = getTargetY(layer.baseY)
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, 0.1)
    })

    const t = clockRef.current
    const minY = getTargetY(LAYERS[0].baseY)
    const maxY = getTargetY(LAYERS[4].baseY)

    // Upward Hardware Trust Chain pulses (Bottom -> Top along central spine)
    trustPulsesRef.current.forEach((m, idx) => {
      if (!m) return
      const show = flowMode === 'trust_chain' || flowMode === 'auto_tour'
      m.visible = show
      if (!show) return
      const p = (t * 0.38 + idx / 3) % 1
      const y = THREE.MathUtils.lerp(minY, maxY, p)
      const angle = p * Math.PI * 3 + idx * 2.1
      const radius = flowMode === 'trust_chain' ? 0.25 : 0.42
      m.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
      m.scale.setScalar(flowMode === 'trust_chain' ? 1.2 : 0.9)
    })

    // Downward Request Defense pulses (Top -> Bottom along outer helix)
    reqPulsesRef.current.forEach((m, idx) => {
      if (!m) return
      const show = flowMode === 'request_flow' || flowMode === 'auto_tour'
      m.visible = show
      if (!show) return
      const p = (t * 0.34 + idx / 3) % 1
      const y = THREE.MathUtils.lerp(maxY + 0.55, minY + 0.85, p)
      const angle = -p * Math.PI * 2.6 + idx * 2.1
      const radius = 1.62
      m.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
      m.scale.setScalar(flowMode === 'request_flow' ? 1.25 : 0.92)
    })
  })

  const spinePts = useMemo(() => {
    const minY = LAYERS[0].baseY * spreadFactor
    const maxY = LAYERS[4].baseY * spreadFactor
    return [new THREE.Vector3(0, minY, 0), new THREE.Vector3(0, maxY + 0.25, 0)]
  }, [spreadFactor])

  return (
    <>
      <color attach="background" args={['#07101f']} />
      <fog attach="fog" args={['#07101f', 14, 30]} />

      <ambientLight intensity={0.7} />
      <directionalLight position={[7, 10, 8]} intensity={1.35} color="#e2e8f0" />
      <pointLight position={[0, 3.2, 3.2]} intensity={1.25} color="#38bdf8" distance={12} />
      <pointLight position={[0, -2.2, 2.5]} intensity={1.15} color="#14b8a6" distance={10} />

      {/* Ground deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, exploded ? -3.15 : -2.55, 0]}>
        <planeGeometry args={[20, 14]} />
        <meshStandardMaterial color="#0f172a" roughness={0.9} metalness={0.1} />
      </mesh>
      <ContactShadows
        position={[0, exploded ? -3.13 : -2.53, 0]}
        opacity={0.48}
        scale={16}
        blur={2.5}
        far={6}
      />

      {/* Central Trust Spine */}
      <Line
        points={spinePts}
        color={flowMode === 'trust_chain' ? '#38bdf8' : '#14b8a6'}
        lineWidth={flowMode === 'trust_chain' ? 2.6 : 1.7}
        dashed
        dashSize={0.18}
        gapSize={0.1}
      />

      {/* Rotating 5-Layer Architectural Stack */}
      <group ref={towerRef}>
        {LAYERS.map((layer, idx) => {
          const isActive = activeLayer === idx
          const scale = isActive ? 1.07 : 1.0
          const plateRadius = 1.72 - idx * 0.08

          return (
            <group
              key={layer.id}
              ref={(el) => {
                layerGroupRefs.current[idx] = el
              }}
              position={[0, layer.baseY, 0]}
              scale={[scale, scale, scale]}
              onClick={(e) => {
                e.stopPropagation()
                onSelectLayer(idx)
              }}
            >
              {/* Layer Slab Base */}
              <mesh>
                <cylinderGeometry args={[plateRadius, plateRadius * 1.04, 0.24, 6]} />
                <meshStandardMaterial
                  color={isActive ? layer.color : '#1e293b'}
                  emissive={layer.color}
                  emissiveIntensity={isActive ? 0.52 : 0.14}
                  metalness={0.5}
                  roughness={0.28}
                />
              </mesh>

              {/* Active highlight outer rim */}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[plateRadius + 0.12, isActive ? 0.045 : 0.022, 12, 48]} />
                <meshStandardMaterial
                  color={layer.color}
                  emissive={layer.color}
                  emissiveIntensity={isActive ? 1.35 : 0.55}
                />
              </mesh>

              {/* Layer-specific 3D symbolic geometry */}
              {idx === 0 && (
                /* L1: Titan Hardware Root-of-Trust Core Chip */
                <RoundedBox args={[0.72, 0.26, 0.72]} radius={0.05} smoothness={3} position={[0, 0.2, 0]}>
                  <meshStandardMaterial
                    color="#0284c7"
                    emissive="#38bdf8"
                    emissiveIntensity={isActive ? 1.1 : 0.6}
                    metalness={0.65}
                    roughness={0.2}
                  />
                </RoundedBox>
              )}

              {idx === 1 && (
                /* L2: Encrypted Data Chunks + Confidential TEE Wireframe */
                <group position={[0, 0.24, 0]}>
                  {[-0.65, 0, 0.65].map((x, cIdx) => (
                    <RoundedBox key={cIdx} args={[0.34, 0.28, 0.34]} radius={0.05} position={[x, 0, 0]}>
                      <meshStandardMaterial
                        color="#059669"
                        emissive="#10b981"
                        emissiveIntensity={isActive ? 0.85 : 0.35}
                      />
                    </RoundedBox>
                  ))}
                  <mesh>
                    <boxGeometry args={[1.95, 0.42, 0.68]} />
                    <meshStandardMaterial color="#34d399" wireframe transparent opacity={isActive ? 0.65 : 0.28} />
                  </mesh>
                </group>
              )}

              {idx === 2 && (
                /* L3: BeyondProd Microservices + ALTS Mutual Auth Ring */
                <group position={[0, 0.25, 0]}>
                  {[0, 1, 2, 3].map((sIdx) => {
                    const a = (sIdx / 4) * Math.PI * 2 + Math.PI / 4
                    return (
                      <RoundedBox
                        key={sIdx}
                        args={[0.32, 0.3, 0.32]}
                        radius={0.05}
                        position={[Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72]}
                      >
                        <meshStandardMaterial
                          color="#0d9488"
                          emissive="#14b8a6"
                          emissiveIntensity={isActive ? 0.95 : 0.4}
                        />
                      </RoundedBox>
                    )
                  })}
                  <mesh ref={orbitRingL3Ref} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[0.72, 0.03, 12, 40]} />
                    <meshStandardMaterial color="#2dd4bf" emissive="#14b8a6" emissiveIntensity={1.0} />
                  </mesh>
                </group>
              )}

              {idx === 3 && (
                /* L4: NoPe / SAIF Governance Sentinel Satellites */
                <group ref={satelliteGroupRef} position={[0, 0.25, 0]}>
                  {[0, 1, 2].map((sat) => {
                    const a = (sat / 3) * Math.PI * 2
                    return (
                      <mesh key={sat} position={[Math.cos(a) * 0.85, 0.06, Math.sin(a) * 0.85]}>
                        <octahedronGeometry args={[0.16, 0]} />
                        <meshStandardMaterial
                          color="#fbbf24"
                          emissive="#f59e0b"
                          emissiveIntensity={isActive ? 1.25 : 0.6}
                        />
                      </mesh>
                    )
                  })}
                </group>
              )}

              {idx === 4 && (
                /* L5: Global GFE / BeyondCorp / Model Armor Edge Halo */
                <Float speed={paused ? 0 : 1.5} rotationIntensity={0.04} floatIntensity={0.1}>
                  <mesh ref={orbitRingL5Ref} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.32, 0]}>
                    <torusGeometry args={[1.05, 0.06, 16, 48]} />
                    <meshStandardMaterial
                      color="#38bdf8"
                      emissive="#0ea5e9"
                      emissiveIntensity={isActive ? 1.3 : 0.75}
                    />
                  </mesh>
                  <mesh position={[0, 0.32, 0]}>
                    <octahedronGeometry args={[0.26, 0]} />
                    <meshStandardMaterial
                      color="#7dd3fc"
                      emissive="#0ea5e9"
                      emissiveIntensity={1.1}
                    />
                  </mesh>
                </Float>
              )}
            </group>
          )
        })}
      </group>

      {/* Non-rotating alternating side labels so they remain crisp & readable */}
      {LAYERS.map((layer, idx) => {
        const isActive = activeLayer === idx
        const xPos = layer.side === 'left' ? -2.55 : 2.55
        const yPos = getTargetY(layer.baseY)
        const anchorX = layer.side === 'left' ? -1.78 : 1.78

        return (
          <group key={`lbl-${layer.id}`}>
            <Line
              points={[new THREE.Vector3(anchorX, yPos, 0), new THREE.Vector3(xPos * 0.84, yPos, 0)]}
              color={isActive ? layer.color : '#334155'}
              lineWidth={isActive ? 2.0 : 1.1}
              dashed={!isActive}
              dashSize={0.12}
              gapSize={0.08}
            />
            <Html position={[xPos, yPos, 0]} center distanceFactor={9.8}>
              <button
                type="button"
                onClick={() => onSelectLayer(idx)}
                className={`cursor-pointer whitespace-nowrap rounded-md border px-2.5 py-1 text-left text-xs shadow-lg transition-all ${
                  isActive
                    ? 'scale-105 border-teal-400 bg-slate-900/98 text-white'
                    : 'border-slate-700/80 bg-slate-900/85 text-slate-300 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: layer.color }}
                  />
                  <span>{layer.shortLabel}</span>
                </div>
              </button>
            </Html>
          </group>
        )
      })}

      {/* Upward Hardware Trust Chain Pulses (Blue/Teal Octahedrons) */}
      {[0, 1, 2].map((i) => (
        <mesh
          key={`trust-${i}`}
          ref={(el) => {
            trustPulsesRef.current[i] = el
          }}
        >
          <octahedronGeometry args={[0.11, 0]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.5} />
        </mesh>
      ))}

      {/* Downward Request Defense Pulses (Emerald Spheres) */}
      {[0, 1, 2].map((i) => (
        <mesh
          key={`req-${i}`}
          ref={(el) => {
            reqPulsesRef.current[i] = el
          }}
        >
          <sphereGeometry args={[0.105, 16, 16]} />
          <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={1.45} />
        </mesh>
      ))}
    </>
  )
}

export default function GoogleSecurityPanorama3DDemo() {
  const [activeLayer, setActiveLayer] = useState<number>(4)
  const [flowMode, setFlowMode] = useState<FlowMode>('auto_tour')
  const [exploded, setExploded] = useState<boolean>(false)
  const [paused, setPaused] = useState<boolean>(false)
  const [cameraKey, setCameraKey] = useState<number>(0)

  // Auto-tour cycles layers bottom-up (L1 -> L5) every 3.8s when active and unpaused
  useEffect(() => {
    if (flowMode !== 'auto_tour' || paused) return
    const timer = window.setInterval(() => {
      setActiveLayer((prev) => (prev + 1) % LAYERS.length)
    }, 3800)
    return () => window.clearInterval(timer)
  }, [flowMode, paused])

  const selected = LAYERS[activeLayer]

  const handleSelectLayer = (idx: number) => {
    setActiveLayer(idx)
    if (flowMode === 'auto_tour') {
      setFlowMode('trust_chain')
    }
  }

  const modeBtn = (active: boolean) =>
    `cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
      active
        ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-slate-950'
        : 'border-slate-300 bg-white text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
    }`

  return (
    <div className="zt-lab-root not-content my-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60">
      {/* Header & animation controls */}
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              谷歌五层纵深防御体系 · 3D 全景示意动画
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              一图看懂 Google 从底层 <strong>Titan 硬件信任根</strong> 到顶层 <strong>GFE / BeyondCorp / Model Armor</strong> 的全栈纵深防御。可直接点击 3D 中的任意层级标签，或切换下方动画模式与分层展开视角。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setExploded((v) => !v)}
              className="cursor-pointer rounded-md border border-teal-600/40 bg-teal-600/10 px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-600/20 dark:border-teal-400/40 dark:bg-teal-400/15 dark:text-teal-200"
            >
              {exploded ? '收拢视图' : '展开分层视图'}
            </button>
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {paused ? '继续动画' : '暂停动画'}
            </button>
            <button
              type="button"
              onClick={() => setCameraKey((k) => k + 1)}
              className="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              重置视角
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={modeBtn(flowMode === 'auto_tour')}
            onClick={() => {
              setFlowMode('auto_tour')
              setPaused(false)
            }}
          >
            全链路自动巡览（L1 → L5）
          </button>
          <button
            type="button"
            className={modeBtn(flowMode === 'trust_chain')}
            onClick={() => {
              setFlowMode('trust_chain')
              setActiveLayer(0)
            }}
          >
            自底向上：Titan 硬件信任链 ↑
          </button>
          <button
            type="button"
            className={modeBtn(flowMode === 'request_flow')}
            onClick={() => {
              setFlowMode('request_flow')
              setActiveLayer(4)
            }}
          >
            自顶向下：请求五层纵深防护 ↓
          </button>
        </div>
      </div>

      {/* 3D Canvas Stage */}
      <div className="relative h-[430px] w-full bg-[#07101f] sm:h-[480px]">
        <Canvas
          key={cameraKey}
          dpr={[1, 2]}
          camera={{ position: [0, 1.15, 11.8], fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <SecurityTowerScene
            activeLayer={activeLayer}
            flowMode={flowMode}
            exploded={exploded}
            paused={paused}
            onSelectLayer={handleSelectLayer}
          />
          <OrbitControls
            enablePan={false}
            minDistance={7}
            maxDistance={18}
            maxPolarAngle={Math.PI / 2 + 0.15}
            target={[0, 0.05, 0]}
          />
        </Canvas>
        <div className="pointer-events-none absolute left-3 bottom-3 flex flex-wrap gap-2 text-[11px] text-slate-300">
          <span className="rounded bg-slate-950/80 px-2 py-0.5 backdrop-blur-xs">
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-400" />
            蓝色脉冲：自底向上硬件信任链
          </span>
          <span className="rounded bg-slate-950/80 px-2 py-0.5 backdrop-blur-xs">
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" />
            绿色脉冲：外部请求纵深校验流
          </span>
        </div>
        <div className="pointer-events-none absolute right-3 bottom-3 hidden rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs sm:block">
          点击任意层查看详情 · 拖拽 360° 旋转
        </div>
      </div>

      {/* Interactive Layer Selector + Detail Panel */}
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap gap-1.5">
          {[...LAYERS].reverse().map((layer) => {
            const active = activeLayer === layer.index
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => handleSelectLayer(layer.index)}
                className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300'
                }`}
              >
                {layer.shortLabel}
              </button>
            )
          })}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/75">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: selected.color }}
              />
              <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-300">
                {selected.tier}
              </span>
            </div>
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {selected.name}
            </span>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {selected.summary}
          </p>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {selected.technologies.map((tech) => (
              <span
                key={tech}
                className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {tech}
              </span>
            ))}
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">进入该层深度专题：</span>
            {selected.links.map((link) => (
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
