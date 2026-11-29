import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/workspace')({
  validateSearch: (search): { view?: 'lending' } => search.view === 'lending' ? { view: 'lending' } : {},
  beforeLoad: ({ search }) => { throw redirect({ to: search.view === 'lending' ? '/lending' : '/solana', replace: true }) },
})
