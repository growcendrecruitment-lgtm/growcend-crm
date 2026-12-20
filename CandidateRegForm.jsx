import React, { useCallback, useContext, useEffect, useState } from 'react';
import {
  UserPlus, AlertTriangle, CheckCircle2, MessageCircle, ExternalLink,
  PhoneCall, PhoneMissed, ClipboardCheck, RefreshCw
} from 'lucide-react';
import { api } from './api';
import { AppCtx, Btn, Card, Badge, Empty, go, fmtDateTime } from './ui';
import {
  LEAD_SOURCES, TECH_CALL_STATUSES, DECISION_STATUSES, NOT_INTERESTED_REASONS,
  AVAILABILITY_OPTIONS, QUEUE_LABELS
} from './constants.js';

// Compact 4-tile live KPI bar for New Lead Caller
function NewLeadTodayBar({ stats, onOpenSummary }) {
  if (!stats) return null;
  const tiles = [
    { label: 'Forms Filled Today', sub: `${stats.fullFormsToday} Full · ${stats.inquiriesToday} Inquiry`, value: stats.formsFilledToday, tone: 'text-blue-900', icon: ClipboardCheck },
    { label: 'Total Calls Today', sub: 'Incoming / Outgoing', value: stats.totalCallsToday, tone: 'text-slate-800', icon: PhoneCall },
    { label: 'Answered Calls', sub: 'Jawab Diye Gaye', value: stats.answeredCallsToday, tone: 'text-emerald-700', icon: CheckCircle2 },
    { label: 'Missed Calls Pending', sub: 'Wapas Call Karna Hai', value: stats.missedPendingCount, tone: 'text-rose-700', icon: PhoneMissed }
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
      {tiles.map((t) => {
        const Icon = t.icon;
        return (
          <button key={t.label} type="button" onClick={onOpenSummary}
            className="bg-white rounded-xl border border-slate-200 hover:border-blue-400 p-3 text-left shadow-sm transition">
            <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
              <span>{t.label}</span>
              <Icon className={`w-4 h-4 ${t.tone}`} />
            </div>
            <div className={`text-2xl font-extrabold mt-1 ${t.tone}`}>{t.value}</div>
            <div className="text-[10px] text-slate-400">{t.sub}</div>
          </button>
        );
      })}
    </div>
  );
}

