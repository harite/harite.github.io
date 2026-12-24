import React, { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import DemoViewport from './DemoViewport'

type NetworkOrigin = 'coffee_shop' | 'home_isp' | 'corp_wifi'
type UserAuth = 'stolen_pwd_only' | 'sso_totp' | 'sso_titan_fido2'
type DeviceState = 'corp_compliant' | 'corp_outdated' | 'byod_unmanaged' | 'unknown_no_cert'
type TargetApp = 'internal_wiki' | 'code_repo' | 'prod_vm_ssh'
type Verdict = 'ALLOW' | 'ISOLATED_DLP' | 'DENY'

interface BeyondCorpEval {
  trustTier: number
  trustLabel: string
  verdict: Verdict
  verdictTitle: string
  celExpression: string
  proxyAction: string
  checks: Array<{
    id: string
    name: string
    component: string
    status: 'pass' | 'warn' | 'fail'
    detail: string
  }>
}

interface Preset {
  id: string
  label: string
  network: NetworkOrigin
  auth: UserAuth
  device: DeviceState
  app: TargetApp
}

const PRESETS: Preset[] = [
  {
    id: 'coffee_code',
    label: '咖啡厅无 VPN 访问代码库',
    network: 'coffee_shop',
    auth: 'sso_titan_fido2',
    device: 'corp_compliant',
    app: 'code_repo',
  },
  {
    id: 'iap_ssh',
    label: 'IAP 加密隧道 SSH 运维 VM',
    network: 'home_isp',
    auth: 'sso_titan_fido2',
    device: 'corp_compliant',
    app: 'prod_vm_ssh',
  },
  {
    id: 'byod_dlp',
    label: '外包 BYOD 受限浏览 + DLP',
    network: 'coffee_shop',
    auth: 'sso_totp',
    device: 'byod_unmanaged',
    app: 'internal_wiki',
  },
  {
    id: 'stolen_cred',
    label: '办公网失窃密码无设备证书',
    network: 'corp_wifi',
    auth: 'stolen_pwd_only',
    device: 'unknown_no_cert',
    app: 'code_repo',
  },
]

const VERDICT_COLORS: Record<Verdict, string> = {
  ALLOW: '#10b981',
  ISOLATED_DLP: '#f59e0b',
  DENY: '#ef4444',
}

function evaluateBeyondCorp(
  network: NetworkOrigin,
  auth: UserAuth,
  device: DeviceState,
  app: TargetApp,
): BeyondCorpEval {
  // Network never grants implicit trust in BeyondCorp!
  let trustTier = 0
  if (device === 'corp_compliant' && auth === 'sso_titan_fido2') trustTier = 3
  else if (device === 'corp_compliant' && auth === 'sso_totp') trustTier = 2
  else if (device === 'corp_outdated' && auth !== 'stolen_pwd_only') trustTier = 1
  else if (device === 'byod_unmanaged' && auth !== 'stolen_pwd_only') trustTier = 1
  else trustTier = 0

  const trustLabel =
    trustTier === 3
      ? 'Tier 3 · 高信任受管终端 + 抗钓鱼密钥'
      : trustTier === 2
        ? 'Tier 2 · 受管终端 + 标准 MFA'
        : trustTier === 1
          ? 'Tier 1 · 低信任 / 待修复或未纳管终端'
          : 'Tier 0 · 不可信（缺设备证书或弱认证）'

  const checks: BeyondCorpEval['checks'] = [
    {
      id: 'net',
      name: '1. 接入网络去特权化',
      component: 'Unprivileged Network',
      status: 'pass',
      detail:
        network === 'corp_wifi'
          ? '尽管来自公司办公 Wi-Fi，BeyondCorp 仍将其视同公共咖啡厅网络——不赋予任何隐式内网特权。'
          : network === 'coffee_shop'
            ? '用户位于公共咖啡厅 Wi-Fi，无需拨号 VPN，直接通过公网 HTTPS 连接全球 Access Proxy。'
            : '用户位于家庭宽带，所有请求统一走 TLS 加密通道汇聚至 Identity-Aware Proxy。',
    },
    {
      id: 'auth',
      name: '2. 用户单点登录与强认证',
      component: 'Cloud Identity / SSO + FIDO2',
      status: auth === 'sso_titan_fido2' ? 'pass' : auth === 'sso_totp' ? 'warn' : 'fail',
      detail:
        auth === 'sso_titan_fido2'
          ? '已通过 SSO 与抗钓鱼硬件安全密钥（Titan Security Key / FIDO2）验证。'
          : auth === 'sso_totp'
            ? '已完成 SSO + 一次性动态口令（TOTP），满足中低敏应用认证要求。'
            : '仅有静态密码凭据（模拟钓鱼泄露账号），未通过强多因素认证。',
    },
    {
      id: 'inv',
      name: '3. 设备资产清单与信任推理',
      component: 'Device Inventory + Trust Inferer',
      status:
        device === 'corp_compliant'
          ? 'pass'
          : device === 'unknown_no_cert'
            ? 'fail'
            : 'warn',
      detail:
        device === 'corp_compliant'
          ? 'Endpoint Verification 验证持有有效企业设备证书、全盘加密开启且 OS 补丁最新。'
          : device === 'corp_outdated'
            ? '设备已登记在企业资产库，但检测到系统安全补丁过期，Trust Inferer 自动下调信任等级至 Tier 1。'
            : device === 'byod_unmanaged'
              ? '个人未纳管终端，未录入企业硬件资产库，仅可进入 Chrome 受保护配置文件（Protected Profile）。'
              : '未检测到有效硬件/企业设备证书，Device Inventory 无此终端记录，信任度归零。',
    },
  ]

  let verdict: Verdict = 'DENY'
  let verdictTitle = 'DENY · Access Proxy / IAP 拒绝访问'
  let proxyAction = '在边缘代理直接返回 403，后端应用完全不可见'
  let celExpression = ''

  if (app === 'internal_wiki') {
    celExpression =
      'device.is_corp_owned_device && device.encryption_status == DeviceEncryptionStatus.ENCRYPTED || origin.chrome_protected_profile'
    if (trustTier >= 2) {
      verdict = 'ALLOW'
      verdictTitle = 'ALLOW · 无 VPN 直连内部知识库'
      proxyAction = 'IAP 放行 HTTPS 会话并附加已签名用户身份头'
    } else if (trustTier === 1) {
      verdict = 'ISOLATED_DLP'
      verdictTitle = 'ISOLATED · Chrome 隔离模式 + DLP 禁止复制下载'
      proxyAction = '允许只读访问，但由 Chrome Enterprise Premium 拦截下载/剪贴板外泄'
    } else {
      verdict = 'DENY'
      verdictTitle = 'DENY · 缺少强认证与有效设备上下文'
      proxyAction = 'Access Proxy 阻断连接并记录 Context-Aware Access 审计日志'
    }
  } else if (app === 'code_repo') {
    celExpression =
      'device.is_corp_owned_device == true && device.os_version >= "up_to_date" && auth.fido2_verified == true'
    if (trustTier >= 2) {
      verdict = 'ALLOW'
      verdictTitle = 'ALLOW · 授权访问核心代码仓库'
      proxyAction = 'Access Proxy 建立加密反向代理通道并持续复核设备健康态'
    } else {
      verdict = 'DENY'
      verdictTitle = 'DENY · 核心代码库要求受管合规设备（Tier ≥ 2）'
      proxyAction =
        device === 'corp_outdated'
          ? '已拦截：提示用户先升级 OS 安全补丁以恢复 Tier 2/3 信任等级'
          : '已拦截：即使身处公司 Wi-Fi 且密码正确，缺少受管设备证书依然无法访问'
    }
  } else {
    // prod_vm_ssh
    celExpression =
      'roles/iap.tunnelResourceAccessor && destination.port == 22 && device.is_corp_owned_device && auth.fido2_verified'
    if (trustTier === 3) {
      verdict = 'ALLOW'
      verdictTitle = 'ALLOW · 建立 IAP TCP 加密隧道（免公网 IP SSH）'
      proxyAction = 'IAP 通过 HTTPS 隧道封装 SSH 流量直达内网 VM 22 端口，全程审计'
    } else {
      verdict = 'DENY'
      verdictTitle = 'DENY · 生产 VM SSH 强制要求 Tier 3（受管合规 + FIDO2）'
      proxyAction = 'IAP 拒绝创建 TCP Forwarding 隧道，目标 VM 无公网 IP 彻底隐身'
    }
  }

  checks.push({
    id: 'ace',
    name: '4. 策略裁决与代理执行',
    component: 'Access Context Manager + IAP',
    status: verdict === 'ALLOW' ? 'pass' : verdict === 'ISOLATED_DLP' ? 'warn' : 'fail',
    detail: proxyAction,
  })

  return { trustTier, trustLabel, verdict, verdictTitle, celExpression, proxyAction, checks }
}

function BeyondCorpFlows({ verdict, paused }: { verdict: Verdict; paused: boolean }) {
  const clientToProxy = useRef<Array<THREE.Mesh | null>>([])
  const proxyToApp = useRef<Array<THREE.Mesh | null>>([])
  const controlPulse = useRef<THREE.Mesh | null>(null)
  const clockRef = useRef(0)

  const inCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-4.2, 0.25, 0),
        new THREE.Vector3(-2.3, 0.9, 0.3),
        new THREE.Vector3(-0.55, 0.25, 0),
      ),
    [],
  )

  const outCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-0.05, 0.25, 0),
        new THREE.Vector3(2.0, 0.9, -0.3),
        new THREE.Vector3(4.0, 0.25, 0),
      ),
    [],
  )

  const ctrlCurve = useMemo(
    () =>
      new THREE.LineCurve3(
        new THREE.Vector3(-0.3, 0.85, 0),
        new THREE.Vector3(-0.3, 2.3, 0),
      ),
    [],
  )

  const inPts = useMemo(() => inCurve.getPoints(28), [inCurve])
  const outPts = useMemo(() => outCurve.getPoints(28), [outCurve])
  const ctrlPts = useMemo(() => ctrlCurve.getPoints(12), [ctrlCurve])
  const color = VERDICT_COLORS[verdict]

  useFrame((_, delta) => {
    if (!paused) clockRef.current += delta
    const t = clockRef.current

    clientToProxy.current.forEach((m, i) => {
      if (!m) return
      const p = (t * 0.45 + i / 3) % 1
      if (verdict === 'DENY' && p > 0.72) {
        const b = (p - 0.72) / 0.28
        m.position.set(-0.55 - b * 1.25, 0.25 + Math.sin(b * Math.PI) * 0.7, b * 0.9)
        m.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
      } else {
        m.position.copy(inCurve.getPoint(verdict === 'DENY' ? p / 0.72 : p))
        m.scale.setScalar(1)
      }
    })

    proxyToApp.current.forEach((m, i) => {
      if (!m) return
      if (verdict === 'DENY') {
        m.visible = false
        return
      }
      m.visible = true
      const p = (t * (verdict === 'ISOLATED_DLP' ? 0.3 : 0.48) + i / 3) % 1
      m.position.copy(outCurve.getPoint(p))
      m.scale.setScalar(verdict === 'ISOLATED_DLP' ? 0.78 : 1)
    })

    if (controlPulse.current) {
      const s = (Math.sin(t * 3.5) + 1) / 2
      controlPulse.current.position.copy(ctrlCurve.getPoint(s))
    }
  })

  return (
    <group>
      <Line points={inPts} color="#64748b" lineWidth={1.6} dashed dashSize={0.18} gapSize={0.1} />
      <Line
        points={outPts}
        color={verdict === 'DENY' ? '#334155' : color}
        lineWidth={verdict === 'ALLOW' ? 2.4 : 1.5}
        dashed={verdict !== 'ALLOW'}
        dashSize={0.16}
        gapSize={0.1}
      />
      <Line points={ctrlPts} color="#38bdf8" lineWidth={1.8} dashed dashSize={0.12} gapSize={0.08} />

      {[0, 1, 2].map((i) => (
        <mesh
          key={`c2p-${i}`}
          ref={(el) => {
            clientToProxy.current[i] = el
          }}
        >
          <sphereGeometry args={[0.105, 18, 18]} />
          <meshStandardMaterial
            color={verdict === 'DENY' ? '#f87171' : '#38bdf8'}
            emissive={verdict === 'DENY' ? '#ef4444' : '#0ea5e9'}
            emissiveIntensity={1.25}
          />
        </mesh>
      ))}

      {[0, 1, 2].map((i) => (
        <mesh
          key={`p2a-${i}`}
          ref={(el) => {
            proxyToApp.current[i] = el
          }}
        >
          <sphereGeometry args={[0.105, 18, 18]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.3} />
        </mesh>
      ))}

      <mesh ref={controlPulse}>
        <octahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.4} />
      </mesh>
    </group>
  )
}

