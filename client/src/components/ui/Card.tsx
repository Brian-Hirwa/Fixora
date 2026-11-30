import type { ReactNode } from 'react'

/** A plain white surface with a warm border — the base of most panels. */
export function Card({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`rounded-xl border border-line bg-white ${className}`}>{children}</div>
  )
}
