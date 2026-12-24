/**
 * Changes:
 * - Centralized shot queries, selection, and actions for both gallery renderers.
 * - Exposed shared data through a render prop so Shots selects the active layout.
 * - Kept the per-site visible-shot anchor in the parent-owned preserve-scroll hook.
 */
"use client";
// Set confirm dialog boxes for trigger actions;
// Components/GalleryController.tsx
// Consumed in Shots to share query, selection, and shot-action behavior.

import React, {
  type ReactNode,
  useState,
  useCallback,
  useEffect,
  useMemo,
} from "react";
import type { Swiper as SwiperType } from "swiper";
import { Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { preserveScrollType } from "@/lib/usePreserveScroll";
import type {
  dCacheReturn,
  delShotType,
  file,
  getUrlBlob,
  handleViewed,
  selectedShot,
  shotData,
} from "@/lib/types";

import { useMutateViewed, useQueryShots } from "@/app/(main)/reactquery";
import { useDownloader } from "@/lib/downloader";
import { useErrContext } from "@/app/(main)/ErrContext";
import { filterPromise } from "./Shots";

/**
 * What: Describes the shared data and callbacks needed by either gallery renderer.
 * Why: Shots can choose a renderer without duplicating query or action logic.
 */
export interface GalleryRenderProps {
  site: string;
  shots: shotData[];
  openedShot: shotData | undefined;
  selectedShots: selectedShot[];
  position: ReturnType<preserveScrollType["getPosition"]>;
  fetchingPrevShots: boolean;
  fetchingNextShots: boolean;
  shotsLoading: boolean;
  noMorePrev: boolean;
  noMoreNext: boolean;
  getUrlBlob: ({ key, date }: getUrlBlob) => dCacheReturn;
  onOpenedShot: (shot: shotData) => void;
  onViewed: ({ id }: handleViewed) => Promise<void>;
  onDelete: ({ ids }: delShotType) => void;
  toggleSelect: (selection: selectedShot) => void;
  onPositionChange: (
    position: NonNullable<ReturnType<preserveScrollType["getPosition"]>>,
  ) => void;
  onReachBeginning: () => Promise<void>;
  onReachEnd: () => Promise<void>;
  onSwiper: (swiper: SwiperType) => void;
  onSlideChange: (swiper: SwiperType) => Promise<void>;
}

/**
 * What: Defines the shared controller inputs supplied by Shots.
 * Why: Keep page-owned selection, deletion triggers, and scroll state above either renderer.
 */
interface GalleryControllerProps {
  children: (props: GalleryRenderProps) => ReactNode;
  site: string;
  openedShot: shotData | undefined;
  selectedShots: selectedShot[];
  preserveScroll: preserveScrollType;
  delSelectedShots: number;
  viewSelectedShots: number;
  downloadSelectedShots: number;
  getUrlBlob: ({ key, date }: getUrlBlob) => dCacheReturn;
  onOpenedShot: (shot: shotData) => void;
  onDeleteShot: ({ ids }: delShotType) => void;
  onSelectedShots: (
    fn: selectedShot[] | ((shots: selectedShot[]) => selectedShot[]),
  ) => void;
}

/**
 * What: Owns shared shot fetching, mutations, pagination, and selection behavior.
 * Why: The renderer selected in Shots receives the same business logic in either mode.
 */
function GalleryController({
  children,
  site,
  openedShot,
  selectedShots,
  preserveScroll,
  delSelectedShots,
  viewSelectedShots,
  downloadSelectedShots,
  getUrlBlob,
  onOpenedShot,
  onDeleteShot,
  onSelectedShots,
}: GalleryControllerProps) {
  const { setErrBody } = useErrContext();
  const [firstDeledShot, setFirstDeledShot] = useState<number>(); //holds id of first shot in selectedShots when deled

  // What: Read the active site's paged shots and query loading states once for both modes.
  // Why: Switching renderers must not reset pagination or initiate a separate query.
  const { shots, fetchNextShots, fetchPrevShots, ...s } = useQueryShots(site);
  const { fetchingNextShots, fetchingPrevShots, shotsLoading } = s;
  const { mutateViewed, ...v } = useMutateViewed(site);
  const { mutateViewedErr } = v;
  const { capturePosition, restorePosition, getPosition, swiperRefs } =
    preserveScroll;
  const { download } = useDownloader();
  const [isFirstRender, setIsFirstRender] = useState(true);
  const notLoadingShots =
    !fetchingPrevShots && !shotsLoading && !fetchingNextShots && !isFirstRender;

  const siteShots = useMemo(
    () => shots?.pages.flatMap((shots) => shots?.shotsData ?? []),
    [shots],
  );

  useEffect(() => {
    if (!shotsLoading) return;
    setIsFirstRender(false);
  }, [shotsLoading]);

  const noMorePrev = useMemo(() => {
    if (!shots?.pages?.length) return true;
    return Boolean(shots.pages[0].noMorePrev);
  }, [shots]);

  const noMoreNext = useMemo(() => {
    if (!shots?.pages?.length) return true;
    return Boolean(shots.pages.at(-1)?.noMoreNext);
  }, [shots]);

  // What: Restore the visible shot by ID after data changes.
  // Why: A stable anchor works across pagination and both gallery layouts.
  // Edge Case: When a selected shot is deleted, move to the preceding remaining shot.
  useEffect(() => {
    if (!siteShots?.length) return;

    try {
      if (firstDeledShot !== undefined) {
        if (!selectedShots?.length) return;

        const selectedLocalIds = selectedShots
          .map((shot) => shot.localId)
          .filter((localId): localId is number => localId !== undefined);
        if (!selectedLocalIds.length)
          throw new Error(
            `selectedShots did not have a localId value! ${selectedShots}`,
          );
        const prevLocalId = Math.max(0, Math.min(...selectedLocalIds) - 1);

        onSelectedShots([]);
        setFirstDeledShot(undefined);
        restorePosition({ site, shots: siteShots, prevLocalId });
      } else {
        restorePosition({ site, shots: siteShots });
      }
    } catch (error) {
      console.error("Failed to restore gallery position:", error);
    }
  }, [
    shots,
    firstDeledShot,
    selectedShots,
    onSelectedShots,
    restorePosition,
    site,
  ]);

  useEffect(() => {
    if (!viewSelectedShots) return;
    handleViewed({ viewSelectedShots: true });
  }, [viewSelectedShots]);

  useEffect(() => {
    //effect for delShot trigger (from Navbar) and context menu -- do context menu
    if (!delSelectedShots) return;
    handleDeleteShot2({} as delShotType);
  }, [delSelectedShots]);

  useEffect(() => {
    if (!downloadSelectedShots || !selectedShots.length) return;
    handleDownloadSelectedShots();
  }, [downloadSelectedShots]);

  useEffect(() => {
    if (!mutateViewedErr) return;
    setErrBody({
      msg: mutateViewedErr.message,
      label: "Set Shot Viewed Error!",
    });
  }, [mutateViewedErr]);

  //Closes errorDialog
  useEffect(() => {
    if (notLoadingShots && !siteShots?.length) setErrBody({});
  }, [notLoadingShots, siteShots?.length]);

  // Fix download
  // What: Download selected shots from the shared query cache.
  // Why: The action should behave identically regardless of the active renderer.
  const handleDownloadSelectedShots = useCallback(async () => {
    try {
      const selIds = selectedShots.map((s) => s.id!);
      const selShotKeys = siteShots
        ?.filter((s) => selIds?.includes(s.id))
        .map((s) => ({ url: s.shotUrl, key: s.shotKey, date: s.date }))!;

      const selShots0 = selShotKeys.map((s) => getUrlBlob(s));
      const selShots = await filterPromise(selShots0);

      const { error } = await download(selShots);
      if (error) throw new Error(String(error));
    } catch (e: any) {
      console.error("in Gallery handleDownloadSelShots: ", e);
      setErrBody({
        msg: e instanceof Error ? e.message : String(e),
        label: "Download Selected Shots Error!",
      });
    }
  }, [selectedShots]);

  // Optimistically mods shots.viewed, can call by selectedShots; capture unnecessary and removed.
  // What: Apply viewed state to one shot or the current selection.
  // Why: Both renderers call this same mutation so optimistic cache updates stay consistent.
  const handleViewed = useCallback(
    async ({ id, viewSelectedShots }: handleViewed) => {
      try {
        let ids = [id!];

        if (viewSelectedShots && selectedShots?.length) {
          ids = selectedShots.map((s) => s.id!);
        }

        const { error } = await mutateViewed({ ids }); //before await resolves, shots refresh optimistically
        if (error) throw new Error(String(error));
      } catch (e: any) {
        console.error("in Gallery handleViewed: ", e);
        setErrBody({
          msg: e instanceof Error ? e.message : String(e),
          label: "Set Viewed Error!",
        });
      }
    },
    [selectedShots],
  );

  //Multishots: !id: passes [...], called from Navbar trigger and passed to Shots.handleDeleteShot
  // What: Capture the current anchor and route deletions through the shared confirmation flow.
  // Why: Deletion originates from either renderer but must not lose the selection context.
  const handleDeleteShot2 = useCallback(
    async ({ ids }: delShotType) => {
      try {
        capturePosition(site);
        if (!ids) {
          // If not ids then fn triggered from context or navbar, then check selectedShots
          if (!selectedShots.length)
            throw new Error(
              "Tried to delete shots but selectedShots array is empty!",
            );

          const id = selectedShots[0].localId;
          setFirstDeledShot(id);

          // Find out if id is shot ID on db or shot count -- cannot use db id in my capture position module
          ids = selectedShots.map((s) => s.id!);

          onDeleteShot({ ids });
        } else {
          onDeleteShot({ ids });
        }
        return;
      } catch (e: any) {
        console.error("in Gallery handleDeleteShot2: ", e);
        setErrBody({
          msg: e instanceof Error ? e.message : String(e),
          label: "Delete Shot Error!",
        });
      }
    },
    [selectedShots],
  );

  //initialise swiperRefs (array) with swiper instance.
  const pushSwiper = useCallback(
    (swiper: SwiperType) => {
      const savedSwiper = swiperRefs.current?.find(
        (entry) => entry.site === site,
      );
      if (savedSwiper) savedSwiper.swiper = swiper;
      else swiperRefs.current.push({ swiper, site });

      const position = getPosition(site);
      const savedIndex = position
        ? siteShots?.findIndex((shot) => shot.id === position.shotId)
        : -1;
      if (savedIndex !== undefined && savedIndex >= 0)
        swiper.slideTo(savedIndex, 0);
    },
    [site, siteShots, getPosition, swiperRefs],
  );

  const onReachBegining = useCallback(async () => {
    try {
      if (isFirstRender) return;

      if (noMorePrev) throw new Error("No more prev shots!");
      if (fetchingPrevShots) throw new Error("Fetching prev shots!");

      const position = getPosition(site);
      if (position) {
        capturePosition(site, position);
      } else {
        const swiper = swiperRefs.current.find(
          (entry) => entry.site === site,
        )?.swiper;
        const localId = swiper?.activeIndex ?? 0;
        const anchor = siteShots?.[localId];
        if (anchor)
          capturePosition(site, {
            shotId: anchor.id,
            localId,
            offset: 0,
          });
      }

      const { error } = await fetchPrevShots();
      if (error) throw error;
    } catch (e: any) {
      console.error("In onScrollDown: ", e);
      setErrBody({
        msg: e instanceof Error ? e.message : String(e),
        label: "Fetch Prev Shots Error!",
      });
    }
  }, [
    isFirstRender,
    noMorePrev,
    fetchingPrevShots,
    fetchPrevShots,
    swiperRefs,
    site,
    siteShots,
    capturePosition,
    setErrBody,
  ]);

  const onReachEnd = useCallback(async () => {
    try {
      if (isFirstRender) return;
      //This seems problematic since new shots inserted in db after you fetched all recent shots will not be known to exist;
      // But fortunately, auto fetches from db fire when 'noMoreNext()'
      if (noMoreNext) throw new Error("You're up to date.");
      if (fetchingNextShots) throw new Error("Fetching next shots.");

      const { error } = await fetchNextShots();
      if (error) throw error;
    } catch (e: any) {
      console.error("In onScrollUp: ", e);
      setErrBody({
        msg: e instanceof Error ? e.message : String(e),
        label: "Fetch Next Shots Error!",
      });
    }
  }, [
    isFirstRender,
    noMoreNext,
    fetchingNextShots,
    fetchNextShots,
    setErrBody,
  ]);

  //Passed to ShotCard for onSelect shot (multiShots); Updated here on slideChange (single shot);
  const toggleSelectShot = useCallback(
    ({ id, localId, single }: selectedShot) => {
      //single: means a single shot was selected; clears previous selections;
      //looking to pass id to capturePosition on onOpenedChange or selectedShots (from highest localId)

      onSelectedShots((shot) => {
        if (single) return [{ id, localId }];

        // Unselect shot when already slected
        const wasSelected = shot.find((s) => s.id == id);
        if (wasSelected) return shot.filter((s) => s.id != id);

        // Shot is not selected, add to selectedShots
        return [...shot, { id, localId }];
      });
    },
    [onSelectedShots],
  );

  const handleSlideChange = useCallback(
    async (swiper: SwiperType) => {
      const localId = swiper.activeIndex;
      const id = siteShots?.[localId]?.id;
      if (id === undefined) return;

      toggleSelectShot({ id, localId, single: true });
      capturePosition(site, { shotId: id, localId, offset: 0 });

      if (localId < 6 && !noMorePrev && !fetchingPrevShots)
        await onReachBegining();
      else if (
        localId > swiper.slides.length - 6 &&
        !noMoreNext &&
        !fetchingNextShots
      )
        await onReachEnd();
    },
    [
      siteShots,
      site,
      toggleSelectShot,
      capturePosition,
      noMorePrev,
      fetchingPrevShots,
      onReachBegining,
      noMoreNext,
      fetchingNextShots,
      onReachEnd,
    ],
  );

  // What: Pass one stable set of loaded data and handlers to the active gallery renderer.
  // Why: Swiper and masonry share all selection, viewing, deletion, and pagination behavior.
  // Edge Case: A missing anchor is left undefined until the first visible card is measured.
  const onPositionChange = useCallback(
    (position: NonNullable<GalleryRenderProps["position"]>) =>
      capturePosition(site, position),
    [capturePosition, site],
  );

  if (site && !siteShots?.length && notLoadingShots) {
    return (
      //CHANGE to framer motion and perform transforms on hover, click
      <div className="border-border bg-card/50 flex h-64 items-center justify-center rounded-lg border border-dashed">
        <p className="text-muted-foreground">No Shots yet, Sorry!</p>
        {/* Display cron details */}
        {/* Show actions Modify cron, delete cron */}
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Error message */}
      {/* <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-destructive/10 text-destructive absolute top-0 right-0 left-0 z-10 rounded-lg p-2 text-center text-sm"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence> */}

      {/* Left & Right Loading indicators */}
      <AnimatePresence>
        {fetchingPrevShots && (
          <motion.div
            initial={{ opacity: 0, x: -20, scale: 0 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -20, scale: 0 }}
            className="absolute top-1/2 left-4 z-10 -translate-y-1/2"
          >
            <Loader2 className="text-primary h-6 w-6 animate-spin" />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {fetchingNextShots && (
          <motion.div
            initial={{ opacity: 0, x: 20, scale: 0 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 20, scale: 0 }}
            className="absolute top-1/2 right-4 z-10 -translate-y-1/2"
          >
            <Loader2 className="text-primary h-6 w-6 animate-spin" />
          </motion.div>
        )}
      </AnimatePresence>

      {children({
        site,
        shots: siteShots ?? [],
        openedShot,
        selectedShots,
        position: getPosition(site),
        fetchingPrevShots,
        fetchingNextShots,
        shotsLoading,
        noMorePrev,
        noMoreNext,
        getUrlBlob,
        onOpenedShot,
        onViewed: handleViewed,
        onDelete: handleDeleteShot2,
        toggleSelect: toggleSelectShot,
        onPositionChange,
        onReachBeginning: onReachBegining,
        onReachEnd,
        onSwiper: pushSwiper,
        onSlideChange: handleSlideChange,
      })}
    </div>
  );
}

export default React.memo(GalleryController);
