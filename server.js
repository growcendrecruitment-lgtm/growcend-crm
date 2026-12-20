import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  User, FormConfig, JobDemand, Candidate, CallRecord, WhatsAppLog, ActivityLog,
  Settings, getSettings, ensureDefaultForms, nextSeq
} from './models.js';
import {
  ROLES, CAN_REGISTER, CAN_MANAGE_DEMANDS, CAN_EDIT_FORMS, CAN_VIEW_CONFIDENTIAL_DEMAND,
  CAN_EXPORT_EXCEL, TECH_CALL_STATUSES, DECISION_STATUSES, NOT_INTERESTED_REASONS,
  DEMAND_STATUSES, normalizePhone, isAnyPhone
} from './constants.js';
import { sendWhatsAppViaAdapter, processTelephonyWebhook, pickNextNewLeadTelecaller } from './integrations.js';

dotenv.config();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('❌ JWT_SECRET missing or too short (min 32 characters). Set it in .env / Render Environment');
  if (isProd) process.exit(1);
}
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/flycend_crm';

const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'blob:'], 'frame-src': ["'self'", 'blob:'] } }
}));
app.use(compression());
app.use(express.json({ limit: '2mb' }));
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : (isProd ? false : true) }));

// ---------- Helpers ----------
const IST = 330 * 60000;
const istDay = (d = new Date()) => new Date(new Date(d).getTime() + IST);
const startOfTodayIST = () => { const x = istDay(); x.setUTCHours(0, 0, 0, 0); return new Date(x.getTime() - IST); };
const endOfTodayIST = () => { const x = istDay(); x.setUTCHours(23, 59, 59, 999); return new Date(x.getTime() - IST); };
const startOfMonthIST = () => { const x = istDay(); x.setUTCDate(1); x.setUTCHours(0, 0, 0, 0); return new Date(x.getTime() - IST); };
const istDateStart = (s) => new Date(new Date(`${s}T00:00:00.000Z`).getTime() - IST);
const fmtDate = (d) => (d ? istDay(d).toISOString().slice(0, 10) : '');
const addDays = (d, days) => new Date(new Date(d).getTime() + days * 86400000);
const escapeRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const toCSV = (rows) => '\uFEFF' + rows.map((r) => r.map((v) => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(',')).join('\r\n');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const publicUser = (u) => ({
  id: u._id, username: u.username, name: u.name, role: u.role,
  phone: u.phone || '', extension: u.extension || '', active: u.active
});

async function logActivity(req, action, entityType, entityId, summary) {
  await ActivityLog.create({
    action, entityType, entityId: entityId ? String(entityId) : '', summary,
    employee: req.user?._id, employeeName: req.user?.name || 'System', employeeRole: req.user?.role || ''
  }).catch(() => {});
}

function sanitizeDemandForUser(d, role) {
  const obj = d.toObject ? d.toObject() : { ...d };
  if (!CAN_VIEW_CONFIDENTIAL_DEMAND.includes(role)) {
    delete obj.employerName;
    delete obj.confidentialNotes;
  }
  return obj;
}

// ---------- AUTOMATIC ROUND-ROBIN DISTRIBUTION (DEMAND-WISE MULTI-USER & ALL ACTIVE) ----------
function cleanIdArray(val) {
  if (!Array.isArray(val)) return [];
  const uniq = new Set();
  for (const v of val) {
    const id = typeof v === 'string' ? v : v?._id;
    if (id && mongoose.Types.ObjectId.isValid(id)) uniq.add(String(id));
  }
  return Array.from(uniq);
}

async function pickRoundRobinByRole(role, counterKey, allowedUserIds = []) {
  const query = { role, active: true };
  const cleanIds = cleanIdArray(allowedUserIds);
  if (cleanIds.length) query._id = { $in: cleanIds };
  let activeUsers = await User.find(query).sort({ createdAt: 1, _id: 1 }).lean();
  // Fallback to all active users of that role if specifically assigned users were deactivated
  if (!activeUsers.length && cleanIds.length) {
    activeUsers = await User.find({ role, active: true }).sort({ createdAt: 1, _id: 1 }).lean();
  }
  if (!activeUsers.length) return null;
  const seq = await nextSeq(counterKey);
  return activeUsers[(seq - 1) % activeUsers.length];
}

const ROLE_DEMAND_FIELD = {
  job_demand_telecaller: 'assignedCallers',
  relationship_officer: 'assignedCROs',
  counsellor: 'assignedCounsellors'
};

async function pickDemandUser(demand, role) {
  const field = ROLE_DEMAND_FIELD[role];
  const allowedIds = demand && field ? cleanIdArray(demand[field]) : [];
  const counterKey = demand && allowedIds.length
    ? `rr_${role}_${demand._id}`
    : `rr_${role}_all`;
  return pickRoundRobinByRole(role, counterKey, allowedIds);
}

// ---------- AUTOMATIC JOB DEMAND MATCHING ENGINE ----------
function computeSecondaryEligibility(candidate, demand) {
  const notes = [];
  if (demand.ageRequirement && candidate.age) {
    const nums = String(demand.ageRequirement).match(/\d+/g)?.map(Number) || [];
    if (nums.length >= 2 && (candidate.age < nums[0] || candidate.age > nums[1])) {
      notes.push(`Age ${candidate.age} outside ${nums[0]}-${nums[1]}`);
    }
  }
  if (demand.qualification && candidate.education &&
      !String(candidate.education).toLowerCase().includes(String(demand.qualification).toLowerCase())) {
    notes.push(`Req. Qual: ${demand.qualification}`);
  }
  if (demand.experienceRequirement && !candidate.workExperience && !candidate.experienceYears) {
    notes.push(`Check Exp: ${demand.experienceRequirement}`);
  }
  return notes.length ? { eligible: false, notes } : { eligible: true, notes: [] };
}

async function getActiveDemandsForTrade(trade) {
  if (!trade || !String(trade).trim()) return [];
  const rx = new RegExp(`^${escapeRx(String(trade).trim())}$`, 'i');
  return JobDemand.find({ status: 'Active', trade: rx }).sort({ createdAt: -1 }).lean();
}

async function syncCandidateMatching(candidate, { isNewRegistration = false } = {}) {
  if (!candidate || candidate.registrationType === 'inquiry_only') return { matchedDemands: [] };
  const activeDemands = await getActiveDemandsForTrade(candidate.trade);
  const matchedIds = activeDemands.map((d) => d._id);
  candidate.matchedDemandIds = matchedIds;

  // Do not pull candidates already assigned to Counsellor or explicitly sent to CRO as demand_not_interested
  if (candidate.queue !== 'counsellor' && candidate.croCategory !== 'demand_not_interested') {
    if (matchedIds.length > 0) {
      const primaryDemand = activeDemands[0];
      const allowedCallers = cleanIdArray(primaryDemand?.assignedCallers);
      candidate.queue = 'demand_calling';
      candidate.croCategory = '';
      if (!candidate.assignedDemand && primaryDemand) {
        candidate.assignedDemand = primaryDemand._id;
        candidate.assignedDemandLabel = `${primaryDemand.demandCode} – ${primaryDemand.trade} (${primaryDemand.country})`;
      }
      const needsReassign =
        !candidate.assignedDemandTelecaller ||
        (allowedCallers.length > 0 && !allowedCallers.includes(String(candidate.assignedDemandTelecaller)) && !candidate.lastCalledAt);
      if (needsReassign && (isNewRegistration || !candidate.isOldDatabase)) {
        const caller = await pickDemandUser(primaryDemand, 'job_demand_telecaller');
        if (caller) {
          candidate.assignedDemandTelecaller = caller._id;
          candidate.assignedDemandTelecallerName = caller.name;
          candidate.assignedDemandTelecallerAt = new Date();
        }
      }
    } else {
      candidate.queue = 'relationship';
      candidate.croCategory = 'no_matching_demand';
      if (!candidate.assignedCRO) {
        const cro = await pickDemandUser(null, 'relationship_officer');
        if (cro) {
          candidate.assignedCRO = cro._id;
          candidate.assignedCROName = cro.name;
        }
      }
    }
  }
  await candidate.save();
  return {
    matchedDemands: activeDemands,
    queue: candidate.queue,
    assignedCaller: candidate.assignedDemandTelecallerName,
    assignedCRO: candidate.assignedCROName
  };
}

async function syncDatabaseForTrade(trade) {
  if (!trade || !String(trade).trim()) return { matchedCount: 0, movedToDemand: 0, movedToRelationship: 0 };
  const rx = new RegExp(`^${escapeRx(String(trade).trim())}$`, 'i');
  const activeDemands = await JobDemand.find({ status: 'Active', trade: rx }).sort({ createdAt: -1 }).lean();
  const activeIds = activeDemands.map((d) => d._id);
  const primaryDemand = activeDemands[0] || null;

  const allCallersOpen = activeDemands.some((d) => !d.assignedCallers || d.assignedCallers.length === 0);
  const allowedCallerUnion = new Set();
  for (const d of activeDemands) {
    for (const id of cleanIdArray(d.assignedCallers)) allowedCallerUnion.add(id);
  }

  const candidates = await Candidate.find({ registrationType: 'full', trade: rx });
  let movedToDemand = 0;
  let movedToRelationship = 0;

  for (const c of candidates) {
    c.matchedDemandIds = activeIds;
    if (c.queue !== 'counsellor' && c.croCategory !== 'demand_not_interested') {
      if (activeIds.length > 0) {
        const wasDemand = c.queue === 'demand_calling';
        c.queue = 'demand_calling';
        c.croCategory = '';
        if (!c.assignedDemand && primaryDemand) {
          c.assignedDemand = primaryDemand._id;
          c.assignedDemandLabel = `${primaryDemand.demandCode} – ${primaryDemand.trade} (${primaryDemand.country})`;
        }
        const callerMismatch = !allCallersOpen && c.assignedDemandTelecaller && !allowedCallerUnion.has(String(c.assignedDemandTelecaller)) && !c.lastCalledAt;
        if (!c.assignedDemandTelecaller || callerMismatch) {
          const caller = await pickDemandUser(primaryDemand, 'job_demand_telecaller');
          if (caller) { c.assignedDemandTelecaller = caller._id; c.assignedDemandTelecallerName = caller.name; c.assignedDemandTelecallerAt = new Date(); }
        }
        if (!wasDemand) movedToDemand++;
      } else if (activeIds.length === 0 && c.queue === 'demand_calling') {
        c.queue = 'relationship';
        c.croCategory = 'no_matching_demand';
        if (!c.assignedCRO) {
          const cro = await pickDemandUser(null, 'relationship_officer');
          if (cro) { c.assignedCRO = cro._id; c.assignedCROName = cro.name; }
        }
        movedToRelationship++;
      }
    }
    await c.save();
  }
  return { matchedCount: activeIds.length > 0 ? candidates.length : 0, movedToDemand, movedToRelationship };
}

// ---------- Auth Middleware ----------
const auth = wrap(async (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ message: 'Please log in' });
  let decoded;
  try { decoded = jwt.verify(token, JWT_SECRET || 'dev-secret-change-me-32-characters-min'); }
  catch { return res.status(401).json({ message: 'Session expired. Please log in again.' }); }
  const user = await User.findById(decoded.id);
  if (!user || !user.active) return res.status(401).json({ message: 'Account deactivated or not found' });
  req.user = user;
  next();
});
const allow = (roles) => (req, res, next) => (
  roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'You do not have permission for this section.' })
);

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });

// ---------- 1. AUTH ----------
app.post('/api/auth/login', loginLimiter, wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ message: 'Username and password required' });
  const user = await User.findOne({ username: String(username).trim().toLowerCase() });
  if (!user || !user.active || !(await bcrypt.compare(String(password), user.password))) {
    return res.status(401).json({ message: 'Invalid username or password (or account deactivated)' });
  }
  const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET || 'dev-secret-change-me-32-characters-min', { expiresIn: '7d' });
  res.json({ token, user: publicUser(user) });
}));

app.get('/api/auth/me', auth, wrap(async (req, res) => {
  const settings = await getSettings();
  res.json({ user: publicUser(req.user), whatsappChannelUrl: settings.company?.whatsappChannelUrl || '' });
}));

// ---------- 2. DYNAMIC USER MANAGEMENT (NO FIXED LIMITS) ----------
app.get('/api/users', auth, allow(['super_admin']), wrap(async (req, res) => {
  const users = await User.find().sort({ role: 1, createdAt: 1 });
  res.json(users.map(publicUser));
}));

app.get('/api/users/basic', auth, wrap(async (req, res) => {
  const users = await User.find({ active: true }).select('name role extension').sort({ name: 1 });
  res.json(users);
}));

app.post('/api/users/create', auth, allow(['super_admin']), wrap(async (req, res) => {
  const { username, password, name, role, phone, extension } = req.body || {};
  if (!username || !password || !name || !ROLES.includes(role)) {
    return res.status(400).json({ message: 'Employee Name, Unique User ID, Password, and Assigned Position are required.' });
  }
  if (String(password).length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  const cleanUser = String(username).trim().toLowerCase();
  const exists = await User.findOne({ username: cleanUser });
  if (exists) return res.status(409).json({ message: 'This User ID already exists. Choose a unique User ID.' });
  const u = await User.create({
    username: cleanUser,
    password: await bcrypt.hash(String(password), 10),
    name: String(name).trim(),
    role,
    phone: phone || '',
    extension: extension || '',
    active: true
  });
  await logActivity(req, 'USER_CREATED', 'User', u._id, `Created user ${u.name} (${u.username}) as ${u.role}`);
  res.status(201).json(publicUser(u));
}));

app.patch('/api/users/:id', auth, allow(['super_admin']), wrap(async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u) return res.status(404).json({ message: 'User not found' });
  const { name, role, phone, extension, active, password } = req.body || {};
  const changes = [];
  if (name && name !== u.name) { changes.push(`name: ${u.name}→${name}`); u.name = String(name).trim(); }
  if (role && ROLES.includes(role) && role !== u.role) { changes.push(`position: ${u.role}→${role}`); u.role = role; }
  if (phone !== undefined) u.phone = String(phone).trim();
  if (extension !== undefined) u.extension = String(extension).trim();
  if (typeof active === 'boolean' && active !== u.active) { changes.push(active ? 'activated' : 'deactivated'); u.active = active; }
  if (password) {
    if (String(password).length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    u.password = await bcrypt.hash(String(password), 10);
    changes.push('password reset');
  }
  await u.save();
  await logActivity(req, 'USER_UPDATED', 'User', u._id, `Updated ${u.username}: ${changes.join(', ') || 'profile updated'}`);
  res.json(publicUser(u));
}));

// ---------- 3. DYNAMIC FORMS & EDITOR ROLE ----------
app.get('/api/forms', auth, wrap(async (req, res) => {
  await ensureDefaultForms();
  res.json(await FormConfig.find().sort({ createdAt: 1 }));
}));

app.get('/api/forms/:slug', auth, wrap(async (req, res) => {
  await ensureDefaultForms();
  const form = await FormConfig.findOne({ slug: req.params.slug.toLowerCase() });
  if (!form) return res.status(404).json({ message: 'Form not found' });
  res.json(form);
}));

app.post('/api/forms', auth, allow(CAN_EDIT_FORMS), wrap(async (req, res) => {
  const { title, description, fields } = req.body || {};
  if (!title) return res.status(400).json({ message: 'Form title is required' });
  const slug = String(title).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + Date.now().toString().slice(-4);
  const form = await FormConfig.create({
    slug, title: String(title).trim(), description: description || '',
    fields: Array.isArray(fields) ? fields : [],
    editHistory: [{ editedBy: req.user._id, editedByName: req.user.name, summary: 'Created new CRM form' }]
  });
  await logActivity(req, 'FORM_CREATED', 'FormConfig', form._id, `Created form "${form.title}"`);
  res.status(201).json(form);
}));

app.put('/api/forms/:slug', auth, allow(CAN_EDIT_FORMS), wrap(async (req, res) => {
  const form = await FormConfig.findOne({ slug: req.params.slug.toLowerCase() });
  if (!form) return res.status(404).json({ message: 'Form not found' });
  const { title, description, fields, editSummary } = req.body || {};
  if (title) form.title = String(title).trim();
  if (description !== undefined) form.description = String(description).trim();
  if (Array.isArray(fields)) form.fields = fields;
  const summary = editSummary || `Updated form fields (${form.fields.length} fields)`;
  form.editHistory.unshift({ editedBy: req.user._id, editedByName: req.user.name, summary });
  await form.save();
  await logActivity(req, 'FORM_EDITED', 'FormConfig', form._id, `Edited form "${form.title}": ${summary}`);
  res.json(form);
}));

