/**
 * Changes:
 * - Updated to use CSS variables from new Neon Cyberpunk palette
 * - Active state uses primary/primary-glow variables
 * - Inactive state uses destructive/destructive-glow variables
 * - Removed hardcoded colors for theme consistency
 */

import * as React from "react"
import { cn } from "@/lib/utils"

interface ActiveBadgeProps {
  active: boolean
  className?: string
}

function ActiveBadge({ active, className }: ActiveBadgeProps) {
  return (
    <span
      className={cn(
        "h-3 w-3 rounded-full border-2 transition-all duration-200",
        active
          ? "bg-primary/60 border-primary/60 shadow-[var(--glow-subtle)] shadow-primary/30"
          : "bg-destructive/40 border-destructive/40",
        className,
      )}
    />
  )
}

export { ActiveBadge }