"use client";

import { useEffect, useRef, useState } from "react";

export function DppHeroVideo({ productName }: { productName: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPaused, setIsPaused] = useState(true);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    function syncPlayback() {
      if (!video) return;
      if (reduceMotion.matches) {
        video.pause();
        return;
      }
      const play = video.play();
      if (play) play.catch(() => setIsPaused(true));
    }

    syncPlayback();
    reduceMotion.addEventListener("change", syncPlayback);

    return () => reduceMotion.removeEventListener("change", syncPlayback);
  }, []);

  async function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      try {
        video.muted = true;
        await video.play();
      } catch {
        setIsPaused(true);
      }
      return;
    }

    video.pause();
  }

  return (
    <figure className="dpp-video">
      <div className="dpp-video-frame">
        <video
          ref={videoRef}
          poster="/media/dpp-six-parts-poster.jpg"
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={`${productName}: six product passport readiness areas`}
          aria-describedby="dpp-video-caption"
          onPlay={() => setIsPaused(false)}
          onPause={() => setIsPaused(true)}
        >
          <source src="/media/dpp-six-parts.mp4" type="video/mp4" />
        </video>
      </div>
      <figcaption className="dpp-video-caption">
        <p id="dpp-video-caption">
          Example product fields shown for illustration. Not a live batch, EU registry entry or declaration of
          conformity.
        </p>
        <button
          type="button"
          className="dpp-video-toggle"
          onClick={togglePlayback}
          aria-label={isPaused ? "Play product passport animation" : "Pause product passport animation"}
        >
          {isPaused ? (
            <svg aria-hidden="true" viewBox="0 0 12 12" fill="currentColor">
              <path d="M3 2.2v7.6L10 6 3 2.2Z" />
            </svg>
          ) : (
            <svg aria-hidden="true" viewBox="0 0 12 12" fill="currentColor">
              <path d="M3 2.2h2.2v7.6H3V2.2Zm3.8 0H9v7.6H6.8V2.2Z" />
            </svg>
          )}
          <span>{isPaused ? "Play" : "Pause"}</span>
        </button>
      </figcaption>
    </figure>
  );
}
