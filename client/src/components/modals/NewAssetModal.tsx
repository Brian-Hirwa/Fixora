import React, { useState } from 'react'
import { X, Boxes, AlertCircle } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { Button } from '../ui/Button'

interface NewAssetModalProps {
  isOpen: boolean
  onClose: () => void
}

export function NewAssetModal({ isOpen, onClose }: NewAssetModalProps) {
  const { createAsset } = useApp()
  const [name, setName] = useState('')
  const [category, setCategory] = useState('IT / AV')
  const [building, setBuilding] = useState('Block B')
  const [room, setRoom] = useState('Room 201')
  const [serialNumber, setSerialNumber] = useState('')
  const [status, setStatus] = useState<'Operational' | 'Needs Repair' | 'In Maintenance'>('Operational')
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please provide an asset description or equipment name.')
      return
    }

    const today = new Date().toISOString().split('T')[0]
    const warrantyDate = new Date(Date.now() + 3 * 365 * 24 * 3600 * 1000).toISOString().split('T')[0]

    createAsset({
      name: name.trim(),
      category,
      location: `${building} · ${room}`,
      building,
      room,
      status,
      serialNumber: serialNumber.trim() || `SN-${Math.floor(100000 + Math.random() * 900000)}`,
      purchaseDate: today,
      warrantyExpiry: warrantyDate,
      lastServiced: today,
    })

    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/60 backdrop-blur-xs">
      <div className="relative w-full max-w-lg rounded-2xl bg-white border border-line shadow-2xl p-6 sm:p-8">
        <div className="flex items-center justify-between pb-4 border-b border-line">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Boxes size={20} />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-ink-900">Register School Asset</h2>
              <p className="text-xs text-muted">Add physical equipment to school asset register</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-porcelain-200 hover:text-ink-900 transition-colors"
          >
            <X size={19} />
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 border border-red-200">
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Asset Name & Model *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dell OptiPlex 7090 Desktop PC"
              className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-muted/60 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 bg-white focus:border-teal-500 focus:outline-none"
              >
                <option value="IT / AV">IT / AV</option>
                <option value="Electrical">Electrical</option>
                <option value="HVAC">HVAC & Climate</option>
                <option value="Plumbing">Plumbing</option>
                <option value="Furniture">Furniture</option>
                <option value="Lab Equipment">Lab Equipment</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Initial Condition
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 bg-white focus:border-teal-500 focus:outline-none"
              >
                <option value="Operational">Operational</option>
                <option value="Needs Repair">Needs Repair</option>
                <option value="In Maintenance">In Maintenance</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Building
              </label>
              <input
                type="text"
                required
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                placeholder="e.g. Block B"
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Room / Area
              </label>
              <input
                type="text"
                required
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="e.g. Room 201"
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Serial / Manufacturer Number
            </label>
            <input
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="e.g. SN-DELL-889102 (or leave empty to auto-generate)"
              className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-muted/60 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-ink-700 hover:bg-porcelain-200 transition-colors"
            >
              Cancel
            </button>
            <Button type="submit" variant="primary">
              Register Asset
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
