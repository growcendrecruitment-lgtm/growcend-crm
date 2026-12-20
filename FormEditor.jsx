import React, { useCallback, useContext, useEffect, useState } from 'react';
import { FileEdit, Plus, Trash2, Save, History } from 'lucide-react';
import { api } from './api';
import { AppCtx, Btn, Card, Badge, Empty, fmtDateTime } from './ui';

export default function FormEditor() {
  const { notify } = useContext(AppCtx);
  const [forms, setForms] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState('candidate_registration');
  const [form, setForm] = useState(null);
  const [newTrade, setNewTrade] = useState('');
  const [newField, setNewField] = useState({ label: '', type: 'text', required: false, optionsText: '' });
  const [newFormTitle, setNewFormTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    api('/forms').then((list) => {
      setForms(list || []);
      const cur = (list || []).find((x) => x.slug === selectedSlug) || list?.[0];
      if (cur) { setForm(JSON.parse(JSON.stringify(cur))); setSelectedSlug(cur.slug); }
    }).catch((e) => notify(e.message, 'error'));
  }, [selectedSlug, notify]);

  useEffect(() => { load(); }, [load]);

  const addQuickTrade = async (e) => {
    e.preventDefault();
    if (!newTrade.trim()) return;
    try {
      await api('/forms/candidate_registration/trades', { method: 'POST', body: { trade: newTrade.trim() } });
      notify(`Trade "${newTrade.trim()}" added to New Candidate Registration Form!`);
      setNewTrade('');
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const updateField = (idx, patch) => {
    setForm((prev) => {
      const fields = [...prev.fields];
      fields[idx] = { ...fields[idx], ...patch };
      return { ...prev, fields };
    });
  };

  const addCustomField = (e) => {
    e.preventDefault();
    if (!newField.label.trim()) return;
    const key = newField.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + Date.now().toString().slice(-3);
    const options = newField.type === 'select'
      ? newField.optionsText.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    setForm((prev) => ({
      ...prev,
      fields: [...prev.fields, { key, label: newField.label.trim(), type: newField.type, required: newField.required, system: false, options, active: true }]
    }));
    setNewField({ label: '', type: 'text', required: false, optionsText: '' });
  };

  const saveForm = async () => {
    setSaving(true);
    try {
      await api(`/forms/${form.slug}`, {
        method: 'PUT',
        body: { title: form.title, description: form.description, fields: form.fields, editSummary: 'Updated fields / dropdown options' }
      });
      notify('Form changes saved & Edit History recorded!');
      load();
    } catch (err) { notify(err.message, 'error'); }
    finally { setSaving(false); }
  };

  const createAdditionalForm = async (e) => {
    e.preventDefault();
    if (!newFormTitle.trim()) return;
    try {
      const created = await api('/forms', { method: 'POST', body: { title: newFormTitle.trim(), fields: [] } });
      notify(`Created new CRM form "${created.title}"`);
      setNewFormTitle('');
      setSelectedSlug(created.slug);
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  if (!form) return <Empty>Loading Form Editor…</Empty>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <FileEdit className="w-5 h-5 text-blue-900" /> Form & Trade Editor (Editor Role)
          </h2>
          <p className="text-xs text-slate-500">Add new Trades anytime, edit Registration Form questions/options, or manage additional CRM forms.</p>
        </div>
        <Btn onClick={saveForm} disabled={saving}><Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save Form Changes'}</Btn>
      </div>

      {/* Quick Trade Adder */}
      <Card title="Quick Add New Trade to New Candidate Registration Form">
        <form onSubmit={addQuickTrade} className="flex flex-wrap gap-2 text-xs">
          <input value={newTrade} onChange={(e) => setNewTrade(e.target.value)} placeholder="Type new trade name (e.g. Forklift Operator, Warehouse Helper, Tile Mason)"
            className="flex-1 min-w-[220px] border rounded-lg p-2" required />
          <Btn type="submit" variant="success"><Plus className="w-4 h-4" /> Add Trade</Btn>
        </form>
      </Card>

      {/* Switch or Create Forms */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {forms.map((f) => (
            <button key={f.slug} onClick={() => setSelectedSlug(f.slug)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${f.slug === form.slug ? 'bg-blue-900 text-white border-blue-900' : 'bg-white text-slate-700 border-slate-200'}`}>
              {f.title}
            </button>
          ))}
        </div>
        <form onSubmit={createAdditionalForm} className="flex gap-1.5 text-xs">
          <input value={newFormTitle} onChange={(e) => setNewFormTitle(e.target.value)} placeholder="New CRM Form Title..." className="border rounded-lg px-2.5 py-1.5" />
          <Btn type="submit" variant="light"><Plus className="w-3.5 h-3.5" /> New Form</Btn>
        </form>
      </div>

      {/* Fields Editor */}
      <Card title={`Editing Fields: ${form.title}`}>
        <div className="space-y-3 text-xs">
          {form.fields.map((fld, idx) => (
            <div key={fld.key} className="border rounded-lg p-3 bg-slate-50 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input value={fld.label} onChange={(e) => updateField(idx, { label: e.target.value })}
                  className="flex-1 min-w-[180px] border rounded px-2 py-1.5 bg-white font-semibold" />
                <Badge tone="blue">{fld.type}</Badge>
                {fld.system && <Badge tone="slate">Core Google Form Field</Badge>}
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={!!fld.required} disabled={fld.key === 'staff' || fld.key === 'name' || fld.key === 'phone'}
                    onChange={(e) => updateField(idx, { required: e.target.checked })} />
                  Required
                </label>
                {!fld.system && (
                  <button type="button" onClick={() => setForm((p) => ({ ...p, fields: p.fields.filter((_, i) => i !== idx) }))}
                    className="text-rose-600 hover:text-rose-800 p-1"><Trash2 className="w-4 h-4" /></button>
                )}
              </div>
              {fld.type === 'select' && (
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Dropdown Options (comma-separated):</label>
                  <textarea rows={2} value={(fld.options || []).join(', ')}
                    onChange={(e) => updateField(idx, { options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
                    className="w-full border rounded p-2 bg-white text-xs" />
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Add Custom Field */}
        <form onSubmit={addCustomField} className="mt-4 pt-4 border-t grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
          <input value={newField.label} onChange={(e) => setNewField({ ...newField, label: e.target.value })} placeholder="New Question / Field Label" className="border rounded-lg p-2" />
          <select value={newField.type} onChange={(e) => setNewField({ ...newField, type: e.target.value })} className="border rounded-lg p-2 bg-white">
            <option value="text">Short Text</option>
            <option value="textarea">Long Note</option>
            <option value="number">Number</option>
            <option value="select">Dropdown</option>
            <option value="date">Date</option>
          </select>
          <input value={newField.optionsText} onChange={(e) => setNewField({ ...newField, optionsText: e.target.value })}
            disabled={newField.type !== 'select'} placeholder="Options (comma separated)" className="border rounded-lg p-2 disabled:bg-slate-100" />
          <Btn type="submit" variant="light"><Plus className="w-4 h-4" /> Add Field (then Save)</Btn>
        </form>
      </Card>

      {/* Edit History */}
      <Card title={<span className="flex items-center gap-1.5"><History className="w-4 h-4" /> Form Edit History</span>}>
        {(form.editHistory || []).length === 0 ? <p className="text-xs text-slate-500">No edits recorded yet.</p> : (
          <div className="space-y-1.5 text-xs">
            {form.editHistory.map((h, i) => (
              <div key={i} className="border-b pb-1.5 flex justify-between gap-2">
                <span><b>{h.editedByName}</b>: {h.summary}</span>
                <span className="text-slate-400 shrink-0">{fmtDateTime(h.editedAt)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
