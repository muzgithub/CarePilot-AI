import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { fetchAssistantHints, sendAssistantChat } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

const DISCLAIMER =
  'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'

function roleBlurb(role) {
  if (role === 'admin' || role === 'navigator') {
    return 'Ask about today board, pending fees, low stock, visits queue, lab vs Rx upload, referrals, care reports, payments, and stock.'
  }
  if (role === 'doctor') {
    return 'Ask about assigned patients - symptoms, visits, Complete→Rx, suggest another doctor, prescription scan, prior-lab ACL, and stock.'
  }
  if (role === 'patient') {
    return 'Ask about your journey (Booked→Visit→Rx→Paid), visits, reschedule, prescriptions, invoice PDF, lab uploads, and symptom-grouped care report.'
  }
  if (role === 'medical') {
    return 'Ask about prescriptions by patient/Rx and medicine stock quantities.'
  }
  return 'Ask CarePilot about your care data.'
}

export default function FloatingAssistantChat() {
  const { user, isAuthenticated } = useAuth()
  const { t } = useLanguage()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [hints, setHints] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [messages, setMessages] = useState([])
  const bottomRef = useRef(null)

  useEffect(() => {
    if (!open || !isAuthenticated || !user?.role) return
    let active = true
    fetchAssistantHints(location.pathname)
      .then((res) => {
        if (active) setHints(res?.data?.hints || [])
      })
      .catch(() => {
        if (active) setHints([])
      })
    return () => {
      active = false
    }
  }, [open, isAuthenticated, user?.role, location.pathname])

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, open, busy])

  if (!isAuthenticated || !user) return null

  async function send(text) {
    const message = String(text || '').trim()
    if (!message || busy) return
    setError('')
    setInput('')
    const nextHistory = [...messages, { role: 'user', content: message }]
    setMessages(nextHistory)
    setBusy(true)
    try {
      const res = await sendAssistantChat(
        message,
        messages.filter((m) => m.source !== 'error').map((m) => ({ role: m.role, content: m.content })),
      )
      const reply = res?.data?.reply || 'No reply received.'
      const source = res?.data?.source || 'rules'
      const geminiError = res?.data?.gemini_error || null
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: reply,
          source,
          geminiError,
        },
      ])
    } catch (err) {
      const msg =
        err?.code === 'ECONNABORTED'
          ? 'The assistant took too long to reply. Please try again.'
          : err?.response?.data?.message || err.message || 'Assistant failed'
      setError(msg)
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `${msg} ${DISCLAIMER}`,
          source: 'error',
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    void send(input)
  }

  return (
    <div className="cp-assistant" aria-live="polite">
      {open && (
        <section className="cp-assistant-panel" role="dialog" aria-label="CarePilot assistant">
          <header className="cp-assistant-head">
            <div>
              <p className="cp-assistant-kicker">CarePilot AI</p>
              <h2>Assistant</h2>
              <p className="cp-assistant-sub">{roleBlurb(user.role)}</p>
            </div>
            <button
              type="button"
              className="cp-assistant-x"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
            >
              ✕
            </button>
          </header>

          <div className="cp-assistant-body">
            {messages.length === 0 && (
              <div className="cp-assistant-empty">
                <p>Try a quick question:</p>
                <div className="cp-assistant-hints">
                  {hints.map((h) => (
                    <button key={h} type="button" onClick={() => void send(h)}>
                      {h}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, idx) => (
              <div
                key={`${m.role}-${idx}`}
                className={`cp-assistant-bubble is-${m.role}`}
              >
                <p>{m.content}</p>
                {m.role === 'assistant' && m.source && m.source !== 'error' && (
                  <span className="cp-assistant-meta">
                    source: {m.source}
                    {m.source === 'rules' && m.geminiError
                      ? ' · Gemini quota/unavailable - live DB fallback'
                      : ''}
                  </span>
                )}
              </div>
            ))}
            {busy && <p className="cp-assistant-typing">Thinking...</p>}
            {error && <p className="cp-assistant-error">{error}</p>}
            <div ref={bottomRef} />
          </div>

          <form className="cp-assistant-form" onSubmit={handleSubmit}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your allowed care data..."
              disabled={busy}
              maxLength={2000}
            />
            <button type="submit" disabled={busy || !input.trim()}>
              Send
            </button>
          </form>
          <p className="cp-assistant-disclaimer">{DISCLAIMER}</p>
        </section>
      )}

      <button
        type="button"
        className={`cp-assistant-fab${open ? ' is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Close CarePilot assistant' : 'Open CarePilot assistant'}
      >
        {open ? (
          <>
            <span aria-hidden="true">✕</span>
            <span>{t('close')}</span>
          </>
        ) : (
          <>
            <span className="cp-assistant-fab-icon" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <span>{t('askAi')}</span>
          </>
        )}
      </button>
    </div>
  )
}
