import React, { useCallback, useContext, useEffect, useState } from 'react';
import {
  Search, Download, PhoneCall, MessageCircle, ArrowLeft, UserCheck, RotateCcw,
  CheckCircle2, AlertCircle, Filter, Save
} from 'lucide-react';
import { api, downloadFile } from './api';
import { AppCtx, Btn, Card, Badge, Empty, go, fmtDate, fmtDateTime } from './ui';
import {
  TECH_CALL_STATUSES, DECISION_STATUSES, NOT_INTERESTED_REASONS,
  AVAILABILITY_OPTIONS, QUEUE_LABELS, CAN_EXPORT_EXCEL
} from './constants.js';

export function CandidateDatabase({ defaultView = 'all', title = 'Central Candidate Database' }) {
  const { user, notify } = useContext(AppCtx);
  const [view, setView] = useState(defaultView);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  const [trades, setTrades] = useState([]);
  const [demands, setDemands] = useState([]);
  const [staff, setStaff] = useState([]);

  const [f, setF] = useState({
    search: '', trade: '', country: '', minAge: '', maxAge: '',
    qualification: '', experience: '', demandId: '', decisionStatus: '',
    techStatus: '', telecallerId: '', availability: '', regFrom: '', regTo: '', followUpDate: ''
  });

  useEffect(() => { setView(defaultView); setPage(1); }, [defaultView]);

  useEffect(() => {
    Promise.all([
      api('/forms/candidate_registration').catch(() => null),
      api('/demands?status=Active').catch(() => []),
      api('/users/basic').catch(() => [])
    ]).then(([form, dems, users]) => {
      const tf = form?.fields?.find((x) => x.key === 'trade');
      setTrades(tf?.options || []);
      setDemands(dems || []);
      setStaff(users || []);
    });
  }, []);

  const queryString = useCallback(() => {
    const p = new URLSearchParams();
    p.set('view', view);
    p.set('page', String(page));
    Object.entries(f).forEach(([k, v]) => { if (v) p.set(k, v); });
    return p.toString();
  }, [view, page, f]);

  const load = useCallback(() => {
    setLoading(true);
    api(`/candidates?${queryString()}`)
      .then((d) => { setItems(d.items || []); setTotal(d.total || 0); setPages(d.pages || 1); })
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoading(false));
  }, [queryString, notify]);

  useEffect(() => { load(); }, [load]);

  const viewsList = [
    ['all', 'All Candidates'],
    ['new_leads', 'New Leads'],
    ['demand_calling', 'Active Demand Matches'],
    ['new_demand_leads', 'New Demand Leads'],
    ['old_database', 'Old Database'],
    ['old_demand_matches', 'Old DB Demand Matches'],
    ['relationship', 'Relationship Queue'],
    ['interested', 'Interested'],
    ['not_interested', 'Not Interested'],
    ['missed_calls', 'Missed / Busy'],
    ['assigned_counsellor', 'Assigned to Counsellor'],
    ['followup', 'Telecaller Follow-up'],
    ['pending_followups', 'Pending Follow-ups'],
    ['whatsapp_pending', 'WA Link Pending']
  ];

  const queueTone = (q) => ({
    demand_calling: 'green', relationship: 'blue', counsellor: 'purple', followup: 'amber', inquiry: 'slate'
  }[q] || 'slate');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">Showing <b>{items.length}</b> of <b>{total}</b> matching candidates</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="light" onClick={() => setShowFilters(!showFilters)}>
            <Filter className="w-4 h-4" /> {showFilters ? 'Hide Filters' : 'Filters'}
          </Btn>
          {CAN_EXPORT_EXCEL.includes(user.role) && (
            <Btn variant="success" onClick={() => downloadFile(`/candidates/export.csv?${queryString()}`, 'flycend-candidates.csv').catch((e) => notify(e.message, 'error'))}>
              <Download className="w-4 h-4" /> Excel / CSV Export
            </Btn>
          )}
        </div>
      </div>

      {/* Excel-like View Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {viewsList.map(([k, lbl]) => (
          <button key={k} onClick={() => { setView(k); setPage(1); }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border ${view === k ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {/* Search Bar + Advanced Filters (Section 17) */}
      <Card>
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input value={f.search} onChange={(e) => { setF({ ...f, search: e.target.value }); setPage(1); }}
              placeholder="Search Name, Mobile, CRM ID, Trade, City..."
              className="w-full border rounded-lg pl-9 pr-3 py-2 text-xs" />
          </div>
          <select value={f.trade} onChange={(e) => { setF({ ...f, trade: e.target.value }); setPage(1); }} className="border rounded-lg px-2.5 py-2 text-xs bg-white">
            <option value="">All Trades</option>
            {trades.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={f.demandId} onChange={(e) => { setF({ ...f, demandId: e.target.value }); setPage(1); }} className="border rounded-lg px-2.5 py-2 text-xs bg-white">
            <option value="">All Active Demands</option>
            {demands.map((d) => <option key={d._id} value={d._id}>{d.demandCode} – {d.trade} ({d.country})</option>)}
          </select>
          <select value={f.decisionStatus} onChange={(e) => { setF({ ...f, decisionStatus: e.target.value }); setPage(1); }} className="border rounded-lg px-2.5 py-2 text-xs bg-white">
            <option value="">All Decisions</option>
            {DECISION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {showFilters && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t text-xs">
            <input value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} placeholder="Preferred Country" className="border rounded-lg p-2" />
            <input value={f.qualification} onChange={(e) => setF({ ...f, qualification: e.target.value })} placeholder="Qualification" className="border rounded-lg p-2" />
            <input value={f.experience} onChange={(e) => setF({ ...f, experience: e.target.value })} placeholder="Experience keyword" className="border rounded-lg p-2" />
            <select value={f.availability} onChange={(e) => setF({ ...f, availability: e.target.value })} className="border rounded-lg p-2 bg-white">
              <option value="">All Availability</option>
              {AVAILABILITY_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <input type="number" value={f.minAge} onChange={(e) => setF({ ...f, minAge: e.target.value })} placeholder="Min Age" className="border rounded-lg p-2" />
            <input type="number" value={f.maxAge} onChange={(e) => setF({ ...f, maxAge: e.target.value })} placeholder="Max Age" className="border rounded-lg p-2" />
            <select value={f.telecallerId} onChange={(e) => setF({ ...f, telecallerId: e.target.value })} className="border rounded-lg p-2 bg-white">
              <option value="">All Telecallers</option>
              {staff.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
            </select>
            <select value={f.techStatus} onChange={(e) => setF({ ...f, techStatus: e.target.value })} className="border rounded-lg p-2 bg-white">
              <option value="">All Tech Call Status</option>
              {TECH_CALL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <div>
              <label className="text-[10px] text-slate-500">Reg From</label>
              <input type="date" value={f.regFrom} onChange={(e) => setF({ ...f, regFrom: e.target.value })} className="w-full border rounded-lg p-1.5" />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Reg To</label>
              <input type="date" value={f.regTo} onChange={(e) => setF({ ...f, regTo: e.target.value })} className="w-full border rounded-lg p-1.5" />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Follow-up Date</label>
              <input type="date" value={f.followUpDate} onChange={(e) => setF({ ...f, followUpDate: e.target.value })} className="w-full border rounded-lg p-1.5" />
            </div>
            <div className="flex items-end">
              <Btn variant="light" className="w-full" onClick={() => setF({
                search: '', trade: '', country: '', minAge: '', maxAge: '', qualification: '',
                experience: '', demandId: '', decisionStatus: '', techStatus: '', telecallerId: '',
                availability: '', regFrom: '', regTo: '', followUpDate: ''
              })}>Reset Filters</Btn>
            </div>
          </div>
        )}
      </Card>

      {/* Excel-Style Data Table */}
      {loading ? <Empty>Loading candidates…</Empty> : items.length === 0 ? <Empty>No candidates found for this view/filter.</Empty> : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b">
              <tr>
                <th className="p-3">Candidate / CRM ID</th>
                <th className="p-3">Trade & Details</th>
                <th className="p-3">Queue & Matched Demands</th>
                <th className="p-3">Call Status</th>
                <th className="p-3">Staff / Follow-up</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((c) => (
                <tr key={c._id} className="hover:bg-slate-50">
                  <td className="p-3">
                    <button onClick={() => go(`/candidate/${c._id}`)} className="font-bold text-blue-900 hover:underline text-left">
                      {c.name}
                    </button>
                    <div className="text-[11px] text-slate-500">{c.crmId} · {c.phone}</div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {c.isOldDatabase && <Badge tone="amber">Old DB</Badge>}
                      {c.whatsappChannel?.sent && <Badge tone="green">WA Link ✓</Badge>}
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="font-semibold text-slate-800">{c.trade || 'Inquiry Only'}</div>
                    <div className="text-[11px] text-slate-500">
                      {[c.address, c.age && `${c.age}y`, c.passportAvailable && `Passport: ${c.passportAvailable}`].filter(Boolean).join(' · ')}
                    </div>
                  </td>
                  <td className="p-3 space-y-1">
                    <Badge tone={queueTone(c.queue)}>{QUEUE_LABELS[c.queue] || c.queue}</Badge>
                    {c.matchedDemandsInfo?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {c.matchedDemandsInfo.map((d) => (
                          <span key={d._id} className={`text-[10px] px-1.5 py-0.5 rounded border ${d.eligibility?.eligible ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                            {d.demandCode} ({d.country})
                          </span>
                        ))}
                      </div>
                    )}
                    {c.assignedCounsellorName && <div className="text-[10px] text-purple-700 font-semibold">Counsellor: {c.assignedCounsellorName}</div>}
                  </td>
                  <td className="p-3">
                    <div className="font-semibold">{c.latestDecisionStatus || 'Pending'}</div>
                    <div className="text-[11px] text-slate-500">{c.latestTechStatus || 'Not called yet'}</div>
                    {c.latestNotInterestedReason && <div className="text-[10px] text-rose-700">{c.latestNotInterestedReason}</div>}
                  </td>
                  <td className="p-3 text-[11px] text-slate-600">
                    <div>By: {c.staffName || c.registeredByName}</div>
                    <div>Reg: {fmtDate(c.registeredAt)}</div>
                    {c.nextFollowUpDate && <div className="text-amber-700 font-semibold">F/U: {fmtDate(c.nextFollowUpDate)}</div>}
                  </td>
                  <td className="p-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <a href={`tel:${c.phone}`} className="bg-blue-900 text-white p-1.5 rounded-lg" title="Call"><PhoneCall className="w-3.5 h-3.5" /></a>
                      <a href={`https://wa.me/91${c.phone}`} target="_blank" rel="noreferrer" className="bg-emerald-600 text-white p-1.5 rounded-lg" title="WhatsApp"><MessageCircle className="w-3.5 h-3.5" /></a>
                      <Btn variant="light" onClick={() => go(`/candidate/${c._id}`)}>Open</Btn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="flex justify-center gap-2">
          <Btn variant="light" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</Btn>
          <span className="text-xs self-center font-semibold">Page {page} / {pages}</span>
          <Btn variant="light" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Btn>
        </div>
      )}
    </div>
  );
}

// ---------- CANDIDATE MASTER PROFILE + CALLING HISTORY + WORKFLOWS ----------
export function CandidateProfile({ id }) {
  const { user, notify, whatsappChannelUrl } = useContext(AppCtx);
  const [data, setData] = useState(null);
  const [counsellors, setCounsellors] = useState([]);
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);

  const [callForm, setCallForm] = useState({
    demandId: '', techStatus: 'Answered', decisionStatus: '',
    notInterestedReason: '', remarks: '', nextFollowUpDate: '', durationSec: ''
  });
  const [assignForm, setAssignForm] = useState({ counsellorId: '', demandId: '', remarks: '' });
  const [returnForm, setReturnForm] = useState({ reason: '', remark: '', nextFollowUpDate: '' });
  const [editProfile, setEditProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({});

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api(`/candidates/${id}`),
      api('/users/basic').catch(() => []),
      api('/forms/candidate_registration').catch(() => null)
    ]).then(([res, users, form]) => {
      setData(res);
      setCounsellors((users || []).filter((u) => u.role === 'counsellor'));
      const tf = form?.fields?.find((x) => x.key === 'trade');
      setTrades(tf?.options || []);
      setProfileForm({
        trade: res.candidate.trade || '',
        specialization: res.candidate.specialization || '',
        preferredCountry: res.candidate.preferredCountry || '',
        preferredCountryBudget: res.candidate.preferredCountryBudget || '',
        availability: res.candidate.availability || 'Immediately Available',
        workExperience: res.candidate.workExperience || '',
        skills: res.candidate.skills || '',
        education: res.candidate.education || '',
        age: res.candidate.age ?? ''
      });
    }).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, [id, notify]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Empty>Loading candidate master profile…</Empty>;
  if (!data) return <Empty>Candidate not found.</Empty>;

  const { candidate: c, calls = [], whatsappLogs = [] } = data;

  const logCall = async (e) => {
    e.preventDefault();
    try {
      await api(`/candidates/${id}/calls`, { method: 'POST', body: callForm });
      notify('Calling record saved to permanent history!');
      setCallForm({ demandId: '', techStatus: 'Answered', decisionStatus: '', notInterestedReason: '', remarks: '', nextFollowUpDate: '', durationSec: '' });
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const sendWA = async (sent, remark = '') => {
    if (sent) {
      const text = encodeURIComponent(`Namaste ${c.name}! Flycend International Manpower ke official WhatsApp Channel ko join karein: ${whatsappChannelUrl || ''}`);
      window.open(`https://wa.me/91${c.phone}?text=${text}`, '_blank', 'noopener,noreferrer');
    }
    try {
      await api(`/candidates/${id}/whatsapp-channel`, { method: 'POST', body: { sent, remark } });
      notify(sent ? 'WhatsApp Channel link logged!' : 'WhatsApp remark saved.');
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const assignCounsellor = async (e) => {
    e.preventDefault();
    try {
      await api(`/candidates/${id}/assign-counsellor`, { method: 'POST', body: assignForm });
      notify('Candidate assigned to Counsellor!');
      setAssignForm({ counsellorId: '', demandId: '', remarks: '' });
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const returnToFollowup = async (e) => {
    e.preventDefault();
    try {
      await api(`/candidates/${id}/return-followup`, { method: 'POST', body: returnForm });
      notify('Lead returned to Telecaller Follow-up Queue!');
      setReturnForm({ reason: '', remark: '', nextFollowUpDate: '' });
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      await api(`/candidates/${id}`, { method: 'PATCH', body: profileForm });
      notify('Candidate profile updated & demand matching refreshed!');
      setEditProfile(false);
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button onClick={() => window.history.back()} className="text-xs font-semibold text-blue-900 inline-flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex flex-wrap gap-2">
          <a href={`tel:${c.phone}`} className="bg-blue-900 text-white px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5">
            <PhoneCall className="w-3.5 h-3.5" /> Call {c.phone}
          </a>
          <Btn variant="success" onClick={() => sendWA(true)}>
            <MessageCircle className="w-3.5 h-3.5" /> Send WhatsApp Channel Link
          </Btn>
          <Btn variant="light" onClick={() => setEditProfile(!editProfile)}>
            {editProfile ? 'Cancel Edit' : 'Update CRO / Profile Details'}
          </Btn>
        </div>
      </div>

      {/* Header Summary Card */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-slate-900">{c.name}</h2>
              <Badge tone="blue">{c.crmId}</Badge>
              <Badge tone="green">{QUEUE_LABELS[c.queue] || c.queue}</Badge>
              {c.isOldDatabase && <Badge tone="amber">Old Database</Badge>}
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Trade: <b>{c.trade || '—'}</b> · Specialization: <b>{c.specialization || '—'}</b> · Passport: <b>{c.passportAvailable || '—'}</b> · Gulf Return: <b>{c.gulfReturn || '—'}</b>
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Registered by <b>{c.staffName || c.registeredByName}</b> on {fmtDateTime(c.registeredAt)} · Source: {c.leadSource}
            </p>
          </div>
          <div className="text-xs text-right space-y-1">
            <div>WhatsApp Channel: {c.whatsappChannel?.sent ? <Badge tone="green">Sent by {c.whatsappChannel.sentByName}</Badge> : <Badge tone="slate">Not Sent</Badge>}</div>
            {c.assignedCounsellorName && <div className="text-purple-800 font-semibold">Counsellor: {c.assignedCounsellorName}</div>}
            {c.followUpReturnReason && <div className="text-amber-800 font-semibold">Returned ({c.followUpReturnedByName}): {c.followUpReturnReason}</div>}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-3 border-t text-xs">
          <div><span className="text-slate-400 block">Address</span><b>{c.address || '—'}</b></div>
          <div><span className="text-slate-400 block">Age / Education</span><b>{c.age || '—'} / {c.education || '—'}</b></div>
          <div><span className="text-slate-400 block">English Level</span><b>{c.englishLevel || '—'}</b></div>
          <div><span className="text-slate-400 block">Availability</span><b>{c.availability || '—'}</b></div>
          <div className="col-span-2"><span className="text-slate-400 block">Work Experience</span><b>{c.workExperience || '—'}</b></div>
          <div className="col-span-2"><span className="text-slate-400 block">Preferred Country & Budget</span><b>{c.preferredCountryBudget || c.preferredCountry || '—'}</b></div>
        </div>
      </Card>

      {/* CRO / Profile Update Form */}
      {editProfile && (
        <Card title="Update Candidate Preference, Trade, Skills & Availability (Auto-Rechecks Demands)">
          <form onSubmit={saveProfile} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="font-semibold block mb-1">Work / Trade</label>
              <select value={profileForm.trade} onChange={(e) => setProfileForm({ ...profileForm, trade: e.target.value })} className="w-full border rounded-lg p-2 bg-white">
                <option value="">-- Select Trade --</option>
                {trades.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Availability</label>
              <select value={profileForm.availability} onChange={(e) => setProfileForm({ ...profileForm, availability: e.target.value })} className="w-full border rounded-lg p-2 bg-white">
                {AVAILABILITY_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Preferred Country</label>
              <input value={profileForm.preferredCountry} onChange={(e) => setProfileForm({ ...profileForm, preferredCountry: e.target.value })} className="w-full border rounded-lg p-2" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Specialization / New Skills</label>
              <input value={profileForm.skills} onChange={(e) => setProfileForm({ ...profileForm, skills: e.target.value })} className="w-full border rounded-lg p-2" />
            </div>
            <div className="sm:col-span-2">
              <label className="font-semibold block mb-1">Work Experience</label>
              <input value={profileForm.workExperience} onChange={(e) => setProfileForm({ ...profileForm, workExperience: e.target.value })} className="w-full border rounded-lg p-2" />
            </div>
            <div className="sm:col-span-3 flex justify-end">
              <Btn type="submit"><Save className="w-4 h-4" /> Save Profile Changes</Btn>
            </div>
          </form>
        </Card>
      )}

      {/* Matched Active Job Demands */}
      <Card title={`Matched Active Job Demands (${c.matchedDemandIds?.length || 0})`}>
        {!c.matchedDemandIds?.length ? (
          <p className="text-xs text-slate-500">Is candidate ke trade ({c.trade || '—'}) ke liye filhaal koi Active Job Demand nahi hai.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {c.matchedDemandIds.map((d) => (
              <div key={d._id} className="border rounded-lg p-3 text-xs space-y-1 bg-slate-50">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-blue-900">{d.demandCode} · {d.trade} ({d.country})</span>
                  {d.eligibility?.eligible
                    ? <Badge tone="green"><CheckCircle2 className="w-3 h-3 mr-1" /> Eligible</Badge>
                    : <Badge tone="amber"><AlertCircle className="w-3 h-3 mr-1" /> Check Criteria</Badge>}
                </div>
                <p>Salary: <b>{d.salary} {d.currency}</b> · Vacancies: <b>{d.vacancies}</b> · Service Charge: <b>{d.serviceCharge || '—'}</b> · {d.ticketIncluded}</p>
                {d.eligibility?.notes?.length > 0 && <p className="text-amber-700 font-semibold">Note: {d.eligibility.notes.join(' | ')}</p>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Call Logger (Section 9 & 10) */}
        <Card title="Log New Call (Permanent History)">
          <form onSubmit={logCall} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="font-semibold block mb-1">Related Job Demand (Optional)</label>
                <select value={callForm.demandId} onChange={(e) => setCallForm({ ...callForm, demandId: e.target.value })} className="w-full border rounded-lg p-2 bg-white">
                  <option value="">-- General / CRO Call --</option>
                  {(c.matchedDemandIds || []).map((d) => <option key={d._id} value={d._id}>{d.demandCode} – {d.trade} ({d.country})</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Technical Call Status *</label>
                <select value={callForm.techStatus} onChange={(e) => setCallForm({ ...callForm, techStatus: e.target.value })} className="w-full border rounded-lg p-2 bg-white" required>
                  {TECH_CALL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Candidate Decision Status</label>
                <select value={callForm.decisionStatus} onChange={(e) => setCallForm({ ...callForm, decisionStatus: e.target.value })} className="w-full border rounded-lg p-2 bg-white">
                  <option value="">-- None (if Busy/Not Answered) --</option>
                  {DECISION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Next Follow-up Date</label>
                <input type="date" value={callForm.nextFollowUpDate} onChange={(e) => setCallForm({ ...callForm, nextFollowUpDate: e.target.value })} className="w-full border rounded-lg p-2" />
              </div>
            </div>

            {callForm.decisionStatus === 'Not Interested' && (
              <div>
                <label className="font-semibold text-rose-700 block mb-1">Not Interested Reason (Mandatory) *</label>
                <select value={callForm.notInterestedReason} onChange={(e) => setCallForm({ ...callForm, notInterestedReason: e.target.value })} required className="w-full border border-rose-300 rounded-lg p-2 bg-white">
                  <option value="">-- Select Reason --</option>
                  {NOT_INTERESTED_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            )}

            <div>
              <label className="font-semibold block mb-1">Remarks {callForm.decisionStatus === 'Not Interested' && <span className="text-rose-600">*</span>}</label>
              <textarea rows={2} value={callForm.remarks} onChange={(e) => setCallForm({ ...callForm, remarks: e.target.value })}
                required={callForm.decisionStatus === 'Not Interested'} placeholder="Call conversation remarks..." className="w-full border rounded-lg p-2" />
            </div>
            <Btn type="submit" className="w-full">Save Call Record</Btn>
          </form>
        </Card>

        {/* Counsellor Assignment & Follow-up Return (Section 11 & 12) */}
        <div className="space-y-4">
          <Card title="Assign Interested Candidate to Counsellor">
            <form onSubmit={assignCounsellor} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select value={assignForm.counsellorId} onChange={(e) => setAssignForm({ ...assignForm, counsellorId: e.target.value })} className="border rounded-lg p-2 bg-white">
                  <option value="">-- Any / Counsellor Queue --</option>
                  {counsellors.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
                </select>
                <select value={assignForm.demandId} onChange={(e) => setAssignForm({ ...assignForm, demandId: e.target.value })} className="border rounded-lg p-2 bg-white">
                  <option value="">-- Related Demand --</option>
                  {(c.matchedDemandIds || []).map((d) => <option key={d._id} value={d._id}>{d.demandCode} – {d.trade}</option>)}
                </select>
              </div>
              <input value={assignForm.remarks} onChange={(e) => setAssignForm({ ...assignForm, remarks: e.target.value })} placeholder="Assignment note..." className="w-full border rounded-lg p-2" />
              <Btn type="submit" variant="success" className="w-full"><UserCheck className="w-4 h-4" /> Assign to Counsellor</Btn>
            </form>
          </Card>

          {(user.role === 'counsellor' || user.role === 'super_admin') && (
            <Card title="Return Not Interested Lead to Telecaller Follow-up">
              <form onSubmit={returnToFollowup} className="space-y-2.5 text-xs">
                <select value={returnForm.reason} onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })} required className="w-full border rounded-lg p-2 bg-white">
                  <option value="">-- Select Return Reason * --</option>
                  {NOT_INTERESTED_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <input value={returnForm.remark} onChange={(e) => setReturnForm({ ...returnForm, remark: e.target.value })} required placeholder="Reason & Counsellor remarks *" className="w-full border rounded-lg p-2" />
                <input type="date" value={returnForm.nextFollowUpDate} onChange={(e) => setReturnForm({ ...returnForm, nextFollowUpDate: e.target.value })} className="w-full border rounded-lg p-2" />
                <Btn type="submit" variant="amber" className="w-full"><RotateCcw className="w-4 h-4" /> Send Back to Telecaller Follow-up</Btn>
              </form>
            </Card>
          )}
        </div>
      </div>

      {/* Permanent Calling History (Section 9) */}
      <Card title={`Permanent Calling & Follow-up History (${calls.length})`}>
        {calls.length === 0 ? <p className="text-xs text-slate-500">No calls logged yet.</p> : (
          <div className="space-y-2">
            {calls.map((r) => (
              <div key={r._id} className="border rounded-lg p-3 text-xs bg-slate-50 flex flex-wrap justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-900">{r.employeeName}</span>
                    <Badge tone="blue">{r.techStatus}</Badge>
                    {r.decisionStatus && <Badge tone={r.decisionStatus === 'Interested' ? 'green' : r.decisionStatus === 'Not Interested' ? 'rose' : 'amber'}>{r.decisionStatus}</Badge>}
                    {r.isFollowUpCall && <Badge tone="purple">Follow-up</Badge>}
                    {r.demandLabel && <Badge tone="slate">{r.demandLabel}</Badge>}
                  </div>
                  {r.notInterestedReason && <p className="text-rose-700 font-semibold">Reason: {r.notInterestedReason}</p>}
                  {r.remarks && <p className="text-slate-700">{r.remarks}</p>}
                  {r.nextFollowUpDate && <p className="text-amber-700">Next Follow-up: {fmtDate(r.nextFollowUpDate)}</p>}
                </div>
                <div className="text-[11px] text-slate-500 text-right">
                  <div>{fmtDateTime(r.calledAt)}</div>
                  <div>{r.callType}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {whatsappLogs.length > 0 && (
        <Card title={`WhatsApp Activity History (${whatsappLogs.length})`}>
          <div className="space-y-1.5 text-xs">
            {whatsappLogs.map((w) => (
              <div key={w._id} className="border rounded p-2 flex justify-between gap-2">
                <div><b>{w.employeeName}</b> ({w.direction} · {w.deliveryStatus}): {w.body}</div>
                <div className="text-slate-400 shrink-0">{fmtDateTime(w.createdAt)}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
