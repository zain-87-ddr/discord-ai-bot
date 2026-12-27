# Discord AI Bot

A Discord bot foundation for member-facing AI conversations and separate senior/staff role configuration.

## Current status

Implemented:
- Discord message intake for bot mentions and replies to the bot.
- Trailing `dm` marker detection and private-message delivery path.
- Per-member, per-server, per-channel conversation context with a bounded history.
- Per-member request cooldown and prompt-length guard.
- Provider-independent conversation service with Arabic/English language detection.
- SQLite-backed, per-server role configuration.
- Administrator-only `/setup_upper` and `/setup_staff` commands with multi-role selection.
- Senior administration precedence when a member has roles in both tiers.
- Automated type-checking and tests in GitHub Actions.

Not active yet:
- AI replies are intentionally disabled. No AI provider is connected, and member messages are not sent to an external AI service.
- Web research and image generation.
- Staff-tier actions; the exact capabilities have not been defined.
- Conversation history is currently held in process memory and is cleared when the bot restarts.

## Requirements

- Node.js 26 or newer.
- A Discord application and bot token.
- The bot invitation must include the `bot` and `applications.commands` scopes.
- Enable **Message Content Intent** in the Discord Developer Portal for mention/reply intake.

## Environment

Configure these values privately in the hosting provider's environment settings:

- `DISCORD_TOKEN`: bot token.
- `DISCORD_CLIENT_ID`: Discord application ID, needed to register slash commands.
- `DISCORD_GUILD_ID`: optional test server ID. If omitted, commands are registered globally.
- `DATABASE_PATH`: SQLite file path; default `./data/bot.sqlite`.

Never commit `.env` or share bot tokens. Keep secrets in the hosting provider's secret/environment-variable settings.

## Build and start

- Build command: `npm run build`
- Start command: `npm start`
- Branch: `main`

The hosting service should use Node.js 26 or newer and a persistent disk for the SQLite database.

## Database persistence

SQLite stores role configuration separately for each server. In production, point `DATABASE_PATH` to a persistent disk/volume. An ephemeral filesystem can lose the database during redeploys or restarts.

## Project notes

See [Project Overview](docs/PROJECT_OVERVIEW.md) and [Role Setup](docs/ROLE_SETUP.md) for the agreed behavior and architecture boundaries.
