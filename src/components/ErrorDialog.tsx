/**
 * Changes:
 * - Replaced unused animation flags with a conventional visible state and managed timers.
 * - Refined the alert surface and added distinct primary and dismiss button feedback.
 * Why: Keep confirmation/error behavior intact while making the overlapping alert easier to scan.
 * Edge Case: Confirmations remain visible until an action runs; informational alerts still auto-dismiss.
 */

"use client";

import { useErrContext } from "@/app/(main)/ErrContext";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { AlertCircle, CheckCircle } from "lucide-react";

const AUTO_DISMISS_DELAY = 7_000;
const ACTION_DISMISS_DELAY = 1_000;

export function ErrDialog() {
  const { errBody, setErrBody } = useErrContext();
  // What: Track visibility separately from the message in shared error context.
  // Why: This lets notices animate out without clearing confirmation data prematurely.
  // Edge Case: Callback confirmations remain mounted until the user chooses an action.
  const [isVisible, setIsVisible] = useState(false);
  const autoDismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const actionDismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const isSuccess = errBody.danger === false;

  // What: Show new notices and manage both auto-dismiss and action-dismiss timers.
  // Why: Replacing untracked nested timeouts prevents stale callbacks and unmount updates.
  // Edge Case: Messages with callbacks do not auto-dismiss; all timers are cleaned on change/unmount.
  useEffect(() => {
    if (autoDismissTimerRef.current) {
      clearTimeout(autoDismissTimerRef.current);
      autoDismissTimerRef.current = null;
    }
    if (actionDismissTimerRef.current) {
      clearTimeout(actionDismissTimerRef.current);
      actionDismissTimerRef.current = null;
    }

    if (!errBody.msg) {
      setIsVisible(false);
      return;
    }

    setIsVisible(true);

    if (!errBody.fn) {
      // What: Keep informational alerts visible for the existing seven-second lifetime.
      // Why: Preserve the current notice timing while using one managed timeout.
      // Edge Case: Callback confirmations skip this timer and stay open until acted on.
      autoDismissTimerRef.current = setTimeout(() => {
        setIsVisible(false);
        autoDismissTimerRef.current = null;
      }, AUTO_DISMISS_DELAY);
    }

    return () => {
      if (autoDismissTimerRef.current) {
        clearTimeout(autoDismissTimerRef.current);
        autoDismissTimerRef.current = null;
      }
      if (actionDismissTimerRef.current) {
        clearTimeout(actionDismissTimerRef.current);
        actionDismissTimerRef.current = null;
      }
    };
  }, [errBody.msg, errBody.fn]);

  // What: Run the supplied action and keep its confirmation visible for one second.
  // Why: Give users brief feedback that their chosen action was accepted.
  // Edge Case: The callback remains optional, matching the shared ErrContext contract.
  function handleAction() {
    errBody?.fn?.();
    actionDismissTimerRef.current = setTimeout(() => {
      setIsVisible(false);
      actionDismissTimerRef.current = null;
    }, ACTION_DISMISS_DELAY);
  }

  return (
    // What: Animate the alert as a compact, accessible floating region.
    // Why: Use a spring transition without changing the established overlay placement.
    // Edge Case: AnimatePresence handles removal after timer-driven or explicit dismissal.
    <AnimatePresence initial={false}>
      {errBody.msg && isVisible && (
        <motion.div
          role="region"
          aria-labelledby="error-dialog-title"
          aria-describedby="error-dialog-message"
          initial={{ y: -12, opacity: 0, scale: 0.98 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: -8, opacity: 0, scale: 0.98 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          className={cn(
            // What: Keep the dialog pure white in light theme and black in dark theme.
            // Why: Match the requested high-contrast alert surface in both themes.
            // Edge Case: Message content keeps its own theme-aware surface-card background.
            "absolute top-20 left-1/2 z-5 w-[min(92vw,36rem)] -translate-x-1/2 rounded-3xl border bg-white p-5 text-foreground shadow-2xl ring-1 ring-border/50 dark:bg-black",
            isSuccess
              ? "glow-secondary-subtle border-secondary/30"
              : "glow-destructive-subtle border-destructive/30",
          )}
        >
          <div className="space-y-4">
            <h2
              id="error-dialog-title"
              className={cn(
                "flex items-center gap-2 text-lg font-semibold",
                isSuccess ? "text-success" : "text-destructive",
              )}
            >
              {isSuccess ? (
                <CheckCircle className="size-5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
              )}
              {errBody.label || "App Error!"}
            </h2>
            <p
              id="error-dialog-message"
              className="surface-card border-border rounded-2xl p-4 text-sm leading-relaxed font-normal"
            >
              {errBody.msg}
            </p>
            {errBody.fnName && (
              <div className="flex justify-end gap-2">
                {/* What: Keep both controls transparent at rest with distinct hover glows.
                    Why: Emphasize the callback action while keeping dismissal visually secondary.
                    Edge Case: Active scaling and focus rings provide feedback for pointer and keyboard users. */}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleAction}
                  className="error-dialog-action-primary min-h-10 flex-1 rounded-xl border border-transparent bg-transparent font-semibold text-primary transition-[background-color,border-color,color,scale] duration-200 hover:border-primary/30 hover:bg-primary/10 hover:text-primary active:scale-[0.97] active:bg-primary/20 focus-visible:ring-primary/50"
                >
                  {errBody.fnName}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setErrBody({})}
                  className="error-dialog-action-secondary min-h-10 flex-1 rounded-xl border border-transparent bg-transparent font-semibold text-muted-foreground transition-[background-color,border-color,color,scale] duration-200 hover:border-secondary/30 hover:bg-secondary/10 hover:text-secondary active:scale-[0.97] active:bg-secondary/20 focus-visible:ring-secondary/50"
                >
                  Ok
                </Button>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
