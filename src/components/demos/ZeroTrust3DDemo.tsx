import React, { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import DemoViewport from './DemoViewport'

type IdentityLevel = 'anonymous' | 'employee_mfa' | 'admin_fido2'
type DevicePosture = 'managed_compliant' | 'byod_unmanaged' | 'compromised'
type ResourceTier = 'public_docs' | 'internal_app' | 'prod_db'
type ContextRisk = 'normal' | 'unusual_geo' | 'anomalous_exfil'
type Decision = 'ALLOW' | 'STEP_UP' | 'DENY'
type StepStatus = 'pass' | 'warn' | 'fail'

interface EvalStep {
  id: string
  stage: string
  component: string
  status: StepStatus
  detail: string
}

interface EvaluationResult {
  steps: EvalStep[]
  decision: Decision
  ttl: string
  scope: string
  summary: string
}

interface Preset {
  id: string
  label: string
  identity: IdentityLevel
  device: DevicePosture
  resource: ResourceTier
  risk: ContextRisk
}

const PRESETS: Preset[] = [
  {
    id: 'standard',
    label: '常规合规访问',
    identity: 'employee_mfa',
    device: 'managed_compliant',
    resource: 'internal_app',
    risk: 'normal',
  },
  {
    id: 'privileged',
    label: '高敏生产运维 (JIT)',
    identity: 'admin_fido2',
    device: 'managed_compliant',
    resource: 'prod_db',
    risk: 'normal',
  },
  {
    id: 'stepup',
    label: '异地登录触发增强认证',
    identity: 'employee_mfa',
    device: 'managed_compliant',
    resource: 'internal_app',
    risk: 'unusual_geo',
  },
  {
    id: 'blocked',
    label: '高危终端硬阻断',
    identity: 'admin_fido2',
    device: 'compromised',
    resource: 'prod_db',
    risk: 'anomalous_exfil',
  },
]

const DECISION_COLORS: Record<Decision, string> = {
  ALLOW: '#10b981',
  STEP_UP: '#f59e0b',
  DENY: '#ef4444',
}

function evaluateZeroTrust(
  identity: IdentityLevel,
  device: DevicePosture,
  resource: ResourceTier,
  risk: ContextRisk,
): EvaluationResult {
  const steps: EvalStep[] = []

  if (identity === 'anonymous') {
    const passPublic = resource === 'public_docs'
    steps.push({
      id: 'idp',
      stage: '1. 身份显式验证',
      component: 'IdP / OIDC',
      status: passPublic ? 'warn' : 'fail',
      detail: passPublic
        ? '未登录会话，仅允许访问标记为公开的只读知识库资源。'
        : '缺少有效 OIDC/JWT 令牌，非公开资源必须先完成强身份认证。',
    })
  } else if (identity === 'employee_mfa') {
    steps.push({
      id: 'idp',
      stage: '1. 身份显式验证',
      component: 'IdP / OIDC + TOTP',
      status: 'pass',
      detail: '已通过 SSO 与 TOTP 双因素认证，主体身份为普通研发/运维成员。',
    })
  } else {
    steps.push({
      id: 'idp',
      stage: '1. 身份显式验证',
      component: 'IdP / FIDO2 硬件密钥',
      status: 'pass',
      detail: '已通过抗钓鱼硬件安全密钥（WebAuthn/FIDO2）强认证，具备特权申请资格。',
    })
  }

  if (device === 'managed_compliant') {
    steps.push({
      id: 'mdm',
      stage: '2. 终端安全姿态校验',
      component: 'MDM / EDR + mTLS',
      status: 'pass',
      detail: '持有有效企业设备证书，磁盘加密已开启，EDR 探针在线且无高危漏洞。',
    })
  } else if (device === 'byod_unmanaged') {
    steps.push({
      id: 'mdm',
      stage: '2. 终端安全姿态校验',
      component: 'MDM / EDR',
      status: resource === 'prod_db' ? 'fail' : 'warn',
      detail:
        resource === 'prod_db'
          ? '未纳管个人设备禁止访问核心生产数据库，触发硬件级策略拦截。'
          : '未纳管 BYOD 终端，策略降级为受限隔离会话或触发二次验证。',
    })
  } else {
    steps.push({
      id: 'mdm',
      stage: '2. 终端安全姿态校验',
      component: 'EDR 实时遥测',
      status: 'fail',
      detail: 'EDR 检测到未修复高危漏洞或异常提权进程，设备信任度归零。',
    })
  }

  if (risk === 'normal') {
    steps.push({
      id: 'risk',
      stage: '3. 实时上下文风险评分',
      component: 'UEBA / Risk Engine',
      status: 'pass',
      detail: '出口 IP、时段与历史行为基线吻合，当前会话风险等级：低。',
    })
  } else if (risk === 'unusual_geo') {
    steps.push({
      id: 'risk',
      stage: '3. 实时上下文风险评分',
      component: 'UEBA / Risk Engine',
      status: 'warn',
      detail: '检测到陌生地理位置或非常规代理出口，触发自适应风控：中风险。',
    })
  } else {
    steps.push({
      id: 'risk',
      stage: '3. 实时上下文风险评分',
      component: 'UEBA / Risk Engine',
      status: 'fail',
      detail: '检测到短时间高频枚举或批量敏感数据导出行为，触发高危告警。',
    })
  }

  let pdpStatus: StepStatus = 'pass'
  let pdpDetail = '满足 RBAC + ABAC 最小权限策略，允许签发短效访问凭证。'

  if (resource === 'public_docs') {
    if (risk === 'anomalous_exfil') {
      pdpStatus = 'fail'
      pdpDetail = '虽为公开文档，但异常自动化攻击特征触发边缘限流与阻断。'
    } else {
      pdpStatus = 'pass'
      pdpDetail = '公开文档资源，放行只读访问并持续记录边缘审计日志。'
    }
  } else if (resource === 'internal_app') {
    if (identity === 'anonymous' || device === 'compromised' || risk === 'anomalous_exfil') {
      pdpStatus = 'fail'
      pdpDetail = '身份、终端姿态或行为风险任一维度不合规，拒绝签发内部应用访问凭证。'
    } else if (device === 'byod_unmanaged' || risk === 'unusual_geo') {
      pdpStatus = 'warn'
      pdpDetail = '策略引擎要求触发 Step-Up 强认证，并限制为只读隔离浏览器会话。'
    } else {
      pdpStatus = 'pass'
      pdpDetail = '允许访问内部工单系统，仅授予当前任务所需最小 API Scope。'
    }
  } else {
    if (
      identity !== 'admin_fido2' ||
      device !== 'managed_compliant' ||
      risk === 'anomalous_exfil'
    ) {
      pdpStatus = 'fail'
      pdpDetail = '核心生产库仅允许「FIDO2 管理员 + 合规受管终端 + 正常基线」组合通过代理访问。'
    } else if (risk === 'unusual_geo') {
      pdpStatus = 'warn'
      pdpDetail = '高敏生产资源检测到异地访问，挂起会话并要求二次审批与硬件密钥触碰。'
    } else {
      pdpStatus = 'pass'
      pdpDetail = '符合即时特权（JIT）策略，经审计代理签发 10 分钟临时凭据并全程录屏。'
    }
  }

  steps.push({
    id: 'pdp',
    stage: '4. 控制平面策略计算',
    component: 'PDP (Policy Decision Point)',
    status: pdpStatus,
    detail: pdpDetail,
  })

  let decision: Decision = 'ALLOW'
  let ttl = '15 分钟短效 JWT'
  let scope = 'internal:scoped'
  let summary = ''

  if (pdpStatus === 'fail') {
    decision = 'DENY'
    ttl = '0（立即阻断）'
    scope = 'none'
    summary = 'PEP 零信任网关在数据平面直接阻断连接，并向 SIEM 推送高优先级告警。'
  } else if (pdpStatus === 'warn') {
    decision = 'STEP_UP'
    ttl = '5 分钟受限会话'
    scope = resource === 'prod_db' ? 'jit:pending-approval' : 'read-only:isolated'
    summary = 'PEP 挂起当前请求，要求完成 Step-Up 强认证或降级为隔离只读会话。'
  } else {
    decision = 'ALLOW'
    if (resource === 'public_docs') {
      ttl = '无状态只读'
      scope = 'public:read'
      summary = 'PEP 放行公开文档读取请求，保持边缘 WAF 与速率监控。'
    } else if (resource === 'internal_app') {
      ttl = '15 分钟短效 JWT'
      scope = 'internal:scoped-rw'
      summary = 'PEP 建立端到端 mTLS 隧道放行流量，并持续进行会话风险评估。'
    } else {
      ttl = '10 分钟 JIT 临时凭据'
      scope = 'prod-db:audited-session'
      summary = 'PEP 放行特权代理通道，禁用明文批量导出并在 10 分钟后自动回收权限。'
    }
  }

  steps.push({
    id: 'pep',
    stage: '5. 数据平面执行与持续校验',
    component: 'PEP (Zero Trust Gateway)',
    status: decision === 'ALLOW' ? 'pass' : decision === 'STEP_UP' ? 'warn' : 'fail',
    detail: summary,
  })

  return { steps, decision, ttl, scope, summary }
}

interface PacketStreamProps {
  decision: Decision
  paused: boolean
}

function PacketStream({ decision, paused }: PacketStreamProps) {
  const ingressRefs = useRef<Array<THREE.Mesh | null>>([])
  const egressRefs = useRef<Array<THREE.Mesh | null>>([])
  const telemetryRef = useRef<THREE.Mesh | null>(null)
  const clockRef = useRef(0)

  const ingressCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-4.1, 0.2, 0),
        new THREE.Vector3(-2.4, 0.85, 0.25),
        new THREE.Vector3(-0.6, 0.2, 0),
      ),
    [],
  )

  const egressCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-0.3, 0.2, 0),
        new THREE.Vector3(1.6, 0.85, -0.25),
        new THREE.Vector3(3.7, 0.2, 0),
      ),
    [],
  )

  const controlCurve = useMemo(
    () =>
      new THREE.LineCurve3(
        new THREE.Vector3(-0.45, 0.75, 0),
        new THREE.Vector3(-0.45, 2.25, 0),
      ),
    [],
  )

  const ingressPoints = useMemo(() => ingressCurve.getPoints(32), [ingressCurve])
  const egressPoints = useMemo(() => egressCurve.getPoints(32), [egressCurve])
  const controlPoints = useMemo(() => controlCurve.getPoints(12), [controlCurve])

  const accentColor = DECISION_COLORS[decision]

  useFrame((_, delta) => {
    if (!paused) {
      clockRef.current += delta
    }
    const tBase = clockRef.current

    ingressRefs.current.forEach((mesh, idx) => {
      if (!mesh) return
      const phase = (tBase * 0.45 + idx / 3) % 1
      if (decision === 'DENY' && phase > 0.75) {
        // Bounce deflected packet backward from PEP shield
        const bounce = (phase - 0.75) / 0.25
        mesh.position.set(
          -0.6 - bounce * 1.15,
          0.2 + Math.sin(bounce * Math.PI) * 0.65,
          bounce * 0.9,
        )
        mesh.scale.setScalar(Math.max(0.01, 1 - bounce * 0.8))
      } else {
        const pos = ingressCurve.getPoint(decision === 'DENY' ? phase / 0.75 : phase)
        mesh.position.copy(pos)
        mesh.scale.setScalar(1)
      }
    })

    egressRefs.current.forEach((mesh, idx) => {
      if (!mesh) return
      if (decision === 'DENY') {
        mesh.visible = false
        return
      }
      mesh.visible = true
      if (decision === 'STEP_UP') {
        // Orbit around PEP waiting for Step-Up verification
        const angle = tBase * 2.1 + idx * ((Math.PI * 2) / 3)
        mesh.position.set(
          -0.45 + Math.cos(angle) * 0.95,
          0.2 + Math.sin(angle * 2) * 0.18,
          Math.sin(angle) * 0.95,
        )
        mesh.scale.setScalar(0.8)
      } else {
        const phase = (tBase * 0.45 + idx / 3) % 1
        const pos = egressCurve.getPoint(phase)
        mesh.position.copy(pos)
        mesh.scale.setScalar(1)
      }
    })

    if (telemetryRef.current) {
      const pulse = (Math.sin(tBase * 3.4) + 1) / 2
      telemetryRef.current.position.copy(controlCurve.getPoint(pulse))
    }
  })

  return (
    <group>
      <Line points={ingressPoints} color="#64748b" lineWidth={1.6} dashed dashSize={0.18} gapSize={0.1} />
      <Line
        points={egressPoints}
        color={decision === 'DENY' ? '#475569' : accentColor}
        lineWidth={decision === 'ALLOW' ? 2.4 : 1.3}
        dashed={decision !== 'ALLOW'}
        dashSize={0.18}
        gapSize={0.12}
      />
      <Line points={controlPoints} color="#38bdf8" lineWidth={1.8} dashed dashSize={0.12} gapSize={0.08} />

      {[0, 1, 2].map((idx) => (
        <mesh
          key={`in-${idx}`}
          ref={(el) => {
            ingressRefs.current[idx] = el
          }}
        >
          <sphereGeometry args={[0.11, 20, 20]} />
          <meshStandardMaterial
            color={decision === 'DENY' ? '#f87171' : '#38bdf8'}
            emissive={decision === 'DENY' ? '#ef4444' : '#0ea5e9'}
            emissiveIntensity={1.2}
          />
        </mesh>
      ))}

      {[0, 1, 2].map((idx) => (
        <mesh
          key={`out-${idx}`}
          ref={(el) => {
            egressRefs.current[idx] = el
          }}
        >
          <sphereGeometry args={[0.11, 20, 20]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={1.3}
          />
        </mesh>
      ))}

      <mesh ref={telemetryRef}>
        <octahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.4} />
      </mesh>
    </group>
  )
}

