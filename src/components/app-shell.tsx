import type { CSSProperties, ReactNode } from "react";
import { brand, brandCssVariables } from "@/lib/brand";
import type { GenerationMode } from "@/types/generation";

export function AppShell({
  children,
  mode,
  hideHeader = false,
}: {
  children: ReactNode;
  mode: GenerationMode;
  hideHeader?: boolean;
}) {
  return (
    <div
      className="flex min-h-screen flex-col"
      style={
        {
          ...brandCssVariables(),
          background: brand.colors.light,
          color: "var(--gf-text)",
          fontFamily: "var(--font-dm-sans), var(--gf-font), sans-serif",
        } as CSSProperties
      }
    >
      <div
        className="h-1.5 w-full"
        style={{ background: brand.colors.primary }}
        aria-hidden="true"
      />
      {!hideHeader ? (
        <header style={{ background: brand.ui.navy }}>
          <div className="mx-auto flex w-full max-w-[1480px] items-center justify-between gap-4 px-4 py-4 sm:px-7 lg:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 items-center rounded-full bg-white px-4 shadow-sm">
                <img
                  src={brand.logo.path}
                  alt={brand.logo.alt}
                  className="h-8 w-auto"
                />
              </div>
              <div className="min-w-0 text-white">
                <p className="truncate text-base font-bold tracking-tight sm:text-lg">
                  GoFloaters Studio
                </p>
                <p className="hidden text-xs text-white/65 sm:block">
                  Workspace social creative
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-[11px] font-semibold text-white/90 sm:px-4 sm:text-xs">
              <span className="h-2 w-2 rounded-full" style={{ background: brand.colors.primary }} />
              {mode === "smart-design" ? "Smart Design · Free" : "AI Creative · Paid"}
            </div>
          </div>
        </header>
      ) : null}
      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 sm:px-7 sm:py-8 lg:px-10">
        {children}
      </main>
    </div>
  );
}
