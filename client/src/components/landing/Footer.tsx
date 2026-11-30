import { Link } from 'react-router-dom'
import { Container } from '../ui/Container'
import { Logo } from '../ui/Logo'
import { NAV_LINKS } from './navLinks'

const PLATFORM_LINKS = [
  { label: 'Sign In', to: '/signin' },
  { label: 'Access Platform', to: '/signin' },
]

export function Footer() {
  return (
    <footer className="border-t border-ink-700 bg-ink-950 text-white/70">
      <Container className="py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <Logo tone="light" />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/60">
              A school maintenance and repair management system for reporting problems, tracking
              registered assets and stock, assigning technicians and keeping a dependable repair
              history.
            </p>
          </div>

          <nav aria-label="Footer sections">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-white/45 uppercase">
              Explore
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="text-sm text-white/70 hover:text-white">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Footer platform links">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-white/45 uppercase">
              Platform
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              {PLATFORM_LINKS.map((link) => (
                <li key={link.label}>
                  <Link to={link.to} className="text-sm text-white/70 hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between">
          <p>CampusFix — School Maintenance &amp; Repair Management System.</p>
          <p>A student-built project. Demonstration figures are labelled as such.</p>
        </div>
      </Container>
    </footer>
  )
}
