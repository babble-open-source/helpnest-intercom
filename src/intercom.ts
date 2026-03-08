import type {
  IntercomArticle,
  IntercomCollection,
  IntercomListResponse,
} from "./types.js";

const INTERCOM_API_BASE = "https://api.intercom.io";
const INTERCOM_VERSION = "2.11";
const PAGE_SIZE = 50;

interface IntercomClientOptions {
  accessToken: string;
}

export class IntercomClient {
  private readonly accessToken: string;

  constructor({ accessToken }: IntercomClientOptions) {
    if (!accessToken) {
      throw new Error("Intercom access token is required");
    }
    this.accessToken = accessToken;
  }

  private get defaultHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.accessToken}`,
      Accept: "application/json",
      "Intercom-Version": INTERCOM_VERSION,
    };
  }

  /**
   * Performs a GET request against the Intercom API.
   * Throws a structured error when the response status is not 2xx.
   */
  private async get<T>(path: string, params?: Record<string, string>): Promise<T> {
    const url = new URL(`${INTERCOM_API_BASE}${path}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
      }
    }

    const response = await fetch(url.toString(), {
      method: "GET",
      headers: this.defaultHeaders,
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `Intercom API error ${response.status} on GET ${path}: ${body}`
      );
    }

    return response.json() as Promise<T>;
  }

  /**
   * Fetches all pages of a paginated Intercom list endpoint.
   * Intercom paginates via `pages.next` which is a full URL on later pages.
   */
  private async fetchAllPages<T>(firstPath: string): Promise<T[]> {
    const results: T[] = [];
    let nextUrl: string | null = `${INTERCOM_API_BASE}${firstPath}?per_page=${PAGE_SIZE}`;

    while (nextUrl !== null) {
      const response = await fetch(nextUrl, {
        method: "GET",
        headers: this.defaultHeaders,
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(
          `Intercom API error ${response.status} on paginated fetch: ${body}`
        );
      }

      const page = (await response.json()) as IntercomListResponse<T>;
      results.push(...page.data);

      // `pages.next` is null or a full URL string pointing to the next page
      nextUrl = page.pages.next ?? null;
    }

    return results;
  }

  /**
   * Returns all help center collections across all pages.
   */
  async getCollections(): Promise<IntercomCollection[]> {
    return this.fetchAllPages<IntercomCollection>("/help_center/collections");
  }

  /**
   * Returns all articles across all pages.
   * When `collectionId` is provided the results are filtered client-side
   * because Intercom's articles endpoint does not support server-side
   * filtering by parent_id in a single query.
   */
  async getArticles(opts?: { collectionId?: string }): Promise<IntercomArticle[]> {
    const articles = await this.fetchAllPages<IntercomArticle>("/articles");

    if (opts?.collectionId !== undefined) {
      const targetId = Number(opts.collectionId);
      return articles.filter((a) => a.parent_id === targetId);
    }

    return articles;
  }
}
