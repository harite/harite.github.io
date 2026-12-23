<script setup lang="ts">
import { computed, ref } from 'vue'

type IdentityLevel = 'anonymous' | 'employee_mfa' | 'admin_fido2'
type DevicePosture = 'managed_compliant' | 'byod_unmanaged' | 'compromised'
type ResourceTier = 'public_docs' | 'internal_app' | 'prod_db'
type ContextRisk = 'normal' | 'unusual_geo' | 'anomalous_exfil'

type StepStatus = 'pass' | 'warn' | 'fail'

interface EvalStep {
  id: string
  stage: string
  component: string
  status: StepStatus
  detail: string
}

interface Preset {
  id: string
  label: string
  identity: IdentityLevel
  device: DevicePosture
  resource: ResourceTier
  risk: ContextRisk
}

const identity = ref<IdentityLevel>('employee_mfa')
const device = ref<DevicePosture>('managed_compliant')
const resource = ref<ResourceTier>('internal_app')
const risk = ref<ContextRisk>('normal')

const presets: Preset[] = [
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
    label: '高敏生产运维',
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
    label: '不合规设备访问核心库',
    identity: 'admin_fido2',
    device: 'compromised',
    resource: 'prod_db',
    risk: 'anomalous_exfil',
  },
]

function applyPreset(preset: Preset) {
  identity.value = preset.identity
  device.value = preset.device
  resource.value = preset.resource
  risk.value = preset.risk
}

