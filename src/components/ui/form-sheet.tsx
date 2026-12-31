"use client";

import { X } from "lucide-react";
import { type PointerEvent, type ReactNode, useRef } from "react";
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
  const pointerDownOnBackdropRef = useRef(false);
  const widthClass = size === "lg" ? "max-w-2xl" : "max-w-lg";

  function handleOverlayPointerDown(event: PointerEvent<HTMLDivElement>) {
    pointerDownOnBackdropRef.current = event.target === event.currentTarget;
  }

  function handleOverlayClick(event: React.MouseEvent<HTMLDivElement>) {
    const clickedBackdrop =
      pointerDownOnBackdropRef.current && event.target === event.currentTarget;
    pointerDownOnBackdropRef.current = false;
    if (clickedBackdrop) {
      onOpenChange(false);
    }
  }

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={false}
      onPointerDown={handleOverlayPointerDown}
      onClick={handleOverlayClick}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <Modal
        className={`flex w-full ${widthClass} max-h-[88dvh] flex-col overflow-hidden rounded-t-[24px] border border-zinc-200 bg-white shadow-2xl outline-none dark:border-zinc-800 dark:bg-[#1c1c1e] sm:max-h-[90vh] sm:rounded-2xl`}
      >
        <Dialog className="flex min-h-0 flex-1 flex-col outline-none">
          {({ close }) => (
            <>
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3.5 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:px-5">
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
                  className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-zinc-200 text-zinc-700 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 focus:outline-none"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="rp-safe-bottom-sheet min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-3.5 sm:px-5 sm:py-4">
                {children}
              </div>
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
