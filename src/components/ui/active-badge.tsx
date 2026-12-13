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
        "h-3 w-3 rounded-full border-2",
        active
          ? "bg-primary/60 border-primary/60 shadow-primary/20"
          : "bg-destructive/40 border-destructive/40",
        className,
      )}
    />
  )
}

export { ActiveBadge }