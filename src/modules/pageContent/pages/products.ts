import { z } from "zod";
import { PageContentDefinition, list, required, section, text } from "../pageContent.types";
import { productPageImage } from "../../products/productImages";

const count = z.coerce.number().int().min(1).max(60);
const DEFAULT_USAGE_GUIDE_IMAGE = "/product-v2/guide-combined.webp";

/**
 * Products — website "/products" (vds_frontend/src/app/products, components/products/*).
 * These are the page's own texts; the products and categories themselves live in
 * modules/products (/api/cms/products, /api/website/products).
 */
export const productsPage: PageContentDefinition = {
  key: "products",
  title: "Products",
  path: "/products",

  resolveSections(sections) {
    const productPage = sections.productPage as Record<string, unknown> | undefined;
    if (!productPage) return sections;

    const image = typeof productPage.guideImage === "string" ? productPage.guideImage.trim() : "";
    // Existing CMS records may still refer to the old, separate portrait.
    if (image && image.replace(/^\//, "") !== "product-v2/guide-woman.png") return sections;
    return { ...sections, productPage: { ...productPage, guideImage: DEFAULT_USAGE_GUIDE_IMAGE } };
  },

  sections: {
    hero: section({
      breadcrumbHomeLabel: text(60),
      breadcrumbHomeHref: text(300),
      breadcrumbCurrentLabel: text(80),
      titleLine1: text(120),
      titleHighlight: text(120),
      description: text(500),
      buttonLabel: text(60),
      buttonLink: text(300),
      image: text(1000),
      imageAlt: text(300),
    }),
    categoryFilter: section({
      allLabel: text(60),
      searchPlaceholder: text(120),
      note: text(300),
    }),
    catalog: section({
      heading: text(200),
      description: text(500),
      viewDetailsLabel: text(60),
      loadMoreLabel: text(60),
      initialCount: count,
      loadMoreStep: count,
      emptyMessage: text(200),
      footnote: text(300),
    }),
    productDetails: section({
      imageNote: text(120),
      productTypeLabel: text(60),
      packOptionsLabel: text(60),
      availabilityLabel: text(60),
      productInfoLabel: text(60),
      directionsLabel: text(60),
      enquireButtonLabel: text(60),
      contactButtonLabel: text(60),
      contactLink: text(300),
      disclaimer: text(400),
    }),
    // Every product's own page (/products/<slug>): the texts that are the same for all products
    productPage: section({
      featureBullets: text(600),
      deliveryTitle: text(80),
      deliveryDescription: text(200),
      deliveryPlaceholder: text(60),
      deliveryButtonLabel: text(30),
      deliveryMessage: text(200),
      whyChooseTitle: text(80),
      whyChooseBullets: text(800),
      guidanceTitle: text(80),
      guidanceDescription: text(200),
      guidanceButtonLabel: text(60),
      trustTitle: text(80),
      trustBullets: text(600),
      phone: text(40),
      email: text(120),
      noReviewsText: text(200),
      reviewsDescription: text(300),
      guideHeading: text(120),
      guideImage: text(1000),
      exploreTitle: text(80),
      exploreHighlight: text(80),
      exploreDescription: text(200),
    }),
    guidance: section({
      headingLine1: text(120),
      headingHighlight: text(120),
      description: text(500),
      image: text(1000),
      imageAlt: text(300),
      badgeTitle: text(120),
      badgeSubtitle: text(200),
      // The website currently shows the three points as one illustration
      pointsImage: text(1000),
      pointsImageAlt: text(300),
      items: list({ iconImage: text(1000), title: required(120, "Every point needs a title."), description: text(300) }, 8),
    }),
    enquiryForm: section({
      heading: text(200),
      description: text(500),
      nameLabel: text(60),
      namePlaceholder: text(80),
      mobileLabel: text(60),
      mobilePlaceholder: text(80),
      productLabel: text(60),
      productPlaceholder: text(120),
      messageLabel: text(60),
      messagePlaceholder: text(160),
      buttonLabel: text(60),
      contactLabel: text(60),
      contactLink: text(300),
      successTitle: text(120),
      successMessage: text(400),
      // "Enquiry type" options of the product modal's enquiry form
      items: list(
        {
          label: required(120, "Every enquiry type needs a name."),
          value: required(120, "Every enquiry type needs a value."),
        },
        20,
      ),
    }),
    faq: section({
      eyebrow: text(120),
      headingLine1: text(120),
      headingLine2: text(120),
      items: list(
        { question: required(300, "Every FAQ needs a question."), answer: required(3000, "Every FAQ needs an answer.") },
        40,
      ),
    }),
    cta: section({
      heading: text(200),
      subtitle: text(400),
      buttonLabel: text(60),
      buttonLink: text(300),
    }),
  },

  defaults: {
    hero: {
      isActive: true,
      breadcrumbHomeLabel: "Home",
      breadcrumbHomeHref: "/home",
      breadcrumbCurrentLabel: "Products",
      titleLine1: "Ayurveda for your",
      titleHighlight: "everyday care.",
      description: "Explore Ayurvedic preparations, therapy oils and wellness essentials. Ask our team about product details and availability.",
      buttonLabel: "Explore the Catalogue",
      buttonLink: "#catalogue",
      image: productPageImage("13_product_page_hero.webp"),
      imageAlt: "Ayurveda for your everyday care - Vaidhyashala product collection",
    },
    categoryFilter: {
      isActive: true,
      allLabel: "All Products",
      searchPlaceholder: "Search products or categories",
      note: "Illustrative catalogue — product names, packs and availability to be confirmed.",
    },
    catalog: {
      isActive: true,
      heading: "Explore our product range.",
      description: "A curated selection of Ayurvedic preparations, therapy oils and wellness essentials to complement your health journey.",
      viewDetailsLabel: "View Details",
      loadMoreLabel: "Load More Products",
      initialCount: 12,
      loadMoreStep: 4,
      emptyMessage: "No products found matching your criteria.",
      footnote: "Product selection and suitability depend on individual needs and doctor guidance.",
    },
    productDetails: {
      isActive: true,
      imageNote: "Illustrative product image",
      productTypeLabel: "Product type",
      packOptionsLabel: "Pack options",
      availabilityLabel: "Availability",
      productInfoLabel: "Product information",
      directionsLabel: "Directions & precautions",
      enquireButtonLabel: "Enquire About This Product",
      contactButtonLabel: "Contact the Clinic",
      contactLink: "/contact",
      disclaimer: "This catalogue provides product information. Our team will help with availability and enquiries.",
    },
    productPage: {
      isActive: true,
      featureBullets: "Fast Delivery | (2–5 Days)\nSecure | Packaging\nMultiple | Payment Options\nEasy | Returns*",
      deliveryTitle: "Check Delivery",
      deliveryDescription: "Enter your PIN code to check delivery availability in your area.",
      deliveryPlaceholder: "Enter PIN Code",
      deliveryButtonLabel: "Check",
      deliveryMessage: "Thanks! Our team will confirm delivery to {pin} with your order.",
      whyChooseTitle: "Why Choose Vaidhyashala?",
      whyChooseBullets: "Authentic Ayurvedic Formulation\nHigh-Quality, Natural Ingredients\nSafe for Daily Use\nTrusted for Long-Term Wellness",
      guidanceTitle: "Need Guidance?",
      guidanceDescription: "Consult our Ayurvedic Experts for personalized advice.",
      guidanceButtonLabel: "Book a Consultation",
      trustTitle: "Your Trust, Our Commitment",
      trustBullets: "Genuine Ayurvedic Products\nClinic-Backed Quality & Safety\nDedicated Customer Support",
      phone: "+91 98119 79147",
      email: "care@vaidhyashala.com",
      noReviewsText: "No reviews yet.",
      reviewsDescription: "Bought this product? Share your experience with our team at",
      guideHeading: "Product Specifications & Usage Guide",
      guideImage: DEFAULT_USAGE_GUIDE_IMAGE,
      exploreTitle: "Explore More",
      exploreHighlight: "Ayurvedic Essentials",
      exploreDescription: "Discover wellness products that complement your healing journey.",
    },
    guidance: {
      isActive: true,
      headingLine1: "Choose with the right",
      headingHighlight: "guidance.",
      description: "Our team can help with product information, availability and appropriate consultation.",
      image: productPageImage("14_product_guidance_consultation.webp"),
      imageAlt: "Doctor consultation for Ayurvedic medicine",
      badgeTitle: "Ayurvedic Consultation",
      badgeSubtitle: "Qualified Ayurvedic Doctors & Practitioners",
      pointsImage: productPageImage("pr1.webp"),
      pointsImageAlt: "Product information, Pack & availability, Doctor guidance",
      items: [
        { iconImage: "", title: "Product information", description: "Learn about product details and uses." },
        { iconImage: "", title: "Pack & availability", description: "Check available packs and current stock." },
        { iconImage: "", title: "Doctor guidance", description: "Get personalised advice where needed." },
      ],
    },
    enquiryForm: {
      isActive: true,
      heading: "Enquire about a product.",
      description: "Share your details and our team will get back to you with information about the product, packs and availability.",
      nameLabel: "Your name *",
      namePlaceholder: "Enter your name",
      mobileLabel: "Mobile number *",
      mobilePlaceholder: "Enter your mobile number",
      productLabel: "Product of interest *",
      productPlaceholder: "e.g. Ayurvedic Tablets, Hair Care Oil",
      messageLabel: "Message (optional)",
      messagePlaceholder: "Tell us what you would like to know...",
      buttonLabel: "Send Product Enquiry",
      contactLabel: "Contact the Clinic",
      contactLink: "/contact",
      successTitle: "Thank you for your enquiry.",
      successMessage: "Our team will contact you shortly with product information and availability.",
      items: [
        { label: "Availability and stock", value: "Availability and stock" },
        { label: "Pack options and pricing", value: "Pack options and pricing" },
        { label: "Usage and dosage guidance", value: "Usage and dosage guidance" },
        { label: "Doctor consultation enquiry", value: "Doctor consultation enquiry" },
        { label: "Other product query", value: "Other product query" },
      ],
    },
    faq: {
      isActive: true,
      eyebrow: "FAQs",
      headingLine1: "Common questions",
      headingLine2: "about our products.",
      items: [
        {
          question: "Are all products available at the clinic?",
          answer: "Contact our team to confirm the current product range and availability.",
        },
        {
          question: "How can I get product information?",
          answer: "Our Ayurvedic doctors and clinic staff can provide detailed formulation information, usage, and dosage guidance.",
        },
        {
          question: "Do I need advice before using Ayurvedic medicines?",
          answer: "Yes, we always recommend consulting an Ayurvedic physician before beginning any classical medicines or treatments.",
        },
      ],
    },
    cta: {
      isActive: true,
      heading: "Looking for a specific product?",
      subtitle: "Ask our team for information on availability and suitability.",
      buttonLabel: "Ask Our Team",
      buttonLink: "/contact",
    },
  },

  seoDefaults: {
    metaTitle: "Ayurvedic Products | Vaidhyashala Ayurvedic Clinic & Panchakarma Centre",
    metaDescription:
      "Explore Ayurvedic preparations, therapy oils, herbal powders, personal care and wellness essentials at Vaidhyashala. Ask our team about product details and availability.",
    metaKeywords: "Ayurvedic products, Ayurvedic medicines, therapy oils, herbal powders, herbal tea, Vaidhyashala",
    canonicalUrl: "/products",
    ogTitle: "Vaidhyashala Products — Ayurveda for your everyday care",
    ogDescription: "Ayurvedic preparations, therapy oils and wellness essentials.",
    ogImage: productPageImage("13_product_page_hero.webp"),
    h1Tag: "Ayurveda for your everyday care.",
    breadcrumbName: "Products",
    robotsIndex: true,
    robotsFollow: true,
    schemaMarkup: "",
  },
};
