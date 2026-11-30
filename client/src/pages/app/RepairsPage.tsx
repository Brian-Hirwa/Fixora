import React, { useState } from 'react'
import {
  Search,
  Filter,
  Plus,
  Wrench,
  MapPin,
  Calendar,
  User,
  ArrowUpDown,
  CheckCircle2,
} from 'lucide-react'
import { useApp, RepairRequest, RepairStatus, Priority } from '../../context/AppContext'
import { Badge, type BadgeTone } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { RepairDetailDrawer } from '../../components/modals/RepairDetailDrawer'
import { NewRepairModal } from '../../components/modals/NewRepairModal'

const PRIORITY_TONES: Record<Priority, BadgeTone> = {
  Urgent: 'urgent',
  High: 'warn',
  Medium: 'open',
  Low: 'neutral',
}

const STATUS_TONES: Record<RepairStatus, BadgeTone> = {
  Submitted: 'neutral',
  Assigned: 'open',
  'In Progress': 'open',
  'Awaiting Parts': 'warn',
  Completed: 'done',
  Verified: 'done',
}

export function RepairsPage() {
  const { repairs } = useApp()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [priorityFilter, setPriorityFilter] = useState<string>('all')
  const [selectedRepair, setSelectedRepair] = useState<RepairRequest | null>(null)
  const [isReportOpen, setIsReportOpen] = useState(false)

  // Filter logic
  const filtered = repairs.filter((r) => {
    // Search filter
    const matchesSearch =
      r.title.toLowerCase().includes(search.toLowerCase()) ||
      r.id.toLowerCase().includes(search.toLowerCase()) ||
      r.location.toLowerCase().includes(search.toLowerCase()) ||
      r.assetName.toLowerCase().includes(search.toLowerCase())

    if (!matchesSearch) return false

    // Status filter
    if (statusFilter === 'active') {
      if (r.status === 'Completed' || r.status === 'Verified') return false
    } else if (statusFilter === 'in_progress') {
      if (r.status !== 'In Progress' && r.status !== 'Awaiting Parts') return false
    } else if (statusFilter === 'done') {
      if (r.status !== 'Completed' && r.status !== 'Verified') return false
    }

    // Category filter
    if (categoryFilter !== 'all' && r.category !== categoryFilter) return false

    // Priority filter
    if (priorityFilter !== 'all' && r.priority !== priorityFilter) return false

    return true
  })

  return (
    <div className="space-y-6 animate-rise">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink-900 tracking-tight">
            Work Orders & Maintenance Tickets
          </h1>
          <p className="mt-1 text-sm text-muted">
            Track and dispatch campus repair orders across all school departments.
          </p>
        </div>

        <Button variant="primary" onClick={() => setIsReportOpen(true)}>
          <Plus size={16} /> Report Maintenance Fault
        </Button>
      </div>

      {/* Filter and Search Bar */}
      <div className="rounded-2xl border border-line bg-white p-4 shadow-xs space-y-3">
        {/* Top bar: Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setStatusFilter('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === 'all'
                  ? 'bg-teal-500 text-white'
                  : 'text-muted hover:bg-porcelain hover:text-ink-900'
              }`}
            >
              All Orders ({repairs.length})
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === 'active'
                  ? 'bg-teal-500 text-white'
                  : 'text-muted hover:bg-porcelain hover:text-ink-900'
              }`}
            >
              Active / Open ({repairs.filter((r) => r.status !== 'Completed' && r.status !== 'Verified').length})
            </button>
            <button
              onClick={() => setStatusFilter('in_progress')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === 'in_progress'
                  ? 'bg-teal-500 text-white'
                  : 'text-muted hover:bg-porcelain hover:text-ink-900'
              }`}
            >
              In Progress ({repairs.filter((r) => r.status === 'In Progress' || r.status === 'Awaiting Parts').length})
            </button>
            <button
              onClick={() => setStatusFilter('done')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === 'done'
                  ? 'bg-teal-500 text-white'
                  : 'text-muted hover:bg-porcelain hover:text-ink-900'
              }`}
            >
              Resolved ({repairs.filter((r) => r.status === 'Completed' || r.status === 'Verified').length})
            </button>
          </div>

          <span className="text-xs text-muted font-medium">
            Showing {filtered.length} ticket{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Search & Select dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-1">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ticket ID, room, fault..."
              className="w-full rounded-lg border border-line-strong pl-9 pr-3 py-2 text-xs text-ink-900 placeholder:text-muted/60 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-line-strong px-3 py-2 text-xs text-ink-900 bg-white focus:outline-none focus:border-teal-500"
            >
              <option value="all">All Disciplines / Trades</option>
              <option value="Electrical">Electrical</option>
              <option value="Plumbing">Plumbing</option>
              <option value="HVAC">HVAC</option>
              <option value="IT / AV">IT / AV</option>
              <option value="Furniture">Furniture</option>
              <option value="Structural">Structural</option>
            </select>
          </div>

          <div>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full rounded-lg border border-line-strong px-3 py-2 text-xs text-ink-900 bg-white focus:outline-none focus:border-teal-500"
            >
              <option value="all">All Priorities</option>
              <option value="Urgent">Urgent Priority</option>
              <option value="High">High Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="Low">Low Priority</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tickets List View */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-line bg-white p-12 text-center">
            <Wrench size={32} className="mx-auto text-muted/40 mb-3" />
            <h3 className="text-base font-semibold text-ink-900">No tickets match your filter</h3>
            <p className="text-xs text-muted mt-1 max-w-sm mx-auto">
              Try adjusting your search criteria, or click "Report Maintenance Fault" to log a new issue.
            </p>
          </div>
        ) : (
          filtered.map((ticket) => (
            <div
              key={ticket.id}
              onClick={() => setSelectedRepair(ticket)}
              className="group cursor-pointer rounded-2xl border border-line bg-white p-5 shadow-xs transition-all hover:border-teal-500 hover:shadow-md"
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                {/* Left side details */}
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                      {ticket.id}
                    </span>
                    <Badge tone={PRIORITY_TONES[ticket.priority]}>
                      {ticket.priority}
                    </Badge>
                    <Badge tone={STATUS_TONES[ticket.status]}>
                      {ticket.status}
                    </Badge>
                    <span className="text-xs font-medium text-muted/80">
                      {ticket.category}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-ink-900 group-hover:text-teal-700 transition-colors truncate">
                    {ticket.title}
                  </h3>

                  <p className="text-xs text-muted line-clamp-1">
                    {ticket.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted pt-1">
                    <span className="flex items-center gap-1">
                      <MapPin size={12} className="text-teal-600" />
                      {ticket.location}
                    </span>
                    <span className="flex items-center gap-1">
                      <User size={12} className="text-muted" />
                      Assigned: <strong className="text-ink-900">{ticket.assignedTechnicianName || 'Unassigned'}</strong>
                    </span>
                    <span className="flex items-center gap-1 text-muted/60">
                      <Calendar size={12} />
                      {ticket.createdAt}
                    </span>
                  </div>
                </div>

                {/* Right side actions */}
                <div className="flex items-center gap-2 self-start md:self-center shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedRepair(ticket)
                    }}
                    className="rounded-lg border border-line-strong bg-porcelain px-3 py-1.5 text-xs font-semibold text-ink-900 group-hover:bg-teal-500 group-hover:text-white group-hover:border-teal-500 transition-colors"
                  >
                    Manage Ticket →
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Detail Drawer and New Issue Modal */}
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
