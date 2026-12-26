"use client";

import { useEffect, useRef, useState } from "react";

type Area = {
  title: string;
  description: string;
  moduleCoverage: string;
};

export function DppHeroVideo({
  productName,
  areas,
}: {
  productName: string;
  areas: readonly Area[];
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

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

  useEffect(() => {
    const video = videoRef.current;
    if (!video || areas.length === 0) return;

    function syncActiveArea() {
      if (!video) return;
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 48;
      const segment = duration / areas.length;
      const next = Math.min(areas.length - 1, Math.max(0, Math.floor(video.currentTime / segment)));
      setActiveIndex((current) => (current === next ? current : next));
    }

    video.addEventListener("timeupdate", syncActiveArea);
    video.addEventListener("loadedmetadata", syncActiveArea);
    video.addEventListener("seeked", syncActiveArea);
    syncActiveArea();

    return () => {
      video.removeEventListener("timeupdate", syncActiveArea);
      video.removeEventListener("loadedmetadata", syncActiveArea);
      video.removeEventListener("seeked", syncActiveArea);
    };
  }, [areas.length]);

  return (
    <div className="dpp-video">
      <div className="dpp-video-stage">
        <div className="dpp-video-frame">
          <video
            ref={videoRef}
            poster="/media/dpp-six-parts-poster.jpg"
            muted
            loop
            playsInline
            preload="metadata"
            aria-label={`${productName}: six product passport readiness areas`}
          >
            <source src="/media/dpp-six-parts.mp4" type="video/mp4" />
          </video>
        </div>
        <div className="dpp-video-panel" aria-label={`${productName} readiness area detail`}>
          <div className="dpp-video-panel-live">
            {areas.map((area, index) => {
              const isActive = index === activeIndex;
              return (
                <div
                  key={area.title}
                  className={`dpp-video-panel-content${isActive ? " is-active" : ""}`}
                  aria-hidden={!isActive}
                >
                  <span className="dpp-video-index">{String(index + 1).padStart(2, "0")}</span>
                  <h2>{area.title}</h2>
                  <p className="dpp-video-desc">{area.description}</p>
                  <span className="dpp-video-rule" aria-hidden="true" />
                  <strong className="dpp-video-label">In Rexyl’s current module:</strong>
                  <p className="dpp-video-body">{area.moduleCoverage}</p>
                </div>
              );
            })}
          </div>
          <div className="dpp-video-steps" aria-hidden="true">
            {areas.map((area, index) => (
              <span key={area.title} className={index === activeIndex ? "is-active" : undefined} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
