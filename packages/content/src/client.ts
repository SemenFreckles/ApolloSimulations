// What a renderer may load: places and evidence notes. NPC profiles stay on the server,
// because they contain secrets and opinions a player should only learn by talking.
import type { District, Note } from "@apollo/sim-core";
import forum from "../districts/forum.json";
import forumNotes from "../notes/forum.json";

export const districts = [forum] as unknown as District[];
export const notes = forumNotes as Note[];
export const noteById = (id: string | undefined) => notes.find((n) => n.id === id);
