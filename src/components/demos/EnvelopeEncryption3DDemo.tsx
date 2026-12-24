import React, { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import DemoViewport from './DemoViewport'

type EncScenario = 'write_wrap' | 'read_unwrap' | 'cmek_revoke' | 'disk_theft'

interface EncScenarioMeta {
  id: EncScenario
  label: string
  badge: string
  tone: 'ok' | 'warn' | 'block'
  summary: string
  tiers: Array<{
    tier: string
    name: string
    status: string
    detail: string
  }>
}

const ENC_SCENARIOS: Record<EncScenario, EncScenarioMeta> = {
  write_wrap: {
    id: 'write_wrap',
    label: '1. 写入：分片与信封加密',
    badge: 'WRITE · AES-256 CHUNKED WRAP',
    tone: 'ok',
    summary:
      '数据上传后先被切分为多个分布式子文件分片（Chunk 1~3），每个分片生成独立的 AES-256 数据加密密钥（DEK）执行落盘加密；随后每个 DEK 被送往 Keystore（或 Cloud KMS CMEK）由 KEK 包裹加密，加密后的 Wrapped DEK 就近随分片存放。',
    tiers: [
      {
        tier: 'L4 · 顶层分发',
        name: 'Root Keystore Master Key Distributor',
        status: '在线（纯内存 P2P 同步）',
        detail: '在全球专用安全物理机纯内存（RAM）中对等同步主密钥，极端区域全毁灾备才启用物理保险柜硬件备份。',
      },
      {
        tier: 'L3 · 根密钥库',
        name: 'Root Keystore',
        status: '包裹 Keystore 主密钥',
        detail: '仅运行于各数据中心少量专用安全物理机，用于加密保护下一层 Keystore 的全部主密钥。',
      },
      {
        tier: 'L2 · KEK 层',
        name: 'Keystore / Cloud KMS (KEK)',
        status: '正在包裹 3 个独立 DEK',
        detail: '按服务或客户租户（CMEK/HSM）集中管理 KEK，无需把海量 DEK 全部集中存储即可实现统一访问控制与审计。',
      },
      {
        tier: 'L1 · 存储分片',
        name: 'Encrypted Chunks + Wrapped DEKs',
        status: 'AES-256 加密落盘',
        detail: 'Chunk 1、2、3 分别使用互不相同的 DEK 加密（由 Tink / FIPS 140-2 BoringCrypto 实现），分散写入不同存储节点。',
      },
    ],
  },
  read_unwrap: {
    id: 'read_unwrap',
    label: '2. 读取：授权解封还原',
    badge: 'READ · AUTHORIZED UNWRAP',
    tone: 'ok',
    summary:
      '合法服务发起读取时，先读取各分片及就近存放的 Wrapped DEK，经 ALTS 认证向 Keystore / Cloud KMS 请求使用 KEK 解封 DEK，仅在内存中使用明文 DEK 解密数据分片并拼装返回，明文 DEK 永不落盘。',
    tiers: [
      {
        tier: 'L4 · 顶层分发',
        name: 'Root Keystore Master Key Distributor',
        status: '维持根信任链',
        detail: '保障 Root Keystore 实例在启动时安全获取主密钥材料。',
      },
      {
        tier: 'L3 · 根密钥库',
        name: 'Root Keystore',
        status: '解锁 Keystore 运行态',
        detail: '保持 Keystore 处于可响应合法 KEK 解封调用的受控状态。',
      },
      {
        tier: 'L2 · KEK 层',
        name: 'Keystore / Cloud KMS (KEK)',
        status: '校验 ALTS/IAM 后解封 DEK',
        detail: '验证调用方服务身份与密钥权限，返回解封后的临时明文 DEK 并写入 Cloud Audit Logs。',
      },
      {
        tier: 'L1 · 存储分片',
        name: 'Encrypted Chunks + Wrapped DEKs',
        status: '内存拼装解密',
        detail: '同时获取全部分片与对应 DEK 后在内存中高速还原明文数据。',
      },
    ],
  },
  cmek_revoke: {
    id: 'cmek_revoke',
    label: '3. CMEK / HYOK 一键密钥吊销',
    badge: 'REVOKED · CRYPTOGRAPHIC SHREDDING',
    tone: 'block',
    summary:
      '启用客户自主管理密钥（CMEK / Cloud HSM）或外部密钥（Cloud EKM / HYOK）后，一旦客户在 KMS 中禁用或销毁 KEK，所有存储分片对应的 Wrapped DEK 立即失去解封能力——无需逐一擦除底层磁盘，数据在密码学层面瞬间不可读。',
    tiers: [
      {
        tier: 'L4 · 顶层分发',
        name: 'Root Keystore Master Key Distributor',
        status: '隔离于客户 KEK 权限之外',
        detail: '客户 CMEK / HYOK 的访问授权完全由客户控制策略主导。',
      },
      {
        tier: 'L3 · 根密钥库',
        name: 'Root Keystore',
        status: '受控待命',
        detail: '无法越过客户已禁用的 KMS / EKM 密钥版本执行解封。',
      },
      {
        tier: 'L2 · KEK 层',
        name: 'Cloud KMS (CMEK) / Cloud EKM',
        status: 'KEK 已吊销 · 拒绝所有解封',
        detail: 'KEK 被禁用或销毁，任何服务（含云平台内部服务）调用 Unwrap 均立即失败。',
      },
      {
        tier: 'L1 · 存储分片',
        name: 'Encrypted Chunks + Wrapped DEKs',
        status: '全部密文永久锁定',
        detail: '底层分片虽仍存于磁盘，但缺少有效 KEK 解封 DEK，等效于密码学粉碎（Cryptographic Erasure）。',
      },
    ],
  },
  disk_theft: {
    id: 'disk_theft',
    label: '4. 模拟单块物理磁盘失窃',
    badge: 'PROTECTED · UNREADABLE SHARD',
    tone: 'warn',
    summary:
      '假设攻击者绕过物理安防偷走承载 Chunk 2 的单块 SSD：第一，它只包含文件的一个碎片而非完整数据；第二，该分片经独立 AES-256 DEK 加密，而包裹该 DEK 的 KEK 保存在远离磁盘的 Keystore 中，失窃硬盘仅剩无法破解的密文噪声。',
    tiers: [
      {
        tier: 'L4 · 顶层分发',
        name: 'Root Keystore Master Key Distributor',
        status: '零泄露（纯内存运行）',
        detail: '物理断电即清空内存，偷走硬件也无法提取主密钥。',
      },
      {
        tier: 'L3 · 根密钥库',
        name: 'Root Keystore',
        status: '位于独立专用物理机',
        detail: '与普通数据存储服务器物理隔离，不与用户数据混布。',
      },
      {
        tier: 'L2 · KEK 层',
        name: 'Keystore (KEK)',
        status: '拒绝未认证外部请求',
        detail: '攻击者脱离数据中心 ALTS 信任环境，永远无法接触到 KEK 解封 Wrapped DEK。',
      },
      {
        tier: 'L1 · 存储分片',
        name: 'Chunk 2 物理脱离',
        status: '碎片不完整 + AES-256 锁定',
        detail: '仅有残缺密文与 Wrapped DEK，既凑不齐完整文件也解不开 AES-256 密文。',
      },
    ],
  },
}

function EncryptionBeams({ scenario, paused }: { scenario: EncScenario; paused: boolean }) {
  const tierPulses = useRef<Array<THREE.Mesh | null>>([])
  const chunkPulses = useRef<Array<THREE.Mesh | null>>([])
  const clockRef = useRef(0)

  const l4ToL3 = useMemo(() => new THREE.LineCurve3(new THREE.Vector3(0, 3.05, 0), new THREE.Vector3(0, 2.05, 0)), [])
  const l3ToL2 = useMemo(() => new THREE.LineCurve3(new THREE.Vector3(0, 1.85, 0), new THREE.Vector3(0, 0.9, 0)), [])

  const chunkCurves = useMemo(
    () => [
      new THREE.LineCurve3(new THREE.Vector3(0, 0.65, 0), new THREE.Vector3(-3.1, -0.35, 0.2)),
      new THREE.LineCurve3(new THREE.Vector3(0, 0.65, 0), new THREE.Vector3(0, -0.35, 0.35)),
      new THREE.LineCurve3(new THREE.Vector3(0, 0.65, 0), new THREE.Vector3(3.1, -0.35, 0.2)),
    ],
    [],
  )

  const revoked = scenario === 'cmek_revoke'
  const stolen = scenario === 'disk_theft'
  const reverse = scenario === 'read_unwrap'

  useFrame((_, delta) => {
    if (!paused) clockRef.current += delta
    const t = clockRef.current

    if (tierPulses.current[0]) {
      const p = (t * 0.65) % 1
      tierPulses.current[0].position.copy(l4ToL3.getPoint(reverse ? 1 - p : p))
    }
    if (tierPulses.current[1]) {
      const p = (t * 0.65 + 0.35) % 1
      tierPulses.current[1].position.copy(l3ToL2.getPoint(reverse ? 1 - p : p))
    }

    chunkPulses.current.forEach((m, idx) => {
      if (!m) return
      if (revoked || (stolen && idx === 1)) {
        m.visible = false
        return
      }
      m.visible = true
      const p = (t * 0.6 + idx * 0.28) % 1
      m.position.copy(chunkCurves[idx].getPoint(reverse ? 1 - p : p))
    })
  })

  const beamColor = revoked ? '#ef4444' : reverse ? '#38bdf8' : '#14b8a6'

  return (
    <group>
      <Line points={l4ToL3.getPoints(8)} color="#38bdf8" lineWidth={1.8} dashed dashSize={0.14} gapSize={0.08} />
      <Line points={l3ToL2.getPoints(8)} color={revoked ? '#ef4444' : '#38bdf8'} lineWidth={1.8} dashed dashSize={0.14} gapSize={0.08} />
      {chunkCurves.map((c, idx) => {
        const broken = revoked || (stolen && idx === 1)
        return (
          <Line
            key={idx}
            points={c.getPoints(16)}
            color={broken ? '#ef4444' : beamColor}
            lineWidth={broken ? 1.2 : 2.1}
            dashed={broken || reverse}
            dashSize={0.16}
            gapSize={0.1}
          />
        )
      })}

      {[0, 1].map((idx) => (
        <mesh
          key={`tp-${idx}`}
          ref={(el) => {
            tierPulses.current[idx] = el
          }}
        >
          <octahedronGeometry args={[0.09, 0]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.4} />
        </mesh>
      ))}

      {[0, 1, 2].map((idx) => (
        <mesh
          key={`cp-${idx}`}
          ref={(el) => {
            chunkPulses.current[idx] = el
          }}
        >
          <sphereGeometry args={[0.095, 16, 16]} />
          <meshStandardMaterial color={beamColor} emissive={beamColor} emissiveIntensity={1.4} />
        </mesh>
      ))}
    </group>
  )
}

function EncryptionStage({ scenario, paused }: { scenario: EncScenario; paused: boolean }) {
  const ramRingRef = useRef<THREE.Group | null>(null)
  const kekRef = useRef<THREE.Mesh | null>(null)
  const stolenChunkRef = useRef<THREE.Group | null>(null)

  const revoked = scenario === 'cmek_revoke'
  const stolen = scenario === 'disk_theft'

  useFrame((_, delta) => {
    if (!paused) {
      if (ramRingRef.current) ramRingRef.current.rotation.y += delta * 0.55
      if (kekRef.current) kekRef.current.rotation.y -= delta * (revoked ? 0.15 : 0.75)
    }
    if (stolenChunkRef.current) {
      const targetZ = stolen ? 2.3 : 0.35
      const targetY = stolen ? -0.15 : -0.45
      stolenChunkRef.current.position.z = THREE.MathUtils.lerp(stolenChunkRef.current.position.z, targetZ, 0.08)
      stolenChunkRef.current.position.y = THREE.MathUtils.lerp(stolenChunkRef.current.position.y, targetY, 0.08)
    }
  })

  const kekColor = revoked ? '#ef4444' : '#0ea5e9'

  return (
    <>
      <color attach="background" args={['#08101e']} />
      <fog attach="fog" args={['#08101e', 13, 27]} />

      <ambientLight intensity={0.68} />
      <directionalLight position={[6, 9, 7]} intensity={1.3} color="#e2e8f0" />
      <pointLight position={[0, 3.2, 2.5]} intensity={1.2} color="#38bdf8" distance={10} />
      <pointLight position={[0, 0.8, 2.5]} intensity={1.25} color={kekColor} distance={9} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.05, 0]}>
        <planeGeometry args={[18, 12]} />
        <meshStandardMaterial color="#0f172a" roughness={0.88} metalness={0.12} />
      </mesh>
      <ContactShadows position={[0, -1.03, 0]} opacity={0.45} scale={16} blur={2.4} far={4} />

      {/* Tier 4: Root Keystore Master Key Distributor (RAM-only P2P Ring) */}
      <group position={[0, 3.15, 0]}>
        <group ref={ramRingRef}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.05, 0.04, 14, 48]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.0} />
          </mesh>
          {[0, 1, 2, 3, 4].map((i) => {
            const angle = (i / 5) * Math.PI * 2
            return (
              <mesh key={i} position={[Math.cos(angle) * 1.05, 0, Math.sin(angle) * 1.05]}>
                <sphereGeometry args={[0.12, 16, 16]} />
                <meshStandardMaterial color="#7dd3fc" emissive="#0ea5e9" emissiveIntensity={1.2} />
              </mesh>
            )
          })}
        </group>
        <Html position={[2.0, 0.15, 0]} center distanceFactor={10.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-sky-500/40 bg-slate-900/92 px-2.5 py-1 text-left text-xs text-sky-100 shadow-lg">
            <div className="font-semibold">L4 · Root Keystore 主密钥分发器</div>
            <div className="text-[11px] text-sky-300">全球专用机纯内存 P2P 同步</div>
          </div>
        </Html>
      </group>

      {/* Tier 3: Root Keystore */}
      <group position={[0, 1.98, 0]}>
        <RoundedBox args={[1.55, 0.42, 1.1]} radius={0.08} smoothness={4}>
          <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.25} />
        </RoundedBox>
        <Html position={[-2.25, 0, 0]} center distanceFactor={10.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-left text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">L3 · Root Keystore</div>
            <div className="text-[11px] text-slate-400">数据中心专用物理机</div>
          </div>
        </Html>
      </group>

      {/* Tier 2: Keystore / Cloud KMS (KEK Layer) */}
      <group position={[0, 0.78, 0]}>
        <mesh ref={kekRef}>
          <cylinderGeometry args={[0.85, 0.85, 0.44, 6]} />
          <meshStandardMaterial
            color={kekColor}
            emissive={kekColor}
            emissiveIntensity={revoked ? 0.9 : 0.45}
            metalness={0.5}
            roughness={0.25}
          />
        </mesh>
        <Html position={[2.25, 0, 0]} center distanceFactor={10.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-left text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">L2 · Keystore / Cloud KMS (KEK)</div>
            <div className="text-[11px]" style={{ color: revoked ? '#fca5a5' : '#5eead4' }}>
              {revoked ? 'CMEK 已吊销 · 拒绝解封' : '包裹/解封各分片 DEK'}
            </div>
          </div>
        </Html>
      </group>

      {/* Tier 1: Distributed Encrypted Chunks (1, 2, 3) */}
      {[
        { id: 1, x: -3.1, z: 0.2, label: 'Chunk 1 + DEK₁' },
        { id: 3, x: 3.1, z: 0.2, label: 'Chunk 3 + DEK₃' },
      ].map((chunk) => (
        <group key={chunk.id} position={[chunk.x, -0.45, chunk.z]}>
          <Float speed={paused ? 0 : 1.4} rotationIntensity={0.04} floatIntensity={0.1}>
            <RoundedBox args={[1.3, 0.72, 0.95]} radius={0.1} smoothness={4}>
              <meshStandardMaterial
                color={revoked ? '#7f1d1d' : '#0f766e'}
                emissive={revoked ? '#dc2626' : '#0d9488'}
                emissiveIntensity={0.35}
                metalness={0.4}
                roughness={0.3}
              />
            </RoundedBox>
          </Float>
          <Html position={[0, -0.78, 0]} center distanceFactor={10.5}>
            <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2 py-0.5 text-center text-[11px] text-slate-100 shadow">
              <div className="font-semibold">{chunk.label}</div>
              <div className="text-[10px] text-teal-300">{revoked ? '密文锁定' : 'AES-256'}</div>
            </div>
          </Html>
        </group>
      ))}

      {/* Chunk 2 (detaches forward on disk_theft scenario) */}
      <group ref={stolenChunkRef} position={[0, -0.45, 0.35]}>
        <RoundedBox args={[1.3, 0.72, 0.95]} radius={0.1} smoothness={4}>
          <meshStandardMaterial
            color={stolen ? '#b45309' : revoked ? '#7f1d1d' : '#0f766e'}
            emissive={stolen ? '#f59e0b' : revoked ? '#dc2626' : '#0d9488'}
            emissiveIntensity={stolen ? 0.65 : 0.35}
            metalness={0.4}
            roughness={0.3}
          />
        </RoundedBox>
        <Html position={[0, -0.78, 0]} center distanceFactor={10.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2 py-0.5 text-center text-[11px] text-slate-100 shadow">
            <div className="font-semibold">Chunk 2 + DEK₂</div>
            <div className="text-[10px]" style={{ color: stolen ? '#fcd34d' : revoked ? '#fca5a5' : '#5eead4' }}>
              {stolen ? '物理失窃 · 无 KEK 无法解密' : revoked ? '密文锁定' : 'AES-256'}
            </div>
          </div>
        </Html>
      </group>

      <EncryptionBeams scenario={scenario} paused={paused} />
    </>
  )
}

export default function EnvelopeEncryption3DDemo() {
  const [scenario, setScenario] = useState<EncScenario>('write_wrap')
  const [paused, setPaused] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)

  const current = ENC_SCENARIOS[scenario]
  const bannerCls =
    current.tone === 'ok'
      ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
      : current.tone === 'warn'
        ? 'border-amber-500/30 bg-amber-500/14 text-amber-800 dark:text-amber-200'
        : 'border-rose-500/30 bg-rose-500/12 text-rose-800 dark:text-rose-200'

  return (
    <div className="zt-lab-root not-content my-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Google 静态数据默认加密与四级密钥层级 3D 交互演示
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              直观展示 Google Cloud 官方文档中的「分片 AES-256 DEK → Keystore/Cloud KMS KEK → Root Keystore → 纯内存 P2P 主密钥分发器」四级信封加密结构。
            </p>
          </div>
          <div className="flex items-center gap-2">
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
          {(Object.keys(ENC_SCENARIOS) as EncScenario[]).map((k) => {
            const item = ENC_SCENARIOS[k]
            const active = scenario === k
            return (
              <button
                key={k}
                type="button"
                onClick={() => setScenario(k)}
                className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-slate-950'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

            <DemoViewport className="h-[400px] bg-[#08101e] sm:h-[440px]" fullscreenTitle="静态数据四级信封加密 3D">
        <Canvas
          key={cameraKey}
          dpr={[1, 2]}
          camera={{ position: [0.4, 2.5, 10.6], fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <EncryptionStage scenario={scenario} paused={paused} />
          <OrbitControls
            enablePan={false}
            minDistance={6.5}
            maxDistance={16}
            maxPolarAngle={Math.PI / 2 - 0.06}
            target={[0, 1.15, 0]}
          />
        </Canvas>
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs">
          Key Hierarchy 3D · 拖拽旋转 / 滚轮缩放
        </div>
      </DemoViewport>

      <div className="space-y-4 p-4 sm:p-5">
        <div className={`rounded-lg border px-3.5 py-3 text-xs leading-relaxed ${bannerCls}`}>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="rounded bg-black/10 px-2 py-0.5 font-mono text-[11px] font-bold dark:bg-white/10">
              {current.badge}
            </span>
            <span className="font-semibold">{current.label}</span>
          </div>
          <p>{current.summary}</p>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {current.tiers.map((t) => (
            <div
              key={t.tier}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-bold text-teal-700 dark:text-teal-300">{t.tier}</span>
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t.name}</span>
                <span className="ml-auto rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {t.status}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{t.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
