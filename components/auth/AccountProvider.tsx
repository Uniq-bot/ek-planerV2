"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { SessionAccount } from "@/lib/auth/account";

export type AccountPrompt = { mode: "signin" | "signup"; reason?: string };
type AccountContextValue = {
  account: SessionAccount | null;
  setAccount: (account: SessionAccount | null) => void;
  prompt: AccountPrompt | null;
  setPrompt: (prompt: AccountPrompt | null) => void;
  checkFileAccess: (role?: SessionAccount["role"]) => Promise<boolean>;
};

const AccountContext = createContext<AccountContextValue | null>(null);

async function requestAccount(signal?: AbortSignal): Promise<SessionAccount | null> {
  const response = await fetch("/api/auth", { cache: "no-store", signal });
  if (!response.ok) throw new Error("Could not verify your session.");
  return (await response.json() as { account: SessionAccount | null }).account;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccountState] = useState<SessionAccount | null>(null);
  const [prompt, setPrompt] = useState<AccountPrompt | null>(null);
  const current = useRef<SessionAccount | null>(null);
  const revision = useRef(0);

  const setAccount = useCallback((next: SessionAccount | null) => {
    revision.current++;
    current.current = next;
    setAccountState(next);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const initialRevision = revision.current;
    void requestAccount(controller.signal).then((restored) => {
      if (!controller.signal.aborted && revision.current === initialRevision) setAccount(restored);
    }).catch(() => {}); // Guest editing does not depend on the account service.
    return () => controller.abort();
  }, [setAccount]);

  const checkFileAccess = useCallback(async (role?: SessionAccount["role"]) => {
    const expected = current.current;
    if (!expected || (role && expected.role !== role)) return false;
    const requestRevision = revision.current;
    try {
      const verified = await requestAccount();
      if (revision.current !== requestRevision) return false;
      if (verified?.id === expected.id && (!role || verified.role === role)) return true;
      setAccount(verified);
      toast.info(verified ? "Account changed. Retry the file action." : "Your session ended. Sign in and try again.", { position: "bottom-right" });
    } catch {
      toast.error("Could not verify your session. Try again shortly.", { position: "bottom-right" });
    }
    return false;
  }, [setAccount]);

  const value = useMemo(() => ({ account, setAccount, prompt, setPrompt, checkFileAccess }), [account, setAccount, prompt, checkFileAccess]);
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  const value = useContext(AccountContext);
  if (!value) throw new Error("AccountProvider is missing.");
  return value;
}
