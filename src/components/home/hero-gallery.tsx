"use client";

import { useEffect, useMemo, useState, type TransitionEvent as ReactTransitionEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { homeCategories } from "@/components/home/home-data";
import { ArrowIcon } from "@/components/home/home-icons";

const experimentEnabled = process.env.NEXT_PUBLIC_EXPERIMENT === "1";

export type HeroGalleryDivision = {
  id: string;
  name: string;
  imageUrl: string;
  imageAlt: string;
  subcategories: string[];
  href: string;
};

type HeroSlideItem = {
  id: string;
  name: string;
  examples: string;
  image: string;
  imageAlt: string;
  href: string;
};

const fallbackHeroCategories: HeroSlideItem[] = homeCategories.map((c) => ({
  id: c.id,
  name: c.name,
  examples: c.examples,
  image: c.image,
  imageAlt: c.imageAlt,
  href: c.href,
}));

const heroGalleryVisible = 4;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function normalizeGalleryPosition(position: number, count: number) {
  return count + (((position % count) + count) % count);
}

export function HeroGallery({ divisions }: { divisions?: HeroGalleryDivision[] }) {
  const heroCategories: HeroSlideItem[] = useMemo(() => {
    if (divisions && divisions.length > 0) {
      return divisions.map((d) => ({
        id: d.id,
        name: d.name,
        examples: d.subcategories.slice(0, 5).join(", ") || d.name,
        image: d.imageUrl,
        imageAlt: d.imageAlt,
        href: d.href,
      }));
    }
    return fallbackHeroCategories;
  }, [divisions]);

  const heroCategoryCount = heroCategories.length;
  const heroGalleryCells = useMemo(
    () =>
      Array.from({ length: heroCategoryCount * 3 }, (_, cellIndex) => ({
        category: heroCategories[cellIndex % heroCategoryCount]!,
        categoryIndex: cellIndex % heroCategoryCount,
        cellIndex,
      })),
    [heroCategories, heroCategoryCount],
  );

  const [galleryPosition, setGalleryPosition] = useState(heroCategoryCount);
  const [gallerySnapping, setGallerySnapping] = useState(false);
  const [galleryHovered, setGalleryHovered] = useState(false);
  const [galleryFocused, setGalleryFocused] = useState(false);
  const activeHeroSlide = ((galleryPosition % heroCategoryCount) + heroCategoryCount) % heroCategoryCount;
  const heroSlide = heroCategories[activeHeroSlide] ?? heroCategories[0]!;

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (
        galleryHovered ||
        galleryFocused ||
        document.visibilityState !== "visible" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }
      setGalleryPosition((position) => position + 1);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [galleryFocused, galleryHovered]);

  useEffect(() => {
    if (!gallerySnapping) return;
    const frame = window.requestAnimationFrame(() => setGallerySnapping(false));
    return () => window.cancelAnimationFrame(frame);
  }, [gallerySnapping]);

  function moveGalleryBy(delta: number) {
    if (gallerySnapping) return;
    setGalleryPosition((position) => {
      const next = position + delta;
      if (prefersReducedMotion() || next < 0 || next >= heroCategoryCount * 3) {
        return normalizeGalleryPosition(next, heroCategoryCount);
      }
      return next;
    });
  }

  function selectGalleryCell(cellIndex: number) {
    if (gallerySnapping) return;
    setGalleryPosition((position) => {
      if (cellIndex < position || cellIndex > position + heroGalleryVisible - 1) return position;
      return prefersReducedMotion() ? normalizeGalleryPosition(cellIndex, heroCategoryCount) : cellIndex;
    });
  }

  function handleGalleryTransitionEnd(event: ReactTransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.propertyName !== "transform") return;
    if (galleryPosition < heroCategoryCount || galleryPosition >= heroCategoryCount * 2) {
      setGallerySnapping(true);
      setGalleryPosition(normalizeGalleryPosition(galleryPosition, heroCategoryCount));
    }
  }

  return (
    <div
      className="home-hero-visual"
      role="region"
      aria-label="Featured product categories"
      aria-roledescription="carousel"
      onMouseEnter={() => setGalleryHovered(true)}
      onMouseLeave={() => setGalleryHovered(false)}
      onFocusCapture={() => setGalleryFocused(true)}
      onBlurCapture={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
          setGalleryFocused(false);
        }
      }}
    >
      <div className="home-gallery-media">
        {experimentEnabled ? (
          <Image
            key={heroSlide.image}
            className="home-gallery-photo"
            src={heroSlide.image}
            alt={heroSlide.imageAlt}
            fill
            sizes="(max-width: 1000px) 100vw, 48vw"
            fetchPriority="high"
            preload
          />
        ) : (
          <img
            key={heroSlide.image}
            className="home-gallery-photo"
            src={heroSlide.image}
            alt={heroSlide.imageAlt}
            fetchPriority="high"
          />
        )}
        <div className="home-gallery-label">
          <strong>{heroSlide.name}</strong>
        </div>
        <div className="home-gallery-nav" aria-label="Move between featured categories">
          <button
            type="button"
            aria-label="Previous featured category"
            onClick={() => moveGalleryBy(-1)}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="none">
              <path d="M12.5 4.5 7 10l5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Next featured category"
            onClick={() => moveGalleryBy(1)}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="none">
              <path d="M7.5 4.5 13 10l-5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <Link
          href={heroSlide.href}
          className="home-gallery-action"
          aria-label={`Explore ${heroSlide.name} sourcing`}
        >
          <ArrowIcon />
        </Link>
      </div>
      <div className="home-gallery-controls" role="group" aria-label="Browse product categories">
        <div
          className={`home-gallery-track${gallerySnapping ? " is-snapping" : ""}`}
          style={{ transform: `translateX(calc(var(--gallery-step) * -${galleryPosition}))` }}
          onTransitionEnd={handleGalleryTransitionEnd}
        >
          {heroGalleryCells.map(({ category, categoryIndex, cellIndex }) => {
            const isVisible =
              cellIndex >= galleryPosition && cellIndex < galleryPosition + heroGalleryVisible;
            const isActive = activeHeroSlide === categoryIndex;
            return (
              <button
                key={cellIndex}
                type="button"
                tabIndex={isVisible ? 0 : -1}
                aria-hidden={isVisible ? undefined : true}
                aria-pressed={isVisible ? isActive : undefined}
                aria-label={`Preview ${category.name}`}
                onClick={() => selectGalleryCell(cellIndex)}
              >
                <img src={category.image} alt="" loading="eager" decoding="async" />
                <span>{category.name}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="home-gallery-caption">
        <span>{heroSlide.examples}</span>
        <Link href={heroSlide.href}>
          Discuss this category <ArrowIcon />
        </Link>
      </div>
    </div>
  );
}
