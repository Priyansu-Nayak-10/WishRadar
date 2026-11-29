export const SALE_THEMES = {
  cyber: {
    gradient:
      'radial-gradient(circle at 85% 25%, rgba(22, 140, 255, 0.34), transparent 55%), linear-gradient(135deg, #071226 0%, #0B1B3A 55%, #122952 100%)',
    borderColor: 'rgba(22, 140, 255, 0.5)',
    iconGradient: 'linear-gradient(135deg, #168CFF 0%, #38BDF8 100%)',
    accentHex: '#38BDF8',
  },
  autumn: {
    gradient:
      'radial-gradient(circle at 85% 25%, rgba(251, 146, 60, 0.3), transparent 55%), linear-gradient(135deg, #1A1008 0%, #2C180B 55%, #42220E 100%)',
    borderColor: 'rgba(251, 146, 60, 0.48)',
    iconGradient: 'linear-gradient(135deg, #F97316 0%, #FBBF24 100%)',
    accentHex: '#FB923C',
  },
  winter: {
    gradient:
      'radial-gradient(circle at 85% 25%, rgba(125, 211, 252, 0.28), transparent 55%), linear-gradient(135deg, #071628 0%, #0C2340 55%, #13355E 100%)',
    borderColor: 'rgba(125, 211, 252, 0.45)',
    iconGradient: 'linear-gradient(135deg, #38BDF8 0%, #BAE6FD 100%)',
    accentHex: '#7DD3FC',
  },
  holiday: {
    gradient:
      'radial-gradient(circle at 85% 25%, rgba(239, 68, 68, 0.24), transparent 50%), radial-gradient(circle at 65% 80%, rgba(34, 197, 94, 0.22), transparent 50%), linear-gradient(135deg, #091B14 0%, #10281E 55%, #2B1218 100%)',
    borderColor: 'rgba(134, 239, 74, 0.42)',
    iconGradient: 'linear-gradient(135deg, #22C55E 0%, #EF4444 100%)',
    accentHex: '#86EF4A',
  },
  lunar: {
    gradient:
      'radial-gradient(circle at 85% 25%, rgba(248, 113, 113, 0.34), transparent 55%), linear-gradient(135deg, #1D070C 0%, #340B14 55%, #4F101E 100%)',
    borderColor: 'rgba(248, 113, 113, 0.48)',
    iconGradient: 'linear-gradient(135deg, #EF4444 0%, #FBBF24 100%)',
    accentHex: '#F87171',
  },
  spring: {
    gradient:
      'radial-gradient(circle at 85% 25%, rgba(244, 114, 182, 0.28), transparent 55%), radial-gradient(circle at 65% 85%, rgba(74, 222, 128, 0.2), transparent 50%), linear-gradient(135deg, #190D1C 0%, #26122B 55%, #12281F 100%)',
    borderColor: 'rgba(244, 114, 182, 0.45)',
    iconGradient: 'linear-gradient(135deg, #F472B6 0%, #4ADE80 100%)',
    accentHex: '#F472B6',
  },
}

export function getSaleTheme(theme) {
  return SALE_THEMES[theme] || SALE_THEMES.cyber
}
