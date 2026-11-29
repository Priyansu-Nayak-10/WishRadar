import { getAvatar } from '../data/avatars.js'

function renderGear(gearType, accent) {
  switch (gearType) {
    case 'casual':
      // Relaxed over-ear headphones with gentle arc
      return (
        <g stroke={accent} strokeWidth="2.5" fill="none" strokeLinecap="round">
          <path d="M 28 42 C 28 22 72 22 72 42" />
          <rect x="25" y="42" width="6" height="12" rx="3" fill={accent} />
          <rect x="69" y="42" width="6" height="12" rx="3" fill={accent} />
        </g>
      )
    case 'hardcore':
      // Armored spiked shoulders & skull crossplate brow
      return (
        <g stroke={accent} strokeWidth="2" fill="none">
          <path d="M 18 80 L 30 72 L 35 78" strokeWidth="2.5" />
          <path d="M 82 80 L 70 72 L 65 78" strokeWidth="2.5" />
          <polygon points="50,33 46,39 54,39" fill={accent} />
        </g>
      )
    case 'competitive':
      // Pro esports headset with mic boom
      return (
        <g stroke={accent} strokeWidth="2.5" fill="none" strokeLinecap="round">
          <path d="M 27 44 C 27 20 73 20 73 44" />
          <rect x="24" y="44" width="7" height="14" rx="3" fill={accent} />
          <rect x="69" y="44" width="7" height="14" rx="3" fill={accent} />
          <path d="M 28 54 Q 30 68 44 68" strokeWidth="2" />
          <circle cx="46" cy="68" r="2.5" fill={accent} />
        </g>
      )
    case 'completionist':
      // Golden laurel crest / 100% trophy crown
      return (
        <g stroke={accent} strokeWidth="2" fill={accent}>
          <polygon points="50,22 43,30 47,30 40,38 48,38 50,22" />
          <polygon points="50,22 57,30 53,30 60,38 52,38 50,22" />
          <circle cx="50" cy="20" r="2" />
        </g>
      )
    case 'explorer':
      // Compass needle crest + binocular scope
      return (
        <g stroke={accent} strokeWidth="2" fill="none">
          <circle cx="50" cy="26" r="6" />
          <polygon points="50,22 52,26 50,30 48,26" fill={accent} />
          <line x1="28" y1="52" x2="33" y2="52" strokeWidth="2" />
          <line x1="67" y1="52" x2="72" y2="52" strokeWidth="2" />
        </g>
      )
    case 'story':
      // Open grimoire / ancient manuscript bookmark sigil
      return (
        <g stroke={accent} strokeWidth="2" fill="none">
          <path d="M 42 27 C 46 25 50 27 50 27 C 50 27 54 25 58 27 L 58 35 C 54 33 50 35 50 35 C 50 35 46 33 42 35 Z" fill={accent} fillOpacity="0.4" />
          <line x1="50" y1="27" x2="50" y2="35" strokeWidth="1.5" />
        </g>
      )
    case 'social':
      // Dual speech bubble ears / connected chat nods
      return (
        <g stroke={accent} strokeWidth="2" fill="none">
          <rect x="23" y="38" width="9" height="7" rx="2" fill={accent} />
          <polygon points="26,45 26,48 29,45" fill={accent} />
          <rect x="68" y="38" width="9" height="7" rx="2" fill={accent} />
          <polygon points="74,45 74,48 71,45" fill={accent} />
        </g>
      )
    case 'collector':
      // Stacking gems / vault jewel insignia
      return (
        <g stroke={accent} strokeWidth="2" fill={accent}>
          <polygon points="50,23 58,29 50,35 42,29" fillOpacity="0.8" />
          <circle cx="34" cy="74" r="3" fillOpacity="0.6" />
          <circle cx="66" cy="74" r="3" fillOpacity="0.6" />
        </g>
      )
    case 'speedrunner':
      // Chrono timer tick marks + aerodynamic forward fins
      return (
        <g stroke={accent} strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M 22 46 L 14 42" strokeWidth="2.5" />
          <path d="M 22 52 L 12 50" strokeWidth="2.5" />
          <path d="M 24 58 L 16 58" strokeWidth="2.5" />
          <path d="M 78 46 L 86 42" strokeWidth="2.5" />
          <path d="M 78 52 L 88 50" strokeWidth="2.5" />
          <path d="M 76 58 L 84 58" strokeWidth="2.5" />
        </g>
      )
    case 'streamer':
      // Broadcast "ON AIR" signal rings + halo mic
      return (
        <g stroke={accent} strokeWidth="2" fill="none" strokeLinecap="round">
          <circle cx="50" cy="18" r="3" fill={accent} />
          <path d="M 42 16 C 42 12 58 12 58 16" />
          <path d="M 37 13 C 37 6 63 6 63 13" />
        </g>
      )
    case 'retro':
      // 8-bit pixel crown + D-Pad emblem
      return (
        <g fill={accent}>
          <rect x="47" y="24" width="6" height="6" />
          <rect x="41" y="27" width="6" height="6" />
          <rect x="53" y="27" width="6" height="6" />
          <rect x="35" y="30" width="6" height="6" />
          <rect x="59" y="30" width="6" height="6" />
        </g>
      )
    case 'builder':
      // Industrial hexagon bolt studs & builder crest
      return (
        <g stroke={accent} strokeWidth="2" fill="none">
          <polygon points="50,22 57,26 57,34 50,38 43,34 43,26" fill={accent} fillOpacity="0.4" />
          <line x1="28" y1="46" x2="33" y2="46" strokeWidth="2.5" />
          <line x1="67" y1="46" x2="72" y2="46" strokeWidth="2.5" />
        </g>
      )
    case 'dealhunter':
    default:
      // WishRadar crosshair radar sweep & deal tag
      return (
        <g stroke={accent} strokeWidth="2" fill="none">
          <circle cx="50" cy="27" r="7" strokeWidth="1.5" />
          <line x1="50" y1="18" x2="50" y2="36" strokeWidth="1.5" />
          <line x1="41" y1="27" x2="59" y2="27" strokeWidth="1.5" />
          <circle cx="50" cy="27" r="2" fill={accent} />
        </g>
      )
  }
}

