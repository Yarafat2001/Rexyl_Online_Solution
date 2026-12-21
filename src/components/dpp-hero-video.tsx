"use client";

import { useEffect, useRef } from "react";

export function DppHeroVideo({ productName }: { productName: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);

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
      if (play) play.catch(() => undefined);
    }

    syncPlayback();
    reduceMotion.addEventListener("change", syncPlayback);

    return () => reduceMotion.removeEventListener("change", syncPlayback);
  }, []);

  return (
    <div className="dpp-video">
      <div className="dpp-video-frame">
        <video
          ref={videoRef}
          poster="/media/dpp-six-parts-poster.jpg"
          muted
          loop
          playsInline
          preload="auto"
          aria-label={`${productName}: six product passport readiness areas`}
        >
          <source src="/media/dpp-six-parts.mp4" type="video/mp4" />
        </video>
      </div>
    </div>
  );
}
