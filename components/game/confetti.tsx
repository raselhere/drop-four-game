'use client'

import { useEffect, useRef } from 'react'

import { cn } from '@/lib/utils'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  rotation: number
  spin: number
  maxLife: number
  round: boolean
}

function readColor(variable: string, fallback: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim()
  return value || fallback
}

/** Subtle, theme-aware confetti burst. Respects prefers-reduced-motion. */
export function Confetti({ fire, className }: { fire: boolean; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!fire) return
    const canvas = canvasRef.current
    if (!canvas) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let width = window.innerWidth
    let height = window.innerHeight

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const colors = [
      readColor('--coral', '#ff6b5a'),
      readColor('--amber', '#ffc24b'),
      readColor('--foreground', '#f5efe6'),
      readColor('--accent', '#ffc24b'),
    ]

    const parts: Particle[] = Array.from({ length: 64 }, (_, index) => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2
      const speed = 6.5 + Math.random() * 8.5
      return {
        x: width / 2 + (Math.random() - 0.5) * 150,
        y: height * 0.44,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 5 + Math.random() * 6,
        color: colors[index % colors.length],
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.32,
        maxLife: 75 + Math.random() * 45,
        round: Math.random() > 0.58,
      }
    })

    const startedAt = performance.now()
    let raf = 0

    const tick = (now: number) => {
      const elapsed = (now - startedAt) / 16.67
      ctx.clearRect(0, 0, width, height)
      let alive = false

      for (const part of parts) {
        part.vy += 0.24
        part.vx *= 0.992
        part.x += part.vx
        part.y += part.vy
        part.rotation += part.spin

        const fade = 1 - elapsed / part.maxLife
        if (fade <= 0) continue
        alive = true

        ctx.save()
        ctx.globalAlpha = Math.min(1, fade) * 0.95
        ctx.translate(part.x, part.y)
        ctx.rotate(part.rotation)
        ctx.fillStyle = part.color
        if (part.round) {
          ctx.beginPath()
          ctx.arc(0, 0, part.size / 2.8, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.fillRect(-part.size / 2, -part.size / 4, part.size, part.size / 2)
        }
        ctx.restore()
      }

      if (alive && elapsed < 170) {
        raf = requestAnimationFrame(tick)
      } else {
        ctx.clearRect(0, 0, width, height)
      }
    }

    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      ctx.clearRect(0, 0, width, height)
    }
  }, [fire])

  return <canvas ref={canvasRef} aria-hidden="true" className={cn('pointer-events-none fixed inset-0 z-[55]', className)} />
}
