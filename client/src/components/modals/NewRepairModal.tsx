import React, { useState } from 'react'
import { X, Wrench, Sparkles, AlertCircle, Building2, MapPin } from 'lucide-react'
import { useApp, Priority, RepairCategory } from '../../context/AppContext'
import { Button } from '../ui/Button'

interface NewRepairModalProps {
  isOpen: boolean
  onClose: () => void
  initialAssetId?: string
}

const TEMPLATES = [
  {
    title: 'Smart Board touch calibration failing',
    category: 'IT / AV' as RepairCategory,
    priority: 'High' as Priority,
    building: 'Block C',
    room: 'Room 302',
    assetName: 'Interactive Smart Board 75"',
    desc: 'The interactive stylus fails to register touch on the left half of the display. Interrupting mathematics class.',
  },
  {
    title: 'Water valve continuous drip under science bench',
    category: 'Plumbing' as RepairCategory,
    priority: 'Urgent' as Priority,
    building: 'Science Complex',
    room: 'Lab 3 (Chemistry)',
    assetName: 'Lab Chemistry Sink Station',
    desc: 'Shutoff valve under bench #4 is steadily dripping onto wooden cabinet floor. Needs seal replacement immediately.',
  },
  {
    title: 'HVAC wall thermostat unresponsive / room overheating',
    category: 'HVAC' as RepairCategory,
    priority: 'Urgent' as Priority,
    building: 'Block A',
    room: 'Room 105',
    assetName: 'Daikin Multi-Split AC System',
    desc: 'Room temperature is over 29°C. Thermostat LCD displays error code E4 and compressor is not cycling on.',
  },
]

export function NewRepairModal({ isOpen, onClose, initialAssetId }: NewRepairModalProps) {
  const { assets, createRepair, currentUser } = useApp()

  const defaultAsset = assets.find((a) => a.id === initialAssetId)

  const [title, setTitle] = useState(defaultAsset ? `Issue with ${defaultAsset.name}` : '')
  const [category, setCategory] = useState<RepairCategory>(
    (defaultAsset?.category as RepairCategory) || 'Electrical'
  )
  const [priority, setPriority] = useState<Priority>('High')
  const [building, setBuilding] = useState(defaultAsset?.building || 'Block A')
  const [room, setRoom] = useState(defaultAsset?.room || 'Room 101')
  const [selectedAssetId, setSelectedAssetId] = useState(initialAssetId || '')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleApplyTemplate = (tmpl: typeof TEMPLATES[0]) => {
    setTitle(tmpl.title)
    setCategory(tmpl.category)
    setPriority(tmpl.priority)
    setBuilding(tmpl.building)
    setRoom(tmpl.room)
    setDescription(tmpl.desc)
    setError(null)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      setError('Please provide a descriptive title for the issue.')
      return
    }
    if (!description.trim()) {
      setError('Please include details so technicians know what tools or parts to bring.')
      return
    }

    setSubmitting(true)

    const selectedAsset = assets.find((a) => a.id === selectedAssetId)

    createRepair({
      title: title.trim(),
      description: description.trim(),
      assetId: selectedAsset?.id,
      assetName: selectedAsset?.name || (title.split(' ')[0] + ' Equipment'),
      location: `${building} · ${room}`,
      building,
      room,
      category,
      priority,
      status: 'Submitted',
      reportedBy: currentUser.name,
      reporterEmail: currentUser.email,
    })

    setSubmitting(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-2xl rounded-2xl bg-white border border-line shadow-2xl p-6 sm:p-8 my-8 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-line">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Wrench size={20} />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-ink-900">Report Maintenance Fault</h2>
              <p className="text-xs text-muted">Create a new work order for campus facility crew</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-porcelain-200 hover:text-ink-900 transition-colors"
          >
            <X size={19} />
          </button>
        </div>

        {/* Quick Presenter Templates */}
        <div className="mt-4 rounded-xl border border-line bg-porcelain p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-800">
            <Sparkles size={14} className="text-teal-600" />
            <span>Presenter Quick-Fill Templates:</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {TEMPLATES.map((tmpl, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleApplyTemplate(tmpl)}
                className="rounded-md border border-line-strong bg-white px-2.5 py-1 text-xs font-medium text-ink-900 hover:border-teal-500 hover:bg-teal-50 transition-colors text-left"
              >
                + {tmpl.title.split(' ')[0]} {tmpl.title.split(' ')[1]} ({tmpl.category})
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 border border-red-200">
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Fault Title / Problem Summary *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Broken overhead light bulb flickering"
              className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-muted/60 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Trade Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as RepairCategory)}
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 focus:border-teal-500 focus:outline-none bg-white"
              >
                <option value="Electrical">Electrical</option>
                <option value="Plumbing">Plumbing</option>
                <option value="HVAC">HVAC & Climate</option>
                <option value="IT / AV">IT / Audio-Visual</option>
                <option value="Furniture">Furniture & Fixtures</option>
                <option value="Structural">Structural & Building Fabric</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Priority Level
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 focus:border-teal-500 focus:outline-none bg-white font-medium"
              >
                <option value="Urgent">🚨 Urgent (Immediate Hazard / Disruption)</option>
                <option value="High">⚠️ High (Needs resolution within 24h)</option>
                <option value="Medium">⚡ Medium (Standard 48-72h turnaround)</option>
                <option value="Low">🌱 Low (Non-urgent scheduled upkeep)</option>
              </select>
            </div>
          </div>

          {/* Location Fields */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                <Building2 size={13} className="inline mr-1" /> Campus Building / Wing
              </label>
              <input
                type="text"
                required
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                placeholder="e.g. Science Complex, Block A, Library"
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-muted/60 focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                <MapPin size={13} className="inline mr-1" /> Specific Room / Zone
              </label>
              <input
                type="text"
                required
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="e.g. Lab 2, Room 104, 2nd Floor Hallway"
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-muted/60 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Registered Asset Link (Optional) */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Link Registered School Asset (Optional)
            </label>
            <select
              value={selectedAssetId}
              onChange={(e) => setSelectedAssetId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 focus:border-teal-500 focus:outline-none bg-white"
            >
              <option value="">-- No specific asset / General facility fabric --</option>
              {assets.map((ast) => (
                <option key={ast.id} value={ast.id}>
                  {ast.assetTag} — {ast.name} ({ast.location})
                </option>
              ))}
            </select>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Fault Description & Observations *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide exact symptoms, whether any smoke/water was noticed, and when the issue started..."
              className="mt-1.5 w-full rounded-lg border border-line-strong p-3 text-sm text-ink-900 placeholder:text-muted/60 focus:border-teal-500 focus:outline-none"
            />
          </div>

          {/* Reporter Preview */}
          <div className="flex items-center justify-between rounded-lg bg-porcelain px-3 py-2 text-xs text-muted">
            <span>Filing ticket as: <strong className="text-ink-900">{currentUser.name}</strong> ({currentUser.roleTitle})</span>
            <span className="text-teal-700 font-mono">Status: Submitted</span>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-ink-700 hover:bg-porcelain-200 transition-colors"
            >
              Cancel
            </button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Dispatch Repair Order'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
