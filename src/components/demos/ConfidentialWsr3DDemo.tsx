import React, { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import DemoViewport from './DemoViewport'

type RuntimeScenario = 'wsr_scheduling' | 'tee_attestation' | 'hypervisor_dump' | 'kernel_escape'

interface RuntimeCheck {
  id: string
  layer: string
  mechanism: string
  status: 'pass' | 'warn' | 'block'
  detail: string
}

interface RuntimeScenarioMeta {
  id: RuntimeScenario
  label: string
  badge: string
  tone: 'ok' | 'warn' | 'block'
  summary: string
  techSpec: string
  checks: RuntimeCheck[]
}

const RUNTIME_SCENARIOS: Record<RuntimeScenario, RuntimeScenarioMeta> = {
  wsr_scheduling: {
    id: 'wsr_scheduling',
    label: '1. WSR 四环调度与隔离平衡',
    badge: 'ISOLATED · 4-RING MACHINE POOLS',
    tone: 'ok',
    techSpec: 'Foundational (专用池) | Sensitive (生产池) | Hardened (弹性填充) | Unhardened (隔离池)',
    summary:
      '为平衡安全性与集群利用率，Google WSR 将工作负载分为四环：Foundational 独占专用基础机池、绝不混布；Sensitive 与 Unhardened 物理分池；已通过 BAB 或 gVisor 沙箱加固的 Hardened 任务可弹性调度到生产或开发机池填补资源空隙。',
    checks: [
      {
        id: 'found',
        layer: 'Foundational 环（基础核心）',
        mechanism: 'Dedicated Foundational Pool',
        status: 'pass',
        detail: 'IAM、密钥库与集群编排等全局核心服务独占物理机池，以少量资源代价换取最高级别防横向移动保障。',
      },
      {
        id: 'sens',
        layer: 'Sensitive 环（敏感业务）',
        mechanism: 'Production Machine Pool',
        status: 'pass',
        detail: '接触用户敏感数据或影响大面积可用性的产品服务，与未加固代码严格物理隔离。',
      },
      {
        id: 'hard',
        layer: 'Hardened 环（加固支撑）',
        mechanism: 'BAB / gVisor Elastic Fill',
        status: 'pass',
        detail: '具备代码溯源或沙箱约束、对邻居低风险的任务，可跨生产/开发机池弹性填谷，消除隔离带来的利用率损耗。',
      },
      {
        id: 'unhard',
        layer: 'Unhardened 环（未加固/实验）',
        mechanism: 'Isolated Dev / Untrusted Pool',
        status: 'warn',
        detail: '实验性或处理不可信输入且未纳管 BAB 的任务被严格锁在独立机池，无法触碰生产与基础核心硬件。',
      },
    ],
  },
  tee_attestation: {
    id: 'tee_attestation',
    label: '2. 机密计算远程证明（RATS → 解锁密钥）',
    badge: 'VERIFIED TEE · AMD SEV-SNP / INTEL TDX',
    tone: 'ok',
    techSpec: 'Attester (SEV-SNP / TDX) → Verifier (Google Cloud Attestation EAT) → Relying Party (Cloud KMS)',
    summary:
      '运行敏感 AI 推理或受监管数据的 Confidential GKE 节点向 Google Cloud Attestation 提交硬件芯片签发的加密度量证据；校验通过后获得 IETF RATS EAT 证明令牌，Cloud KMS / Secret Manager 验证该令牌后才释放解密密钥至加密内存中。',
    checks: [
      {
        id: 'attester',
        layer: '1. 证明方（Attester）',
        mechanism: 'AMD Secure Processor / Intel TDX Module',
        status: 'pass',
        detail: '由硬件安全处理器直接对 TEE 启动镜像与内存隔离状态签名，生成不可伪造的硬件度量报告。',
      },
      {
        id: 'verifier',
        layer: '2. 验证方（Verifier）',
        mechanism: 'Google Cloud Attestation (RATS)',
        status: 'pass',
        detail: '对照批准基线策略验证硬件报告，签发符合 IETF RATS 标准的 OIDC / PKI 实体证明令牌（EAT）。',
      },
      {
        id: 'relying',
        layer: '3. 依赖方（Relying Party）',
        mechanism: 'Cloud KMS / Secret Manager / IAM',
        status: 'pass',
        detail: '仅在验证 EAT 令牌确认工作负载运行于合规 TEE 中后，才允许解封敏感数据密钥或 AI 模型权重。',
      },
      {
        id: 'ram',
        layer: '4. 使用中数据加密（Data in Use）',
        mechanism: 'Hardware Memory Encryption (CPU + GPU/TPU)',
        status: 'pass',
        detail: '计算期间内存数据与模型权重始终保持硬件级密文状态，密钥由 CPU 硬件生成并驻留芯片内部。',
      },
    ],
  },
  hypervisor_dump: {
    id: 'hypervisor_dump',
    label: '3. 模拟 Hypervisor / 宿主机内存抓取',
    badge: 'BLOCKED · HARDWARE ENCRYPTED RAM',
    tone: 'block',
    techSpec: 'Threat: Host Memory Dump / Compromised Hypervisor → Defense: Hardware AES Memory Encryption',
    summary:
      '假设底层宿主机 Hypervisor 被攻破或存在未授权基础设施运维人员试图直接抓取虚拟机物理内存（Memory Dump）：由于 Confidential VM / GKE 节点内存由 AMD SEV-SNP / Intel TDX 芯片实时硬件加密，宿主机读取到的全部是无法还原的密文噪声。',
    checks: [
      {
        id: 'host',
        layer: '宿主机 / Hypervisor 视角',
        mechanism: 'Memory Dump Blocked by TEE',
        status: 'block',
        detail: '即使拥有宿主机最高权限，直接读取 Guest VM 物理内存页也只能得到硬件加密后的随机密文。',
      },
      {
        id: 'key',
        layer: '内存加密密钥驻留位置',
        mechanism: 'Dedicated Hardware Security Processor',
        status: 'pass',
        detail: '内存加密密钥由硬件安全处理器生成并管理，绝不暴露给宿主机 OS、Hypervisor 或云平台运维人员。',
      },
      {
        id: 'nope',
        layer: '管理面纵深叠加',
        mechanism: 'NoPe Safe Proxies + MPA + Access Transparency',
        status: 'pass',
        detail: '在硬件 TEE 之外，Google 内部管理路径同时受 NoPe 安全代理、多方审批与透明访问日志约束。',
      },
      {
        id: 'boundary',
        layer: '架构师须知的防护边界',
        mechanism: 'Defense in Depth Boundary',
        status: 'warn',
        detail: '机密计算防底层宿主机/运维窥探，但不替代应用漏洞防护与 Kubernetes RBAC（节点内授权 Shell 仍需严格管控）。',
      },
    ],
  },
  kernel_escape: {
    id: 'kernel_escape',
    label: '4. 未加固容器内核提权企图横跳核心环',
    badge: 'CONTAINED · gVisor + WSR AIR-GAP',
    tone: 'block',
    techSpec: 'Threat: Local Privilege Escalation / Side-Channel → Defense: gVisor User-Space Kernel + WSR Pools',
    summary:
      '模拟运行在未加固开发池中的恶意容器尝试利用 Linux 内核漏洞提权并横向攻击 IAM/密钥服务：第一道防线 gVisor 用户态内核拦截非法系统调用；第二道防线 WSR 确保基础核心与敏感生产服务位于完全不同的物理机池，彻底切断同机横向提权路径。',
    checks: [
      {
        id: 'gvisor',
        layer: '1. 容器运行时隔离',
        mechanism: 'gVisor / GKE Sandbox',
        status: 'block',
        detail: '应用程序系统调用被截获在用户态应用内核中处理，极大缩减直接触达宿主机 Linux 内核的攻击面。',
      },
      {
        id: 'wsr_gap',
        layer: '2. 物理机池硬隔离',
        mechanism: 'WSR Scheduling Constraints',
        status: 'block',
        detail: '即便最坏情况下开发池单机被提权，同物理机上也不存在任何 Foundational 或 Sensitive 工作负载。',
      },
      {
        id: 'side',
        layer: '3. CPU 侧信道缓解',
        mechanism: 'Zero Co-Scheduling with Foundational',
        status: 'pass',
        detail: '通过物理机池隔离，阻断跨租户 CPU 缓存侧信道攻击窃取核心身份或密钥服务的内存机密。',
      },
      {
        id: 'detect',
        layer: '4. 异常检测与自动隔离',
        mechanism: 'Host IDS + Automated Node Repair',
        status: 'pass',
        detail: '异常内核调用与提权行为触发主机入侵检测管线，机器被自动摘除、吊销 ALTS 凭据并重装。',
      },
    ],
  },
}

function RuntimeStreams({ scenario, paused }: { scenario: RuntimeScenario; paused: boolean }) {
  const attestPulse = useRef<THREE.Mesh | null>(null)
  const elasticPulses = useRef<Array<THREE.Mesh | null>>([])
  const attackPulse = useRef<THREE.Mesh | null>(null)
  const clockRef = useRef(0)

  const teeToAttest = useMemo(
    () => new THREE.LineCurve3(new THREE.Vector3(0, 0.95, 0), new THREE.Vector3(0, 2.35, 0)),
    [],
  )
  const hardenedToProd = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(2.3, 0.25, 1.3),
        new THREE.Vector3(1.15, 0.85, 0.95),
        new THREE.Vector3(0.45, 0.3, 0.3),
      ),
    [],
  )
  const hardenedToDev = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(2.3, 0.25, 1.3),
        new THREE.Vector3(3.3, 0.85, 0.85),
        new THREE.Vector3(4.1, 0.3, 0.2),
      ),
    [],
  )
  const lateralAttempt = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(4.0, 0.4, 0),
        new THREE.Vector3(0.0, 1.35, 0.55),
        new THREE.Vector3(-3.8, 0.4, 0),
      ),
    [],
  )
  const hostDumpAttempt = useMemo(
    () => new THREE.LineCurve3(new THREE.Vector3(0, -0.75, 1.95), new THREE.Vector3(0, 0.2, 0.65)),
    [],
  )

  useFrame((_, delta) => {
    if (!paused) clockRef.current += delta
    const t = clockRef.current

    if (attestPulse.current) {
      attestPulse.current.visible = scenario === 'tee_attestation'
      if (scenario === 'tee_attestation') {
        const p = (Math.sin(t * 2.8) + 1) / 2
        attestPulse.current.position.copy(teeToAttest.getPoint(p))
      }
    }

    elasticPulses.current.forEach((m, idx) => {
      if (!m) return
      m.visible = scenario === 'wsr_scheduling'
      if (scenario === 'wsr_scheduling') {
        const p = (t * 0.52 + idx * 0.4) % 1
        m.position.copy(idx === 0 ? hardenedToProd.getPoint(p) : hardenedToDev.getPoint(p))
      }
    })

    if (attackPulse.current) {
      const showAttack = scenario === 'hypervisor_dump' || scenario === 'kernel_escape'
      attackPulse.current.visible = showAttack
      if (scenario === 'hypervisor_dump') {
        const p = (t * 0.78) % 1
        if (p < 0.65) {
          attackPulse.current.position.copy(hostDumpAttempt.getPoint(p / 0.65))
          attackPulse.current.scale.setScalar(1.05)
        } else {
          const b = (p - 0.65) / 0.35
          attackPulse.current.position.set(b * 0.85, 0.2 - b * 0.5, 0.65 + b * 1.35)
          attackPulse.current.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      } else if (scenario === 'kernel_escape') {
        const p = (t * 0.7) % 1
        if (p < 0.55) {
          attackPulse.current.position.copy(lateralAttempt.getPoint((p / 0.55) * 0.3))
          attackPulse.current.scale.setScalar(1.05)
        } else {
          const b = (p - 0.55) / 0.45
          attackPulse.current.position.set(2.85 + b * 0.9, 0.8 + Math.sin(b * Math.PI) * 0.6, 0.4 + b * 0.85)
          attackPulse.current.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      }
    }
  })

  return (
    <group>
      <Line
        points={teeToAttest.getPoints(12)}
        color={scenario === 'tee_attestation' ? '#38bdf8' : '#334155'}
        lineWidth={scenario === 'tee_attestation' ? 2.2 : 1.2}
        dashed
        dashSize={0.14}
        gapSize={0.08}
      />

      {scenario === 'wsr_scheduling' && (
        <>
          <Line points={hardenedToProd.getPoints(20)} color="#14b8a6" lineWidth={1.8} dashed dashSize={0.14} gapSize={0.08} />
          <Line points={hardenedToDev.getPoints(20)} color="#14b8a6" lineWidth={1.8} dashed dashSize={0.14} gapSize={0.08} />
        </>
      )}

      {scenario === 'kernel_escape' && (
        <Line points={lateralAttempt.getPoints(32)} color="#ef4444" lineWidth={2} dashed dashSize={0.16} gapSize={0.1} />
      )}

      {scenario === 'hypervisor_dump' && (
        <Line points={hostDumpAttempt.getPoints(12)} color="#ef4444" lineWidth={2.2} dashed dashSize={0.14} gapSize={0.08} />
      )}

      <mesh ref={attestPulse}>
        <octahedronGeometry args={[0.12, 0]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.5} />
      </mesh>

      {[0, 1].map((i) => (
        <mesh
          key={`el-${i}`}
          ref={(el) => {
            elasticPulses.current[i] = el
          }}
        >
          <sphereGeometry args={[0.1, 16, 16]} />
          <meshStandardMaterial color="#2dd4bf" emissive="#14b8a6" emissiveIntensity={1.3} />
        </mesh>
      ))}

      <mesh ref={attackPulse}>
        <octahedronGeometry args={[0.13, 0]} />
        <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={1.5} />
      </mesh>
    </group>
  )
}

function RuntimeStage({ scenario, paused }: { scenario: RuntimeScenario; paused: boolean }) {
  const teeShellRef = useRef<THREE.Mesh | null>(null)
  const verifierRef = useRef<THREE.Mesh | null>(null)
  const gvisorRef = useRef<THREE.Mesh | null>(null)
  const foundRingRef = useRef<THREE.Mesh | null>(null)

  const dumpAttack = scenario === 'hypervisor_dump'
  const escapeAttack = scenario === 'kernel_escape'
  const attestActive = scenario === 'tee_attestation'

  useFrame((_, delta) => {
    if (paused) return
    if (teeShellRef.current) {
      teeShellRef.current.rotation.y += delta * (dumpAttack ? 1.4 : 0.45)
    }
    if (verifierRef.current) {
      verifierRef.current.rotation.y += delta * 0.7
      verifierRef.current.rotation.x += delta * 0.2
    }
    if (gvisorRef.current) {
      gvisorRef.current.rotation.y -= delta * (escapeAttack ? 1.5 : 0.35)
    }
    if (foundRingRef.current) {
      foundRingRef.current.rotation.z += delta * 0.5
    }
  })

  return (
    <>
      <color attach="background" args={['#08101e']} />
      <fog attach="fog" args={['#08101e', 14, 29]} />

      <ambientLight intensity={0.68} />
      <directionalLight position={[6, 9, 7]} intensity={1.35} color="#e2e8f0" />
      <pointLight position={[0, 2.8, 2.2]} intensity={1.2} color="#38bdf8" distance={10} />
      <pointLight position={[0, 0.5, 2.4]} intensity={1.25} color={dumpAttack ? '#ef4444' : '#14b8a6'} distance={9} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.95, 0]}>
        <planeGeometry args={[20, 11]} />
        <meshStandardMaterial color="#0f172a" roughness={0.88} metalness={0.12} />
      </mesh>
      <ContactShadows position={[0, -0.93, 0]} opacity={0.45} scale={18} blur={2.4} far={4} />

      {/* Top: Google Cloud Attestation (RATS Verifier + Cloud KMS) */}
      <group position={[0, 2.6, 0]}>
        <mesh ref={verifierRef}>
          <octahedronGeometry args={[0.48, 0]} />
          <meshStandardMaterial
            color={attestActive ? '#38bdf8' : '#334155'}
            emissive={attestActive ? '#0284c7' : '#0f172a'}
            emissiveIntensity={attestActive ? 1.0 : 0.2}
            metalness={0.55}
            roughness={0.2}
          />
        </mesh>
        <Html position={[0, 0.85, 0]} center distanceFactor={10.2}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-sky-500/40 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-sky-100 shadow-lg">
            <div className="font-semibold">Cloud Attestation (RATS) + KMS</div>
            <div className="text-[11px] text-sky-300">
              {attestActive ? '验签通过 · 签发 EAT 释放密钥' : '硬件远程证明与密钥释放'}
            </div>
          </div>
        </Html>
      </group>

      {/* Left Pool: WSR Foundational Dedicated Pool */}
      <group position={[-4.2, 0.2, 0]}>
        <mesh position={[0, -0.75, 0]}>
          <boxGeometry args={[2.1, 0.22, 1.8]} />
          <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh ref={foundRingRef} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.6, 0]}>
          <torusGeometry args={[1.18, 0.04, 12, 48]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.95} />
        </mesh>
        <Float speed={paused ? 0 : 1.3} rotationIntensity={0.04} floatIntensity={0.1}>
          <RoundedBox args={[1.1, 0.95, 1.0]} radius={0.12} smoothness={4}>
            <meshStandardMaterial color="#0369a1" emissive="#0284c7" emissiveIntensity={0.35} metalness={0.45} roughness={0.28} />
          </RoundedBox>
        </Float>
        <Html position={[0, -1.22, 0]} center distanceFactor={10.2}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-sky-500/40 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">Foundational 专用机池</div>
            <div className="text-[11px] text-sky-300">IAM / Keystore · 绝不混布</div>
          </div>
        </Html>
      </group>

      {/* Center Pool: Production Pool + Confidential Computing TEE Enclave */}
      <group position={[0, 0.2, 0]}>
        <mesh position={[0, -0.75, 0]}>
          <boxGeometry args={[2.3, 0.22, 1.9]} />
          <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.3} />
        </mesh>
        <Float speed={paused ? 0 : 1.4} rotationIntensity={0.05} floatIntensity={0.1}>
          <RoundedBox args={[0.96, 0.86, 0.96]} radius={0.12} smoothness={4}>
            <meshStandardMaterial
              color="#0f766e"
              emissive="#14b8a6"
              emissiveIntensity={attestActive ? 0.65 : 0.35}
              metalness={0.45}
              roughness={0.25}
            />
          </RoundedBox>
        </Float>
        {/* Hardware Memory Encryption Shield (SEV-SNP / Intel TDX) */}
        <mesh ref={teeShellRef}>
          <icosahedronGeometry args={[1.05, 1]} />
          <meshStandardMaterial
            color={dumpAttack ? '#10b981' : '#2dd4bf'}
            wireframe
            transparent
            opacity={dumpAttack || attestActive ? 0.72 : 0.38}
          />
        </mesh>
        <Html position={[0, -1.25, 0]} center distanceFactor={10.2}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-teal-500/45 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">生产池 · 机密计算 TEE</div>
            <div className="text-[11px] text-teal-300">
              {dumpAttack ? '内存硬件加密 · 宿主机无法明文读取' : 'AMD SEV-SNP / Intel TDX'}
            </div>
          </div>
        </Html>
      </group>

      {/* Right Pool: Dev / Unhardened Pool with gVisor Sandbox */}
      <group position={[4.2, 0.2, 0]}>
        <mesh position={[0, -0.75, 0]}>
          <boxGeometry args={[2.1, 0.22, 1.8]} />
          <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.3} />
        </mesh>
        <RoundedBox args={[0.92, 0.82, 0.92]} radius={0.1} smoothness={4}>
          <meshStandardMaterial
            color={escapeAttack ? '#b45309' : '#475569'}
            emissive={escapeAttack ? '#f59e0b' : '#000000'}
            emissiveIntensity={0.55}
            metalness={0.4}
            roughness={0.3}
          />
        </RoundedBox>
        <mesh ref={gvisorRef}>
          <boxGeometry args={[1.38, 1.24, 1.38]} />
          <meshStandardMaterial
            color={escapeAttack ? '#f59e0b' : '#94a3b8'}
            wireframe
            transparent
            opacity={escapeAttack ? 0.85 : 0.35}
          />
        </mesh>
        <Html position={[0, -1.22, 0]} center distanceFactor={10.2}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">Unhardened 隔离池</div>
            <div className="text-[11px]" style={{ color: escapeAttack ? '#fcd34d' : '#cbd5e1' }}>
              {escapeAttack ? 'gVisor + WSR 物理断路遏制' : '实验/不可信负载 + gVisor'}
            </div>
          </div>
        </Html>
      </group>

      {/* Optional Hardened Elastic Workload badge on wsr_scheduling */}
      {scenario === 'wsr_scheduling' && (
        <group position={[2.25, 0.25, 1.35]}>
          <RoundedBox args={[0.68, 0.48, 0.68]} radius={0.08} smoothness={4}>
            <meshStandardMaterial color="#0d9488" emissive="#14b8a6" emissiveIntensity={0.45} />
          </RoundedBox>
          <Html position={[0, 0.65, 0]} center distanceFactor={10.2}>
            <div className="pointer-events-none whitespace-nowrap rounded-md border border-teal-500/45 bg-slate-900/95 px-2 py-0.5 text-center text-[11px] text-teal-200 shadow">
              Hardened 弹性填充负载
            </div>
          </Html>
        </group>
      )}

      {/* Optional Host Hypervisor Attacker Node on hypervisor_dump */}
      {dumpAttack && (
        <group position={[0, -0.65, 2.2]}>
          <RoundedBox args={[1.0, 0.5, 0.72]} radius={0.08} smoothness={4}>
            <meshStandardMaterial color="#991b1b" emissive="#ef4444" emissiveIntensity={0.65} />
          </RoundedBox>
          <Html position={[0, -0.58, 0]} center distanceFactor={10.2}>
            <div className="pointer-events-none whitespace-nowrap rounded-md border border-rose-500/50 bg-slate-900/95 px-2.5 py-1 text-center text-[11px] text-rose-200 shadow-lg">
              <div className="font-semibold">失陷 Hypervisor 内存抓取</div>
              <div className="text-[10px] text-rose-300">仅读取到硬件加密密文</div>
            </div>
          </Html>
        </group>
      )}

      <RuntimeStreams scenario={scenario} paused={paused} />
    </>
  )
}

