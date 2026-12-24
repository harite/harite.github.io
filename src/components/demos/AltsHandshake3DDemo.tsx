import React, { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import DemoViewport from './DemoViewport'

type AltsScenario = 'pqc_handshake' | 'session_resume' | 'boot_fail' | 'quantum_harvest'

interface AltsStep {
  id: string
  stage: string
  protocol: string
  status: 'pass' | 'warn' | 'fail'
  detail: string
}

interface AltsScenarioMeta {
  id: AltsScenario
  label: string
  badge: string
  tone: 'ok' | 'warn' | 'block'
  summary: string
  cipherSuite: string
  steps: AltsStep[]
}

const ALTS_SCENARIOS: Record<AltsScenario, AltsScenarioMeta> = {
  pqc_handshake: {
    id: 'pqc_handshake',
    label: '1. ALTS 双向握手 + 后量子 ML-KEM',
    badge: 'SECURE · HYBRID ML-KEM (FIPS 203)',
    tone: 'ok',
    cipherSuite: 'ALTS Handshake (ECDH + ML-KEM-768 / FIPS 203) + AES-256-GCM Record',
    summary:
      '宿主机通过 Titan 安全启动并获取机器级 ALTS 凭据后，Borg Prime 向两个微服务签发绑定服务身份（而非 IP/主机名）的短效证书；双方通过 ALTS Handshake 协议完成双向认证与后量子混合密钥交换，再由 Record 协议加密保护每一帧 RPC。',
    steps: [
      {
        id: 'boot',
        stage: '1. 宿主机完整性校验',
        protocol: 'Titan + Verified Boot',
        status: 'pass',
        detail: '主机完整性系统验证固件与 OS 镜像未被篡改，解锁本机 Machine ALTS 凭据。',
      },
      {
        id: 'ca',
        stage: '2. 工作负载身份签发',
        protocol: 'Borg Prime Credential Provisioning',
        status: 'pass',
        detail: 'Borg Prime 通过机器级 ALTS 安全通道向 Client/Server 容器签发服务级短效证书（自动轮换）。',
      },
      {
        id: 'hs',
        stage: '3. 双向认证与后量子密钥协商',
        protocol: 'ALTS Handshake (ML-KEM FIPS 203)',
        status: 'pass',
        detail: '双方互相校验服务身份与权限白名单，执行经典椭圆曲线 + ML-KEM 后量子混合密钥封装。',
      },
      {
        id: 'rec',
        stage: '4. RPC 加密与完整性保护',
        protocol: 'ALTS Record Protocol (AEAD)',
        status: 'pass',
        detail: '借助硬件卸载对跨数据中心与内部 RPC 流量实施端到端对称加密与认证标签校验。',
      },
    ],
  },
  session_resume: {
    id: 'session_resume',
    label: '2. 高频微服务会话恢复',
    badge: 'FAST PATH · SESSION RESUMPTION',
    tone: 'ok',
    cipherSuite: 'ALTS Resumption Ticket + Forward-Secret AEAD Record',
    summary:
      '在超大规模数据中心中，微服务每秒产生海量短连接 RPC。ALTS Handshake 内置高效的会话恢复（Session Resumption）机制：已认证服务复用短效恢复上下文快速重建加密通道，在维持双向身份约束的同时大幅降低握手延迟与 CPU 开销。',
    steps: [
      {
        id: 'boot',
        stage: '1. 工作负载证书有效',
        protocol: 'Short-lived Workload Cert',
        status: 'pass',
        detail: '双方均持有未过期的服务身份证书，即使副本经 Borg 重调度至新物理机，服务身份依旧有效。',
      },
      {
        id: 'ca',
        stage: '2. 复用会话恢复上下文',
        protocol: 'ALTS Session Resumption',
        status: 'pass',
        detail: '跳过完整非对称证书链验证，基于受保护的恢复上下文派生新会话密钥。',
      },
      {
        id: 'hs',
        stage: '3. 极速重建加密 RPC',
        protocol: 'Low-Latency Handshake',
        status: 'pass',
        detail: '握手往返显著缩短，适配高频、低延迟内部 RPC 与全局负载均衡迁移。',
      },
      {
        id: 'rec',
        stage: '4. 持续 Record 加密传输',
        protocol: 'ALTS Record Protocol',
        status: 'pass',
        detail: '保持完整的加密机密性与消息完整性，并支持中央紧急吊销机制。',
      },
    ],
  },
  boot_fail: {
    id: 'boot_fail',
    label: '3. 宿主机安全启动失败拦截',
    badge: 'BLOCKED · HOST INTEGRITY FAILED',
    tone: 'block',
    cipherSuite: 'NONE（凭据解密失败 · 拒绝接入生产网络）',
    summary:
      '模拟一台物理服务器固件或底层内核被恶意篡改：Titan 与主机完整性系统检测校验失败后，机器无法解密本机 ALTS 凭据，Borg Prime 立即拒绝向该节点下发任何微服务身份证书，并将其隔离修复。',
    steps: [
      {
        id: 'boot',
        stage: '1. 宿主机完整性校验',
        protocol: 'Titan + Verified Boot',
        status: 'fail',
        detail: '检测到未签名内核模块或异常固件哈希，Verified Boot 与远程证明（Attestation）失败。',
      },
      {
        id: 'ca',
        stage: '2. 拒绝签发工作负载证书',
        protocol: 'Borg Prime',
        status: 'fail',
        detail: '由于机器级 ALTS 通道无法建立，Borg Prime 拒绝向该节点下发微服务 ALTS 身份证书。',
      },
      {
        id: 'hs',
        stage: '3. 生产网络通信阻断',
        protocol: 'ALTS Handshake',
        status: 'fail',
        detail: '目标服务端验证来访者无合法 ALTS 证书，直接拒绝建立任何 RPC 连接。',
      },
      {
        id: 'rec',
        stage: '4. 自动摘除与维修',
        protocol: 'Automated Repair Pipeline',
        status: 'warn',
        detail: '自动化运维系统将异常主机移出生产调度池并触发安全告警与重装修复。',
      },
    ],
  },
  quantum_harvest: {
    id: 'quantum_harvest',
    label: '4. 抵御「先窃取、后解密」量子威胁',
    badge: 'RESISTANT · ML-KEM QUANTUM SHIELD',
    tone: 'warn',
    cipherSuite: 'Hybrid X25519 + ML-KEM (FIPS 203) vs Harvest-Now-Decrypt-Later',
    summary:
      '攻击者在跨数据中心光纤链路上被动监听并存储密文流量，企图在未来通用量子计算机成熟后破解传统密钥交换（Harvest Now, Decrypt Later）。ALTS 引入 NIST 标准化的 ML-KEM（FIPS 203）后量子密钥封装，使截获的密文即使面对未来量子算力依然无法解密。',
    steps: [
      {
        id: 'boot',
        stage: '1. 跨机房骨干链路监听模拟',
        protocol: 'Passive Eavesdropper',
        status: 'warn',
        detail: '窃听节点尝试记录 Client 与 Server 之间的握手报文与加密 RPC 流量副本。',
      },
      {
        id: 'ca',
        stage: '2. 混合后量子密钥封装',
        protocol: 'ML-KEM (FIPS 203) + ECDH',
        status: 'pass',
        detail: 'ALTS 握手同时融合格密码（ML-KEM）与经典密钥协商，前向保密密钥不受 Shor 算法破解威胁。',
      },
      {
        id: 'hs',
        stage: '3. 窃听密文分析结果',
        protocol: 'Quantum Cryptanalysis Resistance',
        status: 'pass',
        detail: '攻击者捕获到的仅是受抗量子会话密钥保护的 AEAD 密文，未来也无法还原会话密钥。',
      },
      {
        id: 'rec',
        stage: '4. 全链路默认生效',
        protocol: 'Zero-Config Infrastructure Upgrade',
        status: 'pass',
        detail: '由于 ALTS 位于底层基础设施，成千上万上层微服务无需修改业务代码即自动获得后量子传输防护。',
      },
    ],
  },
}

function AltsStreams({ scenario, paused }: { scenario: AltsScenario; paused: boolean }) {
  const certLeftRef = useRef<THREE.Mesh | null>(null)
  const certRightRef = useRef<THREE.Mesh | null>(null)
  const rpcForwardRefs = useRef<Array<THREE.Mesh | null>>([])
  const rpcReplyRefs = useRef<Array<THREE.Mesh | null>>([])
  const tapPacketRef = useRef<THREE.Mesh | null>(null)
  const clockRef = useRef(0)

  const caToClient = useMemo(
    () => new THREE.LineCurve3(new THREE.Vector3(0, 2.35, 0), new THREE.Vector3(-3.8, 0.55, 0)),
    [],
  )
  const caToServer = useMemo(
    () => new THREE.LineCurve3(new THREE.Vector3(0, 2.35, 0), new THREE.Vector3(3.8, 0.55, 0)),
    [],
  )
  const rpcForward = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-3.2, 0.35, 0.2),
        new THREE.Vector3(0, 1.05, 0.45),
        new THREE.Vector3(3.2, 0.35, 0.2),
      ),
    [],
  )
  const rpcReply = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(3.2, 0.1, -0.2),
        new THREE.Vector3(0, -0.35, -0.45),
        new THREE.Vector3(-3.2, 0.1, -0.2),
      ),
    [],
  )
  const tapCurve = useMemo(
    () => new THREE.LineCurve3(new THREE.Vector3(0, 0.55, 0.3), new THREE.Vector3(0, -0.65, 2.15)),
    [],
  )

  const blocked = scenario === 'boot_fail'
  const fast = scenario === 'session_resume'
  const quantum = scenario === 'quantum_harvest'

  useFrame((_, delta) => {
    if (!paused) clockRef.current += delta
    const t = clockRef.current

    if (certLeftRef.current) {
      const p = (t * 0.55) % 1
      if (blocked && p > 0.55) {
        certLeftRef.current.position.copy(caToClient.getPoint(0.55))
        certLeftRef.current.scale.setScalar(0.5 + Math.abs(Math.sin(t * 8)) * 0.5)
      } else {
        certLeftRef.current.position.copy(caToClient.getPoint(blocked ? p : p))
        certLeftRef.current.scale.setScalar(0.95)
      }
    }

    if (certRightRef.current) {
      const p = (t * 0.55 + 0.35) % 1
      certRightRef.current.position.copy(caToServer.getPoint(p))
    }

    rpcForwardRefs.current.forEach((m, i) => {
      if (!m) return
      if (blocked) {
        const p = (t * 0.65 + i / 3) % 1
        if (p < 0.5) {
          m.position.copy(rpcForward.getPoint(p * 0.45))
          m.scale.setScalar(0.9)
        } else {
          const b = (p - 0.5) * 2
          m.position.set(-1.8 - b * 1.1, 0.5 + Math.sin(b * Math.PI) * 0.5, 0.4 + b * 0.6)
          m.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
        return
      }
      const speed = fast ? 0.92 : 0.48
      const p = (t * speed + i / 3) % 1
      m.position.copy(rpcForward.getPoint(p))
      m.scale.setScalar(1)
    })

    rpcReplyRefs.current.forEach((m, i) => {
      if (!m) return
      if (blocked) {
        m.visible = false
        return
      }
      m.visible = true
      const speed = fast ? 0.92 : 0.48
      const p = (t * speed + i / 2) % 1
      m.position.copy(rpcReply.getPoint(p))
    })

    if (tapPacketRef.current) {
      tapPacketRef.current.visible = quantum
      if (quantum) {
        const p = (t * 0.7) % 1
        tapPacketRef.current.position.copy(tapCurve.getPoint(p))
      }
    }
  })

  const linkColor = blocked ? '#ef4444' : fast ? '#38bdf8' : '#14b8a6'

  return (
    <group>
      <Line
        points={caToClient.getPoints(16)}
        color={blocked ? '#ef4444' : '#38bdf8'}
        lineWidth={1.8}
        dashed
        dashSize={0.14}
        gapSize={0.08}
      />
      <Line points={caToServer.getPoints(16)} color="#38bdf8" lineWidth={1.8} dashed dashSize={0.14} gapSize={0.08} />
      <Line
        points={rpcForward.getPoints(32)}
        color={linkColor}
        lineWidth={blocked ? 1.4 : 2.5}
        dashed={blocked}
        dashSize={0.18}
        gapSize={0.1}
      />
      <Line
        points={rpcReply.getPoints(32)}
        color={blocked ? '#334155' : '#10b981'}
        lineWidth={blocked ? 1.1 : 2.0}
        dashed={blocked}
        dashSize={0.18}
        gapSize={0.1}
      />
      {quantum && (
        <Line points={tapCurve.getPoints(12)} color="#f59e0b" lineWidth={1.6} dashed dashSize={0.14} gapSize={0.09} />
      )}

      <mesh ref={certLeftRef}>
        <octahedronGeometry args={[0.11, 0]} />
        <meshStandardMaterial
          color={blocked ? '#ef4444' : '#38bdf8'}
          emissive={blocked ? '#dc2626' : '#0284c7'}
          emissiveIntensity={1.4}
        />
      </mesh>
      <mesh ref={certRightRef}>
        <octahedronGeometry args={[0.11, 0]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.4} />
      </mesh>

      {[0, 1, 2].map((i) => (
        <mesh
          key={`fwd-${i}`}
          ref={(el) => {
            rpcForwardRefs.current[i] = el
          }}
        >
          <sphereGeometry args={[0.11, 18, 18]} />
          <meshStandardMaterial color={linkColor} emissive={linkColor} emissiveIntensity={1.35} />
        </mesh>
      ))}

      {[0, 1].map((i) => (
        <mesh
          key={`rep-${i}`}
          ref={(el) => {
            rpcReplyRefs.current[i] = el
          }}
        >
          <sphereGeometry args={[0.1, 18, 18]} />
          <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={1.3} />
        </mesh>
      ))}

      <mesh ref={tapPacketRef}>
        <boxGeometry args={[0.15, 0.15, 0.15]} />
        <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={1.3} />
      </mesh>
    </group>
  )
}

