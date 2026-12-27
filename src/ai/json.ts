/** Extract one JSON object from model output, including fenced or prefaced responses. */
export function parseModelJsonObject(raw: string, label = "response"): Record<string, unknown> {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = text.indexOf("{");
  if (start < 0) throw new Error("AI returned an invalid " + label + ": no JSON object found.");
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"' ) inString = false;
      continue;
    }
    if (char === '"' ) inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        let parsed: unknown;
        try { parsed = JSON.parse(text.slice(start, index + 1)); }
        catch { throw new Error("AI returned malformed JSON for the " + label + "."); }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("AI returned an invalid " + label + ": expected a JSON object.");
        }
        return parsed as Record<string, unknown>;
      }
    }
  }
  throw new Error("AI returned incomplete JSON for the " + label + ".");
}
