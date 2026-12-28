"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import BadWordsManager from "./components/BadWordsManager";
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Bot, Check, ChevronDown,
  CircleHelp, Clock3, Command, Crown, ExternalLink, FileText, Headphones,
  LayoutDashboard, LogOut, Menu, MessageSquare, MessageSquareText, Plus,
  RefreshCw, Search, Settings2, Shield, ShieldCheck, Sparkles, Ticket,
  Users, WandSparkles, X, Zap, ChartNoAxesCombined, SlidersHorizontal,
  Server, LockKeyhole, Palette, ScrollText, UserRound, Gauge, Hash, Languages
} from "lucide-react";


type Language = "en" | "ar";
const translations: Record<string, string> = {
"WORKSPACE":"مساحة العمل","MANAGEMENT":"الإدارة","INSIGHTS":"الإحصائيات","TOOLS":"الأدوات","SYSTEM":"النظام",
"Overview":"نظرة عامة","AI Manager":"مدير الذكاء الاصطناعي","Moderation":"الإشراف","Welcome & Members":"الترحيب والأعضاء","Tickets & Support":"التذاكر والدعم","Automations":"الأتمتة","Analytics":"التحليلات","Embed Studio":"استوديو الرسائل","Bot settings":"إعدادات البوت","Audit logs":"سجل النشاط",
"ACTIVE WORKSPACE":"مساحة العمل النشطة","Select a server":"اختر سيرفرًا","Server workspace":"مساحة السيرفر","No server selected":"لم يتم اختيار سيرفر","Connect Discord to load servers.":"اربط ديسكورد لعرض السيرفرات.",
"Need a hand?":"هل تحتاج مساعدة؟","Explore setup guides and project updates.":"اكتشف أدلة الإعداد وآخر تحديثات المشروع.","Documentation":"التوثيق","EARLY ACCESS":"نسخة مبكرة",
"Workspace":"مساحة العمل","DISCORD CONNECTED":"ديسكورد متصل","NOT CONNECTED":"غير متصل","Refresh":"تحديث","Account":"الحساب","Guest":"زائر","Not connected":"غير متصل","Account & preferences":"الحساب والتفضيلات","Dashboard settings":"إعدادات لوحة التحكم","Sign out":"تسجيل الخروج","Connect Discord":"ربط ديسكورد",
"Everything under control.":"كل شيء تحت السيطرة.","Your Discord communities, AI tools and server operations in one workspace.":"مجتمعات ديسكورد وأدوات الذكاء الاصطناعي وإدارة السيرفرات في مكان واحد.",
"MANAGEABLE SERVERS":"السيرفرات القابلة للإدارة","ACCOUNT STATUS":"حالة الحساب","BOT CONNECTION":"اتصال البوت","ACTIVE MODULES":"الأقسام المتاحة","DASHBOARD SECTIONS":"أقسام لوحة التحكم","Discord permissions verified":"تم التحقق من صلاحيات ديسكورد","Connected":"متصل","Offline":"غير متصل","Connect Discord to continue":"اربط ديسكورد للمتابعة","Not linked":"غير مرتبط","Bot API connection pending":"في انتظار ربط واجهة البوت","Bot API is responding":"واجهة البوت تستجيب","Checking bot API…":"جارٍ فحص واجهة البوت…","Bot API is unavailable":"واجهة البوت غير متاحة","Pages in dashboard":"صفحات لوحة التحكم","Dashboard modules available":"أقسام لوحة التحكم متاحة",
"Your Discord servers":"سيرفرات ديسكورد الخاصة بك","Choose a community to manage.":"اختر مجتمعًا لإدارته.","LOADING":"جارٍ التحميل","SERVERS":"سيرفرات","Loading Discord workspace…":"جارٍ تحميل مساحة ديسكورد…","Server owner":"مالك السيرفر","Manage Server permission":"صلاحية إدارة السيرفر","No manageable servers found":"لم يتم العثور على سيرفرات قابلة للإدارة","Your account has no servers with management permissions.":"حسابك لا يملك سيرفرات بصلاحيات الإدارة.","Sign in to load the servers you own or manage.":"سجّل الدخول لعرض السيرفرات التي تملكها أو تديرها.",
"Quick access":"وصول سريع","Jump into a management module.":"انتقل مباشرة إلى أحد أقسام الإدارة.","System status":"حالة النظام","Current dashboard connection.":"حالة اتصال لوحة التحكم حاليًا.","Discord OAuth":"تسجيل دخول ديسكورد","Bot API":"واجهة البوت","Live analytics":"الإحصائيات المباشرة","Awaiting integration":"في انتظار الربط","One workspace. Full control.":"مساحة واحدة. تحكم كامل.","Choose a server, then configure the tools from the sidebar.":"اختر سيرفرًا ثم اضبط الأدوات من القائمة الجانبية.","Explore AI Manager":"استكشف مدير الذكاء الاصطناعي",
"INTELLIGENCE":"الذكاء الاصطناعي","Control how your assistant understands requests and responds in your community.":"تحكم في طريقة فهم المساعد للطلبات وردوده داخل مجتمعك.","Assistant behavior":"سلوك المساعد","Core response preferences.":"التفضيلات الأساسية للردود.","AI assistant enabled":"تفعيل مساعد الذكاء الاصطناعي","Allow members to talk with the assistant.":"السماح للأعضاء بالتحدث مع المساعد.","Understand Arabic and English":"فهم العربية والإنجليزية","Detect the language and respond naturally.":"اكتشاف اللغة والرد بشكل طبيعي.","Use server context":"استخدام سياق السيرفر","Consider channel and server context when replying.":"مراعاة القنوات وسياق السيرفر عند الرد.","Mention users in replies":"منشن الأعضاء في الردود","Allow the assistant to mention members when relevant.":"السماح للمساعد بمنشن الأعضاء عند الحاجة.","Response configuration":"إعدادات الرد","Choose the assistant's default style.":"اختر أسلوب المساعد الافتراضي.","Default response language":"لغة الرد الافتراضية","Automatic detection":"اكتشاف تلقائي","Arabic":"العربية","English":"الإنجليزية","Response style":"أسلوب الرد","Balanced and helpful":"متوازن ومفيد","Concise":"مختصر","Detailed":"مفصل","Formal":"رسمي","Creativity":"مستوى الإبداع","Balanced":"متوازن","Precise":"دقيق","Creative":"إبداعي","Save preferences":"حفظ التفضيلات","AI capabilities":"قدرات الذكاء الاصطناعي","Feature availability in the bot.":"الميزات المتاحة في البوت.","Natural language commands":"أوامر باللغة الطبيعية","Interpret admin requests in plain language":"فهم طلبات الإدارة باللغة العادية","Image generation":"توليد الصور","Create and edit images from prompts":"إنشاء الصور وتعديلها من خلال الأوصاف","Image understanding":"فهم الصور","Ask questions about uploaded images":"طرح أسئلة حول الصور المرفوعة","Code assistance":"المساعدة البرمجية","Generate and explain code snippets":"إنشاء أجزاء برمجية وشرحها","BOT FEATURE":"ميزة في البوت",
"SERVER SAFETY":"حماية السيرفر","Configure moderation defaults and automated protection.":"اضبط إعدادات الإشراف والحماية التلقائية.","Moderation tools":"أدوات الإشراف","Enable the protections your server needs.":"فعّل وسائل الحماية التي يحتاجها سيرفرك.","Warnings system":"نظام التحذيرات","Track warnings and apply configured thresholds.":"تتبع التحذيرات وتطبيق العقوبات المحددة.","Anti-spam protection":"الحماية من السبام","Detect repeated or disruptive messages.":"اكتشاف الرسائل المتكررة أو المزعجة.","Anti-raid protection":"الحماية من الهجمات","Watch for unusual member joins.":"مراقبة الانضمامات غير المعتادة.","Link filtering":"تصفية الروابط","Review suspicious links and invites.":"مراجعة الروابط والدعوات المشبوهة.","Warning policy":"سياسة التحذيرات","Current policy values from the bot configuration.":"القيم الحالية لسياسة البوت.","3 warnings":"3 تحذيرات","6 warnings":"6 تحذيرات","9 warnings":"9 تحذيرات","30-minute timeout":"تايم أوت لمدة 30 دقيقة","Automatic ban":"حظر تلقائي","Warning policy is cumulative. These values are informational until connected to the bot settings API.":"التحذيرات تراكمية. هذه المعلومات للعرض فقط حتى يتم ربط إعدادات البوت.","Action defaults":"الإعدادات الافتراضية للإجراءات","Choose where moderation records should be sent.":"اختر مكان إرسال سجلات الإشراف.","Moderation log channel":"روم سجلات الإشراف","Select a channel":"اختر رومًا","#mod-logs":"#سجلات-الإشراف","#audit-logs":"#سجل-النشاط","Default timeout":"مدة التايم أوت الافتراضية","10 minutes":"10 دقائق","30 minutes":"30 دقيقة","1 hour":"ساعة","1 day":"يوم","DM notice to affected member":"إشعار خاص للعضو المعاقب","Enabled":"مفعّل","Disabled":"معطّل","Save moderation settings":"حفظ إعدادات الإشراف",
"COMMUNITY":"المجتمع","Build a consistent first impression for every new member.":"اصنع انطباعًا أوليًا جيدًا لكل عضو جديد.","Welcome message":"رسالة الترحيب","Customize the message new members receive.":"خصص الرسالة التي يستقبلها الأعضاء الجدد.","Welcome system enabled":"تفعيل نظام الترحيب","Welcome channel":"روم الترحيب","#welcome":"#الترحيب","Rules channel":"روم القوانين","#rules":"#القوانين","#server-guide":"#دليل-السيرفر","Welcome message template":"قالب رسالة الترحيب","Available variables:":"المتغيرات المتاحة:","Save welcome settings":"حفظ إعدادات الترحيب","Member experience":"تجربة الأعضاء","Optional onboarding features.":"ميزات اختيارية للأعضاء.","Send welcome DM":"إرسال ترحيب في الخاص","Send a private welcome message to new members.":"إرسال رسالة ترحيب خاصة للأعضاء الجدد.","Auto assign member role":"إضافة رتبة تلقائيًا","Give new members a default role.":"منح الأعضاء الجدد رتبة افتراضية.","Default member role":"رتبة العضو الافتراضية","@Member":"@عضو","@New Member":"@عضو جديد","Select a role":"اختر رتبة","Show member count in welcome":"عرض عدد الأعضاء في الترحيب","Include the current member count.":"إضافة عدد الأعضاء الحالي.",
"SUPPORT SYSTEM":"نظام الدعم","Organize member requests with a structured support flow.":"نظّم طلبات الأعضاء من خلال نظام دعم واضح.","Ticket panel":"لوحة التذاكر","Configure the entry point for support.":"اضبط نقطة بدء طلب الدعم.","Ticket system enabled":"تفعيل نظام التذاكر","Panel title":"عنوان اللوحة","Panel description":"وصف اللوحة","Tell members how your support works…":"اشرح للأعضاء طريقة عمل الدعم…","Panel channel":"روم لوحة التذاكر","#support":"#الدعم","#help-desk":"#مكتب-المساعدة","Save ticket panel":"حفظ لوحة التذاكر","Ticket workflow":"مسار التذكرة","Set defaults for ticket handling.":"حدد الإعدادات الافتراضية للتذاكر.","Ticket category":"تصنيف التذكرة","Select a category":"اختر تصنيفًا","Support":"الدعم","Member requests":"طلبات الأعضاء","Support team role":"رتبة فريق الدعم","@Support":"@الدعم","@Moderator":"@مشرف","Notify support team":"إشعار فريق الدعم","Close ticket with transcript":"إغلاق التذكرة مع نسخة المحادثة","Prepare a transcript when a ticket closes.":"إنشاء نسخة من المحادثة عند إغلاق التذكرة.","Ticket overview":"نظرة عامة على التذاكر","Live ticket data appears after bot API integration.":"ستظهر بيانات التذاكر بعد ربط واجهة البوت.","No live ticket data yet":"لا توجد بيانات مباشرة حتى الآن","The dashboard is waiting for the bot's ticket API.":"لوحة التحكم في انتظار واجهة التذاكر الخاصة بالبوت.",
"WORKFLOWS":"سير العمل","Set up repeatable server workflows and background actions.":"أنشئ إجراءات تلقائية متكررة داخل السيرفر.","Available automations":"الأتمتة المتاحة","Enable workflows for your server.":"فعّل عمليات سير العمل في سيرفرك.","Automatic role assignment":"إضافة رتبة تلقائيًا","Assign a role when a member joins.":"إضافة رتبة عند انضمام عضو.","Scheduled announcements":"إعلانات مجدولة","Publish prepared announcements on a schedule.":"نشر الإعلانات المُعدة في مواعيد محددة.","Inactive member reminders":"تذكير الأعضاء غير النشطين","Remind members about community updates.":"تذكير الأعضاء بتحديثات المجتمع.","Automatic message cleanup":"تنظيف الرسائل تلقائيًا","Clean up configured temporary messages.":"حذف الرسائل المؤقتة المحددة.","Create automation":"إنشاء أتمتة","Automation builder preview.":"معاينة منشئ الأتمتة.","When this happens":"عند حدوث هذا","A member joins":"عند انضمام عضو","A message is sent":"عند إرسال رسالة","A scheduled time arrives":"عند حلول موعد مجدول","Then do this":"نفّذ بعد ذلك","Assign a role":"إضافة رتبة","Send a message":"إرسال رسالة","Notify moderators":"إشعار المشرفين","Automation name":"اسم الأتمتة","e.g. New member onboarding":"مثال: إعداد العضو الجديد","Create workflow":"إنشاء سير عمل","Understand server activity and community growth.":"تابع نشاط السيرفر ونمو المجتمع.","MEMBER GROWTH":"نمو الأعضاء","MESSAGES":"الرسائل","TICKETS OPENED":"التذاكر المفتوحة","MODERATION ACTIONS":"إجراءات الإشراف","Waiting for live bot data":"في انتظار بيانات البوت المباشرة","Activity overview":"نظرة عامة على النشاط","Charts will populate when the bot analytics endpoint is connected.":"ستظهر الرسوم البيانية بعد ربط واجهة تحليلات البوت.","Last 14 days":"آخر 14 يومًا","NO DATA CONNECTED":"لا توجد بيانات متصلة",
"MESSAGE DESIGN":"تصميم الرسائل","Design clean Discord embeds with a live preview.":"صمم رسائل Discord مع معاينة مباشرة.","Embed editor":"محرر الرسائل","Edit the content and appearance.":"عدّل المحتوى والمظهر.","Embed title":"عنوان الرسالة","Announcement title":"عنوان الإعلان","Description":"الوصف","Write your message…":"اكتب رسالتك…","Footer text":"نص التذييل","Server name":"اسم السيرفر","Accent color":"اللون المميز","Image URL":"رابط الصورة","Save embed draft":"حفظ مسودة الرسالة","Live preview":"معاينة مباشرة","Approximate Discord embed appearance.":"معاينة تقريبية لشكل الرسالة في ديسكورد","Today at 12:00 PM":"اليوم الساعة 12:00 ظهرًا","Your embed description will appear here. Keep it clear and easy to read.":"سيظهر وصف رسالتك هنا. اجعله واضحًا وسهل القراءة.","Just now":"الآن",
"CONFIGURATION":"الإعدادات","Manage the dashboard's bot connection and server defaults.":"أدر اتصال البوت وإعدادات السيرفر الافتراضية.","Bot connection":"اتصال البوت","Connection status and identity.":"حالة الاتصال والهوية.","Discord AI Bot":"بوت ديسكورد الذكي","Bot API is not connected to this dashboard yet.":"لم يتم ربط واجهة البوت بلوحة التحكم بعد.","NOT LINKED":"غير مرتبط","Bot API endpoint":"عنوان واجهة البوت","https://your-bot-api.example.com":"https://عنوان-واجهة-البوت","Save connection details":"حفظ بيانات الاتصال","Dashboard preferences":"تفضيلات لوحة التحكم","Personal interface settings.":"إعدادات الواجهة الشخصية.","Compact layout":"واجهة مضغوطة","Use denser spacing in management views.":"استخدم مسافات أقل في صفحات الإدارة.","Show confirmation before risky actions":"تأكيد الإجراءات الحساسة قبل تنفيذها","Enable desktop notifications":"تفعيل إشعارات سطح المكتب","Dashboard language":"لغة لوحة التحكم",
"ACCOUNTABILITY":"المساءلة","Review important changes and moderation activity.":"راجع التغييرات المهمة وأنشطة الإشراف.","Recent activity":"النشاط الأخير","Filter and review actions performed in your server.":"ابحث وراجع الإجراءات التي تمت في سيرفرك.","Search activity…":"ابحث في النشاط…","Category":"التصنيف","All activity":"كل الأنشطة","Member events":"أحداث الأعضاء","Settings changes":"تغييرات الإعدادات","Time range":"الفترة الزمنية","Last 24 hours":"آخر 24 ساعة","Last 7 days":"آخر 7 أيام","Last 30 days":"آخر 30 يومًا","No audit events to display":"لا توجد أحداث لعرضها","Audit events will appear here after the dashboard is connected to the bot's event API.":"ستظهر أحداث السجل هنا بعد ربط لوحة التحكم بواجهة أحداث البوت.","You have unsaved changes in this section.":"لديك تغييرات غير محفوظة في هذا القسم.","Save changes":"حفظ التغييرات","Saving…":"جارٍ الحفظ…","All changes saved for this server.":"تم حفظ كل التغييرات لهذا السيرفر.","Something went wrong.":"حدث خطأ غير متوقع.","Couldn't load your session.":"تعذر تحميل جلستك.","Couldn't load your servers.":"تعذر تحميل السيرفرات."
};
function localizeDashboard(root: HTMLElement, language: Language) {
  const dict = translations;
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.nodeValue || "";
      const trimmed = raw.trim();
      if (language === "ar" && trimmed && dict[trimmed]) {
        node.nodeValue = raw.replace(trimmed, dict[trimmed]);
      } else if (language === "en" && trimmed) {
        const english = Object.keys(dict).find(key => dict[key] === trimmed);
        if (english) node.nodeValue = raw.replace(trimmed, english);
      }
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      for (const attr of ["placeholder", "title", "aria-label"]) {
        const value = el.getAttribute(attr);
        if (value) {
          if (language === "ar" && dict[value]) el.setAttribute(attr, dict[value]);
          if (language === "en") {
            const english = Object.keys(dict).find(key => dict[key] === value);
            if (english) el.setAttribute(attr, english);
          }
        }
      }
      Array.from(node.childNodes).forEach(walk);
    }
  };
  walk(root);
}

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

