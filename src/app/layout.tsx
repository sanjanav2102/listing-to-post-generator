import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { DM_Sans, Inter } from "next/font/google";
import { brand, brandCssVariables } from "@/lib/brand";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "GoFloaters Studio",
  description: "Turn GoFloaters workspace listings into branded social posts.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${inter.variable} h-full antialiased`}
      style={brandCssVariables() as CSSProperties}
    >
      <body
        className="min-h-full"
        style={{ fontFamily: `${brand.fonts.primary}, ${brand.fonts.fallback}` }}
      >
        {children}
      </body>
    </html>
  );
}
