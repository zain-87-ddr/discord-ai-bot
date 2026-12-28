"use client";
import { useEffect, useState } from "react";

type Config = { enabled: boolean; words: string[]; updatedAt?: number };
export default function BadWordsManager({ guildId, onNotice }: { guildId: string; onNotice: (message: string) => void }) {
  const [enabled, setEnabled] = useState(false);
  const [wordsText, setWordsText] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!guildId) return;
    let cancelled = false;
    setLoading(true); setError("");
    fetch(`/api/bot/guilds/${guildId}/bad-words`, { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load bad words.");
        const config = data.config as Config;
        if (!cancelled) { setEnabled(config.enabled); setWordsText(config.words.join("\n")); }
      })
      .catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load settings."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [guildId]);

  async function save() {
    const words = [...new Set(wordsText.split(/\r?\n/).map(word => word.trim()).filter(Boolean))];
    if (words.length > 500 || words.some(word => word.length > 80)) {
      setError("Maximum 500 words; each word can contain up to 80 characters."); return;
    }
    setSaving(true); setError("");
    try {
      const response = await fetch(`/api/bot/guilds/${guildId}/bad-words`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled, words }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save settings.");

      // Confirm the bot returns the exact saved values from its own store.
      const verifyResponse = await fetch(`/api/bot/guilds/${guildId}/bad-words`, { cache: "no-store" });
      const verifyData = await verifyResponse.json();
      if (!verifyResponse.ok) throw new Error(verifyData.error || "Settings were written but could not be verified.");
      const verified = verifyData.config as Config | undefined;
      const sameWords = verified && verified.words.length === words.length
        && verified.words.every((word, index) => word === words[index]);
      if (!verified || verified.enabled !== enabled || !sameWords) {
        throw new Error("The bot did not return the saved bad words settings. Save was not confirmed.");
      }
      setEnabled(verified.enabled);
      setWordsText(verified.words.join("\n"));
      onNotice("Bad words settings saved and verified on the bot.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save settings."); }
    finally { setSaving(false); }
  }

  return <section className="panel">
    <div className="panel-heading"><div className="panel-title"><div><h3>Bad Words Filter</h3><p>Automatically remove messages containing words in this server's list.</p></div></div><span className="subtle-count">{loading ? "LOADING" : enabled ? "ENABLED" : "DISABLED"}</span></div>
    {!guildId ? <p>Select a server first.</p> : <>
      <div className="setting-row"><div className="setting-copy"><strong>Enable bad words filter</strong><span>Matching messages are deleted, a warning is recorded, and the member receives a 1-minute timeout.</span></div><button type="button" className={`toggle ${enabled ? "on" : ""}`} onClick={() => setEnabled(value => !value)} aria-pressed={enabled}><i /></button></div>
      <label className="field"><span>Blocked words — one per line</span><textarea value={wordsText} onChange={event => setWordsText(event.target.value)} rows={8} placeholder={"word one\nword two\nكلمة"} disabled={loading}/></label>
      <div className="token-hint">Up to 500 words, 80 characters each. Matching ignores letter case and uses whole-word matching.</div>
      {error && <p className="danger-text" role="alert">{error}</p>}
      <button className="save-button" onClick={save} disabled={loading || saving}>{saving ? "Saving…" : "Save bad words settings"}</button>
    </>}
  </section>;
}
