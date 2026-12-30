import os from "node:os";
import type { NextConfig } from "next";

function collectLocalLanOrigins(): string[] {
  const origins = new Set<string>(["*.trycloudflare.com"]);
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) {
      continue;
    }
    for (const entry of entries) {
      if (entry.family === "IPv4" && !entry.internal && entry.address) {
        origins.add(entry.address);
      }
    }
  }

  const extra = process.env.ALLOWED_DEV_ORIGINS ?? "";
  for (const item of extra.split(",")) {
    const cleaned = item.trim();
    if (cleaned) {
      origins.add(cleaned);
    }
  }

  return Array.from(origins);
}

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: collectLocalLanOrigins(),
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