interface SecurityStageProps {
  identity: IdentityLevel
  device: DevicePosture
  resource: ResourceTier
  decision: Decision
  paused: boolean
}

function SecurityStage({ identity, device, resource, decision, paused }: SecurityStageProps) {
  const pdpRef = useRef<THREE.Mesh | null>(null)
  const pepRingRef = useRef<THREE.Mesh | null>(null)
  const vaultRingRef = useRef<THREE.Mesh | null>(null)

  const decisionColor = DECISION_COLORS[decision]
  const clientColor =
    device === 'compromised'
      ? '#ef4444'
      : device === 'byod_unmanaged'
        ? '#f59e0b'
        : '#14b8a6'

  const resourceLabel =
    resource === 'public_docs'
      ? '公开文档层'
      : resource === 'internal_app'
        ? '内部工单应用'
        : '核心生产数据库'

  const identityLabel =
    identity === 'anonymous'
      ? '匿名终端'
      : identity === 'employee_mfa'
        ? '员工 · MFA'
        : '管理员 · FIDO2'

  useFrame((_, delta) => {
    if (paused) return
    if (pdpRef.current) {
      pdpRef.current.rotation.y += delta * 0.7
      pdpRef.current.rotation.x += delta * 0.25
    }
    if (pepRingRef.current) {
      pepRingRef.current.rotation.z += delta * (decision === 'ALLOW' ? 0.65 : 1.4)
    }
    if (vaultRingRef.current) {
      vaultRingRef.current.rotation.y -= delta * 0.55
    }
  })

  return (
    <>
      <color attach="background" args={['#09111f']} />
      <fog attach="fog" args={['#09111f', 11, 24]} />

      <ambientLight intensity={0.65} />
      <directionalLight position={[6, 8, 6]} intensity={1.3} color="#e2e8f0" />
      <pointLight position={[-0.45, 2.5, 2]} intensity={1.4} color="#38bdf8" distance={9} />
      <pointLight position={[-0.45, 0.3, 2]} intensity={1.2} color={decisionColor} distance={8} />

      {/* Ground architectural deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.78, 0]}>
        <planeGeometry args={[18, 10]} />
        <meshStandardMaterial color="#0f172a" roughness={0.85} metalness={0.15} />
      </mesh>
      <ContactShadows position={[0, -0.76, 0]} opacity={0.45} scale={14} blur={2.4} far={4} />

      {/* 1. Client / Endpoint Node */}
      <group position={[-4.2, 0.2, 0]}>
        <Float speed={paused ? 0 : 1.6} rotationIntensity={0.08} floatIntensity={0.18}>
          <RoundedBox args={[1.25, 1.05, 1.05]} radius={0.14} smoothness={4}>
            <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.3} />
          </RoundedBox>
          <mesh position={[0, 0.68, 0]}>
            <cylinderGeometry args={[0.22, 0.28, 0.14, 24]} />
            <meshStandardMaterial
              color={clientColor}
              emissive={clientColor}
              emissiveIntensity={0.9}
            />
          </mesh>
        </Float>
        <Html position={[0, -1.05, 0]} center distanceFactor={9}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">请求主体与终端</div>
            <div className="text-[11px] text-slate-400">{identityLabel}</div>
          </div>
        </Html>
      </group>

      {/* 2. Control Plane: PDP Policy Engine */}
      <group position={[-0.45, 2.5, 0]}>
        <mesh ref={pdpRef}>
          <octahedronGeometry args={[0.56, 0]} />
          <meshStandardMaterial
            color="#0ea5e9"
            emissive="#0284c7"
            emissiveIntensity={0.75}
            roughness={0.2}
            metalness={0.6}
          />
        </mesh>
        <Html position={[0, 0.92, 0]} center distanceFactor={9}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-sky-500/40 bg-slate-900/90 px-2.5 py-1 text-center text-xs text-sky-200 shadow-lg">
            <div className="font-semibold">控制平面 · PDP 策略引擎</div>
            <div className="text-[11px] text-sky-400/90">IdP + MDM + Risk Engine</div>
          </div>
        </Html>
      </group>

      {/* 3. Data Plane: PEP Zero Trust Gateway */}
      <group position={[-0.45, 0.2, 0]}>
        <mesh ref={pepRingRef} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.82, 0.08, 18, 48]} />
          <meshStandardMaterial
            color={decisionColor}
            emissive={decisionColor}
            emissiveIntensity={1.1}
            roughness={0.2}
            metalness={0.5}
          />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.74, 36]} />
          <meshStandardMaterial
            color={decisionColor}
            transparent
            opacity={decision === 'DENY' ? 0.38 : decision === 'STEP_UP' ? 0.22 : 0.1}
            side={THREE.DoubleSide}
          />
        </mesh>
        <Html position={[0, -1.08, 0]} center distanceFactor={9}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">数据平面 · PEP 网关</div>
            <div className="text-[11px]" style={{ color: decisionColor }}>
              {decision === 'ALLOW'
                ? 'mTLS 隧道放行'
                : decision === 'STEP_UP'
                  ? '挂起 · 需增强认证'
                  : '策略拦截 · 拒绝穿透'}
            </div>
          </div>
        </Html>
      </group>

      {/* 4. Protected Target Resource Vault */}
      <group position={[3.9, 0.2, 0]}>
        <Float speed={paused ? 0 : 1.4} rotationIntensity={0.05} floatIntensity={0.14}>
          <mesh position={[0, -0.25, 0]}>
            <cylinderGeometry args={[0.72, 0.72, 0.34, 32]} />
            <meshStandardMaterial color="#1e293b" metalness={0.45} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <cylinderGeometry args={[0.72, 0.72, 0.34, 32]} />
            <meshStandardMaterial color="#334155" metalness={0.45} roughness={0.3} />
          </mesh>
          {resource !== 'public_docs' && (
            <mesh position={[0, 0.53, 0]}>
              <cylinderGeometry args={[0.72, 0.72, 0.34, 32]} />
              <meshStandardMaterial
                color={resource === 'prod_db' ? '#0f766e' : '#0284c7'}
                emissive={resource === 'prod_db' ? '#0d9488' : '#0369a1'}
                emissiveIntensity={0.55}
                metalness={0.5}
                roughness={0.25}
              />
            </mesh>
          )}
        </Float>
        {resource === 'prod_db' && (
          <mesh ref={vaultRingRef} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
            <torusGeometry args={[1.08, 0.035, 12, 48]} />
            <meshStandardMaterial color="#2dd4bf" emissive="#14b8a6" emissiveIntensity={0.85} />
          </mesh>
        )}
        <Html position={[0, -1.05, 0]} center distanceFactor={9}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">受保护资产</div>
            <div className="text-[11px] text-teal-300">{resourceLabel}</div>
          </div>
        </Html>
      </group>

      <PacketStream decision={decision} paused={paused} />
    </>
  )
}

