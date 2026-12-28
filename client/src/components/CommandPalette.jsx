import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { fetchPatients } from '../api/client'
import { translateNavLabel, useLanguage } from '../context/LanguageContext'
import { homeCardsForRole, moreNavForRole, primaryNavForRole } from '../utils/roleHome'
import Icon, { Avatar, iconForRoute } from './Icon'

export default function CommandPalette({ role }) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [patients, setPatients] = useState([])
  const inputRef = useRef(null)
  const canSearchPatients = ['admin', 'navigator', 'doctor', 'medical'].includes(role)

  useEffect(() => {
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      } else if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    setPatients([])
    inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    const q = query.trim()
    if (!open || !canSearchPatients || q.length < 2) {
      setPatients([])
      return undefined
    }
    let live = true
    const id = window.setTimeout(() => {
      fetchPatients({ search: q, page: 1, perPage: 5 })
        .then((res) => {
          if (live) setPatients(res?.data?.items || res?.data?.patients || [])
        })
        .catch(() => {
          if (live) setPatients([])
        })
    }, 250)
    return () => {
      live = false
      window.clearTimeout(id)
    }
  }, [open, query, canSearchPatients])

  const pages = useMemo(() => {
    const seen = new Set()
    const list = []
    for (const item of [...primaryNavForRole(role), ...moreNavForRole(role)]) {
      seen.add(item.to)
      list.push({ key: item.to, to: item.to, label: translateNavLabel(item.label, t), raw: item.label })
    }
    for (const card of homeCardsForRole(role)) {
      if (seen.has(card.to)) continue
      seen.add(card.to)
      list.push({ key: card.to, to: card.to, label: card.title, raw: card.title, hint: card.hint })
    }
    return list
  }, [role, t])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matched = q
      ? pages.filter((p) => `${p.label} ${p.raw} ${p.hint || ''}`.toLowerCase().includes(q))
      : pages
    const people = patients.map((p) => ({
      key: `patient-${p.id}`,
      to: `/app/patients/${p.id}`,
      label: p.full_name,
      hint: p.patient_code,
      person: true,
    }))
    return [...people, ...matched]
  }, [pages, patients, query])

  useEffect(() => {
    setActive(0)
  }, [query])

  useEffect(() => {
    if (open) document.querySelector('.cp-cmd-list button.is-active')?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function go(item) {
    if (!item) return
    setOpen(false)
    navigate(item.to)
  }

  function onInputKey(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(results[active])
    }
  }

  const placeholder = canSearchPatients ? 'Search patients or pages…' : 'Search pages…'

  return (
    <>
      <button type="button" className="cp-cmd-trigger" onClick={() => setOpen(true)} aria-label={placeholder}>
        <Icon name="search" size={16} />
        <span className="cp-cmd-trigger-text">{placeholder}</span>
        <kbd>Ctrl K</kbd>
      </button>

      {open ? createPortal(
        <div className="cp-cmd-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="cp-cmd" role="dialog" aria-modal="true" aria-label="Search">
            <div className="cp-cmd-input">
              <Icon name="search" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onInputKey}
                placeholder={placeholder}
                aria-label={placeholder}
              />
              <kbd>Esc</kbd>
            </div>
            <ul className="cp-cmd-list" role="listbox">
              {results.map((item, i) => (
                <li key={item.key} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    className={i === active ? 'is-active' : ''}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(item)}
                  >
                    {item.person ? <Avatar name={item.label} size={26} /> : <Icon name={iconForRoute(item.to)} />}
                    <span className="cp-cmd-label">{item.label}</span>
                    {item.hint ? <span className="cp-cmd-hint">{item.hint}</span> : null}
                  </button>
                </li>
              ))}
              {!results.length ? <li className="cp-cmd-empty">No matches found</li> : null}
            </ul>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  )
}
