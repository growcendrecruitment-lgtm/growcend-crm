import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, UserPlus, Users, Briefcase, PhoneCall, HeartHandshake,
  FileEdit, BarChart3, KeyRound, ShieldAlert, Plug, LogOut, Menu, X, Database,
  ClipboardList, CheckCircle2, Clock, UserX
} from 'lucide-react';
import { api, getToken, setToken } from './api';
import { AppCtx, Card, go } from './ui';
import Login from './Login';
import CandidateRegForm, { NewLeadMySummary } from './CandidateRegForm';
import { CandidateDatabase, CandidateProfile, OldDatabaseByDemand } from './CandidateViews';
import DemandsManager from './DemandsManager';
import FormEditor from './FormEditor';
import { CallingReports, EmployeeLogins, ActivityLogsView, IntegrationsSettings } from './ReportsAndAdmin';
import { ROLE_INFO } from './constants.js';
import logoImg from './logo.png';

// Exact Role-Based Dashboards per Telecaller Dashboard Requirements
function getNavForRole(role) {
  // 1. New Lead Caller Dashboard — Registration, Quick Inquiry & Own Today Summary / Missed Calls
  if (role === 'new_lead_telecaller') {
    return [
      { path: '/', label: 'Full Candidate Registration Form', icon: UserPlus },
      { path: '/quick-inquiry', label: 'Quick Inquiry Only', icon: ClipboardList },
      { path: '/my-today', label: "My Today's Work & Missed Calls", icon: PhoneCall }
    ];
  }
  // 2. Candidate Relationship Officer Dashboard — 2 Candidate Lists + 2 Follow-up Options (NO Trade/Country sections)
  if (role === 'relationship_officer') {
    return [
      { path: '/', label: 'Active Demand – Not Interested', icon: UserX },
      { path: '/view/cro_no_demand', label: 'No Matching Demand Candidates', icon: HeartHandshake },
      { path: '/view/cro_pending_followups', label: 'Pending Follow-ups', icon: Clock },
      { path: '/view/cro_completed_followups', label: 'Completed Follow-ups', icon: CheckCircle2 }
    ];
  }
  // 3. Job Demand Caller Dashboard — ONLY 2 main options
  if (role === 'job_demand_telecaller') {
    return [
      { path: '/', label: 'New Matching Candidates', icon: PhoneCall },
      { path: '/old-db-demands', label: 'Old Database Calling', icon: Database }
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
      { path: '/demands', label: 'Active Job Demands', icon: Briefcase }
    ];
  }
  // Director / Super Admin — Grouped Telecaller Dashboard + Admin Controls
  return [
    { path: '/', label: 'Dashboard Overview', icon: LayoutDashboard },
    { section: 'TELECALLER DASHBOARD' },
    { path: '/register', label: 'New Lead: Full Registration', icon: UserPlus },
    { path: '/quick-inquiry', label: 'New Lead: Quick Inquiry', icon: ClipboardList },
    { path: '/view/cro_not_interested', label: 'CRO: Demand Not Interested', icon: UserX },
    { path: '/view/cro_no_demand', label: 'CRO: No Matching Demand', icon: HeartHandshake },
    { path: '/view/cro_pending_followups', label: 'CRO: Pending Follow-ups', icon: Clock },
    { path: '/view/cro_completed_followups', label: 'CRO: Completed Follow-ups', icon: CheckCircle2 },
    { path: '/view/my_new_matching', label: 'Demand Caller: New Matching', icon: PhoneCall },
    { path: '/old-db-demands', label: 'Demand Caller: Old DB Calling', icon: Database },
    { section: 'MANAGEMENT & ADMIN' },
    { path: '/view/all', label: 'Central Candidate Database', icon: Users },
    { path: '/demands', label: 'Job Demand Management', icon: Briefcase },
    { path: '/form-editor', label: 'Form & Trade Editor', icon: FileEdit },
    { path: '/users', label: 'User Management', icon: KeyRound },
    { path: '/reports', label: 'Calling Reports', icon: BarChart3 },
    { path: '/integrations', label: 'WhatsApp & Telephony API', icon: Plug },
    { path: '/activity', label: 'Activity Logs', icon: ShieldAlert }
  ];
}

