import mongoose from 'mongoose';
import {
  ROLES, LEAD_SOURCES, DEMAND_STATUSES, TECH_CALL_STATUSES,
  DEFAULT_REGISTRATION_FIELDS
} from './constants.js';

const { Schema } = mongoose;
const str = { type: String, trim: true, default: '' };

// ---------- Counter for unique IDs & Round-Robin Distribution ----------
const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });
export const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);
export async function nextSeq(key) {
  const c = await Counter.findByIdAndUpdate(key, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return c.seq;
}

// ---------- 1. Users (Unlimited Dynamic User Management) ----------
const userSchema = new Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  role: { type: String, enum: ROLES, required: true },
  phone: str,
  extension: str,
  active: { type: Boolean, default: true }
}, { timestamps: true });
export const User = mongoose.models.User || mongoose.model('User', userSchema);

// ---------- 2. Dynamic Editable Forms ----------
const formFieldSchema = new Schema({
  key: { type: String, required: true, trim: true },
  label: { type: String, required: true, trim: true },
  type: { type: String, enum: ['text', 'textarea', 'number', 'select', 'phone', 'date', 'auto_staff'], default: 'text' },
  required: { type: Boolean, default: false },
  system: { type: Boolean, default: false },
  options: { type: [String], default: [] },
  active: { type: Boolean, default: true }
}, { _id: false });

const editHistorySchema = new Schema({
  editedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  editedByName: str,
  summary: str,
  editedAt: { type: Date, default: Date.now }
}, { _id: false });

const formConfigSchema = new Schema({
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  title: { type: String, required: true, trim: true },
  description: str,
  fields: { type: [formFieldSchema], default: [] },
  active: { type: Boolean, default: true },
  editHistory: { type: [editHistorySchema], default: [] }
}, { timestamps: true });
export const FormConfig = mongoose.models.FormConfig || mongoose.model('FormConfig', formConfigSchema);

export async function ensureDefaultForms() {
  let reg = await FormConfig.findOne({ slug: 'candidate_registration' });
  if (!reg) {
    reg = await FormConfig.create({
      slug: 'candidate_registration',
      title: 'Full Candidate Registration Form',
      description: 'Flycend International Manpower — Master Candidate Registration Form',
      fields: DEFAULT_REGISTRATION_FIELDS
    });
  }
  return reg;
}

// ---------- 3. Job Demands ----------
const jobDemandSchema = new Schema({
  demandCode: { type: String, unique: true, index: true },
  country: { type: String, required: true, trim: true },
  employerName: str,
  trade: { type: String, required: true, trim: true, index: true },
  vacancies: { type: Number, default: 1 },
  salary: str,
  currency: { type: String, default: 'AED' },
  jobProfile: str,
  ageRequirement: str,
  experienceRequirement: str,
  qualification: str,
  requiredSkills: str,
  otherJobConditions: str,
  serviceCharge: str,
  ticketIncluded: { type: String, default: 'Ticket Included' },
  otherCandidateTerms: str,
  confidentialNotes: str,
  openDate: Date,
  closeDate: Date,
  status: { type: String, enum: DEMAND_STATUSES, default: 'Active', index: true },
  // Demand-Wise Multi-User & Many-to-Many Assignment (empty array = All Active users of that role)
  assignedCallers: [{ type: Schema.Types.ObjectId, ref: 'User', index: true }],
  assignedCROs: [{ type: Schema.Types.ObjectId, ref: 'User', index: true }],
  assignedCounsellors: [{ type: Schema.Types.ObjectId, ref: 'User', index: true }],
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  createdByName: str,
  editHistory: { type: [editHistorySchema], default: [] }
}, { timestamps: true });
export const JobDemand = mongoose.models.JobDemand || mongoose.model('JobDemand', jobDemandSchema);

// ---------- 4. Candidate Master Profile ----------
const candidateSchema = new Schema({
  crmId: { type: String, unique: true, index: true },
  registrationType: { type: String, enum: ['full', 'inquiry_only'], default: 'full' },
  leadSource: { type: String, enum: LEAD_SOURCES, default: 'Direct Phone Calls' },

  // Existing Google Form fields
  staffName: str,
  passportAvailable: { type: String, enum: ['Yes', 'No', ''], default: '' },
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, unique: true, index: true },
  address: str,
  education: str,
  age: Number,
  trade: { type: String, trim: true, default: '', index: true },
  specialization: str,
  gulfReturn: { type: String, enum: ['Yes', 'No', ''], default: '' },
  englishLevel: str,
  workExperience: str,
  preferredCountryBudget: str,

  // Additional CRO / Matching fields
  preferredCountry: str,
  availability: { type: String, default: 'Immediately Available' },
  experienceYears: Number,
  skills: str,
  customData: { type: Schema.Types.Mixed, default: {} },

  // WhatsApp Channel Link tracking
  whatsappChannel: {
    sent: { type: Boolean, default: false },
    sentAt: Date,
    sentBy: { type: Schema.Types.ObjectId, ref: 'User' },
    sentByName: str,
    remark: str
  },

  // Queue & Automatic Matching
  queue: {
    type: String,
    enum: ['demand_calling', 'relationship', 'counsellor', 'followup', 'inquiry'],
    default: 'relationship',
    index: true
  },
  // CRO Split: 'demand_not_interested' (Option 1) vs 'no_matching_demand' (Option 2)
  croCategory: {
    type: String,
    enum: ['', 'demand_not_interested', 'no_matching_demand'],
    default: '',
    index: true
  },
  matchedDemandIds: [{ type: Schema.Types.ObjectId, ref: 'JobDemand' }],
  isOldDatabase: { type: Boolean, default: false, index: true },

  // Round-Robin Assignment to Job Demand Caller (no duplicate assignment)
  assignedDemandTelecaller: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  assignedDemandTelecallerName: str,
  assignedDemandTelecallerAt: Date,

  // Active Job Demand Not Interested Tracking (for CRO Option 1)
  rejectedDemand: { type: Schema.Types.ObjectId, ref: 'JobDemand' },
  rejectedDemandCode: str,
  rejectedDemandCountry: str,
  rejectedDemandTrade: str,
  rejectedByCallerName: str,
  rejectedReason: str,
  rejectedRemarks: str,
  rejectedAt: Date,

  // CRO 7-day Follow-up Tracking
  croFollowUpStatus: { type: String, enum: ['', 'pending', 'completed'], default: '' },
  croLastFollowUpCompletedAt: Date,
  croLastFollowUpByName: str,

  // Registration & Counsellor Assignments
  registeredBy: { type: Schema.Types.ObjectId, ref: 'User' },
  registeredByName: str,
  registeredAt: { type: Date, default: Date.now },
  assignedCRO: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedCROName: str,

  assignedCounsellor: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedCounsellorName: str,
  assignedCounsellorAt: Date,
  assignedByTelecaller: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedByTelecallerName: str,
  assignedDemand: { type: Schema.Types.ObjectId, ref: 'JobDemand' },
  assignedDemandLabel: str,

  followUpReturnedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  followUpReturnedByName: str,
  followUpReturnReason: str,
  followUpReturnRemark: str,
  followUpReturnedAt: Date,

  // Latest Call Status Snapshots
  latestTechStatus: str,
  latestDecisionStatus: str,
  latestNotInterestedReason: str,
  latestRemarks: str,
  lastCalledAt: Date,
  lastCalledByName: str,
  nextFollowUpDate: { type: Date, index: true }
}, { timestamps: true });

