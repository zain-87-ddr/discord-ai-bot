"use client";

import { useEffect, useState } from "react";

const TEMPLATES = [
  "system", "setup", "warning", "max-warning", "timeout", "untimeout",
  "ban", "unban", "clear", "role-add", "role-remove", "lock", "unlock",
  "nickname", "welcome", "automod", "log-ban", "log-timeout", "log-warn",
  "log-clear", "log-automod", "log-member", "log-message", "log-voice",
  "log-ticket", "log-channel", "log-nickname", "log-role", "ticket-panel",
  "ticket-open", "ticket-services",
] as const;

type Style = Record<string, unknown> & {
  title?: string;
  description?: string;
  footer?: { text: string; iconURL?: string };
  color?: number;
  timestamp?: boolean;
};

function colorToHex(value: unknown) {
  return typeof value === "number" && Number.isInteger(value)
    ? `#${value.toString(16).padStart(6, "0").slice(-6)}`
    : "#8b5cf6";
}

export default function EmbedStudio({
  guildId,
  onNotice,
}: {
  guildId: string;
  onNotice: (message: string) => void;
}) {
  const [template, setTemplate] = useState<(typeof TEMPLATES)[number]>("welcome");
  const [baseStyle, setBaseStyle] = useState<Style>({});
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [footer, setFooter] = useState("");
  const [color, setColor] = useState("#8b5cf6");
  const [timestamp, setTimestamp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId) {
      setBaseStyle({});
      setTitle("");
      setDescription("");
      setFooter("");
      setColor("#8b5cf6");
      setTimestamp(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");
    fetch(`/api/bot/guilds/${guildId}/embeds?template=${encodeURIComponent(template)}`, { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load embed style.");
        if (cancelled) return;
        const style = (data.style ?? {}) as Style;
        setBaseStyle(style);
        setTitle(style.title ?? "");
        setDescription(style.description ?? "");
        setFooter(style.footer?.text ?? "");
        setColor(colorToHex(style.color));
        setTimestamp(style.timestamp === true);
      })
      .catch(reason => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load embed style.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [guildId, template]);

  async function save() {
    if (!guildId) return;
    setSaving(true);
    setError("");
    try {
      const nextStyle: Style = { ...baseStyle };
      if (title.trim()) nextStyle.title = title.trim();
      else delete nextStyle.title;
      if (description.trim()) nextStyle.description = description.trim();
      else delete nextStyle.description;
      if (footer.trim()) nextStyle.footer = { ...(baseStyle.footer ?? {}), text: footer.trim() };
      else delete nextStyle.footer;
      nextStyle.color = Number.parseInt(color.replace("#", ""), 16);
      nextStyle.timestamp = timestamp;

      const response = await fetch(`/api/bot/guilds/${guildId}/embeds`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template, style: nextStyle }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save embed style.");

      const verifyResponse = await fetch(`/api/bot/guilds/${guildId}/embeds?template=${encodeURIComponent(template)}`, { cache: "no-store" });
      const verifyData = await verifyResponse.json();
      if (!verifyResponse.ok) throw new Error(verifyData.error || "Could not verify embed style.");
      const saved = verifyData.style as Style | null;
      if (
        !saved ||
        saved.title !== nextStyle.title ||
        saved.description !== nextStyle.description ||
        saved.footer?.text !== nextStyle.footer?.text ||
        saved.color !== nextStyle.color ||
        saved.timestamp !== nextStyle.timestamp
      ) {
        throw new Error("The bot did not return the saved embed style. Save was not confirmed.");
      }
      setBaseStyle(saved);
      onNotice(`${template} embed style saved and verified on the bot.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save embed style.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="module-intro">
        <div className="eyebrow">MESSAGE DESIGN</div>
        <h1>Embed Studio</h1>
        <p>Edit the actual embed templates used by the bot across server events.</p>
      </div>
      <div className="embed-layout">
        <section className="panel">
          <div className="panel-heading">
            <div className="panel-title"><div><h3>Embed template editor</h3><p>Choose one of the bot's supported embed templates.</p></div></div>
            <span className="subtle-count">{loading ? "LOADING" : guildId ? "BOT CONNECTED" : "NO SERVER"}</span>
          </div>
          {!guildId ? (
            <div className="empty-inline compact"><strong>Select a server first</strong><p>Choose a Discord server from the workspace selector.</p></div>
          ) : (
            <>
              <label className="field">
                <span>Template</span>
                <select value={template} onChange={event => setTemplate(event.target.value as (typeof TEMPLATES)[number])} disabled={loading || saving}>
                  {TEMPLATES.map(item => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Embed title</span>
                <input value={title} onChange={event => setTitle(event.target.value)} maxLength={256} disabled={loading || saving}/>
              </label>
              <label className="field">
                <span>Description</span>
                <textarea value={description} onChange={event => setDescription(event.target.value)} rows={5} maxLength={4000} disabled={loading || saving}/>
              </label>
              <div className="form-grid">
                <label className="field">
                  <span>Footer text</span>
                  <input value={footer} onChange={event => setFooter(event.target.value)} maxLength={2048} disabled={loading || saving}/>
                </label>
                <label className="field">
                  <span>Accent color</span>
                  <input type="color" value={color} onChange={event => setColor(event.target.value)} disabled={loading || saving}/>
                </label>
              </div>
              <div className="setting-row">
                <div className="setting-copy"><strong>Show timestamp</strong><span>Include a timestamp in the embed.</span></div>
                <button type="button" className={`toggle ${timestamp ? "on" : ""}`} onClick={() => setTimestamp(value => !value)} aria-pressed={timestamp} disabled={loading || saving}><i/></button>
              </div>
              {error && <p className="danger-text" role="alert">{error}</p>}
              <button className="save-button" type="button" onClick={() => void save()} disabled={loading || saving}>
                {saving ? "Saving and verifying…" : "Save embed template"}
              </button>
            </>
          )}
        </section>
        <section className="panel">
          <div className="panel-heading"><div className="panel-title"><div><h3>Live preview</h3><p>Preview of the style being saved to the bot.</p></div></div></div>
          <div className="discord-preview">
            <div className="preview-user"><span className="mini-bot">BOT</span><strong>Server Bot</strong><small>BOT</small><span>Now</span></div>
            <div className="preview-embed" style={{ borderLeftColor: color }}>
              {title && <b>{title}</b>}
              {description && <p>{description}</p>}
              {footer && <div className="preview-footer">{footer}</div>}
              {timestamp && <div className="preview-footer">Timestamp enabled</div>}
              {!title && !description && !footer && <p>Empty embed preview</p>}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
