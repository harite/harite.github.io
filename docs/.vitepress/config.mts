import { defineConfig } from 'vitepress'

export default defineConfig({
  lang: 'zh-CN',
  title: 'SecArch Lab',
  description: '安全架构与安全技术知识教学及交互式演示平台',
  cleanUrls: true,
  lastUpdated: true,

  head: [
    ['meta', { name: 'theme-color', content: '#0f766e' }],
  ],

  themeConfig: {
    siteTitle: 'SecArch Lab',

    nav: [
      { text: '首页', link: '/' },
      { text: '安全架构', link: '/architecture/', activeMatch: '/architecture/' },
      { text: '交互演示', link: '/demos/', activeMatch: '/demos/' },
    ],

    sidebar: {
      '/architecture/': [
        {
          text: '安全架构体系',
          items: [
            { text: '体系总览', link: '/architecture/' },
            { text: '零信任架构 (Zero Trust)', link: '/architecture/zero-trust' },
          ],
        },
        {
          text: '互动实验',
          items: [
            { text: '交互演示目录', link: '/demos/' },
          ],
        },
      ],
      '/demos/': [
        {
          text: '交互式安全演示',
          items: [
            { text: '演示实验室总览', link: '/demos/' },
            { text: '零信任策略决策模拟器', link: '/architecture/zero-trust#交互演示零信任策略决策模拟器' },
          ],
        },
      ],
    },

    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索知识点',
            buttonAriaLabel: '搜索知识点',
          },
          modal: {
            noResultsText: '未找到相关内容',
            resetButtonTitle: '清除搜索条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭',
            },
          },
        },
      },
    },

    outline: {
      label: '页面导航',
      level: [2, 3],
    },

    docFooter: {
      prev: '上一篇',
      next: '下一篇',
    },

    lastUpdated: {
      text: '最后更新于',
    },

    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '目录',
    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',

    socialLinks: [
      { icon: 'github', link: 'https://github.com/harite/harite.github.io' },
    ],

    footer: {
      message: '基于 VitePress 与 GitHub Actions 自动构建部署',
      copyright: 'SecArch Lab · pages.harite.org',
    },
  },
})
