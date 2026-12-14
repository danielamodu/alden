import type { Metadata } from "next";
import React from "react";
import {
  LegalLayout,
  type LegalHighlight,
  type LegalSection,
} from "@/components/LegalLayout";

export const metadata: Metadata = {
  title: "Terms of Service — Alden",
  description:
    "Terms governing non-custodial peer-to-peer usage of the Alden settlement interface on CKB Pudge Testnet.",
};

const HIGHLIGHTS: LegalHighlight[] = [
  {
    label: "Platform status",
    value: "Non-custodial software interface on CKB Pudge Testnet",
  },
  {
    label: "Per-transfer testnet caps",
    value: "25 RUSD / 50 CKB maximum per active trade",
  },
  {
    label: "Asset type",
    value: "Testnet tokens only — never send mainnet assets",
  },
  {
    label: "Finality",
    value: "Preimage releases are cryptographic and irreversible",
  },
];

const SECTIONS: LegalSection[] = [
  {
    id: "acceptance-eligibility",
    number: "01",
    title: "Acceptance of Terms & Eligibility",
    paragraphs: [
      "By accessing or using the Alden website, Dashboard, Agent Console, or Live Demo interfaces, you agree to be bound by these Terms of Service. If you do not agree to these Terms, do not use the software.",
      "You represent that you have the legal capacity to enter into these Terms under the laws of your jurisdiction and that your use of non-custodial cryptographic software complies with all applicable local laws and regulations.",
    ],
  },
  {
    id: "non-custodial-interface",
    number: "02",
    title: "Non-Custodial Software Interface",
    paragraphs: [
      "Alden is a software interface that helps users coordinate conditional payment-channel settlements using Nervos Fiber Network Hold Invoices. Alden does not take possession of, hold, pool, transmit, or safeguard digital assets or local fiat currency on behalf of users.",
      "Alden is not a bank, money transmitter, broker-dealer, payment processor, or financial custodian. All channel locks and settlements occur directly between participating network nodes without Alden acting as an intermediary or guarantor.",
    ],
  },
  {
    id: "testnet-environment",
    number: "03",
    title: "Testnet Environment & Asset Caps",
    paragraphs: [
      "The current deployment of Alden operates exclusively on the Nervos CKB Pudge Testnet using testnet RUSD and testnet CKB. Testnet tokens have zero monetary value and exist strictly for software verification, testing, and demonstration.",
      "To preserve shared testnet liquidity across corridors (Indonesia IDR, Nigeria NGN, Philippines PHP), individual transfers are bounded to a maximum of 25 RUSD or 50 CKB per trade. Never send mainnet CKB, mainnet BTC, or real-value assets to any testnet address or invoice displayed in this preview.",
    ],
  },
  {
    id: "hold-settlement-mechanics",
    number: "04",
    title: "Protected Hold & Settlement Mechanics",
    paragraphs: [
      "Alden supports two directional workflows backed by Fiber Hash Time-Locked Contracts (Hold Invoices):",
    ],
    bullets: [
      "Cash Out (Digital Dollars → Local Cash): Your browser generates the secret release key and locks funds under a conditional Hold Invoice. The operator sends local currency first and cannot claim your locked funds until your browser reveals the release key.",
      "Cash In (Local Cash → Digital Dollars): The operator generates the hold invoice and locks their digital assets onto the network first before you send local cash, ensuring counterparty commitment prior to fiat transfer.",
      "Expiration & Cancel: If a hold invoice expires or is cancelled prior to settlement, locked funds return automatically according to protocol HTLC timeouts without manual intervention.",
    ],
  },
  {
    id: "release-key-irreversibility",
    number: "05",
    title: "Release Key Custody & Irreversibility",
    paragraphs: [
      "You are solely responsible for verifying that local currency has irrevocably arrived in your bank account, mobile money wallet, or physical possession before releasing a cryptographic preimage or presenting your Release QR code.",
      "Once a valid 32-byte release preimage is submitted and settled across Fiber Network peers, the settlement is cryptographically final and cannot be reversed, charged back, or undone by Alden or any third party.",
    ],
  },
  {
    id: "cash-desk-operators",
    number: "06",
    title: "Cash Desk Operators & Local Liquidity",
    paragraphs: [
      "Liquidity quotes, spreads, and payout rails shown in Alden (including Indonesia, Nigeria, and Philippines desks) are published by autonomous or demonstration operator nodes. Alden does not guarantee continuous liquidity availability, FX pricing accuracy, or local bank transfer speed.",
      "Operators using the Agent Console are solely responsible for maintaining sufficient inbound and outbound channel capacity and verifying local payment receipts before completing settlements.",
    ],
  },
  {
    id: "prohibited-conduct",
    number: "07",
    title: "Prohibited Conduct & Fair-Use Limits",
    paragraphs: [
      "You agree not to misuse Alden or interfere with shared protocol infrastructure. Specifically, you may not:",
    ],
    bullets: [
      "Run automated scripts, bots, or spam loops intended to exhaust testnet channel liquidity or bypass rate limits.",
      "Probe, disrupt, or attack backend coordination endpoints, Fiber RPC sockets, or peer nodes.",
      "Use the software to facilitate unlawful activity, fraud, sanctions evasion, or deceptive counterparties.",
      "Misrepresent testnet simulation trades or demo receipts as settled real-world financial obligations.",
    ],
  },
  {
    id: "third-party-rails",
    number: "08",
    title: "Third-Party Wallets & Local Payment Rails",
    paragraphs: [
      "Alden integrates optionally with third-party software including JoyID passkey wallets, local browser camera APIs, and block explorer links. Third-party services operate under their own terms and privacy policies, and Alden assumes no responsibility for their uptime or behavior.",
      "References to local rails such as BRI, BCA, QRIS, GTBank, OPay, Kuda, GCash, or InstaPay indicate user-coordinated off-chain payout preferences and do not imply partnership, endorsement, or direct bank API integration.",
    ],
  },
  {
    id: "intellectual-property",
    number: "09",
    title: "Intellectual Property & Open-Source Software",
    paragraphs: [
      "Subject to applicable open-source licenses in the project repository, the Alden name, logo mark, interface design, and documentation remain the property of their respective authors. Nothing in these Terms grants trademark rights beyond normal reference to the software.",
    ],
  },
  {
    id: "disclaimers-liability",
    number: "10",
    title: "Disclaimers, Risk Assumption & Limitation of Liability",
    paragraphs: [
      "ALDEN IS PROVIDED ON AN \"AS IS\" AND \"AS AVAILABLE\" BASIS WITHOUT WARRANTIES OF ANY KIND, EXPRESS, IMPLIED, OR STATUTORY, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, OR NON-INFRINGEMENT.",
      "To the maximum extent permitted by applicable law, neither Alden nor its contributors shall be liable for any indirect, incidental, special, consequential, or exemplary damages—including lost funds, failed testnet settlements, browser storage loss, or counterparty disputes—arising out of or relating to your use of the interface.",
    ],
  },
  {
    id: "amendments-contact",
    number: "11",
    title: "Amendments, Severability & Contact",
    paragraphs: [
      "We reserve the right to update these Terms at any time. Continued use of Alden after revised Terms are posted constitutes acceptance of the updated Terms. If any provision is held unenforceable, the remaining provisions continue in full force.",
      "Questions regarding these Terms of Service may be submitted via the public project repository linked on the main landing page.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalLayout
      activePage="terms"
      title="Terms of Service"
      subtitle="Terms governing non-custodial peer-to-peer settlement coordination, testnet boundaries, and release key responsibility on Alden."
      effectiveDate="December 14, 2026"
      artSrc="/art/parthenon.jpg"
      artPosition="object-right-top"
      highlights={HIGHLIGHTS}
      sections={SECTIONS}
    />
  );
}
