# Discord AI Bot — Project Overview

## Goal
Build an AI-powered Discord bot that understands Arabic (including Egyptian Arabic) and English, then safely manages a Discord server through structured, reviewable actions.

## Agreed product decisions
- Languages: Arabic and English.
- AI autonomy: confirmation required before execution.
- Initial scope: build the AI foundation first; add traditional bot systems incrementally.
- Future direction: build a web dashboard after the bot, reusing the same backend, permission checks, approval flow, and execution engine.

## Core safety and execution rules
1. The AI proposes a structured plan; it never calls the Discord API directly.
2. Validate the requester’s permissions and the bot’s permissions before presenting an executable plan.
3. Require explicit approval before applying a plan.
4. Any plan change invalidates the previous approval.
5. Keep server data and conversation context isolated by Discord server.
6. Record actions and execution outcomes for auditing.
7. Never request or commit secrets. Keep credentials in environment variables.

## Architecture direction
Keep the language/AI layer, planning, approval, validation, execution, Discord interface, and persistence as separate modules. Expose shared application services so a future web dashboard can use the same authorization and execution path.

## Decisions still to confirm
- Final bot name.
- Runtime and framework versions.
- AI provider/model.
- Database and hosting provider.