function AdminDashboardHome() {
  const [s, setS] = useState(null);
  useEffect(() => { api('/candidates/stats').then(setS).catch(() => {}); }, []);

  const tiles = s ? [
    { label: 'Total Candidates', value: s.total, tone: 'text-blue-900', to: '/view/all' },
    { label: 'Active Job Demands', value: s.activeDemands, tone: 'text-emerald-700', to: '/demands' },
    { label: 'Job Demand Caller Queue', value: s.demandCalling, tone: 'text-emerald-700', to: '/view/my_new_matching' },
    { label: 'CRO: Active Demand Not Interested', value: s.croNotInterested, tone: 'text-rose-700', to: '/view/cro_not_interested' },
    { label: 'CRO: No Matching Demand', value: s.croNoDemand, tone: 'text-blue-700', to: '/view/cro_no_demand' },
    { label: 'CRO: Pending Follow-ups', value: s.croPendingFollowUps, tone: 'text-amber-700', to: '/view/cro_pending_followups' },
    { label: 'Assigned to Counsellor', value: s.counsellor, tone: 'text-purple-700', to: '/view/assigned_counsellor' },
    { label: 'My Calls Today', value: s.myTodayCalls, tone: 'text-slate-800', to: '/reports' }
  ] : [];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Flycend International Manpower — Director Dashboard</h2>
        <p className="text-xs text-slate-500">Telecaller Dashboard (New Lead Caller · Candidate Relationship Officer · Job Demand Caller) & Admin Control</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((t) => (
          <button key={t.label} onClick={() => go(t.to)} className="bg-white rounded-xl border border-slate-200 p-4 text-left hover:border-blue-400 shadow-sm transition">
            <div className="text-xs text-slate-500 font-medium">{t.label}</div>
            <div className={`text-2xl font-extrabold mt-1 ${t.tone}`}>{t.value}</div>
          </button>
        ))}
      </div>
      <Card title="Telecaller Workflow Summary">
        <p className="text-xs text-slate-600 leading-relaxed">
          <b>1. New Lead Caller</b> registers candidates → <b>2. Active Demand Match</b> distributes equally via <b>Round-Robin</b> to active <b>Job Demand Callers</b> (unmatched go to <b>CRO: No Matching Demand</b>) → <b>3. Calling Result</b>: Interested goes to <b>Counsellor</b>; Not Interested goes to <b>CRO: Active Demand Not Interested</b> with full declined demand details & 7-day automatic follow-up.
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

  const allowedPaths = new Set(nav.filter((n) => n.path).map((n) => n.path));
  const canOpenCandidate = user.role !== 'new_lead_telecaller';
  const isRouteAllowed = () => {
    if (user.role === 'super_admin') return true;
    if (parts[0] === 'candidate' && parts[1]) return canOpenCandidate;
    if (route === '/') return true;
    return allowedPaths.has(route);
  };

  let page;
  if (!isRouteAllowed()) {
    page = (
      <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-2 max-w-md mx-auto mt-10">
        <p className="text-sm font-bold text-rose-700">Access Restricted</p>
        <p className="text-xs text-slate-600">Aapke paas sirf <b>{ROLE_INFO[user.role]?.label}</b> dashboard ka access hai.</p>
      </div>
    );
  }
  else if (parts[0] === 'candidate' && parts[1]) page = <CandidateProfile key={parts[1]} id={parts[1]} />;
  else if (parts[0] === 'register') page = <CandidateRegForm key="full" initialMode="full" />;
  else if (parts[0] === 'quick-inquiry') page = <CandidateRegForm key="inquiry" initialMode="inquiry_only" />;
  else if (parts[0] === 'my-today') page = <NewLeadMySummary />;
  else if (parts[0] === 'old-db-demands') page = <OldDatabaseByDemand />;
  else if (parts[0] === 'view' && parts[1]) {
    const navMatch = nav.find((n) => n.path === route);
    page = <CandidateDatabase key={parts[1]} defaultView={parts[1]} title={navMatch?.label || 'Candidate List'} hideViewTabs={user.role !== 'super_admin'} />;
  }
  else if (parts[0] === 'demands') page = <DemandsManager />;
  else if (parts[0] === 'form-editor') page = <FormEditor />;
  else if (parts[0] === 'reports') page = <CallingReports />;
  else if (parts[0] === 'users') page = <EmployeeLogins />;
  else if (parts[0] === 'integrations') page = <IntegrationsSettings />;
  else if (parts[0] === 'activity') page = <ActivityLogsView />;
  else {
    // Default home page strictly based on Assigned Position
    if (user.role === 'new_lead_telecaller') page = <CandidateRegForm key="full" initialMode="full" />;
    else if (user.role === 'relationship_officer') page = <CandidateDatabase key="cro1" defaultView="cro_not_interested" title="Active Job Demand — Not Interested Candidates" hideViewTabs />;
    else if (user.role === 'job_demand_telecaller') page = <CandidateDatabase key="jdc1" defaultView="my_new_matching" title="New Matching Candidates (Assigned to You)" hideViewTabs />;
    else if (user.role === 'editor') page = <DemandsManager />;
    else if (user.role === 'counsellor') page = <CandidateDatabase key="cns" defaultView="my_assigned" title="My Assigned Candidates" hideViewTabs />;
    else page = <AdminDashboardHome />;
  }

  return (
    <AppCtx.Provider value={ctx}>
      <div className="min-h-screen bg-slate-100 font-sans text-slate-800 flex flex-col">
        <header className="bg-blue-900 text-white shadow-md px-3 sm:px-6 py-2.5 flex justify-between items-center sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button className="lg:hidden" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
            <img src={logoImg} alt="Flycend International Manpower" className="w-11 h-11 rounded-full bg-white p-0.5 object-contain shrink-0 shadow-sm" />
            <div>
              <h1 className="text-sm sm:text-base font-extrabold tracking-wide">FLYCEND INTERNATIONAL MANPOWER</h1>
              <p className="text-[10px] sm:text-xs text-blue-200 hidden sm:block">
                {ROLE_INFO[user.role]?.dept} — {ROLE_INFO[user.role]?.label}
              </p>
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
              {nav.map((item, idx) => {
                if (item.section) {
                  return <div key={idx} className="pt-3 pb-1 px-3 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">{item.section}</div>;
                }
                const Icon = item.icon;
                const active = route === item.path;
                return (
                  <button key={item.path} onClick={() => { go(item.path); setMenuOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium ${active ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                    <Icon className="w-4 h-4 shrink-0" /> <span className="flex-1 text-left">{item.label}</span>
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
