import React, { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import DemoViewport from './DemoViewport'

type SegMode = 'flat_network' | 'ebpf_l3l4' | 'mesh_l7' | 'shadow_dryrun'

interface SegLayerCheck {
  id: string
  dimension: string
  tech: string
  status: 'safe' | 'warn' | 'breach'
  detail: string
}

interface SegModeMeta {
  id: SegMode
  label: string
  badge: string
  tone: 'ok' | 'warn' | 'breach'
  blastRadius: string
  summary: string
  policySnippet: string
  checks: SegLayerCheck[]
}

const SEG_MODES: Record<SegMode, SegModeMeta> = {
  flat_network: {
    id: 'flat_network',
    label: '1. 传统扁平内网（无微隔离）',
    badge: 'BREACHED · FULL LATERAL MOVEMENT',
    tone: 'breach',
    blastRadius: '5 / 5 节点全部沦陷（全内网失守）',
    summary:
      '假设 Web Frontend 因应用 0-day 漏洞被攻破：传统边界防火墙只守南北向入口，内网东西向完全互通。攻击者以内网主机为跳板扫描端口，畅通无阻地横向穿透订单服务、支付核心、用户主库乃至密钥管理服务。',
    policySnippet: '# 无默认拒绝策略：Pod / VM 内网全连通（ALLOW ANY -> ANY）',
    checks: [
      {
        id: 'l34',
        dimension: 'L3/L4 东西向网络控制',
        tech: '无（扁平 VPC / 仅外网边界防火墙）',
        status: 'breach',
        detail: '失陷前端可直接连接支付核心、数据库与 KMS 管理端口，横向扫描零阻力。',
      },
      {
        id: 'l7',
        dimension: 'L7 服务身份与方法级授权',
        tech: '无加密身份认证',
        status: 'breach',
        detail: '内网流量明文裸奔，下游服务仅凭内网 IP 隐式信任来访请求。',
      },
      {
        id: 'obs',
        dimension: '东西向异常观测',
        tech: '仅边界日志（盲区巨大）',
        status: 'breach',
        detail: '内网横向渗透流量不经过出口防火墙，SOC 难以在早期发现攻击扩散。',
      },
    ],
  },
  ebpf_l3l4: {
    id: 'ebpf_l3l4',
    label: '2. eBPF 内核态 L3/L4 微隔离（Cilium）',
    badge: 'L3/L4 CONTAINED · L7 GAP REMAINS',
    tone: 'warn',
    blastRadius: '1 节点失陷 + 合法下游面临 L7 滥用风险',
    summary:
      '启用 Cilium eBPF（如 GKE Dataplane V2）在 Linux 内核 socket/tc 层按加密工作负载身份执行「默认拒绝」：Web Frontend 指向支付核心、用户主库与 KMS 的非法连接在内核态线速直接丢弃；但对已放行端口的合法下游 Order API，纯 L3/L4 无法区分 GET 查询与恶意 DELETE 接口。',
    policySnippet: 'CiliumNetworkPolicy: fromEndpoints: [app=web] -> toEndpoints: [app=order] port: 8080/TCP',
    checks: [
      {
        id: 'l34',
        dimension: 'L3/L4 东西向网络控制',
        tech: 'Cilium eBPF（内核态零 Sidecar）',
        status: 'safe',
        detail: '直接基于工作负载身份而非漂移 IP 阻断非法东西向连接，Payment、DB、KMS 彻底不可达。',
      },
      {
        id: 'l7',
        dimension: 'L7 接口方法级授权',
        tech: '纯 L3/L4 策略（未启用 L7 代理）',
        status: 'warn',
        detail: '合法通道 Web -> Order(8080) 已放行，攻击者仍可能借此端口调用高危 DELETE / 批量导出接口。',
      },
      {
        id: 'obs',
        dimension: '零侵入流量测绘与审计',
        tech: 'Hubble (eBPF Socket Telemetry)',
        status: 'safe',
        detail: '内核态实时捕获被丢弃的非法连接尝试，第一时间触发内网横向扫描告警。',
      },
    ],
  },
  mesh_l7: {
    id: 'mesh_l7',
    label: '3. 无 Sidecar L7 微隔离（Istio Ambient / ALTS）',
    badge: 'ZERO TRUST · L4 mTLS + L7 METHOD ACL',
    tone: 'ok',
    blastRadius: '爆炸半径锁死在单节点（最小权限闭环）',
    summary:
      '组合「eBPF / ztunnel L4 SPIFFE mTLS」与「Waypoint Proxy / ALTS L7 方法级授权」：非法横向连接在 L4 直接阻断；即便在合法通道 Web -> Order 上，L7 策略仅放行 GET /v1/orders，攻击者伪造的 DELETE /v1/orders/all 或 /admin/export 在 Waypoint / ALTS 控制点被精准拦截。',
    policySnippet:
      'AuthorizationPolicy: principal="spiffe://cluster/ns/prod/sa/web" -> ALLOW methods:["GET"] paths:["/v1/orders"]',
    checks: [
      {
        id: 'l34',
        dimension: 'L4 传输加密与强身份',
        tech: 'Istio Ambient ztunnel / Google ALTS (SPIFFE mTLS)',
        status: 'safe',
        detail: '节点级轻量代理自动完成全链路 mTLS 双向认证，无需为每个 Pod 注入笨重 Sidecar。',
      },
      {
        id: 'l7',
        dimension: 'L7 方法与路径级微隔离',
        tech: 'Waypoint Proxy / ALTS RPC Method ACL',
        status: 'safe',
        detail: '精准放行 GET /v1/orders，拦截同一端口上的 DELETE / 管理导出等越权 API 调用。',
      },
      {
        id: 'obs',
        dimension: '全链路应用层可观测',
        tech: 'Hubble + OpenTelemetry L7 Traces',
        status: 'safe',
        detail: '精确记录攻击者身份、目标 HTTP/gRPC 方法与阻断原因，支撑毫秒级自动熔断。',
      },
    ],
  },
  shadow_dryrun: {
    id: 'shadow_dryrun',
    label: '4. 大厂落地必经：Hubble 测绘 + Shadow 演练',
    badge: 'OBSERVE & DRY-RUN · ZERO BUSINESS IMPACT',
    tone: 'warn',
    blastRadius: '上线演练阶段（零误杀业务，自动收敛最小策略）',
    summary:
      'Top 互联网公司落地微隔离最大的经验教训是：绝不能对存量业务直接开启默认拒绝！必须先通过 eBPF（Hubble）无侵入采集真实调用拓扑，自动生成最小权限候选策略，并在 Shadow / Audit 模式下模拟演练数周确认零误拦后，再分批切换强制阻断。',
    policySnippet: 'PolicyMode: AUDIT_DRY_RUN -> auto-learn(14d) -> verify(0 false-positives) -> ENFORCE',
    checks: [
      {
        id: 'l34',
        dimension: '1. 自动依赖拓扑测绘',
        tech: 'Hubble / eBPF Flow Discovery',
        status: 'safe',
        detail: '在内核态零代码改动采集全部真实服务间调用关系（包含定时任务与低频容灾链路）。',
      },
      {
        id: 'l7',
        dimension: '2. Shadow / Dry-Run 模拟阻断',
        tech: 'Audit Mode Policy Evaluation',
        status: 'warn',
        detail: '命中违规规则时仅记录「模拟拦截（Would-Block）」事件而不真断流，避免误杀隐蔽线上依赖。',
      },
      {
        id: 'obs',
        dimension: '3. 渐进式灰度切换强阻断',
        tech: 'Namespace / Ring Phased Rollout',
        status: 'safe',
        detail: '优先从核心支付/密钥区切入强阻断（Enforce），结合发布流水线持续维护策略与代码同步。',
      },
    ],
  },
}

function MicrosegStreams({ mode, paused }: { mode: SegMode; paused: boolean }) {
  const orderGoodRef = useRef<THREE.Mesh | null>(null)
  const orderBadRef = useRef<THREE.Mesh | null>(null)
  const lateralRefs = useRef<Array<THREE.Mesh | null>>([])
  const clockRef = useRef(0)

  const webToOrder = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-4.2, 0.35, 0),
        new THREE.Vector3(-2.1, 0.95, -0.9),
        new THREE.Vector3(-0.2, 0.35, -1.65),
      ),
    [],
  )

  const webToPayment = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-4.2, 0.3, 0),
        new THREE.Vector3(-2.1, 0.75, 0.95),
        new THREE.Vector3(-0.2, 0.3, 1.7),
      ),
    [],
  )

  const orderToAdmin = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0.35, 0.3, -1.65),
        new THREE.Vector3(2.2, 0.85, -1.55),
        new THREE.Vector3(4.0, 0.3, -1.45),
      ),
    [],
  )

  const paymentToDb = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0.35, 0.3, 1.7),
        new THREE.Vector3(2.2, 0.85, 1.6),
        new THREE.Vector3(4.0, 0.3, 1.5),
      ),
    [],
  )

  const webToDbDirect = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-4.0, 0.3, 0.1),
        new THREE.Vector3(0.2, 1.55, 0.75),
        new THREE.Vector3(4.0, 0.3, 1.45),
      ),
    [],
  )

  useFrame((_, delta) => {
    if (!paused) clockRef.current += delta
    const t = clockRef.current

    // Legitimate GET /v1/orders packet (Web -> Order)
    if (orderGoodRef.current) {
      const p = (t * 0.45) % 1
      orderGoodRef.current.position.copy(webToOrder.getPoint(p))
    }

    // Malicious DELETE /v1/orders/all packet (Web -> Order)
    if (orderBadRef.current) {
      const p = (t * 0.55 + 0.5) % 1
      if (mode === 'mesh_l7') {
        // Blocked right at Order API L7 Waypoint ring
        if (p < 0.72) {
          orderBadRef.current.position.copy(webToOrder.getPoint((p / 0.72) * 0.76))
          orderBadRef.current.scale.setScalar(1.0)
        } else {
          const b = (p - 0.72) / 0.28
          orderBadRef.current.position.set(-1.1 - b * 0.9, 0.8 + Math.sin(b * Math.PI) * 0.65, -1.35 - b * 0.6)
          orderBadRef.current.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      } else {
        orderBadRef.current.position.copy(webToOrder.getPoint(p))
        orderBadRef.current.scale.setScalar(mode === 'shadow_dryrun' ? 0.85 : 1.0)
      }
    }

    // Unauthorized lateral movement attempts: [0]=Web->Payment, [1]=Web->DB, [2]=Order->Admin, [3]=Payment->DB
    const curves = [webToPayment, webToDbDirect, orderToAdmin, paymentToDb]
    lateralRefs.current.forEach((m, idx) => {
      if (!m) return
      const p = (t * 0.52 + idx * 0.23) % 1

      if (mode === 'flat_network' || mode === 'shadow_dryrun') {
        m.visible = true
        m.position.copy(curves[idx].getPoint(p))
        m.scale.setScalar(mode === 'shadow_dryrun' ? 0.8 : 1.05)
      } else {
        // Blocked by eBPF / ztunnel: only Web->Payment and Web->DB attempt from compromised web, bounce early!
        if (idx >= 2) {
          m.visible = false
          return
        }
        m.visible = true
        if (p < 0.55) {
          m.position.copy(curves[idx].getPoint((p / 0.55) * 0.34))
          m.scale.setScalar(1.0)
        } else {
          const b = (p - 0.55) / 0.45
          const hit = curves[idx].getPoint(0.34)
          m.position.set(hit.x - b * 0.95, hit.y + Math.sin(b * Math.PI) * 0.6, hit.z + b * 0.7)
          m.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      }
    })
  })

  const l3Blocked = mode === 'ebpf_l3l4' || mode === 'mesh_l7'
  const dryRun = mode === 'shadow_dryrun'

  return (
    <group>
      {/* Authorized Web -> Order channel */}
      <Line
        points={webToOrder.getPoints(28)}
        color={mode === 'mesh_l7' ? '#10b981' : mode === 'ebpf_l3l4' ? '#f59e0b' : dryRun ? '#38bdf8' : '#ef4444'}
        lineWidth={2.3}
      />

      {/* Unauthorized lateral channels */}
      <Line
        points={webToPayment.getPoints(24)}
        color={dryRun ? '#f59e0b' : l3Blocked ? '#475569' : '#ef4444'}
        lineWidth={l3Blocked ? 1.3 : 2.1}
        dashed={l3Blocked || dryRun}
        dashSize={0.16}
        gapSize={0.1}
      />
      <Line
        points={webToDbDirect.getPoints(28)}
        color={dryRun ? '#f59e0b' : l3Blocked ? '#475569' : '#ef4444'}
        lineWidth={l3Blocked ? 1.2 : 1.9}
        dashed={l3Blocked || dryRun}
        dashSize={0.16}
        gapSize={0.1}
      />
      <Line
        points={orderToAdmin.getPoints(24)}
        color={dryRun ? '#38bdf8' : l3Blocked ? '#334155' : '#ef4444'}
        lineWidth={l3Blocked ? 1.1 : 1.9}
        dashed={l3Blocked || dryRun}
        dashSize={0.16}
        gapSize={0.1}
      />
      <Line
        points={paymentToDb.getPoints(24)}
        color={dryRun ? '#38bdf8' : l3Blocked ? '#334155' : '#ef4444'}
        lineWidth={l3Blocked ? 1.1 : 1.9}
        dashed={l3Blocked || dryRun}
        dashSize={0.16}
        gapSize={0.1}
      />

      {/* Good GET packet */}
      <mesh ref={orderGoodRef}>
        <sphereGeometry args={[0.1, 16, 16]} />
        <meshStandardMaterial color="#2dd4bf" emissive="#10b981" emissiveIntensity={1.35} />
      </mesh>

      {/* Bad DELETE L7 packet */}
      <mesh ref={orderBadRef}>
        <octahedronGeometry args={[0.115, 0]} />
        <meshStandardMaterial
          color={dryRun ? '#fbbf24' : '#f87171'}
          emissive={dryRun ? '#f59e0b' : '#ef4444'}
          emissiveIntensity={1.4}
        />
      </mesh>

      {/* Lateral attack packets */}
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={`lat-${i}`}
          ref={(el) => {
            lateralRefs.current[i] = el
          }}
        >
          <sphereGeometry args={[0.1, 16, 16]} />
          <meshStandardMaterial
            color={dryRun ? '#38bdf8' : '#f87171'}
            emissive={dryRun ? '#0ea5e9' : '#ef4444'}
            emissiveIntensity={1.35}
          />
        </mesh>
      ))}
    </group>
  )
}

