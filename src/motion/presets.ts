import type { Transition, Variants } from 'motion/react';

export const MOTION_DURATION = {
  micro: 0.1,
  fade: 0.16,
  card: 0.2,
  sheet: 0.24,
} as const;

export const MOTION_EASE = {
  standard: [0.22, 1, 0.36, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
  sheet: [0.32, 0.72, 0, 1] as const,
};

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 34,
  mass: 0.9,
};

export const SPRING_TAB: Transition = {
  type: 'spring',
  stiffness: 450,
  damping: 36,
};

export const fadeVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: MOTION_DURATION.fade, ease: MOTION_EASE.standard },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.12, ease: MOTION_EASE.exit },
  },
};

export const slideUpSheetVariants: Variants = {
  hidden: { y: '100%' },
  visible: {
    y: 0,
    transition: { duration: MOTION_DURATION.sheet, ease: MOTION_EASE.sheet },
  },
  exit: {
    y: '100%',
    transition: { duration: 0.18, ease: MOTION_EASE.exit },
  },
};

export const modalScaleVariants: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 6 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.18, ease: MOTION_EASE.standard },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 4,
    transition: { duration: 0.13, ease: MOTION_EASE.exit },
  },
};

export const listContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.04, delayChildren: 0.02 },
  },
};

export const listItemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: MOTION_DURATION.card, ease: MOTION_EASE.standard },
  },
};

export function getStaggerTransition(index: number): Transition {
  return {
    duration: MOTION_DURATION.card,
    delay: Math.min(index, 6) * 0.035,
    ease: MOTION_EASE.standard,
  };
}
