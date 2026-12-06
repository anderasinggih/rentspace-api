"use client";

import { X } from "lucide-react";
import { ReactNode } from "react";
import {
  Button,
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
} from "react-aria-components";

interface FormSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  size?: "md" | "lg";
  children: ReactNode;
}

export function FormSheet({
  isOpen,
  onOpenChange,
  title,
  subtitle,
  size = "md",
  children,
}: FormSheetProps) {
  const widthClass = size === "lg" ? "max-w-2xl" : "max-w-lg";

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <Modal
        className={`rp-safe-bottom-sheet w-full ${widthClass} max-h-[88dvh] overflow-y-auto rounded-t-[28px] border border-zinc-200 bg-white p-4 shadow-2xl outline-none dark:border-zinc-800 dark:bg-[#1c1c1e] sm:max-h-[90vh] sm:rounded-2xl sm:p-5`}
      >
        <Dialog className="outline-none space-y-4">
          {({ close }) => (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
                <div className="min-w-0">
                  <Heading
                    slot="title"
                    className="text-sm font-semibold tracking-tight sm:text-base"
                  >
                    {title}
                  </Heading>
                  {subtitle && (
                    <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {subtitle}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  onPress={close}
                  aria-label="Tutup"
                  className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 focus:outline-none"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
              {children}
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
