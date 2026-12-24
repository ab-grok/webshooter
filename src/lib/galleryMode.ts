/**
 * What: Defines the gallery renderer choices used by the page, navbar, and Shots.
 * Why: One lowercase union keeps mode comparisons and state updates consistent.
 */
export type GalleryMode = "swiper" | "masonry";
