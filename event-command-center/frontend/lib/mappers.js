// DB row -> view-model mappers. Live API rows (snake_case, enums) in,
// dashboard-ready shapes out. Raw ids/fields are preserved wherever a form
// needs to round-trip an edit.
import { initialsOf } from '@/lib/theme';

export const DEFAULT_CURRENCY = (process.env.NEXT_PUBLIC_DEFAULT_CURRENCY || 'USD').trim().toUpperCase();

export function mapSpeaker(row) {
  return {
    id: row.id,
    name: row.full_name,
    initials: initialsOf(row.full_name),
    email: row.email || '',
    phone: row.phone || '',
    bio: row.bio || '',
    organization: row.organization || '',
    jobTitle: row.job_title || '',
    status: row.status,
    linkedin: row.linkedin_url || '',
    scholarUrl: row.google_scholar_url || '',
    portfolioUrl: row.portfolio_url || '',
  };
}

const two = (n) => String(n).padStart(2, '0');
const hhmm = (iso) => {
  const d = new Date(iso);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};

export function mapSessions(rows) {
  const dayKeys = [...new Set(rows.map((r) => String(r.session_day).slice(0, 10)))].sort();
  const sessions = rows.map((r) => {
    const dayKey = String(r.session_day).slice(0, 10);
    const dayIndex = dayKeys.indexOf(dayKey);
    return {
      id: r.id,
      title: r.title,
      description: r.description || '',
      dayKey,
      dayIndex,
      day: `Day ${dayIndex + 1}`,
      startTime: hhmm(r.start_time),
      endTime: hhmm(r.end_time),
      startIso: r.start_time,
      endIso: r.end_time,
      speakerId: r.primary_speaker_id || null,
      speakerName: r.primary_speaker_name || null,
      trackId: r.track_id || null,
      trackName: r.track_name || null,
      venueId: r.venue_id || null,
      venueName: r.venue_name || null,
      status: r.status,
      isHybrid: !!r.is_hybrid,
    };
  });
  return { sessions, dayKeys };
}

export function mapSponsorship(row) {
  return {
    id: row.id,
    sponsorId: row.sponsor_id,
    sponsorName: row.company_name,
    logoUrl: row.logo_url || '',
    websiteUrl: row.website_url || '',
    amount: Number(row.amount),
    currency: (row.currency || DEFAULT_CURRENCY).trim(),
    status: row.status,
    tierId: row.tier_id || null,
    tierName: row.tier_name || null,
    fundingPortalUrl: row.funding_portal_url || '',
    guidelinesUrl: row.guidelines_url || '',
    notes: row.notes || '',
    applicationDate: row.application_date || null,
    decisionDate: row.decision_date || null,
    fundingSource: row.funding_source || 'SPONSOR',
  };
}

export function mapTask(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    priority: row.priority,
    done: row.status === 'COMPLETED',
    status: row.status,
    assignedRole: row.assigned_role || null,
    assignedTo: row.assigned_to || null,
    departmentId: row.department_id || null,
    departmentName: row.department_name || null,
    createdBy: row.created_by || null,
    dueDate: row.due_date ? String(row.due_date).slice(0, 10) : null,
    source: row.source,
    createdAt: row.created_at,
    dependsOnTaskIds: row.depends_on_task_ids || [],
    // The one domain entity this task is about, resolved server-side —
    // powers the "↳ Acme Corp" chip and its deep link.
    relatedType: row.related_type || null,
    relatedLabel: row.related_label || null,
  };
}

// Where a task's linked entity lives, so a cascaded task can jump straight
// to whatever caused it.
export const RELATED_HREF = {
  session: '/program?tab=sessions',
  speaker: '/program?tab=speakers',
  sponsorship: '/finance?tab=sponsorships',
  procurement: '/finance?tab=quotes',
  lead: '/finance?tab=sponsorships',
  compliance: '/logistics?tab=compliance',
  registration: '/logistics?tab=registrations',
};

