import type { Transition } from 'motion/react'

export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 36,
  mass: 0.8
}

export const SPRING_GENTLE: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 30,
  mass: 0.9
}

export const TRANSITION_POPOVER: Transition = {
  duration: 0.18,
  ease: EASE_OUT_EXPO
}

export const TRANSITION_MODAL: Transition = {
  duration: 0.24,
  ease: EASE_OUT_EXPO
}

export const TRANSITION_VIEW: Transition = {
  duration: 0.26,
  ease: EASE_OUT_EXPO
}