function BeyondCorpStage({
  network,
  device,
  app,
  evalResult,
  paused,
}: {
  network: NetworkOrigin
  device: DeviceState
  app: TargetApp
  evalResult: BeyondCorpEval
  paused: boolean
}) {
  const infererRef = useRef<THREE.Mesh | null>(null)
  const proxyRingRef = useRef<THREE.Mesh | null>(null)
  const certRingRef = useRef<THREE.Mesh | null>(null)

  const vColor = VERDICT_COLORS[evalResult.verdict]
  const certColor =
    device === 'corp_compliant'
      ? '#10b981'
      : device === 'unknown_no_cert'
        ? '#ef4444'
        : '#f59e0b'

  const netLabel =
    network === 'coffee_shop'
      ? '咖啡厅公网 Wi-Fi'
      : network === 'home_isp'
        ? '家庭宽带'
        : '公司办公 Wi-Fi（无特权）'

  const appLabel =
    app === 'internal_wiki'
      ? '内部知识库 (HTTPS)'
      : app === 'code_repo'
        ? '核心代码仓库 (HTTPS)'
        : '无公网 IP 生产 VM (SSH)'

  useFrame((_, delta) => {
    if (paused) return
    if (infererRef.current) {
      infererRef.current.rotation.y += delta * 0.7
      infererRef.current.rotation.x += delta * 0.25
    }
    if (proxyRingRef.current) {
      proxyRingRef.current.rotation.z += delta * (evalResult.verdict === 'ALLOW' ? 0.65 : 1.5)
    }
    if (certRingRef.current) {
      certRingRef.current.rotation.y -= delta * 0.8
    }
  })

  return (
    <>
      <color attach="background" args={['#08101e']} />
      <fog attach="fog" args={['#08101e', 12, 26]} />

      <ambientLight intensity={0.65} />
      <directionalLight position={[6, 8, 6]} intensity={1.3} color="#e2e8f0" />
      <pointLight position={[-0.3, 2.8, 2.2]} intensity={1.3} color="#38bdf8" distance={9} />
      <pointLight position={[-0.3, 0.3, 2.2]} intensity={1.2} color={vColor} distance={9} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.78, 0]}>
        <planeGeometry args={[18, 10]} />
        <meshStandardMaterial color="#0f172a" roughness={0.88} metalness={0.12} />
      </mesh>
      <ContactShadows position={[0, -0.76, 0]} opacity={0.45} scale={16} blur={2.4} far={4} />

      {/* 1. User + Device on Unprivileged Network */}
      <group position={[-4.35, 0.25, 0]}>
        <Float speed={paused ? 0 : 1.5} rotationIntensity={0.05} floatIntensity={0.14}>
          <RoundedBox args={[1.25, 0.85, 0.9]} radius={0.12} smoothness={4}>
            <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.28} />
          </RoundedBox>
        </Float>
        <mesh ref={certRingRef} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
          <torusGeometry args={[0.92, 0.04, 14, 48]} />
          <meshStandardMaterial color={certColor} emissive={certColor} emissiveIntensity={1.0} />
        </mesh>
        <Html position={[0, -1.1, 0]} center distanceFactor={9.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">Chrome / 员工终端</div>
            <div className="text-[11px] text-slate-400">{netLabel}</div>
          </div>
        </Html>
      </group>

      {/* 2. Control Plane: Trust Inferer + Access Context Manager */}
      <group position={[-0.3, 2.6, 0]}>
        <mesh ref={infererRef}>
          <octahedronGeometry args={[0.52, 0]} />
          <meshStandardMaterial
            color="#0ea5e9"
            emissive="#0284c7"
            emissiveIntensity={0.8}
            metalness={0.55}
            roughness={0.2}
          />
        </mesh>
        <Html position={[0, 0.9, 0]} center distanceFactor={9.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-sky-500/40 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-sky-100 shadow-lg">
            <div className="font-semibold">Trust Inferer · Access Context Manager</div>
            <div className="text-[11px] text-sky-300">{evalResult.trustLabel}</div>
          </div>
        </Html>
      </group>

      {/* 3. Global Edge Access Proxy / IAP */}
      <group position={[-0.3, 0.25, 0]}>
        <mesh ref={proxyRingRef} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.84, 0.08, 18, 48]} />
          <meshStandardMaterial
            color={vColor}
            emissive={vColor}
            emissiveIntensity={1.1}
            metalness={0.5}
            roughness={0.2}
          />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.76, 36]} />
          <meshStandardMaterial
            color={vColor}
            transparent
            opacity={evalResult.verdict === 'DENY' ? 0.36 : evalResult.verdict === 'ISOLATED_DLP' ? 0.22 : 0.1}
            side={THREE.DoubleSide}
          />
        </mesh>
        <Html position={[0, -1.12, 0]} center distanceFactor={9.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">Access Proxy / IAP（无 VPN 入口）</div>
            <div className="text-[11px]" style={{ color: vColor }}>
              {evalResult.verdict === 'ALLOW'
                ? '放行 · 加密直连'
                : evalResult.verdict === 'ISOLATED_DLP'
                  ? '受限放行 · Chrome DLP 隔离'
                  : '403 阻断 · 后端隐身'}
            </div>
          </div>
        </Html>
      </group>

      {/* 4. Protected Enterprise Application / Internal VM */}
      <group position={[4.2, 0.25, 0]}>
        <Float speed={paused ? 0 : 1.3} rotationIntensity={0.05} floatIntensity={0.12}>
          <RoundedBox args={[1.2, 1.15, 1.1]} radius={0.14} smoothness={4}>
            <meshStandardMaterial
              color={app === 'prod_vm_ssh' ? '#0f766e' : '#1e293b'}
              emissive={app === 'prod_vm_ssh' ? '#0d9488' : '#0284c7'}
              emissiveIntensity={0.3}
              metalness={0.45}
              roughness={0.28}
            />
          </RoundedBox>
        </Float>
        <Html position={[0, -1.1, 0]} center distanceFactor={9.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">受保护企业资源</div>
            <div className="text-[11px] text-teal-300">{appLabel}</div>
          </div>
        </Html>
      </group>

      <BeyondCorpFlows verdict={evalResult.verdict} paused={paused} />
    </>
  )
}

