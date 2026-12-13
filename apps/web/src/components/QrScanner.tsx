"use client";

import { Camera, CameraOff, Check, KeyRound } from "lucide-react";
import React, { useEffect, useId, useRef, useState } from "react";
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
        `${msg} — paste or type the 0x release key manually below.`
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
    <div className="rounded-[20px] p-4 border border-[var(--border-subtle)] bg-[var(--surface-primary)] space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <KeyRound className="w-3.5 h-3.5 text-[#E2664B]" strokeWidth={1.75} />
          <span>Scan Release QR or Enter Key</span>
        </div>
        <button
          type="button"
          disabled={disabled || submitting}
          onClick={handleToggleCamera}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--surface-secondary)] hover:opacity-85 transition disabled:opacity-50"
        >
          {cameraActive ? (
            <>
              <CameraOff className="w-3.5 h-3.5" />
              <span>Stop Camera</span>
            </>
          ) : (
            <>
              <Camera className="w-3.5 h-3.5" />
              <span>Start Camera</span>
            </>
          )}
        </button>
      </div>

      <div
        id={containerId}
        className={
          cameraActive
            ? "w-full min-h-[200px] rounded-xl overflow-hidden bg-black/90"
            : "hidden"
        }
      />

      {cameraError && (
        <div className="rounded-xl px-3 py-2 text-xs bg-[var(--status-pending-bg)] text-[var(--status-pending-ink)]">
          {cameraError}
        </div>
      )}

      <form onSubmit={handleManualSubmit} className="space-y-2.5">
        <input
          type="text"
          value={manualInput}
          onChange={(e) => setManualInput(e.target.value)}
          placeholder="0x... (32-byte release preimage)"
          disabled={disabled || submitting}
          className="w-full rounded-xl px-3.5 py-2.5 text-xs font-mono-telemetry border border-[var(--border-subtle)] bg-[var(--surface-stone)] focus:outline-none focus:border-[#E2664B]"
        />

        {validationError && (
          <div className="text-xs text-[var(--status-rejected-ink)]">
            {validationError}
          </div>
        )}

        <button
          type="submit"
          disabled={disabled || submitting || !manualInput.trim()}
          className="w-full h-10 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition disabled:opacity-50"
        >
          <Check className="w-3.5 h-3.5 text-[#8DB588]" strokeWidth={2} />
          <span>{submitting ? "Settling..." : submitLabel}</span>
        </button>
      </form>
    </div>
  );
}
