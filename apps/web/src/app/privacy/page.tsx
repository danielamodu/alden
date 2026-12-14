import type { Metadata } from "next";
import React from "react";
import {
  LegalLayout,
  type LegalHighlight,
  type LegalSection,
} from "@/components/LegalLayout";

export const metadata: Metadata = {
  title: "Privacy Policy — Alden",
  description:
    "How Alden handles browser-side release keys, JoyID passkeys, session cookies, camera QR decoding, and testnet settlement records.",
};

const HIGHLIGHTS: LegalHighlight[] = [
  {
    label: "Identity & personal data",
    value: "No accounts, names, emails, or KYC documents collected",
  },
  {
    label: "Release keys",
    value: "Generated locally on your device via WebCrypto API",
  },
  {
    label: "Camera & QR handoff",
    value: "Decoded inside your browser; zero video uploaded",
  },
  {
    label: "Tracking & ads",
    value: "Zero third-party ad pixels, analytics, or data brokers",
  },
];

const SECTIONS: LegalSection[] = [
  {
    id: "scope-architecture",
    number: "01",
    title: "Scope & Non-Custodial Architecture",
    paragraphs: [
      "This Privacy Policy describes how Alden (\"Alden\", \"we\", or \"our\") handles information when you visit our web application, connect a passkey wallet, complete onboarding preferences, or coordinate peer-to-peer protected holds over the Nervos Fiber Network.",
      "Alden is engineered as a non-custodial client interface. The system separates what remains exclusively on your device from the minimal state required to route conditional invoices between your browser and participating local liquidity operators.",
    ],
  },
  {
    id: "data-not-collected",
    number: "02",
    title: "Information We Do Not Collect",
    paragraphs: [
      "Because Alden operates without user accounts or central fund custody, we do not collect, purchase, or maintain traditional personal identity profiles. Unless you voluntarily send information outside the application, Alden never asks for or stores:",
    ],
    bullets: [
      "Legal names, residential addresses, government ID numbers, or biometric templates.",
      "Email addresses, phone numbers, bank statements, or credit card numbers.",
      "Wallet seed phrases, private spending keys, or hardware passkey credentials.",
      "Behavioral advertising profiles, cross-site tracking cookies, or third-party data broker feeds.",
    ],
  },
  {
    id: "client-release-keys",
    number: "03",
    title: "Client-Side Release Keys & Local Device Storage",
    paragraphs: [
      "When you initiate a Cash Out protected transfer on Alden, your browser generates a cryptographically random 32-byte release preimage using the browser WebCrypto API and computes only its SHA-256/Blake2b payment hash locally.",
      "Only the public hash is sent to coordinate the Fiber Hold Invoice. Your raw 32-byte release key is stored locally in your browser's localStorage alongside your active transfer ID and optional onboarding preferences (default country corridor, preferred payout rail, and optional bank/mobile handle note). The backend server never sees or logs your release key until you explicitly trigger settlement by sliding to release or authorizing a transfer.",
    ],
  },
  {
    id: "joyid-passkeys",
    number: "04",
    title: "JoyID Passkey & Public Wallet Identifiers",
    paragraphs: [
      "If you sign in using a JoyID passkey via the CKB Common Chains Connector (CCC), cryptographic key generation and biometric verification occur entirely inside your device's secure enclave or authenticator through the JoyID protocol.",
      "Alden reads only your public Nervos CKB address and public balance in order to display wallet status and bind local onboarding settings on your device. Public blockchain addresses are pseudonymous public identifiers on the CKB Pudge Testnet ledger.",
    ],
  },
  {
    id: "session-technical-data",
    number: "05",
    title: "Strictly Necessary Session & Technical Data",
    paragraphs: [
      "To operate the transfer coordination API and protect shared testnet liquidity from automated abuse, Alden processes strictly necessary technical state:",
    ],
    bullets: [
      "Strictly necessary HttpOnly session cookies used to distinguish Customer, Operator, and Split-Screen Demo sessions when interacting with the coordination backend.",
      "Trade coordination metadata including transfer direction, corridor code, asset symbol, quoted FX rate, payment hash, status timestamps, and optional user-entered bank transfer reference labels.",
      "Transient rate-limiting counters in memory tied to network requests to prevent liquidity exhaustion or Denial-of-Service floods against testnet Fiber nodes.",
    ],
  },
  {
    id: "camera-qr-processing",
    number: "06",
    title: "Device Camera & QR Code Processing",
    paragraphs: [
      "When two participants settle in person face-to-face, Alden offers a QR display and camera scanner powered inside your browser. If you grant camera permission, live frames are inspected locally in browser memory solely to extract a 32-byte hexadecimal release key.",
      "No camera stream, still frame, or photograph is recorded, cached, or transmitted to any server or third-party service. You may revoke camera access at any time through your browser site settings or paste a release key manually instead.",
    ],
  },
  {
    id: "public-ledger-visibility",
    number: "07",
    title: "Public Blockchain & Off-Chain Settlement Visibility",
    paragraphs: [
      "Channel open and close transactions occur on the public CKB Pudge Testnet and remain permanently visible to anyone inspecting public Nervos block explorers.",
      "Individual Fiber Hold Invoice hops clear off-chain between peers. Shareable receipt pages (/receipts/[id]) expose the cryptographic preimage-to-payment-hash proof, timestamps, and settlement amounts needed for independent local verification, and should be shared only with parties who should see that receipt.",
    ],
  },
  {
    id: "retention-controls",
    number: "08",
    title: "Data Retention, Deletion & User Controls",
    paragraphs: [
      "You retain direct control over everything persisted on your device. Clearing site storage or disconnecting your wallet removes local onboarding profiles, saved payout labels, and stored release keys from your browser.",
      "Because an unsettled Cash Out trade relies on your locally stored release key to claim or confirm settlement before timeout expiry, always wait until active holds have settled or been cancelled before wiping browser storage. Testnet coordination records stored in ephemeral SQLite instances may be cleared or reset whenever testnet environments are rebalanced.",
    ],
  },
  {
    id: "security-responsibilities",
    number: "09",
    title: "Security Responsibilities",
    paragraphs: [
      "While Alden locks funds conditionally at the protocol layer so operators cannot claim without your release key, browser-level custody means physical device security matters. Anyone with unlocked access to your browser profile could read stored onboarding preferences or release keys for active pending trades.",
      "Always verify that local currency has cleared in your own bank account or mobile wallet—or physically in hand—before sliding to release a hold or revealing your Release QR code.",
    ],
  },
  {
    id: "updates-contact",
    number: "10",
    title: "Policy Updates & Contact",
    paragraphs: [
      "We may revise this Privacy Policy as Alden evolves from testnet preview into subsequent releases. Any material updates will change the effective date shown at the top of this document.",
      "For privacy questions, security disclosures, or technical inquiries regarding Alden, please open an issue or reach the maintainers through our public GitHub repository linked in the main site footer.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalLayout
      activePage="privacy"
      title="Privacy Policy"
      subtitle="How Alden protects client-side release keys, passkey authentication, and session state without collecting personal identity records."
      effectiveDate="December 14, 2026"
      artSrc="/art/caryatids.jpg"
      artPosition="object-left-top"
      highlights={HIGHLIGHTS}
      sections={SECTIONS}
    />
  );
}
