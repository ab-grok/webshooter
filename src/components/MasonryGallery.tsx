/**
 * Changes:
 * - Added a responsive, vertically scrolling shot grid with snap-to-card behavior.
 * - Reused shared shot actions and retained the first visible card across updates.
 * - Applied the shared gradient-border press feedback to both pagination buttons.
 * Why: Keep direct buttons consistent without introducing press-time movement.
 * Edge Case: Hidden pagination controls do not render an active border.
 */
"use client";

import React, { useCallback, useLayoutEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import type {
  dCacheReturn,
  delShotType,
  getUrlBlob,
  handleViewed,
  selectedShot,
  shotData,
} from "@/lib/types";
import type { galleryPosition } from "@/lib/usePreserveScroll";
import ShotCard from "./ShotCard";

/**
 * What: Defines the content and shared actions required by the masonry renderer.
 * Why: Shots passes the same controller callbacks used by SwiperGallery.
 */
interface MasonryGalleryProps {
  site: string;
  shots: shotData[];
  openedShot: shotData | undefined;
  selectedShots: selectedShot[];
  position: galleryPosition | undefined;
  onPositionChange: (position: galleryPosition) => void;
  fetchingPrevShots: boolean;
  fetchingNextShots: boolean;
  shotsLoading: boolean;
  noMorePrev: boolean;
  noMoreNext: boolean;
  onReachBeginning: () => void;
  onReachEnd: () => void;
  onOpenedShot: (shot: shotData) => void;
  onViewed: ({ id }: handleViewed) => Promise<void>;
  onDelete: ({ ids }: delShotType) => void;
  toggleSelect: (selection: selectedShot) => void;
  getUrlBlob: ({ key, date }: getUrlBlob) => dCacheReturn;
}

function MasonryGallery({
  site,
  shots,
  openedShot,
  selectedShots,
  position,
  onPositionChange,
  fetchingPrevShots,
  fetchingNextShots,
  shotsLoading,
  noMorePrev,
  noMoreNext,
  onReachBeginning,
  onReachEnd,
  onOpenedShot,
  onViewed,
  onDelete,
  toggleSelect,
  getUrlBlob,
}: MasonryGalleryProps) {
  const viewportRef = useRef<HTMLDivElement>(null);

  // What: Keep the same card at the same viewport offset after prepending or remounting.
  // Why: A shot ID is stable across page loads and gallery modes, unlike scrollTop or array index.
  // Edge Case: If the anchor was deleted, keep the browser's current scroll position.
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !position) return;

    const anchor = viewport.querySelector<HTMLElement>(
      `[data-shot-id="${position.shotId}"]`,
    );
    if (!anchor) return;

    const offset =
      anchor.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    viewport.scrollTop += offset - position.offset;
  }, [shots, position?.shotId, position?.offset]);

  // What: Record the first visible card and request older/newer pages near grid edges.
  // Why: A stable card ID and pixel offset preserve the view when rows are inserted.
  // Edge Case: Ignore hidden/non-intersecting cards so the other responsive layout cannot replace the anchor.
  const handleScroll = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const viewportTop = viewport.getBoundingClientRect().top;
    const viewportBottom = viewport.getBoundingClientRect().bottom;
    const firstVisible = Array.from(
      viewport.querySelectorAll<HTMLElement>("[data-shot-id]"),
    ).find((card) => {
      const bounds = card.getBoundingClientRect();
      return bounds.bottom > viewportTop && bounds.top < viewportBottom;
    });

    if (firstVisible) {
      const shotId = Number(firstVisible.dataset.shotId);
      const localId = Number(firstVisible.dataset.localId);
      const offset = firstVisible.getBoundingClientRect().top - viewportTop;
      if (Number.isFinite(shotId) && Number.isFinite(localId))
        onPositionChange({ shotId, localId, offset });
    }

    if (viewport.scrollTop < 160 && !fetchingPrevShots && !noMorePrev)
      onReachBeginning();
    if (
      viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <
        240 &&
      !fetchingNextShots &&
      !noMoreNext
    )
      onReachEnd();
  }, [
    fetchingNextShots,
    fetchingPrevShots,
    noMoreNext,
    noMorePrev,
    onPositionChange,
    onReachBeginning,
    onReachEnd,
  ]);

  // What: Render responsive cards with snap points and query-driven loading affordances.
  // Why: The grid owns only layout and scrolling; all shot actions come from the controller.
  return (
    <div
      ref={viewportRef}
      onScroll={handleScroll}
      className="min-h-0 flex-1 snap-y snap-proximity overflow-y-auto overscroll-contain p-4"
      aria-label={`${site} screenshots`}
    >
      <div className="grid grid-cols-2 items-start gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {fetchingPrevShots &&
          !noMorePrev &&
          Array.from({ length: 2 }).map((_, index) => (
            <div
              key={`skeleton-older-${index}`}
              className="skeleton-shimmer aspect-9/16 rounded-3xl"
              aria-hidden="true"
            />
          ))}
        {shots.map((shot, localId) => (
          <div
            key={shot.id}
            data-shot-id={shot.id}
            data-local-id={localId}
            className="h-full min-w-0 snap-start"
          >
            <ShotCard
              shot={shot}
              isOpen={openedShot?.id === shot.id}
              isSelected={selectedShots.some(
                (selection) => selection.id === shot.id,
              )}
              onOpened={onOpenedShot}
              onViewed={onViewed}
              onDelete={onDelete}
              site={site}
              toggleSelect={toggleSelect}
              localId={localId}
              getUrlBlob={getUrlBlob}
            />
          </div>
        ))}
        {((fetchingNextShots && !noMoreNext) ||
          (shotsLoading && !shots.length)) &&
          Array.from({ length: 5 }).map((_, index) => (
            <div
              key={`skeleton-newer-${index}`}
              className="skeleton-shimmer aspect-9/16 rounded-3xl"
              aria-hidden="true"
            />
          ))}
      </div>
      {(fetchingPrevShots || fetchingNextShots) && (
        <div className="text-muted-foreground flex justify-center py-4">
          <Loader2
            className="h-5 w-5 animate-spin"
            aria-label="Loading shots"
          />
        </div>
      )}
      {!noMorePrev && !fetchingPrevShots && (
        <button
          type="button"
          onClick={onReachBeginning}
          className="button-press-border text-muted-foreground hover:text-foreground w-full py-4 text-sm"
        >
          Load older shots
        </button>
      )}
      {!noMoreNext && !fetchingNextShots && (
        <button
          type="button"
          onClick={onReachEnd}
          className="button-press-border text-muted-foreground hover:text-foreground w-full py-4 text-sm"
        >
          Load newer shots
        </button>
      )}
    </div>
  );
}

export default React.memo(MasonryGallery);