type SettingContextValue = { values: Record<string, string | boolean>; setValue: (key: string, value: string | boolean, defaultValue?: string | boolean) => void };
const SettingContext = createContext<SettingContextValue>({ values: {}, setValue: () => undefined });

function Toggle({ initial = false, label, detail }: { initial?: boolean; label: string; detail?: string }) {
  const { values, setValue } = useContext(SettingContext);
  const enabled = typeof values[label] === "boolean" ? values[label] as boolean : initial;
  return <div className="setting-row"><div className="setting-copy"><strong>{label}</strong>{detail && <span>{detail}</span>}</div><button type="button" data-setting={label} className={`toggle ${enabled ? "on" : ""}`} onClick={() => setValue(label, !enabled, initial)} aria-label={`Toggle ${label}`} aria-pressed={enabled}><i /></button></div>;
}

function Panel({ title, subtitle, icon: Icon, children, action }: { title: string; subtitle?: string; icon?: typeof Bot; children: ReactNode; action?: ReactNode }) {
  return <section className="panel"><div className="panel-heading"><div className="panel-title">{Icon && <span className="panel-icon"><Icon size={17}/></span>}<div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div></div>{action}</div>{children}</section>;
}

function SelectField({ label, options }: { label: string; options: string[] }) {
  const { values, setValue } = useContext(SettingContext);
  const selected = typeof values[label] === "string" && options.includes(values[label] as string) ? values[label] as string : options[0];
  return <label className="field"><span>{label}</span><select data-setting={label} value={selected} onChange={event => setValue(label, event.target.value, options[0])}>{options.map(o => <option key={o}>{o}</option>)}</select></label>;
}

