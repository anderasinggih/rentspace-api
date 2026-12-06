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
  children: ReactNode;
}

export function FormSheet({
  isOpen,
  onOpenChange,
  title,
  subtitle,
  children,
}: FormSheetProps) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <Modal className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white p-6 shadow-2xl outline-none dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-3xl">
        <Dialog className="outline-none space-y-5">
          {({ close }) => (
            <>
              <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
                <div>
                  <Heading
                    slot="title"
                    className="text-base font-semibold tracking-tight"
                  >
                    {title}
                  </Heading>
                  {subtitle && (
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {subtitle}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  onPress={close}
                  aria-label="Tutup"
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 focus:outline-none"
                >
                  <X className="h-4 w-4" />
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
