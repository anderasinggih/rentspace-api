import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MobileZoomGuard } from "@/components/mobile-zoom-guard";
import { resolveInitialTheme } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "RentalPlus",
  description:
    "Sistem Manajemen Rental HP, WhatsApp Order, CRM, Promo, dan Keuangan",
  appleWebApp: {
    capable: true,
    title: "RentalPlus",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/api/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/api/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/api/brand/icon-192.png",
    apple: "/api/brand/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = await resolveInitialTheme();

  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} ${theme} antialiased`}
    >
      <body className="min-h-screen flex flex-col bg-[#f5f5f7] text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] transition-colors">
        <div aria-hidden="true" className="rp-safe-top-shield print:hidden" />
        <MobileZoomGuard />
        {children}
      </body>
    </html>
  );
}
