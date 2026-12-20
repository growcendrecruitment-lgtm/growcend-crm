import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, UserPlus, Users, Briefcase, PhoneCall, HeartHandshake, RotateCcw,
  FileEdit, BarChart3, KeyRound, ShieldAlert, Plug, LogOut, Menu, X, Database, MessageCircle
} from 'lucide-react';
import { api, getToken, setToken } from './api';
import { AppCtx, Card, Badge, go } from './ui';
import Login from './Login';
import CandidateRegForm from './CandidateRegForm';
import { CandidateDatabase, CandidateProfile } from './CandidateViews';
import DemandsManager from './DemandsManager';
import FormEditor from './FormEditor';
import { CallingReports, EmployeeLogins, ActivityLogsView, IntegrationsSettings } from './ReportsAndAdmin';
import { ROLE_INFO } from './constants.js';
import logoImg from './logo.png';

// Role-based Navigation (Section 13A, 13B, 13C, Editor, Counsellor, Super Admin)
function getNavForRole(role) {
  if (role === 'new_lead_telecaller') {
    return [
      { path: '/', label: 'Dashboard', icon: LayoutDashboard },
      { path: '/register', label: 'New Candidate Registration', icon: UserPlus },
      { path: '/view/new_leads', label: 'New Leads', icon: Users },
      { path: '/view/pending_followups', label: 'My Pending Calls', icon: PhoneCall },
      { path: '/view/missed_calls', label: 'Missed / Not Answered', icon: PhoneCall },
      { path: '/view/interested', label: 'Interested Candidates', icon: Users },
      { path: '/view/not_interested', label: 'Not Interested Candidates', icon: Users },
      { path: '/view/whatsapp_pending', label: 'WhatsApp Link Status', icon: MessageCircle },
      { path: '/reports', label: 'My Calling Reports', icon: BarChart3 }
    ];
  }
  if (role === 'relationship_officer') {
    return [
      { path: '/', label: 'Dashboard', icon: LayoutDashboard },
      { path: '/view/relationship', label: 'Candidate Relationship List', icon: HeartHandshake },
      { path: '/view/my_assigned', label: 'My Assigned Candidates', icon: Users },
      { path: '/view/pending_followups', label: 'Pending Follow-ups', icon: PhoneCall },
      { path: '/view/demand_calling', label: 'New Demand Matching Updates', icon: Briefcase },
      { path: '/demands', label: 'Active Job Demands', icon: Briefcase },
      { path: '/reports', label: 'My Calling Reports', icon: BarChart3 }
    ];
  }
  if (role === 'job_demand_telecaller') {
    return [
      { path: '/', label: 'Dashboard', icon: LayoutDashboard },
      { path: '/view/new_demand_leads', label: 'New Demand Leads', icon: PhoneCall },
      { path: '/view/old_demand_matches', label: 'Old Database Matches', icon: Database },
      { path: '/view/demand_calling', label: 'Active Demand-wise List', icon: Briefcase },
      { path: '/view/followup', label: 'Telecaller Follow-up Queue', icon: RotateCcw },
      { path: '/view/assigned_counsellor', label: 'Assigned to Counsellor', icon: Users },
      { path: '/view/interested', label: 'Interested Candidates', icon: Users },
      { path: '/view/not_interested', label: 'Not Interested Candidates', icon: Users },
      { path: '/demands', label: 'Active Job Demands', icon: Briefcase },
      { path: '/reports', label: 'My Calling Reports', icon: BarChart3 }
    ];
  }
  if (role === 'editor') {
    return [
      { path: '/', label: 'Job Demand Management', icon: Briefcase },
      { path: '/form-editor', label: 'Form & Trade Editor', icon: FileEdit },
      { path: '/activity', label: 'Edit History & Logs', icon: ShieldAlert }
    ];
  }
  if (role === 'counsellor') {
    return [
      { path: '/', label: 'My Assigned Candidates', icon: Users },
      { path: '/view/followup', label: 'Returned Follow-ups', icon: RotateCcw },
      { path: '/demands', label: 'Active Job Demands', icon: Briefcase },
      { path: '/reports', label: 'My Reports', icon: BarChart3 }
    ];
  }
  // super_admin
  return [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/register', label: 'New Candidate Registration', icon: UserPlus },
    { path: '/view/all', label: 'Central Candidate Database', icon: Database },
    { path: '/view/demand_calling', label: 'Job Demand Calling Queue', icon: PhoneCall },
    { path: '/view/relationship', label: 'Candidate Relationship Queue', icon: HeartHandshake },
    { path: '/view/followup', label: 'Telecaller Follow-up Queue', icon: RotateCcw },
    { path: '/view/assigned_counsellor', label: 'Assigned to Counsellor', icon: Users },
    { path: '/demands', label: 'Job Demand Management', icon: Briefcase },
    { path: '/form-editor', label: 'Form & Trade Editor', icon: FileEdit },
    { path: '/reports', label: 'Calling Reports', icon: BarChart3 },
    { path: '/users', label: 'Employee Logins', icon: KeyRound },
    { path: '/integrations', label: 'WhatsApp & Telephony API', icon: Plug },
    { path: '/activity', label: 'Activity Logs', icon: ShieldAlert }
  ];
}

