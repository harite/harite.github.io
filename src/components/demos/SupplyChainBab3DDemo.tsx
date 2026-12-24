import React, { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import DemoViewport from './DemoViewport'

type BabScenario = 'slsa_verified' | 'unreviewed_insider' | 'local_tampered_image' | 'config_drift'

interface BabCheck {
  id: string
  stage: string
  control: string
  status: 'pass' | 'fail' | 'skipped'
  detail: string
}

interface BabScenarioMeta {
  id: BabScenario
  label: string
  badge: string
  tone: 'ok' | 'block'
  summary: string
  attestation: string
  checks: BabCheck[]
}

const BAB_SCENARIOS: Record<BabScenario, BabScenarioMeta> = {
  slsa_verified: {
    id: 'slsa_verified',
    label: '1. 合规发布（SLSA Build L3 全通过）',
    badge: 'ADMITTED · VERIFIED PROVENANCE',
    tone: 'ok',
    attestation: '{"predicateType":"https://slsa.dev/provenance/v1","peerReviewed":true,"builder":"hermetic-trusted-ci","babCheck":"PASS"}',
    summary:
      '变更经第二名授权工程师完成代码评审并合入受控仓库，由隔离的可信构建基础设施编译产出镜像并附加加密溯源证明（SLSA Provenance）；部署前 BAB 准入闸门验签通过，允许 Borg / GKE 调度上线。',
    checks: [
      {
        id: 'review',
        stage: '1. 源码完整性与双人评审',
        control: 'Source Governance + Two-Person Rule',
        status: 'pass',
        detail: '所有代码与作业配置变更均经过独立第二人（Peer Reviewer）审批，源码版本历史可完整审计。',
      },
      {
        id: 'build',
        stage: '2. 隔离可验证构建（Hermetic Build）',
        control: 'Trusted Build Service (SLSA L3)',
        status: 'pass',
        detail: '在无人工干预的隔离构建机上从已评审源码编译，自动生成不可伪造的构建溯源签名（Provenance）。',
      },
      {
        id: 'bab',
        stage: '3. 部署期准入强制校验',
        control: 'Binary Authorization for Borg (BAB)',
        status: 'pass',
        detail: '验证二进制镜像哈希、SLSA 溯源签名、代码评审记录与作业配置全部满足生产安全基线。',
      },
      {
        id: 'prod',
        stage: '4. 生产调度与凭据签发',
        control: 'Borg / GKE Production Runtime',
        status: 'pass',
        detail: '工作负载获准上线并获得受控服务身份，具备从线上二进制反向溯源到具体代码提交的取证链。',
      },
    ],
  },
  unreviewed_insider: {
    id: 'unreviewed_insider',
    label: '2. 内部人单方面无评审提交',
    badge: 'DENY · MISSING PEER REVIEW',
    tone: 'block',
    attestation: '{"babCheck":"REJECT","reason":"unilateral_change_without_second_reviewer"}',
    summary:
      '模拟内部恶意人员或被盗用的工程师账号试图单方面提交后门代码并部署上线。由于缺少第二名授权工程师的代码评审签名，BAB 强制拦截上线，从机制上消除「单人越权访问用户数据」的内部人风险（Insider Risk）。',
    checks: [
      {
        id: 'review',
        stage: '1. 源码完整性与双人评审',
        control: 'Two-Person Rule',
        status: 'fail',
        detail: '检测到提交记录缺少独立第二人批准（Self-approved / Unreviewed），违反双人复核约束。',
      },
      {
        id: 'build',
        stage: '2. 隔离可验证构建',
        control: 'SLSA Provenance',
        status: 'fail',
        detail: '构建系统标注该制品源自未经评审的提交，不会为其签发生产级合规证明（Attestation）。',
      },
      {
        id: 'bab',
        stage: '3. 部署期准入强制校验',
        control: 'Binary Authorization for Borg (BAB)',
        status: 'fail',
        detail: 'BAB 检测到缺少合法代码评审证明，立即拒绝该版本部署至可接触用户数据的生产集群。',
      },
      {
        id: 'prod',
        stage: '4. 生产调度与告警',
        control: 'Borg / Security Operations',
        status: 'skipped',
        detail: '生产环境保持旧版洁净服务运行，并自动向服务负责人与安全运营团队发出越权尝试告警。',
      },
    ],
  },
  local_tampered_image: {
    id: 'local_tampered_image',
    label: '3. 绕过 CI：推送本地篡改镜像',
    badge: 'DENY · UNVERIFIED PROVENANCE',
    tone: 'block',
    attestation: '{"babCheck":"REJECT","reason":"missing_trusted_builder_signature"}',
    summary:
      '模拟攻击者在受控开发机本地编译植入后门的容器镜像，试图绕过源码库与 CI 流水线直接部署到生产集群。BAB 准入闸门因无法验证隔离构建机签发的加密溯源证明，直接弹回阻断。',
    checks: [
      {
        id: 'review',
        stage: '1. 源码完整性与双人评审',
        control: 'Source Governance',
        status: 'fail',
        detail: '恶意二进制与受控代码仓库中的任何已评审版本均无对应关系。',
      },
      {
        id: 'build',
        stage: '2. 隔离可验证构建',
        control: 'Trusted Build Service',
        status: 'fail',
        detail: '该制品在开发者本地构建，绕过了隔离可信构建服务，缺少 SLSA 构建溯源签名。',
      },
      {
        id: 'bab',
        stage: '3. 部署期准入强制校验',
        control: 'Binary Authorization for Borg (BAB)',
        status: 'fail',
        detail: '验签失败！BAB 拒绝调度任何没有可信构建机签名与合规策略证明的容器镜像。',
      },
      {
        id: 'prod',
        stage: '4. 生产调度与凭据签发',
        control: 'Borg Prime / GKE Admission',
        status: 'skipped',
        detail: '恶意镜像完全无法落地到生产节点，更无法获取生产 ALTS 服务身份证书。',
      },
    ],
  },
  config_drift: {
    id: 'config_drift',
    label: '4. 未授权作业配置变更（配置漂移）',
    badge: 'DENY · UNAPPROVED JOB CONFIG',
    tone: 'block',
    attestation: '{"babCheck":"REJECT","reason":"config_not_reviewed_for_sensitive_data_access"}',
    summary:
      '即使二进制镜像本身完全合法，攻击者若试图通过修改启动参数、挂载敏感用户数据路径或放宽安全标志来窃取数据，BAB 同样会对「生产作业配置（Job Configuration）」强制执行评审与溯源检查，拦截未授权配置漂移。',
    checks: [
      {
        id: 'review',
        stage: '1. 源码与二进制镜像校验',
        control: 'Binary Provenance',
        status: 'pass',
        detail: '二进制程序本身来自受控代码库与可信构建机（证明单看镜像签名还不够）。',
      },
      {
        id: 'build',
        stage: '2. 作业配置变更评审检查',
        control: 'Configuration Governance',
        status: 'fail',
        detail: '检测到生产作业配置（挂载敏感数据/环境变量/权限标志）未经同行评审擅自修改。',
      },
      {
        id: 'bab',
        stage: '3. 部署期准入强制校验',
        control: 'BAB Binary + Config Enforcement',
        status: 'fail',
        detail: 'BAB 同时校验二进制与配置两者的授权状态，因配置不合规拒绝变更发布。',
      },
      {
        id: 'prod',
        stage: '4. 生产环境维持基线',
        control: 'Borg / Policy Controller',
        status: 'skipped',
        detail: '敏感数据访问边界未被破坏，保留完整审计取证记录。',
      },
    ],
  },
}

function BabFlowPackets({ scenario, paused }: { scenario: BabScenario; paused: boolean }) {
  const mainPackets = useRef<Array<THREE.Mesh | null>>([])
  const bypassPacket = useRef<THREE.Mesh | null>(null)
  const clockRef = useRef(0)

  const pathFull = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.7, 0.25, 0),
        new THREE.Vector3(-2.35, 0.45, 0),
        new THREE.Vector3(0, 0.25, 0),
        new THREE.Vector3(2.35, 0.45, 0),
        new THREE.Vector3(4.7, 0.25, 0),
      ]),
    [],
  )

  const bypassCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-1.4, 2.35, 1.35),
        new THREE.Vector3(0.6, 2.05, 0.8),
        new THREE.Vector3(2.15, 0.35, 0.1),
      ),
    [],
  )

  useFrame((_, delta) => {
    if (!paused) clockRef.current += delta
    const t = clockRef.current

    mainPackets.current.forEach((m, i) => {
      if (!m) return
      if (scenario === 'local_tampered_image') {
        m.visible = false
        return
      }
      m.visible = true
      const p = (t * 0.36 + i / 3) % 1

      if (scenario === 'unreviewed_insider') {
        // Hits peer review gate around u = 0.24
        if (p < 0.6) {
          m.position.copy(pathFull.getPoint((p / 0.6) * 0.24))
          m.scale.setScalar(1)
        } else {
          const b = (p - 0.6) / 0.4
          m.position.set(-2.55 - b * 1.1, 0.45 + Math.sin(b * Math.PI) * 0.65, b * 0.9)
          m.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      } else if (scenario === 'config_drift') {
        // Passes build, hits BAB admission gate at u = 0.72
        if (p < 0.75) {
          m.position.copy(pathFull.getPoint((p / 0.75) * 0.72))
          m.scale.setScalar(1)
        } else {
          const b = (p - 0.75) / 0.25
          m.position.set(2.05 - b * 1.2, 0.45 + Math.sin(b * Math.PI) * 0.75, b * 0.95)
          m.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      } else {
        m.position.copy(pathFull.getPoint(p))
        m.scale.setScalar(1)
      }
    })

    if (bypassPacket.current) {
      bypassPacket.current.visible = scenario === 'local_tampered_image'
      if (scenario === 'local_tampered_image') {
        const p = (t * 0.62) % 1
        if (p < 0.68) {
          bypassPacket.current.position.copy(bypassCurve.getPoint(p / 0.68))
          bypassPacket.current.scale.setScalar(1.05)
        } else {
          const b = (p - 0.68) / 0.32
          bypassPacket.current.position.set(2.0 - b * 1.2, 0.55 + Math.sin(b * Math.PI) * 0.8, 0.2 + b * 1.1)
          bypassPacket.current.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      }
    }
  })

  const ok = scenario === 'slsa_verified'

  return (
    <group>
      <Line
        points={pathFull.getPoints(48)}
        color={ok ? '#14b8a6' : '#475569'}
        lineWidth={ok ? 2.4 : 1.5}
        dashed={!ok}
        dashSize={0.18}
        gapSize={0.1}
      />
      {scenario === 'local_tampered_image' && (
        <Line points={bypassCurve.getPoints(24)} color="#ef4444" lineWidth={2.2} dashed dashSize={0.16} gapSize={0.1} />
      )}

      {[0, 1, 2].map((i) => (
        <mesh
          key={`bab-p-${i}`}
          ref={(el) => {
            mainPackets.current[i] = el
          }}
        >
          <sphereGeometry args={[0.105, 18, 18]} />
          <meshStandardMaterial
            color={ok ? '#2dd4bf' : '#f87171'}
            emissive={ok ? '#14b8a6' : '#ef4444'}
            emissiveIntensity={1.35}
          />
        </mesh>
      ))}

      <mesh ref={bypassPacket}>
        <octahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={1.5} />
      </mesh>
    </group>
  )
}

function BabStage({ scenario, paused }: { scenario: BabScenario; paused: boolean }) {
  const babRingRef = useRef<THREE.Mesh | null>(null)
  const buildCoreRef = useRef<THREE.Mesh | null>(null)

  const reviewBlocked = scenario === 'unreviewed_insider'
  const babBlocked = scenario === 'local_tampered_image' || scenario === 'config_drift' || reviewBlocked
  const ok = scenario === 'slsa_verified'

  useFrame((_, delta) => {
    if (paused) return
    if (babRingRef.current) {
      babRingRef.current.rotation.z += delta * (babBlocked ? 1.8 : 0.65)
    }
    if (buildCoreRef.current) {
      buildCoreRef.current.rotation.y += delta * 0.6
    }
  })

  return (
    <>
      <color attach="background" args={['#08101e']} />
      <fog attach="fog" args={['#08101e', 14, 29]} />

      <ambientLight intensity={0.68} />
      <directionalLight position={[6, 9, 7]} intensity={1.35} color="#e2e8f0" />
      <pointLight position={[2.35, 1.4, 2.5]} intensity={1.3} color={babBlocked ? '#ef4444' : '#10b981'} distance={10} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.85, 0]}>
        <planeGeometry args={[20, 10]} />
        <meshStandardMaterial color="#0f172a" roughness={0.88} metalness={0.12} />
      </mesh>
      <ContactShadows position={[0, -0.83, 0]} opacity={0.45} scale={18} blur={2.4} far={4} />

      {/* 1. Source Repo */}
      <group position={[-4.7, 0.25, 0]}>
        <RoundedBox args={[0.95, 0.85, 0.9]} radius={0.1} smoothness={4}>
          <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.3} />
        </RoundedBox>
        <Html position={[0, -1.08, 0]} center distanceFactor={9.8}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">1. 受控源码库</div>
            <div className="text-[11px] text-slate-400">代码与作业配置</div>
          </div>
        </Html>
      </group>

      {/* 2. Mandatory Two-Person Peer Review */}
      <group position={[-2.35, 0.25, 0]}>
        <RoundedBox args={[0.92, 0.92, 0.88]} radius={0.1} smoothness={4}>
          <meshStandardMaterial
            color={reviewBlocked ? '#991b1b' : '#0369a1'}
            emissive={reviewBlocked ? '#ef4444' : '#0284c7'}
            emissiveIntensity={reviewBlocked ? 0.7 : 0.3}
            metalness={0.45}
            roughness={0.28}
          />
        </RoundedBox>
        <Html position={[0, 1.12, 0]} center distanceFactor={9.8}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">2. 双人代码评审</div>
            <div className="text-[11px]" style={{ color: reviewBlocked ? '#fca5a5' : '#7dd3fc' }}>
              {reviewBlocked ? '拦截 · 无第二人批准' : 'Two-Person Rule'}
            </div>
          </div>
        </Html>
      </group>

      {/* 3. Isolated Hermetic Builder (SLSA Provenance) */}
      <group position={[0, 0.25, 0]}>
        <mesh ref={buildCoreRef}>
          <cylinderGeometry args={[0.62, 0.62, 0.92, 6]} />
          <meshStandardMaterial
            color={scenario === 'local_tampered_image' ? '#475569' : '#0f766e'}
            emissive={scenario === 'local_tampered_image' ? '#000000' : '#0d9488'}
            emissiveIntensity={0.35}
            metalness={0.5}
            roughness={0.25}
          />
        </mesh>
        <Html position={[0, -1.08, 0]} center distanceFactor={9.8}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">3. 可信构建机 (SLSA)</div>
            <div className="text-[11px] text-teal-300">隔离编译 + 溯源签名</div>
          </div>
        </Html>
      </group>

      {/* Rogue Local Build Node when local_tampered_image is active */}
      {scenario === 'local_tampered_image' && (
        <group position={[-1.4, 2.4, 1.35]}>
          <RoundedBox args={[0.9, 0.55, 0.7]} radius={0.08} smoothness={4}>
            <meshStandardMaterial color="#991b1b" emissive="#ef4444" emissiveIntensity={0.65} />
          </RoundedBox>
          <Html position={[0, 0.68, 0]} center distanceFactor={9.8}>
            <div className="pointer-events-none whitespace-nowrap rounded-md border border-rose-500/50 bg-slate-900/95 px-2.5 py-1 text-center text-[11px] text-rose-200 shadow-lg">
              <div className="font-semibold">本地篡改镜像（绕过 CI）</div>
              <div className="text-[10px] text-rose-300">无 SLSA 可信构建签名</div>
            </div>
          </Html>
        </group>
      )}

      {/* 4. BAB Admission Gate */}
      <group position={[2.35, 0.25, 0]}>
        <mesh ref={babRingRef} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.78, 0.08, 16, 48]} />
          <meshStandardMaterial
            color={babBlocked ? '#ef4444' : '#10b981'}
            emissive={babBlocked ? '#dc2626' : '#10b981'}
            emissiveIntensity={1.15}
            metalness={0.5}
            roughness={0.2}
          />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.7, 36]} />
          <meshStandardMaterial
            color={babBlocked ? '#ef4444' : '#10b981'}
            transparent
            opacity={babBlocked ? 0.36 : 0.12}
            side={THREE.DoubleSide}
          />
        </mesh>
        <Html position={[0, 1.25, 0]} center distanceFactor={9.8}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">4. BAB 准入闸门</div>
            <div className="text-[11px]" style={{ color: babBlocked ? '#fca5a5' : '#6ee7b7' }}>
              {babBlocked ? '强制拒绝部署' : '验签通过 · 放行上线'}
            </div>
          </div>
        </Html>
      </group>

      {/* 5. Production Borg / GKE Cluster */}
      <group position={[4.7, 0.25, 0]}>
        <Float speed={paused ? 0 : 1.3} rotationIntensity={0.04} floatIntensity={0.1}>
          <RoundedBox args={[1.05, 1.0, 1.0]} radius={0.12} smoothness={4}>
            <meshStandardMaterial
              color={ok ? '#0f766e' : '#334155'}
              emissive={ok ? '#0d9488' : '#000000'}
              emissiveIntensity={0.35}
              metalness={0.45}
              roughness={0.28}
            />
          </RoundedBox>
        </Float>
        <Html position={[0, -1.08, 0]} center distanceFactor={9.8}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">5. Borg / GKE 生产</div>
            <div className="text-[11px] text-emerald-300">仅运行已授权代码</div>
          </div>
        </Html>
      </group>

      <BabFlowPackets scenario={scenario} paused={paused} />
    </>
  )
}

