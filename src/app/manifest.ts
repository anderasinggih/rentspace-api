import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/admin",
    name: "RentalPlus",
    short_name: "RentalPlus",
    description:
      "Aplikasi manajemen rental HP, WhatsApp API, kalender timeline, CRM, dan keuangan",
    start_url: "/admin",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/api/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/api/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
