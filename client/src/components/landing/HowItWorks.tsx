import { BadgeCheck, ClipboardCheck, MessageSquarePlus, Wrench, type LucideIcon } from 'lucide-react'
import { Container } from '../ui/Container'
import { SectionHeading } from '../ui/SectionHeading'
import { Reveal } from '../ui/Reveal'

/**
 * The repair workflow.
 *
 * The 01–04 numbering is used here because this genuinely is an ordered
 * sequence — a request cannot be repaired before it is assigned — and the
 * reader needs that order. The statuses listed underneath are the exact
 * values the database will store.
 */

type Step = {
  title: string
  description: string
  icon: LucideIcon
  actor: string
}

const STEPS: Step[] = [
  {
    title: 'Report a Problem',
    description:
      'A student or staff member selects the registered asset or room and describes the fault. The system issues a unique request ID.',
    icon: MessageSquarePlus,
    actor: 'Student / Staff',
  },
  {
    title: 'Review and Assign',
    description:
      'An administrator confirms the asset and location, sets the priority, approves the request and assigns a technician.',
    icon: ClipboardCheck,
    actor: 'Administrator',
  },
  {
    title: 'Repair and Update',
    description:
      'The technician records the diagnosis, updates progress, logs any spare parts used, and submits the job for verification.',
    icon: Wrench,
    actor: 'Technician',
  },
  {
    title: 'Verify and Complete',
    description:
      'The administrator checks the work, closes the request, and the whole repair stays in the asset’s maintenance history.',
    icon: BadgeCheck,
    actor: 'Administrator',
  },
]

const STATUSES = [
  'Submitted',
  'Under Review',
  'Approved',
  'Assigned',
  'In Progress',
  'Awaiting Verification',
  'Completed',
]

export function HowItWorks() {
  return (
    <section id="workflow" className="scroll-mt-24 border-y border-line bg-white py-16 sm:py-20">
      <SectionHeading
        eyebrow="How it works"
        title="One clear path from report to sign-off"
        description="Each stage has an owner and is recorded, so responsibility is never unclear."
      />

      <Container className="mt-12">
        <ol className="relative grid gap-6 lg:grid-cols-4 lg:gap-5">
          {/* The connector line: vertical on small screens, horizontal on desktop. */}
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-5 w-px bg-line lg:top-5 lg:right-0 lg:bottom-auto lg:left-0 lg:h-px lg:w-auto"
          />

          {STEPS.map(({ title, description, icon: Icon, actor }, index) => (
            <li key={title} className="relative">
              <Reveal delay={index * 90} className="flex gap-4 lg:flex-col lg:gap-0">
                <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-white text-teal-600 shadow-sm">
                  <Icon size={18} aria-hidden="true" />
                </span>

                <div className="pb-2 lg:pt-5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-medium text-teal-600">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[0.6875rem] font-semibold tracking-wide text-muted uppercase">
                      {actor}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-[1.0625rem] font-semibold text-ink-900">{title}</h3>
                  <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">{description}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>

        {/* The exact status values, shown as the chips they become in the app. */}
        <div className="mt-12 rounded-xl border border-line bg-porcelain p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[0.8125rem] font-semibold text-ink-900">Status transitions</h3>
            <span className="text-[0.6875rem] text-muted">
              Requests can also be rejected or cancelled, with a reason recorded.
            </span>
          </div>

          {/* Scrolls sideways on narrow screens instead of wrapping awkwardly. */}
          <div className="-mx-1 mt-3 overflow-x-auto px-1 pb-1">
            <div className="flex w-max items-center gap-2">
              {STATUSES.map((status, index) => (
                <div key={status} className="flex items-center gap-2">
                  <span
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                      index === STATUSES.length - 1
                        ? 'border-emerald-200 bg-status-done-bg text-status-done-fg'
                        : 'border-line-strong bg-white text-ink-800'
                    }`}
                  >
                    {status}
                  </span>
                  {index < STATUSES.length - 1 && (
                    <span className="text-muted/45 select-none" aria-hidden="true">
                      →
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Container>
    </section>
  )
}
