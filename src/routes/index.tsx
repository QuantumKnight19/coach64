import { ClientOnly, Link, createFileRoute } from "@tanstack/react-router";
import { ChartColumn, ChessKnight, GraduationCap, Search, Swords } from "lucide-react";
import { Suspense, lazy } from "react";

import type { TrainerMode } from "@/components/trainer/Trainer";

// The board and the Stockfish worker only exist in the browser.
const Trainer = lazy(() => import("@/components/trainer/Trainer"));

const TITLE = "Coach64 — Chess Tactics Trainer with a Stockfish Coach";
const DESCRIPTION =
  "Learn with a Stockfish 19 coach that hints, warns and explains in plain English, then test yourself in a rated match with a full post-game review.";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { mode?: "test" | "analysis" | "stats" } => {
    const mode = search["mode"];
    if (mode === "lab") return { mode: "analysis" };
    return mode === "test" || mode === "analysis" || mode === "stats" ? { mode } : {};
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

const TABS = [
  { mode: "play", label: "Coach Mode", icon: GraduationCap, search: {} },
  { mode: "test", label: "Test Your Skills", icon: Swords, search: { mode: "test" } },
  { mode: "analysis", label: "Analysis Board", icon: Search, search: { mode: "analysis" } },
  { mode: "stats", label: "Session Stats", icon: ChartColumn, search: { mode: "stats" } },
] as const;

function BoardPlaceholder() {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]" aria-busy="true">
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
    <div className="mx-auto min-h-screen max-w-6xl px-4 pt-5 pb-12 sm:px-6">
      <header className="mb-5 grid grid-cols-[minmax(0,1fr)] items-center gap-4 md:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex items-center gap-3">
          <span className="bg-brand grid size-11 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-glow">
            <ChessKnight className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="text-xl leading-tight font-extrabold tracking-tight">Coach64</p>
            <h1 className="truncate text-xs font-medium text-muted-foreground">
              Chess improvement &amp; tactical trainer
            </h1>
          </div>
        </div>
        <nav aria-label="Training modes" className="md:justify-self-end">
          <ul className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-card p-1 shadow-card">
            {TABS.map((tab) => {
              const active = tab.mode === mode;
              return (
                <li key={tab.mode} className="shrink-0">
                  <Link
                    to="/"
                    search={tab.search}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-semibold transition-colors sm:gap-2 sm:px-4 sm:text-sm focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden ${
                      active
                        ? "bg-brand text-primary-foreground shadow-glow"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    <tab.icon className="size-4" />
                    {tab.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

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
