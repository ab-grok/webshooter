/**
 * Changes:
 * - Replaced the horizontal header controls with a collapsible vertical menu.
 * - Added hover expansion, mobile tap expansion, pinning, and grouped actions.
 * - Added a persistent light/dark theme action beside the bottom menu control.
 * - Preserved the page-owned gallery mode and existing site, account, and utility controls.
 * - Uses a consistent modal surface and distinct state-colored breathing glows.
 * - Added an explicit Sliding-Window close action, wired the account sheet trigger, and integrated the ParticleText logo.
 * Why: Keep authentication and scheduling sheets visually related without obscuring their different purposes.
 * Edge Case: Closing the scheduler/auth window clears its pending schedule; touch uses the same pointer/click actions.
 */
"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Clock,
  Download,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  Menu,
  Moon,
  Pin,
  StickyNote,
  Sun,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import type {
  handleDownload,
  siteData,
  timePeriod,
  unviewedType,
  userData,
} from "@/lib/types";
import type { GalleryMode } from "@/lib/galleryMode";
import SitesTab from "./SitesTab";
import Auth from "./Auth";
import CronScheduler from "./CronScheduler";
import { timing } from "./Shots";
import UserControlsOverlay from "./UserControlsOverlay";
import Notepad from "./Notepad";
import ParticleText from "./ParticleText";
import { cn } from "@/lib/utils";

export type modalState = "S" | "L" | "C" | "";

/**
 * What: Defines the shared controls and callbacks used by the vertical menu.
 * Why: The menu requests actions while page.tsx retains ownership of gallery state.
 */
export interface NavbarProps {
  sitesLoading: boolean;
  sitesData: siteData[] | undefined;
  selectedSite: siteData | undefined;
  allSitesUnvieweds: unviewedType[];
  localUnviewed: number[] | undefined;
  userData: userData | undefined;
  currId?: { first: number | undefined; last: number | undefined };
  setSelectedShots: (selectedShots: []) => void;
  onSelectSite: (site: siteData) => void;
  onAddSite: () => void;
  handleRefresh: () => void;
  onDownloadCurrShotAndAfter: (n: handleDownload) => void;
  onDownloadCurrShotAndBefore: (n: handleDownload) => void;
  onDownloadSelectedShots: (n: number) => void;
  onDownloadUnviewedBeforeCurr: (n: handleDownload) => void;
  onDownloadUnviewedAfterCurr: (n: handleDownload) => void;
  onDownloadTimePeriod: (n: timePeriod) => void;
  onDeleteSelectedShots: (n: number) => void;
  onSelectedShotsViewed: (n: number) => void;
  galleryMode: GalleryMode;
  setGalleryMode: (
    fn: ((previous: GalleryMode) => GalleryMode) | GalleryMode,
  ) => void;
}

/**
 * What: Keeps menu actions aligned and named in both expanded and icon-only states.
 * Why: One button pattern preserves keyboard and screen-reader access as labels collapse.
 * Edge Case: A badge remains visible in the rail when its descriptive label is hidden.
 */
interface MenuActionProps {
  icon: React.ReactNode;
  label: string;
  ariaLabel?: string;
  expanded: boolean;
  onClick: () => void;
  badge?: number;
  disabled?: boolean;
  pressed?: boolean;
  hasPopup?: React.AriaAttributes["aria-haspopup"];
  expandedPanel?: boolean;
}

