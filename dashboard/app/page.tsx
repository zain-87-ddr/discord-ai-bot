import { Activity, ArrowUpRight, Bot, ChartNoAxesCombined, ChevronDown, CircleHelp, Command, Headphones, LayoutDashboard, LockKeyhole, MessageSquareText, Plus, Settings2, ShieldCheck, Sparkles, Users, Zap } from "lucide-react";

const navigation = [
  { label: "Overview", icon: LayoutDashboard, active: true },
  { label: "AI Manager", icon: Sparkles },
  { label: "Moderation", icon: ShieldCheck },
  { label: "Welcome & Members", icon: Users },
  { label: "Tickets & Support", icon: Headphones },
  { label: "Automations", icon: Zap },
  { label: "Analytics", icon: ChartNoAxesCombined },
];

const tools = [
  { label: "Embed Studio", icon: MessageSquareText },
  { label: "Bot settings", icon: Settings2 },
  { label: "Audit logs", icon: Activity },
];

export default function Home() {
  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Bot size={21} /></div><div><strong>Control Center</strong><span>DISCORD AI BOT</span></div></div>
        <div className="workspace-label">WORKSPACE <span className="online-dot" /></div>
        <div className="workspace-switch"><div className="workspace-avatar">D</div><div className="workspace-copy"><strong>My workspace</strong><span>Server management</span></div><ChevronDown size={16} /></div>
        <div className="nav-label">GENERAL</div>
        <nav className="nav-list">{navigation.map(({ label, icon: Icon, active }) => <a className={`nav-item${active ? " active" : ""}`} href="#overview" key={label}><Icon size={17} /><span>{label}</span>{label === "AI Manager" && <i className="nav-new">AI</i>}</a>)}</nav>
        <div className="nav-label tools-label">TOOLS</div>
        <nav className="nav-list">{tools.map(({ label, icon: Icon }) => <a className="nav-item" href="#tools" key={label}><Icon size={17} /><span>{label}</span></a>)}</nav>
        <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><strong>Need a hand?</strong><p>Find setup guides and learn how to manage your community.</p><a href="#help">Visit help center <ArrowUpRight size={13} /></a></div><div className="profile-row"><div className="profile-avatar">?</div><div className="profile-copy"><strong>Not connected</strong><span>Discord account</span></div><LockKeyhole size={15} className="muted-icon" /></div></div>
      </aside>

      <section className="main-area" id="overview">
        <header className="topbar"><div className="breadcrumbs">Workspace <span>/</span> <strong>Overview</strong></div><div className="top-actions"><span className="status-pill"><i /> Bot platform</span><button className="icon-button" aria-label="Commands"><Command size={17} /></button><button className="connect-button" disabled><Plus size={16} /> Connect Discord <span className="soon">SOON</span></button></div></header>
        <div className="content-wrap">
          <div className="page-heading"><div><div className="eyebrow">YOUR CONTROL ROOM</div><h1>Good to see you.</h1><p>Everything happening across your Discord communities, in one place.</p></div><div className="heading-decoration"><div className="glow-orb" /><Sparkles size={26} /></div></div>

          <section className="stats-grid" aria-label="Platform overview">
            <article className="stat-card"><div className="stat-top"><span>Connected servers</span><div className="stat-icon violet"><Users size={17} /></div></div><div className="stat-value">—</div><div className="stat-foot">Connect Discord to load your servers</div></article>
            <article className="stat-card"><div className="stat-top"><span>Total members</span><div className="stat-icon blue"><Users size={17} /></div></div><div className="stat-value">—</div><div className="stat-foot">Across all connected servers</div></article>
            <article className="stat-card"><div className="stat-top"><span>Bot status</span><div className="stat-icon green"><Activity size={17} /></div></div><div className="stat-value status-text">Not linked</div><div className="stat-foot">Live connection status appears here</div></article>
            <article className="stat-card"><div className="stat-top"><span>Automations</span><div className="stat-icon amber"><Zap size={17} /></div></div><div className="stat-value">—</div><div className="stat-foot">Active workflows across servers</div></article>
          </section>

          <section className="servers-section"><div className="section-heading"><div><h2>Your servers</h2><p>Choose a server to manage its bot settings and tools.</p></div><span className="count-chip">0 SERVERS</span></div><div className="empty-state"><div className="empty-graphic"><div className="empty-ring ring-one" /><div className="empty-ring ring-two" /><div className="empty-center"><Bot size={31} /></div><div className="float-icon float-one"><Users size={15} /></div><div className="float-icon float-two"><ShieldCheck size={15} /></div><div className="float-icon float-three"><Sparkles size={15} /></div></div><h3>Your communities will show up here</h3><p>Sign in with Discord to see the servers you manage and where this bot is installed. You’ll only see servers where your Discord permissions allow management.</p><div className="empty-note"><LockKeyhole size={14} /> Discord sign-in and server permissions are part of the next setup step.</div></div></section>

          <section className="bottom-grid" id="tools"><article className="quick-card"><div className="quick-icon"><Sparkles size={18} /></div><div><h3>AI-powered management</h3><p>Configure how your assistant understands requests and manages each server.</p><span className="coming-label">COMING IN THE NEXT PHASE</span></div></article><article className="quick-card"><div className="quick-icon blue-bg"><ShieldCheck size={18} /></div><div><h3>Built around permissions</h3><p>Every management action will be checked against your Discord role and server permissions.</p><span className="coming-label">SECURITY FIRST</span></div></article></section>
          <footer className="footer"><span>CONTROL CENTER <b>·</b> EARLY ACCESS</span><span>Designed for safer server management</span></footer>
        </div>
      </section>
    </main>
  );
}
