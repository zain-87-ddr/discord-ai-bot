import { type Attachment, type Message } from "discord.js";
import type { ConversationRequest } from "../discord/message-intake.js";

const API_BASE = "https://api.cloudflare.com/client/v4";
const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 7 * 1024 * 1024;
const IMAGE_TIMEOUT_MS = 90_000;
const GENERATION_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const VISION_MODEL = "@cf/moondream/moondream3.1-9B-A2B";
const EDIT_MODEL = "black-forest-labs/flux-3.1-image";

type CloudflareEnvelope = {
  success?: boolean;
  errors?: Array<{ message?: string }>;
  answer?: unknown;
  caption?: unknown;
  response?: unknown;
  description?: unknown;
  result?: {
    image?: string;
    answer?: unknown;
    caption?: unknown;
    response?: unknown;
    description?: unknown;
    state?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

type ImagePayload = {
  bytes: Buffer;
  contentType: string;
  extension: string;
};

function isImageAttachment(attachment: Attachment): boolean {
  const type = attachment.contentType?.toLowerCase() ?? "";
  const name = attachment.name?.toLowerCase() ?? "";
  let urlPath = "";
  try {
    urlPath = new URL(attachment.url).pathname.toLowerCase();
  } catch {
    // Discord normally supplies an absolute attachment URL.
  }
  return type.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif|avif)$/u.test(name) ||
    /\.(png|jpe?g|webp|gif|avif)$/u.test(urlPath);
}

function normalizeIntentText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/gu, "")
    .toLowerCase()
    .trim();
}

function generationIntent(prompt: string): boolean {
  const text = normalizeIntentText(prompt);
  if (!text) return false;
  return /(?:اعمل|اعملي|صمم|صممي|ارسم|ارسمي|ولد|ولّد|انشئ|أنشئ|generate|create|draw|design|make)\s*.{0,60}(?:صورة|صور|لوجو|شعار|بنر|بوستر|خلفية|image|picture|logo|banner|poster|wallpaper)|(?:عايز|عاوز|عاوزه|محتاج|محتاجه|نفسي|ممكن)\s*.{0,35}(?:صورة|صور|لوجو|شعار|بنر|بوستر|خلفية)|(?:صورة|لوجو|شعار|بنر|بوستر|خلفية|image|picture|logo|banner|poster|wallpaper)\s*.{0,35}(?:بـ|بستايل|عن|لـ|of|for|with)|(?:i want|can you make|please make|make me)\s*.{0,40}(?:an? )?(?:image|picture|logo|banner|poster|wallpaper)/iu.test(text);
}

function editIntent(prompt: string): boolean {
  const text = normalizeIntentText(prompt);
  return /(?:عدل|تعديل|غير|شيل|احذف|امسح|ضيف|اضف|حط|خلي|بدل|استبدل|قص|زود|حسن|edit|change|remove|erase|add|replace|make it|turn it|retouch|enhance|recolor|crop|remove the background|change the background)/iu.test(text);
}

function extensionFor(contentType: string): string {
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  return "jpg";
}

async function readImageUrl(url: string, expectedType?: string | null): Promise<ImagePayload> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || !/(^|\.)discordapp\.com$|(^|\.)discordapp\.net$|(^|\.)discord\.com$/iu.test(parsed.hostname)) {
    throw new Error("رابط الصورة غير موثوق أو غير مدعوم.");
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(25_000) });
  if (!response.ok) throw new Error("مش قادر أنزّل الصورة المرفقة من Discord.");
  const contentType = (response.headers.get("content-type") ?? expectedType ?? "").split(";")[0].toLowerCase();
  if (!["image/png", "image/jpeg", "image/webp"].includes(contentType)) {
    throw new Error("الصيغ المدعومة حاليًا: PNG وJPG وWebP فقط.");
  }
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_INPUT_BYTES) throw new Error("حجم الصورة أكبر من الحد المسموح (8MB).");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_INPUT_BYTES) throw new Error("حجم الصورة أكبر من الحد المسموح (8MB) أو الملف فارغ.");
  return { bytes, contentType, extension: extensionFor(contentType) };
}

