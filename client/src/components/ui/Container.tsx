import type { ReactNode } from 'react'

/**
 * Centres page content and applies the same horizontal padding everywhere.
 * Having this in one place keeps every section aligned on the same grid.
 */
export function Container({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={`mx-auto w-full max-w-6xl px-5 sm:px-8 ${className}`}>{children}</div>
}
