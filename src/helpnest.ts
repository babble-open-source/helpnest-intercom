import type { HelpNestArticle, HelpNestCollection } from "./types.js";

interface HelpNestClientOptions {
  baseUrl: string;
  apiKey: string;
}

interface ApiErrorBody {
  message?: string;
  error?: string;
}

export class HelpNestClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor({ baseUrl, apiKey }: HelpNestClientOptions) {
    if (!baseUrl) throw new Error("HelpNest base URL is required");
    if (!apiKey) throw new Error("HelpNest API key is required");

    // Strip trailing slash so callers can always prefix with /
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.apiKey = apiKey;
  }

  private get defaultHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
  }

  /**
   * Performs a POST request against the HelpNest API.
   * Throws a structured error when the response status is not 2xx.
   */
  private async post<TBody, TResponse>(
    path: string,
    body: TBody
  ): Promise<TResponse> {
    const url = `${this.baseUrl}${path}`;

    const response = await fetch(url, {
      method: "POST",
      headers: this.defaultHeaders,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      // Attempt to surface the API-level error message for easier debugging.
      let detail = "";
      try {
        const errorBody = (await response.json()) as ApiErrorBody;
        detail = errorBody.message ?? errorBody.error ?? "";
      } catch {
        detail = await response.text();
      }

      throw new Error(
        `HelpNest API error ${response.status} on POST ${path}${detail ? `: ${detail}` : ""}`
      );
    }

    return response.json() as Promise<TResponse>;
  }

  /**
   * Creates a new collection in HelpNest.
   * Returns the full collection record including the server-assigned id.
   */
  async createCollection(
    data: Omit<HelpNestCollection, "id">
  ): Promise<HelpNestCollection> {
    return this.post<Omit<HelpNestCollection, "id">, HelpNestCollection>(
      "/api/collections",
      data
    );
  }

  /**
   * Creates a new article in HelpNest.
   * Returns the full article record including the server-assigned id.
   */
  async createArticle(
    data: Omit<HelpNestArticle, "id">
  ): Promise<HelpNestArticle> {
    return this.post<Omit<HelpNestArticle, "id">, HelpNestArticle>(
      "/api/articles",
      data
    );
  }
}
