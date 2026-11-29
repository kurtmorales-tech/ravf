import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/ravfia')({
  beforeLoad: () => { throw redirect({ to: '/', replace: true }) },
})
