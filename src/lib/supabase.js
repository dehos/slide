import { createClient } from '@supabase/supabase-js'

// Kunci publishable (aman di browser). Keamanan ditegakkan oleh RLS dan fungsi database yang sudah ada.
const URL = import.meta.env.VITE_SUPABASE_URL || 'https://lebwxqkbpjqqszzvmnas.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_-ZI4t9ZuLF9LuIee8W_7Fg_EUrgXFat'

export const supabase = createClient(URL, KEY)