// Dedicated "My Today's Work & Missed Calls" Screen for New Lead Caller
export function NewLeadMySummary() {
  const { notify } = useContext(AppCtx);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cbId, setCbId] = useState(null);
  const [cbStatus, setCbStatus] = useState('Answered');
  const [cbRemark, setCbRemark] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    api('/new-lead/my-summary')
      .then(setData)
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoading(false));
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  const submitCallback = async (e) => {
    e.preventDefault();
    try {
      await api(`/new-lead/missed-callback/${cbId}`, { method: 'POST', body: { techStatus: cbStatus, remarks: cbRemark } });
      notify('Callback status updated!');
      setCbId(null);
      setCbRemark('');
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  if (loading) return <Empty>Loading your today&apos;s summary…</Empty>;
  if (!data) return <Empty>Could not load summary.</Empty>;

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">My Today&apos;s Work &amp; Missed Calls</h2>
          <p className="text-xs text-slate-500">Aaj aapne kitne forms bhare, kitne calls aaye/answer kiye, aur kaunse missed calls wapas karne hain.</p>
        </div>
        <Btn variant="light" onClick={load}><RefreshCw className="w-3.5 h-3.5" /> Refresh</Btn>
      </div>

      <NewLeadTodayBar stats={data} onOpenSummary={() => {}} />

      {/* Pending Missed Calls to Call Back */}
      <Card title={`Pending Missed / Unanswered Calls to Call Back (${data.missedList?.length || 0})`}>
        {!data.missedList?.length ? (
          <p className="text-xs text-emerald-700 font-semibold">Great! Abhi koi pending missed call nahi hai.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {data.missedList.map((m) => (
              <div key={m._id} className="border rounded-lg p-3 bg-rose-50/40 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900">{m.name}</span>
                    <span className="text-slate-500 ml-2">{m.phone} · {m.crmId}</span>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      <Badge tone="rose">{m.latestTechStatus}</Badge>
                      <Badge tone="slate">{m.trade || 'Quick Inquiry'}</Badge>
                    </div>
                    {m.latestRemarks && <p className="text-[11px] text-slate-600 mt-1">Remark: {m.latestRemarks}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <a href={`tel:${m.phone}`} className="bg-blue-900 text-white px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1">
                      <PhoneCall className="w-3.5 h-3.5" /> Call Back
                    </a>
                    <Btn variant="light" onClick={() => { setCbId(cbId === m._id ? null : m._id); setCbStatus('Answered'); setCbRemark(''); }}>
                      Update Status
                    </Btn>
                  </div>
                </div>

                {cbId === m._id && (
                  <form onSubmit={submitCallback} className="pt-2 border-t flex flex-wrap gap-2">
                    <select value={cbStatus} onChange={(e) => setCbStatus(e.target.value)} className="border rounded-lg p-1.5 bg-white">
                      {TECH_CALL_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                    <input value={cbRemark} onChange={(e) => setCbRemark(e.target.value)} placeholder="Callback remark..." className="flex-1 min-w-[160px] border rounded-lg p-1.5 bg-white" />
                    <Btn type="submit" variant="success">Save</Btn>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Today's Filled Forms List */}
      <Card title={`Forms & Inquiries Filled Today (${data.todayForms?.length || 0})`}>
        {!data.todayForms?.length ? (
          <p className="text-xs text-slate-500">Aaj abhi tak koi form submit nahi hua hai.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b text-slate-600">
                <tr>
                  <th className="p-2">Time</th>
                  <th className="p-2">Candidate</th>
                  <th className="p-2">Type / Trade</th>
                  <th className="p-2">Call Status</th>
                  <th className="p-2">WhatsApp Link</th>
                  <th className="p-2">Routed Queue</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.todayForms.map((c) => (
                  <tr key={c._id}>
                    <td className="p-2 text-slate-500">{fmtDateTime(c.registeredAt)}</td>
                    <td className="p-2 font-bold">{c.name} <span className="font-normal text-slate-500">({c.phone})</span></td>
                    <td className="p-2">{c.registrationType === 'full' ? (c.trade || 'Full Form') : 'Quick Inquiry'}</td>
                    <td className="p-2"><Badge tone={c.latestTechStatus === 'Answered' ? 'green' : 'amber'}>{c.latestTechStatus || '—'}</Badge></td>
                    <td className="p-2">{c.whatsappChannel?.sent ? <Badge tone="green">Sent</Badge> : <Badge tone="slate">Not Sent</Badge>}</td>
                    <td className="p-2"><Badge tone="blue">{QUEUE_LABELS[c.queue] || c.queue}</Badge></td>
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

export default function CandidateRegForm({ initialMode = 'full' }) {
  const { user, notify, whatsappChannelUrl } = useContext(AppCtx);
  const [formDef, setFormDef] = useState(null);
  const [myStats, setMyStats] = useState(null);
  const [mode, setMode] = useState(initialMode);
  const [vals, setVals] = useState({
    leadSource: 'Direct Phone Calls',
    passportAvailable: 'Yes',
    gulfReturn: 'No',
    availability: 'Immediately Available',
    isOldDatabase: false,
    initialTechStatus: 'Answered',
    initialDecisionStatus: initialMode === 'full' ? 'Interested' : '',
    initialNotInterestedReason: '',
    initialRemarks: '',
    nextFollowUpDate: '',
    whatsappLinkSent: false,
    whatsappRemark: ''
  });
  const [customData, setCustomData] = useState({});
  const [dup, setDup] = useState(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);

  const loadStats = useCallback(() => {
    if (user.role === 'new_lead_telecaller' || user.role === 'super_admin') {
      api('/new-lead/my-summary').then(setMyStats).catch(() => {});
    }
  }, [user.role]);

  useEffect(() => { setMode(initialMode); }, [initialMode]);
  useEffect(() => {
    api('/forms/candidate_registration').then(setFormDef).catch((e) => notify(e.message, 'error'));
    loadStats();
  }, [notify, loadStats]);

  const setField = (k, v) => setVals((prev) => ({ ...prev, [k]: v }));

  const checkPhone = async (raw) => {
    setField('phone', raw);
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length >= 10) {
      try {
        const res = await api(`/candidates/check-phone?phone=${encodeURIComponent(raw)}`);
        setDup(res.exists ? res.candidate : null);
      } catch { setDup(null); }
    } else setDup(null);
  };

  const openWhatsAppChannel = () => {
    const digits = String(vals.phone || '').replace(/\D/g, '').slice(-10);
    if (!digits) return notify('Pehle Contact Number daalein', 'error');
    const text = encodeURIComponent(
      `Namaste ${vals.name || ''}! Flycend International Manpower ke latest overseas job updates ke liye hamara official WhatsApp Channel join karein: ${whatsappChannelUrl || ''}`
    );
    window.open(`https://wa.me/91${digits}?text=${text}`, '_blank', 'noopener,noreferrer');
    setField('whatsappLinkSent', true);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (dup) return notify('Ye mobile number pehle se database me hai!', 'error');
    if (mode === 'inquiry_only' && vals.initialDecisionStatus === 'Not Interested' && (!vals.initialNotInterestedReason || !vals.initialRemarks?.trim())) {
      return notify('Not Interested chunne par Reason aur Remarks zaroori hain.', 'error');
    }
    setSaving(true);
    try {
      const res = await api('/candidates', { method: 'POST', body: { ...vals, registrationType: mode, customData } });
      setResult(res);
      notify(`Candidate ${res.candidate.crmId} saved!`);
      loadStats();
      setVals({
        leadSource: vals.leadSource, passportAvailable: 'Yes', gulfReturn: 'No',
        availability: 'Immediately Available', isOldDatabase: false,
        initialTechStatus: 'Answered', initialDecisionStatus: mode === 'full' ? 'Interested' : '',
        initialNotInterestedReason: '', initialRemarks: '', nextFollowUpDate: '',
        whatsappLinkSent: false, whatsappRemark: ''
      });
      setCustomData({});
      setDup(null);
    } catch (err) {
      if (err.status === 409 && err.data?.duplicate) setDup(err.data.duplicate);
      notify(err.message, 'error');
    } finally { setSaving(false); }
  };

  const activeFields = (formDef?.fields || []).filter((f) => f.active !== false);

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {user.role === 'new_lead_telecaller' && (
        <NewLeadTodayBar stats={myStats} onOpenSummary={() => go('/my-today')} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-blue-900" />
            {mode === 'full' ? (formDef?.title || 'Full Candidate Registration Form') : 'Quick Inquiry Only'}
          </h2>
          <p className="text-xs text-slate-500">Staff auto-filled: <b>{user.name}</b> · Date &amp; Time auto-saved · Round-Robin Demand Matching active</p>
        </div>
        <div className="flex gap-2 bg-white p-1 rounded-lg border border-slate-200">
          <button type="button" onClick={() => setMode('full')}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${mode === 'full' ? 'bg-blue-900 text-white' : 'text-slate-600'}`}>
            Option 1: Full Registration
          </button>
          <button type="button" onClick={() => setMode('inquiry_only')}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${mode === 'inquiry_only' ? 'bg-amber-600 text-white' : 'text-slate-600'}`}>
            Option 2: Quick Inquiry Only
          </button>
        </div>
      </div>

      {result && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Saved: {result.candidate.name} ({result.candidate.crmId})
            </div>
            {user.role !== 'new_lead_telecaller' && (
              <Btn variant="light" onClick={() => go(`/candidate/${result.candidate._id}`)}>
                Open Profile <ExternalLink className="w-3.5 h-3.5" />
              </Btn>
            )}
          </div>
          <p className="text-xs text-emerald-800">
            <b>Automatic Routing:</b> <Badge tone={result.routedQueue === 'demand_calling' ? 'green' : 'blue'}>{QUEUE_LABELS[result.routedQueue] || result.routedQueue}</Badge>
            {result.assignedCaller && <> · Round-Robin Assigned to: <b>{result.assignedCaller}</b></>}
          </p>
        </div>
      )}

      {dup && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2 text-xs text-rose-800">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <p className="font-bold">Duplicate Mobile Number Alert!</p>
              <p>{dup.name} ({dup.crmId}) · Trade: {dup.trade || '—'} · Registered by {dup.registeredByName} on {fmtDateTime(dup.createdAt)}</p>
            </div>
          </div>
          {user.role !== 'new_lead_telecaller' && (
            <Btn variant="danger" onClick={() => go(`/candidate/${dup._id}`)}>Open Existing Profile</Btn>
          )}
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <Card title="1. Auto-Captured Staff & Lead Source">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Staff (Automatic)</label>
              <input value={user.name} disabled className="w-full border rounded-lg p-2 bg-slate-100 text-slate-700 font-semibold" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Lead Source *</label>
              <select value={vals.leadSource} onChange={(e) => setField('leadSource', e.target.value)} className="w-full border rounded-lg p-2 bg-white">
                {LEAD_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
        </Card>

        <Card title={mode === 'full' ? '2. Full Candidate Registration Details' : '2. Quick Inquiry Details'}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {activeFields.map((f) => {
              if (f.key === 'staff') return null;
              if (mode === 'inquiry_only' && !['name', 'phone', 'trade', 'address'].includes(f.key)) return null;

              const isSystem = f.system;
              const value = isSystem ? (vals[f.key] ?? '') : (customData[f.key] ?? '');
              const onChange = (v) => {
                if (f.key === 'phone') checkPhone(v);
                else if (isSystem) setField(f.key, v);
                else setCustomData((p) => ({ ...p, [f.key]: v }));
              };
              const isRequired = mode === 'full' ? f.required : (f.key === 'name' || f.key === 'phone');

              return (
                <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {f.label} {isRequired && <span className="text-rose-600">*</span>}
                  </label>
                  {f.type === 'select' ? (
                    <select value={value} onChange={(e) => onChange(e.target.value)} required={isRequired}
                      className="w-full border rounded-lg p-2 bg-white focus:ring-2 focus:ring-blue-600">
                      <option value="">-- Select --</option>
                      {(f.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} required={isRequired}
                      className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-blue-600" />
                  ) : (
                    <input
                      type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                      value={value}
                      onChange={(e) => onChange(e.target.value)}
                      required={isRequired}
                      placeholder={f.key === 'phone' ? '10-digit mobile number' : ''}
                      className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-blue-600"
                    />
                  )}
                </div>
              );
            })}

            {mode === 'full' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Candidate Availability</label>
                <select value={vals.availability} onChange={(e) => setField('availability', e.target.value)} className="w-full border rounded-lg p-2 bg-white">
                  {AVAILABILITY_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
            )}
          </div>
        </Card>

        <Card title="3. Call Status & WhatsApp Channel Link Tracking">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Technical Call Status</label>
              <select value={vals.initialTechStatus} onChange={(e) => setField('initialTechStatus', e.target.value)} className="w-full border rounded-lg p-2 bg-white">
                {TECH_CALL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Candidate Decision</label>
              <select value={vals.initialDecisionStatus} onChange={(e) => setField('initialDecisionStatus', e.target.value)} className="w-full border rounded-lg p-2 bg-white">
                <option value="">-- Optional --</option>
                {DECISION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Remarks</label>
              <input value={vals.initialRemarks} onChange={(e) => setField('initialRemarks', e.target.value)} placeholder="Short call remark..." className="w-full border rounded-lg p-2" />
            </div>
            {vals.initialDecisionStatus === 'Not Interested' && (
              <div className="sm:col-span-3">
                <label className="block font-semibold text-rose-700 mb-1">Not Interested Reason *</label>
                <select value={vals.initialNotInterestedReason} onChange={(e) => setField('initialNotInterestedReason', e.target.value)} className="w-full border border-rose-300 rounded-lg p-2 bg-white">
                  <option value="">-- Select Reason --</option>
                  {NOT_INTERESTED_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <Btn type="button" variant="success" onClick={openWhatsAppChannel}>
                <MessageCircle className="w-4 h-4" /> Send WhatsApp Channel Link
              </Btn>
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={!!vals.whatsappLinkSent} onChange={(e) => setField('whatsappLinkSent', e.target.checked)} />
                WhatsApp Channel Link Sent (Yes)
              </label>
            </div>
            {!vals.whatsappLinkSent && (
              <input value={vals.whatsappRemark} onChange={(e) => setField('whatsappRemark', e.target.value)}
                placeholder="Not Sent Remark (required if not sent)..." className="border rounded-lg p-1.5 w-full sm:w-72" />
            )}
          </div>
        </Card>

        <div className="flex justify-end">
          <Btn type="submit" disabled={saving || !!dup} className="px-6 py-2.5">
            {saving ? 'Saving…' : mode === 'full' ? 'Save Candidate & Auto-Match' : 'Save Quick Inquiry'}
          </Btn>
        </div>
      </form>
    </div>
  );
}
