// DRAFT — must be reviewed by a lawyer before public launch.
// The designated agent's details are placeholders until the agent is registered with the
// U.S. Copyright Office; fill them in LEGAL_ENTITY.dmcaAgent (packages/config/src/legal.ts).
import Link from "next/link";
import { BRAND, COPYRIGHT_STRIKES, LEGAL_ENTITY } from "@apollo/config";
import { DmcaForm } from "@/components/DmcaForm";
import { LegalPage, metaFor } from "@/components/Legal";

export const metadata = metaFor("copyright");
const P = ({ children }: { children: React.ReactNode }) => <span className="placeholder">{children}</span>;

export default function Copyright() {
  const S = BRAND.short, A = LEGAL_ENTITY.dmcaAgent;
  return (
    <LegalPage doc="copyright" intro={<>
      {BRAND.name} is for original worlds. If something here copies your work, tell us with the form below or by writing to our designated agent, and we will act on it.
    </>}>
      <h2>Our policy</h2>
      <ul>
        <li>Members may only publish prompts they wrote or have the rights to.</li>
        <li><strong>Prompts based on existing franchises are not allowed</strong>, whether or not anyone has complained. See the <Link href="/community-guidelines">Community Guidelines</Link>. Prompts that look franchise-based are held for review before they are public.</li>
        <li>We respond to valid notices of claimed infringement under the U.S. Digital Millennium Copyright Act (17 U.S.C. § 512) by removing or disabling access to the material.</li>
      </ul>

      <h2>Sending a takedown notice</h2>
      <p>A notice must include all of the following:</p>
      <ol>
        <li>your name and contact details (email, and a postal address or phone number);</li>
        <li>the copyrighted work you say has been infringed;</li>
        <li>where the material is on our site (the page addresses);</li>
        <li>a statement that you believe in good faith that the use is not authorised by the copyright owner, its agent or the law;</li>
        <li>a statement, under penalty of perjury, that the information in the notice is accurate and that you are the owner or are authorised to act for the owner;</li>
        <li>your physical or electronic signature.</li>
      </ol>
      <p>Knowingly making a false claim can make you liable for damages.</p>

      <h3>Designated agent</h3>
      <p><P>{A.name}</P><br /><P>{A.address}</P><br />Email: <P>{A.email}</P><br />Phone: <P>{A.phone}</P></p>

      <h3>Takedown form</h3>
      <DmcaForm />

      <h2>What happens next</h2>
      <ol>
        <li>We review the notice. If it is complete, we remove the material. Removal hides it; we never edit a member&apos;s prompt.</li>
        <li>We tell the member who posted it and give them a copy of the notice.</li>
        <li>The member may send a counter-notice if they believe the removal was a mistake.</li>
      </ol>

      <h2>Counter-notice</h2>
      <p>If your content was removed and you believe that was a mistake or misidentification, send our designated agent a counter-notice containing: your name, address and phone number; the material that was removed and where it was; a statement under penalty of perjury that you believe in good faith it was removed by mistake or misidentification; your consent to the jurisdiction of the federal court for your district (or, outside the U.S., any district where {S} may be found) and to accept service from the person who sent the notice; and your signature. If we receive a valid counter-notice we may restore the material after 10 to 14 business days unless the complainant tells us they have filed a court action.</p>

      <h2>Repeat infringers</h2>
      <p>Each upheld notice counts as a strike against the account that posted the material. An account with <strong>{COPYRIGHT_STRIKES} strikes</strong> is terminated, and its holder may not open a new one. We may terminate sooner for serious or deliberate infringement.</p>
    </LegalPage>
  );
}
