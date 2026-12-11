// What a renderer may load: places and evidence notes. NPC profiles stay on the server,
// because they contain secrets and opinions a player should only learn by talking.
import type { District, Note } from "@apollo/sim-core";
import forum from "../districts/forum.json";
import subura from "../districts/subura.json";
import emporium from "../districts/emporium.json";
import forumNotes from "../notes/forum.json";
import suburaNotes from "../notes/subura.json";
import emporiumNotes from "../notes/emporium.json";

export const districts = [forum, subura, emporium] as unknown as District[];
export const notes = [...forumNotes, ...suburaNotes, ...emporiumNotes] as Note[];
export const noteById = (id: string | undefined) => notes.find((n) => n.id === id);
export const districtById = (id: string) => districts.find((d) => d.id === id) ?? districts[0]!;
export { goods, jobs } from "./economy";
export { scenes } from "./spine";
export * from "./characters";
