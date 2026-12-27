import { ContainerBuilder, MessageFlags, SeparatorBuilder, TextDisplayBuilder } from "discord.js";

export function v2Components(content: string): { components: ContainerBuilder[]; flags: MessageFlags.IsComponentsV2 } {
  const container = new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(content))
    .addSeparatorComponents(new SeparatorBuilder());
  return { components: [container], flags: MessageFlags.IsComponentsV2 };
}
