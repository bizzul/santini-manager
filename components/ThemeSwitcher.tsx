"use client";

import { useTheme } from "next-themes";
import type { ComponentType } from "react";
import { useEffect, useState } from "react";
import { Moon, Sun, SunMoon } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/i18n-provider";
import {
  SITE_THEME_DEFAULT_MODE,
  SITE_THEME_MODE_STORAGE_KEY,
  SITE_THEME_MODE_VALUES,
  type SiteThemeMode,
} from "@/lib/site-theme";

const MODE_META: Record<
  SiteThemeMode,
  { labelKey: string; icon: ComponentType<{ className?: string }> }
> = {
  light: { labelKey: "theme.light", icon: Sun },
  dark: { labelKey: "theme.dark", icon: Moon },
  adaptive: { labelKey: "theme.adaptive", icon: SunMoon },
};

export function ThemeSwitcher() {
  const t = useT();
  const [mounted, setMounted] = useState(false);
  const [currentMode, setCurrentMode] = useState<SiteThemeMode>(SITE_THEME_DEFAULT_MODE);
  const { setTheme } = useTheme();
  const { state } = useSidebar();
  const isCollapsed = state === "collapsed";

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const applyMode = (mode: SiteThemeMode) => {
      setCurrentMode(mode);
      if (mode === "dark") {
        setTheme("dark");
      } else if (mode === "light") {
        setTheme("light");
      } else {
        setTheme("system");
      }
    };

    const syncMode = () => {
      const stored = window.localStorage.getItem(SITE_THEME_MODE_STORAGE_KEY);
      if (stored && SITE_THEME_MODE_VALUES.includes(stored as SiteThemeMode)) {
        applyMode(stored as SiteThemeMode);
        return;
      }

      const fromDataset = document.documentElement.dataset
        .siteThemeMode as SiteThemeMode | undefined;
      if (fromDataset && SITE_THEME_MODE_VALUES.includes(fromDataset)) {
        applyMode(fromDataset);
        return;
      }

      applyMode(SITE_THEME_DEFAULT_MODE);
    };

    syncMode();
    window.addEventListener("site-theme-mode-change", syncMode);
    window.addEventListener("storage", syncMode);
    return () => {
      window.removeEventListener("site-theme-mode-change", syncMode);
      window.removeEventListener("storage", syncMode);
    };
  }, [mounted, setTheme]);

  const handleSelectMode = (mode: SiteThemeMode) => {
    window.localStorage.setItem(SITE_THEME_MODE_STORAGE_KEY, mode);
    setCurrentMode(mode);
    if (mode === "dark") {
      setTheme("dark");
    } else if (mode === "light") {
      setTheme("light");
    } else {
      setTheme("system");
    }
    window.dispatchEvent(new Event("site-theme-mode-change"));
  };

  if (!mounted) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          "rounded-2xl border border-slate-600/70 bg-[hsl(var(--sidebar-card)/0.5)] p-2 shadow-[0_10px_24px_hsl(var(--sidebar-card-shadow)/0.12)] dark:bg-black/10 dark:shadow-none",
          isCollapsed ? "h-[124px] w-full" : "h-[52px] w-full"
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        "rounded-2xl border border-slate-600/70 bg-[hsl(var(--sidebar-card)/0.5)] p-2 shadow-[0_10px_24px_hsl(var(--sidebar-card-shadow)/0.12)] dark:bg-black/10 dark:shadow-none",
        "w-full"
      )}
    >
      <div
        className={cn(
          "flex gap-1",
          isCollapsed ? "flex-col items-center" : "items-center"
        )}
      >
        {SITE_THEME_MODE_VALUES.map((mode) => {
          const Icon = MODE_META[mode].icon;
          const isActive = currentMode === mode;

          return (
            <button
              key={mode}
              type="button"
              onClick={() => handleSelectMode(mode)}
              aria-label={`Tema: ${t(MODE_META[mode].labelKey)}`}
              className={cn(
                "flex items-center justify-center rounded-xl border transition-colors",
                "border-transparent text-[hsl(var(--sidebar-foreground)/0.68)] hover:bg-[hsl(var(--sidebar-card-strong)/0.7)] hover:text-[hsl(var(--sidebar-foreground))]",
                "dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white",
                isCollapsed ? "h-9 w-9" : "h-9 flex-1 gap-1.5 px-2",
                isActive &&
                  "border-[hsl(var(--sidebar-border)/0.8)] bg-[hsl(var(--sidebar-card-strong)/0.95)] text-[hsl(var(--sidebar-foreground))] shadow-sm dark:border-white/10 dark:bg-white/15 dark:text-white"
              )}
              title={`Tema: ${t(MODE_META[mode].labelKey)}`}
            >
              <Icon className="h-4 w-4" />
              {!isCollapsed && (
                <span className="text-[11px] font-medium">{t(MODE_META[mode].labelKey)}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
