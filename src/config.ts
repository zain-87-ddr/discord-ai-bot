export type BotConfig = {
  token: string;
  clientId?: string;
  guildId?: string;
};

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/** Uses the current project's environment variable names. */
export function getBotConfig(): BotConfig {
  return {
    token: requireEnv("DISCORD_TOKEN"),
    clientId: process.env.DISCORD_CLIENT_ID?.trim() || undefined,
    guildId: process.env.DISCORD_GUILD_ID?.trim() || undefined,
  };
}

export function getCommandDeploymentConfig(): BotConfig & { clientId: string } {
  const config = getBotConfig();
  return { ...config, clientId: config.clientId || requireEnv("DISCORD_CLIENT_ID") };
}
