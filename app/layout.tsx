import type { Metadata, Viewport } from "next";

import { APP_CONFIG } from "@/config/app.config";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${APP_CONFIG.name} · ${APP_CONFIG.organisation}`,
    template: `%s · ${APP_CONFIG.name}`,
  },
  description: APP_CONFIG.description,
  applicationName: APP_CONFIG.name,
  robots: { index: false, follow: false },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#164630" },
    { media: "(prefers-color-scheme: dark)", color: "#0b130f" },
  ],
};

// Hydration-safe pre-paint theme bootstrapper (reads persisted user preference before React hydrates).
const THEME_INIT_SCRIPT = `
(function(){
  try {
    var stored = localStorage.getItem("pluck-erp-theme");
    var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (stored === "dark" || (!stored && prefersDark)) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh bg-surface-muted text-ink transition-colors duration-150">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-brand-700 focus:px-3 focus:py-2 focus:text-sm focus:text-white"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
