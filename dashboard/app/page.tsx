"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Bot, Check, ChevronDown,
  CircleHelp, Clock3, Command, Crown, ExternalLink, FileText, Headphones,
  LayoutDashboard, LogOut, Menu, MessageSquare, MessageSquareText, Plus,
  RefreshCw, Search, Settings2, Shield, ShieldCheck, Sparkles, Ticket,
  Users, WandSparkles, X, Zap, ChartNoAxesCombined, SlidersHorizontal,
  Server, LockKeyhole, Palette, ScrollText, UserRound, Gauge, Hash
} from "lucide-react";

type DiscordUser = { id: string; username: string; global_name?: string | null; avatar?: string | null };
type ServerItem = { id: string; name: string; icon: string | null; owner: boolean };
type Section = "Overview" | "AI Manager" | "Moderation" | "Welcome & Members" | "Tickets & Support" | "Automations" | "Analytics" | "Embed Studio" | "Bot settings" | "Audit logs";

const nav: { label: Section; icon: typeof LayoutDashboard; group: string }[] = [
  { label: "Overview", icon: LayoutDashboard, group: "WORKSPACE" },
  { label: "AI Manager", icon: Sparkles, group: "MANAGEMENT" },
  { label: "Moderation", icon: ShieldCheck, group: "MANAGEMENT" },
  { label: "Welcome & Members", icon: Users, group: "MANAGEMENT" },
  { label: "Tickets & Support", icon: Headphones, group: "MANAGEMENT" },
  { label: "Automations", icon: Zap, group: "MANAGEMENT" },
  { label: "Analytics", icon: ChartNoAxesCombined, group: "INSIGHTS" },
  { label: "Embed Studio", icon: MessageSquareText, group: "TOOLS" },
  { label: "Bot settings", icon: Settings2, group: "SYSTEM" },
  { label: "Audit logs", icon: ScrollText, group: "SYSTEM" },
];

function Toggle({ initial = false, label, detail }: { initial?: boolean; label: string; detail?: string }) {
  const [enabled, setEnabled] = useState(initial);
  return <div className="setting-row"><div className="setting-copy"><strong>{label}</strong>{detail && <span>{detail}</span>}</div><button className={`toggle ${enabled ? "on" : ""}`} onClick={() => setEnabled(v => !v)} aria-label={`Toggle ${label}`} aria-pressed={enabled}><i /></button></div>;
}

function Panel({ title, subtitle, icon: Icon, children, action }: { title: string; subtitle?: string; icon?: typeof Bot; children: ReactNode; action?: ReactNode }) {
  return <section className="panel"><div className="panel-heading"><div className="panel-title">{Icon && <span className="panel-icon"><Icon size={17}/></span>}<div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div></div>{action}</div>{children}</section>;
}

function SelectField({ label, options }: { label: string; options: string[] }) {
  return <label className="field"><span>{label}</span><select defaultValue={options[0]}>{options.map(o => <option key={o}>{o}</option>)}</select></label>;
}

function TextField({ label, placeholder, value }: { label: string; placeholder?: string; value?: string }) {
  return <label className="field"><span>{label}</span><input defaultValue={value} placeholder={placeholder}/></label>;
}

