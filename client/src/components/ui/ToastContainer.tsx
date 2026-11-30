import React from 'react'
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'

export function ToastContainer() {
  const { toasts, removeToast } = useApp()

  if (toasts.length === 0) return null

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-md w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((toast) => {
        let icon = <Info className="text-teal-600 shrink-0" size={18} />
        let borderColor = 'border-teal-200'
        let bgIcon = 'bg-teal-50'

        if (toast.type === 'success') {
          icon = <CheckCircle2 className="text-emerald-600 shrink-0" size={18} />
          borderColor = 'border-emerald-200'
          bgIcon = 'bg-emerald-50'
        } else if (toast.type === 'warning') {
          icon = <AlertTriangle className="text-amber-600 shrink-0" size={18} />
          borderColor = 'border-amber-200'
          bgIcon = 'bg-amber-50'
        } else if (toast.type === 'error') {
          icon = <XCircle className="text-red-600 shrink-0" size={18} />
          borderColor = 'border-red-200'
          bgIcon = 'bg-red-50'
        }

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${borderColor} bg-white p-4 shadow-lg transition-all animate-rise`}
            role="alert"
          >
            <div className={`rounded-lg p-1.5 ${bgIcon}`}>{icon}</div>
            <div className="flex-1 min-w-0 pt-0.5">
              <p className="text-sm font-semibold text-ink-900">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-muted leading-relaxed line-clamp-2">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-muted/60 hover:text-ink-900 transition-colors p-1"
              aria-label="Dismiss toast"
            >
              <X size={15} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
