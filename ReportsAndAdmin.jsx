import React, { useCallback, useContext, useEffect, useState } from 'react';
import { BarChart3, KeyRound, ShieldAlert, Plug, Save, Edit3, Lock } from 'lucide-react';
import { api } from './api';
import { AppCtx, Btn, Card, Badge, Empty, fmtDateTime } from './ui';
import { ROLE_INFO, ROLES } from './constants.js';

// ---------- 1. CALLING REPORTS ----------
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
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-blue-900" /> {user.role === 'super_admin' ? 'Company Calling Reports' : 'My Calling Reports'}
        </h2>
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
                      <th className="p-2">Position</th>
                      <th className="p-2 text-right">Total</th>
                      <th className="p-2 text-right">Answered</th>
                      <th className="p-2 text-right">Missed/Busy</th>
                      <th className="p-2 text-right">Interested</th>
                      <th className="p-2 text-right">Not Interested</th>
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

// ---------- 2. DYNAMIC USER MANAGEMENT — NO FIXED USER LIMIT (Section 5) ----------
export function EmployeeLogins() {
  const { notify } = useContext(AppCtx);
  const [users, setUsers] = useState([]);
  const [f, setF] = useState({ name: '', username: '', password: '', role: 'new_lead_telecaller', phone: '', extension: '' });
  const [editUser, setEditUser] = useState(null);
  const [resetId, setResetId] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(() => {
    api('/users').then(setUsers).catch((e) => notify(e.message, 'error'));
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/users/create', { method: 'POST', body: f });
      notify(`Account created for ${f.name}`);
      setF({ name: '', username: '', password: '', role: 'new_lead_telecaller', phone: '', extension: '' });
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    try {
      await api(`/users/${editUser.id}`, {
        method: 'PATCH',
        body: { name: editUser.name, role: editUser.role, phone: editUser.phone, extension: editUser.extension }
      });
      notify(`Updated ${editUser.name}`);
      setEditUser(null);
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const doResetPassword = async (e) => {
    e.preventDefault();
    try {
      await api(`/users/${resetId}`, { method: 'PATCH', body: { password: newPassword } });
      notify('Password reset successfully!');
      setResetId(null);
      setNewPassword('');
    } catch (err) { notify(err.message, 'error'); }
  };

  const toggleActive = async (u) => {
    try {
      await api(`/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } });
      notify(`${u.name} ${!u.active ? 'activated' : 'deactivated'} (all past records remain safe).`);
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  // Dynamic role counts
  const counts = ROLES.map((r) => ({
    role: r,
    label: ROLE_INFO[r].label,
    active: users.filter((u) => u.role === r && u.active).length
  }));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-blue-900" /> Dynamic User Management (No Fixed User Limit)
        </h2>
        <p className="text-xs text-slate-500">
          Add unlimited New Lead Callers, Candidate Relationship Officers, Job Demand Callers, Editors, or Counsellors. Deactivated users' candidate & calling history stays permanently safe.
        </p>
      </div>

      {/* Active User Counts by Position */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {counts.map((c) => (
          <div key={c.role} className="bg-white border rounded-xl p-3 text-center">
            <div className="text-xl font-extrabold text-blue-900">{c.active}</div>
            <div className="text-[11px] text-slate-600 font-semibold mt-0.5">{c.label}</div>
          </div>
        ))}
      </div>

      {/* Add New User */}
      <Card title="Add New Employee Account">
        <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required placeholder="Employee Name *" className="border rounded-lg p-2" />
          <input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required placeholder="Unique User ID *" className="border rounded-lg p-2" />
          <input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required placeholder="Password (min 6 chars) *" className="border rounded-lg p-2" />
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} className="border rounded-lg p-2 bg-white">
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
          </select>
          <input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="Mobile (Optional)" className="border rounded-lg p-2" />
          <input value={f.extension} onChange={(e) => setF({ ...f, extension: e.target.value })} placeholder="Telephony Extension (Optional)" className="border rounded-lg p-2" />
          <div className="sm:col-span-3 flex justify-end"><Btn type="submit">Add New User</Btn></div>
        </form>
      </Card>

      {/* Edit User / Change Position Panel */}
      {editUser && (
        <Card title={`Edit User / Change Assigned Position: ${editUser.username}`}>
          <form onSubmit={saveEdit} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <input value={editUser.name} onChange={(e) => setEditUser({ ...editUser, name: e.target.value })} required placeholder="Employee Name" className="border rounded-lg p-2" />
            <select value={editUser.role} onChange={(e) => setEditUser({ ...editUser, role: e.target.value })} className="border rounded-lg p-2 bg-white">
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
            </select>
            <input value={editUser.phone || ''} onChange={(e) => setEditUser({ ...editUser, phone: e.target.value })} placeholder="Phone" className="border rounded-lg p-2" />
            <input value={editUser.extension || ''} onChange={(e) => setEditUser({ ...editUser, extension: e.target.value })} placeholder="Extension" className="border rounded-lg p-2" />
            <div className="sm:col-span-4 flex justify-end gap-2">
              <Btn type="button" variant="light" onClick={() => setEditUser(null)}>Cancel</Btn>
              <Btn type="submit"><Save className="w-3.5 h-3.5" /> Save Changes</Btn>
            </div>
          </form>
        </Card>
      )}

      {/* Reset Password Panel */}
      {resetId && (
        <Card title="Reset Employee Password">
          <form onSubmit={doResetPassword} className="flex flex-wrap gap-2 text-xs">
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6}
              placeholder="Enter new password (min 6 characters)" className="flex-1 min-w-[220px] border rounded-lg p-2" />
            <Btn type="submit" variant="amber"><Lock className="w-3.5 h-3.5" /> Update Password</Btn>
            <Btn type="button" variant="light" onClick={() => { setResetId(null); setNewPassword(''); }}>Cancel</Btn>
          </form>
        </Card>
      )}

      {/* All Users Table */}
      <Card title={`All Employee Accounts (${users.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b">
              <tr>
                <th className="p-2.5">Employee Name</th>
                <th className="p-2.5">Unique User ID</th>
                <th className="p-2.5">Assigned Position / Dashboard</th>
                <th className="p-2.5">Status</th>
                <th className="p-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="p-2.5 font-bold">{u.name}</td>
                  <td className="p-2.5 font-mono">{u.username}</td>
                  <td className="p-2.5"><Badge tone="blue">{ROLE_INFO[u.role]?.label || u.role}</Badge></td>
                  <td className="p-2.5">{u.active ? <Badge tone="green">Active</Badge> : <Badge tone="rose">Deactivated</Badge>}</td>
                  <td className="p-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex flex-wrap gap-1.5 justify-end">
                      <Btn variant="light" onClick={() => setEditUser({ ...u })}><Edit3 className="w-3.5 h-3.5" /> Edit / Role</Btn>
                      <Btn variant="light" onClick={() => { setResetId(u.id); setNewPassword(''); }}><Lock className="w-3.5 h-3.5" /> Reset Pass</Btn>
                      <Btn variant={u.active ? 'danger' : 'success'} onClick={() => toggleActive(u)}>
                        {u.active ? 'Deactivate' : 'Activate'}
                      </Btn>
                    </div>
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

// ---------- 3. ACTIVITY LOGS ----------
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
                <div><Badge tone="blue">{l.action}</Badge> <b className="ml-1">{l.employeeName}</b> — {l.summary}</div>
                <span className="text-slate-400">{fmtDateTime(l.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

// ---------- 4. INTEGRATIONS ----------
export function IntegrationsSettings() {
  const { notify } = useContext(AppCtx);
  const [s, setS] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { api('/settings/integrations').then(setS).catch((e) => notify(e.message, 'error')); }, [notify]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try { await api('/settings/integrations', { method: 'PUT', body: s }); notify('Settings saved!'); }
    catch (err) { notify(err.message, 'error'); }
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

      <Card title="Company WhatsApp Channel Link">
        <input value={s.company?.whatsappChannelUrl || ''} onChange={(e) => setS({ ...s, company: { ...s.company, whatsappChannelUrl: e.target.value } })}
          placeholder="https://whatsapp.com/channel/..." className="w-full border rounded-lg p-2 text-xs" />
      </Card>

      <Card title="Official WhatsApp Business Cloud API">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="sm:col-span-2 flex items-center gap-2 font-semibold cursor-pointer">
            <input type="checkbox" checked={!!s.whatsappApi?.enabled}
              onChange={(e) => setS({ ...s, whatsappApi: { ...s.whatsappApi, enabled: e.target.checked } })} />
            Enable Automatic WhatsApp Cloud API Sending
          </label>
          <input value={s.whatsappApi?.phoneNumberId || ''} onChange={(e) => setS({ ...s, whatsappApi: { ...s.whatsappApi, phoneNumberId: e.target.value } })} placeholder="Meta Phone Number ID" className="border rounded-lg p-2" />
          <input value={s.whatsappApi?.verifyToken || ''} onChange={(e) => setS({ ...s, whatsappApi: { ...s.whatsappApi, verifyToken: e.target.value } })} placeholder="Webhook Verify Token" className="border rounded-lg p-2" />
          <div className="sm:col-span-2 bg-slate-50 border rounded-lg p-2 text-[11px] text-slate-600">
            <b>Webhook URL:</b> <code>{origin}/api/webhooks/whatsapp</code>
          </div>
        </div>
      </Card>

      <Card title="Cloud Telephony Integration">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="sm:col-span-2 flex items-center gap-2 font-semibold cursor-pointer">
            <input type="checkbox" checked={!!s.cloudTelephony?.enabled}
              onChange={(e) => setS({ ...s, cloudTelephony: { ...s.cloudTelephony, enabled: e.target.checked } })} />
            Enable Cloud Telephony Webhooks
          </label>
          <input value={s.cloudTelephony?.provider || ''} onChange={(e) => setS({ ...s, cloudTelephony: { ...s.cloudTelephony, provider: e.target.value } })} placeholder="Provider Name" className="border rounded-lg p-2" />
          <input value={s.cloudTelephony?.mainInquiryNumber || ''} onChange={(e) => setS({ ...s, cloudTelephony: { ...s.cloudTelephony, mainInquiryNumber: e.target.value } })} placeholder="Main Inquiry Number" className="border rounded-lg p-2" />
          <div className="sm:col-span-2 bg-slate-50 border rounded-lg p-2 text-[11px] text-slate-600">
            <b>Webhook URL:</b> <code>{origin}/api/webhooks/telephony</code>
          </div>
        </div>
      </Card>
    </form>
  );
}