export default function ZeroTrust3DDemo() {
  const [identity, setIdentity] = useState<IdentityLevel>('employee_mfa')
  const [device, setDevice] = useState<DevicePosture>('managed_compliant')
  const [resource, setResource] = useState<ResourceTier>('internal_app')
  const [risk, setRisk] = useState<ContextRisk>('normal')
  const [paused, setPaused] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)

  const evaluation = useMemo(
    () => evaluateZeroTrust(identity, device, resource, risk),
    [identity, device, resource, risk],
  )

  const decisionBannerStyle =
    evaluation.decision === 'ALLOW'
      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
      : evaluation.decision === 'STEP_UP'
        ? 'bg-amber-500/14 text-amber-700 dark:text-amber-300 border-amber-500/30'
        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30'

  const decisionText =
    evaluation.decision === 'ALLOW'
      ? 'ALLOW · 建立 mTLS 隧道放行'
      : evaluation.decision === 'STEP_UP'
        ? 'STEP-UP · 挂起并触发增强认证'
        : 'DENY · 在 PEP 网关处阻断流量'

  const optionBtn = (active: boolean) =>
    `cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
      active
        ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-slate-950'
        : 'border-slate-300 bg-white text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
    }`

  return (
    <div className="zt-lab-root not-content my-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60">
      {/* Header & presets */}
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              零信任控制平面 / 数据平面 3D 交互演示
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              鼠标左键可 360° 拖拽旋转视角、滚轮缩放。切换下方请求上下文，实时观察 PDP 策略计算与 PEP 网关对数据包流向的动态控制。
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
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setIdentity(preset.identity)
                setDevice(preset.device)
                setResource(preset.resource)
                setRisk(preset.risk)
              }}
              className="cursor-pointer rounded-md bg-teal-600/10 px-2.5 py-1 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-600/20 dark:bg-teal-400/15 dark:text-teal-300 dark:hover:bg-teal-400/25"
            >
              预设：{preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3D Canvas Stage */}
            <DemoViewport className="h-[380px] bg-[#09111f] sm:h-[420px]" fullscreenTitle="零信任架构策略引擎 3D">
        <Canvas
          key={cameraKey}
          dpr={[1, 2]}
          camera={{ position: [0, 3.1, 9.6], fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <SecurityStage
            identity={identity}
            device={device}
            resource={resource}
            decision={evaluation.decision}
            paused={paused}
          />
          <OrbitControls
            enablePan={false}
            minDistance={5.5}
            maxDistance={15}
            maxPolarAngle={Math.PI / 2 - 0.08}
            target={[0, 0.7, 0]}
          />
        </Canvas>
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-slate-950/75 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs">
          Three.js + React Three Fiber · 拖拽旋转 / 滚轮缩放
        </div>
      </DemoViewport>

      {/* Controls & Evaluation Breakdown */}
      <div className="space-y-4 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              身份与认证强度（Identity）
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className={optionBtn(identity === 'anonymous')}
                onClick={() => setIdentity('anonymous')}
              >
                未认证匿名
              </button>
              <button
                type="button"
                className={optionBtn(identity === 'employee_mfa')}
                onClick={() => setIdentity('employee_mfa')}
              >
                员工 + TOTP MFA
              </button>
              <button
                type="button"
                className={optionBtn(identity === 'admin_fido2')}
                onClick={() => setIdentity('admin_fido2')}
              >
                管理员 + FIDO2 密钥
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              终端安全姿态（Device Posture）
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className={optionBtn(device === 'managed_compliant')}
                onClick={() => setDevice('managed_compliant')}
              >
                受管且合规
              </button>
              <button
                type="button"
                className={optionBtn(device === 'byod_unmanaged')}
                onClick={() => setDevice('byod_unmanaged')}
              >
                个人未纳管 BYOD
              </button>
              <button
                type="button"
                className={optionBtn(device === 'compromised')}
                onClick={() => setDevice('compromised')}
              >
                高危漏洞 / 失陷
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              目标资源密级（Resource）
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className={optionBtn(resource === 'public_docs')}
                onClick={() => setResource('public_docs')}
              >
                公开文档
              </button>
              <button
                type="button"
                className={optionBtn(resource === 'internal_app')}
                onClick={() => setResource('internal_app')}
              >
                内部工单系统
              </button>
              <button
                type="button"
                className={optionBtn(resource === 'prod_db')}
                onClick={() => setResource('prod_db')}
              >
                核心生产数据库
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              上下文行为风险（Context Risk）
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className={optionBtn(risk === 'normal')}
                onClick={() => setRisk('normal')}
              >
                常规基线行为
              </button>
              <button
                type="button"
                className={optionBtn(risk === 'unusual_geo')}
                onClick={() => setRisk('unusual_geo')}
              >
                异地陌生出口 IP
              </button>
              <button
                type="button"
                className={optionBtn(risk === 'anomalous_exfil')}
                onClick={() => setRisk('anomalous_exfil')}
              >
                异常批量导出特征
              </button>
            </div>
          </div>
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${decisionBannerStyle}`}
        >
          <span className="text-sm font-bold">{decisionText}</span>
          <div className="flex flex-wrap gap-4">
            <span>
              <strong>凭证有效期：</strong>
              {evaluation.ttl}
            </span>
            <span>
              <strong>授权范围：</strong>
              <code className="rounded bg-black/10 px-1.5 py-0.5 font-mono dark:bg-white/10">
                {evaluation.scope}
              </code>
            </span>
          </div>
        </div>

        <ol className="grid grid-cols-1 gap-2 p-0">
          {evaluation.steps.map((step) => {
            const tagCls =
              step.status === 'pass'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : step.status === 'warn'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            const tagLabel =
              step.status === 'pass' ? '通过' : step.status === 'warn' ? '需介入' : '拦截'

            return (
              <li
                key={step.id}
                className="list-none rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {step.stage}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {step.component}
                  </span>
                  <span className={`ml-auto rounded px-1.5 py-0.5 text-[11px] font-semibold ${tagCls}`}>
                    {tagLabel}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {step.detail}
                </p>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