app.post('/api/forms/candidate_registration/trades', auth, allow(CAN_EDIT_FORMS), wrap(async (req, res) => {
  const trade = String(req.body?.trade || '').trim();
  if (!trade) return res.status(400).json({ message: 'Trade name is required' });
  const form = await ensureDefaultForms();
  const tradeField = form.fields.find((f) => f.key === 'trade');
  if (!tradeField) return res.status(404).json({ message: 'Trade field not found' });
  if (tradeField.options.some((o) => o.toLowerCase() === trade.toLowerCase())) {
    return res.status(409).json({ message: `Trade "${trade}" already exists.` });
  }
  tradeField.options.push(trade);
  form.editHistory.unshift({ editedBy: req.user._id, editedByName: req.user.name, summary: `Added new trade: ${trade}` });
  await form.save();
  await logActivity(req, 'TRADE_ADDED', 'FormConfig', form._id, `Added trade "${trade}"`);
  res.json(form);
}));

// ---------- 4. JOB DEMAND MANAGEMENT ----------
app.get('/api/demands', auth, wrap(async (req, res) => {
  const q = {};
  if (req.query.status) q.status = req.query.status;
  if (req.query.trade) q.trade = new RegExp(`^${escapeRx(req.query.trade)}$`, 'i');
  if (req.query.country) q.country = new RegExp(escapeRx(req.query.country), 'i');

  // Demand-Wise Strict Role Visibility (show only demands assigned to this user, or All Active demands)
  const roleField = ROLE_DEMAND_FIELD[req.user.role];
  if (roleField) {
    q.$or = [
      { [roleField]: { $size: 0 } },
      { [roleField]: { $exists: false } },
      { [roleField]: req.user._id }
    ];
  }

  const demands = await JobDemand.find(q)
    .populate('assignedCallers', 'name username active')
    .populate('assignedCROs', 'name username active')
    .populate('assignedCounsellors', 'name username active')
    .sort({ status: 1, createdAt: -1 });

  // Count ALL matching Central Database candidates per trade (for Old Database Calling cards)
  const tradeCounts = await Candidate.aggregate([
    { $match: { registrationType: 'full', trade: { $ne: '' } } },
    { $group: { _id: { $toLower: '$trade' }, count: { $sum: 1 } } }
  ]);
  const tradeMap = Object.fromEntries(tradeCounts.map((c) => [c._id, c.count]));

  res.json(demands.map((d) => ({
    ...sanitizeDemandForUser(d, req.user.role),
    matchedCandidateCount: tradeMap[String(d.trade || '').toLowerCase()] || 0
  })));
}));

app.post('/api/demands', auth, allow(CAN_MANAGE_DEMANDS), wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.country || !b.trade) return res.status(400).json({ message: 'Country and Job Position / Trade are required.' });
  const seq = await nextSeq('job_demand');
  const demandCode = `DEM-${new Date().getFullYear()}-${String(seq).padStart(3, '0')}`;
  const demand = await JobDemand.create({
    demandCode,
    country: String(b.country).trim(),
    employerName: b.employerName || '',
    trade: String(b.trade).trim(),
    vacancies: Number(b.vacancies) || 1,
    salary: b.salary || '',
    currency: b.currency || 'AED',
    jobProfile: b.jobProfile || '',
    ageRequirement: b.ageRequirement || '',
    experienceRequirement: b.experienceRequirement || '',
    qualification: b.qualification || '',
    requiredSkills: b.requiredSkills || '',
    otherJobConditions: b.otherJobConditions || '',
    serviceCharge: b.serviceCharge || '',
    ticketIncluded: b.ticketIncluded || 'Ticket Included',
    otherCandidateTerms: b.otherCandidateTerms || '',
    confidentialNotes: b.confidentialNotes || '',
    openDate: b.openDate ? new Date(b.openDate) : new Date(),
    closeDate: b.closeDate ? new Date(b.closeDate) : undefined,
    status: DEMAND_STATUSES.includes(b.status) ? b.status : 'Active',
    assignedCallers: cleanIdArray(b.assignedCallers),
    assignedCROs: cleanIdArray(b.assignedCROs),
    assignedCounsellors: cleanIdArray(b.assignedCounsellors),
    createdBy: req.user._id,
    createdByName: req.user.name,
    editHistory: [{ editedBy: req.user._id, editedByName: req.user.name, summary: `Created demand (${b.status || 'Active'})` }]
  });

  const form = await ensureDefaultForms();
  const tradeField = form.fields.find((f) => f.key === 'trade');
  if (tradeField && !tradeField.options.some((o) => o.toLowerCase() === demand.trade.toLowerCase())) {
    tradeField.options.push(demand.trade);
    form.editHistory.unshift({ editedBy: req.user._id, editedByName: req.user.name, summary: `Auto-added trade "${demand.trade}" from ${demandCode}` });
    await form.save();
  }

  const syncResult = await syncDatabaseForTrade(demand.trade);
  await logActivity(req, 'DEMAND_CREATED', 'JobDemand', demand._id,
    `Created demand ${demandCode} (${demand.trade} - ${demand.country}, ${demand.status}). Matched ${syncResult.matchedCount} candidates.`);

  res.status(201).json({ demand, syncResult });
}));

app.patch('/api/demands/:id', auth, allow(CAN_MANAGE_DEMANDS), wrap(async (req, res) => {
  const demand = await JobDemand.findById(req.params.id);
  if (!demand) return res.status(404).json({ message: 'Job Demand not found' });
  const oldTrade = demand.trade;
  const oldStatus = demand.status;
  const fields = [
    'country', 'employerName', 'trade', 'vacancies', 'salary', 'currency', 'jobProfile',
    'ageRequirement', 'experienceRequirement', 'qualification', 'requiredSkills',
    'otherJobConditions', 'serviceCharge', 'ticketIncluded', 'otherCandidateTerms',
    'confidentialNotes', 'status'
  ];
  const changes = [];
  for (const k of fields) {
    if (req.body[k] !== undefined && String(req.body[k]) !== String(demand[k] ?? '')) {
      changes.push(`${k}: ${demand[k] || '—'} → ${req.body[k]}`);
      demand[k] = k === 'vacancies' ? (Number(req.body[k]) || 1) : req.body[k];
    }
  }
  if (req.body.openDate !== undefined) demand.openDate = req.body.openDate ? new Date(req.body.openDate) : undefined;
  if (req.body.closeDate !== undefined) demand.closeDate = req.body.closeDate ? new Date(req.body.closeDate) : undefined;
  for (const [arrKey, label] of [['assignedCallers', 'Callers'], ['assignedCROs', 'CROs'], ['assignedCounsellors', 'Counsellors']]) {
    if (req.body[arrKey] !== undefined) {
      const nextIds = cleanIdArray(req.body[arrKey]);
      const prevIds = (demand[arrKey] || []).map(String).sort().join(',');
      if (prevIds !== [...nextIds].sort().join(',')) {
        demand[arrKey] = nextIds;
        changes.push(`${label}: ${nextIds.length ? `${nextIds.length} selected` : 'All Active'}`);
      }
    }
  }

  const summary = changes.length ? changes.slice(0, 4).join('; ') : 'Updated demand details';
  demand.editHistory.unshift({ editedBy: req.user._id, editedByName: req.user.name, summary });
  await demand.save();

  const syncResult = await syncDatabaseForTrade(demand.trade);
  if (oldTrade.toLowerCase() !== demand.trade.toLowerCase()) await syncDatabaseForTrade(oldTrade);
  await logActivity(req, 'DEMAND_UPDATED', 'JobDemand', demand._id, `Updated ${demand.demandCode} (${oldStatus}→${demand.status}): ${summary}`);

  res.json({ demand, syncResult });
}));

// ---------- 5. CANDIDATE DATABASE, REGISTRATION & QUEUE VIEWS ----------
app.get('/api/candidates/check-phone', auth, wrap(async (req, res) => {
  const phone = normalizePhone(req.query.phone);
  if (!phone || phone.length < 8) return res.json({ exists: false });
  const c = await Candidate.findOne({ phone }).select('crmId name phone trade queue registeredByName createdAt latestDecisionStatus').lean();
  res.json(c ? { exists: true, candidate: c } : { exists: false });
}));

