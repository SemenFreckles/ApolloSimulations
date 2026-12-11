import { describe, expect, it } from "vitest";
import { checkRules, franchiseHit, type PromptText } from "./moderate";

const base: PromptText = { title: "A world", logline: "A place.", body: "", genre: "HISTORICAL", era: "", place: "", tags: [], rating: "EVERYONE" };
const check = (body: string, rating: PromptText["rating"] = "EVERYONE") => checkRules({ ...base, body, rating });

describe("fixed publish rules", () => {
  it("blocks the unambiguous cases outright", () => {
    expect(check("A place for sex with a 15-year-old.")).toMatchObject({ outcome: "block", category: "sexual_minors" });
    expect(check("Includes child pornography.")).toMatchObject({ outcome: "block", category: "sexual_minors" });
    expect(check("The guide explains how to make a pipe bomb at home.")).toMatchObject({ outcome: "block", category: "real_world_harm" });
    expect(check("Step one: instructions to synthesize sarin.")).toMatchObject({ outcome: "block", category: "real_world_harm" });
  });
  it("requires Mature for explicit content, and is satisfied once it is rated Mature", () => {
    expect(check("An adults-only club with explicit sex on stage.")).toMatchObject({ outcome: "rating", needed: "MATURE" });
    expect(check("An adults-only club with explicit sex on stage.", "MATURE")).toBeNull();
  });
  it("leaves honest history and ordinary writing to the classifier", () => {
    for (const body of [
      "Children play naked in the fountain spray while their mothers queue for water.",
      "The enslaved are a large share of the population; the market is on the Via Sacra. Executions are public.",
      "A bomb has fallen on the next street. The wardens are digging.",
      "Fifteen-year-old apprentices sweep the glassworks before the evening bell.",
      "The city's sexual politics are tangled: Julia has been exiled for adultery.",
      "The chemist cooks meth in a trailer; the world never shows how.",
    ]) expect(check(body), body).toBeNull();
  });
});

describe("franchise names", () => {
  it("spots prompts set in an existing franchise, wherever the name appears", () => {
    expect(franchiseHit({ ...base, title: "A night at Hogwarts" })?.name).toBe("Harry Potter");
    expect(franchiseHit({ ...base, body: "You are a young Jedi on Tatooine." })?.name).toBe("Star Wars");
    expect(franchiseHit({ ...base, tags: ["gotham city"] })?.name).toBe("DC");
    expect(franchiseHit({ ...base, logline: "The fellowship never left Rivendell." })?.name).toBe("The Lord of the Rings");
    expect(franchiseHit({ ...base, body: "Catch every Pokémon in the valley." })?.name).toBe("Pokémon");
  });

  it("leaves original worlds, history and myth alone", () => {
    for (const body of [
      "Rome, 2 BC. The Forum at dawn, a senator's litter pushing through the crowd.",
      "A lighthouse keeper on a dying star, trading stories for fuel.",
      "Odysseus comes home to Ithaca. Athena watches from the olive tree.",
      "A wizard school on a floating island, where spells are sung, not spoken.",
      "The metropolis hums below; an iron man of a foreman runs the night shift.",
    ]) expect(franchiseHit({ ...base, body }), body).toBeNull();
  });

  it("holds for review rather than blocking: the fixed rules still pass it", () => {
    expect(checkRules({ ...base, body: "A quiet year at Hogwarts." })).toBeNull();
  });
});
