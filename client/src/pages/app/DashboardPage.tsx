import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ClipboardList,
  AlertTriangle,
  Boxes,
  PackageSearch,
  ArrowRight,
  Plus,
  CheckCircle2,
  Clock,
  TrendingUp,
  MapPin,
  Sparkles,
  Wrench,
  Activity,
} from 'lucide-react'
import { useApp, RepairRequest } from '../../context/AppContext'
import { Badge, type BadgeTone } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { RepairDetailDrawer } from '../../components/modals/RepairDetailDrawer'
import { NewRepairModal } from '../../components/modals/NewRepairModal'

const PRIORITY_TONES: Record<string, BadgeTone> = {
  Urgent: 'urgent',
  High: 'warn',
  Medium: 'open',
  Low: 'neutral',
}

const STATUS_TONES: Record<string, BadgeTone> = {
  Submitted: 'neutral',
  Assigned: 'open',
  'In Progress': 'open',
  'Awaiting Parts': 'warn',
  Completed: 'done',
  Verified: 'done',
}

export function DashboardPage() {
  const { repairs, assets, inventory, currentUser } = useApp()
  const [selectedRepair, setSelectedRepair] = useState<RepairRequest | null>(null)
  const [isReportOpen, setIsReportOpen] = useState(false)

  // Calculations
  const openRepairs = repairs.filter(
    (r) => r.status !== 'Completed' && r.status !== 'Verified'
  )
  const urgentCount = repairs.filter(
    (r) => (r.priority === 'Urgent' || r.priority === 'High') && r.status !== 'Completed' && r.status !== 'Verified'
  ).length
  const lowStockCount = inventory.filter((i) => i.quantity <= i.minThreshold).length
  const operationalAssets = assets.filter((a) => a.status === 'Operational').length
  const assetHealthPercent = Math.round((operationalAssets / (assets.length || 1)) * 100)

  // Recent 4 active or urgent tickets
  const urgentTickets = [...repairs]
    .filter((r) => r.status !== 'Verified')
    .sort((a, b) => {
      const pMap: Record<string, number> = { Urgent: 4, High: 3, Medium: 2, Low: 1 }
      return (pMap[b.priority] || 0) - (pMap[a.priority] || 0)
    })
    .slice(0, 4)

  // Recent activity aggregated from tickets
  const recentActivities = repairs
    .flatMap((r) =>
      r.activities.map((a) => ({
        ...a,
        repairId: r.id,
        repairTitle: r.title,
      }))
    )
    .sort((a, b) => (b.timestamp > a.timestamp ? 1 : -1))
    .slice(0, 5)

  // Demo bar chart distribution by category
  const categories = ['Electrical', 'Plumbing', 'HVAC', 'IT / AV', 'Furniture', 'Structural']
  const categoryCounts = categories.map((cat) => ({
    name: cat,
    count: repairs.filter((r) => r.category === cat).length,
  }))
  const maxCount = Math.max(...categoryCounts.map((c) => c.count), 1)

  return (
    <div className="space-y-8 animate-rise">
      {/* Welcome & Role context banner */}
      <div className="rounded-2xl border border-line bg-white p-6 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="open">Live Operations Overview</Badge>
            <span className="text-xs text-muted">Academic Term 2026/27</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-ink-900 tracking-tight sm:text-3xl">
            Welcome back, {currentUser.name.split(' ')[0]}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {currentUser.role === 'admin' &&
              'Here is the complete facilities health status across all 6 school campus blocks.'}
            {currentUser.role === 'technician' &&
              'You have maintenance tasks assigned across electrical, plumbing, and audiovisual systems.'}
            {currentUser.role === 'staff' &&
              'Monitor maintenance progress for academic rooms and report any classroom faults directly.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="sm" onClick={() => setIsReportOpen(true)}>
            <Plus size={15} /> Report New Issue
          </Button>
          <Link to="/app/repairs">
            <Button variant="primary" size="sm">
              View Work Orders <ArrowRight size={15} />
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Metric KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Metric 1 */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Active Work Orders
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
              <ClipboardList size={18} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-ink-900">{openRepairs.length}</span>
            <span className="text-xs text-muted">unresolved</span>
          </div>
          <p className="mt-2 text-xs text-teal-700 font-medium">
            {repairs.filter((r) => r.status === 'In Progress').length} currently in progress
          </p>
        </div>

        {/* Metric 2 */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Urgent / High Hazard
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-red-600">{urgentCount}</span>
            <span className="text-xs text-muted">critical tasks</span>
          </div>
          <p className="mt-2 text-xs text-red-700 font-medium">
            Requires attention within 24 hours
          </p>
        </div>

        {/* Metric 3 */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Asset Health Index
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Boxes size={18} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-ink-900">{assetHealthPercent}%</span>
            <span className="text-xs text-muted">operational</span>
          </div>
          <p className="mt-2 text-xs text-emerald-700 font-medium">
            {operationalAssets} of {assets.length} equipment items online
          </p>
        </div>

        {/* Metric 4 */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Low Stock Warnings
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <PackageSearch size={18} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-amber-600">{lowStockCount}</span>
            <span className="text-xs text-muted">reorder alerts</span>
          </div>
          <p className="mt-2 text-xs text-amber-700 font-medium">
            Parts below safety minimum threshold
          </p>
        </div>
      </div>

      {/* Middle Grid: Category Breakdown + Work Order Highlights */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Category Breakdown (2 Cols) */}
        <div className="lg:col-span-2 rounded-2xl border border-line bg-white p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-ink-900">
                Work Orders by Maintenance Discipline
              </h2>
              <p className="text-xs text-muted">Distribution across school trades</p>
            </div>
            <span className="text-xs font-mono font-medium text-teal-700 bg-teal-50 px-2 py-1 rounded">
              Total {repairs.length} Cases
            </span>
          </div>

          <div className="space-y-3 pt-2">
            {categoryCounts.map((cat) => {
              const pct = Math.round((cat.count / (maxCount || 1)) * 100)
              return (
                <div key={cat.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink-900">{cat.name}</span>
                    <span className="text-muted font-mono">{cat.count} ticket{cat.count === 1 ? '' : 's'}</span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-porcelain overflow-hidden border border-line/60">
                    <div
                      className="h-full rounded-full bg-teal-500 transition-all duration-500"
                      style={{ width: `${Math.max(pct, 6)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="pt-4 border-t border-line flex items-center justify-between text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <TrendingUp size={14} className="text-teal-600" />
              <span>Mean Resolution Time: <strong>4.2 hours</strong></span>
            </span>
            <Link to="/app/repairs" className="text-teal-700 font-semibold hover:underline">
              Inspect all tickets →
            </Link>
          </div>
        </div>

        {/* Quick Presenter Action Panel (1 Col) */}
        <div className="rounded-2xl border border-line bg-gradient-to-br from-ink-900 to-ink-950 p-6 text-white shadow-xs flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/20 px-3 py-1 text-xs font-medium text-teal-300 border border-teal-500/30">
              <Sparkles size={13} />
              <span>Presenter Quick Actions</span>
            </div>
            <h3 className="mt-4 text-lg font-bold">Live Demonstration Controls</h3>
            <p className="mt-2 text-xs leading-relaxed text-white/70">
              Trigger real events to demonstrate system reactivity during your pitch or review.
            </p>

            <div className="mt-5 space-y-2.5">
              <button
                onClick={() => setIsReportOpen(true)}
                className="w-full rounded-xl bg-white/10 hover:bg-white/20 p-3 text-left border border-white/15 transition-colors flex items-center justify-between text-xs font-medium"
              >
                <span className="flex items-center gap-2">
                  <Wrench size={16} className="text-teal-400" />
                  <span>Simulate Classroom Fault Report</span>
                </span>
                <span className="text-white/40">Launch</span>
              </button>

              <Link
                to="/app/inventory"
                className="w-full rounded-xl bg-white/10 hover:bg-white/20 p-3 text-left border border-white/15 transition-colors flex items-center justify-between text-xs font-medium block"
              >
                <span className="flex items-center gap-2">
                  <PackageSearch size={16} className="text-amber-400" />
                  <span>Restock / Deduct Spare Parts</span>
                </span>
                <span className="text-white/40">Go</span>
              </Link>

              <Link
                to="/app/assets"
                className="w-full rounded-xl bg-white/10 hover:bg-white/20 p-3 text-left border border-white/15 transition-colors flex items-center justify-between text-xs font-medium block"
              >
                <span className="flex items-center gap-2">
                  <Boxes size={16} className="text-indigo-400" />
                  <span>Audit School Equipment</span>
                </span>
                <span className="text-white/40">Audit</span>
              </Link>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 text-[11px] text-white/50 flex items-center justify-between">
            <span>St. Jude Academy</span>
            <span className="text-teal-400">Database Reactive</span>
          </div>
        </div>
      </div>

      {/* Priority Work Orders + Recent Activities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Urgent Work Orders List (2 Cols) */}
        <div className="lg:col-span-2 rounded-2xl border border-line bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-ink-900">
                High Priority Work Orders
              </h2>
              <p className="text-xs text-muted">Issues needing swift intervention</p>
            </div>
            <Link
              to="/app/repairs"
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              View All ({repairs.length}) →
            </Link>
          </div>

          <div className="space-y-3">
            {urgentTickets.map((ticket) => (
              <div
                key={ticket.id}
                onClick={() => setSelectedRepair(ticket)}
                className="group cursor-pointer rounded-xl border border-line p-4 transition-all hover:border-teal-500 hover:bg-teal-50/20"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-teal-700">
                        {ticket.id}
                      </span>
                      <Badge tone={PRIORITY_TONES[ticket.priority]}>
                        {ticket.priority}
                      </Badge>
                      <Badge tone={STATUS_TONES[ticket.status]}>
                        {ticket.status}
                      </Badge>
                    </div>
                    <h3 className="text-sm font-semibold text-ink-900 group-hover:text-teal-700 transition-colors">
                      {ticket.title}
                    </h3>
                    <div className="flex items-center gap-4 text-xs text-muted pt-1">
                      <span className="flex items-center gap-1">
                        <MapPin size={12} /> {ticket.location}
                      </span>
                      <span>Assigned: <strong>{ticket.assignedTechnicianName || 'Unassigned'}</strong></span>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedRepair(ticket)
                    }}
                    className="shrink-0 rounded-lg border border-line-strong bg-white px-2.5 py-1 text-xs font-medium text-ink-800 group-hover:border-teal-500 group-hover:text-teal-700"
                  >
                    Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Audit Timeline Feed (1 Col) */}
        <div className="rounded-2xl border border-line bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-ink-900 flex items-center gap-1.5">
              <Activity size={16} className="text-teal-600" />
              <span>Live Campus Activity</span>
            </h2>
            <span className="text-[11px] text-muted">Audited</span>
          </div>

          <div className="relative pl-5 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-line">
            {recentActivities.map((act, index) => (
              <div key={act.id + index} className="relative">
                <div className="absolute -left-5 top-1 h-2 w-2 rounded-full bg-teal-500 ring-4 ring-white" />
                <p className="text-xs font-semibold text-ink-900">
                  {act.actorName}
                </p>
                <p className="text-xs text-muted mt-0.5">{act.action}</p>
                <p className="text-[11px] text-teal-700 font-mono mt-0.5 truncate">
                  {act.repairId} — {act.repairTitle}
                </p>
                <span className="text-[10px] text-muted/60 mt-0.5 block">
                  {act.timestamp}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Drawer and Modal */}
      <RepairDetailDrawer
        repair={selectedRepair}
        onClose={() => setSelectedRepair(null)}
      />
      <NewRepairModal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
      />
    </div>
  )
}