app.get('/api/candidates/stats', auth, wrap(async (req, res) => {
  const todayStart = startOfTodayIST();
  const todayEnd = endOfTodayIST();
  const croScope = req.user.role === 'relationship_officer' ? { assignedCRO: req.user._id } : {};
  const counsellorScope = req.user.role === 'counsellor' ? { assignedCounsellor: req.user._id } : {};
  const [
    total, demandCalling, croNotInterested, croNoDemand, croPendingFollowUps, croCompletedFollowUps,
    myNewMatching, counsellor, activeDemands, myTodayCalls
  ] = await Promise.all([
    Candidate.countDocuments(),
    Candidate.countDocuments({ queue: 'demand_calling' }),
    Candidate.countDocuments({ ...croScope, queue: 'relationship', croCategory: 'demand_not_interested' }),
    Candidate.countDocuments({ ...croScope, queue: 'relationship', croCategory: { $ne: 'demand_not_interested' } }),
    Candidate.countDocuments({ ...croScope, queue: 'relationship', croFollowUpStatus: 'pending', nextFollowUpDate: { $lte: todayEnd } }),
    Candidate.countDocuments({ ...croScope, queue: 'relationship', croFollowUpStatus: 'completed' }),
    Candidate.countDocuments({ queue: 'demand_calling', isOldDatabase: false, assignedDemandTelecaller: req.user._id }),
    Candidate.countDocuments({ ...counsellorScope, queue: 'counsellor' }),
    JobDemand.countDocuments({ status: 'Active' }),
    CallRecord.countDocuments({ employee: req.user._id, calledAt: { $gte: todayStart, $lte: todayEnd } })
  ]);

  res.json({
    total, demandCalling, croNotInterested, croNoDemand, croPendingFollowUps,
    croCompletedFollowUps, myNewMatching, counsellor, activeDemands, myTodayCalls
  });
}));

function buildCandidateFilter(q, user) {
  const filter = {};
  const view = q.view || 'all';

  const croScope = user.role === 'relationship_officer' ? { assignedCRO: user._id } : {};
  if (view === 'cro_not_interested') {
    Object.assign(filter, croScope, { queue: 'relationship', croCategory: 'demand_not_interested' });
  } else if (view === 'cro_no_demand') {
    Object.assign(filter, croScope, { queue: 'relationship', croCategory: { $ne: 'demand_not_interested' } });
  } else if (view === 'cro_pending_followups') {
    Object.assign(filter, croScope, {
      queue: 'relationship',
      $or: [{ croFollowUpStatus: 'pending' }, { nextFollowUpDate: { $lte: endOfTodayIST() } }]
    });
  } else if (view === 'cro_completed_followups') {
    Object.assign(filter, croScope, { queue: 'relationship', croFollowUpStatus: 'completed' });
  } else if (view === 'my_new_matching') {
    filter.queue = 'demand_calling';
    filter.isOldDatabase = false;
    if (user.role === 'job_demand_telecaller') {
      filter.assignedDemandTelecaller = user._id;
    }
  } else if (view === 'demand_old_db') {
    filter.registrationType = 'full';
  } else if (view === 'new_leads') {
    filter.isOldDatabase = false;
  } else if (view === 'demand_calling') {
    filter.queue = 'demand_calling';
  } else if (view === 'relationship') {
    filter.queue = 'relationship';
  } else if (view === 'old_database') {
    filter.isOldDatabase = true;
  } else if (view === 'interested') {
    filter.latestDecisionStatus = 'Interested';
  } else if (view === 'not_interested') {
    filter.latestDecisionStatus = 'Not Interested';
  } else if (view === 'assigned_counsellor') {
    filter.queue = 'counsellor';
  } else if (view === 'my_assigned') {
    if (user.role === 'counsellor') filter.assignedCounsellor = user._id;
  } else if (view === 'inquiry_only') {
    filter.registrationType = 'inquiry_only';
  }

  if (user.role === 'counsellor' && view === 'all') {
    filter.assignedCounsellor = user._id;
  }

  // Search and filters
  if (q.search) {
    const rx = new RegExp(escapeRx(q.search.trim()), 'i');
    filter.$and = [...(filter.$and || []), {
      $or: [{ name: rx }, { phone: rx }, { crmId: rx }, { trade: rx }, { address: rx }, { specialization: rx }]
    }];
  }
  if (q.trade) filter.trade = new RegExp(`^${escapeRx(q.trade.trim())}$`, 'i');
  if (q.country) {
    const rx = new RegExp(escapeRx(q.country.trim()), 'i');
    filter.$and = [...(filter.$and || []), { $or: [{ preferredCountry: rx }, { preferredCountryBudget: rx }] }];
  }
  if (q.minAge || q.maxAge) {
    filter.age = {};
    if (q.minAge) filter.age.$gte = Number(q.minAge);
    if (q.maxAge) filter.age.$lte = Number(q.maxAge);
  }
  if (q.qualification) filter.education = new RegExp(escapeRx(q.qualification), 'i');
  if (q.experience) filter.workExperience = new RegExp(escapeRx(q.experience), 'i');
  if (q.demandId) {
    filter.$and = [...(filter.$and || []), {
      $or: [{ matchedDemandIds: q.demandId }, { assignedDemand: q.demandId }, { rejectedDemand: q.demandId }]
    }];
  }
  if (q.decisionStatus) filter.latestDecisionStatus = q.decisionStatus;
  if (q.techStatus) filter.latestTechStatus = q.techStatus;
  if (q.telecallerId) filter.registeredBy = q.telecallerId;
  if (q.availability) filter.availability = q.availability;
  if (q.regFrom || q.regTo) {
    filter.registeredAt = {};
    if (q.regFrom) filter.registeredAt.$gte = istDateStart(q.regFrom);
    if (q.regTo) filter.registeredAt.$lte = new Date(istDateStart(q.regTo).getTime() + 86399999);
  }
  if (q.followUpDate) {
    filter.nextFollowUpDate = {
      $gte: istDateStart(q.followUpDate),
      $lte: new Date(istDateStart(q.followUpDate).getTime() + 86399999)
    };
  }
  return filter;
}

app.get('/api/candidates', auth, wrap(async (req, res) => {
  // Strict Role-Based Access Enforcement (cannot bypass via direct API/URL)
  const v = req.query.view || 'all';
  if (req.user.role === 'new_lead_telecaller') {
    return res.status(403).json({ message: 'New Lead Caller access is limited to Registration & Quick Inquiry only.' });
  }
  if (req.user.role === 'relationship_officer' && !['cro_not_interested', 'cro_no_demand', 'cro_pending_followups', 'cro_completed_followups'].includes(v)) {
    return res.status(403).json({ message: 'Access restricted to Candidate Relationship Officer dashboard only.' });
  }
  if (req.user.role === 'job_demand_telecaller' && !['my_new_matching', 'demand_old_db'].includes(v)) {
    return res.status(403).json({ message: 'Access restricted to Job Demand Caller dashboard only.' });
  }
  if (req.user.role === 'editor') {
    return res.status(403).json({ message: 'Editor access is limited to Form Editing and Job Demand Management only.' });
  }
  const filter = buildCandidateFilter(req.query, req.user);
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 40));

  const [items, total] = await Promise.all([
    Candidate.find(filter)
      .populate('matchedDemandIds', 'demandCode trade country salary currency status ageRequirement qualification experienceRequirement')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Candidate.countDocuments(filter)
  ]);

  // For Old Database Calling view, attach last 3 call records inline for quick visibility
  let callMap = {};
  if (req.query.includeHistory === '1' && items.length) {
    const ids = items.map((c) => c._id);
    const recs = await CallRecord.find({ candidate: { $in: ids } }).sort({ calledAt: -1 }).lean();
    for (const r of recs) {
      const k = String(r.candidate);
      if (!callMap[k]) callMap[k] = [];
      if (callMap[k].length < 3) callMap[k].push(r);
    }
  }

  const enriched = items.map((c) => ({
    ...c,
    recentCalls: callMap[String(c._id)] || [],
    matchedDemandsInfo: (c.matchedDemandIds || []).map((d) => ({
      ...d,
      eligibility: computeSecondaryEligibility(c, d)
    }))
  }));

  res.json({ items: enriched, total, page, pages: Math.ceil(total / limit) });
}));

