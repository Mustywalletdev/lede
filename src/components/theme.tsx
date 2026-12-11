"use client";
// Day and night switch. The choice is saved in localStorage; with no saved
// choice the site follows the device setting. A small script in <head> applies
// it before the first paint, so the page never flashes the wrong colours.
import { useSyncExternalStore } from "react";

export const themeScript = `try{var t=localStorage.getItem("lede-theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t}catch(e){}`;

export function ThemeSwitch() {
  // Reads the theme straight off <html>; null while rendering on the server.
  const dark = useSyncExternalStore(
    (cb) => {
      const o = new MutationObserver(cb);
      o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      return () => o.disconnect();
    },
    () => document.documentElement.dataset.theme === "dark",
    () => null,
  );
  const flip = () => {
    const next = !dark;
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try {
      localStorage.setItem("lede-theme", next ? "dark" : "light");
    } catch {
      // private mode: the switch still works for this visit
    }
  };
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark ?? false}
      aria-label="Night mode"
      onClick={flip}
      className="flex items-center gap-2 text-xs text-ink-3 hover:text-ink"
    >
      <span aria-hidden>Day</span>
      <span className="relative inline-block h-5 w-9 rounded-full border border-rule bg-paper-2 transition-colors">
        <span
          className={`absolute top-0.5 left-0.5 size-3.5 rounded-full bg-ink transition-transform duration-200 ${dark ? "translate-x-4" : ""} ${dark === null ? "opacity-0" : ""}`}
        />
      </span>
      <span aria-hidden>Night</span>
    </button>
  );
}
