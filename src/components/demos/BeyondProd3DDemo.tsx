import React, { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import DemoViewport from './DemoViewport'

type ScenarioId = 'normal' | 'edge_ddos' | 'supply_chain' | 'lateral_move'

interface PrincipleStatus {
  id: string
  title: string
  googleImpl: string
  openEquivalent: string
  state: 'active' | 'blocking' | 'standby'
  note: string
}

interface ScenarioConfig {
  id: ScenarioId
  label: string
  badge: string
  summary: string
  bannerTone: 'allow' | 'block'
  principles: PrincipleStatus[]
}

const SCENARIOS: Record<ScenarioId, ScenarioConfig> = {
  normal: {
    id: 'normal',
    label: '正常端到端调用',
    badge: 'END-TO-END VERIFIED',
    summary:
      '外部流量经 GFE 完成 TLS 终结与用户认证（签发 EUC 票据）；Borg 仅运行通过 BAB 溯源校验的服务；Service A 与 Service B 经 ALTS 双向认证并验证 EUC 后，读写 AES-256 分片加密存储。',
    bannerTone: 'allow',
    principles: [
      {
        id: 'edge',
        title: '1. 边缘网络防护',
        googleImpl: 'GFE（Google Front End）',
        openEquivalent: 'Cloud Load Balancing / Cloud Armor / Envoy',
        state: 'active',
        note: '终止外部 TLS 连接，执行全局负载均衡与基础 DoS 清洗，并签发端到端用户上下文（EUC）。',
      },
      {
        id: 'provenance',
        title: '2. 可信机器与代码溯源',
        googleImpl: 'Titan 芯片 + Verified Boot + BAB',
        openEquivalent: 'Shielded GKE Nodes + Binary Authorization / SLSA',
        state: 'active',
        note: '宿主机通过 Titan 硬件根信任验证启动，Borg 仅放行经过代码评审和可信构建签名的二进制。',
      },
      {
        id: 'alts',
        title: '3. 服务间零固有信任',
        googleImpl: 'ALTS（含后量子 ML-KEM）',
        openEquivalent: 'Cloud Service Mesh / Istio mTLS',
        state: 'active',
        note: '服务身份绑定于工作负载而非 IP/主机名，Service A 与 Service B 建立双向认证加密 RPC。',
      },
      {
        id: 'choke',
        title: '4. 一致策略控制点（Choke Points）',
        googleImpl: 'EUC 票据 + 中央策略检查点',
        openEquivalent: 'OPA Gatekeeper / Policy Controller / IAM',
        state: 'active',
        note: '核心数据微服务校验请求携带的 EUC 票据，确保访问源自合法终端用户授权，无需各业务重复实现鉴权。',
      },
      {
        id: 'isolation',
        title: '5. 工作负载隔离与数据加密',
        googleImpl: 'gVisor / Borg 隔离 + WSR + AES-256 DEK/KEK',
        openEquivalent: 'GKE Sandbox (gVisor) + Confidential GKE + Cloud KMS',
        state: 'active',
        note: '多租户容器运行在用户态内核沙箱与不同敏感环（WSR）中，落盘数据按分片使用独立 DEK 加密。',
      },
    ],
  },
  edge_ddos: {
    id: 'edge_ddos',
    label: '边缘 DDoS 洪水攻击',
    badge: 'BLOCKED AT GFE EDGE',
    summary:
      '海量异常洪水流量指向公网入口，多层软硬件负载均衡器与 GFE 将遥测信号上报中央 DoS 防护服务，恶意请求在边缘被直接丢弃/限流，内部 Borg 微服务与存储层完全隔离零受影响。',
    bannerTone: 'block',
    principles: [
      {
        id: 'edge',
        title: '1. 边缘网络防护',
        googleImpl: 'GFE + 中央 DoS 防护服务',
        openEquivalent: 'Cloud Armor + Global External Load Balancer',
        state: 'blocking',
        note: '检测到 L3/L4 与 L7 应用层异常流量特征，边缘节点直接阻断并弹回恶意数据包。',
      },
      {
        id: 'provenance',
        title: '2. 可信机器与代码溯源',
        googleImpl: 'Titan + BAB',
        openEquivalent: 'Shielded Nodes + Binary Authorization',
        state: 'standby',
        note: '内部服务未暴露公网 IP，仅通过 GFE 反向代理发布，攻击面收敛在边缘层。',
      },
      {
        id: 'alts',
        title: '3. 服务间零固有信任',
        googleImpl: 'ALTS 内部 RPC 通道',
        openEquivalent: 'Istio / Cloud Service Mesh mTLS',
        state: 'standby',
        note: '内部东西向链路未收到任何未经清洗的外部畸形流量。',
      },
      {
        id: 'choke',
        title: '4. 一致策略控制点',
        googleImpl: 'GFE 认证入口',
        openEquivalent: 'Envoy / IAP',
        state: 'standby',
        note: '未通过边缘防护的连接不会进入中央身份认证与 EUC 票据签发流程。',
      },
      {
        id: 'isolation',
        title: '5. 工作负载隔离与数据加密',
        googleImpl: 'Borg + 加密存储',
        openEquivalent: 'GKE + KMS',
        state: 'standby',
        note: '后端计算与存储资源保持低负载正常运行。',
      },
    ],
  },
  supply_chain: {
    id: 'supply_chain',
    label: '供应链投毒 / 未评审部署',
    badge: 'BLOCKED BY BAB (SLSA)',
    summary:
      '模拟攻击者窃取开发者账号或内部人员试图单方面部署未经双人代码评审、非可信构建机产出的篡改镜像。部署阶段 Binary Authorization for Borg (BAB) 校验溯源签名失败，直接阻断上线。',
    bannerTone: 'block',
    principles: [
      {
        id: 'edge',
        title: '1. 边缘网络防护',
        googleImpl: 'GFE',
        openEquivalent: 'Cloud Load Balancing',
        state: 'standby',
        note: '正常外部流量仍由现有已验证版本稳定承接。',
      },
      {
        id: 'provenance',
        title: '2. 可信机器与代码溯源',
        googleImpl: 'Binary Authorization for Borg (BAB)',
        openEquivalent: 'Binary Authorization + SLSA Attestation',
        state: 'blocking',
        note: '部署准入检查发现构建制品缺少代码双人评审记录与可信构建签名，强制拒绝调度并拒绝签发生产 ALTS 身份。',
      },
      {
        id: 'alts',
        title: '3. 服务间零固有信任',
        googleImpl: 'Borg Prime 凭据签发',
        openEquivalent: 'SPIFFE / Istio CA',
        state: 'blocking',
        note: '未通过 BAB 与主机完整性校验的工作负载无法获取生产服务 ALTS 证书，即使强行启动也无法调用任何下游。',
      },
      {
        id: 'choke',
        title: '4. 一致策略控制点',
        googleImpl: '双人审批（Two-Person Rule）',
        openEquivalent: 'Admission Controller / OPA',
        state: 'active',
        note: '限制单名工程师或失陷账号单方面修改生产代码访问用户数据，降低内部人威胁（Insider Risk）。',
      },
      {
        id: 'isolation',
        title: '5. 工作负载隔离与数据加密',
        googleImpl: 'WSR + DEK/KEK',
        openEquivalent: 'GKE Sandbox + KMS',
        state: 'standby',
        note: '敏感数据服务与密钥体系未接触到未经授权的二进制代码。',
      },
    ],
  },
  lateral_move: {
    id: 'lateral_move',
    label: '前端容器失陷后横向移动',
    badge: 'CONTAINED BY gVisor + ALTS/EUC',
    summary:
      '假设处理外部不可信输入的前端服务（Service A）因业务 0-day 漏洞被攻破：gVisor 沙箱阻断其向宿主机内核逃逸；攻击者伪造批量查询直连核心服务（Service B）时，因缺少合法 EUC 票据且超出 ALTS 授权策略，在控制点被直接拦截。',
    bannerTone: 'block',
    principles: [
      {
        id: 'edge',
        title: '1. 边缘网络防护',
        googleImpl: 'GFE',
        openEquivalent: 'Envoy / Cloud Armor',
        state: 'active',
        note: '合法 HTTPS 请求携带应用层 0-day 载荷抵达前端服务，验证了「单靠网络边界防御远远不够」。',
      },
      {
        id: 'provenance',
        title: '2. 可信机器与代码溯源',
        googleImpl: 'Titan + Verified Boot',
        openEquivalent: 'Shielded GKE Nodes',
        state: 'active',
        note: '底层固件与宿主机完整性未受影响，异常行为被主机/网络入侵检测管线实时捕获。',
      },
      {
        id: 'alts',
        title: '3. 服务间零固有信任',
        googleImpl: 'ALTS 细粒度方法级 ACL',
        openEquivalent: 'Istio AuthorizationPolicy',
        state: 'blocking',
        note: '即使同处数据中心内网，Service B 也绝不信任 Service A 的 IP，严格校验 ALTS 服务身份与允许调用的 RPC 方法白名单。',
      },
      {
        id: 'choke',
        title: '4. 一致策略控制点（Choke Points）',
        googleImpl: 'EUC 终端用户上下文票据验证',
        openEquivalent: 'JWT / OIDC Context + OPA',
        state: 'blocking',
        note: '攻击者试图批量拉取其他用户数据时，因无法伪造由中央身份服务签发的对应用户 EUC 票据，访问在 Choke Point 被直接拒绝。',
      },
      {
        id: 'isolation',
        title: '5. 工作负载隔离与数据加密',
        googleImpl: 'gVisor 沙箱 + WSR 调度隔离',
        openEquivalent: 'GKE Sandbox + Dedicated Node Pools',
        state: 'blocking',
        note: '前端容器被困在 gVisor 用户态内核中，且 WSR 确保其不会与核心密钥/编排服务调度在同一物理机上，彻底缩小爆炸半径。',
      },
    ],
  },
}

interface FlowAnimationProps {
  scenario: ScenarioId
  paused: boolean
}

function BeyondProdFlows({ scenario, paused }: FlowAnimationProps) {
  const edgePackets = useRef<Array<THREE.Mesh | null>>([])
  const eastWestPackets = useRef<Array<THREE.Mesh | null>>([])
  const storagePackets = useRef<Array<THREE.Mesh | null>>([])
  const babPulse = useRef<THREE.Mesh | null>(null)
  const clockRef = useRef(0)

  const internetToGfe = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-6.4, 0.35, 0.35),
        new THREE.Vector3(-5.5, 0.9, 0.25),
        new THREE.Vector3(-4.5, 0.25, 0),
      ),
    [],
  )

  const gfeToSvcA = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-4.1, 0.25, 0),
        new THREE.Vector3(-2.9, 0.75, 0.25),
        new THREE.Vector3(-1.7, 0.25, 0),
      ),
    [],
  )

  const svcAToSvcB = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-1.15, 0.25, 0),
        new THREE.Vector3(0.2, 0.85, -0.25),
        new THREE.Vector3(1.55, 0.25, 0),
      ),
    [],
  )

  const svcBToStorage = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(2.15, 0.25, 0),
        new THREE.Vector3(3.35, 0.72, 0.2),
        new THREE.Vector3(4.55, 0.25, 0),
      ),
    [],
  )

  const babToSvcA = useMemo(
    () =>
      new THREE.LineCurve3(
        new THREE.Vector3(-1.45, 2.35, 0),
        new THREE.Vector3(-1.45, 0.95, 0),
      ),
    [],
  )

  const lines = useMemo(
    () => ({
      inLine: internetToGfe.getPoints(20),
      gfeLine: gfeToSvcA.getPoints(24),
      ewLine: svcAToSvcB.getPoints(28),
      stLine: svcBToStorage.getPoints(24),
      babLine: babToSvcA.getPoints(10),
    }),
    [internetToGfe, gfeToSvcA, svcAToSvcB, svcBToStorage, babToSvcA],
  )

  useFrame((_, delta) => {
    if (!paused) {
      clockRef.current += delta
    }
    const t = clockRef.current

    // 1. Internet -> GFE -> Svc A packets
    edgePackets.current.forEach((mesh, i) => {
      if (!mesh) return
      const phase = (t * (scenario === 'edge_ddos' ? 0.95 : 0.42) + i / 4) % 1

      if (scenario === 'edge_ddos') {
        if (phase < 0.65) {
          mesh.position.copy(internetToGfe.getPoint(phase / 0.65))
          mesh.scale.setScalar(1.05)
        } else {
          // Deflect back at GFE edge shield
          const b = (phase - 0.65) / 0.35
          mesh.position.set(-4.55 - b * 1.4, 0.35 + Math.sin(b * Math.PI) * 0.85, b * 1.2 * (i % 2 === 0 ? 1 : -1))
          mesh.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      } else {
        // Flow smoothly Internet -> GFE -> Svc A
        if (phase < 0.42) {
          mesh.position.copy(internetToGfe.getPoint(phase / 0.42))
        } else {
          mesh.position.copy(gfeToSvcA.getPoint((phase - 0.42) / 0.58))
        }
        mesh.scale.setScalar(0.95)
      }
    })

    // 2. Service A -> Service B (ALTS + EUC)
    eastWestPackets.current.forEach((mesh, i) => {
      if (!mesh) return
      if (scenario === 'edge_ddos') {
        mesh.visible = false
        return
      }
      mesh.visible = true
      const phase = (t * 0.48 + i / 3) % 1

      if (scenario === 'lateral_move') {
        if (phase < 0.72) {
          mesh.position.copy(svcAToSvcB.getPoint(phase / 0.72))
          mesh.scale.setScalar(1.0)
        } else {
          // Blocked at Service B ALTS / EUC choke point
          const b = (phase - 0.72) / 0.28
          mesh.position.set(1.25 - b * 1.1, 0.35 + Math.sin(b * Math.PI) * 0.7, b * 0.85)
          mesh.scale.setScalar(Math.max(0.05, 1 - b * 0.85))
        }
      } else if (scenario === 'supply_chain') {
        // Existing clean service still runs quietly, slow amber warning pulse
        mesh.position.copy(svcAToSvcB.getPoint(phase))
        mesh.scale.setScalar(0.75)
      } else {
        mesh.position.copy(svcAToSvcB.getPoint(phase))
        mesh.scale.setScalar(1.0)
      }
    })

    // 3. Service B -> Storage (DEK/KEK encrypted chunks)
    storagePackets.current.forEach((mesh, i) => {
      if (!mesh) return
      if (scenario !== 'normal') {
        mesh.visible = false
        return
      }
      mesh.visible = true
      const phase = (t * 0.44 + i / 2) % 1
      mesh.position.copy(svcBToStorage.getPoint(phase))
    })

    // 4. BAB attestation beam pulse
    if (babPulse.current) {
      const p = (t * (scenario === 'supply_chain' ? 1.1 : 0.6)) % 1
      if (scenario === 'supply_chain' && p > 0.65) {
        // Rejected at admission gate
        const b = (p - 0.65) / 0.35
        babPulse.current.position.set(-1.45 + b * 0.8, 1.45 + b * 0.6, b * 0.5)
        babPulse.current.scale.setScalar(Math.max(0.1, 1 - b * 0.8))
      } else {
        babPulse.current.position.copy(babToSvcA.getPoint(scenario === 'supply_chain' ? p / 0.65 : p))
        babPulse.current.scale.setScalar(1)
      }
    }
  })

  const ewColor = scenario === 'lateral_move' ? '#ef4444' : '#14b8a6'
  const babColor = scenario === 'supply_chain' ? '#ef4444' : '#38bdf8'

  return (
    <group>
      <Line
        points={lines.inLine}
        color={scenario === 'edge_ddos' ? '#ef4444' : '#64748b'}
        lineWidth={scenario === 'edge_ddos' ? 2.4 : 1.5}
        dashed
        dashSize={0.18}
        gapSize={0.1}
      />
      <Line
        points={lines.gfeLine}
        color={scenario === 'edge_ddos' ? '#334155' : '#38bdf8'}
        lineWidth={1.8}
        dashed={scenario === 'edge_ddos'}
        dashSize={0.16}
        gapSize={0.1}
      />
      <Line
        points={lines.ewLine}
        color={scenario === 'edge_ddos' ? '#334155' : ewColor}
        lineWidth={scenario === 'normal' ? 2.5 : 1.8}
        dashed={scenario !== 'normal'}
        dashSize={0.18}
        gapSize={0.1}
      />
      <Line
        points={lines.stLine}
        color={scenario === 'normal' ? '#10b981' : '#334155'}
        lineWidth={scenario === 'normal' ? 2.2 : 1.3}
        dashed={scenario !== 'normal'}
        dashSize={0.16}
        gapSize={0.1}
      />
      <Line points={lines.babLine} color={babColor} lineWidth={2} dashed dashSize={0.12} gapSize={0.08} />

      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={`edge-p-${i}`}
          ref={(el) => {
            edgePackets.current[i] = el
          }}
        >
          <sphereGeometry args={[0.1, 18, 18]} />
          <meshStandardMaterial
            color={scenario === 'edge_ddos' ? '#f87171' : '#38bdf8'}
            emissive={scenario === 'edge_ddos' ? '#ef4444' : '#0ea5e9'}
            emissiveIntensity={1.3}
          />
        </mesh>
      ))}

      {[0, 1, 2].map((i) => (
        <mesh
          key={`ew-p-${i}`}
          ref={(el) => {
            eastWestPackets.current[i] = el
          }}
        >
          <sphereGeometry args={[0.105, 18, 18]} />
          <meshStandardMaterial
            color={ewColor}
            emissive={ewColor}
            emissiveIntensity={1.35}
          />
        </mesh>
      ))}

      {[0, 1].map((i) => (
        <mesh
          key={`st-p-${i}`}
          ref={(el) => {
            storagePackets.current[i] = el
          }}
        >
          <boxGeometry args={[0.15, 0.15, 0.15]} />
          <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={1.2} />
        </mesh>
      ))}

      <mesh ref={babPulse}>
        <octahedronGeometry args={[0.11, 0]} />
        <meshStandardMaterial color={babColor} emissive={babColor} emissiveIntensity={1.4} />
      </mesh>
    </group>
  )
}