function MenuAction({
  icon,
  label,
  ariaLabel,
  expanded,
  onClick,
  badge,
  disabled = false,
  pressed,
  hasPopup,
  expandedPanel,
}: MenuActionProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel ?? label}
      aria-pressed={pressed}
      aria-haspopup={hasPopup}
      aria-expanded={expandedPanel}
      title={expanded ? undefined : label}
      className={cn(
        "menubar-item text-muted-foreground hover:text-foreground relative h-11 w-full rounded-xl",
        expanded ? "justify-start gap-3 px-3" : "justify-center px-0",
      )}
    >
      <span className="flex size-5 shrink-0 items-center justify-center">
        {icon}
      </span>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.span
            initial={{ opacity: 0, x: -5 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -5 }}
            transition={{ duration: 0.14 }}
            className="min-w-0 flex-1 truncate text-left"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
      {badge !== undefined && !expanded && (
        <span className="bg-primary text-primary-foreground absolute top-0 right-0 flex min-h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
      {badge !== undefined && expanded && (
        <span className="bg-primary/15 text-primary ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold">
          {badge}
        </span>
      )}
    </Button>
  );
}

/**
 * What: Labels each menu section when expanded and separates sections in the icon rail.
 * Why: Keep navigation groups scannable without spending rail width on hidden text.
 */
function MenuSectionHeading({
  label,
  expanded,
}: {
  label: string;
  expanded: boolean;
}) {
  return (
    <div className="flex h-7 items-center px-3">
      {expanded ? (
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="text-muted-foreground text-[10px] font-semibold tracking-[0.16em] uppercase"
        >
          {label}
        </motion.span>
      ) : (
        <span
          className="bg-border/70 mx-auto h-px w-8"
          aria-hidden="true"
          title={label}
        />
      )}
    </div>
  );
}

