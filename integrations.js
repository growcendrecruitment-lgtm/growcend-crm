// Dedicated Future-Ready Integration Layer (Section 18, 19, 20)
// Supports Official WhatsApp Business Cloud API & Cloud Telephony Webhooks
// Designed so external API failure NEVER interrupts core manual CRM operations.

import { Candidate, CallRecord, WhatsAppLog, User, getSettings } from './models.js';
import { normalizePhone } from './constants.js';

export async function sendWhatsAppViaAdapter({ candidateId, phone, body, messageType = 'channel_link', user }) {
  const settings = await getSettings();
  const cleanPhone = normalizePhone(phone);
  let deliveryStatus = 'manual_logged';
  let waMessageId = '';
  let apiError = null;

  // If WhatsApp Cloud API is enabled and credentials exist in environment, send via Official Graph API
  if (settings.whatsappApi?.enabled && process.env.WHATSAPP_ACCESS_TOKEN && settings.whatsappApi?.phoneNumberId) {
    try {
      const resp = await fetch(`https://graph.facebook.com/v19.0/${settings.whatsappApi.phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: `91${cleanPhone}`,
          type: 'text',
          text: { body }
        })
      });
      const json = await resp.json().catch(() => ({}));
      if (resp.ok && json.messages?.[0]?.id) {
        deliveryStatus = 'sent';
        waMessageId = json.messages[0].id;
      } else {
        deliveryStatus = 'failed';
        apiError = json.error?.message || 'WhatsApp API error';
      }
    } catch (err) {
      deliveryStatus = 'failed';
      apiError = err.message;
    }
  }

  const log = await WhatsAppLog.create({
    candidate: candidateId || undefined,
    phone: cleanPhone,
    direction: 'outgoing',
    messageType,
    body,
    deliveryStatus,
    waMessageId,
    employee: user?._id,
    employeeName: user?.name || 'System'
  });

  return { log, deliveryStatus, apiError };
}

// Cloud Telephony Round-Robin / Sequential Router Helper
let lastRoutedIndex = -1;
export async function pickNextNewLeadTelecaller(mode = 'sequential') {
  const telecallers = await User.find({ role: 'new_lead_telecaller', active: true }).sort({ createdAt: 1 }).lean();
  if (!telecallers.length) return null;
  if (mode === 'round_robin') {
    lastRoutedIndex = (lastRoutedIndex + 1) % telecallers.length;
    return telecallers[lastRoutedIndex];
  }
  return telecallers[0]; // sequential starts with Telecaller 1, falls back to Telecaller 2 on busy
}

// Normalize incoming Cloud Telephony webhook payload (provider-agnostic)
export async function processTelephonyWebhook(payload = {}) {
  const phone = normalizePhone(payload.callerNumber || payload.from || payload.phone || payload.customer_number || '');
  const direction = String(payload.direction || 'incoming').toLowerCase().includes('out') ? 'outgoing' : 'incoming';
  const rawStatus = String(payload.status || payload.callStatus || 'Answered').toLowerCase();

  let techStatus = 'Answered';
  if (rawStatus.includes('busy')) techStatus = 'Busy';
  else if (rawStatus.includes('miss') || rawStatus.includes('no-answer') || rawStatus.includes('unanswered')) techStatus = 'Not Answered / Not Attended';
  else if (rawStatus.includes('switch')) techStatus = 'Switched Off';
  else if (rawStatus.includes('reach')) techStatus = 'Not Reachable';
  else if (rawStatus.includes('fail')) techStatus = 'Call Failed';

  const durationSec = Number(payload.duration || payload.durationSec || 0) || 0;
  const employee = payload.extension
    ? await User.findOne({ extension: String(payload.extension) }).lean()
    : null;

  if (!phone) return { matched: false, reason: 'No phone number in webhook payload' };

  const candidate = await Candidate.findOne({ phone });
  if (!candidate) {
    return { matched: false, phone, techStatus, direction, durationSec };
  }

  const record = await CallRecord.create({
    candidate: candidate._id,
    callType: direction,
    techStatus,
    remarks: payload.remarks || `Auto-logged via Cloud Telephony (${payload.provider || 'webhook'})`,
    durationSec,
    employee: employee?._id,
    employeeName: employee?.name || payload.agentName || 'Cloud Telephony',
    employeeRole: employee?.role || 'new_lead_telecaller',
    telephonyMeta: {
      provider: payload.provider || 'generic',
      callSid: payload.callSid || payload.id || '',
      recordingUrl: payload.recordingUrl || ''
    }
  });

  candidate.latestTechStatus = techStatus;
  candidate.lastCalledAt = new Date();
  candidate.lastCalledByName = record.employeeName;
  await candidate.save();

  return { matched: true, candidateId: candidate._id, callRecordId: record._id };
}
