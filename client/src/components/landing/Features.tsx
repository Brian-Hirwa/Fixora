import {
  Boxes,
  ClipboardList,
  History,
  PackageSearch,
  ShieldCheck,
  UserCog,
  type LucideIcon,
} from 'lucide-react'
import { Container } from '../ui/Container'
import { SectionHeading } from '../ui/SectionHeading'
import { Reveal } from '../ui/Reveal'

/**
 * The feature grid.
 *
 * Two of the six cards are wider than the rest and carry a small diagram.
 * That is not decoration for its own sake: request tracking and repair
 * history are the two features that are about a *sequence over time*, and a
 * row of chips shows that far better than another paragraph can.
 */

type Feature = {
  title: string
  description: string
  icon: LucideIcon
  /** Column span on large screens. Everything is one column on mobile. */
  span: string
  diagram?: 'pipeline' | 'history'
}

const FEATURES: Feature[] = [
  {
    title: 'Maintenance Request Tracking',
    description:
      'Every reported problem becomes a numbered request with a status, a priority and a timestamped trail — so nothing is lost between a verbal report and the actual repair.',
    icon: ClipboardList,
    span: 'lg:col-span-2',
    diagram: 'pipeline',
  },
  {
    title: 'Role-Based Access',
    description:
      'Students and staff report problems, technicians update their own jobs, administrators manage everything. Permissions are enforced on the server, not hidden in the interface.',
    icon: ShieldCheck,
    span: '',
  },
  {
    title: 'School Asset Management',
    description:
      'Register the projectors, computers, furniture, fans and lab equipment the school owns, each with its own ID, category, condition and assigned room.',
    icon: Boxes,
    span: '',
  },
  {
    title: 'Inventory & Stock Control',
    description:
      'Track bulbs, cables, screws and other spare parts with quantities, units and minimum thresholds, and see which items have dropped below their reorder level.',
    icon: PackageSearch,
    span: '',
  },
  {
    title: 'Technician Assignment',
    description:
      'Administrators review each request, set its priority and assign it to a technician, who then sees exactly what needs fixing and where.',
    icon: UserCog,
    span: '',
  },
  {
    title: 'Repair History & Reporting',
    description:
      'Diagnosis notes, work performed, parts consumed and verification details stay attached to the asset, building a maintenance record the school can rely on.',
    icon: History,
    span: 'lg:col-span-3',
    diagram: 'history',
  },
]

const PIPELINE_STAGES = ['Submitted', 'Under Review', 'Approved', 'Assigned', 'In Progress']

const HISTORY_ENTRIES = [
  { id: 'REP-000088', note: 'Lamp replaced · 1 × INV-000024', when: 'Mar 2025' },
  { id: 'REP-000121', note: 'Filter cleaned, no parts used', when: 'Jun 2025' },
  { id: 'REP-000142', note: 'Lamp replaced · 1 × INV-000024', when: 'Oct 2025' },
]

function PipelineDiagram() {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-1.5" aria-hidden="true">
      {PIPELINE_STAGES.map((stage, index) => (
        <span key={stage} className="flex items-center gap-1.5">
          <span
            className={`rounded-md border px-2 py-1 text-[0.6875rem] font-medium ${
              index === 0
                ? 'border-teal-200 bg-teal-50 text-teal-700'
                : 'border-line bg-porcelain text-muted'
            }`}
          >
            {stage}
          </span>
          {index < PIPELINE_STAGES.length - 1 && (
            <span className="text-muted/50 select-none">→</span>
          )}
        </span>
      ))}
      <span className="text-muted/50 select-none">→</span>
      <span className="rounded-md border border-line bg-porcelain px-2 py-1 text-[0.6875rem] text-muted">
        …
      </span>
    </div>
  )
}

function HistoryDiagram() {
  return (
    <div className="mt-5 grid gap-2 sm:grid-cols-3" aria-hidden="true">
      {HISTORY_ENTRIES.map((entry) => (
        <div key={entry.id} className="rounded-lg border border-line bg-porcelain px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-[0.6875rem] font-medium text-teal-700">{entry.id}</span>
            <span className="text-[0.625rem] text-muted">{entry.when}</span>
          </div>
          <p className="mt-1 text-[0.75rem] leading-snug text-muted">{entry.note}</p>
        </div>
      ))}
    </div>
  )
}

export function Features() {
  return (
    <section id="features" className="scroll-mt-24 py-16 sm:py-20">
      <SectionHeading
        eyebrow="Features"
        title="Everything the maintenance process actually needs"
        description="Six connected parts that take a repair from the moment somebody notices a problem to the moment it is signed off."
      />

      <Container className="mt-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ title, description, icon: Icon, span, diagram }, index) => (
            <Reveal key={title} delay={index * 60} className={span}>
              <div className="group h-full rounded-xl border border-line bg-white p-6 shadow-card transition-colors duration-200 hover:border-teal-200">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-teal-100 bg-teal-50 text-teal-600 transition-colors group-hover:bg-teal-100">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-[1.0625rem] font-semibold text-ink-900">{title}</h3>
                <p className="mt-2 max-w-2xl text-[0.9375rem] leading-relaxed text-muted">
                  {description}
                </p>
                {diagram === 'pipeline' && <PipelineDiagram />}
                {diagram === 'history' && <HistoryDiagram />}
              </div>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  )
}
