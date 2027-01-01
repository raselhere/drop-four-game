import Link from 'next/link'

import { cn } from '@/lib/utils'

export function Logo({ className, href = '/' }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      aria-label="Drop Four home"
      className={cn('group inline-flex shrink-0 items-center gap-2 rounded-xl sm:gap-2.5', className)}
    >
      <span
        aria-hidden="true"
        className="grid size-8 grid-cols-2 gap-[2px] rounded-[0.62rem] bg-board-frame p-[4px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),inset_0_-2px_0_rgba(0,0,0,0.35),0_8px_18px_-8px_rgba(0,0,0,0.7)] transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105 sm:size-9 sm:gap-[3px] sm:rounded-[0.7rem] sm:p-[5px]"
      >
        <span className="disc disc-amber" />
        <span className="disc disc-coral" />
        <span className="disc disc-coral" />
        <span className="disc disc-amber" />
      </span>
      <span className="font-display text-[1.2rem] font-semibold leading-none tracking-tight sm:text-[1.4rem]">
        Drop&nbsp;Four
      </span>
    </Link>
  )
}
