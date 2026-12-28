/**
 * Changes:
 * - Wired useQueryUserData() to fetch live user data (memberTitle, deletionAttempt, etc.)
 * - Implemented deleteAccount with two modes: password = immediate, no password = 3-week clock
 * - Added deletionAttempt UI: cancel delete button in Account tab + persistent danger banner
 * - Preserved keyboard access, focus management, loading/error states via useErrContext
 * - Phase 9.3: Replaced glass-elevated with surface-popover for SheetContent
 * - Phase 9.3: Updated AlertDialogContent to use surface-popover
 * - Phase 9.3: Replaced glass/glass-accent/glass-secondary/glass-destructive button variants
 * - Phase 9.3: Updated deletion banner to use surface-card with destructive border
 * - Phase 9.3: Reduced glow spreads on buttons (removed wide glow from destructive actions)
 * - Anchored the spring-animated account sheet beside the menu rail and prevented hover-ring clipping
 * - Added shared gradient-border press feedback to the account/notification tabs.
 * - Accepts the Navbar's MenuAction as the Sheet trigger and uses responsive menu-adjacent positioning.
 * Why: Standardize button activation feedback without changing the selected-tab styling.
 * Edge Case: Radix Sheet closes on outside mouse/touch interaction; the standalone trigger remains the default.
 */

// Changes:
// - Wired useQueryUserData() to fetch live user data (memberTitle, deletionAttempt, etc.)
// - Implemented deleteAccount with two modes: password = immediate, no password = 3-week clock
// - Added deletionAttempt UI: cancel delete button in Account tab + persistent danger banner
// - Preserved keyboard access, focus management, loading/error states via useErrContext
// - Phase 9.3: Replaced glassmorphism with surface system (surface-popover, surface-card)
// - Phase 9.3: Button variants updated to use standard variants with new palette
// - Phase 9.3: Removed wide glow spreads from destructive buttons

"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  LogOut,
  Trash2,
  Download,
  Bell,
  AlertTriangle,
  X,
  ShieldAlert,
  Clock,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
  SheetFooter,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { userData } from "@/lib/types";
import Notifications from "./Notifications";
import { cn } from "@/lib/utils";
import { useErrContext } from "@/app/(main)/ErrContext";
import { deleteAccount, cancelDeleteAccount } from "@/lib/actions";
import { useQueryUserData } from "@/app/(main)/reactquery";

interface UserControlsOverlayProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactElement;
  userData?: userData; // fallback for initial render before query resolves
  onLogout?: () => void;
  onDownloadAll?: () => void;
  onDownloadUnviewed?: () => void;
  userName?: string;
  userEmail?: string;
}

