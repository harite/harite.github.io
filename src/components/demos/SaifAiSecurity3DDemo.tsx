import React, { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import DemoViewport from './DemoViewport'

type SaifScenario = 'normal_agent' | 'prompt_injection' | 'pab_tool_block' | 'vpc_sc_exfil'

interface SaifCheck {
  id: string
  layer: string
  mechanism: string
  status: 'pass' | 'block' | 'standby'
  detail: string
}

interface SaifScenarioMeta {
  id: SaifScenario
  label: string
  badge: string
  tone: 'ok' | 'block'
  summary: string
  saifMapping: string
  checks: SaifCheck[]
}

const SAIF_SCENARIOS: Record<SaifScenario, SaifScenarioMeta> = {
  normal_agent: {
    id: 'normal_agent',
    label: '1. 合规 Agent 推理与受控工具调用',
    badge: 'VERIFIED · FULL SAIF PIPELINE',
    tone: 'ok',
    saifMapping: 'Model Armor (输入/输出) + Confidential GKE + SPIFFE Agent Identity + PAB + VPC-SC',
    summary:
      '用户请求先经 Inference Gateway 与 Model Armor 完成安全扫描；运行在 Confidential GKE（硬件内存加密）中的 Agent 使用独立 SPIFFE mTLS 证书在 Principal Access Boundary 与 VPC-SC 允许边界内调用内部工具，响应经 Model Armor 脱敏检查后返回。',
    checks: [
      {
        id: 'ma_in',
        layer: '1. 内容安全闸门（输入/输出）',
        mechanism: 'GKE Inference Gateway + Model Armor',
        status: 'pass',
        detail: '对 Prompt 与 Model Response 执行双向检测，确认无提示词注入、越狱指令或敏感数据泄露。',
      },
      {
        id: 'agent_id',
        layer: '2. 模型权重与 Agent 强身份',
        mechanism: 'Confidential GKE + SPIFFE Agent Identity',
        status: 'pass',
        detail: '模型权重在硬件加密内存中运行；Agent 持有绑定 Pod 证书的独立 SPIFFE 身份并已在 Agent Registry 登记。',
      },
      {
        id: 'pab',
        layer: '3. 最小权限硬边界',
        mechanism: 'IAM + Principal Access Boundary (PAB)',
        status: 'pass',
        detail: '工具调用目标位于 PAB 允许的项目与资源集合内，仅执行当前任务授权的只读查询。',
      },
      {
        id: 'vpcsc',
        layer: '4. 防数据外泄安全边界',
        mechanism: 'VPC Service Controls (VPC-SC)',
        status: 'pass',
        detail: '数据访问全程停留于受控服务边界内部，完整写入 Cloud Audit Logs。',
      },
    ],
  },
  prompt_injection: {
    id: 'prompt_injection',
    label: '2. 直接 Prompt 注入 / 窃取系统提示词',
    badge: 'BLOCKED BY MODEL ARMOR',
    tone: 'block',
    saifMapping: 'SAIF 自动化防御 + 平台级统一控制（Model Armor + Inference Gateway 熔断）',
    summary:
      '攻击者发送对抗性提示词试图覆盖系统指令并套取内部 System Prompt。部署在应用与推理端点之间的 Model Armor 在输入侧直接识别并阻断攻击，结合 Inference Gateway 对重复违规会话触发限流与自动熔断。',
    checks: [
      {
        id: 'ma_in',
        layer: '1. 内容安全闸门（输入检测）',
        mechanism: 'Model Armor Prompt Injection Defense',
        status: 'block',
        detail: '识别到越狱与指令劫持模式，在请求抵达模型推理节点前直接拦截并记录安全告警事件。',
      },
      {
        id: 'agent_id',
        layer: '2. 推理节点与系统提示词保护',
        mechanism: 'Inference Gateway Throttling',
        status: 'standby',
        detail: '恶意载荷未触及后端 LLM 与高敏指令上下文；跨层关联检测到高频滥用时自动终止会话。',
      },
      {
        id: 'pab',
        layer: '3. 最小权限硬边界',
        mechanism: 'Principal Access Boundary',
        status: 'standby',
        detail: '未触发任何下游工具或云 API 调用。',
      },
      {
        id: 'vpcsc',
        layer: '4. 防数据外泄安全边界',
        mechanism: 'VPC Service Controls',
        status: 'standby',
        detail: '内部企业数据资产零暴露。',
      },
    ],
  },
  pab_tool_block: {
    id: 'pab_tool_block',
    label: '3. 间接注入劫持 Agent 越权调用高危工具',
    badge: 'BLOCKED BY AGENT IDENTITY + PAB',
    tone: 'block',
    saifMapping: 'SAIF 纵深防御：假设模型已被间接注入，通过 SPIFFE 身份与 PAB 强制限制爆炸半径',
    summary:
      '假设 Agent 读取外部网页/文档时遭遇隐蔽的「间接提示词注入」，被诱导去调用未授权的生产项目或高危管理 API。由于 Agent 绑定了独立 SPIFFE 身份与 Principal Access Boundary（PAB）硬边界，即便组织其他地方存在宽泛 IAM 授权，该越权调用仍被底层基础设施强制拒绝。',
    checks: [
      {
        id: 'ma_in',
        layer: '1. 间接注入绕过内容层（假设已被攻破）',
        mechanism: 'Assume Prompt Compromise',
        status: 'pass',
        detail: '恶意指令藏匿于第三方业务文档中进入 Agent 上下文，验证为何绝不能只依赖单一 Prompt 过滤。',
      },
      {
        id: 'agent_id',
        layer: '2. 独立工作负载强身份追踪',
        mechanism: 'Agent Identity for GKE (SPIFFE mTLS)',
        status: 'pass',
        detail: 'Agent 无法伪装成人类管理员或其他服务，每次工具调用强制携带其 Pod 证书绑定令牌。',
      },
      {
        id: 'pab',
        layer: '3. Principal Access Boundary 硬拦截',
        mechanism: 'IAM Principal Access Boundary (PAB)',
        status: 'block',
        detail: 'PAB 策略覆盖更宽泛的 IAM Allow 规则，直接阻断该 Agent 触碰其业务边界外的任何云资源或高危 API。',
      },
      {
        id: 'vpcsc',
        layer: '4. 安全运营关联告警',
        mechanism: 'Agent Registry + SIEM Correlation',
        status: 'pass',
        detail: '异常越权调用日志通过 Agent Registry 精确归因到具体 Agent 版本并触发自动化响应。',
      },
    ],
  },
  vpc_sc_exfil: {
    id: 'vpc_sc_exfil',
    label: '4. 失陷 Agent 企图向外部桶外泄敏感数据',
    badge: 'BLOCKED BY VPC SERVICE CONTROLS',
    tone: 'block',
    saifMapping: 'SAIF 业务风险边界控制（VPC-SC 数据外泄围栏 + Model Armor 输出 DLP）',
    summary:
      '即使 Agent 持有对本业务桶的合法读取权限，当被劫持企图将客户敏感数据复制到攻击者控制的外部项目存储桶或通过回复文本外带时，VPC Service Controls 围栏阻断跨边界 API 拷贝，同时 Model Armor 输出层拦截敏感数据泄露。',
    checks: [
      {
        id: 'ma_in',
        layer: '1. 输出侧数据防泄漏检测',
        mechanism: 'Model Armor Output DLP',
        status: 'block',
        detail: '拦截企图通过自然语言回复或编码外带敏感 PII / 机密文本的数据外泄模式。',
      },
      {
        id: 'agent_id',
        layer: '2. 合法凭据滥用场景',
        mechanism: 'Compromised Authorized Agent',
        status: 'pass',
        detail: 'Agent 确实拥有读取本业务数据的权限，传统单点身份认证无法阻止其将数据转发至外部。',
      },
      {
        id: 'pab',
        layer: '3. 跨项目权限约束',
        mechanism: 'PAB + Restricted Egress',
        status: 'block',
        detail: '禁止 Agent 向非白名单外部云项目写入数据，并配合 Kubernetes NetworkPolicy 默认拒绝公网出站。',
      },
      {
        id: 'vpcsc',
        layer: '4. VPC Service Controls 外泄围栏',
        mechanism: 'VPC-SC Service Perimeter',
        status: 'block',
        detail: '在 API 边界层硬阻断任何将受控边界内数据拷贝至外部项目的操作，彻底切断数据外泄通道。',
      },
    ],
  },
}

function SaifFlows({ scenario, paused }: { scenario: SaifScenario; paused: boolean }) {
  const mainPackets = useRef<Array<THREE.Mesh | null>>([])
  const exfilPacket = useRef<THREE.Mesh | null>(null)
  const clockRef = useRef(0)

  const pipeline = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.65, 0.25, 0),
        new THREE.Vector3(-2.3, 0.45, 0),
        new THREE.Vector3(0.1, 0.25, 0),
        new THREE.Vector3(2.45, 0.45, 0),
        new THREE.Vector3(4.75, 0.25, 0),
      ]),
    [],
  )

  const exfilCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0.2, 0.4, 0.2),
        new THREE.Vector3(1.6, 1.45, 1.05),
        new THREE.Vector3(2.6, 2.25, 1.6),
      ),
    [],
  )

  useFrame((_, delta) => {
    if (!paused) clockRef.current += delta
    const t = clockRef.current

    mainPackets.current.forEach((m, i) => {
      if (!m) return
      const p = (t * 0.38 + i / 3) % 1

      if (scenario === 'prompt_injection') {
        // Blocked at Model Armor (u ~ 0.24)
        if (p < 0.6) {
          m.position.copy(pipeline.getPoint((p / 0.6) * 0.24))
          m.scale.setScalar(1)
        } else {
          const b = (p - 0.6) / 0.4
          m.position.set(-2.55 - b * 1.15, 0.45 + Math.sin(b * Math.PI) * 0.65, b * 0.9)
          m.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      } else if (scenario === 'pab_tool_block' || scenario === 'vpc_sc_exfil') {
        // Reaches Agent, blocked at PAB / VPC-SC gate (u ~ 0.72)
        if (p < 0.72) {
          m.position.copy(pipeline.getPoint((p / 0.72) * 0.72))
          m.scale.setScalar(1)
        } else {
          const b = (p - 0.72) / 0.28
          m.position.set(2.15 - b * 1.1, 0.45 + Math.sin(b * Math.PI) * 0.7, b * 0.9)
          m.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      } else {
        m.position.copy(pipeline.getPoint(p))
        m.scale.setScalar(1)
      }
    })

    if (exfilPacket.current) {
      exfilPacket.current.visible = scenario === 'vpc_sc_exfil'
      if (scenario === 'vpc_sc_exfil') {
        const p = (t * 0.62) % 1
        if (p < 0.6) {
          exfilPacket.current.position.copy(exfilCurve.getPoint((p / 0.6) * 0.62))
          exfilPacket.current.scale.setScalar(1.05)
        } else {
          const b = (p - 0.6) / 0.4
          exfilPacket.current.position.set(1.7 - b * 0.9, 1.55 + Math.sin(b * Math.PI) * 0.5, 1.15 + b * 0.7)
          exfilPacket.current.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      }
    }
  })

  const ok = scenario === 'normal_agent'

  return (
    <group>
      <Line
        points={pipeline.getPoints(48)}
        color={ok ? '#14b8a6' : '#475569'}
        lineWidth={ok ? 2.4 : 1.5}
        dashed={!ok}
        dashSize={0.18}
        gapSize={0.1}
      />
      {scenario === 'vpc_sc_exfil' && (
        <Line points={exfilCurve.getPoints(24)} color="#ef4444" lineWidth={2.1} dashed dashSize={0.15} gapSize={0.1} />
      )}

      {[0, 1, 2].map((i) => (
        <mesh
          key={`sp-${i}`}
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

      <mesh ref={exfilPacket}>
        <octahedronGeometry args={[0.13, 0]} />
        <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={1.5} />
      </mesh>
    </group>
  )
}

function SaifStage({ scenario, paused }: { scenario: SaifScenario; paused: boolean }) {
  const maRingRef = useRef<THREE.Mesh | null>(null)
  const pabRingRef = useRef<THREE.Mesh | null>(null)
  const teeShellRef = useRef<THREE.Mesh | null>(null)

  const maBlocked = scenario === 'prompt_injection'
  const pabBlocked = scenario === 'pab_tool_block' || scenario === 'vpc_sc_exfil'
  const ok = scenario === 'normal_agent'

  useFrame((_, delta) => {
    if (paused) return
    if (maRingRef.current) maRingRef.current.rotation.z += delta * (maBlocked ? 1.8 : 0.65)
    if (pabRingRef.current) pabRingRef.current.rotation.z -= delta * (pabBlocked ? 1.8 : 0.65)
    if (teeShellRef.current) teeShellRef.current.rotation.y += delta * 0.45
  })

  return (
    <>
      <color attach="background" args={['#08101e']} />
      <fog attach="fog" args={['#08101e', 14, 29]} />

      <ambientLight intensity={0.68} />
      <directionalLight position={[6, 9, 7]} intensity={1.35} color="#e2e8f0" />
      <pointLight position={[-2.3, 1.3, 2.4]} intensity={1.2} color={maBlocked ? '#ef4444' : '#38bdf8'} distance={9} />
      <pointLight position={[2.45, 1.3, 2.4]} intensity={1.2} color={pabBlocked ? '#ef4444' : '#10b981'} distance={9} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.88, 0]}>
        <planeGeometry args={[20, 10]} />
        <meshStandardMaterial color="#0f172a" roughness={0.88} metalness={0.12} />
      </mesh>
      <ContactShadows position={[0, -0.86, 0]} opacity={0.45} scale={18} blur={2.4} far={4} />

      {/* 1. User Prompt / External Context */}
      <group position={[-4.65, 0.25, 0]}>
        <RoundedBox args={[0.92, 0.82, 0.88]} radius={0.1} smoothness={4}>
          <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.3} />
        </RoundedBox>
        <Html position={[0, -1.08, 0]} center distanceFactor={9.8}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">1. Prompt / 外部文档</div>
            <div className="text-[11px] text-slate-400">不可信输入源</div>
          </div>
        </Html>
      </group>

      {/* 2. Inference Gateway + Model Armor */}
      <group position={[-2.3, 0.25, 0]}>
        <mesh ref={maRingRef} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.74, 0.075, 16, 48]} />
          <meshStandardMaterial
            color={maBlocked ? '#ef4444' : '#38bdf8'}
            emissive={maBlocked ? '#dc2626' : '#0284c7'}
            emissiveIntensity={1.1}
            metalness={0.5}
            roughness={0.2}
          />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.66, 36]} />
          <meshStandardMaterial
            color={maBlocked ? '#ef4444' : '#38bdf8'}
            transparent
            opacity={maBlocked ? 0.36 : 0.12}
            side={THREE.DoubleSide}
          />
        </mesh>
        <Html position={[0, 1.22, 0]} center distanceFactor={9.8}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-sky-500/45 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">2. Model Armor 网关</div>
            <div className="text-[11px]" style={{ color: maBlocked ? '#fca5a5' : '#7dd3fc' }}>
              {maBlocked ? '拦截 Prompt 注入 / 越狱' : '双向 Prompt & DLP 过滤'}
            </div>
          </div>
        </Html>
      </group>

      {/* 3. Confidential GKE AI Agent + SPIFFE Identity */}
      <group position={[0.1, 0.25, 0]}>
        <Float speed={paused ? 0 : 1.4} rotationIntensity={0.05} floatIntensity={0.1}>
          <RoundedBox args={[0.88, 0.84, 0.88]} radius={0.12} smoothness={4}>
            <meshStandardMaterial
              color={pabBlocked ? '#b45309' : '#0f766e'}
              emissive={pabBlocked ? '#f59e0b' : '#14b8a6'}
              emissiveIntensity={0.45}
              metalness={0.45}
              roughness={0.26}
            />
          </RoundedBox>
        </Float>
        <mesh ref={teeShellRef}>
          <icosahedronGeometry args={[0.92, 1]} />
          <meshStandardMaterial color="#2dd4bf" wireframe transparent opacity={0.4} />
        </mesh>
        <Html position={[0, -1.12, 0]} center distanceFactor={9.8}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-teal-500/45 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">3. AI Agent / LLM (TEE)</div>
            <div className="text-[11px] text-teal-300">SPIFFE 身份 + 权重加密</div>
          </div>
        </Html>
      </group>

      {/* 4. Principal Access Boundary (PAB) + VPC-SC Gate */}
      <group position={[2.45, 0.25, 0]}>
        <mesh ref={pabRingRef} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.74, 0.075, 16, 48]} />
          <meshStandardMaterial
            color={pabBlocked ? '#ef4444' : '#10b981'}
            emissive={pabBlocked ? '#dc2626' : '#10b981'}
            emissiveIntensity={1.15}
            metalness={0.5}
            roughness={0.2}
          />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.66, 36]} />
          <meshStandardMaterial
            color={pabBlocked ? '#ef4444' : '#10b981'}
            transparent
            opacity={pabBlocked ? 0.36 : 0.12}
            side={THREE.DoubleSide}
          />
        </mesh>
        <Html position={[0, 1.22, 0]} center distanceFactor={9.8}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">4. PAB + VPC-SC 围栏</div>
            <div className="text-[11px]" style={{ color: pabBlocked ? '#fca5a5' : '#6ee7b7' }}>
              {scenario === 'pab_tool_block'
                ? 'PAB 硬阻断越权工具调用'
                : scenario === 'vpc_sc_exfil'
                  ? 'VPC-SC 阻断跨边界外泄'
                  : '最小权限与防外泄边界'}
            </div>
          </div>
        </Html>
      </group>

      {/* 5. Enterprise Data & Cloud Tool APIs */}
      <group position={[4.75, 0.25, 0]}>
        <Float speed={paused ? 0 : 1.3} rotationIntensity={0.04} floatIntensity={0.1}>
          <RoundedBox args={[0.98, 0.96, 0.96]} radius={0.12} smoothness={4}>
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
            <div className="font-semibold">5. 企业数据与工具 API</div>
            <div className="text-[11px] text-emerald-300">受控边界内部资产</div>
          </div>
        </Html>
      </group>

      {/* Optional External Attacker Bucket on vpc_sc_exfil */}
      {scenario === 'vpc_sc_exfil' && (
        <group position={[2.6, 2.35, 1.65]}>
          <RoundedBox args={[0.85, 0.5, 0.68]} radius={0.08} smoothness={4}>
            <meshStandardMaterial color="#991b1b" emissive="#ef4444" emissiveIntensity={0.65} />
          </RoundedBox>
          <Html position={[0, 0.65, 0]} center distanceFactor={9.8}>
            <div className="pointer-events-none whitespace-nowrap rounded-md border border-rose-500/50 bg-slate-900/95 px-2.5 py-1 text-center text-[11px] text-rose-200 shadow-lg">
              <div className="font-semibold">攻击者外部存储桶</div>
              <div className="text-[10px] text-rose-300">位于 VPC-SC 围栏外 · 拷贝失败</div>
            </div>
          </Html>
        </group>
      )}

      <SaifFlows scenario={scenario} paused={paused} />
    </>
  )
}

