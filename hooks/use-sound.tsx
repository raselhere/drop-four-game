'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { SOUND_STORAGE_KEY } from '@/lib/constants'

export type SoundName = 'click' | 'drop' | 'win' | 'lose' | 'draw' | 'match' | 'undo' | 'error'

interface SoundContextValue {
  muted: boolean
  toggleMuted: () => void
  play: (sound: SoundName) => void
}

const SoundContext = createContext<SoundContextValue | null>(null)

interface ToneOptions {
  freq: number
  to?: number
  type?: OscillatorType
  duration: number
  gain?: number
  delay?: number
}

export function SoundProvider({ children }: { children: React.ReactNode }) {
  const [muted, setMuted] = useState(false)
  const audioRef = useRef<AudioContext | null>(null)

  useEffect(() => {
    setMuted(window.localStorage.getItem(SOUND_STORAGE_KEY) === '1')
  }, [])

  const toggleMuted = useCallback(() => {
    setMuted((current) => {
      const next = !current
      try {
        window.localStorage.setItem(SOUND_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // Storage can be unavailable in private mode; muting still works in memory.
      }
      return next
    })
  }, [])

  const getContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null
    if (!audioRef.current) {
      const Ctor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return null
      try {
        audioRef.current = new Ctor()
      } catch {
        return null
      }
    }
    if (audioRef.current.state === 'suspended') {
      void audioRef.current.resume().catch(() => {})
    }
    return audioRef.current
  }, [])

  const play = useCallback(
    (sound: SoundName) => {
      if (muted) return
      const ctx = getContext()
      if (!ctx) return

      const now = ctx.currentTime
      const tone = ({ freq, to, type = 'sine', duration, gain = 0.08, delay = 0 }: ToneOptions) => {
        const osc = ctx.createOscillator()
        const amp = ctx.createGain()
        const start = now + delay
        osc.type = type
        osc.frequency.setValueAtTime(freq, start)
        if (to !== undefined) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration)
        }
        amp.gain.setValueAtTime(0.0001, start)
        amp.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.02, duration / 4))
        amp.gain.exponentialRampToValueAtTime(0.0001, start + duration)
        osc.connect(amp)
        amp.connect(ctx.destination)
        osc.start(start)
        osc.stop(start + duration + 0.03)
      }

      try {
        switch (sound) {
          case 'click':
            tone({ freq: 560, to: 420, type: 'sine', duration: 0.07, gain: 0.035 })
            break
          case 'drop':
            tone({ freq: 210, to: 78, type: 'triangle', duration: 0.18, gain: 0.16 })
            tone({ freq: 96, to: 58, type: 'sine', duration: 0.22, gain: 0.1, delay: 0.02 })
            break
          case 'undo':
            tone({ freq: 420, to: 280, type: 'sine', duration: 0.11, gain: 0.05 })
            break
          case 'error':
            tone({ freq: 150, to: 115, type: 'square', duration: 0.1, gain: 0.03 })
            break
          case 'match':
            tone({ freq: 587.33, type: 'triangle', duration: 0.18, gain: 0.07 })
            tone({ freq: 880, type: 'triangle', duration: 0.26, gain: 0.07, delay: 0.1 })
            break
          case 'win':
            ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
              tone({ freq, type: 'triangle', duration: 0.4, gain: 0.075, delay: index * 0.105 })
            })
            break
          case 'lose':
            ;[392, 329.63, 261.63].forEach((freq, index) => {
              tone({ freq, type: 'sine', duration: 0.42, gain: 0.06, delay: index * 0.14 })
            })
            break
          case 'draw':
            tone({ freq: 440, type: 'sine', duration: 0.24, gain: 0.055 })
            tone({ freq: 440, type: 'sine', duration: 0.3, gain: 0.045, delay: 0.18 })
            break
        }
      } catch {
        // Audio is a progressive enhancement; never let it break gameplay.
      }
    },
    [getContext, muted],
  )

  const value = useMemo(() => ({ muted, toggleMuted, play }), [muted, toggleMuted, play])

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>
}

export function useSound() {
  const context = useContext(SoundContext)
  if (!context) {
    throw new Error('useSound must be used inside SoundProvider')
  }
  return context
}
