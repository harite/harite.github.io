# 安全架构体系总览

欢迎来到 **SecArch Lab**。本栏目聚焦于现代信息安全架构的底层设计思想与工程实践，每一篇专题文档都力求做到「原理解析 + 架构权衡 + 交互式演示」相结合。

## 规划中的核心模块

| 模块 | 核心关注点 | 典型交互演示规划 |
| --- | --- | --- |
| **零信任架构 (Zero Trust)** | 显式验证、最小权限、假设已被入侵（Assume Breach） | [零信任策略决策模拟器](/architecture/zero-trust#交互演示零信任策略决策模拟器)（已上线） |
| **身份与认证协议** | OAuth 2.0 / OIDC / SAML / mTLS / Passkey (WebAuthn) | 授权码 + PKCE 流程分步状态机 |
| **Web 与应用安全** | CSP、SameSite Cookie、CORS、XSS / CSRF 边界 | 浏览器同源策略与 CSP 指令生效演示 |
| **云原生与密钥管理** | KMS 信封加密、短期凭证（STS / WIF）、容器隔离 | 信封加密加解密数据流可视化 |

## 从第一篇开始

- 👉 [零信任架构（Zero Trust Architecture）](/architecture/zero-trust)
