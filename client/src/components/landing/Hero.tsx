import { ArrowRight, ShieldCheck } from 'lucide-react'
import { Container } from '../ui/Container'
import { AnchorButton, LinkButton } from '../ui/Button'
import { AppPreview } from './AppPreview'

const CAPABILITY_CHIPS = [
  'Registered asset records',
  'Technician assignment',
  'Stock accountability',
  'Role-based access',
]

export function Hero() {
  return (
    <section className="relative overflow-hidden pt-12 pb-20 sm:pt-16 lg:pt-20 lg:pb-28">
      {/* Faint floor-plan ruling — a nod to the building the school is
          actually maintaining. It fades out before it reaches the content. */}
      <div
        aria-hidden="true"
        className="plan-grid pointer-events-none absolute inset-x-0 top-0 h-[34rem] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(60%_60%_at_70%_0%,rgba(14,124,134,0.10),transparent_70%)]"
      />

      <Container className="relative">
        <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          {/* --- Copy --- */}
          <div className="animate-rise">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink-800">
              <ShieldCheck size={14} className="text-teal-600" aria-hidden="true" />
              Built for school operations teams
            </span>

            <h1 className="mt-6 text-[2.5rem] leading-[1.08] font-semibold text-ink-900 sm:text-[3.25rem] lg:text-[3.5rem]">
              Keep Every School Repair Under Control.
            </h1>

            <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-muted sm:text-lg">
              CampusFix gives your school one place to report maintenance problems, manage
              registered assets and spare-part stock, assign the right technician, and track every
              repair from submission through to verified completion.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <LinkButton to="/signin" variant="primary" size="lg">
                Access Platform
                <ArrowRight size={17} aria-hidden="true" />
              </LinkButton>
              <AnchorButton href="#workflow" variant="secondary" size="lg">
                See how it works
              </AnchorButton>
            </div>

            <ul className="mt-9 flex flex-wrap gap-x-5 gap-y-2.5 border-t border-line pt-6">
              {CAPABILITY_CHIPS.map((chip) => (
                <li key={chip} className="flex items-center gap-2 text-sm text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-500" aria-hidden="true" />
                  {chip}
                </li>
              ))}
            </ul>
          </div>

          {/* --- Product preview --- */}
          <div className="animate-rise [animation-delay:120ms]">
            <AppPreview />
            <p className="mt-9 text-center text-xs text-muted lg:text-left">
              Preview shows demonstration data for illustration only — not real school figures.
            </p>
          </div>
        </div>
      </Container>
    </section>
  )
}
