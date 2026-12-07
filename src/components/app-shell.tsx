import type { CSSProperties, ReactNode } from "react";
import { brand, brandCssVariables } from "@/lib/brand";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex min-h-full flex-col"
      style={
        {
          ...brandCssVariables(),
          background: "var(--gf-light)",
          color: "var(--gf-text)",
          fontFamily: "var(--font-dm-sans), var(--gf-font), sans-serif",
        } as CSSProperties
      }
    >
      <header style={{ background: brand.colors.secondary }}>
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <img
            src={brand.logo.path}
            alt={brand.logo.alt}
            className="h-12 w-auto"
          />
          <p className="text-sm font-medium" style={{ color: brand.colors.primary }}>
            Studio
          </p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
    </div>
  );
}
