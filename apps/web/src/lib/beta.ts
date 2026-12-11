import { env } from "@apollo/config";

/** Holds an invite code from an invite link until the welcome step uses it. */
export const INVITE_COOKIE = "apollo_invite";

/** The link to send someone with their code. */
export const inviteLink = (code: string): string => `${env().APP_URL.replace(/\/$/, "")}/invite/${code}`;