interface StageProps {
  scenario: ScenarioId
  paused: boolean
}

function BeyondProdStage({ scenario, paused }: StageProps) {
  const gfeShieldRef = useRef<THREE.Mesh | null>(null)
  const babCoreRef = useRef<THREE.Mesh | null>(null)
  const chokeRingRef = useRef<THREE.Mesh | null>(null)
  const sandboxShellRef = useRef<THREE.Mesh | null>(null)

  useFrame((_, delta) => {
    if (paused) return
    if (gfeShieldRef.current) {
      gfeShieldRef.current.rotation.z += delta * (scenario === 'edge_ddos' ? 1.8 : 0.55)
    }
    if (babCoreRef.current) {
      babCoreRef.current.rotation.y += delta * 0.75
      babCoreRef.current.rotation.x += delta * 0.25
    }
    if (chokeRingRef.current) {
      chokeRingRef.current.rotation.z -= delta * (scenario === 'lateral_move' ? 1.9 : 0.6)
    }
    if (sandboxShellRef.current) {
      sandboxShellRef.current.rotation.y += delta * 0.35
    }
  })

  const gfeColor = scenario === 'edge_ddos' ? '#ef4444' : '#38bdf8'
  const babColor = scenario === 'supply_chain' ? '#ef4444' : '#38bdf8'
  const svcAColor = scenario === 'lateral_move' ? '#f59e0b' : '#14b8a6'
  const chokeColor = scenario === 'lateral_move' ? '#ef4444' : '#10b981'

  return (
    <>
      <color attach="background" args={['#08101e']} />
      <fog attach="fog" args={['#08101e', 14, 28]} />

      <ambientLight intensity={0.65} />
      <directionalLight position={[6, 9, 7]} intensity={1.35} color="#e2e8f0" />
      <pointLight position={[-4.3, 1.2, 2.2]} intensity={1.2} color={gfeColor} distance={9} />
      <pointLight position={[-1.45, 2.8, 2.2]} intensity={1.1} color={babColor} distance={9} />
      <pointLight position={[1.7, 1.0, 2.2]} intensity={1.1} color={chokeColor} distance={9} />

      {/* Base architectural floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.82, 0]}>
        <planeGeometry args={[20, 10]} />
        <meshStandardMaterial color="#0f172a" roughness={0.88} metalness={0.12} />
      </mesh>
      <ContactShadows position={[0, -0.8, 0]} opacity={0.45} scale={18} blur={2.4} far={4} />

      {/* 1. Edge: GFE (Google Front End) */}
      <group position={[-4.3, 0.25, 0]}>
        <mesh ref={gfeShieldRef} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.78, 0.075, 16, 48]} />
          <meshStandardMaterial
            color={gfeColor}
            emissive={gfeColor}
            emissiveIntensity={1.05}
            metalness={0.5}
            roughness={0.2}
          />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.7, 36]} />
          <meshStandardMaterial
            color={gfeColor}
            transparent
            opacity={scenario === 'edge_ddos' ? 0.36 : 0.12}
            side={THREE.DoubleSide}
          />
        </mesh>
        <Html position={[0, -1.08, 0]} center distanceFactor={10.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">GFE 全球边缘层</div>
            <div className="text-[11px]" style={{ color: gfeColor }}>
              {scenario === 'edge_ddos' ? 'DoS 拦截清洗中' : 'TLS 终结 + EUC 签发'}
            </div>
          </div>
        </Html>
      </group>

      {/* 2. Top Control Plane: BAB (Binary Authorization for Borg / SLSA) */}
      <group position={[-1.45, 2.55, 0]}>
        <mesh ref={babCoreRef}>
          <octahedronGeometry args={[0.5, 0]} />
          <meshStandardMaterial
            color={babColor}
            emissive={babColor}
            emissiveIntensity={0.85}
            metalness={0.55}
            roughness={0.2}
          />
        </mesh>
        <Html position={[0, 0.85, 0]} center distanceFactor={10.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-sky-500/40 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-sky-100 shadow-lg">
            <div className="font-semibold">BAB 部署准入 (SLSA)</div>
            <div className="text-[11px]" style={{ color: babColor }}>
              {scenario === 'supply_chain' ? '校验失败 · 拒绝未评审镜像' : '代码评审 + 可信构建签发'}
            </div>
          </div>
        </Html>
      </group>

      {/* 3. Service A (Borg + Titan Root of Trust + gVisor Sandbox) */}
      <group position={[-1.45, 0.25, 0]}>
        {/* Titan Hardware Root of Trust base */}
        <mesh position={[0, -0.68, 0]}>
          <boxGeometry args={[1.38, 0.18, 1.38]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.25} />
        </mesh>
        <Float speed={paused ? 0 : 1.5} rotationIntensity={0.05} floatIntensity={0.1}>
          <RoundedBox args={[0.92, 0.82, 0.92]} radius={0.12} smoothness={4}>
            <meshStandardMaterial
              color={svcAColor}
              emissive={svcAColor}
              emissiveIntensity={scenario === 'lateral_move' ? 0.55 : 0.25}
              metalness={0.35}
              roughness={0.3}
            />
          </RoundedBox>
        </Float>
        {/* gVisor Sandbox translucent containment wireframe */}
        <mesh ref={sandboxShellRef}>
          <boxGeometry args={[1.34, 1.24, 1.34]} />
          <meshStandardMaterial
            color={scenario === 'lateral_move' ? '#f59e0b' : '#2dd4bf'}
            wireframe
            transparent
            opacity={scenario === 'lateral_move' ? 0.78 : 0.35}
          />
        </mesh>
        <Html position={[0, -1.2, 0]} center distanceFactor={10.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">前端微服务 (Borg)</div>
            <div className="text-[11px] text-teal-300">
              {scenario === 'lateral_move' ? 'gVisor 沙箱遏制逃逸' : 'Titan 信任根 + gVisor'}
            </div>
          </div>
        </Html>
      </group>

      {/* 4. Service B (Backend + ALTS/EUC Choke Point + WSR) */}
      <group position={[1.85, 0.25, 0]}>
        {/* Choke point shield ring facing Service A */}
        <mesh ref={chokeRingRef} position={[-0.65, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.56, 0.055, 14, 40]} />
          <meshStandardMaterial
            color={chokeColor}
            emissive={chokeColor}
            emissiveIntensity={1.15}
            metalness={0.5}
            roughness={0.2}
          />
        </mesh>
        {/* Titan base */}
        <mesh position={[0, -0.68, 0]}>
          <boxGeometry args={[1.38, 0.18, 1.38]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.25} />
        </mesh>
        <RoundedBox args={[0.98, 0.92, 0.98]} radius={0.12} smoothness={4}>
          <meshStandardMaterial color="#0f766e" metalness={0.45} roughness={0.28} />
        </RoundedBox>
        <Html position={[0, -1.2, 0]} center distanceFactor={10.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">核心数据服务 (WSR)</div>
            <div className="text-[11px]" style={{ color: chokeColor }}>
              {scenario === 'lateral_move' ? 'ALTS + EUC 阻断越权' : 'ALTS 双向认证 + EUC 校验'}
            </div>
          </div>
        </Html>
      </group>

      {/* 5. Encrypted Chunked Storage (DEK / KEK / Keystore) */}
      <group position={[4.75, 0.25, 0]}>
        <Float speed={paused ? 0 : 1.3} rotationIntensity={0.04} floatIntensity={0.1}>
          {[-0.36, 0.02, 0.4].map((y, idx) => (
            <mesh key={idx} position={[0, y, 0]}>
              <cylinderGeometry args={[0.62, 0.62, 0.28, 32]} />
              <meshStandardMaterial
                color={idx === 2 ? '#0d9488' : '#334155'}
                emissive={idx === 2 ? '#0f766e' : '#000000'}
                emissiveIntensity={0.45}
                metalness={0.45}
                roughness={0.3}
              />
            </mesh>
          ))}
        </Float>
        <Html position={[0, -1.12, 0]} center distanceFactor={10.5}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900/92 px-2.5 py-1 text-center text-xs text-slate-100 shadow-lg">
            <div className="font-semibold">分片加密存储</div>
            <div className="text-[11px] text-emerald-300">AES-256 DEK / KEK</div>
          </div>
        </Html>
      </group>

      {/* East-West ALTS label floating between Service A & B */}
      <Html position={[0.18, 1.3, 0]} center distanceFactor={10.5}>
        <div className="pointer-events-none whitespace-nowrap rounded border border-teal-500/35 bg-slate-950/88 px-2 py-0.5 text-[11px] font-medium text-teal-200 shadow">
          ALTS (mTLS + ML-KEM) + EUC 票据
        </div>
      </Html>

      <BeyondProdFlows scenario={scenario} paused={paused} />
    </>
  )
}

export default function BeyondProd3DDemo() {
  const [scenario, setScenario] = useState<ScenarioId>('normal')
  const [paused, setPaused] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)

  const current = SCENARIOS[scenario]

  const bannerCls =
    current.bannerTone === 'allow'
      ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
      : 'border-rose-500/30 bg-rose-500/12 text-rose-800 dark:text-rose-200'

  return (
    <div className="zt-lab-root not-content my-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60">
      {/* Header & scenario selector */}
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              BeyondProd 云原生纵深防御 3D 交互演示
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              基于 Google Cloud 官方 BeyondProd 白皮书架构：切换下方 4 种攻防与正常场景，观察 GFE 边缘防护、BAB 供应链准入、gVisor 沙箱、ALTS 双向认证与 EUC 控制点如何协同纵深防御。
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
          {(Object.keys(SCENARIOS) as ScenarioId[]).map((key) => {
            const item = SCENARIOS[key]
            const active = scenario === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setScenario(key)}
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

      {/* 3D Canvas Stage */}
            <DemoViewport className="h-[390px] bg-[#08101e] sm:h-[430px]" fullscreenTitle="BeyondProd 云原生纵深防御 3D">
        <Canvas
          key={cameraKey}
          dpr={[1, 2]}
          camera={{ position: [0.1, 3.3, 11.4], fov: 42 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <BeyondProdStage scenario={scenario} paused={paused} />
          <OrbitControls
            enablePan={false}
            minDistance={6.5}
            maxDistance={17}
            maxPolarAngle={Math.PI / 2 - 0.08}
            target={[0.2, 0.75, 0]}
          />
        </Canvas>
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs">
          BeyondProd 3D Stage · 拖拽旋转 / 滚轮缩放
        </div>
      </DemoViewport>

      {/* Verdict & Principle Breakdown */}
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

        <div className="grid grid-cols-1 gap-2.5">
          {current.principles.map((p) => {
            const stateBadge =
              p.state === 'blocking'
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : p.state === 'active'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
            const stateText =
              p.state === 'blocking' ? '核心拦截生效' : p.state === 'active' ? '正常校验中' : '纵深待命'

            return (
              <div
                key={p.id}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {p.title}
                  </span>
                  <span className="font-mono text-[11px] text-teal-700 dark:text-teal-300">
                    {p.googleImpl}
                  </span>
                  <span className={`ml-auto rounded px-1.5 py-0.5 text-[11px] font-semibold ${stateBadge}`}>
                    {stateText}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {p.note}
                </p>
                <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <strong>开源 / Google Cloud 对应实现：</strong>
                  {p.openEquivalent}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
