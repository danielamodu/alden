import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft02Icon, ArrowRight02Icon } from "@hugeicons/core-free-icons";
import Image from "next/image";
import Link from "next/link";
import React from "react";

export interface LegalSection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalHighlight {
  label: string;
  value: string;
}

interface LegalLayoutProps {
  activePage: "privacy" | "terms";
  title: string;
  subtitle: string;
  effectiveDate: string;
  artSrc: string;
  artPosition: string;
  highlights: LegalHighlight[];
  sections: LegalSection[];
}

export function LegalLayout({
  activePage,
  title,
  subtitle,
  effectiveDate,
  artSrc,
  artPosition,
  highlights,
  sections,
}: LegalLayoutProps) {
  const companionHref = activePage === "privacy" ? "/terms" : "/privacy";
  const companionLabel =
    activePage === "privacy" ? "Terms of Service" : "Privacy Policy";

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#08090a] text-[#f7f8f8]">
      <div aria-hidden className="alden-grain" />

      {/* Restrained Atmospheric Halftone Header Art */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[380px] overflow-hidden"
      >
        <Image
          src={artSrc}
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="100vw"
          quality={65}
          className={`select-none object-cover ${artPosition} opacity-[0.13] grayscale`}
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

      {/* Dedicated Quiet Editorial Legal Header (No App Chrome) */}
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
          aria-label="Legal navigation"
          className="flex items-center gap-5 text-xs"
        >
          <Link
            href="/privacy"
            className={`transition-colors ${
              activePage === "privacy"
                ? "font-medium text-[#f7f8f8]"
                : "text-[#8a8f98] hover:text-[#f7f8f8]"
            }`}
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms"
            className={`transition-colors ${
              activePage === "terms"
                ? "font-medium text-[#f7f8f8]"
                : "text-[#8a8f98] hover:text-[#f7f8f8]"
            }`}
          >
            Terms of Service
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

      <div aria-hidden className="alden-divider-x relative z-10 mx-auto max-w-[1120px]" />

      {/* 2-Column Editorial Body */}
      <main className="relative z-10 mx-auto max-w-[1120px] px-6 pt-12 pb-28 sm:px-10 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
        {/* Left Sticky Table of Contents */}
        <aside className="hidden lg:block">
          <div className="sticky top-12 space-y-8">
            <div>
              <p className="font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#5c616b]">
                On this page
              </p>
              <nav aria-label="Section index" className="mt-4 space-y-2">
                {sections.map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="group flex items-baseline gap-2.5 text-xs leading-snug text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
                  >
                    <span className="font-mono-data text-[10px] text-[#5c616b] transition-colors group-hover:text-[#9ea4ae]">
                      {section.number}
                    </span>
                    <span className="truncate">{section.title}</span>
                  </a>
                ))}
              </nav>
            </div>

            <div className="space-y-2 border-t border-white/[0.06] pt-5 text-[11px] text-[#6e737d]">
              <div className="flex justify-between gap-2">
                <span>Effective</span>
                <span className="font-mono-data text-[#9ea4ae]">
                  {effectiveDate}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Network</span>
                <span className="font-mono-data text-[#9ea4ae]">
                  CKB Pudge
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Custody</span>
                <span className="font-mono-data text-[#9ea4ae]">
                  Non-custodial
                </span>
              </div>
            </div>

            <div className="border-t border-white/[0.06] pt-5">
              <Link
                href={companionHref}
                className="inline-flex items-center gap-1.5 text-xs text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
              >
                <span>Read {companionLabel}</span>
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  size={13}
                  strokeWidth={1.8}
                />
              </Link>
            </div>
          </div>
        </aside>

        {/* Right Full-Length Legal Document */}
        <article className="max-w-[700px]">
          <p className="font-mono-data text-[11px] uppercase tracking-[0.14em] text-[#6e737d]">
            Legal &middot; Effective {effectiveDate}
          </p>

          <h1 className="alden-heading-silk mt-4 text-4xl font-medium tracking-[-0.035em] sm:text-5xl">
            {title}
          </h1>

          <p className="mt-5 text-[16px] leading-[1.7] text-[#9ea4ae]">
            {subtitle}
          </p>

          {/* Hairline At-a-Glance Summary */}
          <div className="mt-10">
            <p className="mb-3 font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#5c616b]">
              At a glance
            </p>
            <div className="divide-y divide-white/[0.06] border-y border-white/[0.07] text-[13px]">
              {highlights.map((item) => (
                <div
                  key={item.label}
                  className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row sm:items-center sm:gap-6"
                >
                  <span className="text-[#8a8f98]">{item.label}</span>
                  <span className="text-[#f7f8f8] sm:text-right">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Mobile Quick Jump Index */}
          <div className="mt-8 border-b border-white/[0.06] pb-6 lg:hidden">
            <p className="font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#5c616b]">
              Sections
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="flex items-baseline gap-2 text-xs text-[#8a8f98] hover:text-[#f7f8f8]"
                >
                  <span className="font-mono-data text-[10px] text-[#5c616b]">
                    {section.number}
                  </span>
                  <span>{section.title}</span>
                </a>
              ))}
            </div>
          </div>

          {/* Numbered Legal Sections */}
          <div className="mt-14 space-y-14">
            {sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-16 space-y-4"
              >
                <div className="flex items-baseline gap-3">
                  <span className="font-mono-data text-xs text-[#5c616b]">
                    {section.number}
                  </span>
                  <h2 className="text-[19px] font-medium tracking-[-0.02em] text-[#f7f8f8]">
                    {section.title}
                  </h2>
                </div>

                <div className="space-y-4 pl-0 sm:pl-7">
                  {section.paragraphs.map((paragraph, pIdx) => (
                    <p
                      key={pIdx}
                      className="text-[15px] leading-[1.8] text-[#9ea4ae]"
                    >
                      {paragraph}
                    </p>
                  ))}

                  {section.bullets && section.bullets.length > 0 ? (
                    <ul className="space-y-2.5 border-l border-white/[0.08] pl-4 text-[14px] leading-[1.7] text-[#8a8f98]">
                      {section.bullets.map((bullet, bIdx) => (
                        <li key={bIdx}>{bullet}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </section>
            ))}
          </div>

          {/* Quiet Document Footer */}
          <div aria-hidden className="alden-divider-x my-16" />
          <footer className="flex flex-col justify-between gap-4 text-xs text-[#6e737d] sm:flex-row sm:items-center">
            <span>Copyright &copy; 2026 Alden</span>
            <div className="flex items-center gap-5 text-[#8a8f98]">
              <Link href="/" className="transition-colors hover:text-[#f7f8f8]">
                Home
              </Link>
              <Link
                href="/dashboard"
                className="transition-colors hover:text-[#f7f8f8]"
              >
                Dashboard
              </Link>
              <Link
                href={companionHref}
                className="inline-flex items-center gap-1 transition-colors hover:text-[#f7f8f8]"
              >
                <span>{companionLabel}</span>
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  size={12}
                  strokeWidth={1.8}
                />
              </Link>
            </div>
          </footer>
        </article>
      </main>
    </div>
  );
}
