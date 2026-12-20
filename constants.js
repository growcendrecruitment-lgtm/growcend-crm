// Shared constants for Flycend International Manpower CRM — Phase 1

export const ROLE_INFO = {
  super_admin: {
    label: 'Director / Super Admin',
    dept: 'Management',
    desc: 'Full CRM access, dynamic user management (no user limits), reports, activity logs, and integrations.'
  },
  new_lead_telecaller: {
    label: 'New Lead Caller',
    dept: 'Telecaller Dashboard',
    desc: 'Full Candidate Registration Form & Quick Inquiry Only with WhatsApp Channel link tracking.'
  },
  relationship_officer: {
    label: 'Candidate Relationship Officer',
    dept: 'Telecaller Dashboard',
    desc: 'Handle Not Interested candidates from Active Demands, No Matching Demand candidates, 7-day Follow-ups, and direct Counsellor assignment.'
  },
  job_demand_telecaller: {
    label: 'Job Demand Caller',
    dept: 'Telecaller Dashboard',
    desc: 'Call Round-Robin New Matching Candidates and Old Database by Active Job Demand; route Interested to Counsellor and Not Interested to CRO.'
  },
  editor: {
    label: 'Editor / Job Demand Manager',
    dept: 'Operations & Demands',
    desc: 'Limited access: edit CRM registration forms/trades and manage Job Demands with full edit history.'
  },
  counsellor: {
    label: 'Counsellor',
    dept: 'Counselling',
    desc: 'Handle interested candidates assigned by Job Demand Callers or Relationship Officers.'
  }
};

export const ROLES = Object.keys(ROLE_INFO);

export const TELECALLER_ROLES = ['new_lead_telecaller', 'relationship_officer', 'job_demand_telecaller'];
export const CAN_REGISTER = ['super_admin', 'new_lead_telecaller'];
export const CAN_MANAGE_DEMANDS = ['super_admin', 'editor'];
export const CAN_EDIT_FORMS = ['super_admin', 'editor'];
export const CAN_VIEW_CONFIDENTIAL_DEMAND = ['super_admin', 'editor'];
export const CAN_EXPORT_EXCEL = ['super_admin', 'new_lead_telecaller', 'relationship_officer', 'job_demand_telecaller', 'editor'];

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

export const DECISION_STATUSES = [
  'Interested',
  'Not Interested',
  'Will Apply Later',
  'Call Back Required'
];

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
  demand_calling: 'Job Demand Caller Queue',
  relationship: 'Candidate Relationship Officer Queue',
  counsellor: 'Assigned to Counsellor',
  followup: 'Telecaller Follow-up Queue',
  inquiry: 'Quick Inquiry Only'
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
  { key: 'workExperience', label: 'Work Experience (Years और कहां काम किया है)', type: 'textarea', required: false, system: true, options: [] },
  { key: 'preferredCountryBudget', label: 'Preferred Country and Budget – Note', type: 'textarea', required: false, system: true, options: [] }
];

export const normalizePhone = (v) => String(v || '').replace(/\D/g, '').replace(/^(91|0)/, '').slice(-10);
export const isPhone = (v) => /^[6-9]\d{9}$/.test(normalizePhone(v));
export const isAnyPhone = (v) => /^\d{8,15}$/.test(String(v || '').replace(/\D/g, ''));
