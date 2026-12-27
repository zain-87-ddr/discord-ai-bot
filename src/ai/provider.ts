export type AIMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AIReplyInput = {
  messages: AIMessage[];
  language: "ar" | "en" | "auto";
  context?: string;
};

export type ServerPlanRole = { name: string; color?: string };
export type ServerPlanChannel = {
  name: string;
  type: "text" | "voice";
  topic?: string;
  color?: string;
  hoist?: boolean;
  mentionable?: boolean;
  visibleTo?: string[];
};
export type ServerPlanCategory = { name: string; channels: ServerPlanChannel[] };
export type ServerPlan = {
  summary: string;
  roles: ServerPlanRole[];
  categories: ServerPlanCategory[];
  autoRole?: string;
};

export type AIActionPlan = {
  action?: "none" | "lock_channel" | "unlock_channel" | "nickname" | "warn" | "unwarn" | "clear_warnings" | "timeout" | "untimeout" | "ban" | "give_role" | "remove_role" | "rename_channel" | "create_channel" | "create_role" | "say" | "create_category" | "set_channel_topic" | "set_auto_role" | "edit_role";
  target?: string;
  channel?: string;
  role?: string;
  value?: string;
  reason?: string;
  minutes?: number;
  channel_type?: "text" | "voice";
  category?: string;
  topic?: string;
  reply?: string;
  steps?: AIActionPlan[];
};

export type AIProvider = {
  generateReply(input: AIReplyInput): Promise<string>;
  generateServerPlan?(prompt: string): Promise<ServerPlan>;
  generateActionPlan?(prompt: string, context: string): Promise<AIActionPlan>;
};
