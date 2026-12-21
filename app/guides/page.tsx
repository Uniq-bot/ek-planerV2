import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { GuideBrowser } from "./GuideBrowser";

export const metadata: Metadata = {
  title: "Guides and keyboard shortcuts | EK Planner",
  description: "Learn to draw, furnish, measure and share a floor plan, then explore it in 3D.",
};

export default function GuidesPage() {
  return (
    <div className="flex h-dvh flex-col bg-white">
      <header className="shrink-0 border-b border-slate-200">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="EK Planner home">
              <Image src="/brand/ek-planner-logo.png" alt="EK Planner" width={256} height={119}
                unoptimized className="h-7 w-auto" />
            </Link>
            <span className="border-l border-slate-200 pl-4 text-sm font-semibold">Guides</span>
          </div>
          <Link href="/editor" prefetch={false}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700">
            Open editor <ArrowUpRight size={16} />
          </Link>
        </div>
      </header>
      <GuideBrowser />
    </div>
  );
}