export default function BeyondCorp3DDemo() {
  const [network, setNetwork] = useState<NetworkOrigin>('coffee_shop')
  const [auth, setAuth] = useState<UserAuth>('sso_titan_fido2')
  const [device, setDevice] = useState<DeviceState>('corp_compliant')
  const [app, setApp] = useState<TargetApp>('code_repo')
  const [paused, setPaused] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)

  const evalResult = useMemo(
    () => evaluateBeyondCorp(network, auth, device, app),
    [network, auth, device, app],
  )

  const bannerCls =
    evalResult.verdict === 'ALLOW'
      ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
      : evalResult.verdict === 'ISOLATED_DLP'
        ? 'border-amber-500/30 bg-amber-500/14 text-amber-800 dark:text-amber-200'
        : 'border-rose-500/30 bg-rose-500/12 text-rose-800 dark:text-rose-200'

  const optBtn = (active: boolean) =>
    `cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
      active
        ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-slate-950'
        : 'border-slate-300 bg-white text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
    }`

  return (
    <div className="zt-lab-root not-content my-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              BeyondCorp / Chrome Enterprise Premium 3D 零信任接入演示
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              尝试切换「公司办公 Wi-Fi」与「咖啡厅公网」，体会 BeyondCorp 的第一铁律：<strong>网络位置不决定信任</strong>，真正的裁决依据是设备资产证书、抗钓鱼认证与实时信任推理（Trust Inferer）。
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
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setNetwork(p.network)
                setAuth(p.auth)
                setDevice(p.device)
                setApp(p.app)
              }}
              className="cursor-pointer rounded-md bg-teal-600/10 px-2.5 py-1 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-600/20 dark:bg-teal-400/15 dark:text-teal-300 dark:hover:bg-teal-400/25"
            >
              场景：{p.label}
            </button>
          ))}
        </div>
      </div>

            <DemoViewport className="h-[380px] bg-[#08101e] sm:h-[420px]" fullscreenTitle="BeyondCorp 无 VPN 零信任接入 3D">
        <Canvas
          key={cameraKey}
          dpr={[1, 2]}
          camera={{ position: [0, 3.1, 10.2], fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <BeyondCorpStage
            network={network}
            device={device}
            app={app}
            evalResult={evalResult}
            paused={paused}
          />
          <OrbitControls
            enablePan={false}
            minDistance={6}
            maxDistance={16}
            maxPolarAngle={Math.PI / 2 - 0.08}
            target={[0, 0.75, 0]}
          />
        </Canvas>
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs">
          BeyondCorp 3D Stage · 拖拽旋转 / 滚轮缩放
        </div>
      </DemoViewport>

      <div className="space-y-4 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              接入网络位置（均视为非特权网络）
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={optBtn(network === 'coffee_shop')} onClick={() => setNetwork('coffee_shop')}>
                咖啡厅公网 Wi-Fi
              </button>
              <button type="button" className={optBtn(network === 'home_isp')} onClick={() => setNetwork('home_isp')}>
                家庭宽带
              </button>
              <button type="button" className={optBtn(network === 'corp_wifi')} onClick={() => setNetwork('corp_wifi')}>
                公司办公 Wi-Fi
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              用户认证强度（SSO / Identity）
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={optBtn(auth === 'stolen_pwd_only')} onClick={() => setAuth('stolen_pwd_only')}>
                仅密码（无 MFA）
              </button>
              <button type="button" className={optBtn(auth === 'sso_totp')} onClick={() => setAuth('sso_totp')}>
                SSO + TOTP
              </button>
              <button type="button" className={optBtn(auth === 'sso_titan_fido2')} onClick={() => setAuth('sso_titan_fido2')}>
                SSO + Titan FIDO2 密钥
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              终端资产状态（Device Inventory / Endpoint Verification）
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={optBtn(device === 'corp_compliant')} onClick={() => setDevice('corp_compliant')}>
                受管合规 + 设备证书
              </button>
              <button type="button" className={optBtn(device === 'corp_outdated')} onClick={() => setDevice('corp_outdated')}>
                受管但补丁过期
              </button>
              <button type="button" className={optBtn(device === 'byod_unmanaged')} onClick={() => setDevice('byod_unmanaged')}>
                个人 BYOD
              </button>
              <button type="button" className={optBtn(device === 'unknown_no_cert')} onClick={() => setDevice('unknown_no_cert')}>
                未知设备（无证书）
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              目标企业资源（IAP 保护对象）
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={optBtn(app === 'internal_wiki')} onClick={() => setApp('internal_wiki')}>
                内部知识库
              </button>
              <button type="button" className={optBtn(app === 'code_repo')} onClick={() => setApp('code_repo')}>
                核心代码仓库
              </button>
              <button type="button" className={optBtn(app === 'prod_vm_ssh')} onClick={() => setApp('prod_vm_ssh')}>
                生产 VM (IAP SSH)
              </button>
            </div>
          </div>
        </div>

        <div className={`space-y-1.5 rounded-lg border px-3.5 py-2.5 text-xs ${bannerCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold">{evalResult.verdictTitle}</span>
            <span className="font-mono text-[11px] font-semibold">
              Trust Tier: T{evalResult.trustTier}
            </span>
          </div>
          <div className="text-[11px] opacity-90">
            <strong>Access Context Manager 策略表达（CEL 示意）：</strong>
            <code className="ml-1 rounded bg-black/10 px-1.5 py-0.5 font-mono dark:bg-white/10">
              {evalResult.celExpression}
            </code>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {evalResult.checks.map((c) => {
            const cls =
              c.status === 'pass'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : c.status === 'warn'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            const label = c.status === 'pass' ? '通过' : c.status === 'warn' ? '降级/受限' : '拦截'
            return (
              <div
                key={c.id}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{c.name}</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{c.component}</span>
                  <span className={`ml-auto rounded px-1.5 py-0.5 text-[11px] font-semibold ${cls}`}>
                    {label}
                  </span>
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