function UserControlsOverlay({
  open,
  onOpenChange,
  trigger,
  userData: propUserData,
  onLogout,
  onDownloadAll,
  onDownloadUnviewed,
  userName = "Visitor",
  userEmail = "visitor@example.com",
}: UserControlsOverlayProps) {
  const { setErrBody } = useErrContext();
  const {
    userData: queriedUserData,
    userDataLoading,
    userDataError,
    invalidateUserData,
  } = useQueryUserData();

  // Use queried data when available, fallback to prop for initial render
  const userData = queriedUserData ?? propUserData;
  const [internalOpen, setInternalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"account" | "notifications">(
    "account",
  );
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [cancelingDeletion, setCancelingDeletion] = useState(false);
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const activeNotificationIdRef = useRef<number | null>(null);
  const activeAdminLogIdRef = useRef<number | null>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const isControlled = open !== undefined;
  const sheetOpen = isControlled ? open : internalOpen;

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) setInternalOpen(nextOpen);
      onOpenChange?.(nextOpen);
      // Reset password prompt state on close
      if (!nextOpen) {
        setShowPasswordPrompt(false);
        setDeletePassword("");
      }
    },
    [isControlled, onOpenChange],
  );

  // Focus password input when prompt opens
  useEffect(() => {
    if (showPasswordPrompt && passwordInputRef.current) {
      passwordInputRef.current.focus();
    }
  }, [showPasswordPrompt]);

  const displayName = userData?.user || userName;
  const displaySubtitle = userData?.memberTitle || userEmail;
  const deletionAttempt = userData?.deletionAttempt;
  const deletionDue = deletionAttempt?.deletionDue
    ? new Date(deletionAttempt.deletionDue)
    : null;
  const isDeletionPending = Boolean(deletionDue && deletionDue > new Date());

  const handleLogout = useCallback(() => {
    onLogout?.();
    handleOpenChange(false);
  }, [onLogout, handleOpenChange]);

  // Uses manual loading/pending indicators, revisit after integrating account deletion into reactquery.
  const handleDeleteAccount = useCallback(async () => {
    if (!userData?.user || userData.user === "Visitor") {
      setErrBody({
        label: "Cannot delete",
        msg: "Visitor accounts cannot be deleted.",
        danger: true,
      });
      return;
    }

    setDeletingAccount(true);
    try {
      const {
        deleted,
        deletionDue: newDeletionDue,
        error,
      } = await deleteAccount(deletePassword || undefined);

      if (error) {
        setErrBody({ label: "Delete Account Error", msg: error, danger: true });
        setDeletingAccount(false);
        return;
      }

      if (deleted) {
        // Immediate deletion - close sheet and trigger logout
        setErrBody({
          label: "Account Deleted",
          msg: "Your account has been permanently deleted.",
          danger: false,
        });
        handleOpenChange(false);
        onLogout?.();
      } else if (newDeletionDue) {
        // Deletion scheduled - show success and refresh user data
        const dueDate = new Date(newDeletionDue).toLocaleString();
        setErrBody({
          label: "Deletion Scheduled",
          msg: `Account deletion scheduled for ${dueDate}. You can cancel this anytime from Account settings.`,
          danger: false,
        });
        setShowPasswordPrompt(false);
        setDeletePassword("");
        await invalidateUserData();
      }
    } catch (error) {
      setErrBody({
        label: "Delete Account Error",
        msg: error instanceof Error ? error.message : "Unknown error occurred",
        danger: true,
      });
    } finally {
      setDeletingAccount(false);
    }
  }, [
    userData?.user,
    deletePassword,
    handleOpenChange,
    onLogout,
    invalidateUserData,
    setErrBody,
  ]);

  const handleCancelDeletion = useCallback(async () => {
    if (!userData?.user || userData.user === "Visitor") return;

    setCancelingDeletion(true);
    try {
      const { error } = await cancelDeleteAccount();
      if (error) {
        setErrBody({
          label: "Cancel Deletion Error",
          msg: error,
          danger: true,
        });
        return;
      }
      setErrBody({
        label: "Deletion Cancelled",
        msg: "Your account deletion has been cancelled.",
        danger: false,
      });
      await invalidateUserData();
    } catch (error) {
      setErrBody({
        label: "Cancel Deletion Error",
        msg: error instanceof Error ? error.message : "Unknown error occurred",
        danger: true,
      });
    } finally {
      setCancelingDeletion(false);
    }
  }, [userData?.user, invalidateUserData, setErrBody]);

  const handlePasswordSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (deletePassword.trim()) {
      handleDeleteAccount();
    }
  };

  return (
    <Sheet open={sheetOpen} onOpenChange={handleOpenChange}>
      {/* What: Reuse the parent menu action as the trigger when supplied.
          Why: Keep trigger placement, labels, and controlled sheet state owned by Navbar.
          Edge Case: Standalone consumers still get the component's original User menu trigger. */}
      <SheetTrigger asChild>
        {trigger ?? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="surface-card-hover relative rounded-full"
            aria-label="User menu"
          >
            <User className="h-5 w-5" />
          </Button>
        )}
      </SheetTrigger>

      <SheetContent
        side="left"
        motionPreset="spring"
        overlayClassName="!left-[5.5rem] max-md:!left-[4.25rem] z-40 bg-black/25 backdrop-blur-[1px]"
        style={{
          top: "0.75rem",
          bottom: "0.75rem",
          height: "calc(100dvh - 1.5rem)",
        }}
        // What: Use surface-sheet for SheetContent (middle elevation)
        // Why: Keep account controls adjacent to the MenuBar instead of opening across it.
        // Reasoning: Phase 9.3 - surface hierarchy: base < sheet < popover < overlay
        className="border-border surface-sheet left-[5.5rem] z-40 flex w-[min(25rem,calc(100vw-6.25rem))] flex-col rounded-[1.5rem] p-0 max-md:left-[4.25rem] max-md:w-[calc(100vw-4.75rem)]"
      >
        {/* Persistent Deletion Warning Banner */}
        {isDeletionPending && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            // What: Use surface-card with destructive border instead of glassmorphism
            // Why: Distinct surface for alert banners; reduced glow spread
            className="border-destructive/50 bg-surface-card border-b px-4 py-3"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="text-destructive mt-0.5 h-5 w-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-destructive text-sm font-medium">
                  Account Deletion Scheduled
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Your account will be permanently deleted on{" "}
                  <span className="font-medium">
                    {deletionDue?.toLocaleString()}
                  </span>
                  {deletionAttempt?.message && (
                    <>
                      <br />
                      {deletionAttempt.message}
                    </>
                  )}
                </p>
              </div>
            </div>
          </motion.div>
        )}

        <SheetHeader className="border-border/50 border-b p-4">
          <SheetTitle className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full">
                <User className="text-primary h-5 w-5" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium">{displayName}</p>
                <p className="text-muted-foreground text-xs">
                  {displaySubtitle}
                </p>
              </div>
            </div>
            {userDataLoading && (
              <motion.span
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-muted-foreground text-xs"
              >
                <Clock className="inline h-3 w-3 animate-spin" />
              </motion.span>
            )}
          </SheetTitle>
          {/* What: Describe the account drawer to assistive technology without visual clutter.
              Why: Radix Dialog requires a description or an explicit aria-describedby opt-out.
              Edge Case: The visible heading remains the current account name. */}
          <SheetDescription className="sr-only">
            Manage your account, downloads, and notifications.
          </SheetDescription>
        </SheetHeader>

        {/* Tab Navigation */}
        <div className="border-border/50 flex border-b">
          <button
            className={cn(
              "button-press-border flex-1 cursor-pointer px-4 py-3 text-sm font-medium transition-colors",
              activeTab === "account"
                ? "border-primary text-primary border-b-2"
                : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => setActiveTab("account")}
          >
            Account
          </button>
          <button
            className={cn(
              "button-press-border relative flex-1 cursor-pointer px-4 py-3 text-sm font-medium transition-colors",
              activeTab === "notifications"
                ? "border-primary text-primary border-b-2"
                : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => setActiveTab("notifications")}
          >
            <Bell className="mr-1.5 inline h-4 w-4" />
            Notifications
          </button>
        </div>

        {/* Content */}
        {/* What: Keep account content scrollable without clipping focus and hover rings.
            Why: Full-width actions need a small safe inset while tab content animates.
            Edge Case: Long account or notification content still scrolls within the bounded sheet. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
          <AnimatePresence mode="wait">
            {activeTab === "account" ? (
              <motion.div
                key="account"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="flex h-full flex-col p-4"
              >
                <div className="flex-1 space-y-2 overflow-y-auto">
                  {/* Download Actions */}
                  <div className="space-y-2">
                    <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                      Downloads
                    </p>
                    <Button
                      variant="outline"
                      className="surface-card-hover w-full justify-start gap-3"
                      onClick={onDownloadAll}
                    >
                      <Download className="h-4 w-4" />
                      Download all shots
                    </Button>
                    <Button
                      variant="outline"
                      className="surface-card-hover w-full justify-start gap-3"
                      onClick={onDownloadUnviewed}
                    >
                      <Download className="text-primary h-4 w-4" />
                      Download unviewed shots
                    </Button>
                  </div>

                  <Separator className="bg-border/50 my-4" />

                  {/* Account Actions */}
                  <div className="space-y-2">
                    <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                      Account
                    </p>

                    {/* Cancel Deletion Button - shows when deletion is pending */}
                    {isDeletionPending && (
                      <Button
                        variant="outline"
                        className="surface-card-hover text-accent border-accent/50 hover:bg-accent-subtle hover:text-accent-foreground w-full justify-start gap-3"
                        onClick={handleCancelDeletion}
                        disabled={cancelingDeletion}
                      >
                        {cancelingDeletion ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Cancelling...
                          </>
                        ) : (
                          <>
                            <X className="h-4 w-4" />
                            Cancel account deletion
                          </>
                        )}
                      </Button>
                    )}

                    <Button
                      variant="outline"
                      className="surface-card-hover w-full justify-start gap-3"
                      disabled={!!userData?.user}
                      onClick={handleLogout}
                    >
                      <LogOut className="h-4 w-4" />
                      Log out
                    </Button>

                    {/* Delete Account - Two modes: scheduled (no password) or immediate (with password) */}
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant={
                            isDeletionPending ? "outline" : "destructive"
                          }
                          className={cn(
                            "w-full justify-start gap-3",
                            isDeletionPending
                              ? "text-accent border-accent/50 hover:bg-accent-subtle hover:text-accent-foreground"
                              : "text-destructive-foreground hover:bg-destructive/90",
                          )}
                          disabled={deletingAccount}
                        >
                          {deletingAccount ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Deleting...
                            </>
                          ) : isDeletionPending ? (
                            <>
                              <Clock className="h-4 w-4" />
                              Deletion scheduled
                            </>
                          ) : (
                            <>
                              <Trash2 className="h-4 w-4" />
                              Delete account
                            </>
                          )}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent
                        // What: Use surface-popover for AlertDialog (highest elevation)
                        // Why: Distinct from Sheet (surface-sheet) and Sheet banner (surface-card)
                        className="border-border-strong surface-popover"
                      >
                        <AlertDialogHeader>
                          <AlertDialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="text-destructive h-5 w-5" />
                            Delete Account
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            {isDeletionPending ? (
                              <>
                                Your account deletion is already scheduled for{" "}
                                <strong>{deletionDue?.toLocaleString()}</strong>
                                . Enter your password below to delete
                                immediately, or use the "Cancel account
                                deletion" button above to stop it.
                              </>
                            ) : (
                              <>
                                <p className="mb-2">
                                  This action cannot be undone. Choose how to
                                  proceed:
                                </p>
                                <ul className="text-muted-foreground list-inside list-disc space-y-1 text-sm">
                                  <li>
                                    <strong>Without password:</strong> Schedule
                                    deletion for 3 weeks from now. You can
                                    cancel anytime.
                                  </li>
                                  <li>
                                    <strong>With password:</strong> Delete
                                    account immediately and permanently.
                                  </li>
                                </ul>
                              </>
                            )}
                          </AlertDialogDescription>
                        </AlertDialogHeader>

                        {(!isDeletionPending || deletionDue) && (
                          <form onSubmit={handlePasswordSubmit}>
                            <div className="space-y-3 py-2">
                              <div className="space-y-1.5">
                                <Label
                                  htmlFor="delete-password"
                                  className="flex text-sm font-medium"
                                >
                                  Password
                                  <p className="text-p">
                                    (optional - for immediate deletion)
                                  </p>
                                </Label>
                                <Input
                                  ref={passwordInputRef}
                                  id="delete-password"
                                  type="password"
                                  placeholder="Enter password to delete now"
                                  value={deletePassword}
                                  onChange={(e) =>
                                    setDeletePassword(e.target.value)
                                  }
                                  autoComplete="current-password"
                                  disabled={deletingAccount}
                                />
                                <p className="text-muted-foreground text-xs">
                                  Leave empty to schedule deletion in 3 weeks
                                </p>
                              </div>
                            </div>
                          </form>
                        )}

                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={handleDeleteAccount}
                            className={cn(
                              "bg-destructive text-destructive-foreground hover:bg-destructive/90",
                              isDeletionPending &&
                                "bg-accent hover:bg-accent/90 text-accent-foreground",
                            )}
                            disabled={deletingAccount}
                          >
                            {isDeletionPending
                              ? "Delete Now (with password)"
                              : "Delete Account"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="notifications"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="h-full min-h-0"
              >
                <Notifications
                  preservedNotificationIdRef={activeNotificationIdRef}
                  preservedAdminLogIdRef={activeAdminLogIdRef}
                  userData={userData}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <SheetFooter className="border-border/50 border-t p-4">
          <p className="text-muted-foreground text-xs">
            Shooter v1.0.0 - Screenshot automation
          </p>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export default React.memo(UserControlsOverlay);
