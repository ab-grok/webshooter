/**
 * Changes:
 * - Added `useQueryUserData().invalidateUserData()` and `useQuerySites().invalidateSites()` calls after successful `logUser()` / `signUser()`.
 * - Fixed `logUser(values.username, values.password)` argument order and alert label ternary precedence.
 * - Added optional `onSuccess` callback prop so parent modal can close upon authentication.
 * - Phase 9.3: Replaced legacy gradient classes (logGradient, signGradient, logButtonGradient, signButtonGradient) with surface system
 * - Phase 9.3: Updated form wrapper to use surface-popover with gradient border
 * - Phase 9.3: Updated submit button to use primary gradient with hover state
 * - Phase 9.3: Removed glassmorphism/legacy gradient utilities
 * - Replaced submit-wrapper tap translation with the shared button press-border feedback.
 * Why: Keep press feedback consistent across auth, menu, and gallery buttons.
 * Edge Case: The hover lift remains; only press-time translation was removed.
 */

// Changes:
// - Added `useQueryUserData().invalidateUserData()` and `useQuerySites().invalidateSites()` calls after successful `logUser()` / `signUser()`.
// - Fixed `logUser(values.username, values.password)` argument order and alert label ternary precedence.
// - Added optional `onSuccess` callback prop so parent modal can close upon authentication.
// - Phase 9.3: Replaced legacy gradient classes with surface system + gradient-border
// - Phase 9.3: Updated submit button to use primary gradient with surface-card-hover