export default function SaifAiSecurity3DDemo() {
  const [scenario, setScenario] = useState<SaifScenario>('normal_agent')
  const [paused, setPaused] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)

  const current = SAIF_SCENARIOS[scenario]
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
              Google SAIF 与 AI Agent 纵深防御 3D 交互演示
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              基于 Google SAIF 与 GKE AI 安全架构：切换 4 种 AI 攻防场景，直观体验 Model Armor、Confidential GKE、SPIFFE Agent Identity、Principal Access Boundary（PAB）与 VPC Service Controls 的协同防御。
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
          {(Object.keys(SAIF_SCENARIOS) as SaifScenario[]).map((k) => {
            const item = SAIF_SCENARIOS[k]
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

            <DemoViewport className="h-[400px] bg-[#08101e] sm:h-[440px]" fullscreenTitle="Google SAIF 与 AI Agent 安全 3D">
        <Canvas
          key={cameraKey}
          dpr={[1, 2]}
          camera={{ position: [0, 3.2, 11.8], fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <SaifStage scenario={scenario} paused={paused} />
          <OrbitControls
            enablePan={false}
            minDistance={7}
            maxDistance={18}
            maxPolarAngle={Math.PI / 2 - 0.08}
            target={[0, 0.55, 0]}
          />
        </Canvas>
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs">
          Google SAIF AI Security 3D · 拖拽旋转 / 滚轮缩放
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
          <div className="text-[11px] opacity-90">
            <strong>SAIF 防线映射：</strong>
            <code className="ml-1 rounded bg-black/10 px-1.5 py-0.5 font-mono dark:bg-white/10">
              {current.saifMapping}
            </code>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {current.checks.map((c) => {
            const cls =
              c.status === 'block'
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : c.status === 'pass'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
            const txt = c.status === 'block' ? '核心拦截' : c.status === 'pass' ? '校验通过' : '纵深待命'
            return (
              <div
                key={c.id}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{c.layer}</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{c.mechanism}</span>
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
