import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { Suspense, lazy } from "react";

import type { TrainerMode } from "@/components/trainer/Trainer";

const Trainer = lazy(() => import("@/components/trainer/Trainer"));

const TITLE = "Coach64 — Chess Tactics Trainer with a Stockfish Coach";
const DESCRIPTION =
  "Learn with a Stockfish 19 coach that hints, warns and explains in plain English, then test yourself in a match.";

export const Route = createFileRoute("/")({
  validateSearch: (
    search: Record<string, unknown>
  ): { mode?: "test" | "analysis" | "stats" } => {
    const mode = search["mode"];

    if (mode === "lab") return { mode: "analysis" };

    return mode === "test" || mode === "analysis" || mode === "stats"
      ? { mode }
      : {};
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function BoardPlaceholder() {
  return (
    <div
      className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]"
      aria-busy="true"
    >
      <div className="ml-12 aspect-square animate-pulse rounded-2xl bg-secondary" />
      <div className="space-y-4">
        <div className="card-surface h-40 animate-pulse" />
        <div className="card-surface h-56 animate-pulse" />
      </div>
    </div>
  );
}

function Index() {
  const search = Route.useSearch();
  const mode: TrainerMode = search.mode ?? "play";

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
      <main>
        <ClientOnly fallback={<BoardPlaceholder />}>
          <Suspense fallback={<BoardPlaceholder />}>
            <Trainer mode={mode} />
          </Suspense>
        </ClientOnly>
      </main>
    </div>
  );
}
