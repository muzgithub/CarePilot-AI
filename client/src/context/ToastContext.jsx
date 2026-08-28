import { createContext, useCallback, useContext, useMemo, useState } from 'react'

const ToastContext = createContext(null)

let toastSeq = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const pushToast = useCallback(
    (toast) => {
      const id = ++toastSeq
      const item = {
        id,
        title: toast.title || 'Notification',
        body: toast.body || '',
        variant: toast.variant || 'info',
        channel: toast.channel || 'toast',
      }
      setToasts((prev) => [...prev, item].slice(-4))
      window.setTimeout(() => dismiss(id), toast.durationMs ?? 4500)
      return id
    },
    [dismiss],
  )

  const value = useMemo(() => ({ pushToast, dismiss }), [pushToast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(100%-2rem,22rem)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-lg backdrop-blur ${
              t.variant === 'error'
                ? 'cp-toast cp-toast-error'
                : t.variant === 'success'
                  ? 'cp-toast cp-toast-success'
                  : 'cp-toast'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{t.title}</p>
                {t.body && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
                    {t.body}
                  </p>
                )}
                <p
                  className="mt-1 text-[10px] uppercase tracking-wide"
                  style={{ color: 'var(--cp-faint)' }}
                >
                  {t.channel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="text-xs"
                style={{ color: 'var(--cp-faint)' }}
                aria-label="Dismiss notification"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider')
  }
  return ctx
}
