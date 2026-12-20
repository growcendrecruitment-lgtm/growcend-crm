import React, { useCallback, useContext, useEffect, useState } from 'react';
import {
  Search, Download, PhoneCall, MessageCircle, ArrowLeft, UserCheck, RotateCcw,
  CheckCircle2, AlertCircle, Filter, Save, Briefcase, ChevronRight
} from 'lucide-react';
import { api, downloadFile } from './api';
import { AppCtx, Btn, Card, Badge, Empty, go, fmtDate, fmtDateTime } from './ui';
import {
  TECH_CALL_STATUSES, DECISION_STATUSES, NOT_INTERESTED_REASONS,
  AVAILABILITY_OPTIONS, QUEUE_LABELS, CAN_EXPORT_EXCEL
} from './constants.js';

// ---------- JOB DEMAND CALLER OPTION 2: OLD DATABASE CALLING BY ACTIVE DEMAND ----------
export function OldDatabaseByDemand() {
  const { notify } = useContext(AppCtx);
  const [demands, setDemands] = useState([]);
  const [selected, setSelected] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingList, setLoadingList] = useState(false);

  useEffect(() => {
    api('/demands?status=Active')
      .then((d) => setDemands(d || []))
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoading(false));
  }, [notify]);

  const openDemand = (d) => {
    setSelected(d);
    setLoadingList(true);
    api(`/candidates?view=demand_old_db&trade=${encodeURIComponent(d.trade)}&includeHistory=1&limit=100`)
      .then((res) => setCandidates(res.items || []))
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoadingList(false));
  };

  if (selected) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button onClick={() => setSelected(null)} className="text-xs font-semibold text-blue-900 inline-flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> Back to Active Job Demands
          </button>
          <Badge tone="green">{selected.demandCode} · {selected.trade} ({selected.country})</Badge>
        </div>

        <Card title={`Central Database — ${selected.trade} Candidates (${candidates.length})`}>
          <p className="text-xs text-slate-600 mb-3">
            Salary: <b>{selected.salary || '—'} {selected.currency}</b> · Service Charge: <b>{selected.serviceCharge || '—'}</b> · {selected.ticketIncluded}
          </p>
          {loadingList ? <Empty>Loading {selected.trade} candidates…</Empty> : candidates.length === 0 ? (
            <Empty>No {selected.trade} candidates found in Central Database.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-slate-600">
                  <tr>
                    <th className="p-2.5">Candidate Details</th>
                    <th className="p-2.5">Calling Result</th>
                    <th className="p-2.5">Remarks & Next Follow-up</th>
                    <th className="p-2.5">Previous Calling History</th>
                    <th className="p-2.5 text-right">Call / Open</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {candidates.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50 align-top">
                      <td className="p-2.5">
                        <button onClick={() => go(`/candidate/${c._id}`)} className="font-bold text-blue-900 hover:underline">{c.name}</button>
                        <div className="text-[11px] text-slate-500">{c.crmId} · {c.phone}</div>
                        <div className="text-[11px] text-slate-500">{c.address || '—'} · Passport: {c.passportAvailable || '—'} · Age: {c.age || '—'}</div>
                      </td>
                      <td className="p-2.5">
                        <div className="font-semibold">{c.latestDecisionStatus || 'Pending'}</div>
                        <div className="text-[11px] text-slate-500">{c.latestTechStatus || 'Not called'}</div>
                        {c.latestNotInterestedReason && <div className="text-[10px] text-rose-700">{c.latestNotInterestedReason}</div>}
                      </td>
                      <td className="p-2.5">
                        <div className="text-slate-700">{c.latestRemarks || '—'}</div>
                        {c.nextFollowUpDate && <div className="text-[11px] text-amber-700 font-semibold mt-1">Next F/U: {fmtDate(c.nextFollowUpDate)}</div>}
                      </td>
                      <td className="p-2.5 space-y-1 max-w-xs">
                        {!c.recentCalls?.length ? <span className="text-slate-400">No previous calls</span> : c.recentCalls.map((r) => (
                          <div key={r._id} className="text-[11px] bg-slate-100 rounded px-2 py-1">
                            <b>{r.employeeName}</b> ({fmtDate(r.calledAt)}): {r.techStatus}{r.decisionStatus ? ` · ${r.decisionStatus}` : ''}
                            {r.remarks ? ` — ${r.remarks}` : ''}
                          </div>
                        ))}
                      </td>
                      <td className="p-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <a href={`tel:${c.phone}`} className="bg-blue-900 text-white p-1.5 rounded-lg" title="Call"><PhoneCall className="w-3.5 h-3.5" /></a>
                          <Btn variant="light" onClick={() => go(`/candidate/${c._id}`)}>Open</Btn>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
          <Briefcase className="w-5 h-5 text-blue-900" /> Old Database Calling — Active Job Demands
        </h2>
        <p className="text-xs text-slate-500">Kisi bhi Active Job Demand par click karein — Central Database se us Trade ke sabhi matching candidates calling history ke saath khul jayenge.</p>
      </div>

      {loading ? <Empty>Loading Active Job Demands…</Empty> : demands.length === 0 ? (
        <Empty>Filhaal koi Active Job Demand nahi hai.</Empty>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {demands.map((d) => (
            <button key={d._id} onClick={() => openDemand(d)}
              className="bg-white rounded-xl border border-slate-200 hover:border-blue-500 shadow-sm p-4 text-left transition space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-blue-900 text-sm">{d.trade} — {d.country}</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="green">{d.matchedCandidateCount || 0} Candidates in DB</Badge>
                <Badge tone="blue">{d.demandCode}</Badge>
                {d.salary && <Badge tone="slate">{d.salary} {d.currency}</Badge>}
              </div>
              <p className="text-xs text-slate-500">Vacancies: {d.vacancies} · Service Charge: {d.serviceCharge || '—'} · {d.ticketIncluded}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- CENTRAL DATABASE & ROLE QUEUE VIEWS ----------
export function CandidateDatabase({ defaultView = 'all', title = 'Central Candidate Database', hideViewTabs = false }) {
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

  const isCroNotInterested = view === 'cro_not_interested';
  const viewsList = [
    ['all', 'All Candidates'],
    ['my_new_matching', 'New Matching (Round-Robin)'],
    ['cro_not_interested', 'CRO: Active Demand Not Interested'],
    ['cro_no_demand', 'CRO: No Matching Demand'],
    ['cro_pending_followups', 'CRO: Pending Follow-ups'],
    ['cro_completed_followups', 'CRO: Completed Follow-ups'],
    ['assigned_counsellor', 'Assigned to Counsellor'],
    ['inquiry_only', 'Quick Inquiries']
  ];

  const queueTone = (q) => ({
    demand_calling: 'green', relationship: 'blue', counsellor: 'purple', followup: 'amber', inquiry: 'slate'
  }[q] || 'slate');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">Showing <b>{items.length}</b> of <b>{total}</b> candidates</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user.role === 'super_admin' && (
            <Btn variant="light" onClick={() => setShowFilters(!showFilters)}>
              <Filter className="w-4 h-4" /> {showFilters ? 'Hide Filters' : 'Filters'}
            </Btn>
          )}
          {CAN_EXPORT_EXCEL.includes(user.role) && (
            <Btn variant="success" onClick={() => downloadFile(`/candidates/export.csv?${queryString()}`, 'flycend-candidates.csv').catch((e) => notify(e.message, 'error'))}>
              <Download className="w-4 h-4" /> Excel Export
            </Btn>
          )}
        </div>
      </div>

      {!hideViewTabs && user.role === 'super_admin' && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {viewsList.map(([k, lbl]) => (
            <button key={k} onClick={() => { setView(k); setPage(1); }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border ${view === k ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
              {lbl}
            </button>
          ))}
        </div>
      )}

      <Card>
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input value={f.search} onChange={(e) => { setF({ ...f, search: e.target.value }); setPage(1); }}
              placeholder="Search Name, Mobile, CRM ID, Trade, City..."
              className="w-full border rounded-lg pl-9 pr-3 py-2 text-xs" />
          </div>
          {user.role !== 'relationship_officer' && (
            <select value={f.trade} onChange={(e) => { setF({ ...f, trade: e.target.value }); setPage(1); }} className="border rounded-lg px-2.5 py-2 text-xs bg-white">
              <option value="">All Trades</option>
              {trades.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          )}
          {['job_demand_telecaller', 'relationship_officer', 'counsellor'].includes(user.role) && demands.length > 0 && (
            <select value={f.demandId} onChange={(e) => { setF({ ...f, demandId: e.target.value }); setPage(1); }} className="border rounded-lg px-2.5 py-2 text-xs bg-white">
              <option value="">All My Demands ({demands.length})</option>
              {demands.map((d) => <option key={d._id} value={d._id}>{d.demandCode} – {d.trade} ({d.country})</option>)}
            </select>
          )}
        </div>

        {showFilters && user.role === 'super_admin' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t text-xs">
            <select value={f.demandId} onChange={(e) => setF({ ...f, demandId: e.target.value })} className="border rounded-lg p-2 bg-white">
              <option value="">All Active Demands</option>
              {demands.map((d) => <option key={d._id} value={d._id}>{d.demandCode} – {d.trade} ({d.country})</option>)}
            </select>
            <input value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} placeholder="Preferred Country" className="border rounded-lg p-2" />
            <select value={f.decisionStatus} onChange={(e) => setF({ ...f, decisionStatus: e.target.value })} className="border rounded-lg p-2 bg-white">
              <option value="">All Decisions</option>
              {DECISION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={f.telecallerId} onChange={(e) => setF({ ...f, telecallerId: e.target.value })} className="border rounded-lg p-2 bg-white">
              <option value="">All Staff</option>
              {staff.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
            </select>
            <input type="number" value={f.minAge} onChange={(e) => setF({ ...f, minAge: e.target.value })} placeholder="Min Age" className="border rounded-lg p-2" />
            <input type="number" value={f.maxAge} onChange={(e) => setF({ ...f, maxAge: e.target.value })} placeholder="Max Age" className="border rounded-lg p-2" />
            <input type="date" value={f.followUpDate} onChange={(e) => setF({ ...f, followUpDate: e.target.value })} className="border rounded-lg p-2" />
            <Btn variant="light" onClick={() => setF({ search: '', trade: '', country: '', minAge: '', maxAge: '', qualification: '', experience: '', demandId: '', decisionStatus: '', techStatus: '', telecallerId: '', availability: '', regFrom: '', regTo: '', followUpDate: '' })}>Reset</Btn>
          </div>
        )}
      </Card>

      {loading ? <Empty>Loading candidates…</Empty> : items.length === 0 ? <Empty>No candidates found in this list.</Empty> : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b">
              <tr>
                <th className="p-3">Candidate & Registration Info</th>
                <th className="p-3">{isCroNotInterested ? 'Declined Job Demand & Reason' : 'Trade, Queue & Demands'}</th>
                <th className="p-3">{isCroNotInterested ? 'Caller Remarks' : 'Call Status'}</th>
                <th className="p-3">Follow-up / Assignment</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((c) => (
                <tr key={c._id} className="hover:bg-slate-50 align-top">
                  <td className="p-3">
                    <button onClick={() => go(`/candidate/${c._id}`)} className="font-bold text-blue-900 hover:underline text-left">{c.name}</button>
                    <div className="text-[11px] text-slate-500">{c.crmId} · {c.phone}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {c.trade || 'Inquiry'} · {c.address || '—'} · Age: {c.age || '—'} · Passport: {c.passportAvailable || '—'}
                    </div>
                  </td>

                  {isCroNotInterested ? (
                    <>
                      <td className="p-3 space-y-1">
                        <div className="font-bold text-rose-800">
                          {c.rejectedDemandTrade || c.trade} {c.rejectedDemandCountry ? `— ${c.rejectedDemandCountry}` : ''}
                          {c.rejectedDemandCode ? ` (${c.rejectedDemandCode})` : ''}
                        </div>
                        <Badge tone="rose">{c.rejectedReason || c.latestNotInterestedReason || 'Not Interested'}</Badge>
                        {c.rejectedByCallerName && <div className="text-[11px] text-slate-500">Marked by: {c.rejectedByCallerName}</div>}
                      </td>
                      <td className="p-3 text-slate-700 max-w-xs">
                        {c.rejectedRemarks || c.latestRemarks || '—'}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="p-3 space-y-1">
                        <Badge tone={queueTone(c.queue)}>{QUEUE_LABELS[c.queue] || c.queue}</Badge>
                        {c.assignedDemandTelecallerName && (
                          <div className="text-[11px] text-blue-800 font-semibold">Assigned Caller: {c.assignedDemandTelecallerName}</div>
                        )}
                        {c.matchedDemandsInfo?.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {c.matchedDemandsInfo.map((d) => (
                              <span key={d._id} className="text-[10px] px-1.5 py-0.5 rounded border bg-emerald-50 border-emerald-200 text-emerald-800">
                                {d.demandCode} ({d.country})
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{c.latestDecisionStatus || 'Pending'}</div>
                        <div className="text-[11px] text-slate-500">{c.latestTechStatus || 'Not called yet'}</div>
                      </td>
                    </>
                  )}

                  <td className="p-3 text-[11px] text-slate-600">
                    <div>Staff: {c.staffName || c.registeredByName}</div>
                    {c.nextFollowUpDate && <div className="text-amber-700 font-semibold">Next F/U: {fmtDate(c.nextFollowUpDate)}</div>}
                    {c.croLastFollowUpCompletedAt && <div className="text-emerald-700">CRO Called: {fmtDate(c.croLastFollowUpCompletedAt)}</div>}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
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

// ---------- CANDIDATE MASTER PROFILE + CALLING + ROUTING ----------
export function CandidateProfile({ id }) {
  const { user, notify, whatsappChannelUrl } = useContext(AppCtx);
  const [data, setData] = useState(null);
  const [counsellors, setCounsellors] = useState([]);
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);

  const [callForm, setCallForm] = useState({
    demandId: '', techStatus: 'Answered', decisionStatus: '',
    notInterestedReason: '', remarks: '', nextFollowUpDate: ''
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
      const defaultDemId = res.candidate.assignedDemand || (res.candidate.matchedDemandIds?.length === 1 ? res.candidate.matchedDemandIds[0]._id : '');
      if (defaultDemId) setAssignForm((prev) => ({ ...prev, demandId: prev.demandId || defaultDemId }));
      const tf = form?.fields?.find((x) => x.key === 'trade');
      setTrades(tf?.options || []);
      setProfileForm({
        trade: res.candidate.trade || '',
        specialization: res.candidate.specialization || '',
        preferredCountry: res.candidate.preferredCountry || '',
        preferredCountryBudget: res.candidate.preferredCountryBudget || '',
        availability: res.candidate.availability || 'Immediately Available',
        workExperience: res.candidate.workExperience || '',
        skills: res.candidate.skills || ''
      });
    }).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, [id, notify]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Empty>Loading candidate profile…</Empty>;
  if (!data) return <Empty>Candidate not found.</Empty>;

  const { candidate: c, calls = [], whatsappLogs = [] } = data;

  const logCall = async (e) => {
    e.preventDefault();
    try {
      const res = await api(`/candidates/${id}/calls`, { method: 'POST', body: callForm });
      const msg = user.role === 'relationship_officer'
        ? (callForm.decisionStatus === 'Interested'
            ? `Candidate Interested! Re-assigned back to Job Demand Caller${res.reassignedTo ? ` (${res.reassignedTo})` : ''}.`
            : 'Call saved! Next follow-up automatically set for +7 days.')
        : callForm.decisionStatus === 'Not Interested'
          ? `Saved & Round-Robin assigned to Candidate Relationship Officer${res.reassignedTo ? ` (${res.reassignedTo})` : ''}.`
          : 'Calling record saved!';
      notify(msg);
      setCallForm({ demandId: '', techStatus: 'Answered', decisionStatus: '', notInterestedReason: '', remarks: '', nextFollowUpDate: '' });
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const sendWA = async (sent) => {
    if (sent) {
      const text = encodeURIComponent(`Namaste ${c.name}! Flycend International Manpower WhatsApp Channel: ${whatsappChannelUrl || ''}`);
      window.open(`https://wa.me/91${c.phone}?text=${text}`, '_blank', 'noopener,noreferrer');
    }
    try {
      await api(`/candidates/${id}/whatsapp-channel`, { method: 'POST', body: { sent } });
      notify('WhatsApp Channel status updated.');
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const assignCounsellor = async (e) => {
    e.preventDefault();
    try {
      const res = await api(`/candidates/${id}/assign-counsellor`, { method: 'POST', body: assignForm });
      notify(`Candidate assigned to Counsellor: ${res.assignedCounsellor || 'Counsellor Queue'}!`);
      setAssignForm({ counsellorId: '', demandId: assignForm.demandId, remarks: '' });
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const returnToCRO = async (e) => {
    e.preventDefault();
    try {
      await api(`/candidates/${id}/return-followup`, { method: 'POST', body: returnForm });
      notify('Lead sent to Candidate Relationship Officer!');
      setReturnForm({ reason: '', remark: '', nextFollowUpDate: '' });
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      await api(`/candidates/${id}`, { method: 'PATCH', body: profileForm });
      notify('Profile updated!');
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
          <Btn variant="success" onClick={() => sendWA(true)}><MessageCircle className="w-3.5 h-3.5" /> WhatsApp Link</Btn>
          <Btn variant="light" onClick={() => setEditProfile(!editProfile)}>{editProfile ? 'Cancel' : 'Update Preferences / Availability'}</Btn>
        </div>
      </div>

      {/* Declined Job Demand Highlight for CRO Option 1 */}
      {c.rejectedReason && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 text-xs space-y-1">
          <p className="font-extrabold text-rose-900 text-sm">Active Job Demand — Not Interested Details</p>
          <p><b>Job Demand:</b> {c.rejectedDemandCode || '—'} · <b>Position:</b> {c.rejectedDemandTrade || c.trade} · <b>Country:</b> {c.rejectedDemandCountry || '—'}</p>
          <p><b>Not Interested Reason:</b> <span className="font-bold text-rose-800">{c.rejectedReason}</span></p>
          <p><b>Job Demand Caller Remarks ({c.rejectedByCallerName || 'Caller'}):</b> {c.rejectedRemarks || '—'}</p>
        </div>
      )}

      {/* Full Registration Details */}
      <Card title="Full Candidate Registration Details">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-slate-900">{c.name}</h2>
              <Badge tone="blue">{c.crmId}</Badge>
              <Badge tone="green">{QUEUE_LABELS[c.queue] || c.queue}</Badge>
            </div>
            <p className="text-xs text-slate-500 mt-1">Staff: <b>{c.staffName || c.registeredByName}</b> · Registered: {fmtDateTime(c.registeredAt)} · Source: {c.leadSource}{c.assignedCROName ? ` · CRO: ${c.assignedCROName}` : ''}{c.assignedDemandTelecallerName ? ` · Demand Caller: ${c.assignedDemandTelecallerName}` : ''}</p>
          </div>
          {c.assignedCounsellorName && <Badge tone="purple">Counsellor: {c.assignedCounsellorName}</Badge>}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t text-xs">
          <div><span className="text-slate-400 block">Contact Number</span><b>{c.phone}</b></div>
          <div><span className="text-slate-400 block">Passport Available</span><b>{c.passportAvailable || '—'}</b></div>
          <div><span className="text-slate-400 block">Work / Trade</span><b>{c.trade || '—'}</b></div>
          <div><span className="text-slate-400 block">Specialization</span><b>{c.specialization || '—'}</b></div>
          <div><span className="text-slate-400 block">Address (State/City)</span><b>{c.address || '—'}</b></div>
          <div><span className="text-slate-400 block">Education / Age</span><b>{c.education || '—'} / {c.age || '—'}</b></div>
          <div><span className="text-slate-400 block">Gulf / Other Return</span><b>{c.gulfReturn || '—'}</b></div>
          <div><span className="text-slate-400 block">English Level</span><b>{c.englishLevel || '—'}</b></div>
          <div className="col-span-2"><span className="text-slate-400 block">Work Experience</span><b>{c.workExperience || '—'}</b></div>
          <div className="col-span-2"><span className="text-slate-400 block">Preferred Country & Budget</span><b>{c.preferredCountryBudget || c.preferredCountry || '—'}</b></div>
          <div><span className="text-slate-400 block">Availability</span><b>{c.availability || '—'}</b></div>
          <div><span className="text-slate-400 block">Next Follow-up</span><b className="text-amber-700">{fmtDate(c.nextFollowUpDate)}</b></div>
        </div>
      </Card>

      {editProfile && (
        <Card title="Update Candidate Job Preference, Trade & Availability">
          <form onSubmit={saveProfile} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <select value={profileForm.trade} onChange={(e) => setProfileForm({ ...profileForm, trade: e.target.value })} className="border rounded-lg p-2 bg-white">
              <option value="">-- Trade --</option>
              {trades.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={profileForm.availability} onChange={(e) => setProfileForm({ ...profileForm, availability: e.target.value })} className="border rounded-lg p-2 bg-white">
              {AVAILABILITY_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <input value={profileForm.preferredCountryBudget} onChange={(e) => setProfileForm({ ...profileForm, preferredCountryBudget: e.target.value })} placeholder="Preferred Country & Budget" className="border rounded-lg p-2" />
            <input value={profileForm.workExperience} onChange={(e) => setProfileForm({ ...profileForm, workExperience: e.target.value })} placeholder="Work Experience" className="sm:col-span-2 border rounded-lg p-2" />
            <Btn type="submit"><Save className="w-4 h-4" /> Save Updates</Btn>
          </form>
        </Card>
      )}

      {/* Matched Active Job Demands */}
      <Card title={`Matched Active Job Demands (${c.matchedDemandIds?.length || 0})`}>
        {!c.matchedDemandIds?.length ? (
          <p className="text-xs text-slate-500">No Active Job Demand for {c.trade || 'this trade'} right now.</p>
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
                <p>Salary: <b>{d.salary} {d.currency}</b> · Service Charge: <b>{d.serviceCharge || '—'}</b> · {d.ticketIncluded}</p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Call Logger */}
        <Card title="Log Call Result">
          <form onSubmit={logCall} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="font-semibold block mb-1">Active Job Demand</label>
                <select value={callForm.demandId} onChange={(e) => setCallForm({ ...callForm, demandId: e.target.value })} className="w-full border rounded-lg p-2 bg-white">
                  <option value="">-- Select Demand --</option>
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
                <label className="font-semibold block mb-1">Candidate Decision</label>
                <select value={callForm.decisionStatus} onChange={(e) => setCallForm({ ...callForm, decisionStatus: e.target.value })} className="w-full border rounded-lg p-2 bg-white">
                  <option value="">-- None --</option>
                  {DECISION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">
                  Next Follow-up {user.role === 'relationship_officer' && '(Auto +7 days if blank)'}
                </label>
                <input type="date" value={callForm.nextFollowUpDate} onChange={(e) => setCallForm({ ...callForm, nextFollowUpDate: e.target.value })} className="w-full border rounded-lg p-2" />
              </div>
            </div>

            {callForm.decisionStatus === 'Not Interested' && (
              <div>
                <label className="font-semibold text-rose-700 block mb-1">Not Interested Reason *</label>
                <select value={callForm.notInterestedReason} onChange={(e) => setCallForm({ ...callForm, notInterestedReason: e.target.value })} required className="w-full border border-rose-300 rounded-lg p-2 bg-white">
                  <option value="">-- Select Reason --</option>
                  {NOT_INTERESTED_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                {user.role === 'job_demand_telecaller' && (
                  <p className="text-[11px] text-amber-700 mt-1">Note: Not Interested save karte hi candidate automatically Candidate Relationship Officer ko assign ho jayega.</p>
                )}
              </div>
            )}

            <textarea rows={2} value={callForm.remarks} onChange={(e) => setCallForm({ ...callForm, remarks: e.target.value })}
              required={callForm.decisionStatus === 'Not Interested'} placeholder="Calling remarks..." className="w-full border rounded-lg p-2" />
            <Btn type="submit" className="w-full">Save Call Record</Btn>
          </form>
        </Card>

        {/* Re-assign Back to Job Demand Caller (for CRO) + Assign to Counsellor */}
        <div className="space-y-4">
          {(user.role === 'relationship_officer' || user.role === 'super_admin') && c.queue === 'relationship' && (
            <Card title="Candidate Said Yes Again → Send Back to Job Demand Caller">
              <p className="text-xs text-slate-600 mb-2.5">
                Agar candidate dobara Interested ho gaya hai, to click karein — ye lead Round-Robin ke through wapas <b>Job Demand Caller Dashboard</b> me assign ho jayegi.
              </p>
              <Btn variant="primary" className="w-full" onClick={async () => {
                try {
                  const res = await api(`/candidates/${id}/reassign-demand-caller`, { method: 'POST', body: {} });
                  notify(`Re-assigned back to Job Demand Caller${res.assignedCaller ? ` (${res.assignedCaller})` : ''}!`);
                  load();
                } catch (err) { notify(err.message, 'error'); }
              }}>
                Re-assign to Job Demand Caller Dashboard
              </Btn>
            </Card>
          )}
          <Card title="Interested → Assign Directly to Counsellor">
            {(() => {
              const selDem = (c.matchedDemandIds || []).find((d) => String(d._id) === String(assignForm.demandId));
              const demAssignedIds = (selDem?.assignedCounsellors || []).map((x) => (typeof x === 'string' ? x : x?._id)).filter(Boolean);
              const eligibleCounsellors = demAssignedIds.length > 0
                ? counsellors.filter((u) => demAssignedIds.includes(String(u._id)))
                : counsellors;
              return (
                <form onSubmit={assignCounsellor} className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select value={assignForm.demandId} onChange={(e) => setAssignForm({ ...assignForm, demandId: e.target.value, counsellorId: '' })} className="border rounded-lg p-2 bg-white">
                      <option value="">-- Related Demand --</option>
                      {(c.matchedDemandIds || []).map((d) => <option key={d._id} value={d._id}>{d.demandCode} – {d.trade} ({d.country})</option>)}
                    </select>
                    <select value={assignForm.counsellorId} onChange={(e) => setAssignForm({ ...assignForm, counsellorId: e.target.value })} className="border rounded-lg p-2 bg-white">
                      <option value="">
                        {eligibleCounsellors.length === 1
                          ? `Auto → ${eligibleCounsellors[0].name}`
                          : `-- Auto Equal Split (${eligibleCounsellors.length} Counsellors) --`}
                      </option>
                      {eligibleCounsellors.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
                    </select>
                  </div>
                  {demAssignedIds.length > 0 && (
                    <p className="text-[11px] text-purple-800 bg-purple-50 border border-purple-200 rounded px-2 py-1">
                      Is demand par sirf <b>{eligibleCounsellors.map((u) => u.name).join(', ') || 'assigned counsellor'}</b> ko access hai. Auto rakhne par barabar (Round-Robin) batega.
                    </p>
                  )}
                  <input value={assignForm.remarks} onChange={(e) => setAssignForm({ ...assignForm, remarks: e.target.value })} placeholder="Assignment note..." className="w-full border rounded-lg p-2" />
                  <Btn type="submit" variant="success" className="w-full"><UserCheck className="w-4 h-4" /> Assign to Counsellor</Btn>
                </form>
              );
            })()}
          </Card>

          {(user.role === 'counsellor' || user.role === 'super_admin') && (
            <Card title="Counsellor: Return Not Interested Lead to CRO">
              <form onSubmit={returnToCRO} className="space-y-2.5 text-xs">
                <select value={returnForm.reason} onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })} required className="w-full border rounded-lg p-2 bg-white">
                  <option value="">-- Select Reason * --</option>
                  {NOT_INTERESTED_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <input value={returnForm.remark} onChange={(e) => setReturnForm({ ...returnForm, remark: e.target.value })} required placeholder="Remarks *" className="w-full border rounded-lg p-2" />
                <Btn type="submit" variant="amber" className="w-full"><RotateCcw className="w-4 h-4" /> Send to CRO Follow-up</Btn>
              </form>
            </Card>
          )}
        </div>
      </div>

      {/* Permanent Calling History */}
      <Card title={`Permanent Calling History (${calls.length})`}>
        {calls.length === 0 ? <p className="text-xs text-slate-500">No calls logged yet.</p> : (
          <div className="space-y-2">
            {calls.map((r) => (
              <div key={r._id} className="border rounded-lg p-3 text-xs bg-slate-50 flex flex-wrap justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-900">{r.employeeName}</span>
                    <Badge tone="blue">{r.techStatus}</Badge>
                    {r.decisionStatus && <Badge tone={r.decisionStatus === 'Interested' ? 'green' : r.decisionStatus === 'Not Interested' ? 'rose' : 'amber'}>{r.decisionStatus}</Badge>}
                    {r.demandLabel && <Badge tone="slate">{r.demandLabel}</Badge>}
                  </div>
                  {r.notInterestedReason && <p className="text-rose-700 font-semibold">Reason: {r.notInterestedReason}</p>}
                  {r.remarks && <p className="text-slate-700">{r.remarks}</p>}
                  {r.nextFollowUpDate && <p className="text-amber-700">Next Follow-up: {fmtDate(r.nextFollowUpDate)}</p>}
                </div>
                <div className="text-[11px] text-slate-500 text-right">{fmtDateTime(r.calledAt)}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {whatsappLogs.length > 0 && (
        <Card title={`WhatsApp Activity (${whatsappLogs.length})`}>
          <div className="space-y-1.5 text-xs">
            {whatsappLogs.map((w) => (
              <div key={w._id} className="border rounded p-2 flex justify-between gap-2">
                <div><b>{w.employeeName}</b> ({w.deliveryStatus}): {w.body}</div>
                <div className="text-slate-400 shrink-0">{fmtDateTime(w.createdAt)}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
