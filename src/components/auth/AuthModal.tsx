
import * as Dialog from "@radix-ui/react-dialog";
import { useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { X, LockKeyhole, UserRound, LoaderCircle } from "lucide-react";

import { supabase, usernameToEmail } from "@/lib/supabaseClient";

type AuthMode = "signup" | "login";

interface AuthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User | null;
}

export function AuthModal({
  open,
  onOpenChange,
  user,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const resetForm = () => {
    setUsername("");
    setPassword("");
    setError(null);
    setMessage(null);
    setMode("login");
  };

  const close = () => {
    resetForm();
    onOpenChange(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      const email = usernameToEmail(username);

      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              username: username.trim().toLowerCase(),
            },
          },
        });

        if (signUpError) throw signUpError;

        if (data.session) {
          close();
        } else {
          setMessage("Account created. You can now sign in.");
          setMode("login");
          setPassword("");
        }
      } else {
        const { error: signInError } =
          await supabase.auth.signInWithPassword({
            email,
            password,
          });

        if (signInError) throw signInError;

        close();
      }
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    setLoading(true);

    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      close();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not sign out."
      );
    } finally {
      setLoading(false);
    }
  };

  const profileUsername =
    user?.user_metadata?.username ??
    user?.email?.split("@")[0] ??
    "Player";

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) resetForm();
        onOpenChange(nextOpen);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out" />

        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-border bg-card p-6 shadow-2xl focus:outline-none sm:p-8">
          <div className="mb-6 flex items-start justify-between">
            <div>
              <Dialog.Title className="text-2xl font-extrabold tracking-tight">
                {user
                  ? "Your profile"
                  : mode === "signup"
                    ? "Create your account"
                    : "Welcome back"}
              </Dialog.Title>

              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                {user
                  ? "Your Coach64 player account."
                  : "Sign in to play, compete, and connect."}
              </Dialog.Description>
            </div>

            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close dialog"
                className="grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="size-5" />
              </button>
            </Dialog.Close>
          </div>

          {user ? (
            <div className="space-y-5">
              <div className="flex items-center gap-4 rounded-2xl border border-border bg-secondary/50 p-4">
                <div className="grid size-12 place-items-center rounded-full bg-brand text-primary-foreground">
                  <UserRound className="size-6" />
                </div>

                <div className="min-w-0">
                  <p className="truncate font-bold">{profileUsername}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {user.email}
                  </p>
                </div>
              </div>

              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                disabled={loading}
                className="w-full rounded-xl border border-border px-4 py-3 text-sm font-bold transition-colors hover:bg-secondary disabled:opacity-50"
              >
                {loading ? "Signing out..." : "Sign out"}
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6 grid grid-cols-2 rounded-xl bg-secondary p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                    setMessage(null);
                  }}
                  className={`rounded-lg px-3 py-2 text-sm font-bold transition-colors ${
                    mode === "login"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Sign In
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                    setMessage(null);
                  }}
                  className={`rounded-lg px-3 py-2 text-sm font-bold transition-colors ${
                    mode === "signup"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Sign Up
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="coach64-username"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Username
                  </label>

                  <div className="flex items-center gap-2 rounded-xl border border-input bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
                    <UserRound className="size-4 shrink-0 text-muted-foreground" />

                    <input
                      id="coach64-username"
                      type="text"
                      autoComplete="username"
                      required
                      minLength={3}
                      maxLength={24}
                      pattern="[A-Za-z0-9_]+"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      placeholder="YourChessName"
                      className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                    />
                  </div>

                  <p className="mt-1.5 text-xs text-muted-foreground">
                    3–24 characters. Letters, numbers, and underscores.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="coach64-password"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Password
                  </label>

                  <div className="flex items-center gap-2 rounded-xl border border-input bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
                    <LockKeyhole className="size-4 shrink-0 text-muted-foreground" />

                    <input
                      id="coach64-password"
                      type="password"
                      autoComplete={
                        mode === "signup"
                          ? "new-password"
                          : "current-password"
                      }
                      required
                      minLength={6}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="At least 6 characters"
                      className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                    />
                  </div>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                  >
                    {error}
                  </p>
                )}

                {message && (
                  <p
                    role="status"
                    className="rounded-xl border border-emerald/30 bg-emerald-soft p-3 text-sm"
                  >
                    {message}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-bold text-primary-foreground shadow-glow transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin" />
                      Please wait...
                    </>
                  ) : mode === "signup" ? (
                    "Create Account"
                  ) : (
                    "Sign In"
                  )}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-muted-foreground">
                By continuing, you agree to use Coach64 respectfully and fairly.
              </p>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