export default function Avatar({
  avatarId = 'dealhunter',
  size = 40,
  className = '',
  style = {},
  alt = '',
}) {
  const avatar = getAvatar(avatarId)
  const gradId = `avatar-bg-${avatar.id}`
  const visorGradId = `avatar-visor-${avatar.id}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      style={{
        display: 'inline-block',
        verticalAlign: 'middle',
        borderRadius: '50%',
        flexShrink: 0,
        ...style,
      }}
      role="img"
      aria-label={alt || `${avatar.label} avatar`}
    >
      <defs>
        <radialGradient id={gradId} cx="50%" cy="30%" r="70%">
          <stop offset="0%" stopColor={avatar.bg[0]} />
          <stop offset="100%" stopColor={avatar.bg[1]} />
        </radialGradient>
        <linearGradient id={visorGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={avatar.visor} stopOpacity="0.75" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor={avatar.visor} stopOpacity="0.75" />
        </linearGradient>
        <filter id={`glow-${avatar.id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Background circle */}
      <circle cx="50" cy="50" r="49" fill={`url(#${gradId})`} stroke={avatar.accent} strokeWidth="1.5" strokeOpacity="0.35" />

      {/* Atmospheric ambient glow */}
      <circle cx="50" cy="52" r="32" fill={avatar.accent} fillOpacity="0.12" filter={`url(#glow-${avatar.id})`} />

      {/* Torso / Shoulders base */}
      <path
        d="M 16 96 C 18 78 32 70 50 70 C 68 70 82 78 84 96 Z"
        fill="#0b1320"
        stroke="#1a2538"
        strokeWidth="1.5"
      />
      <path
        d="M 28 96 C 30 82 38 76 50 76 C 62 76 70 82 72 96 Z"
        fill="#121e33"
      />

      {/* Neck collar */}
      <path d="M 40 72 L 60 72 L 56 65 L 44 65 Z" fill="#0d1829" />

      {/* Helmet silhouette */}
      <path
        d="M 29 48 C 29 30 38 24 50 24 C 62 24 71 30 71 48 C 71 63 63 68 50 68 C 37 68 29 63 29 48 Z"
        fill="#0d1829"
        stroke="#1d2d46"
        strokeWidth="1.8"
      />

      {/* Helmet side ear panels */}
      <path d="M 27 44 C 27 38 30 36 30 52 C 30 58 27 54 27 44 Z" fill="#18273f" />
      <path d="M 73 44 C 73 38 70 36 70 52 C 70 58 73 54 73 44 Z" fill="#18273f" />

      {/* Visor cut and glow */}
      <path
        d="M 33 46 C 33 42 41 40 50 40 C 59 40 67 42 67 46 C 67 52 59 55 50 55 C 41 55 33 52 33 46 Z"
        fill={`url(#${visorGradId})`}
        filter={`url(#glow-${avatar.id})`}
      />

      {/* Visor center highlight sweep */}
      <path
        d="M 36 46 C 40 43 45 42 50 42 C 55 42 60 43 64 46"
        stroke="#ffffff"
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
        opacity="0.8"
      />

      {/* Gamer-type signature accessory/gear */}
      {renderGear(avatar.gearType, avatar.accent)}
    </svg>
  )
}