export default function ConfidentialWsr3DDemo() {
  const [scenario, setScenario] = useState<RuntimeScenario>('wsr_scheduling')
  const [paused, setPaused] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)

  const current = RUNTIME_SCENARIOS[scenario]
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
              WSR 工作负载安全环、gVisor 与机密计算（TEE）3D 交互演示
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              观察 Google 如何通过物理机池分环调度（WSR）、用户态沙箱（gVisor）与硬件加密内存（AMD SEV-SNP / Intel TDX）保护运行中的工作负载与使用中数据（Data in Use）。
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
          {(Object.keys(RUNTIME_SCENARIOS) as RuntimeScenario[]).map((k) => {
            const item = RUNTIME_SCENARIOS[k]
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

            <DemoViewport className="h-[400px] bg-[#08101e] sm:h-[440px]" fullscreenTitle="WSR 工作负载安全环与机密计算 3D">
        <Canvas
          key={cameraKey}
          dpr={[1, 2]}
          camera={{ position: [0, 3.2, 11.4], fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <RuntimeStage scenario={scenario} paused={paused} />
          <OrbitControls
            enablePan={false}
            minDistance={6.5}
            maxDistance={17}
            maxPolarAngle={Math.PI / 2 - 0.08}
            target={[0, 0.7, 0]}
          />
        </Canvas>
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs">
          WSR & Confidential TEE 3D · 拖拽旋转 / 滚轮缩放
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
            <strong>核心机制：</strong>
            <code className="ml-1 rounded bg-black/10 px-1.5 py-0.5 font-mono dark:bg-white/10">
              {current.techSpec}
            </code>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {current.checks.map((c) => {
            const cls =
              c.status === 'pass'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : c.status === 'warn'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            const txt = c.status === 'pass' ? '生效' : c.status === 'warn' ? '隔离/边界提示' : '拦截阻断'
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
