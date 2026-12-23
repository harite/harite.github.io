import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'
import react from '@astrojs/react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  site: 'https://pages.harite.org',
  integrations: [
    starlight({
      title: 'harite · 知识库',
      description: '安全从业者 harite 的个人知识库与交互式学习站点，以安全架构为核心板块，持续拓展更多技术领域',
      defaultLocale: 'root',
      locales: {
        root: {
          label: '简体中文',
          lang: 'zh-CN',
        },
      },
      customCss: ['./src/styles/global.css'],
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/harite/harite.github.io',
        },
      ],
      sidebar: [
        {
          label: '一、谷歌安全体系',
          items: [
            { label: '谷歌安全体系概览 (3D 全景)', slug: 'google-security' },
            { label: 'BeyondCorp 零信任接入 (3D)', slug: 'google-security/beyondcorp' },
            { label: 'BeyondProd 云原生架构 (3D)', slug: 'google-security/beyondprod' },
            { label: 'ALTS 与后量子传输加密 (3D)', slug: 'google-security/alts' },
            { label: 'BAB 与 SLSA 供应链安全 (3D)', slug: 'google-security/supply-chain-bab' },
            { label: '静态数据四级信封加密 (3D)', slug: 'google-security/core-technologies' },
            { label: 'WSR、NoPe 与机密计算 (3D)', slug: 'google-security/runtime-confidential' },
            { label: 'SAIF 与 AI / Agent 安全 (3D)', slug: 'google-security/saif-ai-security' },
          ],
        },
        {
          label: '二、通用安全架构',
          items: [
            { label: '体系总览', slug: 'architecture' },
            { label: '零信任架构 (3D 演示)', slug: 'architecture/zero-trust' },
            { label: '东西向微隔离架构 (3D)', slug: 'architecture/microsegmentation' },
          ],
        },
        {
          label: '3D 交互实验室',
          items: [
            { label: '演示实验室总览', slug: 'demos' },
          ],
        },
      ],
    }),
    react(),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
})
