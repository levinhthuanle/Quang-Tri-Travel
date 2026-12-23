"use client";

import dynamic from "next/dynamic";

/**
 * The music player (on by default since 2026-12-23; sound starts on the first interaction) is loaded after the page
 * is interactive instead of being part of the initial bundle on every page (home page LCP budget, tasks T047).
 */
export const BackgroundMusicPlayerLazy = dynamic(
  () => import("./background-music-player").then((module) => module.BackgroundMusicPlayer),
  { ssr: false }
);
