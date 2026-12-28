import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { fetchAssistantHints, sendAssistantChat } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import Icon from './Icon'

const DISCLAIMER =
  'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'

const PUBLIC_HINTS = {
  en: [
    'What departments and services do you offer?',
    'Which doctors are available and what are their fees?',
    'How do I book a visit?',
    'What are your OPD hours and address?',
    'What is the emergency number?',
  ],
  hi: ['आप कौन से विभाग और सेवाएं देते हैं?', 'कौन से डॉक्टर उपलब्ध हैं?', 'मैं अपॉइंटमेंट कैसे बुक करूं?', 'ओपीडी का समय और पता क्या है?'],
  ta: ['என்ன துறைகள் மற்றும் சேவைகள் உள்ளன?', 'எந்த மருத்துவர்கள் உள்ளனர்?', 'சந்திப்பை எப்படி முன்பதிவு செய்வது?', 'OPD நேரம் மற்றும் முகவரி என்ன?'],
}

const PUBLIC_TEXT = {
  en: { blurb: 'Ask about our hospital, departments, doctors, fees, timings, and how to book a visit.', placeholder: 'Ask about the hospital...' },
  hi: { blurb: 'अस्पताल, विभाग, डॉक्टर, फीस, समय और बुकिंग के बारे में पूछें।', placeholder: 'अस्पताल के बारे में पूछें...' },
  ta: { blurb: 'மருத்துவமனை, துறைகள், மருத்துவர்கள், கட்டணம், நேரம் மற்றும் முன்பதிவு பற்றி கேளுங்கள்.', placeholder: 'மருத்துவமனை பற்றி கேளுங்கள்...' },
}

function roleBlurb(role) {
  if (role === 'admin' || role === 'navigator') {
    return 'Ask about anything in CarePilot: patients, doctors, visits, payments, prescriptions, pharmacy, labs, reminders, enquiries, and analytics.'
  }
  if (role === 'doctor') {
    return 'Ask about your patients, visits, prescriptions, payments, lab reports, referrals, reminders, and medicine stock.'
  }
  if (role === 'patient') {
    return 'Ask about your visits, prescriptions, payments, lab reports, reminders, medicine orders, doctors, and care journey.'
  }
  if (role === 'medical') {
    return 'Ask about prescriptions, stock, pharmacy orders, stock requests, payments, patients, and reminders.'
  }
  return 'Ask CarePilot about your care data.'
}

const ROUTE_RE = /(?<![\w/])(\/app\/[a-z-]+(?:\/[a-z0-9-]+)?|\/(?:book|doctors|services|contact|about|register|login)\b)/

function InlineText({ text, allowApp }) {
  return String(text)
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return <strong key={i}>{part.slice(2, -2)}</strong>
      }
      return part.split(ROUTE_RE).map((chunk, j) =>
        j % 2 === 1 && (allowApp || !chunk.startsWith('/app/')) ? (
          <Link key={`${i}-${j}`} to={chunk} className="cp-assistant-link">
            {chunk}
          </Link>
        ) : (
          chunk
        ),
      )
    })
}

function ReplyText({ content, allowApp }) {
  const blocks = []
  for (const raw of String(content).split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const bullet = line.match(/^([-*•]|\d+[.)])\s+(.*)$/)
    if (bullet) {
      const item = /\d/.test(bullet[1]) ? line : bullet[2]
      const last = blocks[blocks.length - 1]
      if (last?.type === 'list') last.items.push(item)
      else blocks.push({ type: 'list', items: [item] })
    } else {
      blocks.push({ type: 'p', text: line.replace(/^#{1,4}\s+/, '') })
    }
  }
  return (
    <div className="cp-assistant-reply">
      {blocks.map((b, i) =>
        b.type === 'list' ? (
          <ul key={i} className="cp-assistant-results">
            {b.items.map((item, j) => (
              <li key={j}>
                <InlineText text={item} allowApp={allowApp} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            <InlineText text={b.text} allowApp={allowApp} />
          </p>
        ),
      )}
    </div>
  )
}

export default function FloatingAssistantChat({ allowGuest = false }) {
  const { user, isAuthenticated } = useAuth()
  const { t, lang } = useLanguage()
  const location = useLocation()
  const signedIn = Boolean(isAuthenticated && user)
  const isGuest = allowGuest && !signedIn
  const publicText = PUBLIC_TEXT[lang] || PUBLIC_TEXT.en
  const identity = signedIn ? user.id || user.email : 'guest'
  const [open, setOpen] = useState(false)
  const [hints, setHints] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [messages, setMessages] = useState([])
  const bottomRef = useRef(null)
  const identityRef = useRef(identity)

  useEffect(() => {
    if (identityRef.current === identity) return
    identityRef.current = identity
    setMessages([])
    setHints([])
    setError('')
  }, [identity])

  useEffect(() => {
    if (isGuest) {
      setHints(PUBLIC_HINTS[lang] || PUBLIC_HINTS.en)
      return undefined
    }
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
  }, [open, isGuest, lang, isAuthenticated, user?.role, location.pathname])

  useEffect(() => {
    if (open) {
      const body = bottomRef.current?.parentElement
      body?.scrollTo({ top: body.scrollHeight, behavior: 'smooth' })
    }
  }, [messages, open, busy])

  if (!signedIn && !isGuest) return null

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
        { pathname: location.pathname, lang, isPublic: isGuest },
      )
      if (identityRef.current !== identity) return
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
      if (identityRef.current !== identity) return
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
            <span className="cp-assistant-avatar" aria-hidden="true">
              <Icon name="spark" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="cp-assistant-kicker">CarePilot AI</p>
              <h2>Assistant</h2>
              <p className="cp-assistant-sub">{isGuest ? publicText.blurb : roleBlurb(user.role)}</p>
            </div>
            <button
              type="button"
              className="cp-assistant-x"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
            >
              <Icon name="close" size={16} />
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
                {m.role === 'assistant' ? <ReplyText content={m.content} allowApp={signedIn} /> : <p>{m.content}</p>}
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
              placeholder={isGuest ? publicText.placeholder : 'Ask about your allowed care data...'}
              disabled={busy}
              maxLength={isGuest ? 800 : 2000}
            />
            <button type="submit" disabled={busy || !input.trim()} aria-label="Send" title="Send">
              <Icon name="send" size={17} />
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
            <Icon name="close" size={16} />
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