function MicrosegStage({ mode, paused }: { mode: SegMode; paused: boolean }) {
  const ebpfRingRef = useRef<THREE.Mesh | null>(null)
  const waypointRef = useRef<THREE.Mesh | null>(null)

  const flat = mode === 'flat_network'
  const ebpf = mode === 'ebpf_l3l4'
  const mesh = mode === 'mesh_l7'
  const dryRun = mode === 'shadow_dryrun'

  useFrame((_, delta) => {
    if (paused) return
    if (ebpfRingRef.current) ebpfRingRef.current.rotation.y += delta * 0.75
    if (waypointRef.current) waypointRef.current.rotation.z -= delta * 1.0
  })

  return (
    <>
      <color attach="background" args={['#08101e']} />
      <fog attach="fog" args={['#08101e', 14, 29]} />

      <ambientLight intensity={0.68} />
      <directionalLight position={[6, 9, 7]} intensity={1.35} color="#e2e8f0" />
      <pointLight position={[-4.2, 1.5, 2.0]} intensity={1.2} color="#ef4444" distance={9} />
      <pointLight position={[0, 1.5, -1.6]} intensity={1.1} color={mesh ? '#10b981' : '#f59e0b'} distance={9} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.85, 0]}>
        <planeGeometry args={[20, 12]} />
        <meshStandardMaterial color="#0f172a" roughness={0.88} metalness={0.12} />
      </mesh>
      <ContactShadows position={[0, -0.83, 0]} opacity={0.45} scale={18} blur={2.4} far={4} />

      {/* 1. Compromised Entry Node: Web Frontend */}
      <group position={[-4.2, 0.25, 0]}>
        <RoundedBox args={[1.05, 0.9, 1.0]} radius={0.12} smoothness={4}>
          <meshStandardMaterial color="#991b1b" emissive="#ef4444" emissiveIntensity={0.65} metalness={0.4} roughness={0.28} />
        </RoundedBox>
        {(ebpf || mesh || dryRun) && (
          <mesh ref={ebpfRingRef} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.1, 0]}>
            <torusGeometry args={[1.05, 0.045, 14, 48]} />
            <meshStandardMaterial
              color={dryRun ? '#38bdf8' : '#2dd4bf'}
              emissive={dryRun ? '#0ea5e9' : '#14b8a6'}
              emissiveIntensity={1.1}
            />
          </mesh>
        )}
        <Html position={[0, -1.12, 0]} center distanceFactor={10.2}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-rose-500/60 bg-slate-900/95 px-2.5 py-1 text-center text-xs text-rose-100 shadow-lg">
            <div className="font-semibold">Web Frontend（已失陷）</div>
            <div className="text-[11px] text-rose-300">
              {ebpf || mesh ? 'eBPF / ztunnel 锁死出站' : dryRun ? 'Hubble 测绘异常出站' : '横向扫描全内网'}
            </div>
          </div>
        </Html>
      </group>

      {/* 2. Authorized Downstream: Order API */}
      <group position={[0.0, 0.25, -1.65]}>
        <Float speed={paused ? 0 : 1.3} rotationIntensity={0.04} floatIntensity={0.1}>
          <RoundedBox args={[1.0, 0.88, 0.95]} radius={0.12} smoothness={4}>
            <meshStandardMaterial
              color={flat ? '#991b1b' : ebpf ? '#b45309' : '#0f766e'}
              emissive={flat ? '#ef4444' : ebpf ? '#f59e0b' : '#14b8a6'}
              emissiveIntensity={0.45}
              metalness={0.45}
              roughness={0.28}
            />
          </RoundedBox>
        </Float>
        {mesh && (
          <mesh ref={waypointRef} position={[-0.72, 0, 0.25]} rotation={[0, Math.PI / 3, 0]}>
            <torusGeometry args={[0.56, 0.055, 14, 40]} />
            <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={1.15} />
          </mesh>
        )}
        <Html position={[0, 1.15, 0]} center distanceFactor={10.2}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">Order API（合法下游）</div>
            <div
              className="text-[11px]"
              style={{ color: flat ? '#fca5a5' : ebpf ? '#fcd34d' : mesh ? '#6ee7b7' : '#7dd3fc' }}
            >
              {mesh
                ? 'L7 Waypoint 仅放行 GET'
                : ebpf
                  ? '端口放行 · 缺 L7 方法拦截'
                  : dryRun
                    ? 'Shadow 标记非法 DELETE'
                    : '已被横向攻陷'}
            </div>
          </div>
        </Html>
      </group>

      {/* 3. Unauthorized Peer: Payment Core */}
      <group position={[0.0, 0.25, 1.75]}>
        <RoundedBox args={[1.0, 0.88, 0.95]} radius={0.12} smoothness={4}>
          <meshStandardMaterial
            color={flat ? '#991b1b' : '#0f766e'}
            emissive={flat ? '#ef4444' : '#0d9488'}
            emissiveIntensity={flat ? 0.6 : 0.3}
            metalness={0.45}
            roughness={0.28}
          />
        </RoundedBox>
        <Html position={[0, -1.08, 0]} center distanceFactor={10.2}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">Payment Core（支付核心）</div>
            <div className="text-[11px]" style={{ color: flat ? '#fca5a5' : dryRun ? '#fcd34d' : '#6ee7b7' }}>
              {flat ? '已被横向攻陷' : dryRun ? 'Shadow 记录越权探测' : 'eBPF 默认拒绝 · 安全'}
            </div>
          </div>
        </Html>
      </group>

      {/* 4. Highest Sensitivity: Admin / KMS Service */}
      <group position={[4.2, 0.25, -1.45]}>
        <RoundedBox args={[1.02, 0.95, 0.95]} radius={0.12} smoothness={4}>
          <meshStandardMaterial
            color={flat ? '#991b1b' : '#0369a1'}
            emissive={flat ? '#ef4444' : '#0284c7'}
            emissiveIntensity={flat ? 0.6 : 0.35}
            metalness={0.45}
            roughness={0.28}
          />
        </RoundedBox>
        <Html position={[0, 1.15, 0]} center distanceFactor={10.2}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">Admin / KMS 服务</div>
            <div className="text-[11px]" style={{ color: flat ? '#fca5a5' : '#7dd3fc' }}>
              {flat ? '密钥权限沦陷' : '完全隔离 · 零可达'}
            </div>
          </div>
        </Html>
      </group>

      {/* 5. Backend User Database */}
      <group position={[4.2, 0.25, 1.55]}>
        <mesh>
          <cylinderGeometry args={[0.62, 0.62, 0.92, 32]} />
          <meshStandardMaterial
            color={flat ? '#991b1b' : '#0f766e'}
            emissive={flat ? '#ef4444' : '#0d9488'}
            emissiveIntensity={flat ? 0.6 : 0.3}
            metalness={0.45}
            roughness={0.28}
          />
        </mesh>
        <Html position={[0, -1.08, 0]} center distanceFactor={10.2}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">User Database（用户主库）</div>
            <div className="text-[11px]" style={{ color: flat ? '#fca5a5' : '#6ee7b7' }}>
              {flat ? '主库拖库沦陷' : '拒绝前端直连 · 安全'}
            </div>
          </div>
        </Html>
      </group>

      <MicrosegStreams mode={mode} paused={paused} />
    </>
  )
}

