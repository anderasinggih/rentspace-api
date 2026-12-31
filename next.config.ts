import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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

function resolveSymlinkedNodeModulesRoot():
  | Record<string, { path: string }>
  | undefined {
  try {
    const cwd = fs.realpathSync(process.cwd());
    const nmPath = path.join(cwd, "node_modules");
    const realNm = fs.realpathSync(nmPath);
    if (realNm !== nmPath && !realNm.startsWith(`${cwd}${path.sep}`)) {
      return { nodevenv: { path: realNm } };
    }
  } catch {
    return undefined;
  }
  return undefined;
}

const additionalRoots = resolveSymlinkedNodeModulesRoot();

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: collectLocalLanOrigins(),
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
    ...(additionalRoots ? { turbopackAdditionalRoots: additionalRoots } : {}),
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
