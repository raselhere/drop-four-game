import { Crown, Gem, Medal, Shield, Sparkles, Star, Swords, Trophy } from 'lucide-react'

import { TIERS, getRank } from '@/lib/connect4/ranks'
import { cn } from '@/lib/utils'

const TIER_ICONS = [Shield, Swords, Medal, Star, Sparkles, Gem, Crown, Trophy]

const ICON_SIZES = {
  xs: 'size-3.5',
  sm: 'size-4',
  md: 'size-[1.1rem]',
  lg: 'size-6',
  xl: 'size-8',
} as const

const TEXT_SIZES = {
  xs: 'text-[11px] gap-1',
  sm: 'text-xs gap-1',
  md: 'text-sm gap-1.5',
  lg: 'text-base gap-1.5',
  xl: 'text-lg gap-2',
} as const

function tierClass(tier: string) {
  return `tier-${tier.toLowerCase()}`
}

interface TierIconProps {
  rp: number
  size?: keyof typeof ICON_SIZES
  className?: string
}

/** Standalone rank glyph tinted with the tier color. */
export function TierIcon({ rp, size = 'md', className }: TierIconProps) {
  const rank = getRank(rp)
  const Icon = TIER_ICONS[rank.tierIndex] ?? Shield
  return <Icon aria-hidden="true" className={cn(ICON_SIZES[size], tierClass(rank.tier), className)} strokeWidth={2.2} />
}

/** Rank glyph by ladder index (0 = Iron … 7 = Legend) for the tier ladder strip. */
export function TierGlyph({
  index,
  size = 'md',
  className,
}: {
  index: number
  size?: keyof typeof ICON_SIZES
  className?: string
}) {
  const tier = TIERS[index]
  const Icon = TIER_ICONS[index] ?? Shield
  return (
    <Icon
      aria-hidden="true"
      className={cn(ICON_SIZES[size], tier ? tierClass(tier.name) : 'text-muted-foreground', className)}
      strokeWidth={2.2}
    />
  )
}

interface TierBadgeProps {
  rp: number
  showLabel?: boolean
  size?: keyof typeof ICON_SIZES
  className?: string
}

/** Rank icon plus tier label, e.g. "Gold III". */
export function TierBadge({ rp, showLabel = true, size = 'md', className }: TierBadgeProps) {
  const rank = getRank(rp)

  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap font-semibold leading-none',
        tierClass(rank.tier),
        TEXT_SIZES[size],
        className,
      )}
    >
      <TierIcon rp={rp} size={size} />
      {showLabel ? <span>{rank.label}</span> : <span className="sr-only">{rank.label}</span>}
    </span>
  )
}
