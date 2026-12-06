"use client";

import Image from "next/image";

interface CustomerAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: "sm" | "md" | "lg";
}

function getInitial(name: string): string {
  const char = name.trim().charAt(0).toUpperCase();
  return char || "W";
}

export function CustomerAvatar({
  name,
  avatarUrl,
  size = "md",
}: CustomerAvatarProps) {
  const sizeClass =
    size === "lg"
      ? "h-16 w-16 text-lg"
      : size === "sm"
        ? "h-9 w-9 text-xs"
        : "h-10 w-10 text-xs";

  const px = size === "lg" ? 64 : size === "sm" ? 36 : 40;

  if (avatarUrl && avatarUrl.startsWith("/api/whatsapp/media/")) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-full bg-zinc-200 dark:bg-[#1c1c1e] ${sizeClass}`}
      >
        <Image
          src={avatarUrl}
          alt={name}
          width={px}
          height={px}
          unoptimized
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full bg-zinc-200 font-semibold text-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-200 ${sizeClass}`}
    >
      {getInitial(name)}
    </div>
  );
}
