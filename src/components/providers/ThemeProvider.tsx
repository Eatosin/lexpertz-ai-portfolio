"use client";

import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import type { ComponentProps } from "react";
import { useEffect } from "react";

type ThemeProviderProps = ComponentProps<typeof NextThemesProvider>;

/**
 * Keep the browser chrome in step with the resolved page theme.
 *
 * The initial `themeColor` array in `app/layout.tsx` covers first paint for
 * light/dark OS preferences; this effect corrects it when the visitor has
 * stored an explicit override.
 */
function ThemeColorSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (resolvedTheme !== "light" && resolvedTheme !== "dark") return;

    const color = resolvedTheme === "light" ? "#ffffff" : "#050506";
    document
      .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute("content", color));
  }, [resolvedTheme]);

  return null;
}

/**
 * Three-way theme support: Light, Dark, and System.
 *
 * `next-themes` owns the pre-paint class script, localStorage persistence, and
 * the system media listener. `system` is the default so a first visit follows
 * the OS; the explicit options are the visitor's override.
 */
export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="lexpertz-theme"
      disableTransitionOnChange
      {...props}
    >
      <ThemeColorSync />
      {children}
    </NextThemesProvider>
  );
}