export default function Microsegmentation3DDemo() {
  const [mode, setMode] = useState<SegMode>('flat_network')
  const [paused, setPaused] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)

  const current = SEG_MODES[mode]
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
              东西向微隔离爆炸半径 3D 攻防对比演示
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              假设边缘 Web Frontend 已被攻破：切换以下 4 种架构，直观对比「扁平内网」「eBPF L3/L4（Cilium）」「无 Sidecar L7（Istio Ambient / ALTS）」与「Hubble + Shadow 灰度演练」的横向阻断效果。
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
          {(Object.keys(SEG_MODES) as SegMode[]).map((k) => {
            const item = SEG_MODES[k]
            const active = mode === k
            return (
              <button
                key={k}
                type="button"
                onClick={() => setMode(k)}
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

            <DemoViewport className="h-[400px] bg-[#08101e] sm:h-[440px]" fullscreenTitle="东西向微隔离架构对比 3D">
        <Canvas
          key={cameraKey}
          dpr={[1, 2]}
          camera={{ position: [0, 4.4, 11.4], fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <MicrosegStage mode={mode} paused={paused} />
          <OrbitControls
            enablePan={false}
            minDistance={7}
            maxDistance={18}
            maxPolarAngle={Math.PI / 2 - 0.08}
            target={[0, 0.25, 0]}
          />
        </Canvas>
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs">
          East-West Microsegmentation 3D · 拖拽旋转 / 滚轮缩放
        </div>
      </DemoViewport>

      <div className="space-y-4 p-4 sm:p-5">
        <div className={`space-y-1.5 rounded-lg border px-3.5 py-3 text-xs leading-relaxed ${bannerCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-black/10 px-2 py-0.5 font-mono text-[11px] font-bold dark:bg-white/10">
                {current.badge}
              </span>
              <span className="font-semibold">{current.label}</span>
            </div>
            <span className="font-semibold">爆炸半径：{current.blastRadius}</span>
          </div>
          <p>{current.summary}</p>
          <div className="overflow-x-auto text-[11px] opacity-90">
            <strong>策略规则示意：</strong>
            <code className="ml-1 rounded bg-black/10 px-1.5 py-0.5 font-mono dark:bg-white/10">
              {current.policySnippet}
            </code>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {current.checks.map((c) => {
            const cls =
              c.status === 'safe'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : c.status === 'warn'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            const txt = c.status === 'safe' ? '有效防护' : c.status === 'warn' ? '部分缺口 / 演练' : '高危失守'
            return (
              <div
                key={c.id}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{c.dimension}</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{c.tech}</span>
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
