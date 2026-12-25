/**
 * Changes:
 * - Added a theme-aware Antigravity canvas behind mobile and desktop shot content.
 * - Kept gallery and viewer interaction layers above the visual effect.
 * Why: Add cursor-reactive motion without changing gallery business logic.
 * Edge Case: Theme colors follow the resolved theme; reduced-motion handling stays in Antigravity.
 */
// Components/Shots.tsx
//refreshingShots unused

import {
  useMutateDel,
  useMutateViewed,
  useQueryShots,
} from "@/app/(main)/reactquery";
import { useDownloader } from "@/lib/downloader";
import {
  allUnvieweds,
  cursor,
  delShotType,
  file,
  getUrlBlob,
  handleDownload,
  optimisticUnvieweds,
  queryData,
  selectedShot,
  shotData,
  shots,
  siteData,
  timePeriod,
  unviewedType,
} from "@/lib/types";
import React, {
  Dispatch,
  SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { AnimatePresence, motion, Transition } from "framer-motion";
import SelectedViewer from "./SelectedViewer";
import { preserveScrollType, usePreserveScroll } from "@/lib/usePreserveScroll";
import { delShot, getDbShotKeys, getUnviewedIds } from "@/lib/actions";
import { formatDate } from "@/lib/dateformatter";
import GalleryController, {
  type GalleryRenderProps,
} from "./GalleryController";
import SwiperGallery from "./SwiperGallery";
import MasonryGallery from "./MasonryGallery";
import type { GalleryMode } from "@/lib/galleryMode";
import { useErrContext } from "@/app/(main)/ErrContext";
import { cn } from "@/lib/utils";
import { useTheme } from "next-themes";
import Antigravity from "./Antigravity";

export async function filterPromise(p: Promise<file | undefined>[]) {
  return (await Promise.all(p)).filter((p) => !!p);
}

export const timing: Transition = {
  type: "spring",
  damping: 10,
  stiffness: 80,
  duration: 0.5,
};

/**
 * What: Defines the page-controlled props used to coordinate gallery behavior.
 * Why: Gallery mode and selection remain owned above mode-specific renderers.
 */
type ShotsProp = {
  refresh: string; //state var from userSites refreshShots -- why reload sites.
  site: string;
  galleryMode: GalleryMode;
  onAddSite: () => void;
  preserveScroll: preserveScrollType;
  deleteSelectedShots: number; //Server as trigger activated from navbar to delete whatever shots' been selected
  downloadTimePeriod: timePeriod;
  downloadUnviewedAfterCurr: handleDownload; //pass 'local' to download local unvieweds else db;
  downloadUnviewedBeforeCurr: handleDownload;
  downloadCurrShotAndAfter: handleDownload; //from navbar; selectedShot must be defined here no need for id
  downloadCurrShotAndBefore: handleDownload;
  selectedShots: selectedShot[];
  downloadSelectedShots: number;
  viewSelectedShots: number;
  onSelectedShots: Dispatch<SetStateAction<selectedShot[]>>;
  onAllSitesUnvieweds: (siteShots: allUnvieweds) => void; //what's this for?
};

function Shots({
  refresh,
  site,
  galleryMode,
  preserveScroll,
  selectedShots,
  deleteSelectedShots,
  downloadTimePeriod,
  downloadUnviewedAfterCurr,
  downloadUnviewedBeforeCurr,
  downloadCurrShotAndAfter,
  downloadCurrShotAndBefore,
  downloadSelectedShots,
  viewSelectedShots,
  onAddSite,
  onSelectedShots,
  onAllSitesUnvieweds,
}: ShotsProp) {
  // const [siteShots, setSiteShots] = useState<shot[]>();
  const [openedShot, setOpenedShot] = useState<shotData>(); //send setter to gallery>shotCard //used for viewed mod!
  // What: Read the active light/dark theme for Antigravity's color treatment.
  // Why: The same particle palette needs different contrast on light and dark surfaces.
  // Edge Case: Before theme resolution, use the dark-safe palette adjustment.
  const { resolvedTheme } = useTheme();

  // What: Select the renderer in Shots and feed it the controller's shared shot data.
  // Why: SwiperGallery and MasonryGallery stay presentation-only and reuse parent actions.
  // Edge Case: Switching the mode unmounts only the renderer; state remains above it.
  const renderGallery = useCallback(
    (props: GalleryRenderProps) =>
      galleryMode === "swiper" ? (
        <SwiperGallery {...props} />
      ) : (
        <MasonryGallery
          site={props.site}
          shots={props.shots}
          openedShot={props.openedShot}
          selectedShots={props.selectedShots}
          position={props.position}
          onPositionChange={props.onPositionChange}
          fetchingPrevShots={props.fetchingPrevShots}
          fetchingNextShots={props.fetchingNextShots}
          shotsLoading={props.shotsLoading}
          noMorePrev={props.noMorePrev}
          noMoreNext={props.noMoreNext}
          onReachBeginning={props.onReachBeginning}
          onReachEnd={props.onReachEnd}
          onOpenedShot={props.onOpenedShot}
          onViewed={props.onViewed}
          onDelete={props.onDelete}
          toggleSelect={props.toggleSelect}
          getUrlBlob={props.getUrlBlob}
        />
      ),
    [galleryMode],
  );
  // const [prevOpenedShotId, setPrevOpenedShotId] = useState<number>(); // Delete -- Used in previous unviewed count effect
  // const [delIds, setDelIds] = useState<number[] | []>(); // Delete -- Used in previous unviewed count effect
  // const [newShots, setNewShots] = useState(0); // Delete -- Used in previous unviewed count effect
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  //hooks
  const { download, openInNewTab } = useDownloader(); //custom downloader
  const { shotsLoading, shotsError, shots, ...r } = useQueryShots(site); //shots entry point
  const { shotsRefetch, fetchNextShots } = r;
  const { mutateDelErr, mutateDel, delReset, mutatingDel } = useMutateDel(site); //setShots deleting
  const { setErrBody } = useErrContext();
  //siteShots will update when shots is defined; useMemo prevents recomputation on [non shots changed] rerenders
  const siteShots = useMemo(
    () => shots?.pages.flatMap((shots) => shots?.shotsData ?? []),
    [shots],
  );

  // What: Navigate within the currently loaded shot pages without changing the open/close state.
  // Why: The viewer follows the same ordering as both gallery modes and cannot navigate beyond loaded shots.
  // Edge Case: Keep the current shot if its ID is absent or navigation reaches a loaded-page boundary.
  const openedShotIndex = siteShots?.findIndex(
    (candidate) => candidate.id === openedShot?.id,
  );
  const hasPreviousShot = openedShotIndex !== undefined && openedShotIndex > 0;
  const hasNextShot =
    openedShotIndex !== undefined &&
    openedShotIndex >= 0 &&
    openedShotIndex < (siteShots?.length ?? 0) - 1;
  const navigateOpenedShot = useCallback(
    (direction: -1 | 1) => {
      setOpenedShot((current) => {
        if (!current || !siteShots?.length) return current;
        const currentIndex = siteShots.findIndex(
          (candidate) => candidate.id === current.id,
        );
        if (currentIndex < 0) return current;
        const target = siteShots[currentIndex + direction];
        return target ?? current;
      });
    },
    [siteShots],
  );

  // What: Handle viewer keyboard shortcuts once at the Shots level.
  // Why: Mobile and desktop layouts can mount hidden viewer copies, so listeners must not duplicate.
  // Edge Case: Escape closes an open viewer; removing its fullscreen element also exits fullscreen.
  useEffect(() => {
    if (!openedShot) return;

    const handleViewerKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenedShot(undefined);
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.matches("input, textarea, select, [role='textbox']"))
      )
        return;

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        navigateOpenedShot(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        navigateOpenedShot(1);
      }
    };

    window.addEventListener("keydown", handleViewerKeyDown);
    return () => window.removeEventListener("keydown", handleViewerKeyDown);
  }, [openedShot, navigateOpenedShot]);

  //Fetches new shots from db every 1 min; Throws when !rows
  //Should fetch if noMoreShots -- else the user hasn't scrolled to latest;
  useEffect(() => {
    timerRef.current = setInterval(async () => {
      try {
        if (!siteShots?.length)
          throw new Error("Shots haven't loaded. Will refetch in next Minute");

        const noMoreNext = shots?.pages?.at(-1)?.noMoreNext;
        // When there's still unfetched shots, do not auto fetch potentially large batch, it's on the user to trigger next batch be fetched,
        // Only auto fetch when user is on the most recent shot (!!noMoreNext) -- Realistically, with preserveScroll it should only auto fetch once if idle.
        if (!noMoreNext) throw new Error("Still some shots in DB");
        const { error } = await fetchNextShots();
        if (error) throw new Error(error.message);

        // setNewShots(Date.now()); //This is used as indicator for uptimistic unvieweds modification -- seems like bloat (think there are other ways to tell new shots added)
        const time = formatDate(Date.now());
        console.log("in Shots: auto fetch ran fetch on: ", time);
      } catch (e) {
        // setNewShots(0);
        const err = "Failed to fetch new shots: " + e;
        console.error(err);
      }
    }, 1000 * 60);

    return () => {
      clearInterval(timerRef.current!); //does this work?
    };
  }, []);

  // Tracks 'ctrl + R' press and initiates refresh
  useEffect(() => {
    const ctrlR = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() == "r") {
        e.preventDefault();
        refreshShots();
        //Set ErrLog to "Refreshing Shots"
        return;
      }
    };

    if (refresh?.includes(site)) refreshShots(); //random string trigger from parent

    window.addEventListener("keydown", ctrlR);
    return () => window.removeEventListener("keydown", ctrlR);
  }, [refresh]);

  // useInfiniteQuery Refetch function
  const refreshShots = useCallback(async () => {
    try {
      setErrBody({});
      // Should use preserveScroll here -- Capture position and then restore
      const { error } = await shotsRefetch();
      if (error) throw new Error(error.message);
    } catch (e) {
      console.error("in refreshShots, Problem with refresh: ", e);
      //setError
    }
  }, []);

  // Calculate db unviewed shots: First sends siteShots to page.tsx, then replaces with allSitesUnvieweds from db.
  useEffect(() => {
    // Send siteShots for optimistic unviewd count
    if (siteShots?.length) onAllSitesUnvieweds({ siteShots });

    // Get Unviewed count from DB
    (async () => {
      try {
        const { allSitesUnvieweds, error } = await getUnviewedIds();
        if (error) throw new Error(error);

        const msg = "Sending allsitesUnvieweds data to page.tsx: ";
        console.log(msg, allSitesUnvieweds);

        onAllSitesUnvieweds({ allSitesUnvieweds });
      } catch (e) {
        console.error("Could not get db unvieweds: ", e);
      }
    })();
  }, [siteShots]);

  // // Ceremoniously crafted and too complex; simpler alternative above
  // //Gets unviewedCount: it filters out shots change from refetch
  // //Will update optimistically on viewed since mutateViewed alters shots -> siteShots
  // //notOpenedShot: the current openedshot is not freshly opened; mutatingDel: true while deleting shot; newShots: true after recent shots fetch; shotsLoading: true for init shots fetch;
  // useEffect(() => {
  //   const notOpenedShot = !openedShot || openedShot?.id == prevOpenedShotId;
  //   if (notOpenedShot && !mutatingDel && !newShots && !shotsLoading) return;

  //   //optimisically reduces unviewedcount on del; Hoping mutatingDel is true when effect runs from siteShots change;
  //   if (mutatingDel) {
  //     onAllSitesUnvieweds({ delIds });
  //   }

  //   (async () => {
  //     try {
  //       //WIll set to retrieve id[] of count.
  //       const { error, allSitesUnvieweds } = await getUnviewedIds(); // Main.Page filters for site unvieweds
  //       if (error || !allSitesUnvieweds) throw new Error(error);

  //       onAllSitesUnvieweds({ allSitesUnvieweds });
  //       if (openedShot) setPrevOpenedShotId(openedShot?.id);
  //     } catch (e) {
  //       // console.error("In Shots getUnviewedIds: ", e);
  //       //display error?
  //     }
  //   })();
  // }, [siteShots, shotsLoading, openedShot?.id]);

  //HandleDelShot -- handles del in both gallery and selectedViewer
  const handleDeleteShot = useCallback(
    ({ ids }: delShotType) => {
      ids = Array.isArray(ids) ? ids : [ids];
      if (!ids.length) return;

      const deleteSelected = async () => {
        setErrBody({});
        try {
          await mutateDel(ids);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          console.error("in handleDeleteShot: ", error);
          setErrBody({ label: "Delete Shots Error!", msg: message });
        }
      };

      const isMultiple = ids.length > 1;
      setErrBody({
        msg: isMultiple
          ? `Delete these ${ids.length} selected shots? This cannot be undone.`
          : "Delete this shot? This cannot be undone.",
        label: isMultiple
          ? "Confirm selected shot deletion"
          : "Confirm shot deletion",
        fn: deleteSelected,
        fnName: isMultiple ? "Delete selected shots" : "Delete shot",
      });
    },
    [mutateDel, setErrBody],
  );

  //effects for download triggers from NavBar or context menu -- create context menu
  useEffect(() => {
    if (!downloadTimePeriod?.from) return;
    const { from, to } = downloadTimePeriod;
    handleDownloadTimePeriod({ from, to });
  }, [downloadTimePeriod]);

  useEffect(() => {
    //refixing to allow local unviewed download with prop
    if (!downloadUnviewedAfterCurr?.unique) return;
    const { local } = downloadUnviewedAfterCurr;
    handleDownloadUnviewedAfterCurrent({ local });
  }, [downloadUnviewedAfterCurr?.unique]);

  useEffect(() => {
    if (!downloadUnviewedBeforeCurr?.unique) return;
    const { local } = downloadUnviewedBeforeCurr;
    handleDownloadUnviewedBeforeCurrent({ local });
  }, [downloadUnviewedBeforeCurr?.unique]);

  useEffect(() => {
    if (!downloadCurrShotAndBefore?.unique) return;
    const { local } = downloadCurrShotAndBefore;
    handleDownloadCurrentShotAndBefore({ local });
  }, [downloadCurrShotAndBefore?.unique]);

  useEffect(() => {
    if (!downloadCurrShotAndAfter?.unique) return;
    const { local } = downloadCurrShotAndAfter;
    handleDownloadCurrentShotAndAfter({ local });
  }, [downloadCurrShotAndAfter?.unique]);

  //downloadSelectedShots fn in Gallery

  //fetches binary from presignedURL and returns blob in fileData
  const getUrlBlob = useCallback(
    async ({ url, key, date, isHtml }: getUrlBlob) => {
      if (!url || !key || !date) {
        throw new Error(
          `Missing Blob parameters!, ${JSON.stringify({ url, key, date })}`,
        );
      }

      // No need for cache, can get binary directly from signedUrl
      // const queryClient = useQueryClient();
      // let cache: any;
      // if (!isHtml) cache = queryClient.getQueryData([site, "downloadShots"])!;
      // if (isHtml) cache = queryClient.getQueryData([site, "html"]);

      const res = await fetch(url);
      if (!res?.ok)
        throw new Error("Problem fetching Binary from PresignedURL");

      //format 'user/<shot|html>/safeSite_date_time' to 'site date time';
      const fileName = key.split("/").slice(2).join().replace(/_/g, " ");
      const fileData = isHtml ? await res.text() : await res.blob();
      const fileType = isHtml ? "text/html" : "image/jpeg";

      if (!fileData) throw new Error("Invalid Binary from presignedURL!");

      return { fileName, fileType, fileData, date };
    },
    [],
  );

  //localUnviewedShots helper: gets the unviewed keys from loaded shots
  const getLocalUVShotKeys = useCallback(
    ({ id, next }: cursor) => {
      if (!siteShots?.length) throw new Error("No siteShots to download!");
      // Get unviewed shots from rendered shots
      const uvShotKeys0 = siteShots?.filter((s) => !s.viewed)!;
      // Filter shots from a cursor position
      const uvShotKeys1 = uvShotKeys0?.filter((u) =>
        next ? u.id >= id : u.id <= id,
      );

      const uvShotData = uvShotKeys1.map((u) => ({
        key: u.shotKey,
        date: u.date,
        sUrl: u.shotUrl,
        // hUrl: u.htmlUrl
      }));

      return uvShotData;
    },
    [siteShots],
  );

  const handleDownloadUnviewedAfterCurrent = useCallback(
    async ({ id, local }: handleDownload) => {
      //Gets local shotKeys or dbShotKeyskeys, then retrieves cached binary or gets one from s3;
      //pass id: when invoked in Gallery > ShotCard > context menu;
      //rateLimit?
      try {
        //Normalise id: if not passed, get from selectedShots else throw new Error
        id = id ?? selectedShots?.at(0)?.id!; // will throw new Error if id undefined;
        if (isNaN(id))
          throw new Error(
            "Id is undefined, There should be a shot selected to activate this function!",
          );

        if (local) {
          //get local unvieweds
          const uvShotData = getLocalUVShotKeys({ id, next: true });
          if (!uvShotData?.length)
            throw new Error(
              `No localUnviewedShots, ${JSON.stringify({ selectedShots })}`,
            );

          const uvPromise = uvShotData.map((u) =>
            getUrlBlob({ url: u.sUrl, key: u.key, date: u.date }),
          );

          const uvShots = await filterPromise(uvPromise);

          const { error: e1 } = await download(uvShots as file[]);
          if (e1) throw new Error(e1);
        } else {
          //get db unvieweds

          const uvProp = { site, cursor: { id, next: true }, unviewed: true };
          const { error: e2, dShotData } = await getDbShotKeys(uvProp);
          if (e2 || !dShotData)
            throw new Error(`${e2} ${JSON.stringify(dShotData)}`);

          const uvPromise = dShotData.map((d) =>
            getUrlBlob({ url: d.shotUrl, key: d.shotKey, date: d.date }),
          );

          const uvShots = await filterPromise(uvPromise);

          const { error: e3 } = await download(uvShots as file[]);
          if (e3) throw new Error(e3);
        }
      } catch (e: any) {
        console.error(
          "in handleDownloadUnviewedAfterCurrent: ",
          e?.message || e,
        );
        //set Error Notification
      }
    },
    [site, selectedShots, getLocalUVShotKeys],
  );

  const handleDownloadUnviewedBeforeCurrent = useCallback(
    async ({ id, local }: handleDownload) => {
      try {
        //Normalise id: passed from context menu (right clicked) or derived from selected shot;
        id = id ?? selectedShots?.at(-1)?.id!;
        if (isNaN(id))
          throw new Error(
            "Id is undefined, There should be a shot selected to activate this function!",
          );

        if (local) {
          const uvShotData = getLocalUVShotKeys({ id, next: false });
          if (!uvShotData?.length) throw new Error("No local unviewed shots!");

          const uvPromise = uvShotData.map((u) =>
            getUrlBlob({ url: u.sUrl, key: u.key, date: u.date }),
          );

          const uvShots = await filterPromise(uvPromise);
          const { error: e1 } = await download(uvShots as file[]);
          if (e1) throw new Error(e1);
        } else {
          const uvProp = { site, cursor: { id, next: false }, unviewed: true };
          const { error: e2, dShotData: dSD } = await getDbShotKeys(uvProp);
          if (e2 || !dSD) throw new Error(`${e2} ${JSON.stringify(dSD)}`);

          const uvPromise = dSD.map((d) =>
            getUrlBlob({ url: d.shotUrl, key: d.shotKey, date: d.date }),
          );

          const uvShots = await filterPromise(uvPromise);

          const { error: e3 } = await download(uvShots as file[]);
          if (e3) throw new Error(e3);
        }
      } catch (e) {
        console.error("in handleDownloadUnviewedAfterCurrent: ", e);
        //errBody
      }
    },
    [site, selectedShots, getLocalUVShotKeys],
  );

  //Downloads retrieved unviewd shots -- will need one that seeks db for all unvieweds shots. -- should be done?
  const handleDownloadTimePeriod = useCallback(
    async ({ from, to }: timePeriod) => {
      //can keep operational -- as users, from relogging into the last viewed Id, may want to download from there upwards of the scroll
      try {
        const timeProps = { timePeriod: { from, to }, site };
        const { error: e1, dShotData: dSD } = await getDbShotKeys(timeProps);
        if (e1 || !dSD) throw new Error(`${e1} ${JSON.stringify(dSD)}`);

        const tPromises = dSD.map((d) =>
          getUrlBlob({ url: d.shotUrl, key: d.shotKey, date: d.date }),
        );

        const tShots = await filterPromise(tPromises);
        const { error } = await download(tShots as file[]);
        if (error) throw new Error(error);
      } catch (e) {
        console.error("in handleDownloadTimePeriod: ", e);
      }
    },
    [site],
  );

  const handleDownloadCurrentShotAndAfter = useCallback(
    async ({ id, local }: handleDownload) => {
      //id: defined when passed from Context Menu;
      try {
        id = id ?? selectedShots?.at(0)?.id!; //will throw new Error if undefined
        if (isNaN(id))
          throw new Error(
            "Id is undefined, There should be a shot selected to activate this function!",
          );

        //get shotKeys from localShots and then binary data
        if (local) {
          const sSD = siteShots?.filter((s) => s.id >= id!)!;

          const cPromise = sSD.map((s) =>
            getUrlBlob({ url: s.shotUrl, key: s.shotKey, date: s.date }),
          );

          const cShots = await filterPromise(cPromise);
          const { error: e1 } = await download(cShots as file[]);
          if (e1) throw new Error(e1);
        } else {
          //get shotKeys from db and then binary data
          const cProp = { site, cursor: { id, next: true } };
          const { error: e2, dShotData } = await getDbShotKeys(cProp);
          if (e2 || !dShotData)
            throw new Error(`${e2} ${JSON.stringify(dShotData)}`);

          const cPromise = dShotData.map((s) =>
            getUrlBlob({ url: s.shotUrl, key: s.shotKey, date: s.date }),
          );

          const cShots = await filterPromise(cPromise);
          const { error: e3 } = await download(cShots as file[]);
          if (e3) throw new Error(e3);
        }
      } catch (e: any) {
        console.error("in downloadCurrentShotsAndAfter: ", e?.message || e);
      }
    },
    [siteShots],
  );

  const handleDownloadCurrentShotAndBefore = useCallback(
    async ({ id, local }: handleDownload) => {
      try {
        id = id ? id : selectedShots?.at(0)?.id!; //will throw new Error if undefined
        if (isNaN(id))
          throw new Error(
            "Id is undefined, There should be a shot selected to activate this function!",
          );

        //get shotKeys from loadedShots and then binary, else dbShots then binary.
        if (local) {
          const sSD = siteShots?.filter((s) => s.id < id!)!;
          const cPromise = sSD.map((c) =>
            getUrlBlob({ url: c.shotUrl, key: c.shotKey, date: c.date }),
          );

          const cShots = await filterPromise(cPromise);
          const { error: e1 } = await download(cShots as file[]);
          if (e1) throw new Error(e1);
        } else {
          const cProp = { site, cursor: { id, next: false } };
          const { error: e2, dShotData } = await getDbShotKeys(cProp);
          if (e2 || !dShotData)
            throw new Error(`${e2} ${JSON.stringify(dShotData)}`);

          const cPromise = dShotData.map((c) =>
            getUrlBlob({ url: c.shotUrl, key: c.shotKey, date: c.date }),
          );
          const cShots = await filterPromise(cPromise);
          const { error: e3 } = await download(cShots as file[]);
          if (e3) throw new Error(e3);
        }
      } catch (e) {
        const e0 = "in downloadCurrentShotAndBefore: ";
        console.error(e0, e);
      }
    },
    [siteShots],
  );

  // Set Notify of shotsError
  useEffect(() => {
    if (!shotsError) return;

    const e = { label: "Shots Error", msg: shotsError.message };
    setErrBody({ ...e, fn: shotsRefetch, fnName: "reFetch" });
  }, [shotsError]);

  // Notify of Delete Shot Error
  useEffect(() => {
    if (!mutateDelErr) return;
    console.log("in Shots: Error running mutateDel!", mutateDelErr);
    setErrBody({ label: "Delete Shots Error!", msg: mutateDelErr.message });
  }, [mutateDelErr]);

  return (
    <main className="relative isolate flex min-h-0 flex-1 flex-col bg-shots-background lg:flex-row">
      {/* What: Put the canvas in its own non-interactive layer under the shot UI.
          Why: Its window-level pointer listener still receives movement over child components.
          Edge Case: Capture-phase tracking handles descendants that stop pointermove propagation. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
      >
        <Antigravity
          count={700}
          opacity={0.42}
          lightMode={resolvedTheme === "light"}
          className="pointer-events-none"
        />
      </div>
      {/* Content Layout -- removed siteShots check, so can show skeleton if !siteShots */}
      {/* Mobile: Stacked Layout */}
      <motion.div layout className="relative z-10 flex flex-col lg:hidden">
        {/* Selected Viewer - Top Half on Mobile */}
        <AnimatePresence>
          {openedShot && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ ...timing }}
              layout
              className="border-border/50 h-[50vh] border-b p-4"
            >
              <SelectedViewer
                shot={openedShot}
                onClose={() => setOpenedShot(undefined)}
                onPrevious={() => navigateOpenedShot(-1)}
                onNext={() => navigateOpenedShot(1)}
                hasPrevious={hasPreviousShot}
                hasNext={hasNextShot}
                getUrlBlob={getUrlBlob}
                onDelete={handleDeleteShot}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Gallery - Bottom Half on Mobile */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...timing }}
          className="min-h-0 flex-1 p-4"
        >
          {/* What: Animate the active renderer with the app's spring transition.
              Why: A keyed exit/enter makes changing gallery layouts feel deliberate instead of abrupt. */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`mobile-gallery-${galleryMode}`}
              initial={{ opacity: 0, y: 10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.985 }}
              transition={{ type: "spring", stiffness: 220, damping: 18 }}
              className="flex min-h-0 flex-1"
            >
              <GalleryController
                site={site || ""}
                openedShot={openedShot}
                onOpenedShot={setOpenedShot}
                onDeleteShot={handleDeleteShot}
                preserveScroll={preserveScroll}
                delSelectedShots={deleteSelectedShots}
                downloadSelectedShots={downloadSelectedShots}
                viewSelectedShots={viewSelectedShots}
                selectedShots={selectedShots}
                onSelectedShots={onSelectedShots}
                getUrlBlob={getUrlBlob}
              >
                {renderGallery}
              </GalleryController>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </motion.div>

      {/* Desktop: Side by Side Layout */}
      <motion.div
        id="Section Container"
        layout
        transition={{ ...timing }}
        className="relative z-10 hidden flex-1 lg:flex"
      >
        {/* Gallery -- Centralise until openedShot , then reveal selectedViewer  */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          layout
          className={cn(
            "border-border/50 bg-transparent p-6",
            openedShot ? "border-r lg:w-[55%] lg:flex-none" : "flex-1",
          )}
        >
          {/* What: Keep desktop rendering on the same controller and renderer selection as mobile.
              Why: Query, selection, and shot actions stay consistent at every breakpoint. */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`desktop-gallery-${galleryMode}`}
              initial={{ opacity: 0, y: 10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.985 }}
              transition={{ type: "spring", stiffness: 220, damping: 18 }}
              className="flex min-h-0 flex-1"
            >
              <GalleryController
                site={site}
                openedShot={openedShot}
                onOpenedShot={setOpenedShot}
                preserveScroll={preserveScroll}
                onDeleteShot={handleDeleteShot}
                delSelectedShots={deleteSelectedShots}
                downloadSelectedShots={downloadSelectedShots}
                viewSelectedShots={viewSelectedShots}
                selectedShots={selectedShots}
                onSelectedShots={onSelectedShots}
                getUrlBlob={getUrlBlob}
              >
                {renderGallery}
              </GalleryController>
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* Selected Viewer - Right Column */}
        <AnimatePresence>
          {openedShot && (
            <motion.div
              id="SelectedViewer Container"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ ...timing }}
              layout
              className="w-[45%] p-6"
            >
              <SelectedViewer
                shot={openedShot}
                onClose={() => setOpenedShot(undefined)}
                onPrevious={() => navigateOpenedShot(-1)}
                onNext={() => navigateOpenedShot(1)}
                hasPrevious={hasPreviousShot}
                hasNext={hasNextShot}
                getUrlBlob={getUrlBlob}
                onDelete={handleDeleteShot}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </main>
  );
}

export default React.memo(Shots);
