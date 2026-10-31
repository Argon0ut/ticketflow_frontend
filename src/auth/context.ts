import { createContext, use } from 'react'

import type { Locale, User } from '../api/client'

export interface Auth {
  user: User | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (input: { email: string; password: string; full_name: string; phone?: string; locale: Locale }) => Promise<void>
  logout: () => Promise<void>
  reloadUser: () => Promise<void>
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth() {
  const ctx = use(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
