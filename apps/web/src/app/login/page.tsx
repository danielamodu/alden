"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ccc } from "@ckb-ccc/connector-react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft02Icon, Key01Icon } from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import { toast } from "@/components/liquid-glass/glass-toast";
import { useAldenContext } from "@/components/Providers";
import { createSession } from "@/lib/api-client";
import {
  getOnboardingProfile,
  hasCompletedOnboarding,
  markReturningUser,
} from "@/lib/session-state";

function truncateAddress(address: string): string {
  if (address.length <= 16) return address;
  return `${address.slice(0, 8)}...${address.slice(-6)}`;
}

interface JoyIdPasskeyActionProps {
  busy: boolean;
  onError: (message: string | null) => void;
  onSuccessRedirect: (address: string) => Promise<void>;
}

function JoyIdPasskeyAction({
  busy,
  onError,
  onSuccessRedirect,
}: JoyIdPasskeyActionProps) {
  const { open, disconnect, wallet } = ccc.useCcc();
  const signer = ccc.useSigner();
  const [connecting, setConnecting] = useState(false);
  const [connectedAddress, setConnectedAddress] = useState<string | null>(null);
  const awaitingConnectRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    if (!wallet || !signer) {
      setConnectedAddress(null);
      return;
    }

    signer
      .getRecommendedAddress()
      .then((address) => {
        if (cancelled) return;
        setConnectedAddress(address);
        if (awaitingConnectRef.current) {
          awaitingConnectRef.current = false;
          setConnecting(true);
          onSuccessRedirect(address).finally(() => {
            if (!cancelled) setConnecting(false);
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        awaitingConnectRef.current = false;
        setConnecting(false);
        const msg =
          err instanceof Error
            ? err.message
            : "Could not read passkey wallet address.";
        onError(msg);
      });

    return () => {
      cancelled = true;
    };
  }, [wallet, signer, onError, onSuccessRedirect]);

  const handleContinueWithJoyId = async () => {
    onError(null);

    if (wallet && signer) {
      setConnecting(true);
      try {
        const address =
          connectedAddress ?? (await signer.getRecommendedAddress());
        await onSuccessRedirect(address);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to sign in with JoyID.";
        onError(msg);
        toast.error("JoyID sign-in failed", { description: msg });
      } finally {
        setConnecting(false);
      }
      return;
    }

    awaitingConnectRef.current = true;
    try {
      await open();
    } catch (err) {
      awaitingConnectRef.current = false;
      const msg =
        err instanceof Error ? err.message : "Passkey modal was dismissed.";
      onError(msg);
    }
  };

  const handleDisconnect = async () => {
    onError(null);
    awaitingConnectRef.current = false;
    setConnectedAddress(null);
    try {
      await disconnect();
    } catch {
      // Ignore disconnect cleanup error
    }
  };

  const isDisabled = busy || connecting;

  return (
    <div className="space-y-2.5">
      <GlassButton
        type="button"
        size="md"
        material="tinted"
        pull={false}
        disabled={isDisabled}
        onClick={handleContinueWithJoyId}
        icon={<HugeiconsIcon icon={Key01Icon} size={16} strokeWidth={1.8} />}
        iconPosition="start"
        className="w-full justify-center bg-[#e6e7e9] text-[#08090a]"
      >
        {connecting
          ? "Signing in..."
          : connectedAddress
            ? `Continue as ${truncateAddress(connectedAddress)}`
            : "Continue with JoyID"}
      </GlassButton>

      {connectedAddress ? (
        <div className="flex items-center justify-between text-xs text-[#8a8f98]">
          <span>Passkey connected</span>
          <button
            type="button"
            onClick={handleDisconnect}
            className="text-[#c5c9d0] transition-colors hover:text-[#f7f8f8]"
          >
            Disconnect
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { cccReady } = useAldenContext();
  const [signingIn, setSigningIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleJoyIdSuccess = useCallback(
    async (address: string) => {
      setErrorMessage(null);
      setSigningIn(true);

      if (!hasCompletedOnboarding(address)) {
        router.push("/onboarding");
        return;
      }

      const profile = getOnboardingProfile(address);
      const role = profile?.role ?? "customer";
      markReturningUser();
      await createSession(role).catch(() => undefined);
      router.push(role === "agent" ? "/agent" : "/dashboard");
    },
    [router],
  );

  return (
    <div className="relative grid min-h-dvh bg-[#08090a] text-[#f7f8f8] lg:h-dvh lg:overflow-hidden lg:grid-cols-2">
      <div aria-hidden className="alden-grain" />

      {/* Left Column: Halftone Athena Artwork Stage */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#060708] p-12 lg:flex">
        <Image
          src="/art/athena.jpg"
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="(max-width: 1024px) 1px, 50vw"
          quality={75}
          className="pointer-events-none select-none object-cover object-[22%_center] opacity-90"
        />

        {/* Smooth obsidian edge & contrast scrims */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background: [
              "linear-gradient(to bottom, rgba(8,9,10,0.82) 0%, rgba(8,9,10,0.08) 28%, rgba(8,9,10,0.18) 54%, rgba(8,9,10,0.92) 86%, #08090a 100%)",
              "linear-gradient(to right, rgba(8,9,10,0.12) 0%, rgba(8,9,10,0.15) 68%, #08090a 100%)",
            ].join(", "),
          }}
        />

        <div
          aria-hidden
          className="alden-divider-y pointer-events-none absolute inset-y-0 right-0 z-10"
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-medium tracking-[-0.015em] text-[#f7f8f8] transition-opacity hover:opacity-80"
          >
            <Image
              src="/alden-logo.png"
              alt="Alden"
              width={20}
              height={20}
              priority
              className="h-5 w-5 object-contain"
            />
            <span>Alden</span>
          </Link>
        </div>

        <div className="relative z-10 max-w-md">
          <h2 className="alden-heading-silk text-[2.25rem] leading-[1.1] font-medium tracking-[-0.03em]">
            Zero-custody cash.
            <br />
            Cleared in seconds.
          </h2>
        </div>
      </aside>

      {/* Right Column: Quiet Sign-In */}
      <main className="relative z-10 flex flex-col justify-between p-8 sm:p-10 lg:overflow-hidden lg:px-12 lg:py-9">
        <header className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium tracking-[-0.015em] text-[#f7f8f8] lg:hidden"
          >
            <Image
              src="/alden-logo.png"
              alt="Alden"
              width={20}
              height={20}
              priority
              className="h-5 w-5 object-contain"
            />
            <span>Alden</span>
          </Link>

          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-1.5 text-xs text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
          >
            <HugeiconsIcon icon={ArrowLeft02Icon} size={14} strokeWidth={1.8} />
            <span>Back to home</span>
          </Link>
        </header>

        <section className="mx-auto my-auto w-full max-w-[360px]">
          <div className="mb-6">
            <h1 className="alden-heading-silk text-2xl font-medium tracking-[-0.025em]">
              Sign in to Alden
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#8a8f98]">
              Sign in with your JoyID passkey.
            </p>
          </div>

          {cccReady ? (
            <JoyIdPasskeyAction
              busy={signingIn}
              onError={setErrorMessage}
              onSuccessRedirect={handleJoyIdSuccess}
            />
          ) : (
            <GlassButton
              type="button"
              size="md"
              material="tinted"
              pull={false}
              disabled
              icon={
                <HugeiconsIcon icon={Key01Icon} size={16} strokeWidth={1.8} />
              }
              iconPosition="start"
              className="w-full justify-center bg-[#e6e7e9] text-[#08090a]"
            >
              Continue with JoyID
            </GlassButton>
          )}

          <p className="mt-5 text-center text-xs leading-relaxed text-[#6e737d]">
            No passwords or seed phrases. Your keys stay on your device.
          </p>

          {errorMessage ? (
            <p
              role="alert"
              className="mt-4 text-center text-xs leading-relaxed text-red-400/90"
            >
              {errorMessage}
            </p>
          ) : null}
        </section>

        <footer className="flex items-center justify-center gap-3 text-xs text-[#6e737d]">
          <Link
            href="/privacy"
            className="transition-colors hover:text-[#b4b9c2]"
          >
            Privacy Policy
          </Link>
          <span aria-hidden>&middot;</span>
          <Link
            href="/terms"
            className="transition-colors hover:text-[#b4b9c2]"
          >
            Terms of Service
          </Link>
        </footer>
      </main>
    </div>
  );
}
