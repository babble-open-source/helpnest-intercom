// ---------------------------------------------------------------------------
// Intercom API types
// ---------------------------------------------------------------------------

export interface IntercomArticle {
  id: string;
  title: string;
  /** Raw HTML body from Intercom */
  body: string;
  description: string | null;
  state: "published" | "draft";
  /** Parent collection/section id */
  parent_id: number | null;
  parent_type: "collection" | "section" | null;
  author: {
    name: string;
    email: string;
  };
  created_at: number; // Unix timestamp
  updated_at: number; // Unix timestamp
}

export interface IntercomCollection {
  id: string;
  name: string;
  description: string | null;
  /** null for top-level collections */
  parent_id: string | null;
}

export interface IntercomPagesMetadata {
  total_pages: number;
  next: string | null;
}

export interface IntercomListResponse<T> {
  data: T[];
  pages: IntercomPagesMetadata;
}

// ---------------------------------------------------------------------------
// HelpNest API types
// ---------------------------------------------------------------------------

export interface HelpNestCollection {
  id: string;
  name: string;
  description: string | null;
  slug: string;
  parentId?: string;
}

export interface HelpNestArticle {
  id: string;
  title: string;
  /** Markdown content */
  content: string;
  excerpt: string | null;
  slug: string;
  status: "published" | "draft";
  collectionId: string;
}

// ---------------------------------------------------------------------------
// Migration result
// ---------------------------------------------------------------------------

export interface MigrationResult {
  articles: {
    success: number;
    failed: number;
    skipped: number;
  };
  collections: {
    success: number;
    failed: number;
  };
}
