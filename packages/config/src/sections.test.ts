import { describe, expect, it } from "vitest";
import { SIM_SECTIONS, SIM_TEMPLATES, composeSections, emptySections, leftoverNotes, readSections, splitSections } from "./sections";

describe("guided sections", () => {
  it("has the eight sections of the builder, in order", () => {
    expect(SIM_SECTIONS.map((s) => s.title)).toEqual(["The Moment", "The Place", "Daily Life", "Sensory Details", "Characters", "Rules of the World", "Public vs Private Experience", "Safety & Comfort"]);
  });
  it("composes markdown with one heading per filled section and splits it back unchanged", () => {
    const s = { ...emptySections(), moment: "July 1985.", senses: "Wet heat.\n\n- salt\n- neon", safety: "Nothing graphic." };
    const body = composeSections(s);
    expect(body).toBe("## The Moment\nJuly 1985.\n\n## Sensory Details\nWet heat.\n\n- salt\n- neon\n\n## Safety & Comfort\nNothing graphic.");
    expect(splitSections(body)).toEqual(s);
  });
  it("loses no words when freeform text has other headings or none", () => {
    const s = splitSections("Intro line.\n\n# A title\n\n## The place\nA cellar.\n\n### Nearby\nA river.\n\n## Rules of the world\nNo magic.");
    expect(s.moment).toBe("Intro line.\n\n# A title");
    expect(s.place).toBe("A cellar.\n\n### Nearby\nA river.");
    expect(s.rules).toBe("No magic.");
  });
  it("reads stored sections defensively", () => {
    expect(readSections(null)).toBeNull();
    expect(readSections("x")).toBeNull();
    expect(readSections({ moment: "a", bogus: "b", place: 5 })).toEqual({ ...emptySections(), moment: "a" });
  });
});

describe("starter templates", () => {
  it("offers Historical Era, Futuristic City, Party/Event, Fantasy Realm and Blank", () => {
    expect(SIM_TEMPLATES.map((t) => t.label)).toEqual(["Historical Era", "Futuristic City", "Party / Event", "Fantasy Realm", "Blank"]);
  });
  it("every non-blank template fills all eight sections with notes that must be replaced", () => {
    for (const t of SIM_TEMPLATES.filter((x) => x.id !== "blank")) {
      const s = readSections(t.sections)!;
      for (const sec of SIM_SECTIONS) expect(s[sec.id].length, `${t.id}.${sec.id}`).toBeGreaterThan(40);
      expect(leftoverNotes(composeSections(s)).length).toBeGreaterThan(8);
    }
  });
  it("does not mistake links or short brackets for leftover notes", () => {
    expect(leftoverNotes("See [the archive](https://example.org) and item [1].")).toEqual([]);
    expect(leftoverNotes("It is [Name the year].")).toEqual(["[Name the year]"]);
  });
});
