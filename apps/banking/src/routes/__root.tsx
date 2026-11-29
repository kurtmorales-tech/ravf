import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import '@fontsource-variable/inter'
import onceTokens from '@once-ui-system/core/css/tokens.css?url'
import onceStyles from '@once-ui-system/core/css/styles.css?url'
import brandStyles from '../brand.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Ravfia' },
    ],
    links: [
      { rel: 'stylesheet', href: onceTokens },
      { rel: 'stylesheet', href: onceStyles },
      { rel: 'stylesheet', href: brandStyles },
      { rel: 'icon', type: 'image/jpeg', href: '/ravfia.jpeg' },
    ],
  }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><HeadContent /></head>
      <body>{children}<Scripts /></body>
    </html>
  )
}
