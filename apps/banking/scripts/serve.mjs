import { fileURLToPath } from 'node:url'
import { serve } from 'srvx'
import { staticMiddleware } from 'srvx/static'
import application from '../dist/server/server.js'

const port = Number(process.env.PORT ?? 3000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.')
}
const assets = staticMiddleware({
  dir: fileURLToPath(new URL('../dist/client', import.meta.url)),
  dotfiles: false,
})

serve({
  hostname: process.env.HOST ?? '0.0.0.0',
  port,
  middleware: [
    async (request, next) => {
      const response = await next()
      response.headers.set('X-Content-Type-Options', 'nosniff')
      response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
      response.headers.set('Content-Security-Policy', "base-uri 'self'; object-src 'none'; frame-ancestors 'none'")
      response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
      if (response.headers.get('content-type')?.includes('text/html')) {
        response.headers.set('Cache-Control', 'no-store')
      }
      return response
    },
    assets,
  ],
  fetch(request) {
    if (new URL(request.url).pathname === '/health') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
      }
      return new Response(request.method === 'HEAD' ? null : '{"status":"ok"}', {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      })
    }
    return application.fetch(request)
  },
})
