import { Link } from '@tanstack/react-router'

export function Brand({ className = '' }: { className?: string }) {
  return <Link className={`ravfia-brand ${className}`} to="/" aria-label="Ravfia home">
    <span className="ravfia-mark">
      <img src="/ravfia.jpeg" alt="" width="40" height="40" />
    </span>
    <span>Ravfia</span>
  </Link>
}
