# Discord AI Bot

A Discord bot foundation for member-facing AI conversations and separate senior/staff tools.

## Current status

Implemented:
- Discord message intake for bot mentions and replies.
- Detection of the trailing `dm` marker for future AI responses.
- SQLite-backed, per-server role configuration.
- Administrator-only `/setup_upper` and `/setup_staff` commands with multi-role selection.
- Reusable role-tier resolution with senior administration taking precedence.
- Type-checking and automated tests in GitHub Actions.

Not yet active:
- AI replies, web research, and image generation. No AI provider is connected, and member messages are not sent to an external AI service.
- Staff feature commands. The exact capabilities for each staff tier have not been defined.
- Deployment/hosting. The bot has not been started with a live Discord token.

## Requirements

- Node.js 26 or newer.
- A Discord application and bot token.
- The bot invitation must include the `bot` and `applications.commands` scopes.
- Enable **Message Content Intent** in the Discord Developer Portal for mention/reply intake.

## Environment

Copy `.env.example` to `.env` and fill in the values privately:

- `DISCORD_TOKEN`: bot token.
- `DISCORD_CLIENT_ID`: Discord application ID, needed to register slash commands.
- `DISCORD_GUILD_ID`: optional test server ID. If omitted, commands are registered globally.
- `DATABASE_PATH`: SQLite file path; default `./data/bot.sqlite`.

Never commit `.env` or share bot tokens. In hosting, use the provider's secret/environment-variable settings.

## Install and run

```bash
npm install
npm run deploy:commands
npm start
```

For fast testing, set `DISCORD_GUILD_ID` to a test server before running the command deployment script.

## Database persistence

SQLite stores role configuration separately for each server. In production, point `DATABASE_PATH` to a persistent disk/volume. An ephemeral filesystem can lose the database during redeploys or restarts.

## Project notes

See [Project Overview](docs/PROJECT_OVERVIEW.md) and [Role Setup](docs/ROLE_SETUP.md) for the agreed behavior and architecture boundaries.
