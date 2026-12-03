"use client";
import * as React from "react";
import { Monitor, Moon, Sun, Check } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { THEME_KEY, type ThemePref } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: ThemePref; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

function isDark(pref: ThemePref): boolean {
  return pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
}

function apply(pref: ThemePref) {
  document.documentElement.setAttribute("data-theme", pref);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", isDark(pref) ? "#161514" : "#ffffff");
}

/** Light / Dark / System switch. Remembered on this device. */
export function ThemeToggle({ className }: { className?: string }) {
  const [pref, setPref] = React.useState<ThemePref>("light");

  React.useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    if (current === "dark" || current === "system" || current === "light") setPref(current);
  }, []);

  // Follow the device while on "System".
  React.useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  const choose = (p: ThemePref) => {
    setPref(p);
    apply(p);
    try {
      window.localStorage.setItem(THEME_KEY, p);
    } catch {
      /* storage blocked: applies for this visit only */
    }
  };

  const CurrentIcon = pref === "dark" ? Moon : pref === "system" ? Monitor : Sun;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn("flex size-10 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text", className)}
        aria-label={`Theme: ${pref}. Change theme`}
      >
        <CurrentIcon className="size-[18px]" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-40">
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        {OPTIONS.map(({ value, label, Icon }) => (
          <DropdownMenuItem key={value} onSelect={() => choose(value)}>
            <Icon /> {label}
            {pref === value ? <Check className="ml-auto !text-accent" aria-label="Selected" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
