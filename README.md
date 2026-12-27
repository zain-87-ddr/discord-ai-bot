# Discord AI Bot

A multi-server Discord bot combining conversational AI, tournament registration, role configuration, moderation, automation, support tickets, logging, and an editable Components V2 message system.

## Included systems

### AI and tournament workflows
- Arabic and English AI conversations by mentioning/replying to the bot in servers, or messaging the bot directly in DMs; add `dm` at the end of a server message for a private response.\n- Persistent per-user conversation history in SQLite (last 20 messages per channel, 30-day retention).\n- Code-focused responses: fenced code blocks are also delivered as downloadable source files; multi-file answers should use headers such as `\\`\\`\\`ts path=src/example.ts`.\n- AI action planning is only invoked for likely management requests, avoiding an unnecessary second model call for normal questions and programming chats.
- Per-member, per-server, per-channel conversation context and request cooldowns.
- Cloudflare Workers AI provider integration.
- Tournament setup, open/close controls, registration buttons, DM applications, staff review, participant roles, archive previews, and safe channel/role deletion previews.
- Administrator-approved role/channel setup planning.

### Migrated server systems
- Warnings with expiry, timeout management, bans, unbans, moderation undo support, and moderation logs.
- AutoMod: anti-spam, anti-link, and anti-mass-mention protections.
- AutoRole for new members.
- Welcome messages and member join/leave logs.
- Server audit logs for messages, voice, channels, roles, tickets, moderation, and other configured events.
- Tickets: configurable support panel, service selection, ticket creation, claiming, member management, closing, and transcripts.
- Embed Studio: editable saved templates for warnings, timeouts, bans, welcome messages, logs, tickets, and other system messages; supports Components V2 rendering.
- Permission Manager, role management, nickname management, channel lock/unlock, message cleanup, automatic cleanup, and Say.
- Server language setup for Arabic and English.
- `/ping` latency command.

In Embed Studio, run `/embed` to edit a saved system template. To edit a tracked published bot message in place, run `/embed` with its `message_id`; the editor shows the originating command/system and updates that same message when saved. Messages sent before this tracking feature was deployed are not in the registry.\n\n## Main slash commands

- `/ping`
- `/setup`
- `/setup-log-system`
- `/setup-tickets`
- `/autorole`
- `/permissions`
- `/embed`
- `/welcome`
- `/ticket-panel-edit`
- `/setup_upper` and `/setup_staff`
- `/tournament_setup`, `/tournament_open`, `/tournament_close`, `/tournament_stats`
- `/warn`, `/timeout`, `/ban`, `/unban`, `/warnings`, `/clear_warnings`

Some legacy moderation and automation actions are also handled through message commands. Use the bot's configured command syntax and permissions.

## Discord and hosting

- Node.js 26 or newer.
- Set `DISCORD_TOKEN` and `DISCORD_CLIENT_ID` in the hosting environment.
- Enable **Server Members Intent** and **Message Content Intent** in the Discord Developer Portal.
- Build: `npm run build`; start: `npm start`; branch: `main`.
- Set `DATABASE_PATH` to a persistent volume path in production.
- Leave `DISCORD_GUILD_ID` empty for global slash-command registration, or set a test server ID for immediate guild registration.
- The bot needs the Discord permissions required by the enabled systems: View Channels, Send Messages, Read Message History, Manage Messages, Manage Channels, Manage Roles, Moderate Members, Ban Members, and Manage Webhooks only if an enabled integration specifically requires them. Keep the bot's highest role above roles it must assign or moderate.

## Enable AI

The bot uses Cloudflare Workers AI through its REST API. Add these values privately to the hosting environment:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`
- Optional `CLOUDFLARE_AI_MODEL`

Default model: `@cf/google/gemma-4-26b-a4b-it`. AI remains disabled until both required credentials are present. Do not commit tokens to GitHub or post them in Discord. Keep the account on the free plan if paid usage is not intended, and have the account owner review Cloudflare's current terms and pricing.

## Slash-command deployment

The running bot registers all current slash commands automatically when `DISCORD_CLIENT_ID` is set. Manual deployment is also available:

```bash
npm run deploy:commands
```

## CI

GitHub Actions runs TypeScript type-checking and the automated test suite on pushes and pull requests.
