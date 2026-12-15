import { LogoMark } from "@/components/shell/logo";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import { ThemeToggle } from "@/components/shell/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-band">
      <ThemeToggle className="absolute right-3 top-3" />
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 flex flex-col items-center text-center">
            <span className="flex size-11 items-center justify-center rounded-lg border border-chip-teal-bd bg-chip-teal-bg"><LogoMark className="size-7" /></span>
            <div className="mt-3 text-xl font-bold tracking-tight">{APP_NAME}</div>
            <div className="mt-1 text-sm text-muted">{APP_TAGLINE}</div>
          </div>
          <div className="rounded-xl border border-border bg-canvas p-6 shadow-lift sm:p-7">{children}</div>
        </div>
      </main>
      <footer className="pb-6 text-center text-xs text-muted">Location is used only at clock-in and clock-out.</footer>
    </div>
  );
}
