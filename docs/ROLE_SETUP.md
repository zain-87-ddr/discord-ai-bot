# Role setup

The bot provides two administrator-only commands:

- `/setup_upper`: select one or more senior administration roles.
- `/setup_staff`: select one or more staff administration roles.

Each command replaces the saved role list for that tier in the current server. Configuration is isolated by guild and stored in SQLite. The role picker is ephemeral, and Administrator permission is checked again when the selection is submitted.

The role configuration store only records role IDs. It does not grant Discord permissions or perform moderation actions. When permission checks are added to tier-specific features, check the upper tier first so it takes precedence if a member has roles in both tiers.

## Database persistence

Set `DATABASE_PATH` to a writable path on a persistent disk/volume in the hosting environment. The default is `./data/bot.sqlite`. If the host uses an ephemeral filesystem, the database will be lost when the instance is replaced or redeployed.

## Registering commands

Set `DISCORD_TOKEN` and `DISCORD_CLIENT_ID`. Optionally set `DISCORD_GUILD_ID` to register commands to one test server for faster updates. Run:

```bash
npm run deploy:commands
```

Omit `DISCORD_GUILD_ID` for global registration.
