import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, MessageCircle, Swords, UserRound, X } from "lucide-react";

import { ChatPanel } from "@/components/social/ChatPanel";
import { supabase } from "@/lib/supabaseClient";

export const Route = createFileRoute("/friends")({
  component: FriendsPage,
});

interface Friendship {
  user_id: string;
  friend_id: string;
  status: string;
}

interface Player {
  id: string;
  username: string;
  rating: number;
}

function FriendsPage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [friends, setFriends] = useState<Player[]>([]);
  const [incoming, setIncoming] = useState<Player[]>([]);
  const [outgoing, setOutgoing] = useState<Player[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const { data: auth } = await supabase.auth.getUser();
    const id = auth.user?.id ?? null;
    setUserId(id);

    if (!id) return;

    const { data: rows, error: rowsError } = await supabase
      .from("friendships")
      .select("user_id,friend_id,status")
      .or(`user_id.eq.${id},friend_id.eq.${id}`);

    if (rowsError) {
      setError(rowsError.message);
      return;
    }

    const relationships = (rows ?? []) as Friendship[];
    const acceptedIds = relationships
      .filter((row) => row.status === "accepted")
      .map((row) => row.user_id === id ? row.friend_id : row.user_id);

    const incomingIds = relationships
      .filter((row) => row.status === "pending" && row.friend_id === id)
      .map((row) => row.user_id);

    const outgoingIds = relationships
      .filter((row) => row.status === "pending" && row.user_id === id)
      .map((row) => row.friend_id);

    const ids = [...new Set([...acceptedIds, ...incomingIds, ...outgoingIds])];

    if (!ids.length) {
      setFriends([]);
      setIncoming([]);
      setOutgoing([]);
      return;
    }

    const { data: profiles, error: profilesError } = await supabase
      .from("profiles")
      .select("id,username,rating")
      .in("id", ids);

    if (profilesError) {
      setError(profilesError.message);
      return;
    }

    const all = (profiles ?? []) as Player[];
    setFriends(all.filter((p) => acceptedIds.includes(p.id)));
    setIncoming(all.filter((p) => incomingIds.includes(p.id)));
    setOutgoing(all.filter((p) => outgoingIds.includes(p.id)));
  };

  useEffect(() => {
    void load();

    const channel = supabase
      .channel("my-friendships")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "friendships",
      }, () => void load())
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const respond = async (playerId: string, status: "accepted" | "declined") => {
    if (!userId) return;
    setBusy(true);
    setError(null);

    const { error: updateError } = await supabase
      .from("friendships")
      .update({ status })
      .eq("user_id", playerId)
      .eq("friend_id", userId)
      .eq("status", "pending");

    if (updateError) setError(updateError.message);
    else await load();

    setBusy(false);
  };

  const challenge = async (player: Player) => {
    if (!userId) return;
    setBusy(true);
    setError(null);

    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    const { data, error: createError } = await supabase.rpc(
      "create_multiplayer_game",
      {
        p_room_code: code,
        p_time_control: "10+0",
        p_fen: "start",
        p_opponent: player.id,
      },
    );

    if (createError) {
      setError(createError.message);
    } else {
      const game = Array.isArray(data) ? data[0] : data;
      if (game?.id) {
        await navigate({
          to: "/game/$gameId",
          params: { gameId: game.id },
        });
      }
    }

    setBusy(false);
  };

  return (
    <main className="mx-auto min-h-screen max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <header>
        <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Community
        </p>
        <h1 className="mt-1 text-3xl font-extrabold">Friends</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Manage requests, challenge friends, and talk with the community.
        </p>
      </header>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="card-surface p-5">
          <h2 className="mb-3 font-extrabold">Friend requests</h2>
          {incoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">No incoming requests.</p>
          ) : incoming.map((player) => (
            <div key={player.id} className="flex items-center justify-between gap-3 border-t border-border py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{player.username}</p>
                <p className="text-xs text-muted-foreground">{player.rating} rating</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void respond(player.id, "accepted")}
                  disabled={busy}
                  aria-label={`Accept ${player.username}`}
                  className="grid size-9 place-items-center rounded-lg bg-brand text-primary-foreground disabled:opacity-50"
                >
                  <Check className="size-4" />
                </button>
                <button
                  onClick={() => void respond(player.id, "declined")}
                  disabled={busy}
                  aria-label={`Decline ${player.username}`}
                  className="grid size-9 place-items-center rounded-lg border border-border disabled:opacity-50"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
          ))}
          {outgoing.length ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Awaiting response from: {outgoing.map((p) => p.username).join(", ")}
            </p>
          ) : null}
        </div>

        <div className="card-surface p-5">
          <h2 className="mb-3 font-extrabold">Your friends</h2>
          {friends.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No friends yet. Find players on the Leaderboard.
            </p>
          ) : friends.map((player) => (
            <div key={player.id} className="flex items-center justify-between gap-3 border-t border-border py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary">
                  <UserRound className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{player.username}</p>
                  <p className="text-xs text-muted-foreground">{player.rating} rating</p>
                </div>
              </div>
              <button
                onClick={() => void challenge(player)}
                disabled={busy}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-brand px-3 py-2 text-xs font-bold text-primary-foreground disabled:opacity-50"
              >
                <Swords className="size-3.5" /> Challenge
              </button>
            </div>
          ))}
        </div>
      </section>

      <div className="flex items-center gap-2">
        <MessageCircle className="size-5 text-primary" />
        <h2 className="font-extrabold">Community chat</h2>
      </div>
      <ChatPanel gameId={null} />
    </main>
  );
}
