"use client";

import { useRef, useState, type FormEvent } from "react";
import { UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useAccount } from "./AccountProvider";
import type { SessionAccount } from "@/lib/auth/account";

type Mode = "signin" | "signup";
type AuthResponse = { account?: SessionAccount | null; error?: string };

async function changeSession(input: { action: Mode; email: string; password: string } | { action: "signout" }) {
  const response = await fetch("/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const result: AuthResponse = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Account request failed. Please try again.");
  return result.account ?? null;
}

export function AccountControls() {
  const { account, setAccount, prompt, setPrompt } = useAccount();
  const mode = prompt?.mode;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const entryButton = useRef<HTMLButtonElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);

  function open(next: Mode) {
    setPrompt({ mode: next, reason: prompt?.reason });
    setError("");
    setPassword("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode || busy) return;
    setBusy(true);
    setError("");
    try {
      const signedIn = await changeSession({ action: mode, email, password });
      setAccount(signedIn);
      setPrompt(null);
      setEmail("");
      setPassword("");
      toast.success(mode === "signup" ? "Client account created." : "Signed in.", { position: "bottom-right" });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (busy) return;
    setBusy(true);
    try {
      await changeSession({ action: "signout" });
      setAccount(null);
      toast.success("Signed out. You can keep building as a guest.", { position: "bottom-right" });
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Could not sign out. Please try again.", { position: "bottom-right" });
    } finally {
      setBusy(false);
    }
  }

  const signingUp = mode === "signup";
  return (
    <>
      {account ? (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button ref={accountButton} size="sm" variant="outline" aria-label="Account">
              <UserRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{account.role === "CLIENT" ? "Client" : "Architect"}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-w-64">
            <p className="truncate px-2 py-1.5 text-xs text-slate-600" title={account.email}>{account.email}</p>
            <DropdownMenuItem disabled={busy} onSelect={() => void signOut()}>Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <div className="flex shrink-0 items-center gap-1">
          <Button ref={entryButton} type="button" size="sm" variant="outline" aria-label="Sign in" onClick={() => open("signin")}>
            <UserRound className="h-3.5 w-3.5" />
            <span className="hidden min-[22rem]:inline">Sign in</span>
          </Button>
          <Button type="button" size="sm" variant="ghost" className="hidden lg:inline-flex" onClick={() => open("signup")}>Sign up</Button>
        </div>
      )}
      <Dialog open={prompt !== null} onOpenChange={(isOpen) => { if (!isOpen && !busy) { setPrompt(null); setPassword(""); setError(""); } }}>
        <DialogContent
          className="sm:max-w-sm"
          onCloseAutoFocus={(event) => {
            const target = accountButton.current ?? entryButton.current;
            if (target) { event.preventDefault(); target.focus(); }
          }}
        >
          <DialogHeader>
            <DialogTitle>{signingUp ? "Create a client account" : "Sign in to EK Planner"}</DialogTitle>
            <DialogDescription>{prompt?.reason ?? "You can keep building as a guest. Sign in to import a project JSON file or share a plan."}</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submit} aria-busy={busy}>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Email</span>
              <Input type="email" name="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Password</span>
              <Input
                key={mode}
                type="password" name="password" autoComplete={signingUp ? "new-password" : "current-password"}
                required minLength={signingUp ? 12 : undefined} maxLength={128}
                value={password} onChange={(event) => setPassword(event.target.value)}
                aria-describedby={signingUp ? "account-password-hint" : undefined}
              />
              {signingUp && <span id="account-password-hint" className="block text-xs font-normal text-slate-500">Use at least 12 characters.</span>}
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Please wait…" : signingUp ? "Create account" : "Sign in"}
            </Button>
          </form>
          <p className="text-center text-sm text-slate-600">
            {signingUp ? "Already have an account? " : "New to EK Planner? "}
            <button type="button" disabled={busy} className="font-medium text-slate-900 underline underline-offset-2" onClick={() => open(signingUp ? "signin" : "signup")}>
              {signingUp ? "Sign in" : "Sign up"}
            </button>
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
