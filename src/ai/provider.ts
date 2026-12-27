export type AIMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AIReplyInput = {
  messages: AIMessage[];
  language: "ar" | "en" | "auto";
};

export type ServerPlanRole = { name: string; color?: string };
export type ServerPlanChannel = {
  name: string;
  type: "text" | "voice";
  topic?: string;
  visibleTo?: string[];
};
export type ServerPlanCategory = { name: string; channels: ServerPlanChannel[] };
export type ServerPlan = {
  summary: string;
  roles: ServerPlanRole[];
  categories: ServerPlanCategory[];
};

export type AIProvider = {
  generateReply(input: AIReplyInput): Promise<string>;
  generateServerPlan?(prompt: string): Promise<ServerPlan>;
};
