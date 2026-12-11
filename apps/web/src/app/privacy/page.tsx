// DRAFT — must be reviewed by a lawyer before public launch.
// This is a plain-English working draft, not legal advice. It must be kept in step with what
// the product actually collects: update it in the same change that adds a new kind of data.
import Link from "next/link";
import { BRAND, LEGAL_ENTITY, MIN_AGE } from "@apollo/config";
import { LegalPage, metaFor } from "@/components/Legal";

export const metadata = metaFor("privacy");
const P = ({ children }: { children: React.ReactNode }) => <span className="placeholder">{children}</span>;

export default function Privacy() {
  const N = BRAND.name, S = BRAND.short;
  return (
    <LegalPage doc="privacy" intro={<>
      <strong>The short version.</strong> We collect what we need to run {N}: your account details, what you write and do here, and basic technical data. We do not sell your data or share it for advertising. You can export your content and delete your account yourself.
    </>}>
      <h2>1. Who is responsible</h2>
      <p>{N} is operated by <P>{LEGAL_ENTITY.name}</P> (&quot;{S}&quot;, &quot;we&quot;). Contact for privacy questions and requests: <P>{LEGAL_ENTITY.privacyEmail}</P>.</p>

      <h2>2. What we collect</h2>
      <h3>You give us</h3>
      <ul>
        <li><strong>Account:</strong> your email address; your name and profile picture if you sign in with Google or Discord; the username, display name, bio, links, avatar and banner you choose.</li>
        <li><strong>Date of birth:</strong> asked once, to apply the minimum age of {MIN_AGE} and to keep Mature content to adults. It is never shown to anyone.</li>
        <li><strong>Your content:</strong> drafts, published prompts, covers, comments, reports and feedback you send.</li>
        <li><strong>Your activity:</strong> likes, follows, &quot;notify me&quot; requests, votes, and the invitation code you joined with.</li>
        <li><strong>Agreements:</strong> which version of the Terms and this policy you accepted, and when.</li>
        <li><strong>Waitlist:</strong> the email address you leave if you ask to be invited.</li>
      </ul>
      <h3>Collected automatically</h3>
      <ul>
        <li><strong>Technical data:</strong> IP address, browser and device type, pages requested and the time, used for security, rate limiting and fixing errors.</li>
        <li><strong>View counting:</strong> a random identifier stored in a cookie so one person&apos;s visits to a prompt are counted once a day.</li>
        <li><strong>Product analytics:</strong> events such as signing up, publishing, liking, commenting, sharing and clicking &quot;notify me&quot;, so we can see what is used and how many people return. These are recorded by our own servers and sent to our analytics provider with an internal account number only: never your email address, name, username, date of birth or IP address, and never the text of anything you write. Visits made while signed out are counted with an identifier that changes every day and cannot be traced back to you. Analytics sets no cookies and stores nothing in your browser, and if your browser sends &quot;Do Not Track&quot; or Global Privacy Control you are not counted at all. <P>[Analytics provider to be named before launch]</P></li>
      </ul>
      <h3>Text sent to our AI provider</h3>
      <p>When you publish a prompt it is checked automatically, and when you use &quot;Help me expand this&quot; the passage and your draft are sent to our AI provider (Anthropic) to produce a suggestion or a moderation decision. We do not send your email address or account details with it.</p>

      <h2>3. What we use it for</h2>
      <ul>
        <li>to run the Service: sign you in, show your content, send notifications you have asked for;</li>
        <li>to keep it safe: moderation, preventing spam, fake accounts and vote manipulation;</li>
        <li>to understand and improve it: aggregate usage and retention figures, error reports;</li>
        <li>to contact you about your account, invitations and important changes;</li>
        <li>to decide which prompts to develop into simulations, using likes and &quot;notify me&quot; counts.</li>
      </ul>
      <p><strong>We do not sell your personal data, and we do not share it with anyone for their advertising.</strong></p>

      <h2>4. What is public</h2>
      <p>Your username, display name, profile, published prompts, comments, and the counts of your followers and likes are public. Your email address, date of birth, drafts, and the list of prompts you asked to be notified about are not.</p>

      <h2>5. Who we share it with</h2>
      <p>Only companies that process data for us, under contract and only to provide their service to us: hosting and database, file storage, email delivery, error monitoring, product analytics, bot protection, and our AI provider. <P>[Named list of processors to be completed before launch]</P> We may also disclose information when the law requires it, or to protect people&apos;s safety or our rights.</p>

      <h2>6. Cookies</h2>
      <p>We use cookies that the Service needs to work: to keep you signed in, to remember that you confirmed your age, to protect forms, and to count views fairly. Our analytics uses no cookies. <P>[If the chosen bot-protection tool sets non-essential cookies, a consent notice will be shown where the law requires one. To be confirmed before launch.]</P></p>

      <h2>7. How long we keep it</h2>
      <ul>
        <li>Account data and content: until you delete it or your account.</li>
        <li>Deleted accounts: hidden immediately and erased after a 14-day grace period in case you change your mind. Erasing removes your account details, profile, published prompts, drafts, comments, likes and follows. Remixes other people published stay, marked as remixed from a deleted prompt, with no link to you.</li>
        <li>A single prompt you delete: removed from the site at once. Our stored copy is erased when your account is. <P>[Whether to erase these sooner is a question for legal review]</P></li>
        <li>Published prompts already developed into a simulation: handled as set out in the <Link href="/terms">Terms</Link>, section 4.5.</li>
        <li>Security and moderation records (including the audit log of moderation actions and copyright notices): kept as long as needed to protect the Service and meet legal duties.</li>
        <li>Backups: overwritten on a rolling schedule. <P>[Retention period to be set with the hosting set-up]</P></li>
      </ul>

      <h2>8. Your choices and rights</h2>
      <ul>
        <li><strong>See and export:</strong> Settings, then &quot;Download my data&quot;, gives you one file with your account details, profile, prompts, drafts, comments, likes and follows.</li>
        <li><strong>Correct:</strong> edit your profile in Settings. Published prompts cannot be edited, only deleted.</li>
        <li><strong>Delete your account:</strong> Settings, then &quot;Delete my account&quot;. Your profile and content are hidden at once and erased after 14 days.</li>
        <li><strong>Emails:</strong> choose which notification emails you receive in Settings, or use the unsubscribe link in any of them.</li>
        <li>Depending on where you live (for example the EEA, UK or California) you may have further rights, including to object to or restrict certain processing and to complain to a regulator. Write to <P>{LEGAL_ENTITY.privacyEmail}</P>.</li>
      </ul>

      <h2>9. Children</h2>
      <p>The Service is not for anyone under {MIN_AGE}. If a date of birth shows that someone is under {MIN_AGE}, the account is not created or is removed. If you believe a child has given us personal data, contact us and we will delete it.</p>

      <h2>10. Where data is processed</h2>
      <p><P>[Hosting region and international-transfer safeguards to be completed before launch]</P></p>

      <h2>11. Changes</h2>
      <p>If we change this policy in a way that matters, we will publish a new version and ask you to accept it the next time you sign in.</p>
    </LegalPage>
  );
}
