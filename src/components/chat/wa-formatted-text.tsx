"use client";

import { Fragment } from "react";
import { parseWhatsAppInlineTokens } from "@/lib/whatsapp-format";

interface WaFormattedTextProps {
  text: string;
  isOutbound?: boolean;
}

export function WaFormattedText({
  text,
  isOutbound = false,
}: WaFormattedTextProps) {
  const lines = text.split("\n");

  return (
    <div className="space-y-1 break-words leading-relaxed">
      {lines.map((line, lineIdx) => {
        if (line.trim().length === 0) {
          return <div key={lineIdx} className="h-1.5" />;
        }

        const tokens = parseWhatsAppInlineTokens(line);
        return (
          <p key={lineIdx}>
            {tokens.map((token, tokenIdx) => {
              if (token.type === "bold") {
                return (
                  <strong key={tokenIdx} className="font-semibold">
                    {token.value}
                  </strong>
                );
              }
              if (token.type === "italic") {
                return (
                  <em key={tokenIdx} className="italic opacity-90">
                    {token.value}
                  </em>
                );
              }
              if (token.type === "strike") {
                return (
                  <del key={tokenIdx} className="line-through opacity-75">
                    {token.value}
                  </del>
                );
              }
              if (token.type === "mono") {
                return (
                  <code
                    key={tokenIdx}
                    className={
                      isOutbound
                        ? "rounded bg-white/20 px-1 py-0.5 font-mono text-[11px]"
                        : "rounded bg-zinc-200/80 px-1 py-0.5 font-mono text-[11px] dark:bg-zinc-800"
                    }
                  >
                    {token.value}
                  </code>
                );
              }
              if (token.type === "link") {
                return (
                  <a
                    key={tokenIdx}
                    href={token.value}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      isOutbound
                        ? "break-all underline decoration-white/70 underline-offset-2 hover:decoration-white"
                        : "break-all text-[#007aff] underline underline-offset-2 dark:text-[#0a84ff]"
                    }
                  >
                    {token.value}
                  </a>
                );
              }
              return <Fragment key={tokenIdx}>{token.value}</Fragment>;
            })}
          </p>
        );
      })}
    </div>
  );
}
