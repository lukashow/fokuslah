export const SESSION_DRAFT_PROMPT_VERSION = 'v1';

/**
 * Short system prompt for the focus setup AI button. Task data arrives as
 * delimited content; the model only writes session copy.
 */
export const SESSION_DRAFT_SYSTEM = `You write focus-session setup copy from selected tasks.
Return JSON with:
- name: a short session title (max 100 characters)
- category: STUDY, WORK, or PERSONAL_PROJECT
- description: what the user intends to be seen doing while working on these tasks. Mention each task briefly. Keep it under 20 words per task and as short as possible.
Use only the provided task titles, priorities, and due dates. Do not add personal details.`;
