import { HardHat, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'
import { Container } from '../ui/Container'
import { Reveal } from '../ui/Reveal'

/**
 * What each role can actually do.
 *
 * This mirrors the permissions the server enforces, so the page is making a
 * concrete promise rather than a vague one. The three columns are deliberately
 * equal weight — no role is the "main" user of a maintenance system.
 */

type Role = {
  name: string
  code: string
  summary: string
  icon: LucideIcon
  abilities: string[]
}

const ROLES: Role[] = [
  {
    name: 'Student & Staff',
    code: 'reporter',
    summary: 'The people who notice the problem first.',
    icon: UserRound,
    abilities: [
      'Report a fault on a registered asset or room',
      'Follow their own requests and status changes',
      'Add more detail when an administrator asks',
    ],
  },
  {
    name: 'Technician',
    code: 'technician',
    summary: 'The people who carry out the repair.',
    icon: HardHat,
    abilities: [
      'See only the jobs assigned to them',
      'Record diagnosis, work performed and completion notes',
      'Log spare parts used, deducted from stock',
      'Submit a finished job for verification',
    ],
  },
  {
    name: 'Administrator',
    code: 'administrator',
    summary: 'The people accountable for the whole operation.',
    icon: ShieldCheck,
    abilities: [
      'Manage accounts and assign roles',
      'Register assets, rooms and inventory items',
      'Review, prioritise, approve and assign requests',
      'Verify completed work and close requests',
    ],
  },
]

export function Roles() {
  return (
    <section className="relative overflow-hidden bg-ink-900 py-16 sm:py-20">
      <div aria-hidden="true" className="plan-grid-dark pointer-events-none absolute inset-0" />

      <Container className="relative">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold tracking-[0.14em] text-teal-200 uppercase">
            Who uses it
          </span>
          <h2 className="mt-3 text-3xl font-semibold text-white sm:text-[2.25rem] sm:leading-[1.15]">
            Three roles, three different views
          </h2>
          <p className="mt-3 text-[1.0625rem] leading-relaxed text-white/65">
            Everybody signs in to the same platform and sees only what their role allows. These
            permissions are checked on the server every time, so a hidden button is never the only
            thing protecting your data.
          </p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {ROLES.map(({ name, code, summary, icon: Icon, abilities }, index) => (
            <Reveal key={name} delay={index * 80}>
              <div className="h-full rounded-xl border border-white/12 bg-white/[0.04] p-6 transition-colors duration-200 hover:border-white/25">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-500/15 text-teal-200">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-[1.0625rem] font-semibold text-white">{name}</h3>
                    <span className="font-mono text-[0.6875rem] text-teal-200/70">{code}</span>
                  </div>
                </div>

                <p className="mt-4 text-sm text-white/55">{summary}</p>

                <ul className="mt-4 space-y-2.5 border-t border-white/10 pt-4">
                  {abilities.map((ability) => (
                    <li key={ability} className="flex gap-2.5 text-[0.875rem] leading-snug">
                      <span
                        className="mt-[0.4rem] h-1.5 w-1.5 shrink-0 rounded-full bg-teal-300"
                        aria-hidden="true"
                      />
                      <span className="text-white/75">{ability}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  )
}
