"use client";

import { useRef, useState } from "react";

export type DppReportVideoData = {
  src: string;
  poster: string;
  label: string;
  duration: string;
  title: string;
  summary: string;
};

export function DppReportVideo({ video }: { video: DppReportVideoData }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  function startPlayback() {
    const element = videoRef.current;
    if (!element) return;
    const result = element.play();
    if (result && typeof result.catch === "function") {
      result.catch(() => undefined);
    }
  }

  return (
    <div className="dpp-video-shell">
      <video
        ref={videoRef}
        className="dpp-video"
        controls={started}
        playsInline
        preload="metadata"
        poster={video.poster}
        aria-label={`${video.title} — ${video.duration}, ${video.label}`}
        onPlay={() => setStarted(true)}
      >
        <source src={video.src} type="video/mp4" />
        <p>
          Your browser cannot play this video. <a href={video.src}>Download the report video</a>.
        </p>
      </video>
      {started ? null : (
        <button
          type="button"
          className="dpp-video-overlay"
          aria-label={`Play report video: ${video.title}`}
          onClick={startPlayback}
        >
          <span className="dpp-video-overlay-tag">{video.label}</span>
          <span className="dpp-video-overlay-main">
            <span className="dpp-video-play-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                <path d="M8 5.7c0-.8.9-1.3 1.6-.9l10.1 5.8a1.6 1.6 0 0 1 0 2.8L9.6 19.2c-.7.4-1.6-.1-1.6-.9V5.7Z" />
              </svg>
            </span>
            <span className="dpp-video-overlay-copy">
              <strong>Watch the report</strong>
              <small>{video.duration} · Bangla audio</small>
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
