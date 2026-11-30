import type { ReactNode } from 'react'

/**
 * Small status pill. The tones match the repair-request statuses and
 * priorities we will store in the database, so the same component can be
 * reused inside the real application later.
 */
export type BadgeTone = 'neutral' | 'open' | 'warn' | 'urgent' | 'done'

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-porcelain-200 text-muted border-line-strong',
  open: 'bg-status-open-bg text-status-open-fg border-teal-200',
  warn: 'bg-status-warn-bg text-status-warn-fg border-amber-200',
  urgent: 'bg-status-urgent-bg text-status-urgent-fg border-red-200',
  done: 'bg-status-done-bg text-status-done-fg border-emerald-200',
}

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: BadgeTone
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