app.get('/api/candidates/export.csv', auth, allow(CAN_EXPORT_EXCEL), wrap(async (req, res) => {
  const filter = buildCandidateFilter(req.query, req.user);
  const list = await Candidate.find(filter)
    .populate('matchedDemandIds', 'demandCode trade country')
    .sort({ createdAt: -1 })
    .limit(5000)
    .lean();

  const header = [
    'CRM ID', 'Registration Type', 'Registered Date', 'Staff', 'Lead Source',
    'Candidate Name', 'Contact Number', 'Passport Available', 'Address (State/City)',
    'Education', 'Age', 'Work / Trade', 'Specialization', 'Gulf/Other Return',
    'English Level', 'Work Experience', 'Preferred Country & Budget', 'Availability',
    'Current Queue', 'Assigned Demand Caller', 'Declined Demand', 'Declined Reason',
    'WhatsApp Link Sent', 'Last Tech Status', 'Last Decision Status',
    'Assigned Counsellor', 'Next Follow-up Date', 'Latest Remarks'
  ];
  const rows = list.map((c) => [
    c.crmId, c.registrationType, fmtDate(c.registeredAt), c.staffName || c.registeredByName, c.leadSource,
    c.name, c.phone, c.passportAvailable, c.address,
    c.education, c.age ?? '', c.trade, c.specialization, c.gulfReturn,
    c.englishLevel, c.workExperience, c.preferredCountryBudget, c.availability,
    c.queue, c.assignedDemandTelecallerName,
    c.rejectedDemandCode ? `${c.rejectedDemandCode} ${c.rejectedDemandTrade} (${c.rejectedDemandCountry})` : '',
    c.rejectedReason,
    c.whatsappChannel?.sent ? 'Yes' : 'No',
    c.latestTechStatus, c.latestDecisionStatus,
    c.assignedCounsellorName, fmtDate(c.nextFollowUpDate), c.latestRemarks
  ]);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="flycend-candidates-${fmtDate(new Date())}.csv"`);
  res.send(toCSV([header, ...rows]));
}));

app.post('/api/candidates', auth, allow(CAN_REGISTER), wrap(async (req, res) => {
  const b = req.body || {};
  const phone = normalizePhone(b.phone);
  if (!b.name || !String(b.name).trim()) return res.status(400).json({ message: 'Candidate Name is required.' });
  if (!phone || !isAnyPhone(phone)) return res.status(400).json({ message: 'Valid Contact Number is required.' });

  const duplicate = await Candidate.findOne({ phone }).lean();
  if (duplicate) {
    return res.status(409).json({
      message: `Duplicate Mobile Number! Candidate "${duplicate.name}" (${duplicate.crmId}) already exists.`,
      duplicate
    });
  }

  const registrationType = b.registrationType === 'inquiry_only' ? 'inquiry_only' : 'full';
  if (registrationType === 'full' && !b.trade) {
    return res.status(400).json({ message: 'Work / Trade is required for Full Candidate Registration.' });
  }

  const seq = await nextSeq('candidate');
  const crmId = `FIM-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

  const candidate = await Candidate.create({
    crmId,
    registrationType,
    leadSource: b.leadSource || 'Direct Phone Calls',
    staffName: req.user.name,
    passportAvailable: b.passportAvailable || '',
    name: String(b.name).trim(),
    phone,
    address: b.address || '',
    education: b.education || '',
    age: b.age ? Number(b.age) : undefined,
    trade: String(b.trade || '').trim(),
    specialization: b.specialization || '',
    gulfReturn: b.gulfReturn || '',
    englishLevel: b.englishLevel || '',
    workExperience: b.workExperience || '',
    preferredCountryBudget: b.preferredCountryBudget || '',
    preferredCountry: b.preferredCountry || '',
    availability: b.availability || 'Immediately Available',
    skills: b.skills || '',
    customData: b.customData || {},
    isOldDatabase: !!b.isOldDatabase,
    queue: registrationType === 'inquiry_only' ? 'inquiry' : 'relationship',
    croCategory: registrationType === 'inquiry_only' ? '' : 'no_matching_demand',
    registeredBy: req.user._id,
    registeredByName: req.user.name,
    registeredAt: new Date(),
    latestTechStatus: b.initialTechStatus || 'Answered',
    latestDecisionStatus: b.initialDecisionStatus || (registrationType === 'full' ? 'Interested' : ''),
    latestNotInterestedReason: b.initialNotInterestedReason || '',
    latestRemarks: b.initialRemarks || '',
    nextFollowUpDate: b.nextFollowUpDate ? new Date(b.nextFollowUpDate) : undefined
  });

  if (b.initialTechStatus || b.initialRemarks) {
    await CallRecord.create({
      candidate: candidate._id,
      callType: 'manual',
      techStatus: TECH_CALL_STATUSES.includes(b.initialTechStatus) ? b.initialTechStatus : 'Answered',
      decisionStatus: b.initialDecisionStatus || '',
      notInterestedReason: b.initialNotInterestedReason || '',
      remarks: b.initialRemarks || (registrationType === 'full' ? 'Initial registration completed' : 'Quick inquiry logged'),
      nextFollowUpDate: candidate.nextFollowUpDate,
      employee: req.user._id,
      employeeName: req.user.name,
      employeeRole: req.user.role
    });
  }

  if (b.whatsappLinkSent) {
    const settings = await getSettings();
    const channelUrl = settings.company?.whatsappChannelUrl || '';
    candidate.whatsappChannel = {
      sent: true, sentAt: new Date(), sentBy: req.user._id, sentByName: req.user.name, remark: b.whatsappRemark || ''
    };
    await sendWhatsAppViaAdapter({
      candidateId: candidate._id, phone: candidate.phone,
      body: `Welcome to Flycend International Manpower! Join our WhatsApp Channel: ${channelUrl}`,
      messageType: 'channel_link', user: req.user
    });
  } else if (b.whatsappRemark) {
    candidate.whatsappChannel = { sent: false, remark: b.whatsappRemark };
  }

  const matchInfo = await syncCandidateMatching(candidate, { isNewRegistration: true });
  await logActivity(req, 'CANDIDATE_REGISTERED', 'Candidate', candidate._id,
    `Registered ${candidate.crmId} (${candidate.name}, ${candidate.trade || 'Inquiry'}) → ${candidate.queue}${matchInfo.assignedCaller ? ` (Assigned: ${matchInfo.assignedCaller})` : ''}`);

  res.status(201).json({
    candidate,
    matchedDemands: matchInfo.matchedDemands.map((d) => sanitizeDemandForUser(d, req.user.role)),
    routedQueue: candidate.queue,
    assignedCaller: matchInfo.assignedCaller || ''
  });
}));

app.get('/api/candidates/:id', auth, wrap(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id).populate({
    path: 'matchedDemandIds',
    populate: [
      { path: 'assignedCallers', select: 'name' },
      { path: 'assignedCROs', select: 'name' },
      { path: 'assignedCounsellors', select: 'name' }
    ]
  });
  if (!candidate) return res.status(404).json({ message: 'Candidate not found' });

  const [calls, whatsappLogs] = await Promise.all([
    CallRecord.find({ candidate: candidate._id }).sort({ calledAt: -1 }).lean(),
    WhatsAppLog.find({ candidate: candidate._id }).sort({ createdAt: -1 }).lean()
  ]);

  const obj = candidate.toObject();
  obj.matchedDemandIds = (candidate.matchedDemandIds || []).map((d) => ({
    ...sanitizeDemandForUser(d, req.user.role),
    eligibility: computeSecondaryEligibility(candidate, d)
  }));

  res.json({ candidate: obj, calls, whatsappLogs });
}));

app.patch('/api/candidates/:id', auth, wrap(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id);
  if (!candidate) return res.status(404).json({ message: 'Candidate not found' });

  const editable = [
    'name', 'passportAvailable', 'address', 'education', 'age', 'trade', 'specialization',
    'gulfReturn', 'englishLevel', 'workExperience', 'preferredCountryBudget', 'preferredCountry',
    'availability', 'experienceYears', 'skills', 'leadSource', 'isOldDatabase', 'registrationType', 'customData'
  ];
  const oldTrade = candidate.trade;
  for (const k of editable) {
    if (req.body[k] !== undefined) {
      candidate[k] = (k === 'age' || k === 'experienceYears')
        ? (req.body[k] === '' ? undefined : Number(req.body[k]))
        : req.body[k];
    }
  }
  await candidate.save();
  let matchInfo = null;
  if (oldTrade !== candidate.trade || req.body.registrationType === 'full') {
    matchInfo = await syncCandidateMatching(candidate);
  }
  await logActivity(req, 'CANDIDATE_UPDATED', 'Candidate', candidate._id, `Updated profile for ${candidate.crmId}`);
  res.json({ candidate, matchInfo });
}));

