import React, { useCallback, useContext, useEffect, useState } from 'react';
import { BarChart3, KeyRound, ShieldAlert, Plug, Save } from 'lucide-react';
import { api } from './api';
import { AppCtx, Btn, Card, Badge, Empty, fmtDateTime } from './ui';
import { ROLE_INFO, ROLES, CALLING_PRIORITIES } from './constants.js';

// ---------- 1. CALLING REPORTS (Section 16.2 & 21) ----------
export function CallingReports() {
  const { user, notify } = useContext(AppCtx);
  const [period, setPeriod] = useState('daily');
  const [data, setData] = useState(null);

  const load = useCallback(() => {
    api(`/reports/calling?period=${period}`).then(setData).catch((e) => notify(e.message, 'error'));
  }, [period, notify]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-900" /> {user.role === 'super_admin' ? 'Company Calling Reports' : 'My Calling Reports'}
          </h2>
          <p className="text-xs text-slate-500">
            {user.role === 'super_admin' ? 'Employee-wise, Demand-wise, New vs Old Database calling metrics.' : 'Private report showing only your own calling records.'}
          </p>
        </div>
        <div className="flex gap-1.5">
          {[['daily', 'Today (Daily)'], ['monthly', 'This Month']].map(([k, l]) => (
            <button key={k} onClick={() => setPeriod(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${period === k ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {!data ? <Empty>Loading reports…</Empty> : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card><div className="text-xs text-slate-500">Period</div><div className="font-bold text-sm mt-1">{data.from} to {data.to}</div></Card>
            <Card><div className="text-xs text-slate-500">New Lead Calls</div><div className="text-2xl font-extrabold text-blue-900">{data.newLeadCalls}</div></Card>
            <Card><div className="text-xs text-slate-500">Old Database Calls</div><div className="text-2xl font-extrabold text-amber-600">{data.oldDbCalls}</div></Card>
            <Card><div className="text-xs text-slate-500">Total Logged Calls</div><div className="text-2xl font-extrabold text-emerald-700">{data.recentCalls?.length || 0}</div></Card>
          </div>

          <Card title="Employee-wise Calling Summary">
            {!data.byEmployee?.length ? <p className="text-xs text-slate-500">No calls in this period.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b">
                    <tr>
                      <th className="p-2">Employee</th>
                      <th className="p-2">Role</th>
                      <th className="p-2 text-right">Total Calls</th>
                      <th className="p-2 text-right">Answered</th>
                      <th className="p-2 text-right">Missed / Busy</th>
                      <th className="p-2 text-right">Interested</th>
                      <th className="p-2 text-right">Not Interested</th>
                      <th className="p-2 text-right">Follow-ups</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.byEmployee.map((r) => (
                      <tr key={r._id || r.employeeName}>
                        <td className="p-2 font-bold">{r.employeeName}</td>
                        <td className="p-2">{ROLE_INFO[r.employeeRole]?.label || r.employeeRole}</td>
                        <td className="p-2 text-right font-bold">{r.totalCalls}</td>
                        <td className="p-2 text-right text-emerald-700">{r.answered}</td>
                        <td className="p-2 text-right text-amber-700">{r.missed}</td>
                        <td className="p-2 text-right text-blue-900 font-bold">{r.interested}</td>
                        <td className="p-2 text-right text-rose-700">{r.notInterested}</td>
                        <td className="p-2 text-right">{r.followUps}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Demand-wise Calling Summary">
            {!data.byDemand?.length ? <p className="text-xs text-slate-500">No demand-specific calls in this period.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b">
                    <tr><th className="p-2">Job Demand</th><th className="p-2 text-right">Calls</th><th className="p-2 text-right">Interested</th><th className="p-2 text-right">Not Interested</th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.byDemand.map((d) => (
                      <tr key={d._id}>
                        <td className="p-2 font-semibold">{d.demandLabel || 'Demand'}</td>
                        <td className="p-2 text-right font-bold">{d.totalCalls}</td>
                        <td className="p-2 text-right text-emerald-700">{d.interested}</td>
                        <td className="p-2 text-right text-rose-700">{d.notInterested}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

// ---------- 2. EMPLOYEE LOGINS & ROLES (Section 2 & 15) ----------
export function EmployeeLogins() {
  const { notify } = useContext(AppCtx);
  const [users, setUsers] = useState([]);
  const [f, setF] = useState({ name: '', username: '', password: '', role: 'new_lead_telecaller', callingPriority: 'new_leads', phone: '', extension: '' });

  const load = useCallback(() => {
    api('/users').then(setUsers).catch((e) => notify(e.message, 'error'));
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/users/create', { method: 'POST', body: f });
      notify(`Login created for ${f.name}`);
      setF({ name: '', username: '', password: '', role: 'new_lead_telecaller', callingPriority: 'new_leads', phone: '', extension: '' });
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const toggleActive = async (u) => {
    try {
      await api(`/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } });
      notify(`${u.name} ${!u.active ? 'enabled' : 'disabled'}`);
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
        <KeyRound className="w-5 h-5 text-blue-900" /> Employee Logins & Role Assignment
      </h2>

      <Card title="Create New Employee Account (6 Telecallers + Editor + Counsellor — Expandable Anytime)">
        <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required placeholder="Employee Name (e.g. New Lead Telecaller 1)" className="border rounded-lg p-2" />
          <input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required placeholder="User ID / Username (lowercase)" className="border rounded-lg p-2" />
          <input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required placeholder="Password (min 6 chars)" className="border rounded-lg p-2" />
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} className="border rounded-lg p-2 bg-white">
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
          </select>
          {f.role === 'job_demand_telecaller' && (
            <select value={f.callingPriority} onChange={(e) => setF({ ...f, callingPriority: e.target.value })} className="border rounded-lg p-2 bg-white">
              {CALLING_PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          )}
          <input value={f.extension} onChange={(e) => setF({ ...f, extension: e.target.value })} placeholder="Cloud Telephony Extension (Optional)" className="border rounded-lg p-2" />
          <div className="sm:col-span-3 flex justify-end"><Btn type="submit">Create Login</Btn></div>
        </form>
      </Card>

      <Card title={`Active & Inactive Employee Accounts (${users.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b">
              <tr><th className="p-2">Name</th><th className="p-2">Username</th><th className="p-2">Role</th><th className="p-2">Priority / Ext</th><th className="p-2">Status</th><th className="p-2 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-2 font-bold">{u.name}</td>
                  <td className="p-2 font-mono">{u.username}</td>
                  <td className="p-2"><Badge tone="blue">{ROLE_INFO[u.role]?.label || u.role}</Badge></td>
                  <td className="p-2 text-slate-500">{u.role === 'job_demand_telecaller' ? u.callingPriority : '—'} {u.extension ? `· Ext ${u.extension}` : ''}</td>
                  <td className="p-2">{u.active ? <Badge tone="green">Active</Badge> : <Badge tone="rose">Disabled</Badge>}</td>
                  <td className="p-2 text-right">
                    <Btn variant="light" onClick={() => toggleActive(u)}>{u.active ? 'Disable' : 'Enable'}</Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ---------- 3. ACTIVITY LOGS (Section 21) ----------
export function ActivityLogsView() {
  const { notify } = useContext(AppCtx);
  const [logs, setLogs] = useState([]);
  useEffect(() => { api('/activity-logs').then(setLogs).catch((e) => notify(e.message, 'error')); }, [notify]);

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
        <ShieldAlert className="w-5 h-5 text-blue-900" /> System Activity & Audit Logs
      </h2>
      <Card>
        {!logs.length ? <p className="text-xs text-slate-500">No activity logs yet.</p> : (
          <div className="space-y-2 text-xs">
            {logs.map((l) => (
              <div key={l._id} className="border-b pb-2 flex flex-wrap justify-between gap-2">
                <div>
                  <Badge tone="blue">{l.action}</Badge> <b className="ml-1">{l.employeeName}</b> — {l.summary}
                </div>
                <span className="text-slate-400">{fmtDateTime(l.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

// ---------- 4. INTEGRATIONS & API-READY SETTINGS (Section 18, 19, 20) ----------
export function IntegrationsSettings() {
  const { notify } = useContext(AppCtx);
  const [s, setS] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api('/settings/integrations').then(setS).catch((e) => notify(e.message, 'error'));
  }, [notify]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/settings/integrations', { method: 'PUT', body: s });
      notify('Company & Integration settings saved!');
    } catch (err) { notify(err.message, 'error'); }
    finally { setSaving(false); }
  };

  if (!s) return <Empty>Loading integration settings…</Empty>;
  const origin = window.location.origin;

  return (
    <form onSubmit={save} className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
          <Plug className="w-5 h-5 text-blue-900" /> WhatsApp Cloud API & Cloud Telephony Setup
        </h2>
        <Btn type="submit" disabled={saving}><Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save Settings'}</Btn>
      </div>

      <Card title="Company WhatsApp Channel Link (Used by New Lead Telecallers)">
        <div className="space-y-2 text-xs">
          <label className="font-semibold block">Official WhatsApp Channel URL</label>
          <input value={s.company?.whatsappChannelUrl || ''} onChange={(e) => setS({ ...s, company: { ...s.company, whatsappChannelUrl: e.target.value } })}
            placeholder="https://whatsapp.com/channel/..." className="w-full border rounded-lg p-2" />
        </div>
      </Card>

      <Card title="Official WhatsApp Business Cloud API (Future-Ready Toggle)">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="sm:col-span-2 flex items-center gap-2 font-semibold cursor-pointer">
            <input type="checkbox" checked={!!s.whatsappApi?.enabled}
              onChange={(e) => setS({ ...s, whatsappApi: { ...s.whatsappApi, enabled: e.target.checked } })} />
            Enable Automatic WhatsApp Cloud API Sending (Manual logging always works even when disabled)
          </label>
          <input value={s.whatsappApi?.phoneNumberId || ''} onChange={(e) => setS({ ...s, whatsappApi: { ...s.whatsappApi, phoneNumberId: e.target.value } })}
            placeholder="Meta Phone Number ID" className="border rounded-lg p-2" />
          <input value={s.whatsappApi?.verifyToken || ''} onChange={(e) => setS({ ...s, whatsappApi: { ...s.whatsappApi, verifyToken: e.target.value } })}
            placeholder="Webhook Verify Token" className="border rounded-lg p-2" />
          <div className="sm:col-span-2 bg-slate-50 border rounded-lg p-2.5 text-[11px] text-slate-600">
            <b>Webhook URL:</b> <code>{origin}/api/webhooks/whatsapp</code> · Env Token Status: {s.whatsappApi?.hasTokenInEnv ? <Badge tone="green">Configured</Badge> : <Badge tone="amber">Set WHATSAPP_ACCESS_TOKEN in Render Env when ready</Badge>}
          </div>
        </div>
      </Card>

      <Card title="Cloud Telephony Integration (API & Webhook Ready)">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="sm:col-span-2 flex items-center gap-2 font-semibold cursor-pointer">
            <input type="checkbox" checked={!!s.cloudTelephony?.enabled}
              onChange={(e) => setS({ ...s, cloudTelephony: { ...s.cloudTelephony, enabled: e.target.checked } })} />
            Enable Cloud Telephony Webhook Processing
          </label>
          <input value={s.cloudTelephony?.provider || ''} onChange={(e) => setS({ ...s, cloudTelephony: { ...s.cloudTelephony, provider: e.target.value } })}
            placeholder="Provider Name (e.g. MyOperator, Exotel, Knowlarity)" className="border rounded-lg p-2" />
          <input value={s.cloudTelephony?.mainInquiryNumber || ''} onChange={(e) => setS({ ...s, cloudTelephony: { ...s.cloudTelephony, mainInquiryNumber: e.target.value } })}
            placeholder="Main Company Inquiry Number" className="border rounded-lg p-2" />
          <select value={s.cloudTelephony?.routingMode || 'sequential'} onChange={(e) => setS({ ...s, cloudTelephony: { ...s.cloudTelephony, routingMode: e.target.value } })} className="border rounded-lg p-2 bg-white">
            <option value="sequential">Sequential Routing (Telecaller 1 → Telecaller 2 if Busy)</option>
            <option value="round_robin">Round-Robin Routing</option>
          </select>
          <div className="sm:col-span-2 bg-slate-50 border rounded-lg p-2.5 text-[11px] text-slate-600">
            <b>Call Event Webhook:</b> <code>{origin}/api/webhooks/telephony</code> · <b>Routing Endpoint:</b> <code>{origin}/api/webhooks/telephony/next-agent</code>
          </div>
        </div>
      </Card>
    </form>
  );
}