export default function Home() {
  const [user, setUser] = useState<DiscordUser | null>(null);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [selectedServer, setSelectedServer] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState<Section>("Overview");
  const [accountOpen, setAccountOpen] = useState(false);
  const [serverOpen, setServerOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState("");

  async function loadSession() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't load your session.");
      setUser(data.user ?? null);
      if (data.user) {
        const serverResponse = await fetch("/api/servers", { cache: "no-store" });
        const serverData = await serverResponse.json();
        if (!serverResponse.ok) throw new Error(serverData.error || "Couldn't load your servers.");
        const list = serverData.servers ?? [];
        setServers(list);
        setSelectedServer(current => list.some((s: ServerItem) => s.id === current) ? current : list[0]?.id ?? "");
      } else { setServers([]); setSelectedServer(""); }
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void loadSession(); }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null); setServers([]); setSelectedServer(""); setActive("Overview"); setAccountOpen(false);
  }

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3200);
  }

  const selected = useMemo(() => servers.find(s => s.id === selectedServer), [servers, selectedServer]);
  const avatarUrl = user?.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128` : null;
  const selectedIcon = selected?.icon ? `https://cdn.discordapp.com/icons/${selected.id}/${selected.icon}.png?size=96` : null;

  function saveNotice() { showToast("تم تجهيز عناصر التحكم. ربطها بإعدادات البوت الفعلية هو الخطوة التالية."); }

  function Overview() {
    return <>
      <div className="welcome-strip"><div><div className="eyebrow">CONTROL CENTER / OVERVIEW</div><h1>Everything under control.</h1><p>Your Discord communities, AI tools and server operations in one workspace.</p></div><div className="welcome-art"><div className="art-glow"/><Bot size={46}/><span className="art-spark spark-a">✦</span><span className="art-spark spark-b">✧</span></div></div>
      <div className="metric-grid">
        <div className="metric-card"><div className="metric-head"><span>MANAGEABLE SERVERS</span><Users size={17}/></div><strong>{user ? servers.length : "—"}</strong><small>Discord permissions verified</small></div>
        <div className="metric-card"><div className="metric-head"><span>ACCOUNT STATUS</span><ShieldCheck size={17}/></div><strong className="metric-word">{user ? "Connected" : "Offline"}</strong><small>{user ? user.username : "Connect Discord to continue"}</small></div>
        <div className="metric-card"><div className="metric-head"><span>BOT CONNECTION</span><Bot size={17}/></div><strong className="metric-word amber-text">Not linked</strong><small>Bot API connection pending</small></div>
        <div className="metric-card"><div className="metric-head"><span>ACTIVE MODULES</span><Zap size={17}/></div><strong>10</strong><small>Dashboard modules available</small></div>
      </div>
      <div className="overview-columns">
        <Panel title="Your Discord servers" subtitle="Choose a community to manage." icon={Server} action={<span className="subtle-count">{loading ? "LOADING" : `${servers.length} SERVERS`}</span>}>
          {loading ? <div className="loading-line"><span className="spinner"/>Loading Discord workspace…</div> : servers.length ? <div className="server-list">{servers.map(server => <button key={server.id} className={`server-row ${selectedServer === server.id ? "selected" : ""}`} onClick={() => { setSelectedServer(server.id); showToast(`Selected ${server.name}`); }}><span className="guild-avatar">{server.icon ? <img src={`https://cdn.discordapp.com/icons/${server.id}/${server.icon}.png?size=96`} alt=""/> : server.name.slice(0,1).toUpperCase()}</span><span className="guild-info"><strong>{server.name}</strong><small>{server.owner ? "Server owner" : "Manage Server permission"}</small></span>{selectedServer === server.id ? <Check size={17}/> : <ArrowUpRight size={16}/>}</button>)}</div> : <div className="empty-inline"><Server size={25}/><strong>{user ? "No manageable servers found" : "Connect your Discord account"}</strong><p>{user ? "Your account has no servers with management permissions." : "Sign in to load the servers you own or manage."}</p>{!user && <a className="primary-button" href="/api/auth/discord"><LockKeyhole size={15}/> Connect Discord</a>}</div>}
        </Panel>
        <div className="stack-panels">
          <Panel title="Quick access" subtitle="Jump into a management module." icon={Command}>
            <div className="quick-links">{nav.slice(1,5).map(({label,icon:Icon})=><button key={label} onClick={()=>setActive(label)}><Icon size={16}/><span>{label}</span><ArrowUpRight size={14}/></button>)}</div>
          </Panel>
          <Panel title="System status" subtitle="Current dashboard connection." icon={Gauge}>
            <div className="status-line"><span className="status-dot live"/><span>Discord OAuth</span><b>{user ? "Connected" : "Not connected"}</b></div>
            <div className="status-line"><span className="status-dot pending"/><span>Bot API</span><b>Not linked</b></div>
            <div className="status-line"><span className="status-dot pending"/><span>Live analytics</span><b>Awaiting integration</b></div>
          </Panel>
        </div>
      </div>
      <div className="bottom-note"><Sparkles size={17}/><div><strong>One workspace. Full control.</strong><span>Choose a server, then configure the tools from the sidebar.</span></div><button onClick={()=>setActive("AI Manager")}>Explore AI Manager <ArrowUpRight size={14}/></button></div>
    </>;
  }

  function ModuleContent() {
    switch(active) {
      case "AI Manager": return <><div className="module-intro"><div className="eyebrow">INTELLIGENCE</div><h1>AI Manager</h1><p>Control how your assistant understands requests and responds in your community.</p></div><div className="two-col"><Panel title="Assistant behavior" subtitle="Core response preferences." icon={WandSparkles}><Toggle initial label="AI assistant enabled" detail="Allow members to talk with the assistant."/><Toggle initial label="Understand Arabic and English" detail="Detect the language and respond naturally."/><Toggle label="Use server context" detail="Consider channel and server context when replying."/><Toggle label="Mention users in replies" detail="Allow the assistant to mention members when relevant."/></Panel><Panel title="Response configuration" subtitle="Choose the assistant's default style." icon={MessageSquare}><SelectField label="Default response language" options={["Automatic detection","Arabic","English"]}/><SelectField label="Response style" options={["Balanced and helpful","Concise","Detailed","Formal"]}/><SelectField label="Creativity" options={["Balanced","Precise","Creative"]}/><button className="save-button" onClick={saveNotice}>Save preferences <Check size={15}/></button></Panel></div><Panel title="AI capabilities" subtitle="Feature availability in the bot."><div className="capability-grid">{[["Natural language commands","Interpret admin requests in plain language",Sparkles],["Image generation","Create and edit images from prompts",Palette],["Image understanding","Ask questions about uploaded images",Search],["Code assistance","Generate and explain code snippets",Command]].map(([t,d,I]:any)=><div className="capability" key={t}><I size={19}/><strong>{t}</strong><span>{d}</span><em>BOT FEATURE</em></div>)}</div></Panel></>;
      case "Moderation": return <><div className="module-intro"><div className="eyebrow">SERVER SAFETY</div><h1>Moderation</h1><p>Configure moderation defaults and automated protection.</p></div><div className="two-col"><Panel title="Moderation tools" subtitle="Enable the protections your server needs." icon={ShieldCheck}><Toggle initial label="Warnings system" detail="Track warnings and apply configured thresholds."/><Toggle initial label="Anti-spam protection" detail="Detect repeated or disruptive messages."/><Toggle label="Anti-raid protection" detail="Watch for unusual member joins."/><Toggle label="Link filtering" detail="Review suspicious links and invites."/></Panel><Panel title="Warning policy" subtitle="Current policy values from the bot configuration." icon={LockKeyhole}><div className="policy-row"><strong>3 warnings</strong><span>30-minute timeout</span></div><div className="policy-row"><strong>6 warnings</strong><span>30-minute timeout</span></div><div className="policy-row"><strong>9 warnings</strong><span className="danger-text">Automatic ban</span></div><div className="policy-foot">Warning policy is cumulative. These values are informational until connected to the bot settings API.</div></Panel></div><Panel title="Action defaults" subtitle="Choose where moderation records should be sent." icon={ScrollText}><div className="form-grid"><SelectField label="Moderation log channel" options={["Select a channel","#mod-logs","#audit-logs"]}/><SelectField label="Default timeout" options={["10 minutes","30 minutes","1 hour","1 day"]}/><SelectField label="DM notice to affected member" options={["Enabled","Disabled"]}/></div><button className="save-button" onClick={saveNotice}>Save moderation settings <Check size={15}/></button></Panel></>;
      case "Welcome & Members": return <><div className="module-intro"><div className="eyebrow">COMMUNITY</div><h1>Welcome & Members</h1><p>Build a consistent first impression for every new member.</p></div><div className="two-col"><Panel title="Welcome message" subtitle="Customize the message new members receive." icon={Users}><Toggle initial label="Welcome system enabled"/><SelectField label="Welcome channel" options={["Select a channel","#welcome","#general"]}/><SelectField label="Rules channel" options={["Select a channel","#rules","#server-guide"]}/><label className="field"><span>Welcome message template</span><textarea defaultValue={"Welcome {user} to {server}!\nPlease read the rules: {rules}"} rows={4}/></label><div className="token-hint">Available variables: {"{user}"} · {"{username}"} · {"{server}"} · {"{member_count}"} · {"{rules}"}</div><button className="save-button" onClick={saveNotice}>Save welcome settings <Check size={15}/></button></Panel><Panel title="Member experience" subtitle="Optional onboarding features." icon={UserRound}><Toggle label="Send welcome DM" detail="Send a private welcome message to new members."/><Toggle label="Auto assign member role" detail="Give new members a default role."/><SelectField label="Default member role" options={["@Member","@New Member","Select a role"]}/><Toggle label="Show member count in welcome" detail="Include the current member count."/></Panel></div></>;
      case "Tickets & Support": return <><div className="module-intro"><div className="eyebrow">SUPPORT SYSTEM</div><h1>Tickets & Support</h1><p>Organize member requests with a structured support flow.</p></div><div className="two-col"><Panel title="Ticket panel" subtitle="Configure the entry point for support." icon={Ticket}><Toggle initial label="Ticket system enabled"/><TextField label="Panel title" value="Need help? Open a ticket"/><TextField label="Panel description" placeholder="Tell members how your support works…"/><SelectField label="Panel channel" options={["Select a channel","#support","#help-desk"]}/><button className="save-button" onClick={saveNotice}>Save ticket panel <Check size={15}/></button></Panel><Panel title="Ticket workflow" subtitle="Set defaults for ticket handling." icon={Headphones}><SelectField label="Ticket category" options={["Select a category","Support","Member requests"]}/><SelectField label="Support team role" options={["Select a role","@Support","@Moderator"]}/><Toggle initial label="Notify support team"/><Toggle label="Close ticket with transcript" detail="Prepare a transcript when a ticket closes."/></Panel></div><Panel title="Ticket overview" subtitle="Live ticket data appears after bot API integration."><div className="empty-inline compact"><Ticket size={23}/><strong>No live ticket data yet</strong><p>The dashboard is waiting for the bot's ticket API.</p></div></Panel></>;
      case "Automations": return <><div className="module-intro"><div className="eyebrow">WORKFLOWS</div><h1>Automations</h1><p>Set up repeatable server workflows and background actions.</p></div><div className="two-col"><Panel title="Available automations" subtitle="Enable workflows for your server." icon={Zap}><Toggle label="Automatic role assignment" detail="Assign a role when a member joins."/><Toggle label="Scheduled announcements" detail="Publish prepared announcements on a schedule."/><Toggle label="Inactive member reminders" detail="Remind members about community updates."/><Toggle label="Automatic message cleanup" detail="Clean up configured temporary messages."/></Panel><Panel title="Create automation" subtitle="Automation builder preview." icon={Plus}><SelectField label="When this happens" options={["A member joins","A message is sent","A scheduled time arrives"]}/><SelectField label="Then do this" options={["Assign a role","Send a message","Notify moderators"]}/><TextField label="Automation name" placeholder="e.g. New member onboarding"/><button className="save-button" onClick={saveNotice}>Create workflow <Plus size={15}/></button></Panel></div></>;
      case "Analytics": return <><div className="module-intro"><div className="eyebrow">INSIGHTS</div><h1>Analytics</h1><p>Understand server activity and community growth.</p></div><div className="metric-grid analytics-metrics">{[["MEMBER GROWTH","—"],["MESSAGES","—"],["TICKETS OPENED","—"],["MODERATION ACTIONS","—"]].map(([a,b])=><div className="metric-card" key={a}><div className="metric-head"><span>{a}</span><ChartNoAxesCombined size={17}/></div><strong>{b}</strong><small>Waiting for live bot data</small></div>)}</div><Panel title="Activity overview" subtitle="Charts will populate when the bot analytics endpoint is connected." icon={Activity}><div className="chart-placeholder"><div className="chart-grid-lines"/><div className="chart-bars">{[28,46,37,65,52,78,44,88,62,73,49,94,57,76].map((h,i)=><i key={i} style={{height:`${h}%`}}/>)}</div><div className="chart-caption"><span>Last 14 days</span><span>NO DATA CONNECTED</span></div></div></Panel></>;
      case "Embed Studio": return <><div className="module-intro"><div className="eyebrow">MESSAGE DESIGN</div><h1>Embed Studio</h1><p>Design clean Discord embeds with a live preview.</p></div><div className="embed-layout"><Panel title="Embed editor" subtitle="Edit the content and appearance." icon={Palette}><TextField label="Embed title" placeholder="Announcement title"/><label className="field"><span>Description</span><textarea rows={5} placeholder="Write your message…"/></label><div className="form-grid"><TextField label="Footer text" placeholder="Server name"/><label className="field"><span>Accent color</span><input type="color" defaultValue="#8b5cf6"/></label></div><TextField label="Image URL" placeholder="https://…"/><button className="save-button" onClick={saveNotice}>Save embed draft <Check size={15}/></button></Panel><Panel title="Live preview" subtitle="Approximate Discord embed appearance." icon={MessageSquareText}><div className="discord-preview"><div className="preview-user"><span className="mini-bot"><Bot size={13}/></span><strong>Server Bot</strong><small>BOT</small><span>Today at 12:00 PM</span></div><div className="preview-embed"><b>Announcement title</b><p>Your embed description will appear here. Keep it clear and easy to read.</p><div className="preview-footer">Server name · Just now</div></div></div></Panel></div></>;
      case "Bot settings": return <><div className="module-intro"><div className="eyebrow">CONFIGURATION</div><h1>Bot settings</h1><p>Manage the dashboard's bot connection and server defaults.</p></div><div className="two-col"><Panel title="Bot connection" subtitle="Connection status and identity." icon={Bot}><div className="connection-card"><span className="connection-icon"><Bot size={24}/></span><div><strong>Discord AI Bot</strong><small>Bot API is not connected to this dashboard yet.</small></div><span className="badge-pending">NOT LINKED</span></div><TextField label="Bot API endpoint" placeholder="https://your-bot-api.example.com"/><button className="save-button" onClick={saveNotice}>Save connection details <Check size={15}/></button></Panel><Panel title="Dashboard preferences" subtitle="Personal interface settings." icon={SlidersHorizontal}><Toggle initial label="Compact layout" detail="Use denser spacing in management views."/><Toggle initial label="Show confirmation before risky actions"/><Toggle label="Enable desktop notifications"/><SelectField label="Dashboard language" options={["English","العربية"]}/></Panel></div></>;
      case "Audit logs": return <><div className="module-intro"><div className="eyebrow">ACCOUNTABILITY</div><h1>Audit logs</h1><p>Review important changes and moderation activity.</p></div><Panel title="Recent activity" subtitle="Filter and review actions performed in your server." icon={ScrollText} action={<button className="outline-button" onClick={saveNotice}><RefreshCw size={14}/> Refresh</button>}><div className="audit-filters"><label className="search-field"><Search size={15}/><input placeholder="Search activity…"/></label><SelectField label="Category" options={["All activity","Moderation","Member events","Settings changes"]}/><SelectField label="Time range" options={["Last 24 hours","Last 7 days","Last 30 days"]}/></div><div className="empty-inline compact"><FileText size={24}/><strong>No audit events to display</strong><p>Audit events will appear here after the dashboard is connected to the bot's event API.</p></div></Panel></>;
      default: return null;
    }
  }

  return <main className="dashboard">
    <aside className={`sidebar ${mobileNav ? "mobile-open" : ""}`}>
      <div className="brand"><div className="brand-symbol"><Bot size={22}/></div><div><strong>CONTROL<span>HUB</span></strong><small>DISCORD AI PLATFORM</small></div><button className="mobile-close" onClick={()=>setMobileNav(false)}><X size={18}/></button></div>
      <div className="server-switch-wrap"><span className="side-caption">ACTIVE WORKSPACE</span><button className="server-switch" onClick={()=>setServerOpen(v=>!v)}><span className="guild-avatar small">{selectedIcon ? <img src={selectedIcon} alt=""/> : selected?.name?.slice(0,1) || "D"}</span><span className="guild-info"><strong>{selected?.name || "Select a server"}</strong><small>{selected ? "Server workspace" : "No server selected"}</small></span><ChevronDown size={15}/></button>{serverOpen && <div className="server-dropdown">{servers.map(s=><button key={s.id} onClick={()=>{setSelectedServer(s.id);setServerOpen(false);}}>{s.name}{selectedServer===s.id&&<Check size={14}/>}</button>)}{!servers.length&&<span>Connect Discord to load servers.</span>}</div>}</div>
      <nav className="side-nav">{["WORKSPACE","MANAGEMENT","INSIGHTS","TOOLS","SYSTEM"].map(group=><div className="nav-group" key={group}><span className="side-caption">{group}</span>{nav.filter(n=>n.group===group).map(({label,icon:Icon})=><button key={label} className={`nav-link ${active===label?"active":""}`} onClick={()=>{setActive(label);setMobileNav(false);}}><Icon size={17}/><span>{label}</span>{label==="AI Manager"&&<i className="nav-tag">AI</i>}</button>)}</div>)}</nav>
      <div className="sidebar-footer"><div className="help-box"><span className="help-bubble"><CircleHelp size={16}/></span><strong>Need a hand?</strong><p>Explore setup guides and project updates.</p><a href="https://github.com/zain-87-ddr/discord-ai-bot" target="_blank" rel="noreferrer">Documentation <ExternalLink size={12}/></a></div><div className="sidebar-meta"><span>CONTROLHUB</span><span>EARLY ACCESS</span></div></div>
    </aside>
    {mobileNav && <button className="mobile-scrim" onClick={()=>setMobileNav(false)} aria-label="Close menu"/>}
    <section className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="mobile-menu" onClick={()=>setMobileNav(true)}><Menu size={19}/></button><div className="crumbs"><span>Workspace</span><i>/</i><strong>{active}</strong></div></div><div className="topbar-right"><span className="connection-indicator"><i/>{user?"DISCORD CONNECTED":"NOT CONNECTED"}</span><button className="top-icon" onClick={()=>void loadSession()} title="Refresh"><RefreshCw size={16}/></button><div className="account-wrap"><button className="account-trigger" onClick={()=>setAccountOpen(v=>!v)} aria-expanded={accountOpen}>{avatarUrl?<img src={avatarUrl} alt="Discord avatar"/>:<span className="avatar-fallback"><UserRound size={17}/></span>}<span className="account-name">{user?.global_name||user?.username||"Account"}</span><ChevronDown size={14}/></button>{accountOpen&&<div className="account-menu"><div className="account-menu-head">{avatarUrl?<img src={avatarUrl} alt=""/>:<span className="avatar-fallback"><UserRound size={17}/></span>}<div><strong>{user?.global_name||user?.username||"Guest"}</strong><small>{user? `@${user.username}`:"Not connected"}</small></div></div><div className="account-menu-divider"/><button onClick={()=>{setActive("Bot settings");setAccountOpen(false);}}><UserRound size={15}/> Account & preferences</button><button onClick={()=>{setActive("Bot settings");setAccountOpen(false);}}><Settings2 size={15}/> Dashboard settings</button>{user?<button className="signout-menu" onClick={()=>void logout()}><LogOut size={15}/> Sign out</button>:<a href="/api/auth/discord"><Plus size={15}/> Connect Discord</a>}</div>}</div></div></header>
      <div className="content-wrap">
        {error&&<div className="error-banner">{error}</div>}
        {active==="Overview"?<Overview/>:<ModuleContent/>}
        <footer className="page-footer"><span>© 2026 CONTROLHUB <b>·</b> DISCORD AI PLATFORM</span><span>Built for smarter community management</span></footer>
      </div>
    </section>
    {toast&&<div className="toast"><Check size={16}/>{toast}</div>}
  </main>;
}
