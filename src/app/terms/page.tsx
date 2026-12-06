import { ProsePage } from "@/components/site/SiteChrome";

export const metadata = { title: "Terms of service" };

// Draft written with the product; have it reviewed by a lawyer before launch.
export default function TermsPage() {
  return (
    <ProsePage title="Terms of service" updated="December 6, 2026">
      <p>These terms cover your use of iloveppt.app. By creating an account you agree to them.</p>
      <h2>Your content</h2>
      <p>
        You keep all rights to the documents you upload and the decks you make. You give us permission to store and process them only
        to provide the service to you. Don&apos;t upload content you don&apos;t have the right to use.
      </p>
      <h2>AI output</h2>
      <p>
        Slides are drafted with AI. We check numbers against your source and flag what we can&apos;t verify, but you are responsible for
        reviewing a deck before you share it.
      </p>
      <h2>Acceptable use</h2>
      <ul>
        <li>No illegal, infringing, deceptive or harmful content.</li>
        <li>No attempts to break, overload or get around the limits of the service.</li>
        <li>One person per account on individual plans.</li>
      </ul>
      <h2>Plans and billing</h2>
      <p>
        The free plan has monthly limits shown on the pricing page. Paid plans renew monthly until you cancel; you can cancel in one
        click and keep access until the end of the paid period. We email you three days before any charge. Prices may change with 30
        days&apos; notice.
      </p>
      <h2>Availability</h2>
      <p>
        We work to keep iloveppt running and your data safe, but the service is provided &quot;as is&quot; during the beta, without
        warranties. To the extent the law allows, our liability is limited to what you paid us in the last 12 months.
      </p>
      <h2>Ending your account</h2>
      <p>
        You can delete your account at any time, which deletes your content. We may suspend accounts that break these terms, and will
        tell you why.
      </p>
      <h2>Contact</h2>
      <p>
        <a href="mailto:hello@iloveppt.app" className="underline">
          hello@iloveppt.app
        </a>
      </p>
    </ProsePage>
  );
}
