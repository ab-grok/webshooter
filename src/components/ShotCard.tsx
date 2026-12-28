/**
 * Changes:
 * - Added a TiltedCard 3D wrapper, active-card breathing glow, and animated selected border.
 * - Expanded the viewed indicator into a hover label and surfaced site/date details.
 * - Preserved existing click, selection, download, copy, and viewed actions.
 * - Kept resting shadows neutral and added a colored hover/selection highlight.
 * Why: Reserve glow for active interaction while preserving the selected border.
 * Edge Case: The viewer-active card keeps its existing breathing glow while hovered.
 */

"use client";

import React from "react";
import Image from "next/image";
import { useState, useCallback } from "react";
import { motion } from "framer-motion";
import { Eye, Download, Copy, Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import TiltedCard from "./TiltedCard";
import { formatRelativeTime } from "@/lib/dateformatter";
import type {
  dCacheReturn,
  delShotType,
  getUrlBlob,
  handleViewed,
  selectedShot,
  shotData,
} from "@/lib/types";
import { useDownloader } from "@/lib/downloader";
import { filterPromise } from "./Shots";
import { useErrContext } from "@/app/(main)/ErrContext";

interface ShotCardProps {
  site: string;
  shot: shotData;
  isOpen?: boolean;
  isSelected?: boolean;
  onOpened: (shot: shotData) => void;
  onViewed: ({ id }: handleViewed) => Promise<void>;
  onDelete: ({ ids }: delShotType) => void;
  toggleSelect: ({}: selectedShot) => void;
  getUrlBlob: ({ key, date }: getUrlBlob) => dCacheReturn;
  localId: number;
}

function ShotCard({
  shot,
  isOpen = false,
  isSelected = false,
  onOpened,
  onViewed,
  site,
  onDelete,
  toggleSelect,
  localId,
  getUrlBlob,
}: ShotCardProps) {
  const [markingViewed, setMarkingViewed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localViewed, setLocalViewed] = useState(shot.viewed);
  const isViewed = localViewed || shot.viewed;
  const { download, openInNewTab } = useDownloader();
  const { setErrBody } = useErrContext();

  const markViewed = useCallback(
    //for manual setting of viewed -- viewed sets onOpened
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (markingViewed || isViewed) return;

      setMarkingViewed(true);
      try {
        onViewed({ id: shot.id });
        setLocalViewed(true);
      } catch (e) {
        console.error("In markViewed:", e);
      } finally {
        setMarkingViewed(false);
      }
    },
    [markingViewed, isViewed, onViewed, shot.id],
  );

  const downloadShot = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation(); //prevent this click from triggering card's onClick
      const s = await filterPromise([
        getUrlBlob({ url: shot.shotUrl, key: shot.shotKey, date: shot.date }),
      ]);

      const { error } = await download(s);

      if (error) setErrBody({ msg: error, label: "Download Shot Error!" });
    },
    [download, getUrlBlob, setErrBody, shot.date, shot.shotKey, shot.shotUrl],
  );

  //Calls getUrlBlob for html and writes to clipboard!
  const copyHtml = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      try {
        const hProp1 = { url: shot.htmlUrl, key: shot.htmlKey };
        const hProp2 = { ...hProp1, isHtml: true, date: shot.date };
        const html = await getUrlBlob(hProp2);
        if (!html) throw new Error("getUrlBlob did not return Html!");
        await navigator.clipboard.writeText(html.fileData as string);
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      } catch (e: any) {
        console.error("in ShotCard, copyHtml: Failed to copy HTML:", e);
        setErrBody({
          msg: e instanceof Error ? e.message : String(e),
          label: "Copy Html Error!",
        });
      }
    },
    [getUrlBlob, setErrBody, shot.date, shot.htmlKey, shot.htmlUrl],
  );

  //done: set to button/ context menu
  const openHtmlInNewPage = useCallback(
    async (e: React.MouseEvent) => {
      //call downloader passing html as text/plain or perhaps there's a type for that
      e.stopPropagation();
      try {
        const hProp0 = { url: shot.htmlUrl, key: shot.htmlKey };
        const hProp1 = { ...hProp0, date: shot.date, isHtml: true };

        const html = await getUrlBlob(hProp1);
        if (!html) throw new Error("Could not get HTML from Download Cache!");
        const { error } = await openInNewTab(html);
        if (error) throw new Error(String(error));
      } catch (e) {
        console.error("Failed to open html in newpage: ", e);
        //setError
      }
    },
    [getUrlBlob, openInNewTab, shot.date, shot.htmlKey, shot.htmlUrl],
  );

  // What: Refresh handlers when the shot or its page-local position changes.
  // Why: Masonry prepends shift localId, and actions must continue targeting the visible card.
  // Edge Case: A rerender with the same shot ID can still change its local index.
  // if ctrlKey: multiSelect -- will not open shot or mark viewed but add to selectedShots; else does
  const handleClicked = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (e.ctrlKey) toggleSelect({ id: shot.id, localId });
      else {
        toggleSelect({ id: shot.id, localId, single: true });
        markViewed(e);
        onOpened(shot);
      }
    },
    [localId, markViewed, onOpened, shot, toggleSelect],
  );

  //getting active shot on delShot not dependent on slides change, cause selectedShots will not trigger slideChange

  //create a select button on card and consume
  const handleSelectShot = () => toggleSelect({ id: shot.id, localId });

  //Create a delete button on card
  const handleDelete = () => onDelete({ ids: shot.id });

  // What: Wrap the existing card contents in the React Bits pointer-driven tilt effect.
  // Why: Tilt, glare, and scale remain isolated from ShotCard's click and action handlers.
  // Edge Case: Disable gyro and intro motion so touch devices and paginated cards stay predictable.
  return (
    <TiltedCard
      className="h-full w-full"
      containerWidth="100%"
      containerHeight="100%"
      imageWidth="100%"
      imageHeight="100%"
      rotateAmplitude={8}
      scaleOnHover={1.025}
      glare={0.16}
      shadow={0.3}
      gyroscope={false}
      intro={false}
      showTooltip={false}
    >
      <Card
        // What: Keep idle card shadows neutral, tint hover/active shadows, and rotate selected borders.
        // Why: Reserve color highlights for cards the user is interacting with.
        className={`group surface-card card-gradient card-hover-glow relative h-full cursor-pointer overflow-hidden transition-[background-color,border-color,box-shadow] duration-300 ${
          isOpen ? "glow-pulse-primary" : ""
        } ${isSelected ? "shot-card-selected" : ""}`}
        onClick={handleClicked}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpened(shot);
          }
        }}
        aria-label={`Shot from ${formatRelativeTime(shot.date)}`}
      >
        <CardContent className="flex h-full flex-col p-0">
          {/* Image container */}
          <div className="bg-muted relative aspect-9/16 w-full overflow-hidden">
            {/* {shot.file.fileType == "text/plain" ? (
              <div className="flex h-full w-full items-center justify-center text-2xl font-semibold transition-transform duration-300">
                {shot.file.fileData}
              </div>
            ) } */}
            <Image
              src={shot.shotUrl}
              alt={`Screenshot from ${site} ${formatRelativeTime(shot.date)}`}
              fill
              unoptimized
              sizes="200px"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
            {/* What: Keep read state compact until pointer hover, then reveal a clear action hint.
                Why: The badge indicates viewed state without obscuring the screenshot.
                Edge Case: Viewed and unviewed cards use the same expanding badge with distinct labels. */}
            <div className="surface-card absolute top-2 right-2 z-20 inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] shadow-sm">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  isViewed ? "bg-muted-foreground" : "bg-primary animate-pulse"
                }`}
              />
              <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-[max-width,opacity] duration-300 group-hover:max-w-24 group-hover:opacity-100">
                Click to view
              </span>
            </div>

            {/* What: Present non-destructive image actions on hover.
                Why: Preserve one-click card opening while still exposing download, copy, and viewed actions. */}
            <motion.div
              whileHover={{ opacity: 1 }}
              // What: Use surface-card for overlay (replaces glass-subtle)
              // Why: Distinct surface for overlay actions; consistent with surface hierarchy
              className="surface-card absolute inset-0 flex items-center justify-center gap-2 opacity-0 transition-opacity group-hover:opacity-100"
            >
              <Button
                size="icon-sm"
                variant="outline"
                onClick={downloadShot}
                className="surface-card-hover h-8 w-8 p-0"
                aria-label="Download Shot"
              >
                <Download className="h-4 w-4" />
              </Button>
              <Button
                size="icon-sm"
                variant="outline"
                onClick={copyHtml}
                className="surface-card-hover h-8 w-8 p-0"
                aria-label={copied ? "HTML copied" : "Copy HTML"}
              >
                {copied ? (
                  <Check className="text-primary h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
              {!isViewed && (
                //mark as viewed
                <Button
                  size="icon-sm"
                  variant="outline"
                  onClick={markViewed}
                  disabled={markingViewed}
                  className="text-primary border-primary/50 hover:bg-primary-subtle hover:text-primary-foreground surface-card-hover h-8 w-8 p-0"
                  aria-label="Mark as viewed"
                >
                  <Eye className="h-4 w-4" />
                </Button>
              )}
            </motion.div>
          </div>

          {/* Content section */}
          <div className="flex flex-1 flex-col gap-2 p-3">
            {/* What: Show the source site and capture time as useful details below each image.
                Why: Replace the obsolete HTML placeholder with information already present on the shot. */}
            <div className="flex min-w-0 flex-col gap-1">
              <span
                className="text-foreground truncate text-xs font-medium"
                title={site}
              >
                {site}
              </span>
              <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <Clock className="h-3 w-3 shrink-0" />
                <time dateTime={new Date(shot.date).toISOString()}>
                  {formatRelativeTime(shot.date)}
                </time>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </TiltedCard>
  );
}

export default React.memo(ShotCard);
