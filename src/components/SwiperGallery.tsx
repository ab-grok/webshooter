/**
 * What: Renders the shared shot data in the existing Swiper carousel.
 * Why: Keeping this component presentational lets Shots select it alongside MasonryGallery.
 * Changes: Uses the shared active gradient-border feedback rather than translating buttons on press.
 * Edge Case: Directional hover motion remains unchanged.
 */
"use client";

import React from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import {
  A11y,
  EffectCoverflow,
  Keyboard,
  Navigation,
  Scrollbar,
} from "swiper/modules";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import type { GalleryRenderProps } from "./GalleryController";
import ShotCard from "./ShotCard";

import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/scrollbar";
import "swiper/css/effect-coverflow";

function ShotSkeleton() {
  return (
    <div className="mx-auto h-full w-full shrink-0">
      <div className="glass-elevated skeleton-shimmer aspect-9/16 rounded-3xl" />
      <div className="mt-4 flex flex-col gap-2">
        <div className="skeleton-shimmer h-4 w-3/4 rounded-full" />
        <div className="skeleton-shimmer h-3 w-1/2 rounded-full" />
      </div>
    </div>
  );
}

/**
 * What: Displays a horizontally navigable Swiper view and its paging controls.
 * Why: Only Swiper-specific layout and navigation live here; shot actions come from the shared controller.
 */
function SwiperGallery({
  site,
  shots,
  openedShot,
  selectedShots,
  fetchingPrevShots,
  fetchingNextShots,
  shotsLoading,
  noMorePrev,
  noMoreNext,
  onOpenedShot,
  onViewed,
  onDelete,
  toggleSelect,
  getUrlBlob,
  onReachBeginning,
  onReachEnd,
  onSwiper,
  onSlideChange,
}: GalleryRenderProps) {
  // What: Keep Swiper cards and controls inside one mode-specific renderer.
  // Why: Shots can replace this entire subtree with masonry while the controller retains shared state.
  // Edge Case: Skeleton slides are only shown while a page is actively loading.
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 p-4">
        <Swiper
          key={site}
          modules={[EffectCoverflow, Navigation, Keyboard, A11y, Scrollbar]}
          navigation={{
            prevEl: ".gallery-prev",
            nextEl: ".gallery-next",
          }}
          keyboard={{ enabled: true, onlyInViewport: true }}
          effect="coverflow"
          grabCursor
          centeredSlides
          coverflowEffect={{
            rotate: 10,
            stretch: 50,
            depth: 100,
            modifier: 1,
            slideShadows: false,
          }}
          slidesPerView="auto"
          scrollbar={{ draggable: true }}
          onSwiper={onSwiper}
          onSlideChange={onSlideChange}
          onReachBeginning={onReachBeginning}
          onReachEnd={onReachEnd}
          className={`mx-auto min-h-0 max-w-[70vw] pb-12 ${
            openedShot ? "lg:max-w-[55vw]" : "lg:max-w-[80vw]"
          }`}
        >
          {fetchingPrevShots &&
            !noMorePrev &&
            Array.from({ length: 2 }).map((_, index) => (
              <SwiperSlide
                key={`skeleton-older-${index}`}
                className="mx-auto !w-50"
              >
                <ShotSkeleton />
              </SwiperSlide>
            ))}

          {shots.map((shot, localId) => (
            <SwiperSlide
              key={shot.id}
              className="flex !w-50 items-center justify-center"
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
            </SwiperSlide>
          ))}

          {((fetchingNextShots && !noMoreNext) ||
            (shotsLoading && !shots.length)) &&
            Array.from({ length: 5 }).map((_, index) => (
              <SwiperSlide key={`skeleton-newer-${index}`} className="!w-50">
                <ShotSkeleton />
              </SwiperSlide>
            ))}
        </Swiper>
      </div>

      <div className="mt-4 flex items-center justify-center gap-8">
        <Button
          variant="outline"
          size="sm"
          onClick={onReachBeginning}
          disabled={fetchingPrevShots || noMorePrev}
          className="rounded-full bg-transparent text-xs"
        >
          {fetchingPrevShots ? (
            <span className="mr-2 flex items-center gap-2">
              <Loader2 className="h-3 w-3 animate-spin" />
              Loading Older...
            </span>
          ) : (
            "Load Older"
          )}
        </Button>

        <Button
          variant="secondary"
          size="icon"
          className="gallery-prev glass-elevated z-10 size-15 rounded-3xl hover:shadow-md hover:ring-2"
          aria-label="Previous screenshots"
        >
          <motion.div
            initial={false}
            whileHover={{ x: -10 }}
            transition={{ type: "spring", damping: 10, stiffness: 80 }}
          >
            <ChevronLeft className="size-10" />
          </motion.div>
        </Button>

        <Button
          variant="secondary"
          size="icon"
          className="gallery-next glass-elevated z-10 size-15 rounded-3xl hover:shadow-md hover:ring-2"
          aria-label="Next screenshots"
        >
          <motion.div
            initial={false}
            whileHover={{ x: 10 }}
            transition={{ type: "spring", damping: 10, stiffness: 80 }}
          >
            <ChevronRight className="size-10" />
          </motion.div>
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={onReachEnd}
          disabled={fetchingNextShots || noMoreNext}
          className="rounded-full bg-transparent text-xs"
        >
          {fetchingNextShots ? (
            <span className="mr-2 flex items-center gap-2">
              <Loader2 className="h-3 w-3 animate-spin" />
              Loading Newer...
            </span>
          ) : (
            "Load Newer"
          )}
        </Button>
      </div>
    </div>
  );
}

export default React.memo(SwiperGallery);
