"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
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
  LayoutGrid,
  LayoutDashboard,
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
import SitesTab from "./SitesTab";
import Auth from "./Auth";
import CronScheduler from "./CronScheduler";
import { timing } from "./Shots";
import UserControlsOverlay from "./UserControlsOverlay";
import Notepad from "./Notepad";
import { cn } from "@/lib/utils";

export type modalState = "S" | "L" | "C" | "";
export type galleryMode = "Swiper" | "Masonry";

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
  galleryMode: galleryMode;
  setGalleryMode: (fn: ((p: galleryMode) => galleryMode) | galleryMode) => void;
  showNavbar: boolean;
  // TODO: Add userData prop when auth is implemented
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
  galleryMode,
  setGalleryMode,
  showNavbar,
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
    return selectedSiteUnviewed?.unvieweds.filter((u) => u < curr).length || 0;
  }, [selectedSiteUnviewed]);

  // number of unviewd shots in db after current selection.
  const dbUnviewedCurrAndAfter = useMemo(() => {
    const curr = (currId?.first || 0) - 1;
    return selectedSiteUnviewed?.unvieweds.filter((u) => u > curr).length || 0;
  }, [selectedSiteUnviewed]);

  //number of unviewd shots after current selection in local render.
  const localUnviewedCurrAndAfter = useMemo(() => {
    const curr = (currId?.first || 1) - 1;

    return localUnviewed?.filter((u) => u > curr)?.length || 0;
  }, [localUnviewed]);

  //number of unviewd shots before current selection in local render.
  const localUnviewedCurrAndBefore = useMemo(() => {
    const curr = (currId?.last || 0) + 1;
    return localUnviewed?.filter((u) => u < curr)?.length || 0;
  }, [localUnviewed]);

  const isAuthenticated = Boolean(
    userData?.user && userData.user !== "Visitor",
  );

  function handleGallerySwitch() {
    setGalleryMode((p) => (p == "Swiper" ? "Masonry" : "Swiper"));

    //Masonry <-> Swiper switch logic
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        ref={navbarRef}
        className="border-border/50 bg-gradient-accent rounded-full shadow-lg backdrop-blur-md"
        initial={{ y: -20 }}
        animate={showNavbar ? { opacity: 1, y: 0 } : { opacity: 0.5, y: -20 }}
        exit={{ y: -20 }}
        transition={{
          type: "spring",
          stiffness: 100,
          damping: 15,
          duration: 2,
        }}
      >
        {/* Floating card that switches between Scheduler, Sign up, and Log in states */}
        <AnimatePresence>
          {modalState && (
            <motion.div
              // This component runs onDisiss on click out;
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ ...timing, damping: 10 }}
              layout
              className={cn(
                "glass-elevated absolute top-20 left-1/2 z-50 -translate-x-1/2 rounded-4xl",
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
        <div className="mx-auto flex h-16 w-full max-w-7xl cursor-pointer items-center justify-between px-4 select-none">
          {/* Desktop Navigation */}
          <div className="hidden items-center gap-4 md:flex">
            {/* Gallery Mode Toggle Button - First position */}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleGallerySwitch}
              className="animated-conic-border gap-2 px-3 py-1.5 transition-all duration-300"
            >
              {galleryMode === "Swiper" ? (
                <>
                  <LayoutDashboard className="mr-1 h-4 w-4" />
                  <span className="text-sm font-medium">Swiper</span>
                </>
              ) : (
                <>
                  <LayoutGrid className="mr-1 h-4 w-4" />
                  <span className="text-sm font-medium">Masonry</span>
                </>
              )}
            </Button>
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
                // variant="glass-primary"
                size="sm"
                onClick={() =>
                  onDownloadUnviewedBeforeCurr({ unique: Date.now() })
                }
                className="gap-2"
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
                  variant="default"
                  size="sm"
                  className="gap-2"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Log in</span>
                </Button>
                <Button
                  // variant="neon-accent"
                  size="sm"
                  onClick={() => setModalState((m) => (m != "S" ? "S" : ""))}
                  className="gap-2"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Sign up</span>
                </Button>
              </div>
            )}
            {/* UserControlsOverlay */}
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
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

export default React.memo(Navbar);
