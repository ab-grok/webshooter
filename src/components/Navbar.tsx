// Changes:
// - Mounted `UserControlsOverlay` with controlled `userControlsOpen` state and `userData` prop.
// - Fixed Visitor vs authenticated detection so Log in / Sign up remain accessible while the account drawer is visible.
// - Passed `onSuccess` to `Auth` to close the modal after successful login/signup.
// - Added `notepadOpen` state, desktop/mobile Notepad toggle buttons, and mounted `Notepad` drawer.
// src/components/Navbar.tsx
// TO DO: Can try animatePresence to animate exit of Auth/CronScheduler so that the h/w of components can be interpolated instead of changed instantly;
"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Camera,
  Clock,
  Download,
  LogIn,
  UserPlus,
  Menu,
  X,
  StickyNote,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type {
  handleDownload,
  siteData,
  timePeriod,
  unviewedType,
  userData,
} from "@/lib/types";
import Image from "next/image";
import SitesTab from "./SitesTab";
import Auth from "./Auth";
import { cn } from "@/lib/utils";
import CronScheduler from "./CronScheduler";
import { timing } from "./Shots";
import UserControlsOverlay from "./UserControlsOverlay";
import Notepad from "./Notepad";

export type modalState = "S" | "L" | "C" | "";
interface NavbarProps {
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
  // TODO: Add user info prop when auth is implemented
}

