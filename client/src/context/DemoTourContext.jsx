import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getStoredToken, setStoredToken } from '../api/client'
import { useAuth } from './AuthContext'
import { DEMO_ACCOUNTS, DEMO_TOURS, listDemoToursForRole } from '../demo/tours'
import { homePathForRole } from '../utils/roleHome'

const DemoTourContext = createContext(null)

export function DemoTourProvider({ children }) {
  const { user, switchAccount, logout, refreshUser } = useAuth()
  const navigate = useNavigate()
  const preDemoSessionRef = useRef(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [tourId, setTourId] = useState(null)
  const [stepIndex, setStepIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const tours = useMemo(() => listDemoToursForRole(user?.role), [user?.role])

  const tour = tourId ? DEMO_TOURS[tourId] : null
  const step = tour?.steps?.[stepIndex] ?? null
  const active = Boolean(tour && step)
  const total = tour?.steps?.length ?? 0

  const canSwitchRoles = !user?.role || user.role === 'admin' || user.role === 'navigator'

  const capturePreDemoSession = useCallback(() => {
    if (preDemoSessionRef.current) return
    preDemoSessionRef.current = {
      token: getStoredToken(),
      path: `${window.location.pathname}${window.location.search}`,
    }
  }, [])

  const restorePreDemoSession = useCallback(async () => {
    const saved = preDemoSessionRef.current
    preDemoSessionRef.current = null
    if (!saved) return

    if (saved.token) {
      setStoredToken(saved.token)
      const restoredUser = await refreshUser()
      const fallback = homePathForRole(restoredUser?.role)
      const dest = saved.path?.startsWith('/app') ? saved.path : fallback
      navigate(dest || fallback, { replace: true })
      return
    }

    await logout()
    navigate('/', { replace: true })
  }, [logout, refreshUser, navigate])

  const ensureRole = useCallback(
    async (asRole) => {
      if (!asRole) return
      // Patient / doctor / medical stay on their own account during their tour.
      if (!canSwitchRoles) return
      const account = DEMO_ACCOUNTS[asRole]
      if (!account) return
      if (user?.email === account.email) return

      setBusy(true)
      try {
        await switchAccount(account.email, account.password)
      } finally {
        setBusy(false)
      }
    },
    [user, switchAccount, canSwitchRoles],
  )

  const applyStep = useCallback(
    async (nextTour, index) => {
      const s = nextTour.steps[index]
      if (!s) return
      setError('')
      try {
        if (s.asRole) {
          await ensureRole(s.asRole)
        }
        if (s.path) {
          navigate(s.path)
        }
      } catch (err) {
        setError(err?.response?.data?.message || err.message || 'Could not switch demo account')
      }
    },
    [ensureRole, navigate],
  )

  const startTour = useCallback(
    async (id) => {
      const allowed = listDemoToursForRole(user?.role)
      if (!allowed.some((t) => t.id === id)) {
        setError('This demo is not available for your role.')
        return
      }
      const nextTour = DEMO_TOURS[id]
      if (!nextTour) return
      capturePreDemoSession()
      setPickerOpen(false)
      setTourId(id)
      setStepIndex(0)
      setError('')
      await applyStep(nextTour, 0)
    },
    [applyStep, user?.role, capturePreDemoSession],
  )

  const openPicker = useCallback(() => {
    setError('')
    const available = listDemoToursForRole(user?.role)
    // One tour only (patient / doctor / medical) → start it right away.
    if (available.length === 1) {
      const only = available[0]
      capturePreDemoSession()
      setPickerOpen(false)
      setTourId(only.id)
      setStepIndex(0)
      void applyStep(only, 0)
      return
    }
    setPickerOpen(true)
  }, [user?.role, applyStep, capturePreDemoSession])

  const closePicker = useCallback(() => setPickerOpen(false), [])

  const stopTour = useCallback(async () => {
    setTourId(null)
    setStepIndex(0)
    setError('')
    setBusy(false)
    setPickerOpen(false)
    await restorePreDemoSession()
  }, [restorePreDemoSession])

  const goToStep = useCallback(
    async (index) => {
      if (!tour) return
      const clamped = Math.max(0, Math.min(index, tour.steps.length - 1))
      setStepIndex(clamped)
      await applyStep(tour, clamped)
    },
    [tour, applyStep],
  )

  const next = useCallback(async () => {
    if (!tour) return
    if (stepIndex >= tour.steps.length - 1) {
      setTourId(null)
      setStepIndex(0)
      setError('')
      setBusy(false)
      setPickerOpen(false)
      await restorePreDemoSession()
      return
    }
    await goToStep(stepIndex + 1)
  }, [tour, stepIndex, restorePreDemoSession, goToStep])

  const back = useCallback(async () => {
    if (!tour || stepIndex <= 0) return
    await goToStep(stepIndex - 1)
  }, [tour, stepIndex, goToStep])

  const value = useMemo(
    () => ({
      pickerOpen,
      openPicker,
      closePicker,
      startTour,
      stopTour,
      next,
      back,
      active,
      busy,
      error,
      tour,
      step,
      stepIndex,
      total,
      isLast: total > 0 && stepIndex >= total - 1,
      tours,
      viewerRole: user?.role || null,
      canSwitchRoles,
    }),
    [
      pickerOpen,
      openPicker,
      closePicker,
      startTour,
      stopTour,
      next,
      back,
      active,
      busy,
      error,
      tour,
      step,
      stepIndex,
      total,
      tours,
      user?.role,
      canSwitchRoles,
    ],
  )

  return <DemoTourContext.Provider value={value}>{children}</DemoTourContext.Provider>
}

export function useDemoTour() {
  const ctx = useContext(DemoTourContext)
  if (!ctx) throw new Error('useDemoTour must be used within DemoTourProvider')
  return ctx
}
