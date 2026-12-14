"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  Camera01Icon,
  CameraOff01Icon,
  CheckmarkCircle02Icon,
  Key01Icon,
} from "@hugeicons/core-free-icons";
import React, { useEffect, useId, useRef, useState } from "react";
import { GlassButton } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { normalizeHex32 } from "@/lib/preimage";

interface QrScannerProps {
  onSubmitKey: (normalizedPreimage: string) => Promise<void> | void;
  disabled?: boolean;
  submitLabel?: string;
}

export function QrScanner({
  onSubmitKey,
  disabled = false,
  submitLabel = "Release & Settle Trade",
}: QrScannerProps) {
  const containerId = useId().replace(/:/g, "-");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(
    null
  );

  const stopCamera = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    setCameraActive(false);
    if (inst) {
      try {
        await inst.stop();
        inst.clear();
      } catch {
        // Ignore teardown errors when camera already stopped.
      }
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const handleToggleCamera = async () => {
    setCameraError(null);
    setValidationError(null);

    if (cameraActive) {
      await stopCamera();
      return;
    }

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode(containerId);
      scannerRef.current = scanner;
      setCameraActive(true);

      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 200, height: 200 } },
        async (decodedText) => {
          try {
            const clean = normalizeHex32(decodedText);
            setManualInput(clean);
            await stopCamera();
            setSubmitting(true);
            try {
              await onSubmitKey(clean);
            } finally {
              setSubmitting(false);
            }
          } catch {
            setValidationError(
              "Scanned QR is not a 32-byte 0x release key. Check the QR or enter manually."
            );
          }
        },
        () => {
          // Ignore per-frame decode misses while camera scans.
        }
      );
    } catch (err) {
      await stopCamera();
      const msg =
        err instanceof Error
          ? err.message
          : "Camera permission denied or unavailable.";
      setCameraError(
        `${msg} — paste the 0x release key manually below.`
      );
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    let normalized: string;
    try {
      normalized = normalizeHex32(manualInput);
    } catch {
      setValidationError("Enter a valid 32-byte 0x-prefixed hex release key.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitKey(normalized);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0e0f11] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#8a8f98]">
          <HugeiconsIcon icon={Key01Icon} className="size-3.5 text-[#f7f8f8]" />
          <span>Release QR or Key</span>
        </div>
        <GlassButton
          size="sm"
          disabled={disabled || submitting}
          onClick={handleToggleCamera}
          icon={
            <HugeiconsIcon
              icon={cameraActive ? CameraOff01Icon : Camera01Icon}
            />
          }
          iconPosition="start"
        >
          {cameraActive ? "Stop Camera" : "Scan QR"}
        </GlassButton>
      </div>

      <div
        id={containerId}
        className={
          cameraActive
            ? "min-h-[200px] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-black"
            : "hidden"
        }
      />

      {cameraError && (
        <div className="rounded-xl border border-[#f5a623]/25 bg-[#f5a623]/10 px-3 py-2 text-xs text-[#f5a623]">
          {cameraError}
        </div>
      )}

      <form onSubmit={handleManualSubmit} className="space-y-3">
        <GlassInput
          size="md"
          value={manualInput}
          onValueChange={(val) => setManualInput(val)}
          placeholder="0x… (32-byte release preimage)"
          clearLabel="Clear key"
          disabled={disabled || submitting}
          className="w-full"
          inputClassName="font-mono-data text-xs"
        />

        {validationError && (
          <p className="text-xs text-[#e5484d]">{validationError}</p>
        )}

        <GlassButton
          type="submit"
          size="md"
          material="tinted"
          className="w-full bg-white text-neutral-950"
          disabled={disabled || submitting || !manualInput.trim()}
          icon={<HugeiconsIcon icon={CheckmarkCircle02Icon} />}
          iconPosition="start"
        >
          {submitting ? "Settling…" : submitLabel}
        </GlassButton>
      </form>
    </div>
  );
}