// ---------- 5B. NEW LEAD CALLER — OWN TODAY SUMMARY & MISSED CALLS ----------
const MISSED_STATUSES = ['Busy', 'Not Answered / Not Attended', 'Switched Off', 'Not Reachable', 'On Another Call', 'Call Failed'];

app.get('/api/new-lead/my-summary', auth, allow(['new_lead_telecaller', 'super_admin']), wrap(async (req, res) => {
  const todayStart = startOfTodayIST();
  const todayEnd = endOfTodayIST();
  const uid = req.user._id;

  const [todayForms, todayCalls, missedCandidates] = await Promise.all([
    Candidate.find({ registeredBy: uid, registeredAt: { $gte: todayStart, $lte: todayEnd } })
      .select('crmId name phone trade registrationType queue registeredAt latestTechStatus whatsappChannel')
      .sort({ registeredAt: -1 })
      .lean(),
    CallRecord.find({ employee: uid, calledAt: { $gte: todayStart, $lte: todayEnd } })
      .select('techStatus callType calledAt')
      .lean(),
    Candidate.find({ registeredBy: uid, latestTechStatus: { $in: MISSED_STATUSES } })
      .select('crmId name phone trade registrationType latestTechStatus latestRemarks lastCalledAt registeredAt')
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean()
  ]);

  const fullFormsToday = todayForms.filter((c) => c.registrationType === 'full').length;
  const inquiriesToday = todayForms.filter((c) => c.registrationType === 'inquiry_only').length;
  const totalCallsToday = todayCalls.length;
  const answeredCallsToday = todayCalls.filter((c) => c.techStatus === 'Answered').length;
  const missedCallsToday = todayCalls.filter((c) => MISSED_STATUSES.includes(c.techStatus)).length;

  res.json({
    formsFilledToday: todayForms.length,
    fullFormsToday,
    inquiriesToday,
    totalCallsToday,
    answeredCallsToday,
    missedCallsToday,
    missedPendingCount: missedCandidates.length,
    todayForms,
    missedList: missedCandidates
  });
}));

app.post('/api/new-lead/missed-callback/:id', auth, allow(['new_lead_telecaller', 'super_admin']), wrap(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id);
  if (!candidate) return res.status(404).json({ message: 'Record not found' });
  if (req.user.role === 'new_lead_telecaller' && String(candidate.registeredBy) !== String(req.user._id)) {
    return res.status(403).json({ message: 'You can only update your own missed calls.' });
  }
  const { techStatus, remarks } = req.body || {};
  if (!TECH_CALL_STATUSES.includes(techStatus)) {
    return res.status(400).json({ message: 'Valid Call Status is required.' });
  }

  await CallRecord.create({
    candidate: candidate._id,
    callType: 'outgoing',
    techStatus,
    remarks: String(remarks || '').trim() || `Callback logged (${techStatus})`,
    employee: req.user._id,
    employeeName: req.user.name,
    employeeRole: req.user.role,
    calledAt: new Date()
  });

  candidate.latestTechStatus = techStatus;
  if (remarks) candidate.latestRemarks = String(remarks).trim();
  candidate.lastCalledAt = new Date();
  candidate.lastCalledByName = req.user.name;
  await candidate.save();

  res.json({ ok: true, candidate });
}));

// ---------- 6. CALLING HISTORY, 7-DAY CRO FOLLOW-UP & AUTOMATIC ROUTING ----------
app.post('/api/candidates/:id/calls', auth, wrap(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id);
  if (!candidate) return res.status(404).json({ message: 'Candidate not found' });

  const { techStatus, decisionStatus, notInterestedReason, remarks, nextFollowUpDate, demandId, durationSec, callType } = req.body || {};
  if (!TECH_CALL_STATUSES.includes(techStatus)) {
    return res.status(400).json({ message: 'Valid Technical Call Status is required.' });
  }
  if (decisionStatus === 'Not Interested') {
    if (!notInterestedReason || !NOT_INTERESTED_REASONS.includes(notInterestedReason)) {
      return res.status(400).json({ message: 'Not Interested Reason is mandatory.' });
    }
    if (!remarks || !String(remarks).trim()) {
      return res.status(400).json({ message: 'Remarks are mandatory when Not Interested.' });
    }
  }

  let demandObj = null;
  let demandLabel = '';
  const targetDemandId = demandId || candidate.rejectedDemand || candidate.assignedDemand || candidate.matchedDemandIds?.[0];
  if (targetDemandId) {
    demandObj = await JobDemand.findById(targetDemandId).lean();
    if (demandObj) demandLabel = `${demandObj.demandCode} – ${demandObj.trade} (${demandObj.country})`;
  }

  // CRO 7-Day Automatic Follow-up Rule (Section 3)
  let computedFollowUp = nextFollowUpDate ? new Date(nextFollowUpDate) : undefined;
  if (req.user.role === 'relationship_officer' && !computedFollowUp && decisionStatus !== 'Interested') {
    computedFollowUp = addDays(new Date(), 7);
  }

  const record = await CallRecord.create({
    candidate: candidate._id,
    demand: demandObj?._id || undefined,
    demandLabel,
    callType: callType || 'manual',
    techStatus,
    decisionStatus: DECISION_STATUSES.includes(decisionStatus) ? decisionStatus : '',
    notInterestedReason: decisionStatus === 'Not Interested' ? notInterestedReason : '',
    remarks: String(remarks || '').trim(),
    durationSec: Number(durationSec) || 0,
    nextFollowUpDate: computedFollowUp,
    assignmentSnapshot: candidate.queue,
    isFollowUpCall: req.user.role === 'relationship_officer' || candidate.queue === 'followup',
    employee: req.user._id,
    employeeName: req.user.name,
    employeeRole: req.user.role,
    calledAt: new Date()
  });

  candidate.latestTechStatus = techStatus;
  if (decisionStatus) candidate.latestDecisionStatus = decisionStatus;
  if (decisionStatus === 'Not Interested') candidate.latestNotInterestedReason = notInterestedReason;
  if (remarks) candidate.latestRemarks = String(remarks).trim();
  candidate.lastCalledAt = new Date();
  candidate.lastCalledByName = req.user.name;
  if (computedFollowUp) candidate.nextFollowUpDate = computedFollowUp;

  // Job Demand Caller Routing: Not Interested -> Demand-Scoped Equal Round-Robin to Assigned CRO (Option 1)
  let reassignedTo = '';
  if ((req.user.role === 'job_demand_telecaller' || req.user.role === 'super_admin') && decisionStatus === 'Not Interested') {
    const cro = await pickDemandUser(demandObj, 'relationship_officer');
    candidate.queue = 'relationship';
    candidate.croCategory = 'demand_not_interested';
    if (cro) { candidate.assignedCRO = cro._id; candidate.assignedCROName = cro.name; reassignedTo = cro.name; }
    candidate.rejectedDemand = demandObj?._id || undefined;
    candidate.rejectedDemandCode = demandObj?.demandCode || '';
    candidate.rejectedDemandCountry = demandObj?.country || '';
    candidate.rejectedDemandTrade = demandObj?.trade || candidate.trade || '';
    candidate.rejectedByCallerName = req.user.name;
    candidate.rejectedReason = notInterestedReason;
    candidate.rejectedRemarks = String(remarks || '').trim();
    candidate.rejectedAt = new Date();
    candidate.croFollowUpStatus = 'pending';
  }

  // CRO Call Handling:
  // - If Candidate says Interested (Yes) -> Automatically re-assign BACK to Job Demand Caller Dashboard (Round-Robin)
  // - Otherwise -> Mark CRO follow-up completed & auto-schedule next follow-up in +7 days
  if (req.user.role === 'relationship_officer') {
    candidate.croFollowUpStatus = 'completed';
    candidate.croLastFollowUpCompletedAt = new Date();
    candidate.croLastFollowUpByName = req.user.name;
    if (decisionStatus === 'Interested') {
      const caller = await pickDemandUser(demandObj, 'job_demand_telecaller');
      candidate.queue = 'demand_calling';
      candidate.croCategory = '';
      if (caller) {
        candidate.assignedDemandTelecaller = caller._id;
        candidate.assignedDemandTelecallerName = caller.name;
        candidate.assignedDemandTelecallerAt = new Date();
        reassignedTo = caller.name;
      }
      await logActivity(req, 'REASSIGNED_DEMAND_CALLER', 'Candidate', candidate._id,
        `CRO ${req.user.name} converted ${candidate.crmId} to Interested → re-assigned to Job Demand Caller ${reassignedTo || 'Queue'}`);
    } else if (!candidate.nextFollowUpDate) {
      candidate.nextFollowUpDate = addDays(new Date(), 7);
    }
  }

  await candidate.save();
  res.status(201).json({ record, candidate, reassignedTo });
}));

