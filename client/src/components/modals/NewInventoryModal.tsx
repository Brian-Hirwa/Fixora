import React, { useState } from 'react'
import { X, PackageSearch, AlertCircle } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { Button } from '../ui/Button'

interface NewInventoryModalProps {
  isOpen: boolean
  onClose: () => void
}

export function NewInventoryModal({ isOpen, onClose }: NewInventoryModalProps) {
  const { createInventoryItem } = useApp()
  const [name, setName] = useState('')
  const [category, setCategory] = useState('Electrical')
  const [quantity, setQuantity] = useState(10)
  const [minThreshold, setMinThreshold] = useState(5)
  const [unit, setUnit] = useState('units')
  const [shelfLocation, setShelfLocation] = useState('Shelf A-01')
  const [unitCost, setUnitCost] = useState(12.5)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please provide an item description.')
      return
    }

    createInventoryItem({
      name: name.trim(),
      category,
      quantity: Number(quantity),
      minThreshold: Number(minThreshold),
      unit,
      shelfLocation,
      unitCost: Number(unitCost),
    })

    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/60 backdrop-blur-xs">
      <div className="relative w-full max-w-lg rounded-2xl bg-white border border-line shadow-2xl p-6 sm:p-8">
        <div className="flex items-center justify-between pb-4 border-b border-line">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <PackageSearch size={20} />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-ink-900">Add Spare Part / Stock</h2>
              <p className="text-xs text-muted">Register a consumable replacement item</p>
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
              Part Name & Specs *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. 3/4-inch PVC Elbow Fitting"
              className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Trade Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 bg-white focus:border-teal-500 focus:outline-none"
              >
                <option value="Electrical">Electrical</option>
                <option value="Plumbing">Plumbing</option>
                <option value="HVAC">HVAC</option>
                <option value="IT / AV">IT / AV</option>
                <option value="Furniture">Furniture</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Storage Bin / Shelf
              </label>
              <input
                type="text"
                required
                value={shelfLocation}
                onChange={(e) => setShelfLocation(e.target.value)}
                placeholder="e.g. Shelf P-04"
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm text-ink-900 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Stock On Hand
              </label>
              <input
                type="number"
                min="0"
                required
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink-900 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Min. Threshold
              </label>
              <input
                type="number"
                min="1"
                required
                value={minThreshold}
                onChange={(e) => setMinThreshold(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink-900 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Unit (e.g. pcs, m)
              </label>
              <input
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="pcs / units"
                className="mt-1.5 w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink-900 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Unit Cost ($ USD)
            </label>
            <input
              type="number"
              step="0.01"
              value={unitCost}
              onChange={(e) => setUnitCost(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-2 text-sm text-ink-900 focus:border-teal-500 focus:outline-none"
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
              Save Inventory Item
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
