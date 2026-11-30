import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Fades its children up into place the first time they scroll into view.
 *
 * Two deliberate rules:
 *  - it only ever animates once, so scrolling back up is not distracting;
 *  - if the user has asked for reduced motion, the content is shown
 *    immediately with no animation at all.
 */
export function Reveal({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode
  delay?: number
  className?: string
}) {
  const elementRef = useRef<HTMLDivElement>(null)

  // Respect the operating-system "reduce motion" setting: those users start
  // out visible, so nothing ever animates and no observer is needed.
  const [visible, setVisible] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  useEffect(() => {
    const element = elementRef.current
    if (!element || visible) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    )

    observer.observe(element)
    return () => observer.disconnect()
  }, [visible])

  return (
    <div
      ref={elementRef}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-[opacity,transform] duration-700 ease-out ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  )
}
