import React, { useState } from 'react'
import {
  Boxes,
  Plus,
  Search,
  CheckCircle,
  AlertTriangle,
  Wrench,
  MapPin,
  Calendar,
  ShieldCheck,
} from 'lucide-react'
import { useApp, SchoolAsset } from '../../context/AppContext'
import { Badge, type BadgeTone } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { NewAssetModal } from '../../components/modals/NewAssetModal'
import { NewRepairModal } from '../../components/modals/NewRepairModal'

const ASSET_STATUS_TONES: Record<string, BadgeTone> = {
  Operational: 'done',
  'Needs Repair': 'urgent',
  'In Maintenance': 'warn',
  Decommissioned: 'neutral',
}

export function AssetsPage() {
  const { assets, updateAssetStatus } = useApp()
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [isNewAssetOpen, setIsNewAssetOpen] = useState(false)
  const [reportAssetId, setReportAssetId] = useState<string | null>(null)

  const operationalCount = assets.filter((a) => a.status === 'Operational').length
  const faultCount = assets.filter((a) => a.status === 'Needs Repair' || a.status === 'In Maintenance').length

  const filtered = assets.filter((a) => {
    const matchesSearch =
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.assetTag.toLowerCase().includes(search.toLowerCase()) ||
      a.location.toLowerCase().includes(search.toLowerCase()) ||
      a.serialNumber.toLowerCase().includes(search.toLowerCase())

    if (!matchesSearch) return false
    if (categoryFilter !== 'all' && a.category !== categoryFilter) return false
    return true
  })

  return (
    <div className="space-y-6 animate-rise">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink-900 tracking-tight">
            School Asset Register
          </h1>
          <p className="mt-1 text-sm text-muted">
            Track fixed school equipment, operational lifecycles, and warranty documentation.
          </p>
        </div>

        <Button variant="primary" onClick={() => setIsNewAssetOpen(true)}>
          <Plus size={16} /> Register New Asset
        </Button>
      </div>

      {/* KPI stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">
            Total Tracked Assets
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-900">{assets.length}</div>
          <p className="text-xs text-muted mt-1">Across 6 campus buildings</p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">
            Operational & Certified
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">{operationalCount}</div>
          <p className="text-xs text-emerald-700 font-medium mt-1">Ready for curriculum use</p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">
            Under Maintenance / Flagged
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600">{faultCount}</div>
          <p className="text-xs text-amber-700 font-medium mt-1">Active repair orders logged</p>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="rounded-2xl border border-line bg-white p-4 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by asset tag, name, room, or serial number..."
            className="w-full rounded-lg border border-line-strong pl-9 pr-3 py-2 text-xs text-ink-900 placeholder:text-muted/60 focus:outline-none focus:border-teal-500"
          />
        </div>

        <div className="w-full sm:w-60">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-lg border border-line-strong px-3 py-2 text-xs text-ink-900 bg-white focus:outline-none focus:border-teal-500"
          >
            <option value="all">All Equipment Categories</option>
            <option value="IT / AV">IT / Audio-Visual</option>
            <option value="Electrical">Electrical</option>
            <option value="HVAC">HVAC & Climate</option>
            <option value="Plumbing">Plumbing</option>
            <option value="Furniture">Furniture</option>
          </select>
        </div>
      </div>

      {/* Asset Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((asset) => (
          <div
            key={asset.id}
            className="rounded-2xl border border-line bg-white p-5 shadow-xs flex flex-col justify-between space-y-4 hover:border-teal-500 transition-all hover:shadow-md"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                  {asset.assetTag}
                </span>
                <Badge tone={ASSET_STATUS_TONES[asset.status]}>{asset.status}</Badge>
              </div>

              <h3 className="text-base font-semibold text-ink-900 leading-snug">
                {asset.name}
              </h3>

              <div className="space-y-1 text-xs text-muted">
                <div className="flex items-center gap-1.5">
                  <MapPin size={13} className="text-teal-600 shrink-0" />
                  <span>{asset.location}</span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                  <span>SN: {asset.serialNumber}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-line space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-muted">
                <span>Warranty: <strong className="text-ink-800">{asset.warrantyExpiry}</strong></span>
                <span>Last Serviced: {asset.lastServiced}</span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={() => setReportAssetId(asset.id)}
                  className="flex-1 rounded-lg border border-line-strong bg-porcelain px-2.5 py-1.5 text-xs font-medium text-ink-900 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-400 transition-colors flex items-center justify-center gap-1"
                >
                  <Wrench size={13} /> Log Issue
                </button>

                <select
                  value={asset.status}
                  onChange={(e) => updateAssetStatus(asset.id, e.target.value as any)}
                  className="rounded-lg border border-line-strong px-2 py-1.5 text-xs text-ink-900 bg-white font-medium"
                >
                  <option value="Operational">Operational</option>
                  <option value="Needs Repair">Needs Repair</option>
                  <option value="In Maintenance">In Maintenance</option>
                </select>
              </div>
            </div>
          </div>
        ))}
      </div>

      <NewAssetModal
        isOpen={isNewAssetOpen}
        onClose={() => setIsNewAssetOpen(false)}
      />

      <NewRepairModal
        isOpen={!!reportAssetId}
        onClose={() => setReportAssetId(null)}
        initialAssetId={reportAssetId || undefined}
      />
    </div>
  )
}
