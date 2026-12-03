import { getActiveCommunityId, supabase, unwrap } from './supabase'

// Check whether an email address has a valid format
function validateEmail(email) {
  if (!email) return

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  if (!emailPattern.test(email)) {
    throw new Error('Please enter a valid email address.')
  }
}

// Load all members and visitors of the active community
export async function getMembers() {
  return unwrap(
    await supabase
      .from('members')
      .select('*')
      .eq('community_id', getActiveCommunityId())
      .order('created_at', { ascending: true })
  )
}

// Create a member or visitor
export async function createMember({
  name = '',
  email = '',
  phone = '',
  person_type = 'member',
}) {
  const cleanName = String(name ?? '').trim()
  const cleanEmail = String(email ?? '').trim()
  const cleanPhone = String(phone ?? '').trim()

  if (!cleanName) {
    throw new Error('Please enter a name.')
  }

  // Validate the email only when one is provided
  validateEmail(cleanEmail)

  const data = {
    community_id: getActiveCommunityId(),
    name: cleanName,
    phone: cleanPhone,
    person_type: person_type || 'member',
    status: 'active',
  }

  // Store no email rather than an empty string
  if (cleanEmail) {
    data.email = cleanEmail
  }

  return unwrap(await supabase.from('members').insert(data).select().single())
}

// Update a member
export async function updateMember(rowId, data) {
  const cleanData = { ...data }

  if ('name' in cleanData) {
    cleanData.name = String(cleanData.name ?? '').trim()

    if (!cleanData.name) {
      throw new Error('The name cannot be empty.')
    }
  }

  if ('email' in cleanData) {
    const cleanEmail = String(cleanData.email ?? '').trim()

    validateEmail(cleanEmail)

    // null clears the stored email; leaving the key out would keep the old one
    cleanData.email = cleanEmail || null
  }

  if ('phone' in cleanData) {
    cleanData.phone = String(cleanData.phone ?? '').trim()
  }

  return unwrap(
    await supabase.from('members').update(cleanData).eq('id', rowId).select().single()
  )
}

// Delete a member
export async function deleteMember(rowId) {
  unwrap(await supabase.from('members').delete().eq('id', rowId))
}