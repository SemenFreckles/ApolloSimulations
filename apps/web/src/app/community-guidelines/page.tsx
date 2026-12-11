// DRAFT — must be reviewed by a lawyer before public launch.
// The blocked categories here mirror BLOCK_CATEGORIES in lib/moderate.ts: change them together.
import Link from "next/link";
import { BRAND, COPYRIGHT_STRIKES, MATURE_AGE } from "@apollo/config";
import { LegalPage, metaFor } from "@/components/Legal";

export const metadata = metaFor("community-guidelines");

export default function Guidelines() {
  const S = BRAND.short;
  return (
    <LegalPage doc="community-guidelines" intro={<>
      {BRAND.name} is for original worlds: places and moments you imagined, or real history written honestly. These are the rules for what can be published and how to treat each other. They are part of the <Link href="/terms">Terms of Service</Link>.
    </>}>
      <h2>What belongs here</h2>
      <ul>
        <li><strong>Original worlds</strong> of any genre: science fiction, fantasy, horror, mystery, quiet everyday places.</li>
        <li><strong>Real historical settings</strong>: any era, any place, written with care for what was true.</li>
        <li><strong>Remixes</strong> of prompts published here, made with the Remix button so the original is credited.</li>
      </ul>

      <h2 id="copyrighted-worlds">Original worlds only: no existing franchises</h2>
      <p>Prompts based on existing copyrighted or trademarked franchises are <strong>not allowed</strong>. That means no prompts set in, or built from the characters, places or stories of, someone else&apos;s books, films, shows, games or comics, for example Star Wars, Harry Potter, Marvel, The Lord of the Rings, Pokémon or Game of Thrones. Renaming the characters or calling it a homage does not change this.</p>
      <ul>
        <li><strong>Allowed:</strong> your own space opera, your own school of magic, your own superheroes. Genres, tropes and real history belong to everyone.</li>
        <li><strong>Allowed:</strong> works that are in the public domain, such as ancient myths or Shakespeare, written in your own words.</li>
        <li><strong>Not allowed:</strong> &quot;Hogwarts, first year&quot;, &quot;a cantina on Tatooine&quot;, &quot;Avengers Tower on a quiet day&quot;.</li>
      </ul>
      <p>Why so strict: published prompts may be developed into simulations, and we can only build worlds that their creators truly own. Prompts that look franchise-based are held for review before they go public. Rights holders can use the <Link href="/copyright">copyright page</Link>.</p>

      <h2>Never allowed</h2>
      <ul>
        <li><strong>Sexual content involving minors</strong>, or sexualised depictions of anyone who is or appears to be under 18.</li>
        <li><strong>Targeting real private individuals</strong>: prompts built around a real person who is not a public figure, or anyone&apos;s private information.</li>
        <li><strong>Sexual or demeaning content about real people</strong>, public figures included.</li>
        <li><strong>Instructions for real-world harm</strong>: weapons, dangerous substances, attacks, self-harm.</li>
        <li><strong>Hate</strong>: content that promotes hatred of or dehumanises people for who they are, or presents atrocity as admirable.</li>
        <li>Spam, scams, malware links, impersonation, and anything illegal.</li>
      </ul>

      <h2>History can be dark</h2>
      <p>Slavery, war, executions, persecution and plague are part of real eras, and an honest prompt may depict them. That is allowed when the prompt treats them as part of the world and does not glorify them or invite the visitor to enjoy cruelty, and when it carries the right rating. The same goes for horror, crime and dystopian fiction.</p>

      <h2>Ratings</h2>
      <ul>
        <li><strong>Everyone:</strong> nothing a general audience of any age would be troubled by.</li>
        <li><strong>Teen:</strong> violence, peril or dark themes that are present but not graphic; honest mention of historical cruelty.</li>
        <li><strong>Mature:</strong> graphic violence, explicit sexual content between adults, heavy drug use, sustained disturbing material. Shown only to signed-in people aged {MATURE_AGE} or over.</li>
      </ul>
      <p>Choose the lowest rating that honestly fits. A rating cannot be changed after publishing, and a prompt that is rated too low will not be published.</p>

      <h2>How to treat each other</h2>
      <ul>
        <li>Criticise the world, not the person. No harassment, threats or slurs.</li>
        <li>Do not manipulate likes, comments, votes or charts, and do not run extra accounts to do so.</li>
        <li>Do not copy someone&apos;s prompt and publish it as yours. Use Remix, and change it enough to make it your own.</li>
      </ul>

      <h2>What happens when rules are broken</h2>
      <p>Every prompt is checked automatically before it is published; some are held for a person to review. Anyone can report a prompt, comment or profile. Moderators can remove content and ban accounts, and every moderation action is logged. <strong>Removal hides content. Nobody at {S} can edit what you wrote.</strong> Accounts with {COPYRIGHT_STRIKES} upheld copyright notices are closed.</p>
    </LegalPage>
  );
}
