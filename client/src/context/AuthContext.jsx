import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { apiRequest, getStoredToken, setStoredToken } from '../services/api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    const token = getStoredToken()
    if (!token) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      const data = await apiRequest('/api/auth/me')
      setUser(data.user)
    } catch {
      setStoredToken(null)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshUser()
  }, [refreshUser])

  useEffect(() => {
    const handleUnauthorized = () => setUser(null)
    window.addEventListener('vs:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('vs:unauthorized', handleUnauthorized)
  }, [])

  async function login({ email, password }) {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthReset: true,
    })
    setStoredToken(data.token)
    setUser(data.user)
    return data.user
  }

  async function register({ name, email, password }) {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
      skipAuthReset: true,
    })
    setStoredToken(data.token)
    setUser(data.user)
    return data.user
  }

  function logout() {
    setStoredToken(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isCoordinator: user?.role === 'COORDINATOR',
        isVolunteer: user?.role === 'VOLUNTEER',
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
