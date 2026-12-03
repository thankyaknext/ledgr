/** Theme preference, stored per device. Light is the default. */
export type ThemePref = "light" | "dark" | "system";
export const THEME_KEY = "sl.theme";

/**
 * Runs in <head> before first paint (no flash of the wrong theme). Kept as a
 * plain string so it can be inlined; it must not throw if storage is blocked.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="dark"&&t!=="system")t="light";document.documentElement.setAttribute("data-theme",t);var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#161514":"#ffffff");}catch(e){document.documentElement.setAttribute("data-theme","light");}})();`;
