import { ProsePage } from "@/components/site/SiteChrome";

export const metadata = { title: "Security" };

export default function SecurityPage() {
  return (
    <ProsePage title="Security" updated="December 6, 2026">
      <p>Client decks are confidential. This is how we protect them today. Report a problem to <a href="mailto:security@iloveppt.app" className="underline">security@iloveppt.app</a>.</p>
      <h2>Access to your data</h2>
      <ul>
        <li>Every read and write of a deck, document, brand kit or export checks that it belongs to the signed-in user, in shared code that every page and action goes through.</li>
        <li>The PDF renderer opens your deck with a signed link that expires in ten minutes and names both the deck and its owner.</li>
        <li>Files (exports, logos) are stored in a private bucket; downloads use links that expire after five minutes.</li>
      </ul>
      <h2>AI and your content</h2>
      <ul>
        <li>We never train models on your content, and use AI providers that don&apos;t train on API data.</li>
        <li>Locked text is never sent to the AI as editable. AI edits are shown as a diff before anything changes.</li>
        <li>Every AI call is logged with its cost, and AI actions are rate-limited per user.</li>
      </ul>
      <h2>Input and integrations</h2>
      <ul>
        <li>All input (forms, API bodies, AI output, webhooks) is validated before use; database queries are parameterised.</li>
        <li>Webhook signatures are verified.</li>
        <li>Uploaded logos are checked from their bytes (PNG, JPEG or WebP only; no SVG).</li>
        <li>&quot;Colours from a website&quot; only fetches public web addresses, re-checked on every redirect, with size and time limits.</li>
      </ul>
      <h2>Deletion</h2>
      <p>Deleting a deck or your account really deletes the data, including stored files, not just a flag.</p>
      <h2>Coming</h2>
      <p>Independent security testing before general availability, and SOC 2 once we have paying customers.</p>
    </ProsePage>
  );
}
