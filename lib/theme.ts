/** Theme preference, stored per device. Light is the default. */
export type ThemePref = "light" | "dark" | "system";
export const THEME_KEY = "sl.theme";

/** Heading typography, stored per device. Standard is the default. */
export type TypePref = "standard" | "typewriter";
export const TYPE_KEY = "sl.type";

/**
 * Runs in <head> before first paint (no flash of the wrong theme or font). Kept
 * as a plain string so it can be inlined; it must not throw if storage is blocked.
 */
export const themeInitScript = `(function(){var r=document.documentElement;try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="dark"&&t!=="system")t="light";r.setAttribute("data-theme",t);var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#161514":"#ffffff");if(localStorage.getItem("${TYPE_KEY}")==="typewriter")r.setAttribute("data-type","typewriter");}catch(e){r.setAttribute("data-theme","light");}})();`;