const evaluation = computed(() => {
  const steps: EvalStep[] = []
  let decision: 'ALLOW' | 'STEP_UP' | 'DENY' = 'ALLOW'
  let ttl = '15 分钟短效令牌'
  let scope = 'read:internal'
  let summary = ''

  // 1. Identity verification
  if (identity.value === 'anonymous') {
    const passPublic = resource.value === 'public_docs'
    steps.push({
      id: 'idp',
      stage: '1. 身份显式验证',
      component: 'IdP / OIDC',
      status: passPublic ? 'warn' : 'fail',
      detail: passPublic
        ? '未登录会话，仅允许访问标记为公开的只读文档资源。'
        : '缺少有效身份令牌（JWT/OIDC），非公开资源必须先完成强认证。',
    })
  } else if (identity.value === 'employee_mfa') {
    steps.push({
      id: 'idp',
      stage: '1. 身份显式验证',
      component: 'IdP / OIDC + TOTP',
      status: 'pass',
      detail: '已完成 SSO 与 TOTP 双因素认证，主体角色为普通研发/运维员工。',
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

  // 2. Device posture check
  if (device.value === 'managed_compliant') {
    steps.push({
      id: 'mdm',
      stage: '2. 终端安全姿态校验',
      component: 'MDM / EDR + mTLS',
      status: 'pass',
      detail: '持有有效设备证书，全盘加密已开启，EDR 探针在线且无高危漏洞。',
    })
  } else if (device.value === 'byod_unmanaged') {
    const isHighSensitivity = resource.value === 'prod_db'
    steps.push({
      id: 'mdm',
      stage: '2. 终端安全姿态校验',
      component: 'MDM / EDR',
      status: isHighSensitivity ? 'fail' : 'warn',
      detail: isHighSensitivity
        ? '未纳管个人终端禁止直连核心生产数据库，触发策略硬阻断。'
        : '未纳管 BYOD 设备，可降级为受限隔离浏览器会话或要求二次验证。',
    })
  } else {
    steps.push({
      id: 'mdm',
      stage: '2. 终端安全姿态校验',
      component: 'EDR 实时遥测',
      status: 'fail',
      detail: '检测到终端存在未修复高危漏洞或可疑进程，设备信任度归零。',
    })
  }

  // 3. Real-time risk assessment
  if (risk.value === 'normal') {
    steps.push({
      id: 'risk',
      stage: '3. 实时上下文风险评分',
      component: 'UEBA / Risk Engine',
      status: 'pass',
      detail: '来源 IP、登录时间与历史行为基线一致，当前风险等级：低。',
    })
  } else if (risk.value === 'unusual_geo') {
    steps.push({
      id: 'risk',
      stage: '3. 实时上下文风险评分',
      component: 'UEBA / Risk Engine',
      status: 'warn',
      detail: '检测到陌生地理位置/代理出口，触发自适应风控：中风险。',
    })
  } else {
    steps.push({
      id: 'risk',
      stage: '3. 实时上下文风险评分',
      component: 'UEBA / Risk Engine',
      status: 'fail',
      detail: '检测到短时间高频凭证尝试或批量敏感数据导出特征：高风险告警。',
    })
  }

  // 4. Least privilege policy evaluation (PDP)
  let pdpStatus: StepStatus = 'pass'
  let pdpDetail = '满足基于角色与属性（RBAC + ABAC）的最小权限策略。'

  if (resource.value === 'public_docs') {
    if (risk.value === 'anomalous_exfil') {
      pdpStatus = 'fail'
      pdpDetail = '虽为公开资源，但异常自动化抓取/攻击特征触发限流与阻断。'
    } else {
      pdpStatus = 'pass'
      pdpDetail = '公开知识库资源，放行只读访问并记录标准访问日志。'
    }
  } else if (resource.value === 'internal_app') {
    if (identity.value === 'anonymous' || device.value === 'compromised' || risk.value === 'anomalous_exfil') {
      pdpStatus = 'fail'
      pdpDetail = '身份、终端或行为风险任一维度不达标，拒绝签发内部应用访问凭证。'
    } else if (device.value === 'byod_unmanaged' || risk.value === 'unusual_geo') {
      pdpStatus = 'warn'
      pdpDetail = '策略引擎要求触发 Step-Up 强认证并限制为只读隔离会话。'
    } else {
      pdpStatus = 'pass'
      pdpDetail = '允许访问内部工单系统，仅授予当前任务所需接口权限。'
    }
  } else {
    // prod_db
    if (
      identity.value !== 'admin_fido2' ||
      device.value !== 'managed_compliant' ||
      risk.value === 'anomalous_exfil'
    ) {
      pdpStatus = 'fail'
      pdpDetail = '核心生产数据库仅允许「FIDO2 硬件密钥管理员 + 合规受管终端 + 审批工单」组合访问。'
    } else if (risk.value === 'unusual_geo') {
      pdpStatus = 'warn'
      pdpDetail = '高敏资源检测到异地登录，需二次审批与硬件密钥重新触碰验证（JIT）。'
    } else {
      pdpStatus = 'pass'
      pdpDetail = '符合 JIT（即时特权）策略，通过堡垒机/代理签发短效临时凭证并全程录屏审计。'
    }
  }

  steps.push({
    id: 'pdp',
    stage: '4. 策略决策引擎计算',
    component: 'PDP (Policy Decision Point)',
    status: pdpStatus,
    detail: pdpDetail,
  })

  // 5. Final PEP enforcement
  if (pdpStatus === 'fail') {
    decision = 'DENY'
    ttl = '0（立即吊销/拒绝）'
    scope = 'none'
    summary = '策略执行点（PEP）已阻断本次请求，并向 SIEM 推送安全告警事件。'
  } else if (pdpStatus === 'warn') {
    decision = 'STEP_UP'
    ttl = '5 分钟受限会话'
    scope = resource.value === 'prod_db' ? 'jit:pending-approval' : 'read-only:isolated'
    summary = '策略执行点（PEP）暂挂请求，要求完成 Step-Up 增强认证或降低会话权限后放行。'
  } else {
    decision = 'ALLOW'
    if (resource.value === 'public_docs') {
      ttl = '无状态只读'
      scope = 'public:read'
      summary = '放行公开文档读取请求，持续保留边缘 WAF 与速率监控。'
    } else if (resource.value === 'internal_app') {
      ttl = '15 分钟短效 JWT'
      scope = 'internal:scoped-read-write'
      summary = '策略执行点（PEP）放行访问，建立端到端 mTLS 隧道并持续评估会话风险。'
    } else {
      ttl = '10 分钟 JIT 临时凭据'
      scope = 'prod-db:audited-session'
      summary = '放行特权运维会话，强制经过审计代理、禁用明文导出并在 10 分钟后自动回收权限。'
    }
  }

  steps.push({
    id: 'pep',
    stage: '5. 策略执行与持续验证',
    component: 'PEP (Zero Trust Gateway)',
    status: decision === 'ALLOW' ? 'pass' : decision === 'STEP_UP' ? 'warn' : 'fail',
    detail: summary,
  })

  return { steps, decision, ttl, scope, summary }
})

const decisionMeta = computed(() => {
  if (evaluation.value.decision === 'ALLOW') {
    return { label: 'ALLOW · 放行访问', cls: 'is-allow' }
  }
  if (evaluation.value.decision === 'STEP_UP') {
    return { label: 'STEP-UP · 需增强认证 / 降权隔离', cls: 'is-warn' }
  }
  return { label: 'DENY · 阻断请求', cls: 'is-deny' }
})
</script>

<template>
  <section class="zt-demo" aria-label="零信任策略决策模拟器">
    <header class="zt-header">
      <div>
        <h3 class="zt-title">零信任访问控制决策模拟器（PDP / PEP）</h3>
        <p class="zt-subtitle">
          调整下方四个维度的请求上下文，观察零信任引擎如何替代「内网即信任」并逐级做出动态决策。
        </p>
      </div>
      <div class="zt-presets" role="group" aria-label="快速预设场景">
        <button
          v-for="preset in presets"
          :key="preset.id"
          type="button"
          class="zt-preset-btn"
          @click="applyPreset(preset)"
        >
          {{ preset.label }}
        </button>
      </div>
    </header>

    <div class="zt-controls">
      <div class="zt-control-group">
        <span class="zt-label">身份与认证强度（Identity）</span>
        <div class="zt-options">
          <button
            type="button"
            class="zt-opt"
            :class="{ active: identity === 'anonymous' }"
            @click="identity = 'anonymous'"
          >
            未认证匿名
          </button>
          <button
            type="button"
            class="zt-opt"
            :class="{ active: identity === 'employee_mfa' }"
            @click="identity = 'employee_mfa'"
          >
            员工 + TOTP MFA
          </button>
          <button
            type="button"
            class="zt-opt"
            :class="{ active: identity === 'admin_fido2' }"
            @click="identity = 'admin_fido2'"
          >
            管理员 + FIDO2 密钥
          </button>
        </div>
      </div>

      <div class="zt-control-group">
        <span class="zt-label">终端安全姿态（Device Posture）</span>
        <div class="zt-options">
          <button
            type="button"
            class="zt-opt"
            :class="{ active: device === 'managed_compliant' }"
            @click="device = 'managed_compliant'"
          >
            受管且合规
          </button>
          <button
            type="button"
            class="zt-opt"
            :class="{ active: device === 'byod_unmanaged' }"
            @click="device = 'byod_unmanaged'"
          >
            个人未纳管 BYOD
          </button>
          <button
            type="button"
            class="zt-opt"
            :class="{ active: device === 'compromised' }"
            @click="device = 'compromised'"
          >
            高危漏洞 / 失陷
          </button>
        </div>
      </div>

      <div class="zt-control-group">
        <span class="zt-label">目标资源密级（Resource）</span>
        <div class="zt-options">
          <button
            type="button"
            class="zt-opt"
            :class="{ active: resource === 'public_docs' }"
            @click="resource = 'public_docs'"
          >
            公开文档
          </button>
          <button
            type="button"
            class="zt-opt"
            :class="{ active: resource === 'internal_app' }"
            @click="resource = 'internal_app'"
          >
            内部工单系统
          </button>
          <button
            type="button"
            class="zt-opt"
            :class="{ active: resource === 'prod_db' }"
            @click="resource = 'prod_db'"
          >
            核心生产数据库
          </button>
        </div>
      </div>

      <div class="zt-control-group">
        <span class="zt-label">上下文行为风险（Context Risk）</span>
        <div class="zt-options">
          <button
            type="button"
            class="zt-opt"
            :class="{ active: risk === 'normal' }"
            @click="risk = 'normal'"
          >
            常规基线行为
          </button>
          <button
            type="button"
            class="zt-opt"
            :class="{ active: risk === 'unusual_geo' }"
            @click="risk = 'unusual_geo'"
          >
            异地陌生出口 IP
          </button>
          <button
            type="button"
            class="zt-opt"
            :class="{ active: risk === 'anomalous_exfil' }"
            @click="risk = 'anomalous_exfil'"
          >
            异常批量导出特征
          </button>
        </div>
      </div>
    </div>

    <div class="zt-result-bar" :class="decisionMeta.cls">
      <div class="zt-decision-badge">{{ decisionMeta.label }}</div>
      <div class="zt-result-meta">
        <span><strong>凭证有效期：</strong>{{ evaluation.ttl }}</span>
        <span><strong>授权范围：</strong><code>{{ evaluation.scope }}</code></span>
      </div>
    </div>

    <ol class="zt-pipeline">
      <li
        v-for="step in evaluation.steps"
        :key="step.id"
        class="zt-step"
        :class="`status-${step.status}`"
      >
        <div class="zt-step-head">
          <span class="zt-step-stage">{{ step.stage }}</span>
          <span class="zt-step-comp">{{ step.component }}</span>
          <span class="zt-step-tag">
            {{ step.status === 'pass' ? '通过' : step.status === 'warn' ? '需介入' : '拦截' }}
          </span>
        </div>
        <p class="zt-step-detail">{{ step.detail }}</p>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.zt-demo {
  margin: 1.5rem 0;
  padding: 1.5rem;
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
}

.zt-header {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  margin-bottom: 1.25rem;
}

.zt-title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.zt-subtitle {
  margin: 0.35rem 0 0;
  font-size: 0.9rem;
  color: var(--vp-c-text-2);
  line-height: 1.55;
}

.zt-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.zt-preset-btn {
  padding: 0.35rem 0.75rem;
  border-radius: 6px;
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  border: 1px solid transparent;
  cursor: pointer;
  transition: background-color 0.15s ease, transform 0.12s ease;
}

.zt-preset-btn:hover {
  background: var(--vp-c-bg-elv);
  border-color: var(--vp-c-divider);
}

.zt-controls {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 1rem;
  margin-bottom: 1.25rem;
}

.zt-control-group {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.zt-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.zt-options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.zt-opt {
  padding: 0.4rem 0.7rem;
  border-radius: 6px;
  font-size: 0.82rem;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.zt-opt:hover {
  border-color: var(--vp-c-brand-1);
}

.zt-opt.active {
  background: var(--vp-c-brand-1);
  color: var(--vp-button-brand-text);
  border-color: var(--vp-c-brand-1);
  font-weight: 600;
}

.zt-result-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.9rem 1rem;
  border-radius: 8px;
  margin-bottom: 1rem;
}

.zt-result-bar.is-allow {
  background: var(--sec-allow-bg);
  color: var(--sec-allow-text);
}

.zt-result-bar.is-warn {
  background: var(--sec-warn-bg);
  color: var(--sec-warn-text);
}

.zt-result-bar.is-deny {
  background: var(--sec-deny-bg);
  color: var(--sec-deny-text);
}

.zt-decision-badge {
  font-size: 0.95rem;
  font-weight: 700;
  letter-spacing: 0.01em;
}

.zt-result-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  font-size: 0.84rem;
}

.zt-result-meta code {
  padding: 0.1rem 0.35rem;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.08);
  color: inherit;
}

.zt-pipeline {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.zt-step {
  padding: 0.75rem 0.95rem;
  border-radius: 8px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
}

.zt-step-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.3rem;
}

.zt-step-stage {
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.zt-step-comp {
  font-size: 0.76rem;
  color: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
}

.zt-step-tag {
  margin-left: auto;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.12rem 0.5rem;
  border-radius: 4px;
}

.status-pass .zt-step-tag {
  background: var(--sec-allow-bg);
  color: var(--sec-allow-text);
}

.status-warn .zt-step-tag {
  background: var(--sec-warn-bg);
  color: var(--sec-warn-text);
}

.status-fail .zt-step-tag {
  background: var(--sec-deny-bg);
  color: var(--sec-deny-text);
}

.zt-step-detail {
  margin: 0;
  font-size: 0.85rem;
  line-height: 1.55;
  color: var(--vp-c-text-2);
}
</style>
