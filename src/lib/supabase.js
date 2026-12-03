import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error('Missing Supabase configuration. Check your .env file.')
}

export const supabase = createClient(url, anonKey)

// Community the user is currently working in. Set by AuthProvider, read by
// the data services so every insert lands in the right community.
let activeCommunityId = null

export function setActiveCommunityId(id) {
  activeCommunityId = id
}

export function getActiveCommunityId() {
  if (!activeCommunityId) {
    throw new Error('No community selected.')
  }
  return activeCommunityId
}

// Throw the Supabase error, or return the data.
export function unwrap({ data, error }) {
  if (error) throw error
  return data
}
