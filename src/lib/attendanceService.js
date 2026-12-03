import { getActiveCommunityId, supabase, unwrap } from './supabase'
import { KEY_POINTS_MAX } from './constants'

// Start (inclusive) and end (exclusive) of the selected local day.
function dayRange(serviceDate) {
  const start = new Date(`${serviceDate}T00:00:00`)
  const end = new Date(`${serviceDate}T00:00:00`)
  end.setDate(end.getDate() + 1)
  return { start, end }
}

// Find the Sunday service of the selected date in the active community,
// or return null.
export async function getServiceByDate(serviceDate) {
  const { start, end } = dayRange(serviceDate)

  const rows = unwrap(
    await supabase
      .from('services')
      .select('*')
      .eq('community_id', getActiveCommunityId())
      .eq('kind', 'sunday')
      .gte('service_date', start.toISOString())
      .lt('service_date', end.toISOString())
      .limit(1)
  )

  return rows[0] ?? null
}

// Find an existing service for the selected date,
// or create it if it does not exist. Returns the service id.
export async function getOrCreateService({
  serviceDate,
  preacherName,
  sermonTitle,
  keyPoints,
}) {
  if (!serviceDate || !preacherName?.trim() || !sermonTitle?.trim()) {
    throw new Error(
      'Please provide the service date, preacher name and sermon title.'
    )
  }

  const trimmedKeyPoints = (keyPoints ?? '').trim()

  if (trimmedKeyPoints.length > KEY_POINTS_MAX) {
    throw new Error(`Key Points must not exceed ${KEY_POINTS_MAX} characters.`)
  }

  const existingService = await getServiceByDate(serviceDate)

  const serviceData = {
    service_date: new Date(`${serviceDate}T12:00:00`).toISOString(),
    preacher_name: preacherName.trim(),
    sermon_title: sermonTitle.trim(),
    sermon_key_points: trimmedKeyPoints,
  }

  if (existingService) {
    unwrap(
      await supabase.from('services').update(serviceData).eq('id', existingService.id)
    )
    return existingService.id
  }

  const { data: auth } = await supabase.auth.getUser()

  const created = unwrap(
    await supabase
      .from('services')
      .insert({
        ...serviceData,
        community_id: getActiveCommunityId(),
        kind: 'sunday',
        created_by: auth.user?.id ?? null,
      })
      .select('id')
      .single()
  )

  return created.id
}

// All attendance records of one service, as
// [{ rowId, memberId, presenceType }].
export async function getAttendanceForService(serviceId) {
  const rows = unwrap(
    await supabase
      .from('attendance')
      .select('id, member_id, presence_type')
      .eq('service_id', serviceId)
  )

  return rows.map((row) => ({
    rowId: row.id,
    memberId: row.member_id,
    presenceType: row.presence_type,
  }))
}

// Create the attendance record, or update its type if it already exists.
// Returns { status: 'created' | 'updated' | 'unchanged', row }
export async function saveAttendance({ serviceId, memberId, presenceType }) {
  if (!serviceId || !memberId) {
    throw new Error('A service and a member must be selected.')
  }

  if (!['In person', 'Online'].includes(presenceType)) {
    throw new Error('Invalid attendance type.')
  }

  const existing = unwrap(
    await supabase
      .from('attendance')
      .select('*')
      .eq('service_id', serviceId)
      .eq('member_id', memberId)
      .maybeSingle()
  )

  if (existing?.presence_type === presenceType) {
    return { status: 'unchanged', row: existing }
  }

  // upsert on the (service_id, member_id) unique key also covers two
  // simultaneous saves of the same person.
  const row = unwrap(
    await supabase
      .from('attendance')
      .upsert(
        {
          community_id: getActiveCommunityId(),
          service_id: serviceId,
          member_id: memberId,
          presence_type: presenceType,
        },
        { onConflict: 'service_id,member_id' }
      )
      .select()
      .single()
  )

  return { status: existing ? 'updated' : 'created', row }
}

// Delete the attendance records of this service whose member
// is no longer ticked. Returns { removed, failed } (counts).
export async function removeUncheckedAttendance(serviceId, keepMemberIds) {
  const keep = new Set(keepMemberIds)
  const records = await getAttendanceForService(serviceId)
  const toDelete = records
    .filter((record) => !keep.has(record.memberId))
    .map((record) => record.rowId)

  if (toDelete.length === 0) return { removed: 0, failed: 0 }

  const { error } = await supabase.from('attendance').delete().in('id', toDelete)

  if (error) {
    console.error('Could not remove attendance records:', error)
    return { removed: 0, failed: toDelete.length }
  }

  return { removed: toDelete.length, failed: 0 }
}
