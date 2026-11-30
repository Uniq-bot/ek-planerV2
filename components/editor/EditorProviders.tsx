"use client";

import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export function EditorProviders({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider delayDuration={300}>
      {children}
      <Toaster position="bottom-center" richColors closeButton />
      <Toaster position="top-right" richColors closeButton />
    </TooltipProvider>
  );
}
