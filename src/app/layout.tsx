import { UIProviders } from "@/components/blocks/theme";
import { PortalShell } from "@/components/layout/portal-shell";
import { StudentStoreProvider } from "@/lib/student-store";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-geist-sans", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "BuildX Student Portal", template: "%s · BuildX Portal" },
  description: "Standalone interactive frontend for the Build-X Student Innovation Portal.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#141b2d" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-svh font-sans">
        <UIProviders>
          <StudentStoreProvider>
            <PortalShell>{children}</PortalShell>
          </StudentStoreProvider>
        </UIProviders>
      </body>
    </html>
  );
}
