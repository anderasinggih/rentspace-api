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
    icon: "/images/pwa/icon-192.png",
    apple: "/images/pwa/apple-touch-icon.png",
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
      className={`${geistSans.variable} ${geistMono.variable} ${theme} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#f5f5f7] text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] transition-colors">
        <div aria-hidden="true" className="rp-safe-top-shield print:hidden" />
        <MobileZoomGuard />
        {children}
      </body>
    </html>
  );
}
