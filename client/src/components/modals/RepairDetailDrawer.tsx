import React, { useState } from 'react'
import {
  X,
  Clock,
  User,
  MapPin,
  Calendar,
  CheckCircle,
  AlertTriangle,
  Send,
  Boxes,
  ArrowRight,
} from 'lucide-react'
import { useApp, RepairRequest, RepairStatus } from '../../context/AppContext'
import { Badge, type BadgeTone } from '../ui/Badge'
import { Button } from '../ui/Button'

interface RepairDetailDrawerProps {
  repair: RepairRequest | null
  onClose: () => void
}

const STATUS_TONES: Record<RepairStatus, BadgeTone> = {
  Submitted: 'neutral',
  Assigned: 'open',
  'In Progress': 'open',
  'Awaiting Parts': 'warn',
  Completed: 'done',
  Verified: 'done',
}

const PRIORITY_TONES: Record<string, BadgeTone> = {
  Urgent: 'urgent',
  High: 'warn',
  Medium: 'open',
  Low: 'neutral',
}

export function RepairDetailDrawer({ repair, onClose }: RepairDetailDrawerProps) {
  const { updateRepairStatus, assignTechnician, technicians } = useApp()
  const [selectedTechId, setSelectedTechId] = useState(repair?.assignedTechnicianId || '')
  const [workNote, setWorkNote] = useState('')
  const [advancingStatus, setAdvancingStatus] = useState(false)

  if (!repair) return null

  const handleStatusChange = (newStatus: RepairStatus) => {
    updateRepairStatus(repair.id, newStatus, workNote.trim() || undefined)
    setWorkNote('')
  }

  const handleAssign = () => {
    if (selectedTechId && selectedTechId !== repair.assignedTechnicianId) {
      assignTechnician(repair.id, selectedTechId)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink-950/50 backdrop-blur-xs">
      <div className="relative w-full max-w-xl h-full bg-white shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="p-6 border-b border-line bg-porcelain flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded border border-teal-200">
                {repair.id}
              </span>
              <Badge tone={STATUS_TONES[repair.status]}>{repair.status}</Badge>
              <Badge tone={PRIORITY_TONES[repair.priority]}>{repair.priority} Priority</Badge>
            </div>
            <h2 className="mt-2 text-lg font-semibold text-ink-900 leading-snug">
              {repair.title}
            </h2>
            <div className="mt-1 flex items-center gap-3 text-xs text-muted">
              <span className="flex items-center gap-1">
                <MapPin size={13} /> {repair.location}
              </span>
              <span className="flex items-center gap-1">
                <Calendar size={13} /> Logged {repair.createdAt}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-muted hover:bg-porcelain-200 hover:text-ink-900 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Drawer Body - Scrollable */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Lifecycle Advance Bar */}
          <div className="rounded-xl border border-line bg-porcelain/60 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-muted mb-2">
              <span>WORK ORDER LIFECYCLE</span>
              <span className="text-teal-700 font-semibold">{repair.status}</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
              {(['Submitted', 'Assigned', 'In Progress', 'Completed', 'Verified'] as RepairStatus[]).map((st) => {
                const isCurrent = repair.status === st
                const isPassed =
                  ['Submitted', 'Assigned', 'In Progress', 'Completed', 'Verified'].indexOf(repair.status) >=
                  ['Submitted', 'Assigned', 'In Progress', 'Completed', 'Verified'].indexOf(st)

                return (
                  <div
                    key={st}
                    className={`py-1.5 px-1 rounded-md text-[11px] font-medium border ${
                      isCurrent
                        ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                        : isPassed
                        ? 'bg-teal-50 text-teal-800 border-teal-200'
                        : 'bg-white text-muted border-line'
                    }`}
                  >
                    {st}
                  </div>
                )
              })}
            </div>

            {/* Quick Status Advance Actions */}
            <div className="mt-3 flex flex-wrap items-center gap-2 pt-3 border-t border-line/60">
              <span className="text-xs text-muted font-medium">Quick Transition:</span>
              {repair.status === 'Submitted' && (
                <button
                  onClick={() => handleStatusChange('Assigned')}
                  className="rounded-md bg-teal-500 text-white px-2.5 py-1 text-xs font-medium hover:bg-teal-600 transition-colors flex items-center gap-1"
                >
                  Mark Assigned <ArrowRight size={13} />
                </button>
              )}
              {repair.status === 'Assigned' && (
                <button
                  onClick={() => handleStatusChange('In Progress')}
                  className="rounded-md bg-teal-500 text-white px-2.5 py-1 text-xs font-medium hover:bg-teal-600 transition-colors flex items-center gap-1"
                >
                  Start Work (In Progress) <ArrowRight size={13} />
                </button>
              )}
              {repair.status === 'In Progress' && (
                <>
                  <button
                    onClick={() => handleStatusChange('Awaiting Parts')}
                    className="rounded-md bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1 text-xs font-medium hover:bg-amber-100 transition-colors"
                  >
                    Pause (Awaiting Parts)
                  </button>
                  <button
                    onClick={() => handleStatusChange('Completed')}
                    className="rounded-md bg-emerald-600 text-white px-2.5 py-1 text-xs font-medium hover:bg-emerald-700 transition-colors flex items-center gap-1"
                  >
                    <CheckCircle size={13} /> Mark Completed
                  </button>
                </>
              )}
              {repair.status === 'Awaiting Parts' && (
                <button
                  onClick={() => handleStatusChange('In Progress')}
                  className="rounded-md bg-teal-500 text-white px-2.5 py-1 text-xs font-medium hover:bg-teal-600 transition-colors"
                >
                  Parts Arrived (Resume Work)
                </button>
              )}
              {repair.status === 'Completed' && (
                <button
                  onClick={() => handleStatusChange('Verified')}
                  className="rounded-md bg-emerald-700 text-white px-2.5 py-1 text-xs font-medium hover:bg-emerald-800 transition-colors flex items-center gap-1"
                >
                  <CheckCircle size={13} /> Admin Verify & Close
                </button>
              )}
              {repair.status === 'Verified' && (
                <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle size={14} /> Case Fully Closed & Verified
                </span>
              )}
            </div>
          </div>

          {/* Issue Details */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Fault Description
            </h3>
            <p className="mt-1.5 text-sm text-ink-900 leading-relaxed bg-porcelain/30 p-3 rounded-lg border border-line">
              {repair.description}
            </p>
          </div>

          {/* Linked Asset */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Associated School Asset
            </h3>
            <div className="mt-1.5 flex items-center gap-3 rounded-lg border border-line p-3">
              <div className="h-9 w-9 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                <Boxes size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-ink-900 truncate">{repair.assetName}</p>
                <p className="text-xs text-muted">{repair.category} Trade Item · {repair.location}</p>
              </div>
            </div>
          </div>

          {/* Technician Assignment */}
          <div className="rounded-xl border border-line p-4 bg-white">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">
              Assigned Field Technician
            </h3>
            <div className="flex items-center gap-2">
              <select
                value={selectedTechId}
                onChange={(e) => setSelectedTechId(e.target.value)}
                className="flex-1 rounded-lg border border-line-strong px-3 py-2 text-sm text-ink-900 bg-white focus:outline-none focus:border-teal-500"
              >
                <option value="">-- Unassigned --</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.specialty}) · {t.status}
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleAssign}
                disabled={!selectedTechId || selectedTechId === repair.assignedTechnicianId}
              >
                Assign
              </Button>
            </div>
            {repair.assignedTechnicianName && (
              <p className="mt-2 text-xs text-muted flex items-center gap-1.5">
                <User size={12} className="text-teal-600" />
                Currently assigned to: <strong className="text-ink-900">{repair.assignedTechnicianName}</strong>
              </p>
            )}
          </div>

          {/* Add Technician Work Log / Notes */}
          <div className="rounded-xl border border-line p-4 bg-white">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
              Append Maintenance Work Note / Diagnostic
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={workNote}
                onChange={(e) => setWorkNote(e.target.value)}
                placeholder="e.g. Replaced 1/2in gasket, pressure tested at 45 PSI..."
                className="flex-1 rounded-lg border border-line-strong px-3 py-2 text-sm text-ink-900 placeholder:text-muted/60 focus:outline-none focus:border-teal-500"
              />
              <button
                type="button"
                onClick={() => {
                  if (workNote.trim()) {
                    updateRepairStatus(repair.id, repair.status, workNote.trim())
                    setWorkNote('')
                  }
                }}
                disabled={!workNote.trim()}
                className="rounded-lg bg-teal-500 text-white px-3 py-2 text-sm font-medium hover:bg-teal-600 disabled:opacity-40 transition-colors flex items-center gap-1"
              >
                <Send size={14} /> Add
              </button>
            </div>
          </div>

          {/* Audit Trail & Activity Log */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted mb-3 flex items-center gap-1.5">
              <Clock size={14} /> Activity & Audit Timeline ({repair.activities.length})
            </h3>
            <div className="relative pl-5 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-line">
              {repair.activities.map((act) => (
                <div key={act.id} className="relative">
                  <div className="absolute -left-5 top-1 h-2.5 w-2.5 rounded-full bg-teal-500 ring-4 ring-white" />
                  <div className="text-xs">
                    <span className="font-semibold text-ink-900">{act.actorName}</span>
                    <span className="text-muted ml-1.5">{act.action}</span>
                  </div>
                  {act.note && (
                    <p className="mt-1 text-xs text-muted/90 bg-porcelain p-2 rounded-md border border-line/60">
                      "{act.note}"
                    </p>
                  )}
                  <span className="text-[11px] text-muted/60 mt-0.5 block">{act.timestamp}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="p-4 border-t border-line bg-porcelain flex items-center justify-between">
          <div className="text-xs text-muted">
            Reported by: <span className="font-medium text-ink-900">{repair.reportedBy}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close Drawer
          </Button>
        </div>
      </div>
    </div>
  )
}
