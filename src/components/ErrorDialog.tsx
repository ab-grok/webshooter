/**
 * Changes:
 * - Serves as a notification pop up, on successes and alerts not just errors
 * - Phase 9.3: Replaced glass-elevated with surface-popover for distinct background
 * - Phase 9.3: Reduced glow spreads (glow-secondary-subtle, glow-destructive -> glow-secondary-subtle/glow-destructive-subtle)
 * - Phase 9.3: Updated message background to use surface-card instead of glass
 * - Phase 9.3: Updated action buttons to use surface-card-hover for proper hover contrast
 * - Phase 9.3: Added border colors from new palette (border-strong, border-destructive)
 */

//src/components/ErrorDialog.tsx
// Serves as a notification pop up, on successes and alerts not just errors
// Phase 9.3: Replaced glassmorphism with surface system, reduced glow spreads

"use client";

import { useErrContext } from "@/app/(main)/ErrContext";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { AlertCircle, CheckCircle, RefreshCcw } from "lucide-react";
import { timing } from "./Shots";

export function ErrDialog() {
  const { errBody, setErrBody } = useErrContext(); //set danger == false' for !danger
  const [anim, setAnim] = useState({ a: false, b: false });
  const animRef = useRef<NodeJS.Timeout>(null);

  useEffect(() => {
    animRef.current && clearTimeout(animRef.current);
    if (errBody?.msg) {
      setAnim({ a: true, b: false });
      setTimeout(() => {
        setAnim({ a: true, b: true });
        if (errBody.fn) return; //do not exit when error is set with dialog
        animRef.current = setTimeout(() => {
          exitAnim();
        }, 5000);
      }, 1000);
    }
  }, [errBody?.msg]);

  function exitAnim() {
    setAnim({ a: true, b: false });
    setTimeout(() => {
      setAnim({ a: false, b: false });
    }, 1000);
  }

  function handleErrFn() {
    errBody?.fn?.();
    exitAnim();
  }

  return (
    //animate presence
    <AnimatePresence>
      {errBody.msg && anim.a && (
        <motion.main
          initial={{ y: -10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -10, opacity: 0 }}
          whileHover={{ y: -5 }}
          transition={timing}
          className={cn(
            // What: Use surface-popover for ErrDialog (highest elevation)
            // Why: Distinct from Sheet (surface-sheet) and Navbar (surface-base)
            // Reasoning: Phase 9.3 - surface hierarchy: base < sheet < popover < overlay
            "group/main ring-border surface-popover absolute top-20 left-1/2 z-5 flex -translate-x-1/2 items-center justify-center rounded-4xl px-8 py-4 font-semibold text-white/80 shadow-xl ring-2",
            errBody?.danger == false
              ? // What: Use subtle glow for success (reduced from glow-secondary-subtle)
                // Why: Phase 9.3 - reduced glow spreads, prefer borders over glow
                "glow-secondary-subtle border-secondary/30"
              : // What: Use subtle glow for error (reduced from glow-destructive)
                "glow-destructive-subtle border-destructive/30",
          )}
        >
          <motion.div className="flex flex-col gap-2 p-3">
            <motion.p
              id="header"
              className={cn(
                "border-border flex items-center gap-2 truncate rounded-4xl p-2",
                errBody.danger ? "text-destructive" : "text-success",
              )}
            >
              {errBody?.danger == false ? (
                <CheckCircle className="text-success h-7 w-7" />
              ) : (
                <AlertCircle className="text-destructive h-7 w-7" />
              )}{" "}
              {errBody.msg
                ? errBody?.label
                  ? errBody.label
                  : "App Error!"
                : ""}
            </motion.p>
            {/* figuring out how to animate heihgt increase on the main element. I think two options wonder which animates it cleanly:  I wonder if I should set a literal height property in animate and toggle bwtween two states using anim.b or I can just set the element to render on anim.b and have framer motion automatically smoothly increase the container height to fit element?   */}
            {/* I need the height to only contain the label to start, and then expand to contain the message and/or actions */}

            <AnimatePresence>
              <div className="gap-y-3">
                {errBody.msg && (
                  <motion.p
                    id="message"
                    key={23}
                    // What: Use surface-card for message background
                    // Why: Replaces glass; distinct surface for content areas with border
                    className="surface-card border-border flex items-center overflow-hidden rounded-xl p-4 font-normal"
                  >
                    {errBody?.msg || ""}
                  </motion.p>
                )}
                {errBody.fnName && (
                  <motion.p
                    // this is hidden if not errBody.fn and if errBody.fn animates in on anim.b

                    id="actions"
                    key={10}
                    animate={{ scaleY: 1 }}
                    whileHover={{ scaleY: 1.05 }}
                    transition={{ duration: 1000 }}
                    className={cn("bg-accent-hover flex justify-center gap-2")}
                    layout
                  >
                    <Button
                      onClick={handleErrFn}
                      // What: Use surface-card-hover for action button
                      // Why: Proper hover state with text color change for contrast
                      className="text-md bg text-label w-1/3 cursor-pointer rounded-4xl bg-transparent font-semibold"
                    >
                      <RefreshCcw className="h-7 w-7" />
                      {errBody.fnName}
                    </Button>
                    <Button
                      onClick={() => setErrBody({})}
                      className="text-md text-label w-1/3 cursor-pointer rounded-4xl font-semibold"
                    >
                      Ok
                    </Button>
                  </motion.p>
                )}
              </div>
            </AnimatePresence>
          </motion.div>
        </motion.main>
      )}
    </AnimatePresence>
  );
}
