import type { AIProvider, AIReplyInput } from "./provider.js";

const DEFAULT_MODEL = "@cf/google/gemma-4-26b-a4b-it";
const API_BASE = "https://api.cloudflare.com/client/v4";

type CloudflareResponse = {
  success?: boolean;
  errors?: Array<{ message?: string }>;
  result?: {
    response?: string;
    choices?: Array<{
      message?: { content?: string | null };
    }>;
  };
};

export type CloudflareAIProviderConfig = {
  accountId: string;
  apiToken: string;
  model?: string;
};

export class CloudflareAIProvider implements AIProvider {
  private readonly model: string;

  constructor(private readonly config: CloudflareAIProviderConfig) {
    if (!config.accountId.trim() || !config.apiToken.trim()) {
      throw new Error("Cloudflare account ID and API token are required.");
    }
    this.model = config.model?.trim() || DEFAULT_MODEL;
  }

  async generateReply(input: AIReplyInput): Promise<string> {
    const systemPrompt = [
      "You are a helpful Discord server assistant.",
      "Reply naturally and clearly. Keep answers concise unless detail is needed.",
      "If the user writes in Egyptian Arabic, reply in Egyptian Arabic.",
      "If the user writes in English, reply in English.",
      "Do not claim to be a human or to have personal experiences.",
      "Follow safety rules and refuse dangerous or illegal requests.",
    ].join(" ");

    const response = await fetch(
      `${API_BASE}/accounts/${encodeURIComponent(this.config.accountId)}/ai/run/${this.model}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [
            { role: "system", content: systemPrompt },
            ...input.messages,
          ],
          max_tokens: 600,
          temperature: 0.7,
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );

    const payload = await response.json() as CloudflareResponse;
    if (!response.ok || payload.success === false) {
      const detail = payload.errors?.map((error) => error.message).filter(Boolean).join("; ");
      throw new Error(`Cloudflare AI request failed (${response.status}): ${detail || "unknown provider error"}`);
    }

    // Gemma's REST response uses the OpenAI-compatible choices shape.
    // Keep result.response as a fallback for models using the older shape.
    const answer = (
      payload.result?.choices?.[0]?.message?.content ??
      payload.result?.response ??
      ""
    ).trim();

    if (!answer) {
      throw new Error("Cloudflare AI returned no text. Check the selected model's response format.");
    }
    return answer;
  }
}

export function createCloudflareAIProvider(
  env: NodeJS.ProcessEnv = process.env,
): CloudflareAIProvider | null {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = env.CLOUDFLARE_API_TOKEN?.trim();

  if (!accountId && !apiToken) return null;
  if (!accountId || !apiToken) {
    throw new Error("Set both CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.");
  }

  return new CloudflareAIProvider({
    accountId,
    apiToken,
    ...(env.CLOUDFLARE_AI_MODEL ? { model: env.CLOUDFLARE_AI_MODEL } : {}),
  });
}