"use client";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import React, {
  ChangeEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { logUser, signUser } from "@/lib/actions";
import { logSchema, logType } from "@/lib/zodtypes";
import { Spinner } from "@/components/ui/spinner";
import { useErrContext } from "@/app/(main)/ErrContext";
import { AnimatePresence, motion } from "framer-motion";
import { LogIn } from "lucide-react";
import { timing } from "./Shots";
import { useQuerySites, useQueryUserData } from "@/app/(main)/reactquery";

type Auth = {
  logIn: boolean;
  signUp: boolean;
  onSuccess?: () => void;
};

function Auth({ logIn, signUp, onSuccess }: Auth) {
  const { setErrBody } = useErrContext();
  const { invalidateUserData } = useQueryUserData();
  const { invalidateSites } = useQuerySites();
  type logInput = "U" | "P" | "";
  const formItems = ["U", "P"];
  const textChangeTimer = useRef<NodeJS.Timeout | null>(null);
  const [loading, setLoading] = useState(false);
  const passRef = useRef<HTMLInputElement | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputOffset = useRef(0);
  const [currInput, setCurrInput] = useState({
    count: 0,
    name: "" as logInput,
  });
  const initRender = useRef(true);

  const logForm = useForm<logType>({
    resolver: zodResolver(logSchema),
    defaultValues: { username: "", password: "" },
  });

  async function formSubmitted(values: logType) {
    setLoading(true);

    let error;
    if (logIn) error = (await logUser(values.username, values.password)).error;
    if (signUp) error = (await signUser({ ...values })).error;

    if (!error) {
      await Promise.all([invalidateUserData(), invalidateSites()]);
      onSuccess?.();
    }

    setLoading(false);

    const l =
      (logIn ? "Log In" : "Sign Up") + (error ? " Error!" : " Success!");
    const msg = error || "Welcome " + values.username;

    setErrBody({ msg, danger: !!error, label: l });
  }

  useEffect(() => {
    if (initRender.current) {
      canvasRef.current = document.createElement("canvas");
      initRender.current = false;
      return;
    }
    if (currInput.count < 5) return;
    if (logIn) return;
    if (textChangeTimer.current) clearTimeout(textChangeTimer.current);
    textChangeTimer.current = setTimeout(() => {
      console.log("Auth useEffect timer executed");
      setCurrInput({ name: "", count: 0 });
    }, 3000);
    return () => {
      textChangeTimer.current && clearTimeout(textChangeTimer.current);
    };
  }, [currInput.count]);

  //sets value to form validator and sets value length to setCurrInput
  function inputChanged(e: ChangeEvent<HTMLInputElement>) {
    const name = e.target.name as "username" | "password";
    logForm.setValue(name, e.target.value || "");

    if (logIn) return;
    setCurrInput((p) => ({
      name: name == "username" ? "U" : "P",
      count: e.target.value.length ?? 0,
    }));
    measureText(e.target);
  }

  function measureText(I: HTMLInputElement) {
    if (canvasRef.current && I.value && I.value.length! > 5) {
      const context = canvasRef.current.getContext("2d")!;
      context.font = getComputedStyle(I).font || "16px san-serif";

      const metrics = context.measureText(I.value);
      inputOffset.current = Math.min(metrics.width + 8, 300);
    }
  }

  return (
    <motion.div
      layout
      // What: Use surface-popover with gradient border for Auth modal
      // Why: Phase 9.3 - replaces logGradient/signGradient; highest elevation surface with gradient accent
      // Reasoning: logGradient/signGradient were legacy; surface-popover + border-glow provides elevation + brand accent
      className={cn(
        "border-border/50 surface-popover border-glow rounded-4xl border-2 p-2 px-5 shadow-2xl",
      )}
    >
      <Form {...logForm}>
        <form
          onSubmit={logForm.handleSubmit(formSubmitted)}
          className="text-foreground flex flex-col space-y-4 p-2"
        >
          <p className="py-auto my-auto h-12 w-full text-center text-3xl font-semibold select-none">
            {logIn ? "Log In" : signUp ? "Sign Up" : ""}
          </p>
          <Separator className="bg-border/50" />
          <section className="flex flex-col space-y-3">
            {formItems.map((f, i) => (
              <FormField
                control={logForm.control}
                key={i}
                name={f == "U" ? "username" : "password"}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{f == "U" ? "Username" : "Password"}</FormLabel>
                    <FormControl>
                      <motion.div className="relative flex">
                        <Input
                          {...field}
                          ref={f == "P" ? passRef : nameRef}
                          onChange={inputChanged}
                          // What: Use surface-input for form inputs
                          // Why: Distinct surface for input fields
                          className="bg-surface-input ring-ring h-12 w-80 overflow-hidden rounded-full focus:ring-2"
                          placeholder={f == "U" ? "Username " : "Password"}
                        />
                        <AnimatePresence>
                          {currInput.count > 5 &&
                            currInput.name == (f as logInput) && (
                              <motion.div
                                animate={{
                                  opacity: 1,
                                  x: inputOffset.current + 8,
                                }}
                                initial={{ opacity: 0 }}
                                exit={{ opacity: 0, x: 5 }}
                                className={cn(
                                  `bg-primary/20 text-primary absolute top-[25%] z-10 h-1/2 items-center truncate rounded-full p-1 font-bold`,
                                )}
                              >
                                Zod Error message
                              </motion.div>
                            )}
                        </AnimatePresence>
                      </motion.div>
                    </FormControl>
                    <FormMessage className="text-destructive font-bold" />
                  </FormItem>
                )}
              />
            ))}
          </section>
          <motion.section
            layout
            transition={{ ...timing, duration: 0.1 }}
            whileHover={{ y: -5 }}
            // What: Use primary gradient for submit button wrapper
            // Why: Replaces logButtonBox/logButtonGradient/signButtonGradient
            // Reasoning: Phase 9.3 - primary gradient with hover state for CTA buttons
            className={cn(
              "bg-gradient-primary overflow-hidden rounded-full p-0 select-none",
            )}
          >
            <Button
              type="submit"
              // What: Use default variant with custom gradient background
              // Why: Primary CTA uses gradient; hover handled natively in globals.css
              variant="default"
              className={cn(
                "bg-gradient-primary text-primary-foreground h-full w-full cursor-pointer transition-opacity",
                loading && "opacity-50",
              )}
              disabled={loading}
            >
              {loading ? (
                <Spinner className="h-8 w-8" />
              ) : logIn ? (
                <p className="text-xl font-semibold">Enter Account</p>
              ) : signUp ? (
                <p className="text-xl font-semibold">Create Account</p>
              ) : null}
            </Button>
          </motion.section>
        </form>
      </Form>
    </motion.div>
  );
}

export default React.memo(Auth);