function AltsStage({ scenario, paused }: { scenario: AltsScenario; paused: boolean }) {
  const borgRef = useRef<THREE.Mesh | null>(null)
  const shieldRef = useRef<THREE.Mesh | null>(null)

  const blocked = scenario === 'boot_fail'
  const quantum = scenario === 'quantum_harvest'

  useFrame((_, delta) => {
    if (paused) return
    if (borgRef.current) {
      borgRef.current.rotation.y += delta * 0.65
      borgRef.current.rotation.x += delta * 0.2
    }
    if (shieldRef.current) {
      shieldRef.current.rotation.z += delta * 0.75
    }
  })

  return (
    <>
      <color attach="background" args={['#08101e']} />
      <fog attach="fog" args={['#08101e', 13, 27]} />

      <ambientLight intensity={0.68} />
      <directionalLight position={[6, 9, 7]} intensity={1.3} color="#e2e8f0" />
      <pointLight position={[0, 2.8, 2.2]} intensity={1.25} color="#38bdf8" distance={10} />
      <pointLight position={[0, 0.5, 2.2]} intensity={1.15} color={blocked ? '#ef4444' : '#14b8a6'} distance={9} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.95, 0]}>
        <planeGeometry args={[18, 11]} />
        <meshStandardMaterial color="#0f172a" roughness={0.88} metalness={0.12} />
      </mesh>
      <ContactShadows position={[0, -0.93, 0]} opacity={0.45} scale={16} blur={2.4} far={4} />

      {/* Top: Borg Prime Credential Authority */}
      <group position={[0, 2.6, 0]}>
        <mesh ref={borgRef}>
          <octahedronGeometry args={[0.52, 0]} />
          <meshStandardMaterial
            color="#0ea5e9"
            emissive="#0284c7"
            emissiveIntensity={0.85}
            metalness={0.55}
            roughness={0.2}
          />
        </mesh>
        <Html position={[0, 0.88, 0]} center distanceFactor={10}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-sky-500/40 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-sky-100 shadow-lg">
            <div className="font-semibold">Borg Prime · 工作负载身份签发</div>
            <div className="text-[11px] text-sky-300">基于主机完整性下发短效 ALTS 证书</div>
          </div>
        </Html>
      </group>

      {/* Left: Client Microservice + Titan Base */}
      <group position={[-4.0, 0.25, 0]}>
        <mesh position={[0, -0.78, 0]}>
          <boxGeometry args={[1.5, 0.22, 1.35]} />
          <meshStandardMaterial
            color={blocked ? '#991b1b' : '#1e293b'}
            emissive={blocked ? '#ef4444' : '#0f766e'}
            emissiveIntensity={blocked ? 0.75 : 0.2}
            metalness={0.55}
            roughness={0.25}
          />
        </mesh>
        <Float speed={paused ? 0 : 1.4} rotationIntensity={0.04} floatIntensity={0.12}>
          <RoundedBox args={[1.15, 0.95, 1.05]} radius={0.12} smoothness={4}>
            <meshStandardMaterial
              color={blocked ? '#7f1d1d' : '#0f766e'}
              emissive={blocked ? '#dc2626' : '#0d9488'}
              emissiveIntensity={0.35}
              metalness={0.4}
              roughness={0.28}
            />
          </RoundedBox>
        </Float>
        <Html position={[0, -1.25, 0]} center distanceFactor={10}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">调用方微服务 (Client)</div>
            <div className="text-[11px]" style={{ color: blocked ? '#fca5a5' : '#5eead4' }}>
              {blocked ? 'Titan 校验失败 · 无 ALTS 证书' : 'Titan 信任根 + 服务证书'}
            </div>
          </div>
        </Html>
      </group>

      {/* Center: ML-KEM Quantum Tunnel Shield */}
      <group position={[0, 0.35, 0]}>
        <mesh ref={shieldRef} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.78, 0.06, 16, 48]} />
          <meshStandardMaterial
            color={blocked ? '#ef4444' : '#2dd4bf'}
            emissive={blocked ? '#dc2626' : '#14b8a6'}
            emissiveIntensity={1.0}
            metalness={0.5}
            roughness={0.2}
          />
        </mesh>
        <Html position={[0, 1.05, 0]} center distanceFactor={10}>
          <div className="pointer-events-none whitespace-nowrap rounded border border-teal-500/40 bg-slate-950/90 px-2 py-0.5 text-[11px] font-medium text-teal-200 shadow">
            {blocked
              ? 'ALTS 握手拒绝 · 缺少有效证书'
              : scenario === 'session_resume'
                ? 'ALTS Session Resumption 快速通道'
                : 'ML-KEM (FIPS 203) + AEAD 隧道'}
          </div>
        </Html>
      </group>

      {/* Right: Server Microservice + Titan Base */}
      <group position={[4.0, 0.25, 0]}>
        <mesh position={[0, -0.78, 0]}>
          <boxGeometry args={[1.5, 0.22, 1.35]} />
          <meshStandardMaterial color="#1e293b" emissive="#0f766e" emissiveIntensity={0.2} metalness={0.55} roughness={0.25} />
        </mesh>
        <Float speed={paused ? 0 : 1.4} rotationIntensity={0.04} floatIntensity={0.12}>
          <RoundedBox args={[1.15, 0.95, 1.05]} radius={0.12} smoothness={4}>
            <meshStandardMaterial color="#0f766e" emissive="#0d9488" emissiveIntensity={0.35} metalness={0.4} roughness={0.28} />
          </RoundedBox>
        </Float>
        <Html position={[0, -1.25, 0]} center distanceFactor={10}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">被调用微服务 (Server)</div>
            <div className="text-[11px] text-teal-300">校验对方 ALTS 服务身份 + ACL</div>
          </div>
        </Html>
      </group>

      {/* Optional Front Eavesdropper Node on quantum_harvest scenario */}
      {quantum && (
        <group position={[0, -0.5, 2.3]}>
          <RoundedBox args={[1.05, 0.65, 0.85]} radius={0.1} smoothness={4}>
            <meshStandardMaterial color="#78350f" emissive="#f59e0b" emissiveIntensity={0.5} metalness={0.4} roughness={0.3} />
          </RoundedBox>
          <Html position={[0, -0.68, 0]} center distanceFactor={10}>
            <div className="pointer-events-none whitespace-nowrap rounded-md border border-amber-500/50 bg-slate-900/95 px-2.5 py-1 text-center text-[11px] text-amber-200 shadow-lg">
              <div className="font-semibold">光纤监听者（先窃取、后解密）</div>
              <div className="text-[10px] text-amber-300">ML-KEM 防护下密文不可破解</div>
            </div>
          </Html>
        </group>
      )}

      <AltsStreams scenario={scenario} paused={paused} />
    </>
  )
}

