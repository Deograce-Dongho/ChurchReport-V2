import { getActiveCommunityId, supabase, unwrap } from './supabase'

// All saved services of the active community, newest first.
export async function listServices() {
  return unwrap(
    await supabase
      .from('services')
      .select('*')
      .eq('community_id', getActiveCommunityId())
      .order('service_date', { ascending: false })
  )
}
