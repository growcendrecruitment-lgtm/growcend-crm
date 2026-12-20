import React, { useContext, useEffect, useState } from 'react';
import { UserPlus, AlertTriangle, CheckCircle2, MessageCircle, ExternalLink } from 'lucide-react';
import { api } from './api';
import { AppCtx, Btn, Card, Badge, go, fmtDateTime } from './ui';
import {
  LEAD_SOURCES, TECH_CALL_STATUSES, DECISION_STATUSES, NOT_INTERESTED_REASONS,
  AVAILABILITY_OPTIONS, QUEUE_LABELS
} from './constants.js';

export default function CandidateRegForm() {
  const { user, notify, whatsappChannelUrl } = useContext(AppCtx);
  const [formDef, setFormDef] = useState(null);
  const [mode, setMode] = useState('full'); // 'full' | 'inquiry_only'
  const [vals, setVals] = useState({
    leadSource: 'Direct Phone Calls',
    passportAvailable: 'Yes',
    gulfReturn: 'No',
    availability: 'Immediately Available',
    isOldDatabase: false,
    initialTechStatus: 'Answered',
    initialDecisionStatus: 'Interested',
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

  useEffect(() => {
    api('/forms/candidate_registration').then(setFormDef).catch((e) => notify(e.message, 'error'));
  }, [notify]);

  const setField = (k, v) => setVals((prev) => ({ ...prev, [k]: v }));

  const checkPhone = async (raw) => {
    setField('phone', raw);
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length >= 10) {
      try {
        const res = await api(`/candidates/check-phone?phone=${encodeURIComponent(raw)}`);
        setDup(res.exists ? res.candidate : null);
      } catch { setDup(null); }
    } else {
      setDup(null);
    }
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
    if (dup) return notify('Ye mobile number pehle se database me hai! Existing profile kholein.', 'error');
    if (mode === 'inquiry_only' && vals.initialDecisionStatus === 'Not Interested' && (!vals.initialNotInterestedReason || !vals.initialRemarks?.trim())) {
      return notify('Not Interested chunne par Reason aur Remarks zaroori hain.', 'error');
    }
    setSaving(true);
    try {
      const payload = {
        ...vals,
        registrationType: mode,
        customData
      };
      const res = await api('/candidates', { method: 'POST', body: payload });
      setResult(res);
      notify(`Candidate ${res.candidate.crmId} saved!`);
      setVals({
        leadSource: vals.leadSource,
        passportAvailable: 'Yes',
        gulfReturn: 'No',
        availability: 'Immediately Available',
        isOldDatabase: false,
        initialTechStatus: 'Answered',
        initialDecisionStatus: 'Interested',
        initialNotInterestedReason: '',
        initialRemarks: '',
        nextFollowUpDate: '',
        whatsappLinkSent: false,
        whatsappRemark: ''
      });
      setCustomData({});
      setDup(null);
    } catch (err) {
      if (err.status === 409 && err.data?.duplicate) setDup(err.data.duplicate);
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const activeFields = (formDef?.fields || []).filter((f) => f.active !== false);

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-blue-900" /> {formDef?.title || 'New Candidate Registration Form'}
          </h2>
          <p className="text-xs text-slate-500">Staff auto-filled: <b>{user.name}</b> · Automatic Job Demand Matching enabled</p>
        </div>
        <div className="flex gap-2 bg-white p-1 rounded-lg border border-slate-200">
          <button type="button" onClick={() => setMode('full')}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${mode === 'full' ? 'bg-blue-900 text-white' : 'text-slate-600'}`}>
            Full Candidate Registration
          </button>
          <button type="button" onClick={() => setMode('inquiry_only')}
            className={`px-3 py-1.5 rounded text-xs font-semibold ${mode === 'inquiry_only' ? 'bg-amber-600 text-white' : 'text-slate-600'}`}>
            Quick Inquiry Only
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
            <Btn variant="light" onClick={() => go(`/candidate/${result.candidate._id}`)}>
              Open Master Profile <ExternalLink className="w-3.5 h-3.5" />
            </Btn>
          </div>
          <p className="text-xs text-emerald-800">
            <b>Automatic Routing:</b> <Badge tone={result.routedQueue === 'demand_calling' ? 'green' : 'blue'}>{QUEUE_LABELS[result.routedQueue] || result.routedQueue}</Badge>
            {result.matchedDemands?.length > 0
              ? ` — Matched ${result.matchedDemands.length} Active Demand(s): ${result.matchedDemands.map((d) => `${d.demandCode} ${d.trade} (${d.country})`).join(', ')}`
              : ' — Is trade ki koi Active Demand nahi hai, isliye Candidate Relationship Officer Queue me bheja gaya.'}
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
          <Btn variant="danger" onClick={() => go(`/candidate/${dup._id}`)}>Open Existing Profile</Btn>
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <Card title="1. Lead Source & Auto-Captured Staff Details">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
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
            <div className="flex items-end">
              <label className="flex items-center gap-2 border rounded-lg p-2 w-full bg-slate-50 cursor-pointer">
                <input type="checkbox" checked={!!vals.isOldDatabase} onChange={(e) => setField('isOldDatabase', e.target.checked)} />
                <span className="font-semibold text-slate-700">Mark as Old Database Entry</span>
              </label>
            </div>
          </div>
        </Card>

        <Card title={mode === 'full' ? '2. Candidate Registration Details (Google Form Structure)' : '2. Quick Inquiry Details'}>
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

        <Card title="3. First Call Status & WhatsApp Channel Link">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Technical Call Status</label>
              <select value={vals.initialTechStatus} onChange={(e) => setField('initialTechStatus', e.target.value)} className="w-full border rounded-lg p-2 bg-white">
                {TECH_CALL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Candidate Decision Status</label>
              <select value={vals.initialDecisionStatus} onChange={(e) => setField('initialDecisionStatus', e.target.value)} className="w-full border rounded-lg p-2 bg-white">
                <option value="">-- Optional --</option>
                {DECISION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Next Follow-up Date</label>
              <input type="date" value={vals.nextFollowUpDate} onChange={(e) => setField('nextFollowUpDate', e.target.value)} className="w-full border rounded-lg p-2" />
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
            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Call Remarks</label>
              <input value={vals.initialRemarks} onChange={(e) => setField('initialRemarks', e.target.value)} placeholder="Short call summary..." className="w-full border rounded-lg p-2" />
            </div>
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
                placeholder="Remark if WhatsApp link not sent..." className="border rounded-lg p-1.5 w-full sm:w-64" />
            )}
          </div>
        </Card>

        <div className="flex justify-end gap-2">
          <Btn type="submit" disabled={saving || !!dup} className="px-6 py-2.5">
            {saving ? 'Saving…' : mode === 'full' ? 'Save & Auto-Match Demand' : 'Save Inquiry Record'}
          </Btn>
        </div>
      </form>
    </div>
  );
}
