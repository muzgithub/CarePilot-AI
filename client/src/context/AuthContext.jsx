import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  forgotPasswordRequest,
  getStoredToken,
  loginRequest,
  logoutRequest,
  meRequest,
  registerPatientRequest,
  resetPasswordRequest,
  SESSION_EXPIRED_EVENT,
  setStoredToken,
} from '../api/client'

const AuthContext = createContext(null)
const USER_KEY = 'carepilot_user'

function readCachedUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeCachedUser(user) {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
    else localStorage.removeItem(USER_KEY)
  } catch {
    /* ignore quota / private mode */
  }
}

export function AuthProvider({ children }) {
  const bootUser = getStoredToken() ? readCachedUser() : null
  const [user, setUser] = useState(bootUser)
  const [loading, setLoading] = useState(!bootUser)

  const refreshUser = useCallback(async () => {
    const token = getStoredToken()
    if (!token) {
      setUser(null)
      writeCachedUser(null)
      setLoading(false)
      return null
    }

    try {
      const res = await meRequest()
      const nextUser = res?.data?.user ?? null
      setUser(nextUser)
      writeCachedUser(nextUser)
      return nextUser
    } catch {
      setStoredToken(null)
      setUser(null)
      writeCachedUser(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshUser()
  }, [refreshUser])

  useEffect(() => {
    function expire() {
      setStoredToken(null)
      setUser(null)
      writeCachedUser(null)
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, expire)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expire)
  }, [])

  const login = useCallback(async (email, password) => {
    const res = await loginRequest(email, password)
    const token = res?.data?.token
    const nextUser = res?.data?.user
    if (!token || !nextUser) {
      throw new Error(res?.message || 'Login failed')
    }
    setStoredToken(token)
    setUser(nextUser)
    writeCachedUser(nextUser)
    return nextUser
  }, [])

  const switchAccount = useCallback(async (email, password) => {
    const res = await loginRequest(email, password)
    const token = res?.data?.token
    const nextUser = res?.data?.user
    if (!token || !nextUser) {
      throw new Error(res?.message || 'Login failed')
    }
    setStoredToken(token)
    setUser(nextUser)
    writeCachedUser(nextUser)
    setLoading(false)
    return nextUser
  }, [])

  const register = useCallback(async (payload) => {
    const res = await registerPatientRequest(payload)
    // New accounts require email verification - do not auto-login
    if (res?.data?.requires_verification) {
      return {
        requires_verification: true,
        email: res.data.email,
        message: res.data.message,
        debug_verify_url: res.data.debug_verify_url,
        patient: res.data.patient,
        user: res.data.user,
      }
    }
    const token = res?.data?.token
    const nextUser = res?.data?.user
    if (token && nextUser) {
      setStoredToken(token)
      setUser(nextUser)
      writeCachedUser(nextUser)
      return { user: nextUser, patient: res?.data?.patient }
    }
    throw new Error(res?.message || 'Registration failed')
  }, [])

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await logoutRequest()
      }
    } catch {
      // still clear local session
    } finally {
      setStoredToken(null)
      setUser(null)
      writeCachedUser(null)
    }
  }, [])

  const forgotPassword = useCallback(async (email) => {
    return forgotPasswordRequest(email)
  }, [])

  const resetPassword = useCallback(async (token, password) => {
    return resetPasswordRequest(token, password)
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      switchAccount,
      register,
      logout,
      forgotPassword,
      resetPassword,
      refreshUser,
    }),
    [user, loading, login, switchAccount, register, logout, forgotPassword, resetPassword, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
