"use client";

import { useState } from "react";
import { site } from "@/content/site";
import { ArrowIcon } from "@/components/home/home-icons";

export function DemoVideo() {
  const [demoVideoLoaded, setDemoVideoLoaded] = useState(false);

  return (
    <article className="home-video-card">
      {demoVideoLoaded ? (
        <div className="home-video-frame">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${site.mediaDemo.video.id}?autoplay=1&rel=0`}
            title={`${site.mediaDemo.video.title} — third-party reference from ${site.mediaDemo.video.publisher}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      ) : (
        <button
          type="button"
          className="home-video-trigger"
          aria-label={`Play third-party reference video: ${site.mediaDemo.video.title} by ${site.mediaDemo.video.publisher}`}
          onClick={() => setDemoVideoLoaded(true)}
        >
          <img
            src={`https://img.youtube.com/vi/${site.mediaDemo.video.id}/hqdefault.jpg`}
            alt=""
            loading="lazy"
            width="480"
            height="360"
          />
          <span className="home-video-play" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor">
              <path d="M8 5.7c0-.8.9-1.3 1.6-.9l10.1 5.8a1.6 1.6 0 0 1 0 2.8L9.6 19.2c-.7.4-1.6-.1-1.6-.9V5.7Z" />
            </svg>
          </span>
          <span className="home-video-overlay">
            <span>Third-party reference · {site.mediaDemo.video.publisher}</span>
            <strong>{site.mediaDemo.video.title}</strong>
          </span>
        </button>
      )}
      <div className="home-video-caption">
        <div>
          <p className="home-media-label">Reference video</p>
          <h3>{site.mediaDemo.video.title}</h3>
          <p>Published by {site.mediaDemo.video.publisher}; shown only as a client-demo reference.</p>
        </div>
        <a
          href={`https://www.youtube.com/watch?v=${site.mediaDemo.video.id}`}
          target="_blank"
          rel="noreferrer"
        >
          Open on YouTube <ArrowIcon />
        </a>
      </div>
    </article>
  );
}