export const mapTrack = (r) => ({ id: r.id, name: r.name, colorCode: r.color_code || null });
export const mapVenue = (r) => ({
  id: r.id,
  name: r.name,
  isVirtual: !!r.is_virtual,
  supportsHybrid: !!r.supports_hybrid,
  capacity: r.capacity !== null ? Number(r.capacity) : null,
  locationDetails: r.location_details || '',
  streamUrl: r.stream_url || '',
  createdByName: r.created_by_name || null,
});
export const mapSponsor = (r) => ({ id: r.id, name: r.company_name, websiteUrl: r.website_url || '', logoUrl: r.logo_url || '' });
export const mapTier = (r) => ({ id: r.id, name: r.name, minAmount: Number(r.min_amount), maxAmount: r.max_amount ? Number(r.max_amount) : null });

export const mapDepartment = (r) => ({
  id: r.id,
  name: r.name,
  description: r.description || '',
  supervisorUserId: r.supervisor_user_id || null,
  supervisorName: r.supervisor_name || null,
  supervisorEmail: r.supervisor_email || null,
});

export const mapNotification = (r) => ({
  id: r.id,
  title: r.title,
  message: r.message,
  status: r.status,           // 'UNREAD' | 'READ'
  recipientUserId: r.recipient_user_id || null,
  recipientRole: r.recipient_role || null,
  relatedTaskId: r.related_task_id || null,
  createdAt: r.created_at,
});

export const mapUser = (r) => ({
  id: r.id,
  fullName: r.full_name,
  email: r.email,
  role: r.role,
  phone: r.phone || '',
  isActive: r.is_active,
  departmentId: r.department_id || null,
  departmentName: r.department_name || null,
});

export const mapExpenseCategory = (r) => ({ id: r.id, name: r.name });

export function mapExpense(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    categoryId: row.category_id || null,
    categoryName: row.category_name || null,
    departmentId: row.department_id || null,
    departmentName: row.department_name || null,
    vendor: row.vendor || '',
    amount: Number(row.amount),
    currency: (row.currency || DEFAULT_CURRENCY).trim(),
    status: row.status,
    dueDate: row.due_date ? String(row.due_date).slice(0, 10) : null,
    paidDate: row.paid_date ? String(row.paid_date).slice(0, 10) : null,
  };
}

export function mapMediaAsset(row) {
  return {
    id: row.id,
    name: row.name,
    assetType: row.asset_type,
    status: row.status,
    ownerUserId: row.owner_user_id || null,
    ownerName: row.owner_name || null,
    relatedSponsorshipId: row.related_sponsorship_id || null,
    sponsorName: row.sponsor_name || null,
    relatedSessionId: row.related_session_id || null,
    sessionTitle: row.session_title || null,
    assetUrl: row.asset_url || '',
    dueDate: row.due_date ? String(row.due_date).slice(0, 10) : null,
    notes: row.notes || '',
  };
}

export function mapMediaMilestone(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    channels: row.channels || [],
    linkUrl: row.link_url || '',
    milestoneDate: row.milestone_date ? String(row.milestone_date).slice(0, 10) : null,
    status: row.status,
    relatedSessionId: row.related_session_id || null,
    sessionTitle: row.session_title || null,
  };
}

// ---------------------------------------------------------------------------
// Procurement Pipeline
// ---------------------------------------------------------------------------

export const mapVendor = (r) => ({
  id: r.id,
  name: r.name,
  category: r.category || '',
  contactName: r.contact_name || '',
  contactEmail: r.contact_email || '',
  contactPhone: r.contact_phone || '',
  notes: r.notes || '',
});

export function mapProcurementItem(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category || '',
    vendorId: row.vendor_id || null,
    vendorName: row.vendor_name || null,
    departmentId: row.department_id || null,
    departmentName: row.department_name || null,
    status: row.status,
    quotedAmount: row.quoted_amount !== null ? Number(row.quoted_amount) : null,
    currency: (row.currency || DEFAULT_CURRENCY).trim(),
    quoteExpiresAt: row.quote_expires_at ? String(row.quote_expires_at).slice(0, 10) : null,
    linkedExpenseId: row.linked_expense_id || null,
    notes: row.notes || '',
    createdAt: row.created_at,
  };
}

// ---------------------------------------------------------------------------
// Sponsor Prospecting CRM
// ---------------------------------------------------------------------------

