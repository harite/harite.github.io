# 交互式安全演示实验室

本站点支持直接在 Markdown 文档中引入 Vue 3 组件，用来构建可实时交互的安全协议状态机、策略决策模拟器与攻防边界沙箱。

## 已上线演示

### 零信任策略决策模拟器（PDP / PEP）

配合阅读：[零信任架构（Zero Trust Architecture）](/architecture/zero-trust)

<ZeroTrustFlowDemo />

## 如何新增一个演示组件

1. 在 `docs/.vitepress/theme/components/` 下新建 Vue 组件（例如 `OAuthPkceDemo.vue`）。
2. 在 `docs/.vitepress/theme/index.ts` 中注册该组件，或在对应 Markdown 页面中通过 `<script setup>` 局部导入。
3. 在 Markdown 教学文档中直接以标签形式嵌入，如 `<OAuthPkceDemo />`。
4. 推送到 `main` 分支，GitHub Actions 会自动执行构建并部署至 GitHub Pages。