function DashboardHome() {
  const { user } = useContext(AppCtx);
  const [s, setS] = useState(null);
  useEffect(() => { api('/candidates/stats').then(setS).catch(() => {}); }, []);

  if (user.role === 'editor') return <DemandsManager />;
  if (user.role === 'counsellor') return <CandidateDatabase defaultView="my_assigned" title="My Assigned Candidates (Counsellor)" />;

  const tiles = s ? [
    { label: 'Total Candidates', value: s.total, tone: 'text-blue-900', to: '/view/all' },
    { label: 'Active Job Demands', value: s.activeDemands, tone: 'text-emerald-700', to: '/demands' },
    { label: 'Demand Calling Queue', value: s.demandCalling, tone: 'text-emerald-700', to: '/view/demand_calling' },
    { label: 'Relationship Queue (CRO)', value: s.relationship, tone: 'text-blue-700', to: '/view/relationship' },
    { label: 'Telecaller Follow-up', value: s.followup, tone: 'text-amber-700', to: '/view/followup' },
    { label: 'Assigned to Counsellor', value: s.counsellor, tone: 'text-purple-700', to: '/view/assigned_counsellor' },
    { label: 'Old Candidate Database', value: s.oldDb, tone: 'text-slate-700', to: '/view/old_database' },
    { label: 'My Calls Today', value: s.myTodayCalls, tone: 'text-blue-900', to: '/reports' }
  ] : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Welcome, {user.name}</h2>
          <p className="text-xs text-slate-500">{ROLE_INFO[user.role]?.label} · {ROLE_INFO[user.role]?.desc}</p>
        </div>
        {user.role === 'job_demand_telecaller' && (
          <Badge tone="blue">Priority: {user.callingPriority === 'old_database' ? 'Old Database First' : 'New Demand Leads First'}</Badge>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((t) => (
          <button key={t.label} onClick={() => go(t.to)} className="bg-white rounded-xl border border-slate-200 p-4 text-left hover:border-blue-400 shadow-sm transition">
            <div className="text-xs text-slate-500 font-medium">{t.label}</div>
            <div className={`text-2xl font-extrabold mt-1 ${t.tone}`}>{t.value}</div>
          </button>
        ))}
      </div>

      <Card title="Quick Overview">
        <p className="text-xs text-slate-600 leading-relaxed">
          <b>Phase 1 Live Workflow:</b> New Lead Telecallers register candidates (with auto-staff & duplicate check) → CRM automatically checks Active Job Demands by Trade → Matched candidates route to <b>Job Demand Calling Queue</b>, unmatched candidates route to <b>Candidate Relationship Queue</b> → Interested candidates are assigned to <b>Counsellor</b>, and any returned leads go to <b>Telecaller Follow-up Queue</b> with full permanent calling history.
        </p>
      </Card>
    </div>
  );
}

