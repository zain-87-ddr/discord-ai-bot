"use client";

import { useEffect, useState } from "react";

type Item = { id: string; name: string };
type TicketConfig = {
  panelChannelId?: string;
  staffRoleId?: string;
  categoryId?: string;
  logChannelId?: string;
};

export default function TicketSettings({
  guildId,
  onNotice,
}: {
  guildId: string;
  onNotice: (message: string) => void;
}) {
  const [channels, setChannels] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Item[]>([]);
  const [roles, setRoles] = useState<Item[]>([]);
  const [panelChannelId, setPanelChannelId] = useState("");
  const [staffRoleId, setStaffRoleId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [logChannelId, setLogChannelId] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId) {
      setChannels([]);
      setCategories([]);
      setRoles([]);
      setPanelChannelId("");
      setStaffRoleId("");
      setCategoryId("");
      setLogChannelId("");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");
    Promise.all([
      fetch(`/api/bot/guilds/${guildId}/tickets`, { cache: "no-store" }),
      fetch(`/api/bot/guilds/${guildId}/resources`, { cache: "no-store" }),
    ])
      .then(async ([ticketResponse, resourcesResponse]) => {
        const ticketData = await ticketResponse.json();
        const resourcesData = await resourcesResponse.json();
        if (!ticketResponse.ok) throw new Error(ticketData.error || "Could not load ticket settings.");
        if (!resourcesResponse.ok) throw new Error(resourcesData.error || "Could not load server channels and roles.");
        if (cancelled) return;

        const config = (ticketData.config ?? {}) as TicketConfig;
        setChannels((resourcesData.channels ?? []) as Item[]);
        setCategories((resourcesData.categories ?? []) as Item[]);
        setRoles((resourcesData.roles ?? []) as Item[]);
        setPanelChannelId(config.panelChannelId ?? "");
        setStaffRoleId(config.staffRoleId ?? "");
        setCategoryId(config.categoryId ?? "");
        setLogChannelId(config.logChannelId ?? "");
      })
      .catch(reason => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load ticket settings.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [guildId]);

  async function save() {
    if (!guildId) return;
    if (!panelChannelId || !staffRoleId) {
      setError("Choose a panel channel and a support team role.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/bot/guilds/${guildId}/tickets`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ panelChannelId, staffRoleId, categoryId, logChannelId }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save ticket settings.");

      const verifyResponse = await fetch(`/api/bot/guilds/${guildId}/tickets`, { cache: "no-store" });
      const verifyData = await verifyResponse.json();
      if (!verifyResponse.ok) throw new Error(verifyData.error || "Could not verify ticket settings.");
      const saved = verifyData.config as TicketConfig | undefined;
      if (
        !saved ||
        saved.panelChannelId !== panelChannelId ||
        saved.staffRoleId !== staffRoleId ||
        (saved.categoryId ?? "") !== categoryId ||
        (saved.logChannelId ?? "") !== logChannelId
      ) {
        throw new Error("The bot did not return the saved ticket settings. Save was not confirmed.");
      }
      onNotice("Ticket settings saved and verified on the bot.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save ticket settings.");
    } finally {
      setSaving(false);
    }
  }

  async function publishPanel() {
    if (!guildId) return;
    setPublishing(true);
    setError("");
    try {
      const response = await fetch(`/api/bot/guilds/${guildId}/tickets`, {
        method: "POST",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not publish the ticket panel.");
      onNotice("Ticket panel published in the selected Discord channel.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not publish the ticket panel.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <>
      <div className="module-intro">
        <div className="eyebrow">SUPPORT SYSTEM</div>
        <h1>Tickets & Support</h1>
        <p>Configure the bot's existing ticket system and publish its language-selection panel.</p>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div className="panel-title">
            <div>
              <h3>Ticket system configuration</h3>
              <p>These values are saved in the bot's ticket store, not browser-only settings.</p>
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
                <span>Panel channel</span>
                <select value={panelChannelId} onChange={event => setPanelChannelId(event.target.value)} disabled={loading || saving || publishing}>
                  <option value="">Select a text channel</option>
                  {channels.map(item => <option key={item.id} value={item.id}>#{item.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Support team role</span>
                <select value={staffRoleId} onChange={event => setStaffRoleId(event.target.value)} disabled={loading || saving || publishing}>
                  <option value="">Select a role</option>
                  {roles.map(item => <option key={item.id} value={item.id}>@{item.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Ticket category</span>
                <select value={categoryId} onChange={event => setCategoryId(event.target.value)} disabled={loading || saving || publishing}>
                  <option value="">No category</option>
                  {categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Ticket log channel</span>
                <select value={logChannelId} onChange={event => setLogChannelId(event.target.value)} disabled={loading || saving || publishing}>
                  <option value="">No log channel</option>
                  {channels.map(item => <option key={item.id} value={item.id}>#{item.name}</option>)}
                </select>
              </label>
            </div>
            {error && <p className="danger-text" role="alert">{error}</p>}
            <div className="form-actions">
              <button className="save-button" type="button" onClick={() => void save()} disabled={loading || saving || publishing}>
                {saving ? "Saving and verifying…" : "Save ticket settings"}
              </button>
              <button className="outline-button" type="button" onClick={() => void publishPanel()} disabled={loading || saving || publishing || !panelChannelId || !staffRoleId}>
                {publishing ? "Publishing…" : "Publish ticket panel"}
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
