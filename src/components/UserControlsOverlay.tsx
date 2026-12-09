// Changes:
// - Added controlled `open` / `onOpenChange` props (with uncontrolled fallback) and wired `userData` display in drawer header.
// - Replaced placeholder notifications with the infinite-query Notifications component.
// components/UserControlsOverlay.tsx
"use client";

import React, { useState, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  LogOut,
  Trash2,
  Download,
  Bell,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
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
import type { userData } from "@/lib/types";
import Notifications from "./Notifications";
import { cn } from "@/lib/utils";

interface UserControlsOverlayProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  userData?: userData;
  onLogout?: () => void;
  onDeleteAccount?: () => void;
  onDownloadAll?: () => void;
  onDownloadUnviewed?: () => void;
  userName?: string;
  userEmail?: string;
}

function UserControlsOverlay({
  open,
  onOpenChange,
  userData,
  onLogout,
  onDeleteAccount,
  onDownloadAll,
  onDownloadUnviewed,
  userName = "Visitor",
  userEmail = "Visitor@example.com",
}: UserControlsOverlayProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"account" | "notifications">(
    "account",
  );
  const activeNotificationIdRef = useRef<number | null>(null);

  const isControlled = open !== undefined;
  const sheetOpen = isControlled ? open : internalOpen;

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) setInternalOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [isControlled, onOpenChange],
  );

  const displayName = userData?.user || userName;
  const displaySubtitle = userData?.memberTitle || userEmail;

  const handleLogout = useCallback(() => {
    onLogout?.();
    handleOpenChange(false);
  }, [onLogout, handleOpenChange]);

  return (
    <Sheet open={sheetOpen} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative rounded-full"
          aria-label="User menu"
        >
          <User className="h-5 w-5" />
        </Button>
      </SheetTrigger>

      <SheetContent className="border-border/50 bg-card/95 flex w-[350px] flex-col p-0 backdrop-blur-md sm:w-[400px]">
        <SheetHeader className="border-border/50 border-b p-4">
          <SheetTitle className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 flex h-10 w-10 items-center justify-center rounded-full">
                <User className="text-primary h-5 w-5" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium">{displayName}</p>
                <p className="text-muted-foreground text-xs">
                  {displaySubtitle}
                </p>
              </div>
            </div>
          </SheetTitle>
        </SheetHeader>

        {/* Tab Navigation */}
        <div className="border-border/50 flex border-b">
          <button
            className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === "account"
                ? "border-primary text-primary border-b-2"
                : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setActiveTab("account")}
          >
            Account
          </button>
          <button
            className={`relative flex-1 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === "notifications"
                ? "border-primary text-primary border-b-2"
                : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setActiveTab("notifications")}
          >
            <Bell className="mr-1.5 inline h-4 w-4" />
            Notifications
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden">
          <AnimatePresence mode="wait">
            {activeTab === "account" ? (
              <motion.div
                key="account"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="flex h-full flex-col p-4"
              >
                <div className="flex-1 space-y-2">
                  {/* Download Actions */}
                  <div className="space-y-2">
                    <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                      Downloads
                    </p>
                    <Button
                      variant="outline"
                      className="w-full justify-start gap-3 bg-transparent"
                      onClick={onDownloadAll}
                    >
                      <Download className="h-4 w-4" />
                      Download all shots
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start gap-3 bg-transparent"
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
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full cursor-pointer justify-start gap-3 bg-transparent",
                      )}
                      disabled={!!userData?.user}
                      onClick={handleLogout}
                    >
                      <LogOut className="h-4 w-4" />
                      Log out
                    </Button>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="outline"
                          className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive w-full justify-start gap-3 bg-transparent"
                        >
                          <Trash2 className="h-4 w-4" />
                          Delete account
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="border-border/50 bg-card/95 backdrop-blur-md">
                        <AlertDialogHeader>
                          <AlertDialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="text-destructive h-5 w-5" />
                            Delete Account
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            This action cannot be undone. This will permanently
                            delete your account and remove all your data,
                            including all screenshots and schedules.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={onDeleteAccount}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Delete Account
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
