import { ProsePage } from "@/components/site/SiteChrome";

export const metadata = { title: "Privacy policy" };

// Draft written with the product; have it reviewed by a lawyer before launch.
export default function PrivacyPage() {
  return (
    <ProsePage title="Privacy policy" updated="December 6, 2026">
      <p>
        iloveppt (&quot;we&quot;) makes presentations from documents you give us. This page says what we collect, why, who processes it
        for us, and how to delete it. Questions: <a href="mailto:privacy@iloveppt.app" className="underline">privacy@iloveppt.app</a>.
      </p>
      <h2>What we collect</h2>
      <ul>
        <li>Account details: your email address and sign-in data, handled by our authentication provider.</li>
        <li>Your content: documents you upload or paste (we keep the extracted text), decks, brand kits and logos, and exported files.</li>
        <li>Usage: which AI actions ran and their cost, exports, and simple product counts (sign-ups, decks created). No advertising trackers.</li>
        <li>Waitlist: your email address, if you join it.</li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To make, edit and export your decks, and to check numbers against your source.</li>
        <li>To run your account, enforce plan limits, keep the service secure and fix problems.</li>
        <li>We never sell your data and never use your content to train AI models.</li>
      </ul>
      <h2>AI processing</h2>
      <p>
        Text from your documents and decks is sent to Anthropic&apos;s API to plan, write, check and edit slides. Anthropic does not train
        models on data sent through its commercial API. We send only what the task needs; text you lock is not sent as editable.
      </p>
      <h2>Who processes data for us</h2>
      <ul>
        <li>Clerk (sign-in and accounts)</li>
        <li>Neon (database)</li>
        <li>Cloudflare R2 (stored files: exports and logos)</li>
        <li>Anthropic (AI processing)</li>
        <li>Vercel and our worker host (running the app)</li>
      </ul>
      <h2>Keeping and deleting data</h2>
      <p>
        Your content stays until you delete it. Deleting a deck deletes its slides, versions and exported files. Deleting your account
        deletes all your decks, documents, brand kits, logos and exports. Download links expire after five minutes.
      </p>
      <h2>Your rights</h2>
      <p>
        You can see, export, correct or delete your data at any time, and object to or restrict how we process it. Email us and we&apos;ll
        answer within 30 days. You can also complain to your local data protection authority.
      </p>
      <h2>Cookies</h2>
      <p>We use only the cookies needed to keep you signed in. No advertising or cross-site tracking cookies.</p>
      <h2>Changes</h2>
      <p>If we change this policy in a way that matters, we&apos;ll email account holders before it takes effect.</p>
    </ProsePage>
  );
}
