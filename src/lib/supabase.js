import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

export const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey)

export const supabase = hasSupabaseConfig
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null

export function getAuthRedirectUrl() {
  if (typeof window === 'undefined') return '/account'
  return `${window.location.origin}/account`
}

export function getPasswordResetRedirectUrl() {
  if (typeof window === 'undefined') return '/reset-password'
  return `${window.location.origin}/reset-password`
}