export default function AltsHandshake3DDemo() {
  const [scenario, setScenario] = useState<AltsScenario>('pqc_handshake')
  const [paused, setPaused] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)

  const current = ALTS_SCENARIOS[scenario]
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
              ALTS 双向认证与后量子 ML-KEM（FIPS 203）3D 交互演示
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              可视化 Google 内部 RPC 传输安全系统 ALTS：观察 Titan 安全启动、Borg Prime 证书签发、双向加密通道以及抗量子窃听防护如何协同工作。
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
          {(Object.keys(ALTS_SCENARIOS) as AltsScenario[]).map((k) => {
            const item = ALTS_SCENARIOS[k]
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

            <DemoViewport className="h-[390px] bg-[#08101e] sm:h-[430px]" fullscreenTitle="ALTS 双向认证与后量子加密 3D">
        <Canvas
          key={cameraKey}
          dpr={[1, 2]}
          camera={{ position: [0, 3.1, 10.6], fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <AltsStage scenario={scenario} paused={paused} />
          <OrbitControls
            enablePan={false}
            minDistance={6.5}
            maxDistance={16}
            maxPolarAngle={Math.PI / 2 - 0.08}
            target={[0, 0.7, 0]}
          />
        </Canvas>
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs">
          ALTS + ML-KEM 3D · 拖拽旋转 / 滚轮缩放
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
            <strong>协商协议栈：</strong>
            <code className="ml-1 rounded bg-black/10 px-1.5 py-0.5 font-mono dark:bg-white/10">
              {current.cipherSuite}
            </code>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {current.steps.map((s) => {
            const cls =
              s.status === 'pass'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : s.status === 'warn'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            const txt = s.status === 'pass' ? '通过' : s.status === 'warn' ? '告警/监控' : '阻断'
            return (
              <div
                key={s.id}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{s.stage}</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{s.protocol}</span>
                  <span className={`ml-auto rounded px-1.5 py-0.5 text-[11px] font-semibold ${cls}`}>{txt}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{s.detail}</p>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
