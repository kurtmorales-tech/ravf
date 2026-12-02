import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'ravf-devnet',
    entrypoint: '@tanstack/react-start/server-entry',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    observability: { enabled: true },
  },
})