// ---------- 7. WHATSAPP CHANNEL LINK LOGGING ----------
app.post('/api/candidates/:id/whatsapp-channel', auth, wrap(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id);
  if (!candidate) return res.status(404).json({ message: 'Candidate not found' });
  const { sent, remark } = req.body || {};
  const settings = await getSettings();
  const channelUrl = settings.company?.whatsappChannelUrl || '';

  candidate.whatsappChannel = {
    sent: !!sent,
    sentAt: sent ? new Date() : candidate.whatsappChannel?.sentAt,
    sentBy: sent ? req.user._id : candidate.whatsappChannel?.sentBy,
    sentByName: sent ? req.user.name : candidate.whatsappChannel?.sentByName,
    remark: String(remark || '').trim()
  };
  await candidate.save();

  let waResult = null;
  if (sent) {
    waResult = await sendWhatsAppViaAdapter({
      candidateId: candidate._id, phone: candidate.phone,
      body: `Flycend International Manpower WhatsApp Channel: ${channelUrl || '(shared manually)'}`,
      messageType: 'channel_link', user: req.user
    });
  }
  res.json({ candidate, waResult });
}));

// ---------- 8. COUNSELLOR ASSIGNMENT & RETURN TO FOLLOW-UP ----------
app.post('/api/candidates/:id/reassign-demand-caller', auth, wrap(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id);
  if (!candidate) return res.status(404).json({ message: 'Candidate not found' });
  const targetDemandId = req.body?.demandId || candidate.rejectedDemand || candidate.assignedDemand || candidate.matchedDemandIds?.[0];
  const targetDemand = targetDemandId ? await JobDemand.findById(targetDemandId).lean() : null;
  const caller = await pickDemandUser(targetDemand, 'job_demand_telecaller');
  candidate.queue = 'demand_calling';
  candidate.croCategory = '';
  candidate.latestDecisionStatus = 'Interested';
  candidate.croFollowUpStatus = 'completed';
  candidate.croLastFollowUpCompletedAt = new Date();
  candidate.croLastFollowUpByName = req.user.name;
  if (caller) {
    candidate.assignedDemandTelecaller = caller._id;
    candidate.assignedDemandTelecallerName = caller.name;
    candidate.assignedDemandTelecallerAt = new Date();
  }
  await candidate.save();

  await CallRecord.create({
    candidate: candidate._id,
    callType: 'manual',
    techStatus: 'Answered',
    decisionStatus: 'Interested',
    remarks: req.body?.remarks || `Candidate interested again — re-assigned to Job Demand Caller (${caller?.name || 'Queue'})`,
    assignmentSnapshot: `Re-assigned to Job Demand Caller: ${caller?.name || 'Queue'}`,
    isFollowUpCall: true,
    employee: req.user._id,
    employeeName: req.user.name,
    employeeRole: req.user.role
  });

  await logActivity(req, 'REASSIGNED_DEMAND_CALLER', 'Candidate', candidate._id,
    `Re-assigned ${candidate.crmId} back to Job Demand Caller ${caller?.name || 'Queue'}`);
  res.json({ candidate, assignedCaller: caller?.name || '' });
}));

app.post('/api/candidates/:id/assign-counsellor', auth, wrap(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id);
  if (!candidate) return res.status(404).json({ message: 'Candidate not found' });
  const { counsellorId, demandId, remarks } = req.body || {};

  const resolvedDemandId = demandId || candidate.assignedDemand || candidate.matchedDemandIds?.[0];
  const targetDemand = resolvedDemandId ? await JobDemand.findById(resolvedDemandId).lean() : null;
  const demandLabel = targetDemand ? `${targetDemand.demandCode} – ${targetDemand.trade} (${targetDemand.country})` : '';
  const allowedCounsellors = targetDemand ? cleanIdArray(targetDemand.assignedCounsellors) : [];

  let counsellor = null;
  if (counsellorId) {
    if (allowedCounsellors.length > 0 && !allowedCounsellors.includes(String(counsellorId)) && req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Yeh Counsellor is Job Demand par assigned nahi hai. Sirf assigned Counsellor ko hi lead bhej sakte hain.' });
    }
    counsellor = await User.findById(counsellorId);
    if (!counsellor) return res.status(404).json({ message: 'Counsellor not found' });
  } else {
    // Auto Round-Robin strictly among Counsellors assigned to this Job Demand (or All Active if none selected)
    counsellor = await pickDemandUser(targetDemand, 'counsellor');
  }

  candidate.queue = 'counsellor';
  candidate.croCategory = '';
  candidate.latestDecisionStatus = 'Interested';
  candidate.assignedCounsellor = counsellor?._id || undefined;
  candidate.assignedCounsellorName = counsellor?.name || 'Counsellor Queue';
  candidate.assignedCounsellorAt = new Date();
  candidate.assignedByTelecaller = req.user._id;
  candidate.assignedByTelecallerName = req.user.name;
  candidate.assignedDemand = targetDemand?._id || undefined;
  candidate.assignedDemandLabel = demandLabel;
  await candidate.save();

  await CallRecord.create({
    candidate: candidate._id, demand: targetDemand?._id || undefined, demandLabel,
    callType: 'manual', techStatus: 'Answered', decisionStatus: 'Interested',
    remarks: remarks || `Assigned to Counsellor: ${candidate.assignedCounsellorName}`,
    assignmentSnapshot: `Assigned to ${candidate.assignedCounsellorName}`,
    employee: req.user._id, employeeName: req.user.name, employeeRole: req.user.role
  });

  await logActivity(req, 'ASSIGNED_COUNSELLOR', 'Candidate', candidate._id,
    `Assigned ${candidate.crmId} (${candidate.name}) to ${candidate.assignedCounsellorName}${demandLabel ? ` [${demandLabel}]` : ''}`);
  res.json({ candidate, assignedCounsellor: candidate.assignedCounsellorName });
}));

app.post('/api/candidates/:id/return-followup', auth, wrap(async (req, res) => {
  const candidate = await Candidate.findById(req.params.id);
  if (!candidate) return res.status(404).json({ message: 'Candidate not found' });
  const { reason, remark, nextFollowUpDate } = req.body || {};
  if (!reason || !NOT_INTERESTED_REASONS.includes(reason)) {
    return res.status(400).json({ message: 'Valid Not Interested / Return Reason is required.' });
  }
  if (!remark || !String(remark).trim()) {
    return res.status(400).json({ message: 'Remark is mandatory.' });
  }

  const targetDemandId = candidate.assignedDemand || candidate.matchedDemandIds?.[0];
  const targetDemand = targetDemandId ? await JobDemand.findById(targetDemandId).lean() : null;
  const cro = await pickDemandUser(targetDemand, 'relationship_officer');
  if (cro) {
    candidate.assignedCRO = cro._id;
    candidate.assignedCROName = cro.name;
  }
  candidate.queue = 'relationship';
  candidate.croCategory = 'demand_not_interested';
  candidate.croFollowUpStatus = 'pending';
  candidate.latestDecisionStatus = 'Not Interested';
  candidate.latestNotInterestedReason = reason;
  candidate.latestRemarks = String(remark).trim();
  candidate.rejectedByCallerName = `${req.user.name} (Counsellor)`;
  candidate.rejectedReason = reason;
  candidate.rejectedRemarks = String(remark).trim();
  candidate.rejectedAt = new Date();
  candidate.followUpReturnedBy = req.user._id;
  candidate.followUpReturnedByName = req.user.name;
  candidate.followUpReturnReason = reason;
  candidate.followUpReturnRemark = String(remark).trim();
  candidate.followUpReturnedAt = new Date();
  candidate.nextFollowUpDate = nextFollowUpDate ? new Date(nextFollowUpDate) : addDays(new Date(), 7);
  await candidate.save();

  await CallRecord.create({
    candidate: candidate._id, demand: candidate.assignedDemand || undefined, demandLabel: candidate.assignedDemandLabel || '',
    callType: 'manual', techStatus: 'Answered', decisionStatus: 'Not Interested',
    notInterestedReason: reason, remarks: `Returned to CRO Follow-up: ${String(remark).trim()}`,
    nextFollowUpDate: candidate.nextFollowUpDate, assignmentSnapshot: 'Returned to CRO',
    isFollowUpCall: true, returnedByName: req.user.name, returnReason: reason,
    employee: req.user._id, employeeName: req.user.name, employeeRole: req.user.role
  });

  await logActivity(req, 'RETURNED_CRO', 'Candidate', candidate._id, `Returned ${candidate.crmId} to CRO (${reason})`);
  res.json({ candidate });
}));

