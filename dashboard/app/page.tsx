"use client";

import { useEffect, useState } from "react";
import { Activity, ArrowUpRight, Bot, ChartNoAxesCombined, ChevronDown, CircleHelp, Command, Headphones, LayoutDashboard, LockKeyhole, LogOut, MessageSquareText, Plus, Settings2, ShieldCheck, Sparkles, Users, Zap, RefreshCw } from "lucide-react";

type DiscordUser = { id: string; username: string; global_name?: string | null; avatar?: string | null };
type Server = { id: string; name: string; icon: string | null; owner: boolean };

const navigation = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "AI Manager", icon: Sparkles },
  { label: "Moderation", icon: ShieldCheck },
  { label: "Welcome & Members", icon: Users },
  { label: "Tickets & Support", icon: Headphones },
  { label: "Automations", icon: Zap },
  { label: "Analytics", icon: ChartNoAxesCombined },
  { label: "Embed Studio", icon: MessageSquareText },
  { label: "Bot settings", icon: Settings2 },
  { label: "Audit logs", icon: Activity },
];

export default function Home() {
  const [user, setUser] = useState<DiscordUser | null>(null);
  const [servers, setServers] = useState<Server[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState("Overview");

  async function loadSession() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't load your session.");
      setUser(data.user ?? null);
      if (data.user) {
        const serverResponse = await fetch("/api/servers", { cache: "no-store" });
        const serverData = await serverResponse.json();
        if (!serverResponse.ok) throw new Error(serverData.error || "Couldn't load your servers.");
        setServers(serverData.servers ?? []);
      } else {
        setServers([]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadSession(); }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setServers([]);
    setActive("Overview");
    setError("");
  }

  const avatarUrl = user?.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64` : null;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Bot size={21} /></div><div><strong>Control Center</strong><span>DISCORD AI BOT</span></div></div>
        <div className="workspace-label">WORKSPACE <span className="online-dot" /></div>
        <div className="workspace-switch"><div className="workspace-avatar">{user?.username?.[0]?.toUpperCase() ?? "D"}</div><div className="workspace-copy"><strong>{user?.global_name || user?.username || "My workspace"}</strong><span>{user ? "Discord connected" : "Server management"}</span></div><ChevronDown size={16} /></div>
        <div className="nav-label">GENERAL</div>
        <nav className="nav-list">{navigation.map(({ label, icon: Icon }) => <button key={label} onClick={() => setActive(label)} className={`nav-item nav-button${active === label ? " active" : ""}`}><Icon size={17} /><span>{label}</span>{label === "AI Manager" && <i className="nav-new">AI</i>}</button>)}</nav>
        <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><strong>Need a hand?</strong><p>Find setup guides and learn how to manage your community.</p><a href="https://github.com/zain-87-ddr/discord-ai-bot" target="_blank" rel="noreferrer">Project on GitHub <ArrowUpRight size={13} /></a></div><div className="profile-row">{avatarUrl ? <img className="profile-avatar-img" src={avatarUrl} alt="" /> : <div className="profile-avatar">?</div>}<div className="profile-copy"><strong>{user?.global_name || user?.username || "Not connected"}</strong><span>{user ? "Discord account" : "Discord account"}</span></div>{user && <button className="logout-button" onClick={logout} title="Sign out"><LogOut size={15}/></button>}</div></div>
      </aside>

      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs">Workspace <span>/</span> <strong>{active}</strong></div><div className="top-actions"><span className="status-pill"><i /> Bot platform</span><button className="icon-button" aria-label="Refresh" onClick={() => void loadSession()}><RefreshCw size={16}/></button>{user ? <button className="connect-button connected" onClick={logout}><LogOut size={15}/> Sign out</button> : <a className="connect-button" href="/api/auth/discord"><Plus size={16}/> Connect Discord</a>}</div></header>
        <div className="content-wrap">
          <div className="page-heading"><div><div className="eyebrow">YOUR CONTROL ROOM</div><h1>{active === "Overview" ? "Good to see you." : active}</h1><p>{active === "Overview" ? "Everything happening across your Discord communities, in one place." : "This module is being connected to the bot. Its controls will appear here when ready."}</p></div><div className="heading-decoration"><div className="glow-orb" /><Sparkles size={26} /></div></div>
          {error && <div className="error-banner" role="alert">{error}</div>}
          <section className="stats-grid" aria-label="Platform overview">
            <article className="stat-card"><div className="stat-top"><span>Servers you can manage</span><div className="stat-icon violet"><Users size={17} /></div></div><div className="stat-value">{user ? servers.length : "—"}</div><div className="stat-foot">Based on your Discord permissions</div></article>
            <article className="stat-card"><div className="stat-top"><span>Discord account</span><div className="stat-icon blue"><Users size={17} /></div></div><div className="stat-value status-text">{user ? "Connected" : "Not linked"}</div><div className="stat-foot">{user ? user.username : "Sign in to load your servers"}</div></article>
            <article className="stat-card"><div className="stat-top"><span>Bot status</span><div className="stat-icon green"><Activity size={17} /></div></div><div className="stat-value status-text">Not linked</div><div className="stat-foot">Bot connection will be added next</div></article>
            <article className="stat-card"><div className="stat-top"><span>Automations</span><div className="stat-icon amber"><Zap size={17} /></div></div><div className="stat-value">—</div><div className="stat-foot">Real automation data coming later</div></article>
          </section>
          <section className="servers-section"><div className="section-heading"><div><h2>Your servers</h2><p>Servers where your Discord account has management permissions.</p></div><span className="count-chip">{loading ? "LOADING" : `${servers.length} SERVERS`}</span></div>
            {loading ? <div className="empty-state"><div className="loading-spinner"/><h3>Loading your workspace</h3><p>Checking your Discord connection and server permissions.</p></div> : servers.length ? <div className="server-grid">{servers.map(server => <button className="server-card" key={server.id} onClick={() => setError("Server settings are the next development phase. No changes have been made.")}><div className="server-icon">{server.icon ? <img src={`https://cdn.discordapp.com/icons/${server.id}/${server.icon}.png?size=96`} alt=""/> : <span>{server.name.slice(0,1).toUpperCase()}</span>}</div><div className="server-copy"><strong>{server.name}</strong><span>{server.owner ? "Server owner" : "Manage Server permission"}</span></div><ArrowUpRight size={16}/></button>)}</div> : <div className="empty-state"><div className="empty-graphic"><div className="empty-ring ring-one" /><div className="empty-ring ring-two" /><div className="empty-center"><Bot size={31} /></div><div className="float-icon float-one"><Users size={15} /></div><div className="float-icon float-two"><ShieldCheck size={15} /></div><div className="float-icon float-three"><Sparkles size={15} /></div></div><h3>{user ? "No manageable servers found" : "Connect your Discord account"}</h3><p>{user ? "Your account did not return any servers where you have management permissions." : "Sign in securely with Discord to list the servers you own or have permission to manage."}</p>{!user && <a className="primary-action" href="/api/auth/discord"> <LockKeyhole size={15}/> Continue with Discord</a>}{user && <button className="secondary-action" onClick={() => void loadSession()}>Refresh servers</button>}</div>}
          </section>
          <section className="bottom-grid"><article className="quick-card"><div className="quick-icon"><Sparkles size={18} /></div><div><h3>AI-powered management</h3><p>Configure how your assistant understands requests and manages each server.</p><span className="coming-label">NEXT DEVELOPMENT PHASE</span></div></article><article className="quick-card"><div className="quick-icon blue-bg"><ShieldCheck size={18} /></div><div><h3>Permission-aware actions</h3><p>Every management action will be checked against your Discord role and server permissions.</p><span className="coming-label">SECURITY FIRST</span></div></article></section>
          <footer className="footer"><span>CONTROL CENTER <b>·</b> EARLY ACCESS</span><span>Designed for safer server management</span></footer>
        </div>
      </section>
    </main>
  );
}
