import { describe, expect, it } from "vitest";
import { checkRules, type PromptText } from "./moderate";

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
