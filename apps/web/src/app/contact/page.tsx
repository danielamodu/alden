"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft02Icon,
  ArrowUpRight01Icon,
  CheckmarkCircle02Icon,
} from "@hugeicons/core-free-icons";
import Image from "next/image";
import Link from "next/link";
import React, { useState } from "react";
import { GlassButton } from "@/components/liquid-glass";

const TOPICS = ["General", "Cash Desk Operator", "Partnership", "Security"];

export default function ContactPage() {
  const [topic, setTopic] = useState<string>("General");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !message.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#08090a] text-[#f7f8f8]">
      <div aria-hidden className="alden-grain" />

      {/* Atmospheric Halftone Header */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[380px] overflow-hidden"
      >
        <Image
          src="/art/venus.jpg"
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="100vw"
          quality={65}
          className="select-none object-cover object-right-top opacity-[0.13] grayscale"
        />
        <div
          className="absolute inset-0"
          style={{
            background: [
              "linear-gradient(to bottom, rgba(8,9,10,0.38) 0%, rgba(8,9,10,0.68) 58%, #08090a 100%)",
              "linear-gradient(to right, #08090a 0%, rgba(8,9,10,0.45) 45%, rgba(8,9,10,0.45) 55%, #08090a 100%)",
            ].join(", "),
          }}
        />
      </div>

      {/* Quiet Editorial Header */}
      <header className="relative z-20 mx-auto flex h-20 max-w-[1120px] items-center justify-between px-6 sm:px-10">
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

        <nav
          aria-label="Contact navigation"
          className="flex items-center gap-5 text-xs"
        >
          <Link
            href="/docs"
            className="text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
          >
            Docs
          </Link>
          <Link
            href="/changelog"
            className="text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
          >
            Changelog
          </Link>
          <Link href="/contact" className="font-medium text-[#f7f8f8]">
            Contact
          </Link>
          <span
            aria-hidden
            className="hidden h-3 w-px bg-white/[0.12] sm:block"
          />
          <Link
            href="/"
            className="hidden items-center gap-1.5 text-[#8a8f98] transition-colors hover:text-[#f7f8f8] sm:inline-flex"
          >
            <HugeiconsIcon icon={ArrowLeft02Icon} size={13} strokeWidth={1.8} />
            <span>Back to home</span>
          </Link>
        </nav>
      </header>

      <div
        aria-hidden
        className="alden-divider-x relative z-10 mx-auto max-w-[1120px]"
      />

      <main className="relative z-10 mx-auto max-w-[1120px] px-6 pt-12 pb-28 sm:px-10">
        <div className="grid gap-16 lg:grid-cols-[1fr_440px]">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.14em] text-[#6e737d]">
              Contact
            </p>
            <h1 className="alden-heading-silk mt-4 text-4xl font-medium tracking-[-0.035em] sm:text-5xl">
              Get in touch
            </h1>
            <p className="mt-5 max-w-lg text-[16px] leading-[1.7] text-[#9ea4ae]">
              Questions about corridor liquidity, operating a cash desk,
              corridor partnerships, or protocol security.
            </p>

            <div className="mt-12 max-w-lg divide-y divide-white/[0.06] border-y border-white/[0.06] text-xs">
              <div className="flex items-center justify-between py-4">
                <span className="text-[#8a8f98]">Cash desk onboarding</span>
                <span className="text-[#f7f8f8]">
                  Indonesia · Nigeria · Philippines
                </span>
              </div>
              <a
                href="https://github.com/danielamodu/alden"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between py-4 text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
              >
                <span>GitHub &amp; issue reports</span>
                <span className="inline-flex items-center gap-1 text-[#f7f8f8]">
                  <span>danielamodu/alden</span>
                  <HugeiconsIcon icon={ArrowUpRight01Icon} className="size-3.5" />
                </span>
              </a>
              <a
                href="https://discord.com/invite/nervosnetwork"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between py-4 text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
              >
                <span>Nervos Fiber Discord</span>
                <span className="inline-flex items-center gap-1 text-[#f7f8f8]">
                  <span>Join community</span>
                  <HugeiconsIcon icon={ArrowUpRight01Icon} className="size-3.5" />
                </span>
              </a>
            </div>
          </div>

          <section className="rounded-2xl border border-white/[0.08] bg-[#0b0c0f] p-7 sm:p-8">
            {submitted ? (
              <div className="space-y-4 py-6">
                <div className="inline-flex items-center gap-2 text-xs text-[#30d158]">
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    className="size-4"
                  />
                  <span>Inquiry noted</span>
                </div>
                <h2 className="text-lg font-medium text-[#f7f8f8]">
                  Thanks{name.trim() ? `, ${name.trim()}` : ""}.
                </h2>
                <p className="text-xs leading-relaxed text-[#8a8f98]">
                  Your {topic.toLowerCase()} note has been prepared. For urgent
                  protocol or liquidity questions, you can also open a direct
                  thread on GitHub.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setMessage("");
                  }}
                  className="cursor-pointer pt-2 text-xs text-[#f7f8f8] underline decoration-white/20 underline-offset-4 hover:opacity-80"
                >
                  Send another note
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <p className="mb-2 text-xs text-[#8a8f98]">Topic</p>
                  <div className="grid grid-cols-2 gap-2">
                    {TOPICS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setTopic(item)}
                        className={`h-9 cursor-pointer rounded-xl border text-xs font-medium transition-colors ${
                          topic === item
                            ? "border-white/[0.28] bg-white/[0.08] text-[#f7f8f8]"
                            : "border-white/[0.08] bg-white/[0.02] text-[#8a8f98] hover:text-[#f7f8f8]"
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-name"
                    className="mb-1.5 block text-xs text-[#8a8f98]"
                  >
                    Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="h-10 w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-[13px] text-[#f7f8f8] placeholder:text-[#5c616b] outline-none focus:border-white/[0.28]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-email"
                    className="mb-1.5 block text-xs text-[#8a8f98]"
                  >
                    Email or handle
                  </label>
                  <input
                    id="contact-email"
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="h-10 w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-[13px] text-[#f7f8f8] placeholder:text-[#5c616b] outline-none focus:border-white/[0.28]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="mb-1.5 block text-xs text-[#8a8f98]"
                  >
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us about your corridor, liquidity setup, or question..."
                    className="w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-[13px] text-[#f7f8f8] placeholder:text-[#5c616b] outline-none focus:border-white/[0.28]"
                  />
                </div>

                <GlassButton
                  type="submit"
                  size="md"
                  material="tinted"
                  pull={false}
                  className="w-full justify-center bg-[#e6e7e9] text-[#08090a]"
                >
                  Send Message
                </GlassButton>
              </form>
            )}
          </section>
        </div>

        <div aria-hidden className="alden-divider-x mt-20 mb-10" />
        <footer className="flex flex-col justify-between gap-4 text-xs text-[#6e737d] sm:flex-row sm:items-center">
          <span>Copyright &copy; 2026 Alden</span>
          <div className="flex items-center gap-5 text-[#8a8f98]">
            <Link href="/docs" className="transition-colors hover:text-[#f7f8f8]">
              Docs
            </Link>
            <Link
              href="/changelog"
              className="transition-colors hover:text-[#f7f8f8]"
            >
              Changelog
            </Link>
            <Link
              href="/privacy"
              className="transition-colors hover:text-[#f7f8f8]"
            >
              Privacy
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
