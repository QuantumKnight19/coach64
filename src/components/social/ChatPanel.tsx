import { useCallback, useEffect, useState, type FormEvent } from "react";
import { MessageSquare, Send, Users } from "lucide-react";
import type { User } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabaseClient";

interface ChatMessage {
  id: string;
  user_id: string;
  body: string;
  created_at: string;
}

interface DirectMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
}

interface ProfileRow {
  id: string;
  username: string;
}

export function ChatPanel({ gameId }: { gameId: string | null }) {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<"chat" | "dm">("chat");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [dmMessages, setDmMessages] = useState<DirectMessage[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [playerList, setPlayerList] = useState<ProfileRow[]>([]);
  const [selectedRecipient, setSelectedRecipient] = useState<string>("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const loadProfiles = useCallback(async (ids: string[]) => {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (unique.length === 0) return;

    const { data } = await supabase
      .from("profiles")
      .select("id, username")
      .in("id", unique);

    if (!data) return;

    setProfiles((prev) => {
      const next = { ...prev };
      for (const row of data as ProfileRow[]) {
        if (row.username) next[row.id] = row.username;
      }
      return next;
    });
  }, []);

  // Load current user & directory of players for DMs
  useEffect(() => {
    let active = true;

    supabase.auth.getUser().then(({ data }) => {
      if (active) setUser(data.user);
    });

    if (!gameId) {
      supabase
        .from("profiles")
        .select("id, username")
        .order("username", { ascending: true })
        .limit(50)
        .then(({ data }) => {
          if (!active || !data) return;
          const rows = (data as ProfileRow[]).filter((p) => p.username);
          setPlayerList(rows);
          setProfiles((prev) => {
            const next = { ...prev };
            for (const row of rows) next[row.id] = row.username;
            return next;
          });
        });
    }

    return () => {
      active = false;
    };
  }, [gameId]);

  // Global or Game chat listener
  useEffect(() => {
    if (mode !== "chat" && !gameId) return;

    let active = true;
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

      if (loadError) {
        setError(loadError.message);
      } else {
        const rows = (data ?? []) as ChatMessage[];
        setMessages(rows);
        void loadProfiles(rows.map((m) => m.user_id));
      }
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
          void loadProfiles([message.user_id]);
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [gameId, mode, loadProfiles]);

  // Direct Messages listener
  useEffect(() => {
    if (gameId || mode !== "dm" || !user || !selectedRecipient) return;

    let active = true;

    const loadDms = async () => {
      const { data, error: dmError } = await supabase
        .from("direct_messages")
        .select("id,sender_id,recipient_id,body,created_at")
        .or(
          `and(sender_id.eq.${user.id},recipient_id.eq.${selectedRecipient}),and(sender_id.eq.${selectedRecipient},recipient_id.eq.${user.id})`,
        )
        .order("created_at", { ascending: true })
        .limit(100);

      if (!active) return;
      if (dmError) setError(dmError.message);
      else setDmMessages((data ?? []) as DirectMessage[]);
    };

    void loadDms();

    const channel = supabase
      .channel(`dm:${user.id}:${selectedRecipient}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
        },
        (payload) => {
          const dm = payload.new as DirectMessage;
          if (!active) return;
          const matchesThread =
            (dm.sender_id === user.id && dm.recipient_id === selectedRecipient) ||
            (dm.sender_id === selectedRecipient && dm.recipient_id === user.id);
          if (!matchesThread) return;

          setDmMessages((current) =>
            current.some((item) => item.id === dm.id)
              ? current
              : [...current, dm].slice(-100),
          );
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [gameId, mode, user, selectedRecipient]);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const clean = body.trim();
    if (!clean || !user || sending) return;

    setSending(true);
    setError(null);

    if (!gameId && mode === "dm") {
      if (!selectedRecipient) {
        setError("Pick a player to message.");
        setSending(false);
        return;
      }

      const { error: dmInsertError } = await supabase
        .from("direct_messages")
        .insert({
          sender_id: user.id,
          recipient_id: selectedRecipient,
          body: clean,
        });

      if (dmInsertError) setError(dmInsertError.message);
      else setBody("");
    } else {
      const { error: insertError } = await supabase.from("messages").insert({
        user_id: user.id,
        scope: gameId ? "game" : "global",
        game_id: gameId,
        body: clean,
      });

      if (insertError) setError(insertError.message);
      else setBody("");
    }

    setSending(false);
  };

  const displayName = (id: string) => {
    if (id === user?.id) return "You";
    return profiles[id] ?? `Player ${id.slice(0, 6)}`;
  };

  const otherPlayers = playerList.filter((p) => p.id !== user?.id);

  return (
    <section className="card-surface flex min-h-80 flex-col p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">
          {gameId
            ? "Game chat"
            : mode === "dm"
              ? "Direct Messages"
              : "Global chat"}
        </h2>

        {!gameId ? (
          <div className="flex gap-1 rounded-xl bg-secondary p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode("chat");
                setError(null);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
                mode === "chat"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Users className="size-3.5" /> Global
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("dm");
                setError(null);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
                mode === "dm"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <MessageSquare className="size-3.5" /> DMs
            </button>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Live</span>
        )}
      </div>

      {!gameId && mode === "dm" ? (
        <div className="mb-3">
          <select
            value={selectedRecipient}
            onChange={(e) => setSelectedRecipient(e.target.value)}
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">Select a player to message...</option>
            {otherPlayers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.username}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div
        className="max-h-80 min-h-48 flex-1 space-y-3 overflow-y-auto"
        aria-live="polite"
      >
        {!gameId && mode === "dm" ? (
          !selectedRecipient ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Choose a player above to start a direct message.
            </p>
          ) : dmMessages.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No direct messages yet with {displayName(selectedRecipient)}.
            </p>
          ) : (
            dmMessages.map((dm) => (
              <article key={dm.id} className="rounded-xl bg-secondary/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold">
                    {displayName(dm.sender_id)}
                  </span>
                  <time className="shrink-0 text-[10px] text-muted-foreground">
                    {new Date(dm.created_at).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
                <p className="mt-1 break-words text-sm">{dm.body}</p>
              </article>
            ))
          )
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No messages yet. Start the conversation.
          </p>
        ) : (
          messages.map((message) => (
            <article key={message.id} className="rounded-xl bg-secondary/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-bold">
                  {displayName(message.user_id)}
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
          placeholder={
            !user
              ? "Sign in to chat"
              : !gameId && mode === "dm"
                ? selectedRecipient
                  ? `Message ${displayName(selectedRecipient)}...`
                  : "Pick a player first..."
                : "Write a message..."
          }
          disabled={!user || sending || (!gameId && mode === "dm" && !selectedRecipient)}
          className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={
            !user ||
            !body.trim() ||
            sending ||
            (!gameId && mode === "dm" && !selectedRecipient)
          }
          aria-label="Send message"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-primary-foreground disabled:opacity-50"
        >
          <Send className="size-4" />
        </button>
      </form>
    </section>
  );
}
