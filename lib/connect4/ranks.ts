export const TIERS = [
  { name: 'Iron', min: 0 },
  { name: 'Bronze', min: 300 },
  { name: 'Silver', min: 600 },
  { name: 'Gold', min: 900 },
  { name: 'Platinum', min: 1200 },
  { name: 'Diamond', min: 1500 },
  { name: 'Master', min: 1800 },
  { name: 'Legend', min: 2200 },
] as const

export type TierName = (typeof TIERS)[number]['name']

export const DIVISION_SIZE = 100
export const TIER_SPAN = 300
export const LEGEND_CEILING = 2600

const DIVISIONS = ['III', 'II', 'I'] as const

export interface RankInfo {
  rp: number
  tier: TierName
  tierIndex: number
  division: (typeof DIVISIONS)[number] | null
  /** e.g. "Gold III" or "Legend" */
  label: string
  /** RP value of the next step up the ladder. */
  nextAt: number
  /** RP still needed for the next step. */
  toNext: number
  /** 0–100 progress toward the next step. */
  progress: number
  isMax: boolean
  /** What the next step is called, e.g. "Gold II" or "Platinum". */
  nextLabel: string
}

export function getRank(rp: number): RankInfo {
  const safe = Math.max(0, Math.floor(Number.isFinite(rp) ? rp : 0))

  let tierIndex = 0
  for (let index = 0; index < TIERS.length; index += 1) {
    if (safe >= TIERS[index].min) tierIndex = index
  }

  const tier = TIERS[tierIndex]
  const nextTier = TIERS[tierIndex + 1]

  if (tier.name === 'Legend') {
    const nextAt = LEGEND_CEILING
    const progress = Math.min(100, Math.max(0, ((safe - tier.min) / (nextAt - tier.min)) * 100))
    return {
      rp: safe,
      tier: tier.name,
      tierIndex,
      division: null,
      label: 'Legend',
      nextAt,
      toNext: Math.max(0, nextAt - safe),
      progress,
      isMax: true,
      nextLabel: 'Legend apex',
    }
  }

  const offset = safe - tier.min
  const divisionIndex = Math.min(2, Math.floor(offset / DIVISION_SIZE))
  const division = DIVISIONS[divisionIndex]
  const nextAt = divisionIndex === 2 ? (nextTier?.min ?? tier.min + TIER_SPAN) : tier.min + (divisionIndex + 1) * DIVISION_SIZE
  const nextLabel = divisionIndex === 2 ? (nextTier?.name ?? 'Legend') : `${tier.name} ${DIVISIONS[divisionIndex + 1]}`
  const progress = Math.min(100, Math.max(0, ((safe - (tier.min + divisionIndex * DIVISION_SIZE)) / DIVISION_SIZE) * 100))

  return {
    rp: safe,
    tier: tier.name,
    tierIndex,
    division,
    label: `${tier.name} ${division}`,
    nextAt,
    toNext: Math.max(0, nextAt - safe),
    progress,
    isMax: false,
    nextLabel,
  }
}

/** Starting RP (1000) lands in Gold II. */
export const STARTING_RANK = getRank(1000)
