import mongoose, { Document, Schema } from "mongoose";

/**
 * One slide of the Home page hero (Admin → Home Banners). The website shows every banner that is
 * switched on and inside its schedule (startAt ≤ now < endAt; an empty date means no limit),
 * in `order`. The hero's own switch and slide timing stay in Home2Page.sections.hero.
 */
export interface IHomeBanner extends Document {
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  titleHighlight: string;
  subtitle: string;
  primaryButtonLabel: string;
  /** Empty or "#consultation" opens the consultation form instead of a page */
  primaryButtonLink: string;
  secondaryButtonLabel: string;
  secondaryButtonLink: string;
  image: string;
  /** Optional picture for phones; the main image is used when empty */
  mobileImage: string;
  imageAlt: string;
  isActive: boolean;
  startAt: Date | null;
  endAt: Date | null;
  order: number;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const str = { type: String, trim: true, default: "" };

const homeBannerSchema = new Schema<IHomeBanner>(
  {
    eyebrow: str,
    titleLine1: str,
    titleLine2: str,
    titleHighlight: str,
    subtitle: str,
    primaryButtonLabel: str,
    primaryButtonLink: str,
    secondaryButtonLabel: str,
    secondaryButtonLink: str,
    image: str,
    mobileImage: str,
    imageAlt: str,
    isActive: { type: Boolean, default: true, index: true },
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    order: { type: Number, default: 0 },
    updatedBy: { type: String, trim: true },
  },
  { timestamps: true }
);

export const HomeBanner = mongoose.model<IHomeBanner>("HomeBanner", homeBannerSchema);
