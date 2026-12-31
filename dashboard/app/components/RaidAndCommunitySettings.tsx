"use client";

import { useEffect, useState } from "react";

type AntiRaidConfig = { enabled: boolean; timeoutMinutes: number };
type QuietChatConfig = { enabled: boolean };
const DEFAULT_RAID: AntiRaidConfig = { enabled: false, timeoutMinutes: 5 };
const DEFAULT_QUIET: QuietChatConfig = { enabled: false };

export default function RaidAndCommunitySettings({ guildId, onNotice }: { guildId: string; onNotice: (message: string) => void }) {
  const [raid, setRaid] = useState<AntiRaidConfig>(DEFAULT_RAID);
  const [savedRaid, setSavedRaid] = useState<AntiRaidConfig>(DEFAULT_RAID);
  const [quiet, setQuiet] = useState<QuietChatConfig>(DEFAULT_QUIET);
  const [savedQuiet, setSavedQuiet] = useState<QuietChatConfig>(DEFAULT_QUIET);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    Promise.all([
      fetch(`/api/bot/guilds/${guildId}/anti-raid`, { cache: "no-store" }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load Anti-Raid settings.");
        return data.config as AntiRaidConfig;
      }),
      fetch(`/api/bot/guilds/${guildId}/quiet-chat`, { cache: "no-store" }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load quiet-chat settings.");
        return data.config as QuietChatConfig;
      }),
    ]).then(([raidConfig, quietConfig]) => {
      if (cancelled) return;
      const nextRaid = { enabled: raidConfig.enabled === true, timeoutMinutes: raidConfig.timeoutMinutes || 5 };
      const nextQuiet = { enabled: quietConfig.enabled === true };
      setRaid(nextRaid); setSavedRaid(nextRaid);
      setQuiet(nextQuiet); setSavedQuiet(nextQuiet);
    }).catch(reason => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load community settings.");
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [guildId]);

  const dirty = raid.enabled !== savedRaid.enabled || raid.timeoutMinutes !== savedRaid.timeoutMinutes || quiet.enabled !== savedQuiet.enabled;

  async function save() {
    if (!guildId || saving || !dirty) return;
    setSaving(true); setError("");
    const raidSnapshot = { ...raid };
    const quietSnapshot = { ...quiet };
    try {
      const responses = await Promise.all([
        fetch(`/api/bot/guilds/${guildId}/anti-raid`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(raidSnapshot), cache: "no-store" }),
        fetch(`/api/bot/guilds/${guildId}/quiet-chat`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(quietSnapshot), cache: "no-store" }),
      ]);
      const results = await Promise.all(responses.map(async response => ({ ok: response.ok, data: await response.json() })));
      const failed = results.find(item => !item.ok);
      if (failed) throw new Error(failed.data.error || "Could not save settings.");
      const [raidVerifyResponse, quietVerifyResponse] = await Promise.all([
        fetch(`/api/bot/guilds/${guildId}/anti-raid`, { cache: "no-store" }),
        fetch(`/api/bot/guilds/${guildId}/quiet-chat`, { cache: "no-store" }),
      ]);
      const [raidVerify, quietVerify] = await Promise.all([raidVerifyResponse.json(), quietVerifyResponse.json()]);
      if (!raidVerifyResponse.ok || !quietVerifyResponse.ok) throw new Error("Settings were saved but could not be verified.");
      const verifiedRaid = raidVerify.config as AntiRaidConfig;
      const verifiedQuiet = quietVerify.config as QuietChatConfig;
      if (verifiedRaid.enabled !== raidSnapshot.enabled || verifiedRaid.timeoutMinutes !== raidSnapshot.timeoutMinutes || verifiedQuiet.enabled !== quietSnapshot.enabled) {
        throw new Error("The bot did not return the saved settings. Save was not confirmed.");
      }
      setRaid(verifiedRaid); setSavedRaid(verifiedRaid);
      setQuiet(verifiedQuiet); setSavedQuiet(verifiedQuiet);
      onNotice("Anti-Raid and quiet-chat settings saved and verified on the bot.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save community settings.");
    } finally { setSaving(false); }
  }

  return (
    <section className="panel">
      <div className="panel-heading"><div className="panel-title"><div><h3>Anti-Raid & community activity</h3><p>Configure automatic join protection and occasional quiet-chat reminders.</p></div></div><span className="subtle-count">{loading ? "LOADING" : "BOT SETTINGS"}</span></div>
      <div className="setting-row">
        <div className="setting-copy"><strong>Anti-Raid</strong><span>While enabled, every new non-admin member receives a timeout. The server owner and Administrators are exempt.</span></div>
        <button type="button" className={`toggle ${raid.enabled ? "on" : ""}`} onClick={() => setRaid(current => ({ ...current, enabled: !current.enabled }))} disabled={loading || saving} aria-pressed={raid.enabled}><i /></button>
      </div>
      <label className="field"><span>New-member timeout (minutes)</span><input type="number" min={1} max={40320} value={raid.timeoutMinutes} onChange={event => setRaid(current => ({ ...current, timeoutMinutes: Math.max(1, Math.min(40320, Number(event.target.value) || 1)) }))} disabled={loading || saving}/></label>
      <div className="setting-row">
        <div className="setting-copy"><strong>Quiet-chat reminders</strong><span>After 45 minutes without messages, post one short dhikr in the last active channel. Maximum once every 6 hours.</span></div>
        <button type="button" className={`toggle ${quiet.enabled ? "on" : ""}`} onClick={() => setQuiet(current => ({ enabled: !current.enabled }))} disabled={loading || saving} aria-pressed={quiet.enabled}><i /></button>
      </div>
      {error && <p className="danger-text" role="alert">{error}</p>}
      {dirty && <button className="save-button" type="button" onClick={() => void save()} disabled={loading || saving}>{saving ? "Saving and verifying…" : "Save community settings"}</button>}
    </section>
  );
}
