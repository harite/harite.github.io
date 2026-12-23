import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import ZeroTrustFlowDemo from './components/ZeroTrustFlowDemo.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('ZeroTrustFlowDemo', ZeroTrustFlowDemo)
  },
} satisfies Theme
