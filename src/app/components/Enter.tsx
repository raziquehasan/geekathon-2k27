"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

export function Enter({ children, className }: { children: ReactNode; className?: string }) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div className={className} initial={false}
      animate={reducedMotion ? undefined : { opacity: [0.82, 1], y: [8, 0] }}
      transition={{ duration: 0.5, ease: "easeOut" }}>
      {children}
    </motion.div>
  );
}
