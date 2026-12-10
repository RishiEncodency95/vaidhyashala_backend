import { env } from "../config/env";

/** An error's own message in a reply, outside production only: live, it can show database / server details */
export const devError = (error: unknown): { error?: string } =>
  env.NODE_ENV === "production" ? {} : { error: error instanceof Error ? error.message : String(error) };