export default function SupplyChainBab3DDemo() {
  const [scenario, setScenario] = useState<BabScenario>('slsa_verified')
  const [paused, setPaused] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)

  const current = BAB_SCENARIOS[scenario]
  const bannerCls =
    current.tone === 'ok'
      ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
      : 'border-rose-500/30 bg-rose-500/12 text-rose-800 dark:text-rose-200'

  return (
    <div className="zt-lab-root not-content my-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Binary Authorization for Borg (BAB) 与 SLSA 软件供应链 3D 交互演示
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              演示 Google 如何防范内部人单方面越权（Insider Risk）与软件供应链投毒：切换 4 种部署场景，观察双人评审、隔离构建（SLSA）与 BAB 部署准入闸门的拦截效果。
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
          {(Object.keys(BAB_SCENARIOS) as BabScenario[]).map((k) => {
            const item = BAB_SCENARIOS[k]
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

            <DemoViewport className="h-[390px] bg-[#08101e] sm:h-[430px]" fullscreenTitle="BAB 与 SLSA 软件供应链防投毒 3D">
        <Canvas
          key={cameraKey}
          dpr={[1, 2]}
          camera={{ position: [0, 3.2, 11.8], fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <BabStage scenario={scenario} paused={paused} />
          <OrbitControls
            enablePan={false}
            minDistance={7}
            maxDistance={18}
            maxPolarAngle={Math.PI / 2 - 0.08}
            target={[0, 0.5, 0]}
          />
        </Canvas>
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs">
          BAB / SLSA 3D Pipeline · 拖拽旋转 / 滚轮缩放
        </div>
      </DemoViewport>

      <div className="space-y-4 p-4 sm:p-5">
        <div className={`space-y-1.5 rounded-lg border px-3.5 py-3 text-xs leading-relaxed ${bannerCls}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-black/10 px-2 py-0.5 font-mono text-[11px] font-bold dark:bg-white/10">
              {current.badge}
            </span>
            <span className="font-semibold">{current.label}</span>
          </div>
          <p>{current.summary}</p>
          <div className="overflow-x-auto text-[11px] opacity-90">
            <strong>Attestation / 校验载荷：</strong>
            <code className="ml-1 rounded bg-black/10 px-1.5 py-0.5 font-mono dark:bg-white/10">
              {current.attestation}
            </code>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {current.checks.map((c) => {
            const cls =
              c.status === 'pass'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : c.status === 'fail'
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
            const txt = c.status === 'pass' ? '通过' : c.status === 'fail' ? '阻断' : '未触发'
            return (
              <div
                key={c.id}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{c.stage}</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{c.control}</span>
                  <span className={`ml-auto rounded px-1.5 py-0.5 text-[11px] font-semibold ${cls}`}>{txt}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{c.detail}</p>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
