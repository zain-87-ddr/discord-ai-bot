"use client";

import { useEffect, useState } from "react";
import BadWordsManager from "./BadWordsManager";
import RaidAndCommunitySettings from "./RaidAndCommunitySettings";

type ProtectionSettings = {
  antiSpam: boolean;
  antiLink: boolean;
  antiMassMention: boolean;
  antiNuke: boolean;
};

const DEFAULTS: ProtectionSettings = {
  antiSpam: true,
  antiLink: true,
  antiMassMention: true,
  antiNuke: true,
};

function ProtectionToggle({
  label,
  detail,
  enabled,
  disabled,
  onChange,
}: {
  label: string;
  detail: string;
  enabled: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="setting-row">
      <div className="setting-copy"><strong>{label}</strong><span>{detail}</span></div>
      <button type="button" className={`toggle ${enabled ? "on" : ""}`} onClick={() => onChange(!enabled)} disabled={disabled} aria-pressed={enabled}>
        <i />
      </button>
    </div>
  );
}

export default function ModerationSettings({
  guildId,
  onNotice,
}: {
  guildId: string;
  onNotice: (message: string) => void;
}) {
  const [settings, setSettings] = useState<ProtectionSettings>(DEFAULTS);
  const [saved, setSaved] = useState<ProtectionSettings>(DEFAULTS);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId) {
      setSettings(DEFAULTS);
      setSaved(DEFAULTS);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    fetch(`/api/bot/guilds/${guildId}/protection`, { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load protection settings.");
        const loaded = { ...DEFAULTS, ...(data.settings ?? {}) } as ProtectionSettings;
        if (!cancelled) {
          setSettings(loaded);
          setSaved(loaded);
        }
      })
      .catch(reason => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load protection settings.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [guildId]);

  const dirty = (Object.keys(DEFAULTS) as (keyof ProtectionSettings)[])
    .some(key => settings[key] !== saved[key]);

  async function save() {
    if (!guildId || saving || !dirty) return;
    setSaving(true);
    setError("");
    const snapshot = { ...settings };
    try {
      const response = await fetch(`/api/bot/guilds/${guildId}/protection`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(snapshot),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save protection settings.");

      const verifyResponse = await fetch(`/api/bot/guilds/${guildId}/protection`, { cache: "no-store" });
      const verifyData = await verifyResponse.json();
      if (!verifyResponse.ok) throw new Error(verifyData.error || "Could not verify protection settings.");
      const verified = { ...DEFAULTS, ...(verifyData.settings ?? {}) } as ProtectionSettings;
      if ((Object.keys(DEFAULTS) as (keyof ProtectionSettings)[]).some(key => verified[key] !== snapshot[key])) {
        throw new Error("The bot did not return the saved protection settings. Save was not confirmed.");
      }
      setSettings(verified);
      setSaved(verified);
      onNotice("Moderation protection settings saved and verified on the bot.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save protection settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="module-intro">
        <div className="eyebrow">SERVER SAFETY</div>
        <h1>Moderation</h1>
        <p>Control the bot's active protection systems. Changes are applied per server.</p>
      </div>
      {!guildId ? (
        <section className="panel"><div className="empty-inline compact"><strong>Select a server first</strong><p>Choose a Discord server from the workspace selector.</p></div></section>
      ) : (
        <>
          <section className="panel">
            <div className="panel-heading">
              <div className="panel-title"><div><h3>Protection systems</h3><p>These switches directly control the bot's message and audit-log handlers.</p></div></div>
              <span className="subtle-count">{loading ? "LOADING" : "BOT SETTINGS"}</span>
            </div>
            <ProtectionToggle label="Anti-spam protection" detail="Detect repeated messages and apply the existing moderation response." enabled={settings.antiSpam} disabled={loading || saving} onChange={value => setSettings(current => ({ ...current, antiSpam: value }))}/>
            <ProtectionToggle label="Link filtering" detail="Remove links outside the bot's allowed-domain list." enabled={settings.antiLink} disabled={loading || saving} onChange={value => setSettings(current => ({ ...current, antiLink: value }))}/>
            <ProtectionToggle label="Mass mention protection" detail="Detect mass mentions and apply the existing timeout response." enabled={settings.antiMassMention} disabled={loading || saving} onChange={value => setSettings(current => ({ ...current, antiMassMention: value }))}/>
            <ProtectionToggle label="Anti-nuke protection" detail="Watch destructive audit-log bursts and attempt automatic containment." enabled={settings.antiNuke} disabled={loading || saving} onChange={value => setSettings(current => ({ ...current, antiNuke: value }))}/>
            {error && <p className="danger-text" role="alert">{error}</p>}
            {dirty && <button className="save-button" type="button" onClick={() => void save()} disabled={loading || saving}>{saving ? "Saving and verifying…" : "Save protection settings"}</button>}
          </section>
          <RaidAndCommunitySettings guildId={guildId} onNotice={onNotice}/>
          <section className="panel">
            <div className="panel-heading"><div className="panel-title"><div><h3>Warning policy</h3><p>The bot's existing cumulative warning rules.</p></div></div></div>
            <div className="policy-row"><strong>3 warnings</strong><span>30-minute timeout</span></div>
            <div className="policy-row"><strong>6 warnings</strong><span>30-minute timeout</span></div>
            <div className="policy-row"><strong>9 warnings</strong><span className="danger-text">Automatic ban</span></div>
            <div className="policy-foot">These thresholds are enforced by the bot's warning policy. They are displayed here as read-only values.</div>
          </section>
          <BadWordsManager guildId={guildId} onNotice={onNotice}/>
        </>
      )}
    </>
  );
}