candidateSchema.index({ name: 'text', phone: 'text', trade: 'text', address: 'text', specialization: 'text', preferredCountryBudget: 'text' });
export const Candidate = mongoose.models.Candidate || mongoose.model('Candidate', candidateSchema);

// ---------- 5. Candidate Calling History ----------
const callRecordSchema = new Schema({
  candidate: { type: Schema.Types.ObjectId, ref: 'Candidate', required: true, index: true },
  demand: { type: Schema.Types.ObjectId, ref: 'JobDemand', index: true },
  demandLabel: str,
  callType: { type: String, enum: ['manual', 'incoming', 'outgoing'], default: 'manual' },
  techStatus: { type: String, enum: TECH_CALL_STATUSES, required: true },
  decisionStatus: { type: String, default: '' },
  notInterestedReason: str,
  remarks: str,
  durationSec: { type: Number, default: 0 },
  nextFollowUpDate: Date,
  assignmentSnapshot: str,
  isFollowUpCall: { type: Boolean, default: false },
  returnedByName: str,
  returnReason: str,
  employee: { type: Schema.Types.ObjectId, ref: 'User' },
  employeeName: str,
  employeeRole: str,
  telephonyMeta: { type: Schema.Types.Mixed, default: null },
  calledAt: { type: Date, default: Date.now, index: true }
}, { timestamps: true });
export const CallRecord = mongoose.models.CallRecord || mongoose.model('CallRecord', callRecordSchema);

// ---------- 6. WhatsApp Message Logs ----------
const whatsappLogSchema = new Schema({
  candidate: { type: Schema.Types.ObjectId, ref: 'Candidate', index: true },
  phone: str,
  direction: { type: String, enum: ['outgoing', 'incoming'], default: 'outgoing' },
  messageType: { type: String, enum: ['channel_link', 'template', 'text', 'notification'], default: 'channel_link' },
  body: str,
  deliveryStatus: { type: String, enum: ['manual_logged', 'sent', 'delivered', 'read', 'failed'], default: 'manual_logged' },
  waMessageId: str,
  employee: { type: Schema.Types.ObjectId, ref: 'User' },
  employeeName: str
}, { timestamps: true });
export const WhatsAppLog = mongoose.models.WhatsAppLog || mongoose.model('WhatsAppLog', whatsappLogSchema);

// ---------- 7. Activity Logs ----------
const activityLogSchema = new Schema({
  action: { type: String, required: true },
  entityType: { type: String, required: true },
  entityId: str,
  summary: str,
  employee: { type: Schema.Types.ObjectId, ref: 'User' },
  employeeName: str,
  employeeRole: str
}, { timestamps: true });
export const ActivityLog = mongoose.models.ActivityLog || mongoose.model('ActivityLog', activityLogSchema);

// ---------- 8. Integration & System Settings ----------
const settingsSchema = new Schema({
  _id: { type: String, default: 'main' },
  company: {
    name: { type: String, default: 'FLYCEND INTERNATIONAL MANPOWER' },
    crmTitle: { type: String, default: 'Flycend International Manpower CRM' },
    whatsappChannelUrl: { type: String, default: '' }
  },
  whatsappApi: {
    enabled: { type: Boolean, default: false },
    phoneNumberId: str,
    businessAccountId: str,
    verifyToken: str
  },
  cloudTelephony: {
    enabled: { type: Boolean, default: false },
    provider: { type: String, default: 'Not Configured' },
    mainInquiryNumber: str,
    routingMode: { type: String, enum: ['sequential', 'round_robin'], default: 'sequential' }
  }
}, { timestamps: true });
export const Settings = mongoose.models.Settings || mongoose.model('Settings', settingsSchema);

export async function getSettings() {
  return (await Settings.findById('main')) || (await Settings.create({ _id: 'main' }));
}
