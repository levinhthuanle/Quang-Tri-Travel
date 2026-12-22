"use client";

import dynamic from "next/dynamic";

/**
 * The music player is off by default (spec 001 FR-003), so its code is loaded after the page is interactive
 * instead of being part of the initial bundle on every page (home page LCP budget, tasks T047).
 */
export const BackgroundMusicPlayerLazy = dynamic(
  () => import("./background-music-player").then((module) => module.BackgroundMusicPlayer),
  { ssr: false }
);
