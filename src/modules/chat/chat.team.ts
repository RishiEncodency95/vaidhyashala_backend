/**
 * The chatbot knows the clinic's team by name. Vaidhyashala has no editable "Our Team" page yet, so the
 * leadership is listed here: add the doctors / founders (name, role, a short line) and restart the backend.
 */
export type TeamMember = { name: string; role?: string; text?: string };

const LEADERS: TeamMember[] = [];

/** The leadership the chatbot names when asked */
export const teamLeaders = (): TeamMember[] => LEADERS;

/** Kept for the admin's "team saved" hook: nothing to refresh while the list is static */
export const refreshTeam = async () => undefined;

export const startTeamRefresh = () => undefined;
