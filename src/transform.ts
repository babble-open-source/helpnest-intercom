import { NodeHtmlMarkdown } from "node-html-markdown";
import type {
  IntercomArticle,
  IntercomCollection,
  HelpNestArticle,
  HelpNestCollection,
} from "./types.js";

// Reuse a single translator instance — construction is not free.
const nhm = new NodeHtmlMarkdown(
  {
    // Preserve img tags as Markdown image syntax; node-html-markdown handles this.
    // Use default options — no special override needed for production use.
  },
  /* customTranslators */ undefined,
  /* customCodeBlockTranslators */ undefined
);

/**
 * Converts an HTML string to Markdown.
 * Returns an empty string for null/undefined/empty input.
 */
export function htmlToMarkdown(html: string): string {
  if (!html || html.trim() === "") {
    return "";
  }
  return nhm.translate(html);
}

/**
 * Converts a human-readable string to a URL-safe slug.
 * Lowercases, replaces non-alphanumeric runs with a single hyphen,
 * and strips leading/trailing hyphens.
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Maps an Intercom collection to a HelpNest collection payload.
 * The `id` field is omitted — HelpNest assigns it on creation.
 */
export function transformCollection(
  ic: IntercomCollection
): Omit<HelpNestCollection, "id"> {
  return {
    name: ic.name,
    description: ic.description ?? null,
    slug: slugify(ic.name),
    // parentId is resolved by the caller using the id-mapping built during migration
    ...(ic.parent_id !== null ? { parentId: undefined } : {}),
  };
}

/**
 * Maps an Intercom article to a HelpNest article payload.
 * `collectionId` must be the HelpNest collection id (already mapped by the caller).
 * The `id` field is omitted — HelpNest assigns it on creation.
 */
export function transformArticle(
  ia: IntercomArticle,
  collectionId: string
): Omit<HelpNestArticle, "id"> {
  return {
    title: ia.title,
    content: htmlToMarkdown(ia.body),
    excerpt: ia.description ?? null,
    slug: slugify(ia.title),
    status: ia.state === "published" ? "published" : "draft",
    collectionId,
  };
}
