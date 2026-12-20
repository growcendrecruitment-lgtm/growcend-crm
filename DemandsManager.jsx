import React, { useCallback, useContext, useEffect, useState } from 'react';
import { Briefcase, Plus, Edit3, History, CheckCircle2, Users } from 'lucide-react';
import { api } from './api';
import { AppCtx, Btn, Card, Badge, Empty, fmtDate, fmtDateTime } from './ui';
import {
  CAN_MANAGE_DEMANDS, CAN_VIEW_CONFIDENTIAL_DEMAND, DEMAND_STATUSES, CURRENCIES, TICKET_OPTIONS
} from './constants.js';

const EMPTY_DEMAND = {
  country: '', employerName: '', trade: '', vacancies: 10, salary: '', currency: 'AED',
  jobProfile: '', ageRequirement: '', experienceRequirement: '', qualification: '',
  requiredSkills: '', otherJobConditions: '', serviceCharge: '', ticketIncluded: 'Ticket Included',
  otherCandidateTerms: '', confidentialNotes: '', openDate: '', closeDate: '', status: 'Active',
  assignedCallers: [], assignedCROs: [], assignedCounsellors: []
};

const extractIds = (list) => (Array.isArray(list) ? list.map((x) => (typeof x === 'string' ? x : x?._id)).filter(Boolean) : []);
const formatAssignedNames = (list) => {
  if (!Array.isArray(list) || list.length === 0) return 'All Active (Equal Split)';
  return list.map((x) => (typeof x === 'string' ? x : x?.name || 'User')).join(', ');
};

