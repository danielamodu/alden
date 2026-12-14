"use client";

import { ccc } from "@ckb-ccc/connector-react";
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";

interface AldenContextValue {
  theme: "dark";
  toggleTheme: () => void;
  cccReady: boolean;
}

const AldenContext = createContext<AldenContextValue>({
  theme: "dark",
  toggleTheme: () => {},
  cccReady: false,
});

export function useAldenContext() {
  return useContext(AldenContext);
}

/** Backward-compatible alias for un-rebuilt secondary routes. */
export function useKasaTheme() {
  return useContext(AldenContext);
}

function ClientCccProvider({ children }: { children: React.ReactNode }) {
  const defaultClient = useMemo(() => new ccc.ClientPublicTestnet(), []);
  return (
    <ccc.Provider
      defaultClient={defaultClient}
      name="Alden"
      icon="/alden-logo.png"
      preferredNetworks={[
        {
          addressPrefix: "ckt",
          signerType: ccc.SignerType.CKB,
          network: "testnet",
        },
      ]}
    >
      {children}
    </ccc.Provider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    document.documentElement.classList.add("dark");
  }, []);

  const value = useMemo<AldenContextValue>(
    () => ({
      theme: "dark",
      toggleTheme: () => {},
      cccReady: mounted,
    }),
    [mounted]
  );

  return (
    <AldenContext.Provider value={value}>
      {mounted ? <ClientCccProvider>{children}</ClientCccProvider> : children}
      <GlassToaster
        side="bottom"
        align="end"
        title="Settlement Events"
        aria-label="Settlement notifications"
      />
    </AldenContext.Provider>
  );
}
