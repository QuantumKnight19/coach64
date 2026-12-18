import { useEffect, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import type { User } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabaseClient";

interface ChatMessage {
  id: string;
  user_id: string;
  body: string;
  created_at: string;
}

export function ChatPanel({ gameId }: { gameId: string | null }) {
  const [user, setUser] = useState<User | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;

    supabase.auth.getUser().then(({ data }) => {
      if (active) setUser(data.user);
    });

    const scope = gameId ? "game" : "global";

    const load = async () => {
      let query = supabase
        .from("messages")
        .select("id,user_id,body,created_at")
        .eq("scope", scope)
        .order("created_at", { ascending: true })
        .limit(100);

      query = gameId ? query.eq("game_id", gameId) : query.is("game_id", null);

      const { data, error: loadError } = await query;
      if (!active) return;

      if (loadError) setError(loadError.message);
      else setMessages((data ?? []) as ChatMessage[]);
    };

    void load();

    const channel = supabase
      .channel(`chat:${scope}:${gameId ?? "global"}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: gameId ? `game_id=eq.${gameId}` : "scope=eq.global",
        },
        (payload) => {
          const message = payload.new as ChatMessage;
          if (!active) return;

          setMessages((current) =>
            current.some((item) => item.id === message.id)
              ? current
              : [...current, message].slice(-100),
          );
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [gameId]);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const clean = body.trim();
    if (!clean || !user || sending) return;

    setSending(true);
    setError(null);

    const { error: insertError } = await supabase.from("messages").insert({
      user_id: user.id,
      scope: gameId ? "game" : "global",
      game_id: gameId,
      body: clean,
    });

    if (insertError) setError(insertError.message);
    else setBody("");

    setSending(false);
  };

  return (
    <section className="card-surface flex min-h-80 flex-col p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">
          {gameId ? "Game chat" : "Global chat"}
        </h2>
        <span className="text-xs text-muted-foreground">Live</span>
      </div>

      <div
        className="max-h-80 min-h-48 flex-1 space-y-3 overflow-y-auto"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No messages yet. Start the conversation.
          </p>
        ) : (
          messages.map((message) => (
            <article key={message.id} className="rounded-xl bg-secondary/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-bold">
                  {message.user_id === user?.id ? "You" : `Player ${message.user_id.slice(0, 6)}`}
                </span>
                <time className="shrink-0 text-[10px] text-muted-foreground">
                  {new Date(message.created_at).toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </time>
              </div>
              <p className="mt-1 break-words text-sm">{message.body}</p>
            </article>
          ))
        )}
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}

      <form onSubmit={send} className="mt-3 flex gap-2">
        <input
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={1000}
          placeholder={user ? "Write a message..." : "Sign in to chat"}
          disabled={!user || sending}
          className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!user || !body.trim() || sending}
          aria-label="Send message"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-primary-foreground disabled:opacity-50"
        >
          <Send className="size-4" />
        </button>
      </form>
    </section>
  );
}
