export type CodeArtifact = { name: string; content: string };

const EXTENSIONS: Record<string, string> = {
  ts: "ts", typescript: "ts", tsx: "tsx",
  js: "js", javascript: "js", jsx: "jsx",
  mjs: "mjs", cjs: "cjs",
  py: "py", python: "py",
  json: "json", jsonc: "jsonc",
  html: "html", css: "css", scss: "scss",
  java: "java", kt: "kt", kotlin: "kt",
  go: "go", rs: "rs", rust: "rs",
  sh: "sh", bash: "sh", zsh: "sh",
  sql: "sql", yaml: "yml", yml: "yml",
  md: "md", markdown: "md",
  xml: "xml", toml: "toml", txt: "txt",
  c: "c", cpp: "cpp", cs: "cs", php: "php",
  ruby: "rb", rb: "rb", swift: "swift",
};

function safeFilename(candidate: string, extension: string, index: number): string {
  const normalized = candidate
    .replace(/^["'`]|["'`]$/gu, "")
    .replace(/\\/gu, "/")
    .split("/")
    .pop()
    ?.replace(/[^a-zA-Z0-9._-]/gu, "-")
    .replace(/-+/gu, "-")
    .replace(/^\.+/u, "")
    .slice(0, 70);
  if (normalized && /\.[a-zA-Z0-9]{1,8}$/u.test(normalized)) return normalized;
  return `ai-code-${index}.${extension}`;
}

/**
 * Extracts fenced source blocks so users can receive code as actual files,
 * while keeping the original formatted answer in the Discord conversation.
 */
export function extractCodeArtifacts(response: string): CodeArtifact[] {
  const artifacts: CodeArtifact[] = [];
  const pattern = /```([^\n`]*)(?:\n)([\s\S]*?)\n?```/gu;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(response)) !== null && artifacts.length < 8) {
    const header = (match[1] ?? "").trim();
    const code = (match[2] ?? "").replace(/\s+$/u, "");
    if (!code.trim()) continue;

    const parts = header.split(/\s+/u).filter(Boolean);
    const language = (parts[0] ?? "txt").toLowerCase().replace(/[^a-z0-9+#.-]/gu, "");
    const extension = EXTENSIONS[language] ?? "txt";
    const pathPart = parts.slice(1).find((part) => /(?:^|=)[^=]+\.[a-zA-Z0-9]{1,8}$/u.test(part));
    const candidate = pathPart?.replace(/^path=/iu, "") ?? "";
    artifacts.push({
      name: safeFilename(candidate, extension, artifacts.length + 1),
      content: code,
    });
  }

  const totalBytes = artifacts.reduce((sum, artifact) => sum + Buffer.byteLength(artifact.content, "utf8"), 0);
  if (totalBytes > 7 * 1024 * 1024) return [];
  return artifacts;
}
