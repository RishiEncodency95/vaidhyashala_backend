import { defaultProducts } from "./products.defaults";

/**
 * A product's name or slug reduced for matching: lower case, without the brand word, the "amp" an "&" leaves in a slug,
 * spaces and punctuation. "Vaidyashala Noni Juice", "noni-juice" and "vaidyashala-noni-juice" give the same key.
 * The website matches its built-in products the same way (frontend src/lib/builtinProducts.ts: productKey).
 */
export const productKey = (text = ""): string =>
  text
    .toLowerCase()
    .replace(/&amp;|&/g, " ")
    .replace(/\b(vaidh?yashala|amp)\b/g, " ")
    .replace(/[^a-z0-9]/g, "");

/** Both keys of a product (slug and name), empty ones left out */
export const keysOf = (p: { slug?: string; title?: string }): string[] =>
  [productKey(p.slug), productKey(p.title)].filter(Boolean);

/** The website catalogue's copy of a product, matched by slug or name */
export const defaultProductFor = (p: { slug?: string; title?: string }) => {
  const keys = new Set(keysOf(p));
  return defaultProducts.find((d) => keysOf(d).some((k) => keys.has(k)));
};
