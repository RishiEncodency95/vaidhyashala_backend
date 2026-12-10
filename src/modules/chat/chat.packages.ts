import { PACKAGE_OFFER_MARKER, type PackageStep } from "./chat.prompt";

export { PACKAGE_OFFER_MARKER };

/*
 * Vaidhyashala sends its Sewa packages' details on WhatsApp. Vaidhyashala has no packages to send, so this keeps the
 * same hooks (the chat controller and the call tools call them) but never offers or sends anything.
 */

export const PACKAGES_OTP_PROFILE = "CHAT_PACKAGES";
export type PackageChannel = "chat" | "call" | "phone";

export type PackageState = {
  status?: "offered" | "number" | "detail_number" | "otp" | "sent";
  channel?: PackageChannel;
  phone?: string;
  pendingDetail?: string;
  offeredAt?: Date;
  otpSentAt?: Date;
  otpSends?: number;
  otpAttempts?: number;
  sentAt?: Date;
  sentTo?: string;
};

export const PACKAGE_WINDOW_MS = 20 * 60 * 1000;

export const asksForPackagesOnWhatsApp = (_message: string, _contextText = ""): boolean => false;
export const asksForDetailsWhatsApp = (_message: string, _herLastSaid = ""): boolean => false;

export const packageStep = async (_o: {
  sessionId: string;
  channel: PackageChannel;
  phone?: string;
  code?: string;
  resend?: boolean;
  direct?: boolean;
  customText?: string;
}): Promise<PackageStep> => ({ event: "send_failed" });

export const notePackageOffer = async (_sessionId: string): Promise<void> => undefined;

export const typedPackageTurn = async (_sessionId: string, _state: PackageState | undefined, _message: string, _phone?: string): Promise<PackageStep | undefined> => undefined;
