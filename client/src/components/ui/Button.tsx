import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { buttonStyles, type ButtonSize, type ButtonVariant } from './buttonStyles'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
}

/** A normal clickable button (form submits, dialogs, actions). */
export function Button({ variant, size, className = '', ...props }: ButtonProps) {
  return <button className={`${buttonStyles(variant, size)} ${className}`} {...props} />
}

/** A router link that is styled exactly like a button. */
export function LinkButton({
  to,
  children,
  variant,
  size,
  className = '',
}: {
  to: string
  children: ReactNode
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
}) {
  return (
    <Link to={to} className={`${buttonStyles(variant, size)} ${className}`}>
      {children}
    </Link>
  )
}

/** An in-page anchor (e.g. "#workflow") styled like a button. */
export function AnchorButton({
  href,
  children,
  variant,
  size,
  className = '',
}: {
  href: string
  children: ReactNode
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
}) {
  return (
    <a href={href} className={`${buttonStyles(variant, size)} ${className}`}>
      {children}
    </a>
  )
}
