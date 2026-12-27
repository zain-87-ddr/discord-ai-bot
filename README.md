# Discord AI Bot

A Discord bot with AI conversations and separate server role configuration.

## Implemented

- Bot mention and reply-based conversations; trailing `dm` requests a private reply.
- Per-member, per-server, per-channel conversation context (in memory; cleared on restart).
- Per-member cooldown and prompt-length guard.
- Cloudflare Workers AI provider integration with Arabic/English response guidance.
- SQLite-backed per-server role configuration.
- Administrator-only `/setup_upper` and `/setup_staff` role selection.
- `/ping` command and automated CI tests.

## Enable AI

The bot uses Cloudflare Workers AI through its REST API. Cloudflare currently documents 10,000 Neurons per day at no charge on the Workers Free plan. Once the free quota is exhausted, requests should stop on the Free plan. Do not upgrade to a paid plan or enable billing if this project must remain free. Review the current [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [Cloudflare terms](https://www.cloudflare.com/terms/).

The account owner (a parent/guardian where required) must review the terms and create the account and API token. Never share account passwords, identity documents, or API tokens in chat. Add these secrets privately to the hosting environment:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`
- Optional `CLOUDFLARE_AI_MODEL`

Default model: `@cf/google/gemma-4-26b-a4b-it`. AI remains disabled until both required values are present. Do not commit tokens to GitHub or post them in Discord.

## Discord and hosting requirements

- Node.js 26 or newer.
- `DISCORD_TOKEN` and `DISCORD_CLIENT_ID` in host environment variables.
- Enable Message Content Intent in Discord Developer Portal.
- Build: `npm run build`; start: `npm start`; branch: `main`.
- Set `DATABASE_PATH` to a persistent volume path in production.

Optional `DISCORD_GUILD_ID` registers slash commands to one test server; leave it empty for global registration.
