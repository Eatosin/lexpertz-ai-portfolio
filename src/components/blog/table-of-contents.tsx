"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { track } from "@/lib/analytics";
import { useActiveHeading } from "@/lib/hooks/use-active-heading";
import type { TocHeading } from "@/lib/markdown";
import { cn } from "@/lib/utils";

type TableOfContentsProps = {
  headings: TocHeading[];
  children: React.ReactNode;
};

/** Keep the active item clear of the scroll container's edge. */
const ACTIVE_MARGIN = 12;

/**
 * TableOfContents — sticky article outline plus a mobile disclosure.
 *
 * One client wrapper owns both surfaces, so there is a single scroll listener
 * and a single active section. The prose arrives as `children` and stays
 * server-rendered; only this shell hydrates.
 *
 * Desktop (xl+): an unboxed rail in the existing 208px left gutter. The rail
 * is a grid item that stretches to the full prose height, so its inner nav can
 * stay sticky for the whole article.
 *
 * Below xl: a 44px sticky bar at the top of the prose. The current section is
 * the closed label; opening it reveals an overlay panel that does not move the
 * article (no layout shift). Escape, outside pointerdown, and page scroll all
 * close it, and focus returns to the trigger when it was inside the panel.
 */
export function TableOfContents({
  headings,
  children,
}: TableOfContentsProps) {
  const contentRef = React.useRef<HTMLDivElement>(null);
  const activeId = useActiveHeading(headings, contentRef);

  const [open, setOpen] = React.useState(false);
  const panelId = React.useId();
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const navRef = React.useRef<HTMLElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const panelScrollRef = React.useRef<HTMLDivElement>(null);
  const railRef = React.useRef<HTMLElement>(null);

  const active = headings.find((heading) => heading.id === activeId);
  const hasToc = headings.length > 1;

  const close = React.useCallback((restoreFocus = false) => {
    const focusIsInPanel = panelRef.current?.contains(document.activeElement);
    if (restoreFocus || focusIsInPanel) triggerRef.current?.focus();
    setOpen(false);
  }, []);

  React.useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close(true);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (navRef.current?.contains(event.target as Node)) return;
      close();
    };

    const onScroll = () => close();

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, [close, open]);

  const scrollActiveIntoView = React.useCallback(
    (container: HTMLElement | null) => {
      if (!container) return;

      const link = container.querySelector<HTMLElement>(
        '[aria-current="location"]',
      );
      if (!link) return;

      const box = container.getBoundingClientRect();
      const item = link.getBoundingClientRect();

      if (item.top < box.top + ACTIVE_MARGIN) {
        container.scrollTop -= box.top + ACTIVE_MARGIN - item.top;
      } else if (item.bottom > box.bottom - ACTIVE_MARGIN) {
        container.scrollTop += item.bottom - (box.bottom - ACTIVE_MARGIN);
      }
    },
    [],
  );

  React.useEffect(() => {
    scrollActiveIntoView(railRef.current);
  }, [activeId, scrollActiveIntoView]);

  React.useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() =>
      scrollActiveIntoView(panelScrollRef.current),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [activeId, open, scrollActiveIntoView]);

  const handleNavigate = (
    event: React.MouseEvent<HTMLAnchorElement>,
    id: string,
  ) => {
    // Let modified clicks open a new tab/window normally. Closing the panel and
    // stealing focus in this tab would be the wrong response.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    setOpen(false);
    track({ name: "toc_navigate", category: "content", label: id });

    const target = document.getElementById(id);
    if (!target) return;

    // The anchor's default action owns the scroll and the URL hash. Focus the
    // heading so keyboard and screen-reader users land in the new section.
    window.requestAnimationFrame(() =>
      target.focus({ preventScroll: true }),
    );
  };

  if (!hasToc) {
    return (
      <div className="mx-auto mt-10 w-full max-w-3xl min-w-0">{children}</div>
    );
  }

  const renderList = (variant: "rail" | "panel") => (
    <ol className={variant === "rail" ? "border-l border-border" : "py-2"}>
      {headings.map((heading) => {
        const isActive = heading.id === activeId;

        return (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              aria-current={isActive ? "location" : undefined}
              onClick={(event) => handleNavigate(event, heading.id)}
              className={cn(
                "block border-l-2 transition-colors motion-reduce:transition-none",
                variant === "rail"
                  ? "-ml-px min-h-10 py-2.5 pl-3 text-[13px] leading-snug"
                  : "min-h-11 px-3 py-2.5 text-sm leading-snug",
                heading.level === 3 &&
                  (variant === "rail" ? "pl-6 text-xs" : "pl-7 text-[13px]"),
                isActive
                  ? "border-brand-cyan font-medium text-foreground"
                  : "border-transparent text-muted-foreground [@media(hover:hover)]:hover:text-foreground",
              )}
            >
              {heading.text}
            </a>
          </li>
        );
      })}
    </ol>
  );

  return (
    <div
      data-toc
      className="mt-10 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,48rem)_minmax(0,1fr)] xl:gap-x-8"
    >
      <aside className="hidden xl:col-start-1 xl:block">
        <div className="sticky top-24">
          <p aria-hidden="true" className="eyebrow mb-3">
            On this page
          </p>
          <nav
            ref={railRef}
            aria-label="On this page"
            tabIndex={0}
            className="toc-scroll max-h-[calc(100dvh-12rem)] overflow-y-auto overscroll-contain pr-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-cyan"
          >
            {renderList("rail")}
          </nav>
        </div>
      </aside>

      <div className="sticky top-16 z-40 mx-auto w-full max-w-3xl xl:hidden">
        <nav
          ref={navRef}
          aria-label="On this page"
          className="relative border-y border-border bg-background"
        >
          <button
            ref={triggerRef}
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => {
              if (!open) {
                track({
                  name: "toc_open",
                  category: "content",
                  label: "mobile",
                });
              }
              setOpen((value) => !value);
            }}
            className="flex min-h-11 w-full items-center justify-between gap-3 px-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-cyan"
          >
            <span className="min-w-0 truncate text-[13px] font-medium text-foreground">
              {open ? "On this page" : (active?.text ?? "On this page")}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                open && "rotate-180",
              )}
            />
          </button>

          <div
            id={panelId}
            ref={panelRef}
            aria-hidden={open ? undefined : true}
            inert={!open}
            className={cn(
              "absolute inset-x-0 top-full grid overflow-hidden border-b border-border bg-card shadow-lg transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
              open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
            )}
          >
            <div
              ref={panelScrollRef}
              className="min-h-0 max-h-[calc(100dvh-8rem)] overflow-y-auto overscroll-contain"
            >
              {renderList("panel")}
            </div>
          </div>
        </nav>
      </div>

      <div
        ref={contentRef}
        className="mx-auto w-full max-w-3xl min-w-0 pt-6 xl:col-start-2 xl:mx-0 xl:pt-0"
      >
        {children}
      </div>
    </div>
  );
}