function cloudflareUrl(accountId: string, model: string): string {
  return `${API_BASE}/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`;
}

async function cloudflareJson(
  accountId: string,
  apiToken: string,
  model: string,
  body: Record<string, unknown>,
): Promise<CloudflareEnvelope> {
  const response = await fetch(cloudflareUrl(accountId, model), {
    method: "POST",
    headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
  });
  const payload = await response.json().catch(() => ({})) as CloudflareEnvelope;
  if (!response.ok || payload.success === false) {
    const detail = payload.errors?.map((item) => item.message).filter(Boolean).join("; ");
    throw new Error(`Cloudflare AI (${response.status}): ${detail || "فشل تنفيذ الطلب"}`);
  }
  return payload;
}

async function downloadGeneratedImage(url: string): Promise<ImagePayload> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || !(parsed.hostname === "aig.cloudflare.com" || parsed.hostname.endsWith(".aig.cloudflare.com"))) {
    throw new Error("نموذج الصور رجّع رابطًا خارج نطاق Cloudflare الموثوق.");
  }
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(45_000) });
  if (response.status >= 300 && response.status < 400) throw new Error("رابط الصورة الناتجة أعاد تحويلًا غير متوقع.");
  if (!response.ok) throw new Error("تم إنشاء الصورة لكن فشل تنزيل النتيجة.");
  const contentType = (response.headers.get("content-type") ?? "image/jpeg").split(";")[0].toLowerCase();
  if (!["image/png", "image/jpeg", "image/webp"].includes(contentType)) throw new Error("نموذج الصور رجّع صيغة غير مدعومة.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_OUTPUT_BYTES) throw new Error("الصورة الناتجة أكبر من حد رفع Discord.");
  return { bytes, contentType, extension: extensionFor(contentType) };
}

function imagePayloadFromBytes(bytes: Buffer): ImagePayload {
  if (!bytes.length || bytes.length > MAX_OUTPUT_BYTES) {
    throw new Error("الصورة الناتجة فارغة أو أكبر من حد رفع Discord.");
  }
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { bytes, contentType: "image/png", extension: "png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { bytes, contentType: "image/jpeg", extension: "jpg" };
  }
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return { bytes, contentType: "image/webp", extension: "webp" };
  }
  throw new Error("نموذج الصور رجّع بيانات لا تبدو كملف PNG أو JPG أو WebP صالح.");
}

