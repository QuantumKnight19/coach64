
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ChartNoAxesCombined,
  LogOut,
  MessageCircle,
  Swords,
  Trophy,
  Users,
  UserRound,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AuthModal } from "@/components/auth/AuthModal";
import { supabase } from "@/lib/supabaseClient";
import { loadStats } from "@/lib/chess/stats-store";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile — Coach64" },
      {
        name: "description",
        content: "Your Coach64 chess profile, rating, results, and friends.",
      },
    ],
  }),
  component: ProfilePage,
});

interface ProfileRow {
  id: string;
  username: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
}

interface RatingPoint {
  rating: number;
  recorded_at: string;
}

interface GameRow {
  id: string;
  room_code: string;
  white_id: string;
  black_id: string | null;
  status: string;
  created_at: string;
}

interface FriendRow {
  id: string;
  username: string;
  rating: number;
}

interface FriendshipRow {
  user_id: string;
  friend_id: string;
  status: string;
}

const number = (value: number | undefined) => value ?? 0;

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail: string;
}) {
  return (
    <div className="card-surface p-4">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [ratingHistory, setRatingHistory] = useState<RatingPoint[]>([]);
  const [matchHistory, setMatchHistory] = useState<GameRow[]>([]);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [opponentNames, setOpponentNames] = useState<Record<string, string>>({});
  const [computerStats, setComputerStats] = useState({
    wins: 0,
    losses: 0,
    draws: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setUser(data.session?.user ?? null);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      setProfile(null);
      return;
    }

    let active = true;

    async function loadProfileData() {
      setLoading(true);
      setError(null);

      const [profileResult, gamesResult, friendsResult, ratingResult] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("id,username,rating,wins,losses,draws")
            .eq("id", user!.id)
            .maybeSingle(),

          supabase
            .from("games")
            .select("id,room_code,white_id,black_id,status,created_at")
            .or(`white_id.eq.${user!.id},black_id.eq.${user!.id}`)
            .order("created_at", { ascending: false })
            .limit(20),

          supabase
            .from("friendships")
            .select("user_id,friend_id,status")
            .eq("status", "accepted")
            .or(`user_id.eq.${user!.id},friend_id.eq.${user!.id}`),

          supabase
            .from("rating_history")
            .select("rating,recorded_at")
            .eq("user_id", user!.id)
            .order("recorded_at", { ascending: true }),
        ]);

      if (!active) return;

      if (profileResult.error) {
        setError(profileResult.error.message);
        setLoading(false);
        return;
      }

      setProfile(profileResult.data as ProfileRow | null);

      if (gamesResult.error) {
        console.error("Could not load match history:", gamesResult.error);
      } else {
        setMatchHistory((gamesResult.data ?? []) as GameRow[]);
      }

      if (ratingResult.error) {
        console.error("Could not load rating history:", ratingResult.error);
        setRatingHistory([]);
      } else {
        setRatingHistory((ratingResult.data ?? []) as RatingPoint[]);
      }

      const friendshipRows = (friendsResult.data ?? []) as FriendshipRow[];
      const friendIds = friendshipRows.map((friendship) =>
        friendship.user_id === user!.id
          ? friendship.friend_id
          : friendship.user_id,
      );

      const games = (gamesResult.data ?? []) as GameRow[];
      const opponentIds = games
        .map((game) =>
          game.white_id === user!.id ? game.black_id : game.white_id,
        )
        .filter((id): id is string => Boolean(id));

      const profileIds = [...new Set([...friendIds, ...opponentIds])];

      if (profileIds.length > 0) {
        const { data: otherProfiles, error: otherProfilesError } =
          await supabase
            .from("profiles")
            .select("id,username,rating")
            .in("id", profileIds);

        if (!active) return;

        if (otherProfilesError) {
          console.error("Could not load other profiles:", otherProfilesError);
        } else {
          const rows = (otherProfiles ?? []) as FriendRow[];
          const names: Record<string, string> = {};

          for (const row of rows) names[row.id] = row.username;

          setOpponentNames(names);
          setFriends(
            rows
              .filter((row) => friendIds.includes(row.id))
              .sort((a, b) => a.username.localeCompare(b.username)),
          );
        }
      } else {
        setFriends([]);
        setOpponentNames({});
      }

      const local = loadStats();
      const computerGames = local.games;

      setComputerStats({
        wins: computerGames.filter((game) => game.outcome === "win").length,
        losses: computerGames.filter((game) => game.outcome === "loss").length,
        draws: computerGames.filter((game) => game.outcome === "draw").length,
      });

      setLoading(false);
    }

    void loadProfileData();

    return () => {
      active = false;
    };
  }, [user]);

  const signOut = async () => {
    const { error: signOutError } = await supabase.auth.signOut();

    if (signOutError) {
      setError(signOutError.message);
    }
  };

  const onlineWins = number(profile?.wins);
  const onlineLosses = number(profile?.losses);
  const onlineDraws = number(profile?.draws);

  const totalWins = onlineWins + computerStats.wins;
  const totalLosses = onlineLosses + computerStats.losses;
  const totalDraws = onlineDraws + computerStats.draws;
  const totalGames = totalWins + totalLosses + totalDraws;

  const chartData =
    ratingHistory.length > 0
      ? ratingHistory.map((point) => ({
          date: new Date(point.recorded_at).toLocaleDateString(),
          rating: point.rating,
        }))
      : profile
        ? [{ date: "Current", rating: profile.rating }]
        : [];

  const username =
    profile?.username ??
    user?.user_metadata?.username ??
    user?.email?.split("@")[0] ??
    "Player";

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 py-6 sm:px-6">
      <header className="mb-7 flex items-center justify-between gap-3">
        <Link
          to="/"
          search={{}}
          className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to Coach64
        </Link>

        <span className="text-lg font-extrabold tracking-tight">Profile</span>
      </header>

      {!user ? (
        <section className="card-surface mx-auto max-w-lg p-8 text-center">
          <span className="bg-indigo-soft mx-auto grid size-14 place-items-center rounded-2xl text-primary">
            <UserRound className="size-7" />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold">Your chess profile</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to see your rating, match history, statistics, and friends.
          </p>
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="bg-brand mt-6 rounded-xl px-5 py-3 text-sm font-bold text-primary-foreground shadow-glow"
          >
            Sign In
          </button>
        </section>
      ) : loading ? (
        <div className="card-surface p-8 text-center text-sm text-muted-foreground">
          Loading your profile...
        </div>
      ) : (
        <>
          <section className="card-surface mb-6 flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div className="flex items-center gap-4">
              <span className="bg-brand grid size-16 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-glow">
                <UserRound className="size-8" />
              </span>

              <div className="min-w-0">
                <h1 className="truncate text-2xl font-extrabold tracking-tight">
                  {username}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Coach64 player
                </p>
                <p className="mt-2 font-mono text-sm font-bold text-primary">
                  {profile?.rating ?? 1200} rating
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-bold transition-colors hover:bg-secondary"
            >
              <LogOut className="size-4" />
              Sign Out
            </button>
          </section>

          {error && (
            <p
              role="alert"
              className="mb-5 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          <section className="mb-6">
            <div className="mb-3 flex items-center gap-2">
              <ChartNoAxesCombined className="size-5 text-primary" />
              <h2 className="text-lg font-extrabold">Rating history</h2>
            </div>

            <div className="card-surface p-4 sm:p-6">
              {chartData.length > 0 ? (
                <>
                  <div className="mb-4 flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold tabular-nums">
                      {profile?.rating ?? 1200}
                    </span>
                    <span className="text-xs font-semibold text-muted-foreground">
                      Current rating
                    </span>
                  </div>

                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 11 }}
                          minTickGap={24}
                        />
                        <YAxis
                          domain={["dataMin - 50", "dataMax + 50"]}
                          tick={{ fontSize: 11 }}
                          width={45}
                        />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="rating"
                          name="Rating"
                          stroke="var(--primary)"
                          strokeWidth={3}
                          dot={{ r: 3 }}
                          activeDot={{ r: 5 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>

                  {ratingHistory.length <= 1 && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Your rating progress will appear here as you complete
                      rated games.
                    </p>
                  )}
                </>
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Rating history will appear after your first recorded rating.
                </p>
              )}
            </div>
          </section>

          <section className="mb-6">
            <div className="mb-3 flex items-center gap-2">
              <Trophy className="size-5 text-primary" />
              <h2 className="text-lg font-extrabold">Overall results</h2>
            </div>

            <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatCard
                label="Games"
                value={totalGames}
                detail="Computer + online"
              />
              <StatCard
                label="Wins"
                value={totalWins}
                detail="All recorded games"
              />
              <StatCard
                label="Losses"
                value={totalLosses}
                detail="All recorded games"
              />
              <StatCard
                label="Draws"
                value={totalDraws}
                detail="All recorded games"
              />
            </div>

            <div className="card-surface grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
              <div>
                <h3 className="font-bold">Computer games</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {computerStats.wins} wins · {computerStats.losses} losses ·{" "}
                  {computerStats.draws} draws
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Read from this browser's saved Coach and Test history.
                </p>
              </div>

              <div>
                <h3 className="font-bold">Online games</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {onlineWins} wins · {onlineLosses} losses · {onlineDraws} draws
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Read from your Supabase profile.
                </p>
              </div>
            </div>
          </section>

          <section className="mb-6">
            <div className="mb-3 flex items-center gap-2">
              <Swords className="size-5 text-primary" />
              <h2 className="text-lg font-extrabold">Match history</h2>
            </div>

            <div className="card-surface divide-y divide-border">
              {matchHistory.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">
                  Your online matches will appear here.
                </p>
              ) : (
                matchHistory.map((game) => {
                  const opponentId =
                    game.white_id === user.id ? game.black_id : game.white_id;
                  const opponent = opponentId
                    ? opponentNames[opponentId] ?? "Player"
                    : "Waiting for opponent";

                  return (
                    <div
                      key={game.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-4"
                    >
                      <div>
                        <p className="text-sm font-bold">vs. {opponent}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {new Date(game.created_at).toLocaleDateString()}
                          {" · "}
                          Room {game.room_code}
                        </p>
                      </div>

                      <span className="rounded-full bg-secondary px-3 py-1 text-xs font-bold capitalize">
                        {game.status}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <div className="grid gap-5 md:grid-cols-2">
            <section className="card-surface p-5">
              <div className="flex items-center gap-2">
                <Users className="size-5 text-primary" />
                <h2 className="text-lg font-extrabold">Friends</h2>
              </div>

              {friends.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  Your accepted friends will appear here.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {friends.map((friend) => (
                    <li
                      key={friend.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="truncate text-sm font-semibold">
                        {friend.username}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {friend.rating}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                onClick={() => setNotice("Friends management arrives in Batch 2.")}
                className="mt-5 text-sm font-bold text-primary hover:underline"
              >
                Manage Friends
              </button>
            </section>

            <section className="card-surface p-5">
              <div className="flex items-center gap-2">
                <MessageCircle className="size-5 text-primary" />
                <h2 className="text-lg font-extrabold">Quick chat</h2>
              </div>

              <p className="mt-3 text-sm text-muted-foreground">
                Message friends and talk during games. Realtime chat is part of
                Batch 2.
              </p>

              <button
                type="button"
                onClick={() => setNotice("Realtime chat arrives in Batch 2.")}
                className="bg-brand mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-primary-foreground shadow-glow"
              >
                <MessageCircle className="size-4" />
                Open Chat
              </button>
            </section>
          </div>

          {notice && (
            <div
              role="status"
              className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground"
            >
              {notice}
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="font-bold text-primary"
              >
                Dismiss
              </button>
            </div>
          )}
        </>
      )}

      <AuthModal
        open={authOpen}
        onOpenChange={setAuthOpen}
        user={user}
      />
    </div>
  );
}
