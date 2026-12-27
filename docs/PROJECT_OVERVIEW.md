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

## Decisions still to confirm
- Final bot name.
- Exact capabilities available to members, junior staff, and senior staff.
- AI provider/model and trusted-source retrieval approach.
- Image-generation provider.
- Database and hosting provider.
- Whether and how this bot should integrate with the existing server-management bot.
