/** URL for a staff photo; the key in the query makes browsers fetch a new one after a change. */
export const photoUrl = (u: { id: string; photoKey: string | null }) =>
  u.photoKey ? `/api/staff-photo/${u.id}?v=${u.photoKey.slice(-12, -4)}` : null;