export default function DemandsManager() {
  const { user, notify } = useContext(AppCtx);
  const canManage = CAN_MANAGE_DEMANDS.includes(user.role);
  const canSeeConfidential = CAN_VIEW_CONFIDENTIAL_DEMAND.includes(user.role);

  const [demands, setDemands] = useState([]);
  const [trades, setTrades] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | demand object
  const [form, setForm] = useState(EMPTY_DEMAND);
  const [saving, setSaving] = useState(false);
  const [historyOf, setHistoryOf] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api(`/demands${statusFilter ? `?status=${statusFilter}` : ''}`),
      api('/forms/candidate_registration').catch(() => null),
      api('/users/basic').catch(() => [])
    ]).then(([list, formDef, users]) => {
      setDemands(list || []);
      const tf = formDef?.fields?.find((f) => f.key === 'trade');
      setTrades(tf?.options || []);
      setStaff(users || []);
    }).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, [statusFilter, notify]);

  useEffect(() => { load(); }, [load]);

  const callers = staff.filter((u) => u.role === 'job_demand_telecaller');
  const cros = staff.filter((u) => u.role === 'relationship_officer');
  const counsellors = staff.filter((u) => u.role === 'counsellor');

  const openNew = () => { setForm(EMPTY_DEMAND); setEditing('new'); };
  const openEdit = (d) => {
    setForm({
      ...EMPTY_DEMAND,
      ...d,
      openDate: d.openDate ? d.openDate.slice(0, 10) : '',
      closeDate: d.closeDate ? d.closeDate.slice(0, 10) : '',
      assignedCallers: extractIds(d.assignedCallers),
      assignedCROs: extractIds(d.assignedCROs),
      assignedCounsellors: extractIds(d.assignedCounsellors)
    });
    setEditing(d);
  };

  const toggleStaff = (field, uid) => {
    setForm((prev) => {
      const curr = prev[field] || [];
      const next = curr.includes(uid) ? curr.filter((x) => x !== uid) : [...curr, uid];
      return { ...prev, [field]: next };
    });
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing === 'new') {
        const res = await api('/demands', { method: 'POST', body: form });
        notify(`Demand ${res.demand.demandCode} created! Matched ${res.syncResult?.matchedCount || 0} candidates (Old + New DB).`);
      } else {
        const res = await api(`/demands/${editing._id}`, { method: 'PATCH', body: form });
        notify(`Demand updated! Active matches: ${res.syncResult?.matchedCount || 0}, moved to Demand Queue: ${res.syncResult?.movedToDemand || 0}, to CRO Queue: ${res.syncResult?.movedToRelationship || 0}.`);
      }
      setEditing(null);
      load();
    } catch (err) { notify(err.message, 'error'); }
    finally { setSaving(false); }
  };

  const quickStatus = async (d, status) => {
    try {
      const res = await api(`/demands/${d._id}`, { method: 'PATCH', body: { status } });
      notify(`${d.demandCode} → ${status}. Matched: ${res.syncResult?.matchedCount || 0}, moved to CRO: ${res.syncResult?.movedToRelationship || 0}`);
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const renderRolePicker = (title, field, list) => {
    const selected = form[field] || [];
    return (
      <div className="bg-white border border-blue-200 rounded-lg p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span className="font-bold text-blue-900">{title}</span>
          <button type="button" onClick={() => setForm((p) => ({ ...p, [field]: [] }))}
            className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${selected.length === 0 ? 'bg-blue-900 text-white border-blue-900' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}>
            {selected.length === 0 ? 'All Active ✓' : 'Set All Active'}
          </button>
        </div>
        {list.length === 0 ? (
          <p className="text-[11px] text-slate-400">Abhi koi active user nahi bana hai.</p>
        ) : (
          <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
            {list.map((u) => {
              const checked = selected.includes(u._id);
              return (
                <label key={u._id} className={`flex items-center gap-2 px-2 py-1 rounded cursor-pointer border text-[11px] ${checked ? 'bg-blue-50 border-blue-300 font-semibold text-blue-950' : 'border-transparent hover:bg-slate-50 text-slate-700'}`}>
                  <input type="checkbox" checked={checked} onChange={() => toggleStaff(field, u._id)} className="rounded text-blue-900" />
                  <span className="truncate">{u.name}</span>
                </label>
              );
            })}
          </div>
        )}
        <p className="text-[10px] text-slate-500">
          {selected.length === 0
            ? 'Sabhi Active users me barabar batega'
            : selected.length === 1
              ? 'Sirf is 1 user ko access & leads milengi'
              : `In ${selected.length} users me barabar (Round-Robin) batega`}
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-blue-900" /> Job Demand Management
          </h2>
          <p className="text-xs text-slate-500">
            Active demands automatically scan & match both New Leads and Old Candidate Database by Trade, aur assigned users ko barabar distribute karti hain.
          </p>
        </div>
        <div className="flex gap-2">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="border rounded-lg px-2.5 py-1.5 text-xs bg-white">
            <option value="">All Statuses</option>
            {DEMAND_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          {canManage && (
            <Btn onClick={openNew}><Plus className="w-4 h-4" /> Add Job Demand</Btn>
          )}
        </div>
      </div>

      {editing && canManage && (
        <Card title={editing === 'new' ? 'Create New Job Demand' : `Edit Demand: ${editing.demandCode}`}>
          <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="font-semibold block mb-1">Country *</label>
              <input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} required placeholder="e.g. UAE, Saudi Arabia, Romania" className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Job Position / Trade *</label>
              <input list="trade-options" value={form.trade} onChange={(e) => setForm({ ...form, trade: e.target.value })} required placeholder="Select or type new trade" className="w-full border rounded-lg p-2" />
              <datalist id="trade-options">
                {trades.map((t) => <option key={t} value={t} />)}
              </datalist>
            </div>
            <div>
              <label className="font-semibold block mb-1">Demand Status *</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full border rounded-lg p-2 bg-white">
                {DEMAND_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Required Candidates (Vacancy)</label>
              <input type="number" min="1" value={form.vacancies} onChange={(e) => setForm({ ...form, vacancies: e.target.value })} className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Salary</label>
              <input value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} placeholder="e.g. 1800 + OT" className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Currency</label>
              <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="w-full border rounded-lg p-2 bg-white">
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Age Requirement</label>
              <input value={form.ageRequirement} onChange={(e) => setForm({ ...form, ageRequirement: e.target.value })} placeholder="e.g. 21-40" className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Experience Requirement</label>
              <input value={form.experienceRequirement} onChange={(e) => setForm({ ...form, experienceRequirement: e.target.value })} placeholder="e.g. Min 2 years Gulf" className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Qualification</label>
              <input value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} placeholder="e.g. 10th / ITI" className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Candidate Service Charge</label>
              <input value={form.serviceCharge} onChange={(e) => setForm({ ...form, serviceCharge: e.target.value })} placeholder="e.g. ₹65,000" className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Ticket Included / Without Ticket</label>
              <select value={form.ticketIncluded} onChange={(e) => setForm({ ...form, ticketIncluded: e.target.value })} className="w-full border rounded-lg p-2 bg-white">
                {TICKET_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Required Skills</label>
              <input value={form.requiredSkills} onChange={(e) => setForm({ ...form, requiredSkills: e.target.value })} className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Open Date</label>
              <input type="date" value={form.openDate} onChange={(e) => setForm({ ...form, openDate: e.target.value })} className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Close Date</label>
              <input type="date" value={form.closeDate} onChange={(e) => setForm({ ...form, closeDate: e.target.value })} className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Job Profile Summary</label>
              <input value={form.jobProfile} onChange={(e) => setForm({ ...form, jobProfile: e.target.value })} className="w-full border rounded-lg p-2" />
            </div>
            <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Other Job Conditions (Food, Accommodation, Duty Hours)</label>
                <textarea rows={2} value={form.otherJobConditions} onChange={(e) => setForm({ ...form, otherJobConditions: e.target.value })} className="w-full border rounded-lg p-2" />
              </div>
              <div>
                <label className="font-semibold block mb-1">Other Candidate-Side Terms</label>
                <textarea rows={2} value={form.otherCandidateTerms} onChange={(e) => setForm({ ...form, otherCandidateTerms: e.target.value })} className="w-full border rounded-lg p-2" />
              </div>
            </div>

            {/* Demand-Wise Multi-User Assignment (1 User, 2+ Users, or All Active) */}
            <div className="sm:col-span-3 bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-2.5">
              <div>
                <p className="font-extrabold text-blue-950 flex items-center gap-1.5 text-xs">
                  <Users className="w-4 h-4 text-blue-800" /> Demand-Wise Team Assignment (1 User, 2+ Users, ya All Active)
                </p>
                <p className="text-[11px] text-slate-600">
                  Ek hi user ko 2 ya usse zyada alag-alag demands bhi de sakte hain. Agar kisi role me koi user select nahi kiya, to sabhi active users me leads barabar (Round-Robin) batengi.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {renderRolePicker('1. Job Demand Callers', 'assignedCallers', callers)}
                {renderRolePicker('2. Relationship Officers (CRO)', 'assignedCROs', cros)}
                {renderRolePicker('3. Counsellors', 'assignedCounsellors', counsellors)}
              </div>
            </div>

            {canSeeConfidential && (
              <div className="sm:col-span-3 bg-amber-50 border border-amber-200 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-amber-900 block mb-1">Employer / Company Name (Confidential — Hidden from Telecallers)</label>
                  <input value={form.employerName} onChange={(e) => setForm({ ...form, employerName: e.target.value })} className="w-full border rounded-lg p-2 bg-white" />
                </div>
                <div>
                  <label className="font-semibold text-amber-900 block mb-1">Confidential B2B / Employer Cost Notes</label>
                  <input value={form.confidentialNotes} onChange={(e) => setForm({ ...form, confidentialNotes: e.target.value })} className="w-full border rounded-lg p-2 bg-white" />
                </div>
              </div>
            )}

            <div className="sm:col-span-3 flex justify-end gap-2">
              <Btn type="button" variant="light" onClick={() => setEditing(null)}>Cancel</Btn>
              <Btn type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save & Run Auto-Matching'}</Btn>
            </div>
          </form>
        </Card>
      )}

      {loading ? <Empty>Loading job demands…</Empty> : demands.length === 0 ? <Empty>No job demands added yet.</Empty> : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {demands.map((d) => (
            <Card key={d._id}
              title={
                <span className="flex items-center gap-2">
                  <span>{d.demandCode} · {d.trade} ({d.country})</span>
                  <Badge tone={d.status === 'Active' ? 'green' : d.status === 'Inactive' ? 'amber' : 'rose'}>{d.status}</Badge>
                </span>
              }
              right={
                <div className="flex gap-1.5">
                  {canManage && (
                    <>
                      <Btn variant="light" onClick={() => openEdit(d)}><Edit3 className="w-3.5 h-3.5" /> Edit</Btn>
                      <Btn variant="light" onClick={() => setHistoryOf(historyOf === d._id ? null : d._id)}><History className="w-3.5 h-3.5" /></Btn>
                    </>
                  )}
                </div>
              }
            >
              <div className="space-y-2 text-xs text-slate-700">
                <div className="flex flex-wrap gap-2">
                  <Badge tone="blue"><CheckCircle2 className="w-3 h-3 mr-1" /> {d.matchedCandidateCount || 0} Matched Candidates</Badge>
                  <Badge tone="slate">Vacancies: {d.vacancies}</Badge>
                  {d.salary && <Badge tone="green">{d.salary} {d.currency}</Badge>}
                  <Badge tone="slate">{d.ticketIncluded}</Badge>
                </div>
                <p><b>Service Charge:</b> {d.serviceCharge || '—'} · <b>Age:</b> {d.ageRequirement || '—'} · <b>Exp:</b> {d.experienceRequirement || '—'} · <b>Qual:</b> {d.qualification || '—'}</p>
                {d.requiredSkills && <p><b>Skills:</b> {d.requiredSkills}</p>}
                {d.otherJobConditions && <p><b>Conditions:</b> {d.otherJobConditions}</p>}
                {d.otherCandidateTerms && <p><b>Candidate Terms:</b> {d.otherCandidateTerms}</p>}

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-1 text-[11px]">
                  <div><b>Job Demand Callers:</b> <span className="text-blue-900">{formatAssignedNames(d.assignedCallers)}</span></div>
                  <div><b>Relationship Officers (CRO):</b> <span className="text-emerald-800">{formatAssignedNames(d.assignedCROs)}</span></div>
                  <div><b>Counsellors:</b> <span className="text-purple-800">{formatAssignedNames(d.assignedCounsellors)}</span></div>
                </div>

                {canSeeConfidential && (d.employerName || d.confidentialNotes) && (
                  <p className="bg-amber-50 border border-amber-200 rounded p-2 text-amber-900">
                    <b>Confidential Employer:</b> {d.employerName || '—'} {d.confidentialNotes ? `· ${d.confidentialNotes}` : ''}
                  </p>
                )}
                <p className="text-[11px] text-slate-400">Open: {fmtDate(d.openDate)} · Close: {fmtDate(d.closeDate)}</p>

                {canManage && (
                  <div className="pt-2 border-t flex flex-wrap gap-1.5">
                    {DEMAND_STATUSES.map((st) => (
                      <button key={st} disabled={d.status === st} onClick={() => quickStatus(d, st)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold border ${d.status === st ? 'bg-slate-100 text-slate-400' : 'bg-white hover:bg-blue-50 text-blue-900 border-blue-200'}`}>
                        Mark {st}
                      </button>
                    ))}
                  </div>
                )}

                {historyOf === d._id && (
                  <div className="pt-2 border-t space-y-1">
                    <p className="font-bold text-slate-600">Edit History:</p>
                    {(d.editHistory || []).map((h, i) => (
                      <div key={i} className="text-[11px] text-slate-500">
                        <b>{h.editedByName}</b> ({fmtDateTime(h.editedAt)}): {h.summary}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
