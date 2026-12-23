import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'
import react from '@astrojs/react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  site: 'https://pages.harite.org',
  integrations: [
    starlight({
      title: 'SecArch Lab',
      description: '安全架构与安全技术知识教学及 3D 交互演示平台',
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
          label: '安全架构体系',
          items: [
            { label: '体系总览', slug: 'architecture' },
            { label: '零信任架构 (3D 演示)', slug: 'architecture/zero-trust' },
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