function TextField({ label, placeholder, value }: { label: string; placeholder?: string; value?: string }) {
  const { values, setValue } = useContext(SettingContext);
  const current = typeof values[label] === "string" ? values[label] as string : value ?? "";
  return <label className="field"><span>{label}</span><input data-setting={label} value={current} onChange={event => setValue(label, event.target.value, value ?? "")} placeholder={placeholder}/></label>;
}

export default function Home() {
  const [user, setUser] = useState<DiscordUser | null>(null);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [selectedServer, setSelectedServer] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState<Section>("Overview");
  const [activeSectionReady, setActiveSectionReady] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [serverOpen, setServerOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState("");
  const [savedSettings, setSavedSettings] = useState<Record<string, string | boolean>>({});
  const [savingAll, setSavingAll] = useState(false);
  const [settings, setSettings] = useState<Record<string, string | boolean>>({});
  const [language, setLanguage] = useState<Language>("en");
  const [botApiStatus, setBotApiStatus] = useState<"checking" | "connected" | "offline">("checking");
  const [botApiError, setBotApiError] = useState("");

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

  useEffect(() => {
    if (!selectedServer) { setSettings({}); setSavedSettings({}); setBotApiStatus("offline"); return; }
    let cancelled = false;
    setSettings({});
    setSavedSettings({});
    fetch(`/api/bot/guilds/${selectedServer}/dashboard-config`, { cache: "no-store" })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Could not load saved settings."); if (!cancelled) { setSettings(data.config ?? {}); setSavedSettings(data.config ?? {}); } })
      .catch(reason => { if (!cancelled) showToast(reason instanceof Error ? reason.message : "Could not load saved settings."); });
    return () => { cancelled = true; };
  }, [selectedServer]);

  useEffect(() => {
    if (!selectedServer) { setBotApiStatus("offline"); return; }
    let cancelled = false;
    setBotApiStatus("checking");
    fetch("/api/bot/health", { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.connected) throw new Error(data.error || "Bot API is unavailable.");
        if (!cancelled) { setBotApiStatus("connected"); setBotApiError(""); }
      })
      .catch(error => { if (!cancelled) { setBotApiStatus("offline"); setBotApiError(error instanceof Error ? error.message : "Connection failed."); } });
    return () => { cancelled = true; };
  }, [selectedServer]);

  useEffect(() => {
    const saved = window.localStorage.getItem("controlhub-language");
    if (saved === "ar" || saved === "en") setLanguage(saved);
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem("controlhub-active-section");
    if (saved && nav.some(item => item.label === saved)) {
      setActive(saved as Section);
    }
    setActiveSectionReady(true);
  }, []);

  useEffect(() => {
    if (activeSectionReady) {
      window.localStorage.setItem("controlhub-active-section", active);
    }
  }, [active, activeSectionReady]);

  useEffect(() => {
    document.documentElement.lang = language === "ar" ? "ar" : "en";
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.body.dataset.language = language;
    const root = document.querySelector<HTMLElement>(".dashboard");
    if (!root) return;
    localizeDashboard(root, language);
    const observer = new MutationObserver(() => localizeDashboard(root as HTMLElement, language));
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
    return () => observer.disconnect();
  }, [language, loading, active, user, servers.length, selectedServer, accountOpen, mobileNav]);

  function toggleLanguage() {
    setLanguage(current => { const next = current === "en" ? "ar" : "en"; window.localStorage.setItem("controlhub-language", next); return next; });
  }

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

  function updateSetting(key: string, value: string | boolean, defaultValue?: string | boolean) {
    setSettings(current => {
      const next = { ...current };
      const hasSavedValue = Object.prototype.hasOwnProperty.call(savedSettings, key);
      if (hasSavedValue && savedSettings[key] === value) {
        next[key] = savedSettings[key];
      } else if (!hasSavedValue && defaultValue !== undefined && defaultValue === value) {
        delete next[key];
      } else {
        next[key] = value;
      }
      return next;
    });
  }

  function settingsEqual(left: Record<string, string | boolean>, right: Record<string, string | boolean>): boolean {
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    return leftKeys.length === rightKeys.length
      && leftKeys.every((key, index) => key === rightKeys[index] && left[key] === right[key]);
  }

  const hasUnsavedChanges = !settingsEqual(settings, savedSettings);

  async function saveAllSettings() {
    if (!selectedServer || savingAll) return;
    setSavingAll(true);
    const targetServer = selectedServer;
    const snapshot = { ...settings };
    try {
      const saveResponse = await fetch(`/api/bot/guilds/${targetServer}/dashboard-config`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: snapshot }),
        cache: "no-store",
      });
      const saveData = await saveResponse.json();
      if (!saveResponse.ok) throw new Error(saveData.error || "Could not save settings.");

      // Verify the persisted value through a fresh server read before showing success.
      const verifyResponse = await fetch(`/api/bot/guilds/${targetServer}/dashboard-config`, {
        method: "GET",
        cache: "no-store",
      });
      const verifyData = await verifyResponse.json();
      if (!verifyResponse.ok) throw new Error(verifyData.error || "Could not verify saved settings.");
      const verifiedConfig = verifyData.config as Record<string, string | boolean> | undefined;
      if (!verifiedConfig || !settingsEqual(verifiedConfig, snapshot)) {
        throw new Error("The server did not return the saved settings. Changes were not confirmed.");
      }

      if (selectedServer === targetServer) {
        setSavedSettings(verifiedConfig);
        setSettings(current => settingsEqual(current, snapshot) ? verifiedConfig : current);
      }
      showToast("Changes saved and verified for this server.");
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : "Could not save settings.");
    } finally {
      setSavingAll(false);
    }
  }

  function Overview() {
    return <>
      <div className="welcome-strip"><div><div className="eyebrow">CONTROL CENTER / OVERVIEW</div><h1>Everything under control.</h1><p>Your Discord communities, AI tools and server operations in one workspace.</p></div><div className="welcome-art"><div className="art-glow"/><Bot size={46}/><span className="art-spark spark-a">✦</span><span className="art-spark spark-b">✧</span></div></div>
      <div className="metric-grid">
        <div className="metric-card"><div className="metric-head"><span>MANAGEABLE SERVERS</span><Users size={17}/></div><strong>{user ? servers.length : "—"}</strong><small>Discord permissions verified</small></div>
        <div className="metric-card"><div className="metric-head"><span>ACCOUNT STATUS</span><ShieldCheck size={17}/></div><strong className="metric-word">{user ? "Connected" : "Offline"}</strong><small>{user ? user.username : "Connect Discord to continue"}</small></div>
        <div className="metric-card"><div className="metric-head"><span>BOT CONNECTION</span><Bot size={17}/></div><strong className={`metric-word ${botApiStatus === "connected" ? "" : "amber-text"}`}>{botApiStatus === "connected" ? "Connected" : botApiStatus === "checking" ? "Checking" : "Offline"}</strong><small>{botApiStatus === "connected" ? "Bot API is responding" : botApiStatus === "checking" ? "Checking bot API…" : (botApiError || "Bot API is unavailable")}</small></div>
        <div className="metric-card"><div className="metric-head"><span>DASHBOARD SECTIONS</span><Zap size={17}/></div><strong>10</strong><small>Dashboard modules available</small></div>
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
            <div className="status-line"><span className={`status-dot ${botApiStatus === "connected" ? "live" : "pending"}`}/><span>Bot API</span><b>{botApiStatus === "connected" ? "Connected" : botApiStatus === "checking" ? "Checking" : "Offline"}</b></div>
            <div className="status-line"><span className="status-dot pending"/><span>Live analytics</span><b>Awaiting integration</b></div>
          </Panel>
        </div>
      </div>
      <div className="bottom-note"><Sparkles size={17}/><div><strong>One workspace. Full control.</strong><span>Choose a server, then configure the tools from the sidebar.</span></div><button onClick={()=>setActive("AI Manager")}>Explore AI Manager <ArrowUpRight size={14}/></button></div>
    </>;
  }

  function ModuleContent() {
    switch(active) {
      case "AI Manager": return <><div className="module-intro"><div className="eyebrow">INTELLIGENCE</div><h1>AI Manager</h1><p>Control how your assistant understands requests and responds in your community.</p></div><div className="two-col"><Panel title="Assistant behavior" subtitle="Core response preferences." icon={WandSparkles}><Toggle initial label="AI assistant enabled" detail="Allow members to talk with the assistant."/><Toggle initial label="Understand Arabic and English" detail="Detect the language and respond naturally."/><Toggle label="Use server context" detail="Consider channel and server context when replying."/><Toggle label="Mention users in replies" detail="Allow the assistant to mention members when relevant."/></Panel><Panel title="Response configuration" subtitle="Choose the assistant's default style." icon={MessageSquare}><SelectField label="Default response language" options={["Automatic detection","Arabic","English"]}/><SelectField label="Response style" options={["Balanced and helpful","Concise","Detailed","Formal"]}/><SelectField label="Creativity" options={["Balanced","Precise","Creative"]}/></Panel></div><Panel title="AI capabilities" subtitle="Feature availability in the bot."><div className="capability-grid">{[["Natural language commands","Interpret admin requests in plain language",Sparkles],["Image generation","Create and edit images from prompts",Palette],["Image understanding","Ask questions about uploaded images",Search],["Code assistance","Generate and explain code snippets",Command]].map(([t,d,I]:any)=><div className="capability" key={t}><I size={19}/><strong>{t}</strong><span>{d}</span><em>BOT FEATURE</em></div>)}</div></Panel></>;
      case "Moderation": return <><div className="module-intro"><div className="eyebrow">SERVER SAFETY</div><h1>Moderation</h1><p>Configure moderation defaults and automated protection.</p></div><div className="two-col"><Panel title="Moderation tools" subtitle="Enable the protections your server needs." icon={ShieldCheck}><Toggle initial label="Warnings system" detail="Track warnings and apply configured thresholds."/><Toggle initial label="Anti-spam protection" detail="Detect repeated or disruptive messages."/><Toggle label="Anti-raid protection" detail="Watch for unusual member joins."/><Toggle label="Link filtering" detail="Review suspicious links and invites."/></Panel><Panel title="Warning policy" subtitle="Current policy values from the bot configuration." icon={LockKeyhole}><div className="policy-row"><strong>3 warnings</strong><span>30-minute timeout</span></div><div className="policy-row"><strong>6 warnings</strong><span>30-minute timeout</span></div><div className="policy-row"><strong>9 warnings</strong><span className="danger-text">Automatic ban</span></div><div className="policy-foot">Warning policy is cumulative. These values are informational until connected to the bot settings API.</div></Panel></div><Panel title="Action defaults" subtitle="Choose where moderation records should be sent." icon={ScrollText}><div className="form-grid"><SelectField label="Moderation log channel" options={["Select a channel","#mod-logs","#audit-logs"]}/><SelectField label="Default timeout" options={["10 minutes","30 minutes","1 hour","1 day"]}/><SelectField label="DM notice to affected member" options={["Enabled","Disabled"]}/></div></Panel><BadWordsManager guildId={selectedServer} onNotice={showToast}/></>;
      case "Welcome & Members": return <><div className="module-intro"><div className="eyebrow">COMMUNITY</div><h1>Welcome & Members</h1><p>Build a consistent first impression for every new member.</p></div><div className="two-col"><Panel title="Welcome message" subtitle="Customize the message new members receive." icon={Users}><Toggle initial label="Welcome system enabled"/><SelectField label="Welcome channel" options={["Select a channel","#welcome","#general"]}/><SelectField label="Rules channel" options={["Select a channel","#rules","#server-guide"]}/><label className="field"><span>Welcome message template</span><textarea data-setting="Welcome message template" value={String(settings["Welcome message template"] ?? "Welcome {user} to {server}!\nPlease read the rules: {rules}")} onChange={event => updateSetting("Welcome message template", event.target.value, "Welcome {user} to {server}!\nPlease read the rules: {rules}")} rows={4}/></label><div className="token-hint">Available variables: {"{user}"} · {"{username}"} · {"{server}"} · {"{member_count}"} · {"{rules}"}</div></Panel><Panel title="Member experience" subtitle="Optional onboarding features." icon={UserRound}><Toggle label="Send welcome DM" detail="Send a private welcome message to new members."/><Toggle label="Auto assign member role" detail="Give new members a default role."/><SelectField label="Default member role" options={["@Member","@New Member","Select a role"]}/><Toggle label="Show member count in welcome" detail="Include the current member count."/></Panel></div></>;
      case "Tickets & Support": return <><div className="module-intro"><div className="eyebrow">SUPPORT SYSTEM</div><h1>Tickets & Support</h1><p>Organize member requests with a structured support flow.</p></div><div className="two-col"><Panel title="Ticket panel" subtitle="Configure the entry point for support." icon={Ticket}><Toggle initial label="Ticket system enabled"/><TextField label="Panel title" value="Need help? Open a ticket"/><TextField label="Panel description" placeholder="Tell members how your support works…"/><SelectField label="Panel channel" options={["Select a channel","#support","#help-desk"]}/></Panel><Panel title="Ticket workflow" subtitle="Set defaults for ticket handling." icon={Headphones}><SelectField label="Ticket category" options={["Select a category","Support","Member requests"]}/><SelectField label="Support team role" options={["Select a role","@Support","@Moderator"]}/><Toggle initial label="Notify support team"/><Toggle label="Close ticket with transcript" detail="Prepare a transcript when a ticket closes."/></Panel></div><Panel title="Ticket overview" subtitle="Live ticket data appears after bot API integration."><div className="empty-inline compact"><Ticket size={23}/><strong>No live ticket data yet</strong><p>The dashboard is waiting for the bot's ticket API.</p></div></Panel></>;
      case "Automations": return <><div className="module-intro"><div className="eyebrow">WORKFLOWS</div><h1>Automations</h1><p>Set up repeatable server workflows and background actions.</p></div><div className="two-col"><Panel title="Available automations" subtitle="Enable workflows for your server." icon={Zap}><Toggle label="Automatic role assignment" detail="Assign a role when a member joins."/><Toggle label="Scheduled announcements" detail="Publish prepared announcements on a schedule."/><Toggle label="Inactive member reminders" detail="Remind members about community updates."/><Toggle label="Automatic message cleanup" detail="Clean up configured temporary messages."/></Panel><Panel title="Create automation" subtitle="Automation builder preview." icon={Plus}><SelectField label="When this happens" options={["A member joins","A message is sent","A scheduled time arrives"]}/><SelectField label="Then do this" options={["Assign a role","Send a message","Notify moderators"]}/><TextField label="Automation name" placeholder="e.g. New member onboarding"/></Panel></div></>;
      case "Analytics": return <><div className="module-intro"><div className="eyebrow">INSIGHTS</div><h1>Analytics</h1><p>Understand server activity and community growth.</p></div><div className="metric-grid analytics-metrics">{[["MEMBER GROWTH","—"],["MESSAGES","—"],["TICKETS OPENED","—"],["MODERATION ACTIONS","—"]].map(([a,b])=><div className="metric-card" key={a}><div className="metric-head"><span>{a}</span><ChartNoAxesCombined size={17}/></div><strong>{b}</strong><small>Waiting for live bot data</small></div>)}</div><Panel title="Activity overview" subtitle="Charts will populate when the bot analytics endpoint is connected." icon={Activity}><div className="chart-placeholder"><div className="chart-grid-lines"/><div className="chart-bars">{[28,46,37,65,52,78,44,88,62,73,49,94,57,76].map((h,i)=><i key={i} style={{height:`${h}%`}}/>)}</div><div className="chart-caption"><span>Last 14 days</span><span>NO DATA CONNECTED</span></div></div></Panel></>;
      case "Embed Studio": return <><div className="module-intro"><div className="eyebrow">MESSAGE DESIGN</div><h1>Embed Studio</h1><p>Design clean Discord embeds with a live preview.</p></div><div className="embed-layout"><Panel title="Embed editor" subtitle="Edit the content and appearance." icon={Palette}><TextField label="Embed title" placeholder="Announcement title"/><label className="field"><span>Description</span><textarea data-setting="Description" value={String(settings["Description"] ?? "")} onChange={event => updateSetting("Description", event.target.value, "")} rows={5} placeholder="Write your message…"/></label><div className="form-grid"><TextField label="Footer text" placeholder="Server name"/><label className="field"><span>Accent color</span><input data-setting="Accent color" type="color" value={String(settings["Accent color"] ?? "#8b5cf6")} onChange={event => updateSetting("Accent color", event.target.value, "#8b5cf6")}/></label></div><TextField label="Image URL" placeholder="https://…"/></Panel><Panel title="Live preview" subtitle="Approximate Discord embed appearance." icon={MessageSquareText}><div className="discord-preview"><div className="preview-user"><span className="mini-bot"><Bot size={13}/></span><strong>Server Bot</strong><small>BOT</small><span>Today at 12:00 PM</span></div><div className="preview-embed"><b>Announcement title</b><p>Your embed description will appear here. Keep it clear and easy to read.</p><div className="preview-footer">Server name · Just now</div></div></div></Panel></div></>;
      case "Bot settings": return <><div className="module-intro"><div className="eyebrow">CONFIGURATION</div><h1>Bot settings</h1><p>Manage the dashboard's bot connection and server defaults.</p></div><div className="two-col"><Panel title="Bot connection" subtitle="Live connection status." icon={Bot}><div className="connection-card"><span className="connection-icon"><Bot size={24}/></span><div><strong>Discord AI Bot</strong><small>{botApiStatus === "checking" ? "Checking connection…" : botApiStatus === "connected" ? `Connected to ${selected?.name ?? "server"}` : (botApiError || "Bot API is offline or not configured.")}</small></div><span className={botApiStatus === "connected" ? "badge-live" : "badge-pending"}>{botApiStatus === "connected" ? "CONNECTED" : botApiStatus === "checking" ? "CHECKING" : "OFFLINE"}</span></div><button className="save-button" onClick={() => { setBotApiStatus("checking"); fetch("/api/bot/health", { cache: "no-store" }).then(async response => { const data = await response.json(); if (!response.ok || !data.connected) throw new Error(data.error || "Connection failed."); setBotApiStatus("connected"); setBotApiError(""); }).catch(error => { setBotApiStatus("offline"); setBotApiError(error instanceof Error ? error.message : "Connection failed."); }); }}>Check connection <RefreshCw size={15}/></button></Panel><Panel title="Dashboard preferences" subtitle="Personal interface settings." icon={SlidersHorizontal}><Toggle initial label="Compact layout" detail="Use denser spacing in management views."/><Toggle initial label="Show confirmation before risky actions"/><Toggle label="Enable desktop notifications"/><SelectField label="Dashboard language" options={["English","العربية"]}/></Panel></div></>;
      case "Audit logs": return <><div className="module-intro"><div className="eyebrow">ACCOUNTABILITY</div><h1>Audit logs</h1><p>Review important changes and moderation activity.</p></div><Panel title="Recent activity" subtitle="Filter and review actions performed in your server." icon={ScrollText} action={<button className="outline-button" onClick={() => showToast("Audit log refresh is not connected yet.")}><RefreshCw size={14}/> Refresh</button>}><div className="audit-filters"><label className="search-field"><Search size={15}/><input placeholder="Search activity…"/></label><SelectField label="Category" options={["All activity","Moderation","Member events","Settings changes"]}/><SelectField label="Time range" options={["Last 24 hours","Last 7 days","Last 30 days"]}/></div><div className="empty-inline compact"><FileText size={24}/><strong>No audit events to display</strong><p>Audit events will appear here after the dashboard is connected to the bot's event API.</p></div></Panel></>;
      default: return null;
    }
  }

  return <main className="dashboard" data-language={language}>
    <aside className={`sidebar ${mobileNav ? "mobile-open" : ""}`}>
      <div className="brand"><div className="brand-symbol"><Bot size={22}/></div><div><strong>CONTROL<span>HUB</span></strong><small>DISCORD AI PLATFORM</small></div><button className="mobile-close" onClick={()=>setMobileNav(false)}><X size={18}/></button></div>
      <div className="server-switch-wrap"><span className="side-caption">ACTIVE WORKSPACE</span><button className="server-switch" onClick={()=>setServerOpen(v=>!v)}><span className="guild-avatar small">{selectedIcon ? <img src={selectedIcon} alt=""/> : selected?.name?.slice(0,1) || "D"}</span><span className="guild-info"><strong>{selected?.name || "Select a server"}</strong><small>{selected ? "Server workspace" : "No server selected"}</small></span><ChevronDown size={15}/></button>{serverOpen && <div className="server-dropdown">{servers.map(s=><button key={s.id} onClick={()=>{setSelectedServer(s.id);setServerOpen(false);}}>{s.name}{selectedServer===s.id&&<Check size={14}/>}</button>)}{!servers.length&&<span>Connect Discord to load servers.</span>}</div>}</div>
      <nav className="side-nav">{["WORKSPACE","MANAGEMENT","INSIGHTS","TOOLS","SYSTEM"].map(group=><div className="nav-group" key={group}><span className="side-caption">{group}</span>{nav.filter(n=>n.group===group).map(({label,icon:Icon})=><button key={label} className={`nav-link ${active===label?"active":""}`} onClick={()=>{setActive(label);setMobileNav(false);}}><Icon size={17}/><span>{label}</span>{label==="AI Manager"&&<i className="nav-tag">AI</i>}</button>)}</div>)}</nav>
      <div className="sidebar-footer"><div className="help-box"><span className="help-bubble"><CircleHelp size={16}/></span><strong>Need a hand?</strong><p>Explore setup guides and project updates.</p><a href="https://github.com/zain-87-ddr/discord-ai-bot" target="_blank" rel="noreferrer">Documentation <ExternalLink size={12}/></a></div><div className="sidebar-meta"><span>CONTROLHUB</span><span>EARLY ACCESS</span></div></div>
    </aside>
    {mobileNav && <button className="mobile-scrim" onClick={()=>setMobileNav(false)} aria-label="Close menu"/>}
    <section className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="mobile-menu" onClick={()=>setMobileNav(true)}><Menu size={19}/></button><div className="crumbs"><span>Workspace</span><i>/</i><strong>{active}</strong></div></div><div className="topbar-right"><button className="language-switch" onClick={toggleLanguage} title="Change language"><Languages size={15}/><span>{language === "en" ? "العربية" : "English"}</span></button><span className="connection-indicator"><i/>{user?"DISCORD CONNECTED":"NOT CONNECTED"}</span><button className="top-icon" onClick={()=>void loadSession()} title="Refresh"><RefreshCw size={16}/></button><div className="account-wrap"><button className="account-trigger" onClick={()=>setAccountOpen(v=>!v)} aria-expanded={accountOpen}>{avatarUrl?<img src={avatarUrl} alt="Discord avatar"/>:<span className="avatar-fallback"><UserRound size={17}/></span>}<span className="account-name">{user?.global_name||user?.username||"Account"}</span><ChevronDown size={14}/></button>{accountOpen&&<div className="account-menu"><div className="account-menu-head">{avatarUrl?<img src={avatarUrl} alt=""/>:<span className="avatar-fallback"><UserRound size={17}/></span>}<div><strong>{user?.global_name||user?.username||"Guest"}</strong><small>{user? `@${user.username}`:"Not connected"}</small></div></div><div className="account-menu-divider"/><button onClick={()=>{setActive("Bot settings");setAccountOpen(false);}}><UserRound size={15}/> Account & preferences</button><button onClick={()=>{setActive("Bot settings");setAccountOpen(false);}}><Settings2 size={15}/> Dashboard settings</button>{user?<button className="signout-menu" onClick={()=>void logout()}><LogOut size={15}/> Sign out</button>:<a href="/api/auth/discord"><Plus size={15}/> Connect Discord</a>}</div>}</div></div></header>
      <div className="content-wrap">
        {error&&<div className="error-banner">{error}</div>}
        {hasUnsavedChanges && <div className="unsaved-bar"><button type="button" className={`save-glass-button ${savingAll ? "is-saving" : ""}`} onClick={() => void saveAllSettings()} disabled={savingAll} aria-label={savingAll ? "Saving changes" : "Save changes"} title={savingAll ? "Saving…" : "Save changes"}>{savingAll ? <RefreshCw size={17}/> : <Check size={17}/>}</button></div>}
        <SettingContext.Provider value={{ values: settings, setValue: updateSetting }}>
          {active==="Overview"?<Overview/>:<ModuleContent/>}
        </SettingContext.Provider>
        <footer className="page-footer"><span>© 2026 CONTROLHUB <b>·</b> DISCORD AI PLATFORM</span><span>Built for smarter community management</span></footer>
      </div>
    </section>
    {toast&&<div className="toast"><Check size={16}/>{toast}</div>}
  </main>;
}
