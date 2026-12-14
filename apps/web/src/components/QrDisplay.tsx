"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  CheckmarkCircle02Icon,
  Copy01Icon,
  QrCodeIcon,
} from "@hugeicons/core-free-icons";
import QRCode from "qrcode";
import React, { useEffect, useState } from "react";
import { GlassButton } from "@/components/liquid-glass";

interface QrDisplayProps {
  value: string;
  label?: string;
  caption?: string;
  darkSurface?: boolean;
}

export function QrDisplay({
  value,
  label = "In-Person Release QR",
  caption = "Present this QR code or recovery key to complete fiat handoff.",
  darkSurface = true,
}: QrDisplayProps) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: 240,
      margin: 2,
      color: {
        dark: "#08090a",
        light: "#f7f8f8",
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [value]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts.
    }
  };

  return (
    <div
      className={`space-y-4 rounded-2xl border p-4 ${
        darkSurface
          ? "border-white/[0.1] bg-[#141517] text-[#f7f8f8]"
          : "border-white/[0.08] bg-[#0e0f11] text-[#f7f8f8]"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#8a8f98]">
          <HugeiconsIcon icon={QrCodeIcon} className="size-3.5 text-[#f7f8f8]" />
          <span>{label}</span>
        </div>
        <GlassButton
          size="sm"
          material="clear"
          onClick={handleCopy}
          icon={
            <HugeiconsIcon
              icon={copied ? CheckmarkCircle02Icon : Copy01Icon}
            />
          }
          iconPosition="start"
        >
          {copied ? "Copied" : "Copy Key"}
        </GlassButton>
      </div>

      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <div className="shrink-0 rounded-xl bg-[#f7f8f8] p-2">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt="Alden release QR code"
              className="block h-28 w-28 rounded-lg"
            />
          ) : (
            <div className="h-28 w-28 animate-pulse rounded-lg bg-neutral-300" />
          )}
        </div>
        <div className="min-w-0 space-y-2 text-center sm:text-left">
          <p className="text-xs leading-relaxed text-[#8a8f98]">{caption}</p>
          <p className="truncate font-mono-data text-[11px] text-[#f7f8f8]/80">
            {value.slice(0, 16)}…{value.slice(-10)}
          </p>
        </div>
      </div>
    </div>
  );
}
