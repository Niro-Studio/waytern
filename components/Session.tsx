"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/components/I18n";
import { registerSessionEnsurer } from "@/components/escrow-client";
import { useToast } from "@/components/Toast";
import { connectFreighter, signOwnershipMessage } from "@/components/wallet";
import type { ProfileView } from "@/lib/domain/profiles";

type NetworkInfo = { name: "testnet" | "mainnet"; passphrase: string };

type SessionState = {
  address: string | null;
  profile: ProfileView | null;
  busy: boolean;
  /** True right after a first login with no profile, so the onboarding step can show. */
  needsOnboarding: boolean;
  signIn: () => Promise<string | null>;
  signOut: () => Promise<void>;
  setProfile: (profile: ProfileView) => void;
  dismissOnboarding: () => void;
};

const Ctx = createContext<SessionState | null>(null);

export function useSession(): SessionState {
  const value = useContext(Ctx);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}

const SKIP_KEY = "waytern-onboarding-skipped";

export function SessionProvider({
  initialAddress,
  initialProfile,
  network,
  children,
}: {
  initialAddress: string | null;
  initialProfile: ProfileView | null;
  network: NetworkInfo;
  children: React.ReactNode;
}) {
  const { t, err } = useI18n();
  const toast = useToast();
  const [address, setAddress] = useState(initialAddress);
  const [profile, setProfileState] = useState(initialProfile);
  const [busy, setBusy] = useState(false);
  const [skipped, setSkipped] = useState(true);

  useEffect(() => {
    setSkipped(window.sessionStorage.getItem(SKIP_KEY) === address);
  }, [address]);

  const completeSignIn = useCallback(async (wallet: string, quiet = false) => {
    setBusy(true);
    try {
      const challengeRes = await fetch("/api/auth/challenge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: wallet }),
      });
      const challenge = await challengeRes.json();
      if (!challengeRes.ok) throw new Error(challenge.error?.message ?? t.auth.signInFail);
      const signature = await signOwnershipMessage(challenge.message, wallet, network.passphrase, network.name);
      const verifyRes = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: wallet, message: challenge.message, token: challenge.token, signature }),
      });
      const verified = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(verified.error?.message ?? t.auth.signInFail);
      setAddress(verified.address);
      setProfileState(verified.profile ?? null);
      if (!quiet) toast.push("success", t.auth.signedIn);
      return verified.address as string;
    } catch (caught) {
      toast.push("error", caught instanceof Error ? err(caught.message) : t.auth.signInFail);
      return null;
    } finally {
      setBusy(false);
    }
  }, [network, t, err, toast]);

  const signIn = useCallback(async () => {
    let wallet: string;
    try {
      wallet = await connectFreighter(network.name);
    } catch (caught) {
      toast.push("error", caught instanceof Error ? err(caught.message) : t.auth.signInFail);
      return null;
    }
    return completeSignIn(wallet);
  }, [network, t, err, toast, completeSignIn]);

  // Lets sponsor and escrow calls start the wallet sign-in for the address they act as, then retry.
  useEffect(() => {
    registerSessionEnsurer(async (wallet) => (await completeSignIn(wallet, true)) === wallet);
    return () => registerSessionEnsurer(null);
  }, [completeSignIn]);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setAddress(null);
    setProfileState(null);
    toast.push("success", t.auth.signedOut);
  }, [t, toast]);

  const value = useMemo<SessionState>(
    () => ({
      address,
      profile,
      busy,
      needsOnboarding: Boolean(address) && !profile && !skipped,
      signIn,
      signOut,
      setProfile: setProfileState,
      dismissOnboarding: () => {
        if (address) window.sessionStorage.setItem(SKIP_KEY, address);
        setSkipped(true);
      },
    }),
    [address, profile, busy, skipped, signIn, signOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** When the wallet picked for a sponsorship is the signed-in one, fill the sponsor name, link and logo from its profile (only into empty fields). */
export function useSponsorPrefill(
  wallet: string | null,
  fields: { name: string; url: string; logo: string },
  set: { name: (value: string) => void; url: (value: string) => void; logo: (value: string) => void },
) {
  const { address, profile } = useSession();
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    if (!wallet || !profile || address !== wallet) return;
    let any = false;
    if (!fields.name && profile.displayName) { set.name(profile.displayName); any = true; }
    if (!fields.url && profile.websiteUrl) { set.url(profile.websiteUrl); any = true; }
    if (!fields.logo && profile.avatarUrl) { set.logo(profile.avatarUrl); any = true; }
    if (any) setFilled(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet, address, profile]);
  return filled;
}

/**
 * The wallet a form acts as: the one connected on this page, otherwise the one already signed in from the navbar.
 * Forms use this so a connected wallet is never asked to connect again.
 */
export function useActingAddress(): [string | null, (value: string | null) => void] {
  const { address: sessionAddress } = useSession();
  const [local, setLocal] = useState<string | null>(null);
  return [local ?? sessionAddress, setLocal];
}
