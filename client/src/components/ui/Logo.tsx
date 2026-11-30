import { Link } from 'react-router-dom'

/**
 * Text-based product wordmark. No image asset needed, so it stays crisp at
 * every size and respects the current text colour.
 */
export function Logo({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const main = tone === 'dark' ? 'text-ink-900' : 'text-white'

  return (
    <Link
      to="/"
      className="group inline-flex items-baseline gap-[0.1rem] text-[1.0625rem] font-semibold tracking-tight"
      aria-label="CampusFix home"
    >
      <span className={main}>Campus</span>
      <span className="text-teal-500 group-hover:text-teal-600">Fix</span>
    </Link>
  )
}
