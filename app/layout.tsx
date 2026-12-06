import type { Metadata } from "next";
import { EditorProviders } from "@/components/editor/EditorProviders";
import "./globals.css";
import "./editor-typography.css";
import "./workspace-chrome.css";

export const metadata: Metadata = {
  title: "EK Planner — 2D Architectural & Floor Planning Workspace",
  description:
    "Professional 2D architectural floor planning editor with real-world measurements, snapping, and layers.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full overflow-hidden bg-white text-slate-900">
        <EditorProviders>{children}</EditorProviders>
      </body>
    </html>
  );
}
