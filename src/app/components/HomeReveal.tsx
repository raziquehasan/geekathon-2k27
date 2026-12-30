"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";

export function HomeReveal({ children, className }: { children: ReactNode; className?: string }) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={false}
      whileInView={reducedMotion ? undefined : { opacity: [.86, 1], y: [10, 0] }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: .5, ease: "easeOut" }}>
      {children}
    </motion.div>
  );
}
