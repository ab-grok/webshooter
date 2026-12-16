// Remove comments except those marked as updated.

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all cursor-pointer disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        // What: Primary button with gradient background and proper hover text color
        // Why: Phase 9.3 - replaces 'bg-primary text-primary-foreground hover:bg-primary/90 glow-hover-primary'
        // Reasoning: Gradient background + hover opacity + text color stays primary-foreground
        // Updated: Uses single bg-gradient-primary class - hover handled natively in globals.css
        default:
          "bg-gradient-primary text-primary-foreground shadow-md",

        // What: Destructive button with reduced glow
        // Why: Phase 9.3 - replaces 'bg-destructive text-white hover:bg-destructive/90 glow-hover-destructive'
        // Reasoning: Solid destructive with subtle hover, no wide glow spread
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-md glow-destructive-subtle",

        // What: Outline button with surface-card-hover for proper hover contrast
        // Why: Phase 9.3 - replaces 'border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground'
        // Reasoning: surface-card-hover provides gradient bg + border + text color change on hover
        outline:
          "border border-border bg-surface-card text-foreground hover:bg-surface-card-hover hover:text-foreground shadow-xs",

        // What: Secondary button with secondary gradient
        // Why: Phase 9.3 - replaces 'bg-secondary text-secondary-foreground hover:bg-secondary/80 glow-hover-secondary'
        // Reasoning: Gradient background + proper hover
        secondary:
          "bg-gradient-accent text-secondary-foreground shadow-md",

        // What: Ghost button with surface-card-hover
        // Why: Phase 9.3 - replaces 'hover:bg-accent hover:text-accent-foreground'
        // Reasoning: Transparent base, surface-card-hover on hover for contrast
        ghost:
          "text-foreground hover:bg-surface-card-hover hover:text-foreground",

        // What: Link button
        link: "text-primary underline-offset-4 hover:underline",

        // What: Neon primary - special use only
        "neon-primary":
          "bg-gradient-primary text-primary-foreground glow-primary-subtle hover:glow-primary",

        // What: Neon destructive - special use only
        "neon-destructive":
          "bg-destructive text-destructive-foreground glow-destructive-subtle hover:glow-destructive",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