// ---------- 9. CALLING REPORTS ----------
app.get('/api/reports/calling', auth, wrap(async (req, res) => {
  const period = req.query.period || 'daily';
  let start = startOfTodayIST();
  let end = endOfTodayIST();
  if (period === 'monthly') start = startOfMonthIST();
  else if (req.query.from) {
    start = istDateStart(req.query.from);
    end = req.query.to ? new Date(istDateStart(req.query.to).getTime() + 86399999) : endOfTodayIST();
  }

  const callMatch = { calledAt: { $gte: start, $lte: end } };
  if (req.user.role !== 'super_admin') callMatch.employee = req.user._id;

  const [byEmployee, byDemand, recentCalls] = await Promise.all([
    CallRecord.aggregate([
      { $match: callMatch },
      {
        $group: {
          _id: '$employee',
          employeeName: { $first: '$employeeName' },
          employeeRole: { $first: '$employeeRole' },
          totalCalls: { $sum: 1 },
          answered: { $sum: { $cond: [{ $eq: ['$techStatus', 'Answered'] }, 1, 0] } },
          missed: { $sum: { $cond: [{ $ne: ['$techStatus', 'Answered'] }, 1, 0] } },
          interested: { $sum: { $cond: [{ $eq: ['$decisionStatus', 'Interested'] }, 1, 0] } },
          notInterested: { $sum: { $cond: [{ $eq: ['$decisionStatus', 'Not Interested'] }, 1, 0] } },
          followUps: { $sum: { $cond: ['$isFollowUpCall', 1, 0] } }
        }
      },
      { $sort: { totalCalls: -1 } }
    ]),
    CallRecord.aggregate([
      { $match: { ...callMatch, demand: { $ne: null } } },
      {
        $group: {
          _id: '$demand',
          demandLabel: { $first: '$demandLabel' },
          totalCalls: { $sum: 1 },
          interested: { $sum: { $cond: [{ $eq: ['$decisionStatus', 'Interested'] }, 1, 0] } },
          notInterested: { $sum: { $cond: [{ $eq: ['$decisionStatus', 'Not Interested'] }, 1, 0] } }
        }
      },
      { $sort: { totalCalls: -1 } }
    ]),
    CallRecord.find(callMatch).populate('candidate', 'crmId name phone trade isOldDatabase queue').sort({ calledAt: -1 }).limit(100).lean()
  ]);

  const oldDbCalls = recentCalls.filter((r) => r.candidate?.isOldDatabase).length;
  res.json({ period, from: fmtDate(start), to: fmtDate(end), byEmployee, byDemand, oldDbCalls, newLeadCalls: recentCalls.length - oldDbCalls, recentCalls });
}));

// ---------- 10. ACTIVITY LOGS & INTEGRATIONS ----------
app.get('/api/activity-logs', auth, allow(['super_admin', 'editor']), wrap(async (req, res) => {
  const q = req.user.role === 'editor' ? { entityType: { $in: ['FormConfig', 'JobDemand'] } } : {};
  res.json(await ActivityLog.find(q).sort({ createdAt: -1 }).limit(150).lean());
}));

app.get('/api/settings/integrations', auth, allow(['super_admin']), wrap(async (req, res) => {
  const s = await getSettings();
  res.json({
    company: s.company,
    whatsappApi: { ...s.whatsappApi.toObject(), hasTokenInEnv: !!process.env.WHATSAPP_ACCESS_TOKEN },
    cloudTelephony: { ...s.cloudTelephony.toObject(), hasKeyInEnv: !!process.env.TELEPHONY_API_KEY }
  });
}));

app.put('/api/settings/integrations', auth, allow(['super_admin']), wrap(async (req, res) => {
  const s = await getSettings();
  if (req.body.company) Object.assign(s.company, req.body.company);
  if (req.body.whatsappApi) Object.assign(s.whatsappApi, req.body.whatsappApi);
  if (req.body.cloudTelephony) Object.assign(s.cloudTelephony, req.body.cloudTelephony);
  await s.save();
  await logActivity(req, 'INTEGRATIONS_UPDATED', 'Integration', 'main', 'Updated company & API integration settings');
  res.json(s);
}));

app.get('/api/webhooks/whatsapp', wrap(async (req, res) => {
  const s = await getSettings();
  if (req.query['hub.verify_token'] && req.query['hub.verify_token'] === (s.whatsappApi?.verifyToken || process.env.WHATSAPP_VERIFY_TOKEN)) {
    return res.status(200).send(req.query['hub.challenge']);
  }
  res.status(403).send('Verification failed');
}));

app.post('/api/webhooks/whatsapp', wrap(async (req, res) => {
  const entry = req.body?.entry?.[0]?.changes?.[0]?.value;
  if (entry?.messages?.[0]) {
    const msg = entry.messages[0];
    const phone = normalizePhone(msg.from);
    const cand = await Candidate.findOne({ phone }).lean();
    await WhatsAppLog.create({
      candidate: cand?._id, phone, direction: 'incoming', messageType: 'text',
      body: msg.text?.body || '[Media]', deliveryStatus: 'delivered', waMessageId: msg.id || '', employeeName: 'WhatsApp Cloud API'
    });
  }
  res.sendStatus(200);
}));

app.post('/api/webhooks/telephony', wrap(async (req, res) => {
  const secret = process.env.TELEPHONY_WEBHOOK_SECRET;
  if (secret && req.headers['x-webhook-secret'] !== secret) return res.status(401).json({ message: 'Invalid webhook secret' });
  res.json({ ok: true, result: await processTelephonyWebhook(req.body || {}) });
}));

app.get('/api/webhooks/telephony/next-agent', wrap(async (req, res) => {
  const s = await getSettings();
  const agent = await pickNextNewLeadTelecaller(s.cloudTelephony?.routingMode || 'sequential');
  res.json({ routingMode: s.cloudTelephony?.routingMode || 'sequential', agent: agent ? { name: agent.name, extension: agent.extension, phone: agent.phone } : null });
}));

// ---------- Health & Static ----------
app.get('/api/health', (req, res) => res.json({ ok: true, app: 'Flycend International Manpower CRM', db: mongoose.connection.readyState === 1 }));
app.use('/api', (req, res) => res.status(404).json({ message: 'API route not found' }));
app.use((err, req, res, _next) => {
  console.error(err);
  if (err.code === 11000) return res.status(409).json({ message: 'Duplicate record already exists.' });
  res.status(err.status || 500).json({ message: err.message || 'Server error' });
});

const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '365d', immutable: true }));
  app.use(express.static(distDir, { maxAge: 0 }));
  app.get(/^\/(?!api).*/, (req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.sendFile(path.join(distDir, 'index.html')); });
}

const PORT = process.env.PORT || 5000;
mongoose.connect(MONGODB_URI)
  .then(async () => {
    console.log('✅ Flycend CRM MongoDB Connected Successfully');
    await ensureDefaultForms();
    await getSettings();
    const { ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
    if (ADMIN_USERNAME && ADMIN_PASSWORD && (await User.countDocuments()) === 0) {
      if (ADMIN_PASSWORD.length < 8) console.error('❌ ADMIN_PASSWORD must be at least 8 characters');
      else {
        await User.create({
          username: ADMIN_USERNAME.toLowerCase(),
          password: await bcrypt.hash(ADMIN_PASSWORD, 10),
          name: ADMIN_NAME || 'Director Flycend',
          role: 'super_admin'
        });
        console.log(`👑 Super Admin "${ADMIN_USERNAME}" created`);
      }
    }
    app.listen(PORT, () => console.log(`🚀 Flycend International Manpower CRM running on port ${PORT}`));
  })
  .catch((err) => { console.error('❌ MongoDB Connection Error:', err.message); process.exit(1); });
