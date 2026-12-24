import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReelForge Studio — Cinematic Motion-Graphics & Reel Maker",
  description:
    "Browser-based cinematic motion-graphics video editor, Web Audio locked timeline, auto-captions, and Gemini AI troubleshooting studio.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-obsidian-950 text-slate-100 antialiased selection:bg-amber-500/30 selection:text-amber-100 overflow-x-hidden font-sans">
        {children}
      </body>
    </html>
  );
}
