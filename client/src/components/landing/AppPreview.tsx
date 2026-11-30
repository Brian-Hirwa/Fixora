import {
  Boxes,
  ClipboardList,
  LayoutDashboard,
  PackageSearch,
  TriangleAlert,
  Users,
  Wrench,
} from 'lucide-react'
import { Badge, type BadgeTone } from '../ui/Badge'

/**
 * A designed preview of the real dashboard, built from ordinary React and
 * Tailwind — not a screenshot or an image.
 *
 * Everything in here is clearly-labelled demonstration content. The live
 * dashboard reads these numbers from the database in Phase 4.
 */

const DEMO_METRICS = [
  { label: 'Open requests', value: '18', icon: ClipboardList },
  { label: 'Urgent', value: '3', icon: TriangleAlert },
  { label: 'Low stock items', value: '5', icon: PackageSearch },
]

type DemoRequest = {
  id: string
  asset: string
  location: string
  priority: string
  priorityTone: BadgeTone
  status: string
  statusTone: BadgeTone
}

const DEMO_REQUESTS: DemoRequest[] = [
  {
    id: 'REP-000142',
    asset: 'Projector',
    location: 'Block B · Room 204',
    priority: 'Urgent',
    priorityTone: 'urgent',
    status: 'In Progress',
    statusTone: 'open',
  },
  {
    id: 'REP-000141',
    asset: 'Classroom lighting',
    location: 'Block A · Room 112',
    priority: 'High',
    priorityTone: 'warn',
    status: 'Assigned',
    statusTone: 'open',
  },
  {
    id: 'REP-000139',
    asset: 'Desk (set of 4)',
    location: 'Library',
    priority: 'Low',
    priorityTone: 'neutral',
    status: 'Awaiting Verification',
    statusTone: 'warn',
  },
  {
    id: 'REP-000137',
    asset: 'Ceiling fan',
    location: 'Science Lab 1',
    priority: 'Medium',
    priorityTone: 'neutral',
    status: 'Completed',
    statusTone: 'done',
  },
]

/** Requests logged per weekday — heights are percentages of the tallest bar. */
const DEMO_WEEK = [
  { day: 'M', height: 45 },
  { day: 'T', height: 70 },
  { day: 'W', height: 100 },
  { day: 'T', height: 55 },
  { day: 'F', height: 80 },
  { day: 'S', height: 20 },
]

const RAIL_ICONS = [
  { icon: LayoutDashboard, label: 'Dashboard', active: true },
  { icon: ClipboardList, label: 'Repair requests', active: false },
  { icon: Boxes, label: 'Assets', active: false },
  { icon: PackageSearch, label: 'Inventory', active: false },
  { icon: Wrench, label: 'Assignments', active: false },
  { icon: Users, label: 'Users', active: false },
]

export function AppPreview() {
  return (
    <div className="relative">
      <div
        className="overflow-hidden rounded-2xl border border-ink-900/15 bg-white shadow-panel"
        role="img"
        aria-label="Preview of the CampusFix dashboard showing demonstration maintenance metrics and recent repair requests"
      >
        {/* Window chrome */}
        <div className="flex items-center gap-3 border-b border-ink-700 bg-ink-900 px-4 py-2.5">
          <div className="flex gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-white/25" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/25" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/25" />
          </div>
          <span className="text-xs font-medium text-white/70">CampusFix · Dashboard</span>
          <span className="ml-auto rounded-full border border-white/20 px-2 py-0.5 text-[0.625rem] font-semibold tracking-wide text-white/70 uppercase">
            Demo data
          </span>
        </div>

        <div className="flex">
          {/* Icon rail — hidden on the narrowest screens to save room */}
          <div className="hidden w-12 flex-col items-center gap-1 border-r border-line bg-porcelain py-3 sm:flex">
            {RAIL_ICONS.map(({ icon: Icon, label, active }) => (
              <span
                key={label}
                title={label}
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  active ? 'bg-teal-500/12 text-teal-600' : 'text-muted'
                }`}
              >
                <Icon size={16} aria-hidden="true" />
              </span>
            ))}
          </div>

          <div className="min-w-0 flex-1 p-4 sm:p-5">
            {/* Metric tiles */}
            <div className="grid grid-cols-3 gap-2.5">
              {DEMO_METRICS.map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-lg border border-line bg-porcelain p-3">
                  <Icon size={15} className="mb-2 text-teal-600" aria-hidden="true" />
                  <div className="text-xl font-semibold text-ink-900 tabular-nums">{value}</div>
                  <div className="mt-0.5 text-[0.6875rem] leading-tight text-muted">{label}</div>
                </div>
              ))}
            </div>

            {/* Recent requests */}
            <div className="mt-4">
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="text-[0.8125rem] font-semibold text-ink-900">
                  Recent repair requests
                </h3>
                <span className="text-[0.6875rem] text-muted">Sample view</span>
              </div>

              <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
                {DEMO_REQUESTS.map((request) => (
                  <div
                    key={request.id}
                    className="flex items-center gap-3 px-3 py-2.5 odd:bg-white even:bg-porcelain/60"
                  >
                    <span className="font-mono text-[0.6875rem] font-medium text-teal-700">
                      {request.id}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[0.8125rem] font-medium text-ink-900">
                        {request.asset}
                      </div>
                      <div className="truncate text-[0.6875rem] text-muted">{request.location}</div>
                    </div>
                    <Badge tone={request.priorityTone} className="hidden sm:inline-flex">
                      {request.priority}
                    </Badge>
                    <Badge tone={request.statusTone}>{request.status}</Badge>
                  </div>
                ))}
              </div>
            </div>

            {/* Weekly volume — a small bar chart drawn with plain divs */}
            <div className="mt-4 rounded-lg border border-line bg-porcelain px-3 py-2.5">
              <div className="flex items-baseline justify-between">
                <h3 className="text-[0.75rem] font-semibold text-ink-900">Logged this week</h3>
                <span className="font-mono text-[0.625rem] text-muted">Mon–Sat</span>
              </div>
              <div className="mt-2.5 flex h-10 items-end gap-1.5">
                {DEMO_WEEK.map((bar, index) => (
                  <div key={index} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      style={{ height: `${bar.height}%` }}
                      className={`w-full rounded-sm ${
                        bar.height === 100 ? 'bg-teal-500' : 'bg-teal-500/30'
                      }`}
                    />
                    <span className="text-[0.5625rem] text-muted">{bar.day}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating stock alert — gives the panel depth and shows the stock
          threshold feature without needing a whole extra screenshot. */}
      <div
        aria-hidden="true"
        className="absolute -bottom-5 -left-4 hidden w-56 rounded-xl border border-line bg-white p-3 shadow-panel sm:block"
      >
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-status-warn-bg text-status-warn-fg">
            <PackageSearch size={14} />
          </span>
          <span className="text-[0.6875rem] font-semibold text-ink-900">Below minimum</span>
        </div>
        <p className="mt-2 font-mono text-[0.625rem] text-teal-700">INV-000024</p>
        <p className="text-[0.75rem] font-medium text-ink-900">Projector lamp</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-porcelain-200">
          <div className="h-full w-[18%] rounded-full bg-status-warn-fg" />
        </div>
        <p className="mt-1.5 text-[0.625rem] text-muted">2 in stock · minimum 10</p>
      </div>
    </div>
  )
}
