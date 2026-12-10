import { AdminNotification, type AdminNotificationType } from "../models/AdminNotification.model";
import { logger } from "./logger";
export async function notifyAdmins(input: {
  type: AdminNotificationType;
  title: string;
  message?: string;
  link?: string;
  team?: string;
  actionRequired?: boolean;
}): Promise<void> {
  try {
    await AdminNotification.create({
      type: input.type,
      title: input.title.slice(0, 200),
      message: (input.message ?? "").replace(/\s+/g, " ").trim().slice(0, 600),
      link: input.link,
      team: input.team,
      actionRequired: Boolean(input.actionRequired),
    });
  } catch (err) {
    logger.warn(`Admin notification not saved (${input.type}): ${(err as Error).message}`);
  }
}
