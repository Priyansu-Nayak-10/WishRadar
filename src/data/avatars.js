/**
 * 13 Gamer-type avatar definitions with custom themes, colors, and gear accessories.
 * All avatars use the unified helmet/hood silhouette with distinctive glowing visor,
 * background gradient, accent glow, and gamer archetype gear.
 */

export const AVATARS = [
  {
    id: 'casual',
    label: 'Casual',
    tagline: 'Short sessions, good vibes.',
    bg: ['#0f2b38', '#07161f'],
    accent: '#38bdf8',
    visor: '#38bdf8',
    gearType: 'casual',
  },
  {
    id: 'hardcore',
    label: 'Hardcore',
    tagline: 'Hours a week, maximum difficulty.',
    bg: ['#3b1111', '#1a0505'],
    accent: '#ef4444',
    visor: '#f87171',
    gearType: 'hardcore',
  },
  {
    id: 'competitive',
    label: 'Competitive',
    tagline: 'Ranks, brackets, clutch rounds.',
    bg: ['#2e153b', '#13071c'],
    accent: '#a855f7',
    visor: '#c084fc',
    gearType: 'competitive',
  },
  {
    id: 'completionist',
    label: 'Completionist',
    tagline: "100% or it doesn't count.",
    bg: ['#2e2509', '#141002'],
    accent: '#eab308',
    visor: '#facc15',
    gearType: 'completionist',
  },
  {
    id: 'explorer',
    label: 'Explorer',
    tagline: 'Every hidden corner of the map.',
    bg: ['#0d2e24', '#04140f'],
    accent: '#10b981',
    visor: '#34d399',
    gearType: 'explorer',
  },
  {
    id: 'story',
    label: 'Story Seeker',
    tagline: 'Here for the plot and the characters.',
    bg: ['#1d1f3b', '#0a0b1c'],
    accent: '#6366f1',
    visor: '#818cf8',
    gearType: 'story',
  },
  {
    id: 'social',
    label: 'Social',
    tagline: 'Any game is a hangout.',
    bg: ['#331429', '#170512'],
    accent: '#ec4899',
    visor: '#f472b6',
    gearType: 'social',
  },
  {
    id: 'collector',
    label: 'Collector',
    tagline: 'The library keeps growing.',
    bg: ['#182e18', '#091709'],
    accent: '#22c55e',
    visor: '#4ade80',
    gearType: 'collector',
  },
  {
    id: 'speedrunner',
    label: 'Speedrunner',
    tagline: 'Finish it faster.',
    bg: ['#362208', '#1a1002'],
    accent: '#f97316',
    visor: '#fb923c',
    gearType: 'speedrunner',
  },
  {
    id: 'streamer',
    label: 'Streamer',
    tagline: 'Playing for the audience.',
    bg: ['#381128', '#1c0513'],
    accent: '#f43f5e',
    visor: '#fb7185',
    gearType: 'streamer',
  },
  {
    id: 'retro',
    label: 'Retro',
    tagline: 'Classics never get old.',
    bg: ['#132b38', '#05141c'],
    accent: '#06b6d4',
    visor: '#22d3ee',
    gearType: 'retro',
  },
  {
    id: 'builder',
    label: 'Builder',
    tagline: 'Making things is the game.',
    bg: ['#331d0b', '#170c04'],
    accent: '#ea580c',
    visor: '#fb923c',
    gearType: 'builder',
  },
  {
    id: 'dealhunter',
    label: 'Deal Hunter',
    tagline: 'Waits for the sale. Tracks every price.',
    bg: ['#0d2238', '#040d18'],
    accent: '#168cff',
    visor: '#38bdf8',
    gearType: 'dealhunter',
  },
]

export const AVATAR_MAP = Object.fromEntries(AVATARS.map((a) => [a.id, a]))

export function getAvatar(avatarId) {
  return AVATAR_MAP[avatarId] || AVATAR_MAP['dealhunter']
}