function Navbar({
  sitesData,
  currId,
  userData,
  allSitesUnvieweds,
  localUnviewed, //shotIds[]
  selectedSite,
  sitesLoading,
  onAddSite,
  onSelectSite,
  setSelectedShots,
  onDownloadCurrShotAndAfter,
  onDownloadCurrShotAndBefore,
  onDownloadSelectedShots,
  onDownloadUnviewedBeforeCurr,
  onDownloadUnviewedAfterCurr,
  onDownloadTimePeriod,
  onDeleteSelectedShots,
  onSelectedShotsViewed,
}: NavbarProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [userControlsOpen, setUserControlsOpen] = useState(false);
  // Controls open/close visibility of the Notepad drawer from desktop and mobile Navbar toggles.
  const [notepadOpen, setNotepadOpen] = useState(false);
  const [modalState, setModalState] = useState<modalState>("");
  const [siteData, setSiteData] = useState<siteData>();
  const [resetForm, setResetForm] = useState(0); // set to true after scheduling cron on sign up
  const navbarRef = useRef<HTMLDivElement>(null);

  // Create button for Clear Shots that is only active when shots are selected."S
  // set all selectedShots to null
  const clearSelectedShots = useCallback(() => {
    setSelectedShots([]);
  }, []);

  //recomputes per site or allUnviewed.unvieweds change -- useMemo prevents irrelevant recomputes from component rerenders and other allUnviewed changes
  const selectedSiteUnviewed = useMemo(() => {
    return allSitesUnvieweds.find((s) => s.site == selectedSite?.site);
  }, [selectedSite?.site, allSitesUnvieweds]);

  //number of unviewd shots in db from curren selection.
  const dbUnviewedCurrAndBefore = useMemo(() => {
    const curr = (currId?.last || 0) + 1;
    return selectedSiteUnviewed?.unvieweds.filter((s) => s < curr).length || 0;
  }, [selectedSiteUnviewed]);

  //number of unviewd shots in db after current selection.
  const dbUnviewedCurrAndAfter = useMemo(() => {
    const curr = (currId?.first || 0) - 1;
    return selectedSiteUnviewed?.unvieweds.filter((s) => s > curr).length || 0;
  }, [selectedSiteUnviewed]);

  //number of unviewd shots after current selection in local render.
  const localUnviewedCurrAndAfter = useMemo(() => {
    const curr = (currId?.first || 0) - 1;
    return localUnviewed?.filter((s) => s > curr).length || 0;
  }, [localUnviewed]);

  //number of unviewd shots before current selection in local render.
  const localUnviewedCurrAndBefore = useMemo(() => {
    const curr = (currId?.last || 0) + 1;
    return localUnviewed?.filter((s) => s < curr).length || 0;
  }, [localUnviewed]);

  const isAuthenticated = Boolean(
    userData?.user && userData.user !== "Visitor",
  );

  useEffect(() => {
    if (!modalState || !navbarRef.current) return;

    function dismiss(e: MouseEvent | TouchEvent) {
      const t = e.target as HTMLElement;
      // Q: WHat's '.closest()' and its argument mean?
      const outerEl = t.closest('[data-slot="select-content"]');
      const innerEl = navbarRef.current?.contains(e.target as Node);
      // const el

      console.log("Navbar e.target: ", t.tagName);
      if (t.tagName == "HTML") return;
      if (!outerEl && !innerEl) setModalState("");
    }

    document.addEventListener("mousedown", dismiss);
    document.addEventListener("touchstart", dismiss);

    console.log("In useEffect; ModalState: ", modalState);
    return () => {
      document.removeEventListener("mousedown", dismiss);
      document.removeEventListener("touchstart", dismiss);
    };
  }, [modalState]);

  return (
    <motion.header
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      layout
      ref={navbarRef}
      className="border-border/50 from-background to-background2 sticky top-0 z-50 border-x border-b bg-linear-180 backdrop-blur-md"
    >
      <AnimatePresence>
        {modalState && (
          <motion.div
            // This coponent runs onDisiss on click out;
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ ...timing, damping: 10 }}
            layout
            className={cn(
              //backdrop-blur does not work here, why so, Is it something to do with the absolute positioning -- trace the root of the commponent for certainty?
              "backdrop-blur-4xl absolute top-20 left-1/2 z-50 -translate-x-1/2 rounded-4xl",
              modalState == "L"
                ? "lg:left-300"
                : modalState == "S"
                  ? "lg:left-320"
                  : "lg:left-200",
            )}
          >
            {modalState == "S" || modalState == "L" ? (
              <Auth
                signUp={modalState == "S"}
                logIn={modalState == "L"}
                onSuccess={() => setModalState("")}
              />
            ) : (
              modalState == "C" && (
                <CronScheduler
                  userData={userData}
                  siteData={siteData}
                  resetForm={resetForm}
                  setSiteData={setSiteData}
                  setResetForm={setResetForm}
                  setModalState={setModalState}
                />
              )
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <div className="mx-auto flex h-16 max-w-7xl cursor-pointer items-center justify-between px-4 select-none">
        {/* Logo */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          whileHover={{ y: -5 }}
          transition={{ type: "spring", stiffness: 80, damping: 5 }}
          className="flex items-center gap-2"
        >
          <div className="bg-primary/10 flex h-9 w-9 items-center justify-center rounded-lg">
            <Image
              src="/webshooter.png"
              width={50}
              height={50}
              alt="WebShooter logo"
            />
          </div>
          <span className="text-lg font-semibold tracking-tight">
            Web Shooter
          </span>
        </motion.div>
        {/* Desktop Navigation */}
        <div className="hidden items-center gap-4 md:flex">
          {/* Site Switcher */}
          <SitesTab
            sitesData={sitesData}
            selectedSite={selectedSite}
            onSelectSite={onSelectSite}
            allSitesUnvieweds={allSitesUnvieweds}
            sitesLoading={sitesLoading}
            selectedSiteUnviewed={selectedSiteUnviewed}
            onAddNew={onAddSite}
          />

          {/* Quick Actions */}
          <Button
            variant="ghost"
            size="sm"
            asChild
            onClick={() => setModalState((m) => (m != "C" ? "C" : ""))}
            className="hoverButtonBox gap-2"
          >
            <p>
              <Clock className="h-4 w-4" />
              <span>Scheduler</span>
            </p>
          </Button>

          {/* Notepad drawer toggle button: opens/closes the user's autosaving Notepad */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setNotepadOpen((prev) => !prev)}
            aria-expanded={notepadOpen}
            className="hoverButtonBox gap-2"
          >
            <StickyNote className="h-4 w-4" />
            <span>Notepad</span>
          </Button>

          {/* use DropDownMenu: Download Db shots > `23 shots after current` ; `34 shots before current`  */}

          {(dbUnviewedCurrAndBefore || 0) > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                onDownloadUnviewedBeforeCurr({ unique: Date.now() })
              }
              className="border-primary/50 text-primary hover:bg-primary/10 gap-2 bg-transparent"
            >
              <Download className="h-4 w-4" />
              <span>
                Download{" "}
                <span className="h-fit w-fit rounded-full bg-red-500 p-1 shadow-sm">
                  {" "}
                  {dbUnviewedCurrAndBefore}
                </span>{" "}
                db unviewed shots
              </span>
            </Button>
          )}

          {/* set download buttons */}

          {/* Auth Buttons */}
          {!isAuthenticated && (
            <div className="flex items-center gap-2">
              <Button
                onClick={() => {
                  console.log("Log in clicked; modalState: ", modalState);
                  setModalState((m) => (m != "L" ? "L" : ""));
                }}
                variant="ghost"
                size="sm"
                className="cursor-pointer gap-2 active:scale-x-105"
              >
                <LogIn className="h-4 w-4" />
                <span>Log in</span>
              </Button>
              <Button
                onClick={() => setModalState((m) => (m != "S" ? "S" : ""))}
                size="sm"
                className="hover:bg-button1 cursor-pointer gap-2 active:scale-x-105"
              >
                <UserPlus className="h-4 w-4" />
                <span>Sign up</span>
              </Button>
            </div>
          )}

          <UserControlsOverlay
            open={userControlsOpen}
            onOpenChange={setUserControlsOpen}
            userData={userData}
          />
          {/* Controlled Notepad drawer sharing Navbar toggle state */}
          <Notepad
            open={notepadOpen}
            onOpenChange={setNotepadOpen}
            userData={userData}
          />
        </div>

        {/* Mobile Menu -- Should be removed and the Destop adapted. Or perhaps still used but then adapted away from this current look*/}
        {/* Do not use this (a different layout for mobile): Only reduce content on Navbar using icons only interaction.  */}
        <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
          <SheetTrigger asChild className="md:hidden">
            <Button variant="ghost" size="icon">
              {isMobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className="border-border/50 bg-card/95 w-[280px] backdrop-blur-md"
          >
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <Camera className="text-primary h-5 w-5" />
                Web Shooter
              </SheetTitle>
            </SheetHeader>

            <div className="mt-6 flex flex-col gap-4">
              {/* Site Switcher */}
              <div>
                <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wider uppercase">
                  Sites
                </p>
                <SitesTab
                  sitesData={sitesData}
                  selectedSite={selectedSite}
                  sitesLoading={sitesLoading}
                  selectedSiteUnviewed={selectedSiteUnviewed}
                  allSitesUnvieweds={allSitesUnvieweds}
                  onSelectSite={(site) => {
                    onSelectSite(site);
                    setIsMobileMenuOpen(false);
                  }}
                  onAddNew={onAddSite}
                />
              </div>

              {/* Navigation Links */}
              {/* The AUTH routes here don't work. I use Auth components instead */}
              <div className="flex flex-col gap-2">
                <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wider uppercase">
                  Navigation
                </p>
                <Button
                  variant="ghost"
                  className="justify-start gap-2"
                  asChild
                  onClick={() => setIsMobileMenuOpen(false)}
                >
                  {/* change to cron component: popover, dialog, (implememting login as a component that pops right under the button on click -- is it a modal I need? What's the right component? ) */}
                  <Clock className="h-4 w-4" />
                  Cron Scheduler
                </Button>

                {/* Mobile Notepad toggle: closes the sheet menu and opens the Notepad drawer */}
                <Button
                  variant="ghost"
                  className="justify-start gap-2"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setNotepadOpen(true);
                  }}
                >
                  <StickyNote className="h-4 w-4" />
                  Notepad
                </Button>

                {(dbUnviewedCurrAndBefore || 0) > 0 && (
                  <Button
                    variant="ghost"
                    className="text-primary justify-start gap-2"
                    onClick={() => {
                      onDownloadCurrShotAndBefore({ unique: Date.now() });
                      setIsMobileMenuOpen(false);
                    }}
                  >
                    <Download className="h-4 w-4" />
                    Download{" "}
                    <span className="h-fit w-fit rounded-full bg-red-500 p-1 shadow-sm">
                      {" "}
                      {dbUnviewedCurrAndBefore}
                    </span>{" "}
                    db unviewed shots
                  </Button>
                )}
              </div>

              {/* Auth Section */}
              <div className="border-border/50 flex flex-col gap-2 border-t pt-4">
                {!isAuthenticated && (
                  <>
                    <Button
                      variant="ghost"
                      className="justify-start gap-2"
                      asChild
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      {/* Change to hover + popover card */}
                      <Link href="/login">
                        <LogIn className="h-4 w-4" />
                        Log in
                      </Link>
                    </Button>
                    <Button
                      className="justify-start gap-2"
                      asChild
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      <Link href="/signup">
                        <UserPlus className="h-4 w-4" />
                        Sign up
                      </Link>
                    </Button>
                  </>
                )}
                <Button
                  variant="ghost"
                  className="justify-start"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setUserControlsOpen(true);
                  }}
                >
                  Account Settings
                </Button>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </motion.header>
  );
}

export default React.memo(Navbar);
