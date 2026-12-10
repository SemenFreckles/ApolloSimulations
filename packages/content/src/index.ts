import type { Content, District, Note, NpcProfile } from "@apollo/sim-core";
import forum from "../districts/forum.json";
import forumNotes from "../notes/forum.json";
import philo from "../npcs/philo.json";
import vibia from "../npcs/vibia.json";
import menekrates from "../npcs/menekrates.json";
import rufus from "../npcs/rufus.json";
import fausta from "../npcs/fausta.json";
import { news } from "./news";

export { news } from "./news";
export { WORLD_DIGEST } from "./digest";

export const districts = [forum] as unknown as District[];
export const npcs = [philo, vibia, menekrates, rufus, fausta] as unknown as NpcProfile[];
export const notes = forumNotes as Note[];

export const content: Content = { districts, npcs, notes, news };

export const noteById = (id: string | undefined) => notes.find((n) => n.id === id);