async function sendImageReply(
  message: Message,
  payload: ImagePayload,
  filename: string,
  content: string,
): Promise<void> {
  // FadeHost's @discordjs/rest proxy has accepted message requests while dropping
  // multipart attachments. Use native fetch for this upload so the multipart body
  // reaches Discord's attachment endpoint without passing through that proxy.
  const token = message.client.token;
  if (!token) throw new Error("تعذر الوصول إلى توكن البوت لإرسال الصورة.");
  const form = new FormData();
  form.append("payload_json", JSON.stringify({
    content,
    message_reference: {
      message_id: message.id,
      channel_id: message.channelId,
      ...(message.guildId ? { guild_id: message.guildId } : {}),
    },
    allowed_mentions: { replied_user: false },
  }));
  form.append("files[0]", new Blob([new Uint8Array(payload.bytes)], { type: payload.contentType }), filename);

  const response = await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(message.channelId)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bot ${token}` },
    body: form,
    signal: AbortSignal.timeout(45_000),
  });
  const raw = await response.text();
  let result: { attachments?: Array<{ id?: string; filename?: string; content_type?: string }> } = {};
  try {
    result = JSON.parse(raw) as typeof result;
  } catch {
    // Keep the HTTP status as the actionable diagnostic below.
  }
  if (!response.ok) {
    throw new Error(`Discord image upload failed (${response.status}): ${raw.slice(0, 350) || "empty response"}`);
  }
  const uploaded = result.attachments?.some((item) =>
    Boolean(item.id) && (item.filename === filename || item.content_type?.startsWith("image/")),
  );
  if (!uploaded) throw new Error("Discord received the request but returned no confirmed image attachment.");
}

async function generateImage(accountId: string, apiToken: string, prompt: string): Promise<ImagePayload> {
  const result = await cloudflareJson(accountId, apiToken, GENERATION_MODEL, {
    prompt: prompt.slice(0, 1800),
    steps: 4,
  });
  const encoded = result.result?.image;
  if (!encoded || typeof encoded !== "string") throw new Error("نموذج توليد الصور لم يرجع ملف صورة.");
  const base64 = encoded.replace(/^data:image\/[a-z0-9.+-]+;base64,/iu, "").replace(/\s+/gu, "");
  if (!/^[a-z0-9+/]+={0,2}$/iu.test(base64)) throw new Error("نموذج الصور رجّع بيانات Base64 غير صالحة.");
  return imagePayloadFromBytes(Buffer.from(base64, "base64"));
}

function visionText(value: unknown, depth = 0): string {
  if (depth > 8 || value === null || value === undefined) return "";
  if (typeof value === "string") {
    const text = value.trim();
    // Never mistake numeric telemetry, token counts, or latency values for a caption.
    if (!text || /^[-+]?\\d+(?:[.,]\\d+)?(?:\\s*(?:ms|s|tokens?))?$/iu.test(text)) return "";
    return text;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = visionText(item, depth + 1);
      if (found) return found;
    }
    return "";
  }
  if (typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  // Only accept documented text fields. Traverse known response wrappers, not
  // arbitrary metadata such as metrics, usage, timing, or internal model state.
  for (const key of ["answer", "caption", "description", "response", "text", "generated_text"]) {
    if (key in record) {
      const found = visionText(record[key], depth + 1);
      if (found) return found;
    }
  }
  for (const key of ["result", "data", "output"]) {
    if (key in record) {
      const found = visionText(record[key], depth + 1);
      if (found) return found;
    }
  }
  return "";
}

function safeResponseShape(value: unknown, depth = 0): unknown {
  if (depth > 5) return "max-depth";
  if (value === null) return "null";
  if (Array.isArray(value)) return value.slice(0, 5).map((item) => safeResponseShape(item, depth + 1));
  if (typeof value === "string") return `string(${value.length})`;
  if (typeof value !== "object") return typeof value;
  const record = value as Record<string, unknown>;
  const summary: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(record).slice(0, 25)) {
    if (key === "errors") summary.errors = item;
    else if (key === "messages" || key === "usage") summary[key] = typeof item === "object" && item !== null ? safeResponseShape(item, depth + 1) : typeof item;
    else summary[key] = safeResponseShape(item, depth + 1);
  }
  return summary;
}

async function understandImage(accountId: string, apiToken: string, image: ImagePayload, question: string): Promise<string> {
  const dataUri = `data:${image.contentType};base64,${image.bytes.toString("base64")}`;
  const result = await cloudflareJson(accountId, apiToken, VISION_MODEL, {
    task: "query",
    image: dataUri,
    question: question.slice(0, 1800) || "Describe this image clearly.",
    reasoning: false,
    max_tokens: 900,
    temperature: 0.2,
    stream: false,
  });
  const answer = visionText(result);
  if (answer) return answer;

  // Cloudflare's model contract also exposes a dedicated caption task. Use it
  // as a safe fallback when query succeeds but returns no answer field.
  const caption = await cloudflareJson(accountId, apiToken, VISION_MODEL, {
    task: "caption",
    image: dataUri,
    caption_length: "normal",
    max_tokens: 512,
    reasoning: false,
    stream: false,
  });
  const description = visionText(caption);
  if (description) return description;

  console.error("Moondream returned no text. Query response shape:", safeResponseShape(result));
  console.error("Moondream caption response shape:", safeResponseShape(caption));
  throw new Error("Moondream returned no text. Query: " + safeResponseShape(result) + " | Caption: " + safeResponseShape(caption));
}

async function editImage(
  accountId: string,
  apiToken: string,
  attachmentUrl: string,
  prompt: string,
): Promise<ImagePayload> {
  const response = await fetch(`${API_BASE}/accounts/${encodeURIComponent(accountId)}/ai/run`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: EDIT_MODEL,
      input: {
        prompt: prompt.slice(0, 1800),
        images: [attachmentUrl],
        aspect_ratio: "match_first_image",
        resolution: "match_first_image",
        mode: "fast",
        output_format: "jpeg",
      },
    }),
    signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
  });
  const result = await response.json().catch(() => ({})) as CloudflareEnvelope;
  if (!response.ok || result.success === false) {
    const detail = result.errors?.map((item) => item.message).filter(Boolean).join("; ");
    throw new Error(`Cloudflare image edit (${response.status}): ${detail || "فشل تنفيذ طلب التعديل"}`);
  }
  const imageUrl = result.result?.image;
  if (!imageUrl) throw new Error("نموذج تعديل الصور لم يرجع رابط النتيجة.");
  return downloadGeneratedImage(imageUrl);
}

export async function handleImageRequest(
  request: ConversationRequest,
  config: { accountId: string; apiToken: string; editingEnabled: boolean },
): Promise<boolean> {
  const message = request.sourceMessage;
  const attachment = [...message.attachments.values()].find(isImageAttachment);
  const prompt = request.prompt.trim();
  const shouldGenerate = !attachment && generationIntent(prompt);
  if (!attachment && !shouldGenerate) return false;

  const status = await message.reply({
    content: attachment
      ? (editIntent(prompt) ? "جاري تعديل الصورة..." : "جاري فحص الصورة والإجابة على سؤالك...")
      : "جاري إنشاء الصورة...",
    allowedMentions: { repliedUser: false },
  });

  try {
    if (shouldGenerate) {
      const image = await generateImage(config.accountId, config.apiToken, prompt);
      console.info(`Image generation produced ${image.bytes.length} bytes (${image.contentType}). Uploading to Discord.`);
      const filename = `generated-${Date.now()}.${image.extension}`;
      await sendImageReply(message, image, filename, "الصورة الناتجة:");
      await status.edit({ content: "تم إنشاء الصورة وإرسالها بنجاح.", allowedMentions: { parse: [] } });
      return true;
    }

    if (!attachment) return false;
    const image = await readImageUrl(attachment.url, attachment.contentType);
    if (editIntent(prompt)) {
      if (!config.editingEnabled) {
        await status.edit({
          content: "ميزة تعديل الصور متوقفة حاليًا لتجنب أي تكلفة غير متوقعة. لازم صاحب حساب Cloudflare يراجع تسعير نموذج التعديل ويفعّل CLOUDFLARE_IMAGE_EDITING_ENABLED=true بنفسه.",
          allowedMentions: { parse: [] },
        });
        return true;
      }
      const edited = await editImage(config.accountId, config.apiToken, attachment.url, prompt);
      const filename = `edited-${Date.now()}.${edited.extension}`;
      await sendImageReply(message, edited, filename, "الصورة بعد التعديل:");
      await status.edit({ content: "تم تعديل الصورة وإرسالها بنجاح.", allowedMentions: { parse: [] } });
      return true;
    }

    const answer = await understandImage(config.accountId, config.apiToken, image, prompt);
    await status.edit({ content: answer.slice(0, 1900), allowedMentions: { parse: [] } });
    return true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : "خطأ غير معروف";
    console.error("Image request failed:", error);
    await status.edit({
      content: `معرفتش أنفّذ طلب الصورة: ${detail.slice(0, 700)}`,
      allowedMentions: { parse: [] },
    }).catch(() => undefined);
    return true;
  }
}
