# Discord AI Bot — Project Overview

## Goal
Build an AI-focused Discord bot that serves regular members and provides separate AI tools for two staff levels. An existing server-management bot already handles the server's traditional systems; this project must not duplicate those systems.

## Agreed product decisions
- Languages: Arabic (including Egyptian Arabic) and English.
- Member features: AI conversations and answers grounded in trustworthy sources; image generation is also planned.
- Staff access: two independent levels, senior staff and junior staff, with different feature sets.
- Staff role setup:
  - `/setup_upper` configures the Discord roles allowed to use senior-staff features.
  - `/setup_staff` configures the Discord roles allowed to use junior-staff features.
  - Each setup command presents selectable server roles; multiple roles can be assigned to each level.
  - Setup commands must be restricted to authorized server administrators.
  - Role configuration is stored separately for each Discord server.
  - Authorization is checked on every protected interaction, not merely by hiding commands or buttons.
  - If a member has roles in both configured levels, senior-staff access takes precedence.
- AI autonomy: confirmation is required before consequential actions are executed.
- The final bot name is undecided.

## Member conversation behavior
- Members can start a conversation by mentioning the bot in a server channel; a `/chat` command is not required.
- Members can continue a conversation by replying to one of the bot's previous messages, with the relevant conversation context preserved.
- Default response destination: reply in the same public server channel where the member spoke.
- DM override: if the member's message ends with `dm` as a separate final word, send the AI response to that member by direct message instead of posting the response in the public channel. Remove the trailing `dm` marker before sending the actual question to the AI.
- If the bot cannot send the direct message (for example, the member's DM settings prevent it), send a brief notice in the original server channel that the DM could not be delivered.
- Message Content Intent must be enabled and configured because the bot needs to read message text and detect mentions, replies, and the trailing `dm` marker.

## Product boundaries
- Do not rebuild moderation, tickets, welcome systems, or other traditional server-management features already provided by the user's existing bot.
- The exact feature list for senior staff and junior staff is still to be defined.
- Member-facing AI conversations must distinguish sourced facts from uncertainty and provide source references when answering research questions.
- Image generation depends on selecting and configuring an image-generation provider.

## Core safety and execution rules
1. The AI proposes structured actions; it does not call Discord APIs directly.
2. Validate the user's configured staff level and the bot's own Discord permissions before offering a protected action.
3. Require explicit approval before consequential actions are applied.
4. Any material change to an approved action invalidates the prior approval.
5. Keep server configuration, conversation context, and stored data isolated by Discord server.
6. Record privileged actions and execution outcomes for auditing.
7. Never request or commit secrets. Keep credentials in environment variables.

## Architecture direction
Separate the Discord interface, role-based authorization, AI conversation/research, image generation, action planning and approval, execution adapters, and persistence. Keep the existing server-management bot as a separate system; integration with it should only be added after its supported interface is known.

## Current implementation decisions
- Server role configuration uses SQLite through Node.js 26's built-in `node:sqlite` module; no third-party database service or API key is required.
- The SQLite file must live on persistent storage in the hosting environment. The default path is `./data/bot.sqlite` and can be changed with `DATABASE_PATH`.
- Conversation history currently remains in process memory. Persistent conversation storage is intentionally deferred until retention and privacy rules are defined.

## Decisions still to confirm
- Final bot name.
- Exact capabilities available to members, junior staff, and senior staff.
- AI provider/model and trusted-source retrieval approach.
- Image-generation provider.
- Database and hosting provider.
- Whether and how this bot should integrate with the existing server-management bot.

## AI provider decision
- Gemini Developer API is not selected. Its Additional Terms require API users to be at least 18 and prohibit using the API as part of an application directed to or likely to be accessed by people under 18. This public Discord bot may be accessed by minors, so Gemini is not an appropriate provider for this project.
- Do not create or request a Gemini API key for this project.
- Keep the AI provider undecided until an adult responsible for the project has reviewed a provider's current age, audience, privacy, and free-tier terms.
- Continue provider-independent development where possible. Do not connect a model or transmit member messages to an external AI service until a compliant provider is confirmed.
