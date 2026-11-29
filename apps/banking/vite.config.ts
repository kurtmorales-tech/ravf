import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [tanstackStart(), react()],
  // Once UI ships CSS imports and extensionless ESM imports that Vite must resolve on the server.
  ssr: { noExternal: ['@once-ui-system/core'] },
})