function Navbar({
  sitesData,
  currId,
  userData,
  allSitesUnvieweds,
  selectedSite,
  sitesLoading,
  onAddSite,
  onSelectSite,
  setSelectedShots,
  onDownloadUnviewedBeforeCurr,
  galleryMode,
  setGalleryMode,
}: NavbarProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [hasMounted, setHasMounted] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isPointerOver, setIsPointerOver] = useState(false);
  const [userControlsOpen, setUserControlsOpen] = useState(false);
  const [notepadOpen, setNotepadOpen] = useState(false);
  const [modalState, setModalState] = useState<modalState>("");
  const [siteData, setSiteData] = useState<siteData>();
  const [resetForm, setResetForm] = useState(0);

  const isExpanded =
    !notepadOpen &&
    !userControlsOpen &&
    (isPinned || isPointerOver || isMobileMenuOpen);
  // What: Wait until hydration before showing the stored theme's action label.
  // Why: NextThemes reads localStorage on the client, which can differ from server output.
  // Edge Case: Before mount, render the configured dark default consistently.
  useEffect(() => {
    setHasMounted(true);
  }, []);

  const isDarkTheme = !hasMounted || resolvedTheme !== "light";

  const clearSelectedShots = useCallback(() => {
    setSelectedShots([]);
    setIsMobileMenuOpen(false);
  }, [setSelectedShots]);

  const selectedSiteUnviewed = useMemo(
    () => allSitesUnvieweds.find((site) => site.site === selectedSite?.site),
    [allSitesUnvieweds, selectedSite?.site],
  );

  const dbUnviewedCurrAndBefore = useMemo(() => {
    const currentId = (currId?.last || 0) + 1;
    return (
      selectedSiteUnviewed?.unvieweds.filter((id) => id < currentId).length || 0
    );
  }, [currId?.last, selectedSiteUnviewed]);

  const hasSelection =
    currId?.first !== undefined || currId?.last !== undefined;
  const isAuthenticated = Boolean(
    userData?.user && userData.user !== "Visitor",
  );

  const handleGallerySwitch = useCallback(() => {
    setGalleryMode((previous) =>
      previous === "swiper" ? "masonry" : "swiper",
    );
    setIsMobileMenuOpen(false);
  }, [setGalleryMode]);

  // What: Toggle between the two supported explicit themes.
  // Why: Keep theme changes persistent through next-themes without altering menu state.
  // Edge Case: Before hydration, assume dark because it is the configured default.
  const handleThemeToggle = useCallback(() => {
    setTheme(isDarkTheme ? "light" : "dark");
    setIsMobileMenuOpen(false);
  }, [isDarkTheme, setTheme]);

  const handlePinToggle = useCallback(() => {
    const nextPinned = !isPinned;
    setIsPinned(nextPinned);
    if (!nextPinned) setIsMobileMenuOpen(false);
  }, [isPinned]);

  const handlePointerEnter = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse") setIsPointerOver(true);
  };

  const handlePointerLeave = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse") setIsPointerOver(false);
  };

  const openScheduler = () => {
    setNotepadOpen(false);
    setUserControlsOpen(false);
    setModalState((previous) => (previous !== "C" ? "C" : ""));
    setIsMobileMenuOpen(false);
  };

  const openLogin = () => {
    setNotepadOpen(false);
    setUserControlsOpen(false);
    setModalState((previous) => (previous !== "L" ? "L" : ""));
    setIsMobileMenuOpen(false);
  };

  const openSignup = () => {
    setNotepadOpen(false);
    setUserControlsOpen(false);
    setModalState((previous) => (previous !== "S" ? "S" : ""));
    setIsMobileMenuOpen(false);
  };

  const toggleNotepad = () => {
    setUserControlsOpen(false);
    setNotepadOpen((previous) => !previous);
    setIsMobileMenuOpen(false);
  };

  // What: Close the active overlay when its explicit dismiss button is activated.
  // Why: Discard any temporary scheduler input when the user exits this modal.
  // Edge Case: Authentication entered after scheduling is also canceled when closing the window.
  const closeSlidingWindow = () => {
    setModalState("");
    setSiteData(undefined);
  };

  // What: Keep the two menu-adjacent sheets mutually exclusive.
  // Why: Prevent sheets from overlapping when switching between Notes and User Controls.
  // Edge Case: Closing via the sheet overlay only updates the corresponding controlled state.
  const handleUserControlsOpenChange = (open: boolean) => {
    setUserControlsOpen(open);
    if (open) {
      setNotepadOpen(false);
      setIsMobileMenuOpen(false);
    }
  };

  return (
    <>
      <motion.nav
        aria-label="Main navigation"
        initial={false}
        animate={{ width: isExpanded ? 272 : 64 }}
        transition={{ type: "spring", stiffness: 280, damping: 28 }}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        className="h-full max-h-full min-h-0"
      >
        <div className="border-border/60 text-foreground flex h-full min-h-0 flex-col overflow-hidden rounded-[1.75rem] border bg-white p-2 shadow-2xl backdrop-blur-2xl dark:bg-black">
          <div
            className={cn(
              "flex h-12 shrink-0 items-center gap-3 px-1",
              isExpanded ? "justify-between" : "justify-center",
            )}
          >
            {/* App Logo and Label */}
            <Link
              href="/"
              aria-label="WebShooter home"
              title={isExpanded ? undefined : "WebShooter"}
              className={cn(
                "focus-visible:ring-primary flex min-w-0 items-center gap-3 rounded-xl outline-none focus-visible:ring-2",
                isExpanded ? "flex-1" : "justify-center",
              )}
            >
              <span className="bg-primary/10 flex size-9 shrink-0 items-center justify-center rounded-xl">
                <Image
                  src="/webshooter.png"
                  width={32}
                  height={32}
                  alt=""
                  priority
                  className="size-8 object-contain"
                />
              </span>
              {/* What: Render the label as an accessible particle-text animation.
                  Why: Give the expanded menu logo a subtle, interactive branded treatment.
                  Edge Case: The component honors reduced-motion preferences and pointer input includes touch. */}
              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.span
                    initial={{ opacity: 0, x: -5 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -5 }}
                    transition={{ duration: 0.14 }}
                    className="min-w-0 flex-1"
                  >
                    <ParticleText
                      text="Web Shooter"
                      fontSize="3rem"
                      fontWeight={500}
                      density={0.3}
                      particleSize={2}
                      highlightColor="var(--primary)"
                      className="navbar-particle-labelDel"
                    />
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsMobileMenuOpen((previous) => !previous)}
              aria-label={isMobileMenuOpen ? "Collapse menu" : "Expand menu"}
              aria-expanded={isMobileMenuOpen}
              className="menubar-item size-9 shrink-0 md:hidden"
            >
              {isMobileMenuOpen ? (
                <X className="size-4" />
              ) : (
                <Menu className="size-4" />
              )}
            </Button>
          </div>

          <div className="bg-border/50 my-2 h-px shrink-0" />

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-1 pb-2">
            <section aria-label="Gallery">
              <MenuSectionHeading label="Gallery" expanded={isExpanded} />
              <div className="space-y-1">
                <MenuAction
                  icon={
                    galleryMode === "swiper" ? (
                      <LayoutDashboard className="size-4" />
                    ) : (
                      <LayoutGrid className="size-4" />
                    )
                  }
                  label={galleryMode === "swiper" ? "Swiper" : "Masonry"}
                  ariaLabel={`Gallery mode is ${galleryMode}; switch to ${galleryMode === "swiper" ? "masonry" : "swiper"}`}
                  expanded={isExpanded}
                  onClick={handleGallerySwitch}
                  pressed={galleryMode === "masonry"}
                />
                <SitesTab
                  sitesData={sitesData}
                  selectedSite={selectedSite}
                  onSelectSite={(site) => {
                    onSelectSite(site);
                    setIsMobileMenuOpen(false);
                  }}
                  allSitesUnvieweds={allSitesUnvieweds}
                  sitesLoading={sitesLoading}
                  selectedSiteUnviewed={selectedSiteUnviewed}
                  onAddNew={() => {
                    onAddSite();
                    setIsMobileMenuOpen(false);
                  }}
                  compact={!isExpanded}
                />
              </div>
            </section>

            <section aria-label="Shots">
              <MenuSectionHeading label="Shots" expanded={isExpanded} />
              <div className="space-y-1">
                <MenuAction
                  icon={<X className="size-4" />}
                  label="Clear selection"
                  expanded={isExpanded}
                  onClick={clearSelectedShots}
                  disabled={!hasSelection}
                />
                {dbUnviewedCurrAndBefore > 0 && (
                  <MenuAction
                    icon={<Download className="size-4" />}
                    label="Download database unviewed shots"
                    expanded={isExpanded}
                    onClick={() => {
                      onDownloadUnviewedBeforeCurr({ unique: Date.now() });
                      setIsMobileMenuOpen(false);
                    }}
                    badge={dbUnviewedCurrAndBefore}
                  />
                )}
              </div>
            </section>

            <section aria-label="Tools">
              <MenuSectionHeading label="Tools" expanded={isExpanded} />
              <div className="space-y-1">
                <MenuAction
                  icon={<Clock className="size-4" />}
                  label="Scheduler"
                  expanded={isExpanded}
                  onClick={openScheduler}
                />
                <MenuAction
                  icon={<StickyNote className="size-4" />}
                  label="Notepad"
                  expanded={isExpanded}
                  onClick={toggleNotepad}
                  pressed={notepadOpen}
                />
              </div>
            </section>

            <section aria-label="Account">
              <MenuSectionHeading label="Account" expanded={isExpanded} />
              {!isAuthenticated && (
                <div className="space-y-1">
                  <MenuAction
                    icon={<LogIn className="size-4" />}
                    label="Log in"
                    expanded={isExpanded}
                    onClick={openLogin}
                  />
                  <MenuAction
                    icon={<UserPlus className="size-4" />}
                    label="Sign up"
                    expanded={isExpanded}
                    onClick={openSignup}
                  />
                </div>
              )}
              <UserControlsOverlay
                open={userControlsOpen}
                onOpenChange={handleUserControlsOpenChange}
                userData={userData}
                trigger={
                  <MenuAction
                    icon={<UserRound className="size-4" />}
                    label="User controls"
                    expanded={isExpanded}
                    onClick={() => undefined}
                    hasPopup="dialog"
                    expandedPanel={userControlsOpen}
                  />
                }
              />
            </section>
          </div>

          <div className="border-border/50 mt-auto shrink-0 border-t pt-2">
            {/* What: Keep the theme control pinned with the menu lock action.
                Why: The user can reach theme switching even when the menu content scrolls.
                Edge Case: Labels and icons remain usable in both expanded and collapsed states. */}
            <MenuAction
              icon={
                isDarkTheme ? (
                  <Sun className="size-4" />
                ) : (
                  <Moon className="size-4" />
                )
              }
              label={isDarkTheme ? "Light theme" : "Dark theme"}
              ariaLabel={`Switch to ${isDarkTheme ? "light" : "dark"} theme`}
              expanded={isExpanded}
              onClick={handleThemeToggle}
              pressed={!isDarkTheme}
            />
            <MenuAction
              icon={
                <Pin
                  className={cn(
                    "size-4 transition-transform",
                    isPinned && "text-primary rotate-45",
                  )}
                />
              }
              label={isPinned ? "Unlock menu" : "Lock menu"}
              ariaLabel={isPinned ? "Unlock menu" : "Lock menu"}
              expanded={isExpanded}
              onClick={handlePinToggle}
              pressed={isPinned}
            />
          </div>
        </div>
      </motion.nav>

      <AnimatePresence>
        {modalState && (
          <motion.div
            id="Sliding-Window"
            data-state={modalState}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ ...timing, damping: 18 }}
            layout
            className={cn(
              // What: Keep one opaque theme-aware surface for sign-up, sign-in, and scheduler states.
              // Why: Avoid state-specific glass colors competing with the content.
              // Edge Case: State-specific glow classes affect the border and shadow, not the base fill.
              "sliding-window border-border/60 text-foreground fixed top-1/2 left-1/2 z-[70] max-h-[calc(100dvh-2rem)] w-[min(42vw,48rem)] -translate-x-1/2 -translate-y-1/2 scrollbar-none overflow-x-hidden overflow-y-auto rounded-4xl border bg-white shadow-2xl max-md:w-[min(92vw,48rem)] dark:bg-black",
              modalState === "S"
                ? "sliding-window-signup"
                : modalState === "L"
                  ? "sliding-window-login"
                  : "sliding-window-scheduler",
            )}
          >
            {/* What: Provide an obvious exit action on every Sliding-Window state.
                Why: Pointer, touch, and keyboard users can dismiss without relying on backdrop behavior.
                Edge Case: Closing sign-in clears the pending scheduler data rather than resuming it later. */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close window"
              onClick={closeSlidingWindow}
              className="absolute top-2 right-2 z-20 size-9 rounded-full"
            >
              <X className="size-4" />
            </Button>
            {modalState === "S" || modalState === "L" ? (
              <Auth
                signUp={modalState === "S"}
                logIn={modalState === "L"}
                onSuccess={() => {
                  // What: Return to the scheduler when sign-in follows a pending schedule.
                  // Why: Preserve the user's site and cron inputs across the Auth component swap.
                  // Edge Case: Direct sign-in/sign-up without pending schedule still closes the window.
                  setModalState(modalState === "L" && siteData ? "C" : "");
                }}
              />
            ) : (
              <CronScheduler
                userData={userData}
                siteData={siteData}
                resetForm={resetForm}
                setSiteData={setSiteData}
                setResetForm={setResetForm}
                setModalState={setModalState}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <Notepad
        open={notepadOpen}
        onOpenChange={(open) => {
          setNotepadOpen(open);
          if (open) {
            setUserControlsOpen(false);
            setIsMobileMenuOpen(false);
          }
        }}
        userData={userData}
      />
    </>
  );
}

export default React.memo(Navbar);
