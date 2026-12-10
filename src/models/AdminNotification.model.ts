import mongoose, { Schema, type Types } from "mongoose";
export const ADMIN_NOTIFICATION_TYPES = [
  "ENQUIRY",
  "MEDIA_ENQUIRY",
  "SERVICE_ENQUIRY",
  "PRE_BOOKING",
  "DONATION",
  "DONATION_CHECK",
  "CAREER",
  "VOLUNTEER",
  "CALLBACK",
  "FEEDBACK",
  "SYSTEM",
] as const;
export type AdminNotificationType = (typeof ADMIN_NOTIFICATION_TYPES)[number];

export interface IAdminNotification {
  _id: Types.ObjectId;
  type: AdminNotificationType;
  title: string;
  message: string;
  /** the admin page it opens */
  link?: string;
  /** who it is for ("Clinic Care Team") */
  team?: string;
  /** needs someone to act (not only to read) */
  actionRequired: boolean;
  isRead: boolean;
  createdAt: Date;
}

const adminNotificationSchema = new Schema<IAdminNotification>(
  {
    type: { type: String, enum: ADMIN_NOTIFICATION_TYPES, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, default: "", trim: true, maxlength: 600 },
    link: { type: String, trim: true, maxlength: 300 },
    team: { type: String, trim: true, maxlength: 80 },
    actionRequired: { type: Boolean, default: false },
    isRead: { type: Boolean, default: false, index: true },
    createdAt: { type: Date, default: () => new Date(), index: { expires: 90 * 24 * 60 * 60 } },
  },
  { versionKey: false },
);

export const AdminNotification = mongoose.model<IAdminNotification>("AdminNotification", adminNotificationSchema);
