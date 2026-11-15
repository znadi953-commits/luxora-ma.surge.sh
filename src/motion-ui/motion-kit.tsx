"use client";

/* The studio's motion language, in one place.
 *
 * It is the Motion library (motiondivision/motion — the engine behind Framer
 * Motion) adapted to this site: the same few curves everywhere, so a section
 * arriving on /montage feels like a section arriving on /services. Nothing here
 * draws attention to itself — the point of a motion system is that the site
 * stops feeling like a stack of pages and starts feeling like one object.
 *
 *   <Reveal>         content that settles in when it reaches the screen
 *   <Stagger>        a list whose children arrive one after another
 *   <Press>          a button that answers the finger
 *   <CountUp>        a number that climbs to its value instead of cutting to it
 *   spring / soft    the two transitions the whole site uses
 */

import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionProps,
  type Transition,
} from "motion/react";
import { useEffect, type ReactNode } from "react";

/* A spring you can feel but not notice: arrives, never bounces twice. */
export const spring: Transition = { type: "spring", stiffness: 260, damping: 30, mass: 0.9 };
/* For a panel that has to travel further. */
export const soft: Transition = { type: "spring", stiffness: 170, damping: 26, mass: 1 };
/* For colours and opacity only. */
export const quick: Transition = { duration: 0.18, ease: [0.22, 1, 0.36, 1] };

const rise = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: spring },
};

export function Reveal({
  children,
  className,
  delay = 0,
  as = "div",
  ...rest
}: { children: ReactNode; className?: string; delay?: number; as?: "div" | "section" | "li" } & MotionProps) {
  const Tag = motion[as];
  return (
    <Tag
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.08, margin: "0px 0px -40px 0px" }}
      variants={{ hidden: rise.hidden, show: { ...rise.show, transition: { ...spring, delay } } }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** Children of a <Stagger> fade up in order; give each one `variants={staggerChild}`. */
export const staggerChild = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: spring },
};

export function Stagger({
  children,
  className,
  gap = 0.05,
  as = "div",
  id,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  gap?: number;
  as?: "div" | "ol" | "ul";
  id?: string;
} & MotionProps) {
  const Tag = motion[as];
  return (
    <Tag
      id={id}
      className={className}
      {...rest}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.05 }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: gap, delayChildren: 0.04 } } }}
    >
      {children}
    </Tag>
  );
}

/** A control that gives under the finger — 0.97 of its size, then back. */
export function Press({ children, className, ...rest }: { children: ReactNode; className?: string } & MotionProps) {
  return (
    <motion.div className={className} whileTap={{ scale: 0.97 }} whileHover={{ y: -1 }} transition={spring} {...rest}>
      {children}
    </motion.div>
  );
}

/** A number that climbs to its value. Used for durations so a trim reads as a change. */
export function CountUp({ value, decimals = 1, className }: { value: number; decimals?: number; className?: string }) {
  const raw = useMotionValue(value);
  const smooth = useSpring(raw, { stiffness: 220, damping: 28 });
  const text = useTransform(smooth, (current) => current.toFixed(decimals));
  useEffect(() => {
    raw.set(value);
  }, [raw, value]);
  return <motion.span className={className}>{text}</motion.span>;
}

export { AnimatePresence, motion };