export function mapSponsorLead(row) {
  return {
    id: row.id,
    organizationName: row.organization_name,
    contactName: row.contact_name || '',
    contactEmail: row.contact_email || '',
    contactPhone: row.contact_phone || '',
    targetTierId: row.target_tier_id || null,
    targetTierName: row.target_tier_name || null,
    stage: row.stage,
    estimatedValue: row.estimated_value !== null ? Number(row.estimated_value) : null,
    currency: (row.currency || DEFAULT_CURRENCY).trim(),
    lastContactedAt: row.last_contacted_at ? String(row.last_contacted_at).slice(0, 10) : null,
    nextFollowUpAt: row.next_follow_up_at ? String(row.next_follow_up_at).slice(0, 10) : null,
    notes: row.notes || '',
    ownerUserId: row.owner_user_id || null,
    ownerName: row.owner_name || null,
    convertedSponsorId: row.converted_sponsor_id || null,
    updatedAt: row.updated_at,
    fundingSource: row.funding_source || 'SPONSOR',
  };
}

// ---------------------------------------------------------------------------
// Risk & Compliance Tracker
// ---------------------------------------------------------------------------

export function mapComplianceDeadline(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    dueDate: row.due_date ? String(row.due_date).slice(0, 10) : null,
    status: row.status,
    ownerUserId: row.owner_user_id || null,
    ownerName: row.owner_name || null,
    departmentId: row.department_id || null,
    departmentName: row.department_name || null,
    notes: row.notes || '',
    isAtRisk: !!row.is_at_risk,
    isOverdue: !!row.is_overdue,
  };
}

// ---------------------------------------------------------------------------
// Registrations & hackathon teams
// ---------------------------------------------------------------------------

export function mapRegistration(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || '',
    affiliation: row.affiliation || '',
    registrationType: row.registration_type,
    status: row.status,
    teamId: row.team_id || null,
    teamName: row.team_name || null,
    dietaryNotes: row.dietary_notes || '',
    tshirtSize: row.tshirt_size || '',
    notes: row.notes || '',
    registeredAt: row.registered_at,
  };
}

export function mapHackathonTeam(row) {
  return {
    id: row.id,
    name: row.name,
    projectIdea: row.project_idea || '',
    trackId: row.track_id || null,
    trackName: row.track_name || null,
    status: row.status,
    maxMembers: row.max_members,
    memberCount: row.member_count ?? 0,
    // Drives the "3/4" fill indicator and whether the team can still recruit.
    isFull: (row.member_count ?? 0) >= row.max_members,
    notes: row.notes || '',
  };
}

export const mapCapacity = (row) => ({
  seatedCapacity: row.seatedCapacity,
  committed: row.committed,
  confirmed: row.confirmed,
  pending: row.pending,
  waitlisted: row.waitlisted,
  cancelled: row.cancelled,
  hackathon: row.hackathon,
  remaining: row.remaining,
  utilization: row.utilization,
});

// ---------------------------------------------------------------------------
// Activity feed (cross-module timeline)
// ---------------------------------------------------------------------------

export const mapActivity = (r) => ({
  id: r.id,
  kind: r.kind,
  entityType: r.entity_type,
  entityId: r.entity_id || null,
  summary: r.summary,
  detail: r.detail || '',
  module: r.module,
  actorEmail: r.actor_email || '',
  createdAt: r.created_at,
});

export function deriveDaysToEvent(dayKeys) {
  if (!dayKeys?.length) return null;
  const first = new Date(`${dayKeys[0]}T00:00:00`);
  return Math.max(0, Math.ceil((first.getTime() - Date.now()) / 86400000));
}

export function formatMoney(amount, currency) {
  const abs = Math.abs(amount);
  const short = abs >= 1000 ? `${(amount / 1000).toFixed(amount % 1000 === 0 ? 0 : 1)}K` : String(amount);
  return `${short} ${currency}`;
}

// Legacy shape kept for call sites that still want { budget, secured, daysToEvent }
// from a raw sponsorships array — FinanceView computes its own richer summary
// from /api/finance/summary instead.
export function deriveHud(sponsorships, dayKeys) {
  const secured = sponsorships.filter((s) => s.status === 'FULFILLED').reduce((a, s) => a + s.amount, 0);
  const currency = sponsorships.find((s) => s.status === 'FULFILLED')?.currency || DEFAULT_CURRENCY;
  return { budget: formatMoney(secured, currency), secured, daysToEvent: deriveDaysToEvent(dayKeys) };
}
