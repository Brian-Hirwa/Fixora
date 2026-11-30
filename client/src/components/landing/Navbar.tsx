import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { Container } from '../ui/Container'
import { Logo } from '../ui/Logo'
import { LinkButton } from '../ui/Button'
import { NAV_LINKS } from './navLinks'
import { useActiveSection } from '../../hooks/useActiveSection'

const SECTION_IDS = NAV_LINKS.map((link) => link.href.replace('#', ''))

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const activeSection = useActiveSection(SECTION_IDS)

  // Adds a hairline border + blur once the page is scrolled, so the bar
  // separates itself from the content underneath it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={`sticky top-0 z-50 transition-colors duration-200 ${
        scrolled ? 'border-b border-line bg-porcelain/85 backdrop-blur-md' : 'bg-transparent'
      }`}
    >
      <Container>
        <div className="flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Logo />
            <span className="hidden text-xs text-muted sm:inline" aria-hidden="true">
              |
            </span>
            <span className="hidden text-xs font-medium text-muted sm:inline">
              Maintenance Operations
            </span>
          </div>

          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((link) => {
              const isActive = activeSection === link.href.replace('#', '')

              return (
                <a
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? 'true' : undefined}
                  className={`relative rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-ink-900/[0.06] ${
                    isActive ? 'text-ink-900' : 'text-muted'
                  }`}
                >
                  {link.label}
                  {/* Underline marking the section you are currently reading. */}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-teal-500 transition-opacity duration-200 ${
                      isActive ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </a>
              )
            })}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <LinkButton to="/signin" variant="ghost" size="sm">
              Sign In
            </LinkButton>
            <LinkButton to="/signin" variant="primary" size="sm">
              Access Platform
            </LinkButton>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-white text-ink-800 md:hidden"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </Container>

      {mobileOpen && (
        <div
          id="mobile-nav"
          className="border-t border-line bg-porcelain/95 backdrop-blur-md md:hidden"
        >
          <Container className="py-4">
            <nav aria-label="Mobile" className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md px-3 py-2.5 text-[0.9375rem] font-medium text-ink-800 hover:bg-ink-900/[0.06]"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="mt-3 flex flex-col gap-2 border-t border-line pt-4">
              <LinkButton to="/signin" variant="secondary">
                Sign In
              </LinkButton>
              <LinkButton to="/signin" variant="primary">
                Access Platform
              </LinkButton>
            </div>
          </Container>
        </div>
      )}
    </header>
  )
}