function useHashRoute() {
  const read = () => (window.location.hash.replace(/^#/, '') || '/');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const f = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return route;
}

export default function FlycendCRM() {
  const [user, setUser] = useState(null);
  const [whatsappChannelUrl, setWhatsappChannelUrl] = useState('');
  const [checking, setChecking] = useState(!!getToken());

  useEffect(() => {
    if (getToken()) {
      api('/auth/me')
        .then((d) => { setUser(d.user); setWhatsappChannelUrl(d.whatsappChannelUrl || ''); })
        .catch(() => setToken(null))
        .finally(() => setChecking(false));
    }
    const onLogout = () => setUser(null);
    window.addEventListener('growcend-logout', onLogout);
    return () => window.removeEventListener('growcend-logout', onLogout);
  }, []);

  if (checking) return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Loading Flycend CRM…</div>;
  if (!user) return <Login onLogin={setUser} />;
  return <Shell user={user} whatsappChannelUrl={whatsappChannelUrl} onLogout={() => { setToken(null); setUser(null); go('/'); }} />;
}

function Shell({ user, whatsappChannelUrl, onLogout }) {
  const route = useHashRoute();
  const [toast, setToast] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const notify = useCallback((msg, type = 'ok') => setToast({ msg, type, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.type === 'error' ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const ctx = useMemo(() => ({ user, notify, whatsappChannelUrl }), [user, notify, whatsappChannelUrl]);
  const nav = getNavForRole(user.role);
  const parts = route.split('/').filter(Boolean);

  let page;
  if (parts[0] === 'candidate' && parts[1]) page = <CandidateProfile key={parts[1]} id={parts[1]} />;
  else if (parts[0] === 'register') page = <CandidateRegForm />;
  else if (parts[0] === 'view' && parts[1]) page = <CandidateDatabase key={parts[1]} defaultView={parts[1]} title={nav.find((n) => n.path === route)?.label || 'Candidate Database'} />;
  else if (parts[0] === 'demands') page = <DemandsManager />;
  else if (parts[0] === 'form-editor') page = <FormEditor />;
  else if (parts[0] === 'reports') page = <CallingReports />;
  else if (parts[0] === 'users') page = <EmployeeLogins />;
  else if (parts[0] === 'integrations') page = <IntegrationsSettings />;
  else if (parts[0] === 'activity') page = <ActivityLogsView />;
  else page = <DashboardHome />;

  return (
    <AppCtx.Provider value={ctx}>
      <div className="min-h-screen bg-slate-100 font-sans text-slate-800 flex flex-col">
        <header className="bg-blue-900 text-white shadow-md px-3 sm:px-6 py-2.5 flex justify-between items-center sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button className="lg:hidden" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
            <img src={logoImg} alt="Flycend International Manpower" className="w-11 h-11 rounded-full bg-white p-0.5 object-contain shrink-0 shadow-sm" />
            <div>
              <h1 className="text-sm sm:text-base font-extrabold tracking-wide">FLYCEND INTERNATIONAL MANPOWER</h1>
              <p className="text-[10px] sm:text-xs text-blue-200 hidden sm:block">Flycend International Manpower CRM — Phase 1</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right hidden md:block">
              <p className="text-xs text-blue-200">{user.name}</p>
              <p className="text-xs font-bold text-amber-300">{ROLE_INFO[user.role]?.label}</p>
            </div>
            <button onClick={onLogout} className="bg-blue-800 border border-blue-600 rounded-md px-3 py-1.5 text-xs flex items-center gap-1.5 hover:bg-blue-700">
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </header>

        <div className="flex flex-1">
          <aside className={`${menuOpen ? 'block' : 'hidden'} lg:block fixed lg:static inset-y-0 top-[64px] left-0 z-20 w-64 bg-white border-r overflow-y-auto`}>
            <nav className="p-3 space-y-1">
              {nav.map(({ path, label, icon: Icon }) => {
                const active = route === path;
                return (
                  <button key={path} onClick={() => { go(path); setMenuOpen(false); }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium ${active ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                    <Icon className="w-4 h-4 shrink-0" /> <span className="flex-1 text-left">{label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          <main className="flex-1 min-w-0 p-3 sm:p-6">{page}</main>
        </div>

        {toast && (
          <div className={`fixed bottom-4 right-4 left-4 sm:left-auto z-50 max-w-md shadow-lg rounded-lg px-4 py-3 text-xs sm:text-sm flex justify-between gap-3 ${toast.type === 'error' ? 'bg-rose-700 text-white' : 'bg-emerald-700 text-white'}`}>
            <span>{toast.msg}</span><button onClick={() => setToast(null)}>✕</button>
          </div>
        )}
      </div>
    </AppCtx.Provider>
  );
}
