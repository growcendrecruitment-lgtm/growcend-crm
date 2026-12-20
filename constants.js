// Shared constants for Flycend International Manpower CRM — Phase 1

export const ROLE_INFO = {
  super_admin: {
    label: 'Director / Super Admin',
    dept: 'Management',
    desc: 'Full CRM access, user management, reports, activity logs, and integrations.'
  },
  new_lead_telecaller: {
    label: 'New Lead Telecaller',
    dept: 'Telecaller Department',
    desc: 'Handle new inquiries, register candidates, send WhatsApp Channel link, and track calls.'
  },
  relationship_officer: {
    label: 'Candidate Relationship Officer',
    dept: 'Telecaller Department',
    desc: 'Manage unmatched candidates, update preferences/skills/availability, and follow up.'
  },
  job_demand_telecaller: {
    label: 'Job Demand Calling Telecaller',
    dept: 'Telecaller Department',
    desc: 'Call new matching leads and old database candidates for active job demands, assign interested leads to Counsellor.'
  },
  editor: {
    label: 'Editor / Job Demand Manager',
    dept: 'Operations & Demands',
    desc: 'Limited access: edit CRM registration forms/trades and manage Job Demands with full edit history.'
  },
  counsellor: {
    label: 'Counsellor',
    dept: 'Counselling',
    desc: 'Handle interested candidates assigned by Telecallers or return Not Interested leads to Telecaller Follow-up.'
  }
};

export const ROLES = Object.keys(ROLE_INFO);

export const TELECALLER_ROLES = ['new_lead_telecaller', 'relationship_officer', 'job_demand_telecaller'];
export const CAN_REGISTER = ['super_admin', 'new_lead_telecaller'];
export const CAN_MANAGE_DEMANDS = ['super_admin', 'editor'];
export const CAN_EDIT_FORMS = ['super_admin', 'editor'];
export const CAN_VIEW_CONFIDENTIAL_DEMAND = ['super_admin', 'editor'];
export const CAN_EXPORT_EXCEL = ['super_admin', 'new_lead_telecaller', 'relationship_officer', 'job_demand_telecaller', 'editor'];

export const CALLING_PRIORITIES = [
  { value: 'new_leads', label: 'New Demand Matching Leads First (Telecaller 1)' },
  { value: 'old_database', label: 'Old Candidate Database First (Telecaller 2)' },
  { value: 'balanced', label: 'Balanced / Flexible Workload' }
];

export const LEAD_SOURCES = [
  'Instagram',
  'Facebook',
  'WhatsApp',
  'Company Website',
  'Direct Phone Calls',
  'Other Marketing Sources'
];

export const DEFAULT_TRADES = [
  'Helper',
  'Operator',
  'Carpenter',
  'Welder',
  'Driver',
  'Mason',
  'Painter',
  'Electrician',
  'Mechanic',
  'Plumber',
  'Hotel Line',
  'Sofa Maker',
  'Tailor',
  'Technician',
  'Steel Fixer',
  'Cook',
  'Office Worker',
  'Shuttering Carpenter',
  'Pipe Fitter',
  'Auto Electrician',
  'Auto Mechanic',
  'Aluminum Worker',
  'Foreman / Supervisor',
  'Engineer',
  'Auto Denter / Auto Painter'
];

export const EDUCATION_OPTIONS = [
  'Below 10th',
  '10th Pass',
  '12th Pass',
  'ITI',
  'Diploma',
  'Graduate',
  'Post Graduate',
  'Other'
];

export const ENGLISH_LEVELS = [
  'None',
  'Basic',
  'Average',
  'Good',
  'Fluent'
];

export const AVAILABILITY_OPTIONS = [
  'Immediately Available',
  'Within 15 Days',
  'Within 1 Month',
  'Notice Period / Working',
  'Currently Abroad',
  'Not Available Right Now'
];

// Section 10.1 — Technical Call Status (separate from Candidate Decision Status)
export const TECH_CALL_STATUSES = [
  'Answered',
  'Busy',
  'Not Answered / Not Attended',
  'Switched Off',
  'Not Reachable',
  'On Another Call',
  'Wrong Number',
  'Call Failed'
];

// Section 10.2 — Candidate Decision Status
export const DECISION_STATUSES = [
  'Interested',
  'Not Interested',
  'Will Apply Later',
  'Call Back Required'
];

// Section 10.3 — Mandatory Not Interested Reasons
export const NOT_INTERESTED_REASONS = [
  'Not Interested – High Service Charge',
  'Not Interested – Country',
  'Already Applied Through Another Agency',
  'Already Applied for Another Country',
  'Not Interested – Salary',
  'Not Interested – Job Profile',
  'Not Interested – Family Reason',
  'Other Reason'
];

export const DEMAND_STATUSES = ['Active', 'Inactive', 'Closed'];
export const CURRENCIES = ['INR', 'AED', 'SAR', 'QAR', 'KWD', 'OMR', 'BHD', 'EUR', 'USD', 'PLN', 'RON', 'RUB', 'SGD'];
export const TICKET_OPTIONS = ['Ticket Included', 'Without Ticket'];

export const QUEUE_LABELS = {
  demand_calling: 'Job Demand Calling Queue',
  relationship: 'Candidate Relationship Queue',
  counsellor: 'Assigned to Counsellor',
  followup: 'Telecaller Follow-up Queue',
  inquiry: 'Inquiry Only (Not Registered)'
};

export const DEFAULT_REGISTRATION_FIELDS = [
  { key: 'staff', label: 'Staff', type: 'auto_staff', required: true, system: true, options: [] },
  { key: 'passportAvailable', label: 'Passport Available', type: 'select', required: true, system: true, options: ['Yes', 'No'] },
  { key: 'name', label: 'Candidate Name', type: 'text', required: true, system: true, options: [] },
  { key: 'phone', label: 'Contact Number', type: 'phone', required: true, system: true, options: [] },
  { key: 'address', label: 'Address – State / City', type: 'text', required: true, system: true, options: [] },
  { key: 'education', label: 'Education', type: 'select', required: false, system: true, options: EDUCATION_OPTIONS },
  { key: 'age', label: 'Age', type: 'number', required: false, system: true, options: [] },
  { key: 'trade', label: 'Work / Trade', type: 'select', required: true, system: true, options: DEFAULT_TRADES },
  { key: 'specialization', label: 'Specialization', type: 'text', required: false, system: true, options: [] },
  { key: 'gulfReturn', label: 'Gulf Return / Other Country Return', type: 'select', required: false, system: true, options: ['Yes', 'No'] },
  { key: 'englishLevel', label: 'English Language Level', type: 'select', required: false, system: true, options: ENGLISH_LEVELS },
  { key: 'workExperience', label: 'Work Experience (कितने साल और कहाँ-कहाँ काम किया है)', type: 'textarea', required: false, system: true, options: [] },
  { key: 'preferredCountryBudget', label: 'Preferred Country and Budget – Note', type: 'textarea', required: false, system: true, options: [] }
];

export const normalizePhone = (v) => String(v || '').replace(/\D/g, '').replace(/^(91|0)/, '').slice(-10);
export const isPhone = (v) => /^[6-9]\d{9}$/.test(normalizePhone(v));
export const isAnyPhone = (v) => /^\d{8,15}$/.test(String(v || '').replace(/\D/g, ''));
