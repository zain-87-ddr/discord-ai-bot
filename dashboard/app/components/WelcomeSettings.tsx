"use client";

import { useEffect, useState } from "react";

type Channel = { id: string; name: string };
type Role = { id: string; name: string; position: number };
type Settings = {
  welcomeChannelId?: string;
  welcomeRulesChannelId?: string;
  welcomeMessageTemplate?: string;
  autoRoleRoleId?: string;
};

const DEFAULT_TEMPLATE = "Welcome {user} to {server}!\nPlease read the rules: {rules}";

export default function WelcomeSettings({
  guildId,
  onNotice,
}: {
  guildId: string;
  onNotice: (message: string) => void;
}) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [autoRoleRoleId, setAutoRoleRoleId] = useState("");
  const [welcomeChannelId, setWelcomeChannelId] = useState("");
  const [rulesChannelId, setRulesChannelId] = useState("");
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId) {
      setChannels([]);
      setRoles([]);
      setAutoRoleRoleId("");
      setWelcomeChannelId("");
      setRulesChannelId("");
      setTemplate(DEFAULT_TEMPLATE);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");

    Promise.all([
      fetch(`/api/bot/guilds/${guildId}/settings`, { cache: "no-store" }),
      fetch(`/api/bot/guilds/${guildId}/resources`, { cache: "no-store" }),
    ])
      .then(async ([settingsResponse, resourcesResponse]) => {
        const settingsData = await settingsResponse.json();
        const resourcesData = await resourcesResponse.json();
        if (!settingsResponse.ok) throw new Error(settingsData.error || "Could not load welcome settings.");
        if (!resourcesResponse.ok) throw new Error(resourcesData.error || "Could not load server channels.");
        if (cancelled) return;

        const settings = (settingsData.settings ?? {}) as Settings;
        const availableChannels = (resourcesData.channels ?? []) as Channel[];
        const availableRoles = (resourcesData.roles ?? []) as Role[];
        setChannels(availableChannels);
        setRoles(availableRoles);
        setAutoRoleRoleId(settings.autoRoleRoleId ?? "");
        setWelcomeChannelId(settings.welcomeChannelId ?? "");
        setRulesChannelId(settings.welcomeRulesChannelId ?? "");
        setTemplate(settings.welcomeMessageTemplate ?? DEFAULT_TEMPLATE);
      })
      .catch(reason => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load welcome settings.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [guildId]);

  async function save() {
    if (!guildId) return;
    if (!welcomeChannelId || !rulesChannelId) {
      setError("Choose both a welcome channel and a rules channel.");
      return;
    }
    if (template.trim().length === 0 || template.length > 1800) {
      setError("The welcome message must contain text and stay under 1800 characters.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/bot/guilds/${guildId}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          welcomeChannelId,
          welcomeRulesChannelId: rulesChannelId,
          welcomeMessageTemplate: template,
          autoRoleRoleId,
        }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save welcome settings.");

      const verifyResponse = await fetch(`/api/bot/guilds/${guildId}/settings`, { cache: "no-store" });
      const verifyData = await verifyResponse.json();
      if (!verifyResponse.ok) throw new Error(verifyData.error || "Could not verify welcome settings.");
      const saved = verifyData.settings as Settings | undefined;
      if (
        !saved ||
        saved.welcomeChannelId !== welcomeChannelId ||
        saved.welcomeRulesChannelId !== rulesChannelId ||
        saved.welcomeMessageTemplate !== template ||
        (saved.autoRoleRoleId ?? "") !== autoRoleRoleId
      ) {
        throw new Error("The bot did not return the saved welcome settings. Save was not confirmed.");
      }

      onNotice("Welcome settings saved and verified on the bot.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save welcome settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="module-intro">
        <div className="eyebrow">COMMUNITY</div>
        <h1>Welcome & Members</h1>
        <p>Configure the actual welcome message sent by the bot when a member joins.</p>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div className="panel-title">
            <div>
              <h3>Welcome message</h3>
              <p>These settings are loaded from the bot and saved to its guild settings store.</p>
            </div>
          </div>
          <span className="subtle-count">{loading ? "LOADING" : guildId ? "BOT CONNECTED" : "NO SERVER"}</span>
        </div>
        {!guildId ? (
          <div className="empty-inline compact"><strong>Select a server first</strong><p>Choose a Discord server from the workspace selector.</p></div>
        ) : (
          <>
            <div className="form-grid">
              <label className="field">
                <span>Welcome channel</span>
                <select value={welcomeChannelId} onChange={event => setWelcomeChannelId(event.target.value)} disabled={loading || saving}>
                  <option value="">Select a channel</option>
                  {channels.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Rules channel</span>
                <select value={rulesChannelId} onChange={event => setRulesChannelId(event.target.value)} disabled={loading || saving}>
                  <option value="">Select a channel</option>
                  {channels.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Automatic member role</span>
                <select value={autoRoleRoleId} onChange={event => setAutoRoleRoleId(event.target.value)} disabled={loading || saving}>
                  <option value="">Disabled</option>
                  {roles.map(role => <option key={role.id} value={role.id}>@{role.name}</option>)}
                </select>
              </label>
            </div>
            <div className="token-hint">The bot assigns this role to new members. Its highest role must be above the selected role, with Manage Roles permission.</div>
            <label className="field">
              <span>Welcome message template</span>
              <textarea value={template} onChange={event => setTemplate(event.target.value)} rows={6} maxLength={1800} disabled={loading || saving} />
            </label>
            <div className="token-hint">Variables: {"{user}"} · {"{username}"} · {"{server}"} · {"{member_count}"} · {"{rules}"}</div>
            {error && <p className="danger-text" role="alert">{error}</p>}
            <button className="save-button" type="button" onClick={() => void save()} disabled={loading || saving}>
              {saving ? "Saving and verifying…" : "Save welcome settings"}
            </button>
          </>
        )}
      </section>
    </>
  );
}
