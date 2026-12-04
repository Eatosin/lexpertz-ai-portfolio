"use client";

import * as React from "react";

import type { TocHeading } from "@/lib/markdown";

/** Fixed site header height (`h-16`). */
const HEADER_HEIGHT = 64;
/** Mobile TOC bar height (`h-11`). */
const MOBILE_BAR_HEIGHT = 44;

/**
 * useActiveHeading — the TOC's current section.
 *
 * Deliberately not a thin IntersectionObserver band. This walks the headings
 * and picks the last one whose top has crossed a reading line at ~33% of the
 * usable viewport. That resolves correctly after scrollbar drags, Home/End,
 * anchor jumps, and layout shifts, all of which can move a heading from below
 * the line to above it between observations.
 *
 * The work is rAF-throttled and only reads layout for the handful of headings
 * in one article. A ResizeObserver and `document.fonts.ready` re-run it when
 * images or webfonts settle.
 */
export function useActiveHeading(
  headings: TocHeading[],
  contentRef: React.RefObject<HTMLElement | null>,
): string | null {
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const activeRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (headings.length === 0) return;

    let frame = 0;

    const commit = (next: string | null) => {
      if (activeRef.current === next) return;
      activeRef.current = next;
      setActiveId(next);
    };

    const compute = () => {
      const isDesktop = window.matchMedia("(min-width: 1280px)").matches;
      const bar = isDesktop ? 0 : MOBILE_BAR_HEIGHT;
      const line =
        HEADER_HEIGHT +
        bar +
        Math.max(0, window.innerHeight - HEADER_HEIGHT - bar) * 0.33;

      let current: string | null = null;

      for (const heading of headings) {
        const element = document.getElementById(heading.id);
        if (!element) continue;

        if (element.getBoundingClientRect().top <= line) {
          current = heading.id;
        } else {
          break;
        }
      }

      commit(current);
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        compute();
      });
    };

    // A deep link should report its section immediately, before the browser
    // finishes restoring the scroll position.
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (hash && headings.some((heading) => heading.id === hash)) {
      commit(hash);
    }

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedule);
    if (contentRef.current) observer?.observe(contentRef.current);

    document.fonts?.ready.then(schedule).catch(() => {});

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
      observer?.disconnect();
    };
  }, [contentRef, headings]);

  return activeId;
}
