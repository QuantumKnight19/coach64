import { createFileRoute } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";

import { ChatPanel } from "@/components/social/ChatPanel";

export const Route = createFileRoute("/chat")({
  component: ChatPage,
});

function ChatPage() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Community
        </p>
        <h1 className="mt-1 flex items-center gap-3 text-3xl font-extrabold">
          <MessageCircle className="size-7 text-primary" />
          Chat
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Talk chess with the Coach64 community.
        </p>
      </header>
      <ChatPanel gameId={null} />
    </main>
  );
}
