"use client";

import { AlertCircle, ChevronDown, ChevronUp, Music2, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { brand } from "@/config/brand";

type BackgroundTrack = {
  fileName: string;
  title: string;
  url: string;
  mimeType: string;
};

type MusicState = {
  enabled: boolean;
  isCollapsed: boolean;
  volume: number;
  trackIndex: number;
};

type StatusKey = "noFiles" | "unavailable" | "noPlayable" | "skippedBroken";

// v2 (2026-12-23): music is on by default; a new key so earlier "off" defaults do not stick.
const STORAGE_KEY = `${brand.slug}-background-music-v2`;
const DEFAULT_VOLUME = 0.45;

export function BackgroundMusicPlayer() {
  const t = useTranslations("music");
  const audioRef = useRef<HTMLAudioElement>(null);
  const hasHydratedRef = useRef(false);
  const failedTracksRef = useRef(new Set<string>());
  const [tracks, setTracks] = useState<BackgroundTrack[]>([]);
  const [trackIndex, setTrackIndex] = useState(0);
  // Off by default: music starts only when the visitor turns it on (spec 001 FR-003).
  // On by default (owner request, 2026-12-23). Browsers block sound until the first click or key press, so playback
  // starts on the visitor's first interaction; the toggle turns it off and the choice is remembered.
  const [enabled, setEnabled] = useState(true);
  // Collapsed by default so the (off-by-default) player never covers page content on phones.
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const [isPlaying, setIsPlaying] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);
  const [message, setMessage] = useState<StatusKey | "">("");

  const currentTrack = tracks[trackIndex] ?? null;
  const statusLabel = useMemo(() => {
    if (message) return t(`status.${message}`);
    if (!enabled) return t("status.muted");
    if (needsGesture) return t("status.tapToStart");
    return isPlaying ? t("status.playing") : t("status.ready");
  }, [enabled, isPlaying, message, needsGesture, t]);

  const tryPlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    try {
      await audio.play();
      setIsPlaying(true);
      setNeedsGesture(false);
      setMessage("");
    } catch {
      setIsPlaying(false);
      setNeedsGesture(true);
      setMessage("");
    }
  }, [currentTrack]);

  const moveToNextTrack = useCallback(() => {
    if (tracks.length === 0) return;
    failedTracksRef.current.clear();
    setMessage("");
    setTrackIndex((current) => (current + 1) % tracks.length);
  }, [tracks.length]);

  const moveToPreviousTrack = useCallback(() => {
    if (tracks.length === 0) return;
    failedTracksRef.current.clear();
    setMessage("");
    setTrackIndex((current) => (current - 1 + tracks.length) % tracks.length);
  }, [tracks.length]);

  useEffect(() => {
    const hydrationTimer = window.setTimeout(() => {
      const stored = readStoredState();
      if (stored) {
        setEnabled(stored.enabled);
        setIsCollapsed(stored.isCollapsed);
        setVolume(stored.volume);
        setTrackIndex(stored.trackIndex);
      }
      hasHydratedRef.current = true;
    }, 0);

    return () => window.clearTimeout(hydrationTimer);
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadTracks() {
      try {
        const response = await fetch("/api/background-music", { cache: "no-store" });
        const payload = (await response.json()) as {
          ok?: boolean;
          data?: BackgroundTrack[];
        };

        if (!isMounted) return;
        const nextTracks = payload.ok && Array.isArray(payload.data) ? payload.data : [];
        setTracks(nextTracks);
        setTrackIndex((current) => (nextTracks.length > 0 ? current % nextTracks.length : 0));
        setMessage(nextTracks.length > 0 ? "" : "noFiles");
      } catch {
        if (isMounted) setMessage("unavailable");
      }
    }

    void loadTracks();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
  }, [volume]);

  useEffect(() => {
    if (!hasHydratedRef.current) return;
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        enabled,
        isCollapsed,
        volume,
        trackIndex
      } satisfies MusicState)
    );
  }, [enabled, isCollapsed, trackIndex, volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    if (!enabled) {
      audio.pause();
      return;
    }

    const playTimer = window.setTimeout(() => {
      void tryPlay();
    }, 0);

    return () => window.clearTimeout(playTimer);
  }, [currentTrack, enabled, tryPlay]);

  useEffect(() => {
    if (!enabled || !needsGesture) return;

    function resumeAfterGesture() {
      void tryPlay();
    }

    window.addEventListener("pointerdown", resumeAfterGesture);
    window.addEventListener("keydown", resumeAfterGesture);
    return () => {
      window.removeEventListener("pointerdown", resumeAfterGesture);
      window.removeEventListener("keydown", resumeAfterGesture);
    };
  }, [enabled, needsGesture, tryPlay]);

  async function toggleEnabled() {
    const nextEnabled = !enabled;
    setEnabled(nextEnabled);
    setMessage("");

    if (!nextEnabled) {
      audioRef.current?.pause();
      setIsPlaying(false);
      setNeedsGesture(false);
      return;
    }

    await tryPlay();
  }

  function updateVolume(nextVolume: number) {
    setVolume(nextVolume);
    if (nextVolume > 0 && !enabled) setEnabled(true);
  }

  function selectTrack(nextIndex: number) {
    failedTracksRef.current.clear();
    setMessage("");
    setTrackIndex(nextIndex);
  }

  function handleTrackEnded() {
    failedTracksRef.current.clear();
    moveToNextTrack();
  }

  function handleTrackError() {
    if (!currentTrack || tracks.length === 0) return;

    failedTracksRef.current.add(currentTrack.fileName);
    if (failedTracksRef.current.size >= tracks.length) {
      setIsPlaying(false);
      setNeedsGesture(false);
      setMessage("noPlayable");
      return;
    }

    setMessage("skippedBroken");
    moveToNextTrack();
  }

  return (
    <section
      aria-label={t("playerLabel")}
      data-collapsed={isCollapsed}
      data-music-player
      className={`fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-3 z-toast rounded-[22px] border border-white/65 bg-surface-elevated/[0.88] p-3 text-content shadow-overlay backdrop-blur-xl transition-[width] duration-normal ease-app lg:bottom-5 lg:left-5 ${
        isCollapsed ? "w-[min(13.5rem,calc(100vw-1.5rem))]" : "w-[min(18.5rem,calc(100vw-1.5rem))]"
      }`}
    >
      <div className="flex items-center gap-3">
        <button
          aria-label={enabled ? t("turnOff") : t("turnOn")}
          className={`grid size-11 shrink-0 place-items-center rounded-app transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20 ${
            enabled
              ? "bg-brand text-content-inverse hover:bg-brand-strong"
              : "bg-surface-muted text-content-muted hover:text-content"
          }`}
          onClick={toggleEnabled}
          type="button"
        >
          {enabled ? <Volume2 aria-hidden="true" size={20} /> : <VolumeX aria-hidden="true" size={20} />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {message ? (
              <AlertCircle aria-hidden="true" className="shrink-0 text-warning" size={14} />
            ) : (
              <Music2 aria-hidden="true" className="shrink-0 text-brand-strong" size={14} />
            )}
            <p className="truncate text-sm font-bold">{currentTrack?.title ?? t("defaultTitle", { brand: brand.name })}</p>
          </div>
          <p className="mt-0.5 text-xs font-semibold text-content-muted">{statusLabel}</p>
        </div>

        <button
          aria-label={isCollapsed ? t("expandControls") : t("collapseControls")}
          className="grid size-9 shrink-0 place-items-center rounded-app-sm bg-surface-muted text-content-muted transition hover:text-content focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20"
          onClick={() => setIsCollapsed((value) => !value)}
          title={isCollapsed ? t("expand") : t("collapse")}
          type="button"
        >
          {isCollapsed ? <ChevronUp aria-hidden="true" size={18} /> : <ChevronDown aria-hidden="true" size={18} />}
        </button>
      </div>

      {!isCollapsed ? (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-[2.75rem_1fr_2.75rem] gap-2">
            <button
              aria-label={t("previousTrack")}
              className="grid min-h-10 place-items-center rounded-app bg-surface-muted text-content-muted transition hover:text-content disabled:opacity-40"
              disabled={tracks.length <= 1}
              onClick={moveToPreviousTrack}
              type="button"
            >
              <SkipBack aria-hidden="true" size={17} />
            </button>
            <select
              aria-label={t("chooseTrack")}
              className="min-h-10 rounded-app border border-line bg-surface-elevated px-3 text-xs font-semibold text-content shadow-sm focus:border-brand focus:outline-none focus:ring-4 focus:ring-success/20"
              disabled={tracks.length === 0}
              onChange={(event) => selectTrack(Number(event.target.value))}
              value={trackIndex}
            >
              {tracks.length > 0 ? (
                tracks.map((track, index) => (
                  <option key={track.fileName} value={index}>
                    {track.title}
                  </option>
                ))
              ) : (
                <option value={0}>{t("noTracks")}</option>
              )}
            </select>
            <button
              aria-label={t("nextTrack")}
              className="grid min-h-10 place-items-center rounded-app bg-surface-muted text-content-muted transition hover:text-content disabled:opacity-40"
              disabled={tracks.length <= 1}
              onClick={moveToNextTrack}
              type="button"
            >
              <SkipForward aria-hidden="true" size={17} />
            </button>
          </div>

          <label className="grid gap-1.5 text-xs font-semibold text-content-muted">
            <span className="flex items-center justify-between">
              <span>{t("volume")}</span>
              <span>{Math.round(volume * 100)}%</span>
            </span>
            <input
              aria-label={t("volumeLabel")}
              className="h-2 accent-brand"
              max={1}
              min={0}
              onChange={(event) => updateVolume(Number(event.target.value))}
              step={0.05}
              type="range"
              value={volume}
            />
          </label>
        </div>
      ) : null}

      <audio
        onEnded={handleTrackEnded}
        onError={handleTrackError}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        // Nothing is downloaded until the visitor actually plays (tracks are several MB each).
        preload="none"
        ref={audioRef}
        src={currentTrack?.url}
      />
    </section>
  );
}

function readStoredState() {
  if (typeof window === "undefined") return null;

  try {
    const rawValue = window.localStorage.getItem(STORAGE_KEY);
    if (!rawValue) return null;
    const parsed = JSON.parse(rawValue) as Partial<MusicState>;

    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : true,
      isCollapsed: typeof parsed.isCollapsed === "boolean" ? parsed.isCollapsed : true,
      volume: clampVolume(parsed.volume),
      trackIndex: Number.isInteger(parsed.trackIndex) && parsed.trackIndex !== undefined ? parsed.trackIndex : 0
    } satisfies MusicState;
  } catch {
    return null;
  }
}

function clampVolume(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, value));
}
