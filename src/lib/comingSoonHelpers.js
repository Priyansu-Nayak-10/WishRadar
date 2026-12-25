export function formatReleaseChip(
  item = {},
  currentYear = new Date().getFullYear(),
  now = Date.now()
) {
  if (item.type === 'giveaway') {
    const startMs = item.startDate ? Date.parse(item.startDate) : NaN
    if (Number.isFinite(startMs) && startMs > now) {
      const d = new Date(startMs)
      const sameYear = d.getFullYear() === currentYear
      const shortDate = new Intl.DateTimeFormat('en-IN', {
        month: 'short',
        day: 'numeric',
        year: sameYear ? undefined : 'numeric',
      }).format(d)
      const fullDate = new Intl.DateTimeFormat('en-IN', {
        month: 'long',
        day: 'numeric',
        year: sameYear ? undefined : 'numeric',
      }).format(d)
      return {
        kind: 'free',
        label: `Starts ${shortDate}`,
        title: `Free giveaway starts ${fullDate}`,
        ariaLabel: `Free giveaway starts ${fullDate}`,
        showCalendar: false,
      }
    }
    return {
      kind: 'free',
      label: 'Free soon',
      title: 'Free giveaway starting soon',
      ariaLabel: 'Free giveaway starting soon',
      showCalendar: false,
    }
  }
  if (item.tba || !item.released) {
    return {
      kind: 'tba',
      label: 'TBA',
      title: 'Release date TBA',
      ariaLabel: 'Release date TBA',
      showCalendar: false,
    }
  }
  const d = new Date(`${item.released}T00:00:00`)
  if (Number.isNaN(d.getTime())) {
    return {
      kind: 'tba',
      label: 'TBA',
      title: 'Release date TBA',
      ariaLabel: 'Release date TBA',
      showCalendar: false,
    }
  }
  const sameYear = d.getFullYear() === currentYear
  const shortDate = new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  }).format(d)
  const fullDate = new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  }).format(d)
  return {
    kind: 'release',
    label: shortDate,
    title: `Releases ${fullDate}`,
    ariaLabel: `Releases ${fullDate}`,
    showCalendar: true,
  }
}
