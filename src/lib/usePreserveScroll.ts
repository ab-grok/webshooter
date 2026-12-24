"use client";
// lib/usePreserveScroll.ts
import { useCallback, useRef } from "react";
import type { Swiper as SwiperType } from "swiper";
import type { shotData } from "@/lib/types";

/**
 * What: Stores a per-site anchor consisting of shot ID, local index, and viewport offset.
 * Why: IDs survive prepends and mode changes, while the offset restores masonry's exact view.
 * Edge Case: A deleted anchor can use its saved index to move to a neighboring shot.
 */
type swiperRef = {
  swiper: SwiperType;
  site: string;
};

export type galleryPosition = {
  shotId: number;
  localId: number;
  offset: number;
};

type restore = {
  site: string;
  shots: shotData[];
  prevLocalId?: number;
};

export type preserveScrollType = {
  capturePosition: (
    site: string,
    position?: galleryPosition,
  ) => swiperRef[] | null;
  restorePosition: (object: restore) => boolean;
  swiperRefs: React.RefObject<swiperRef[]>;
  getPosition: (site: string) => galleryPosition | undefined;
};

/**
 * What: Keeps gallery positions and active Swiper instances in parent-owned refs.
 * Why: Mode-specific renderers unmount, but the parent hook remains mounted and retains anchors.
 * Edge Case: A site without a saved position starts at its renderer's default position.
 */
export function usePreserveScroll(): preserveScrollType {
  const swiperRefs = useRef<swiperRef[]>([]);
  const positions = useRef(new Map<string, galleryPosition>());

  // What: Save an anchor for a site and report whether it has a registered Swiper instance.
  // Why: Masonry and Swiper write to one shared position map through the same callback.
  const capturePosition = useCallback(
    (site: string, position?: galleryPosition): swiperRef[] | null => {
      if (position) positions.current.set(site, position);
      return swiperRefs.current.some((entry) => entry.site === site)
        ? swiperRefs.current
        : null;
    },
    [],
  );

  // What: Read the current saved anchor for a site.
  // Why: Newly mounted renderers use it to restore the same shot without state-driven rerenders.
  const getPosition = useCallback(
    (site: string) => positions.current.get(site),
    [],
  );

  // What: Move the registered Swiper to the saved shot ID, or a requested fallback index.
  // Why: Data prepends change local indexes, so restoration resolves the ID against current data.
  // Edge Case: Return false if there is no live Swiper or the target no longer exists.
  const restorePosition = useCallback(
    ({ site, shots, prevLocalId }: restore): boolean => {
      const currentSwiper = swiperRefs.current.find(
        (entry) => entry.site === site,
      )?.swiper;
      if (!currentSwiper || currentSwiper.destroyed) return false;

      const currentPosition = positions.current.get(site);
      const targetIndex =
        prevLocalId !== undefined
          ? Math.min(prevLocalId, shots.length - 1)
          : shots.findIndex((shot) => shot.id === currentPosition?.shotId);
      if (targetIndex < 0 || !shots[targetIndex]) return false;

      const target = shots[targetIndex];
      positions.current.set(site, {
        shotId: target.id,
        localId: targetIndex,
        offset: 0,
      });
      currentSwiper.slideTo(targetIndex, 100);
      return true;
    },
    [],
  );

  return {
    capturePosition,
    restorePosition,
    swiperRefs,
    getPosition,
  };
}
