import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import { api, ApiError, hasSession, onSessionChange, setTokens, type User } from '../api/client'
import { AuthContext, type Auth } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(hasSession)

  const reloadUser = useCallback(async () => {
    setUser(await api.me())
  }, [])

  // Restore the signed-in user once on load.
  useEffect(() => {
    if (!hasSession()) return
    api
      .me()
      .then(setUser, (e: unknown) => {
        // Keep the session through network errors; drop it when rejected.
        if (e instanceof ApiError && e.status === 401) setTokens(null)
      })
      .finally(() => setIsLoading(false))
  }, [])

  // The client clears tokens when a refresh fails: reflect that here.
  useEffect(
    () =>
      onSessionChange(() => {
        if (!hasSession()) setUser(null)
      }),
    [],
  )

  const value = useMemo<Auth>(() => {
    const login = async (email: string, password: string) => {
      const session = await api.login(email, password)
      setTokens({ access_token: session.access_token, refresh_token: session.refresh_token })
      setUser(session.user)
    }
    return {
      user,
      isLoading,
      login,
      // Registration returns the user only; sign in right away so the
      // attendee can get tickets before confirming the email.
      register: async (input) => {
        await api.register({ ...input, phone: input.phone || null })
        await login(input.email, input.password)
      },
      logout: async () => {
        await api.logout().catch(() => {})
        setTokens(null)
        setUser(null)
      },
      reloadUser,
    }
  }, [user, isLoading, reloadUser])

  return <AuthContext value={value}>{children}</AuthContext>
}
