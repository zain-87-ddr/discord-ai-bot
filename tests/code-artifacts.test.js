import assert from "node:assert/strict";
import test from "node:test";
import { extractCodeArtifacts } from "../dist/ai/code-artifacts.js";

test("extracts fenced code blocks into files with language-based extensions", () => {
  const files = extractCodeArtifacts("Example:\n```typescript\nconst answer: number = 42;\n```");
  assert.deepEqual(files, [{
    name: "ai-code-1.ts",
    content: "const answer: number = 42;",
  }]);
});

test("uses an explicit source path as the attachment filename", () => {
  const files = extractCodeArtifacts("```ts path=src/bot.ts\nexport const ready = true;\n```");
  assert.equal(files[0].name, "bot.ts");
});

test("supports multiple language blocks and ignores empty blocks", () => {
  const files = extractCodeArtifacts([
    "```\n\n```",
    "```python\nprint('hello')\n```",
    "```json\n{ \"ok\": true }\n```",
  ].join("\n"));
  assert.deepEqual(files.map((file) => file.name), ["ai-code-1.py", "ai-code-2.json"]);
});

test("does not create attachments for oversized code output", () => {
  const large = "x".repeat(7 * 1024 * 1024 + 1);
  const files = extractCodeArtifacts(``` + "```txt\n" + "${large}\n```" + ```);
  assert.deepEqual(files, []);
});
