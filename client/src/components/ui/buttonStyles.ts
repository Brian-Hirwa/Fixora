/**
 * Button appearance in one place.
 *
 * Kept in a separate file from the components so that Button.tsx only exports
 * components — that is what React's fast-refresh (hot reload) expects.
 */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'onDark'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium ' +
  'transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-teal-500 text-white hover:bg-teal-600 active:bg-teal-700',
  secondary:
    'bg-white text-ink-900 border border-line-strong hover:bg-porcelain-200 hover:border-ink-600/30',
  ghost: 'text-ink-800 hover:bg-ink-900/6',
  onDark: 'bg-white text-ink-900 hover:bg-porcelain-200',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-11 px-5 text-[0.9375rem]',
  lg: 'h-12 px-6 text-base',
}

/** Shared class string, so buttons and links can look identical. */
export function buttonStyles(variant: ButtonVariant = 'primary', size: ButtonSize = 'md') {
  return `${base} ${variants[variant]} ${sizes[size]}`
}
