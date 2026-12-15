import { createClient } from '@supabase/supabase-js'

// Kunci publishable (aman di browser). Keamanan ditegakkan oleh RLS dan fungsi database yang sudah ada.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://lebwxqkbpjqqszzvmnas.supabase.co'
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_-ZI4t9ZuLF9LuIee8W_7Fg_EUrgXFat'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)
