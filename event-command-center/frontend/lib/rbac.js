export const ALL_ROLES = ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER', 'LOGISTICS', 'MEDIA', 'VOLUNTEER'];
export const NON_VOLUNTEER_ROLES = ALL_ROLES.filter((r) => r !== 'VOLUNTEER');

// Navigation visibility. Mirrors — never replaces — backend route RBAC.
export const NAV_ACCESS = {
  overview: ALL_ROLES,
  speakers: ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS', 'MEDIA'],
  sessions: ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS', 'MEDIA'],
  // Financial Ledger: volunteers are strictly locked out (mirrors GET being
  // authorize(...NON_VOLUNTEER_ROLES) on /sponsorships, /sponsors, /finance/*).
  finance: NON_VOLUNTEER_ROLES,
  tasks: ALL_ROLES,
  // Volunteers explicitly "track the overall media/PR progress timeline".
  media: ALL_ROLES,
  venues: ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS'],
  // User management: SUPER_ADMIN only — mirrors users.routes.js authorize('SUPER_ADMIN').
  // OPERATOR is deliberately excluded: full operational access, no account admin.
  users: ['SUPER_ADMIN'],
  // Procurement Pipeline: owned by Logistics, overseen by PM + Treasurer (budget impact).
  procurement: ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS', 'TREASURER'],
  // Sponsor Prospecting CRM: the funnel that feeds Treasurer's sponsorships.
  leads: ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER'],
  // Risk & Compliance: legal/financial exposure — PM + admin only.
  compliance: ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER'],
  // Registrations: owned by Logistics; PM reads for session sizing;
  // volunteers read because they staff the registration desks.
  registrations: ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS', 'VOLUNTEER'],
};

// Static, role-only action gates — mirrored 1:1 from the Express route guards.
// SUPER_ADMIN implicitly passes everything (can() below). OPERATOR is listed
// explicitly per-action since it passes everything except user management.
export const ACTIONS = {
  'speakers.write': ['OPERATOR', 'PROGRAM_MANAGER'],
  'speakers.delete': ['OPERATOR'],
  'sessions.write': ['OPERATOR', 'PROGRAM_MANAGER'],
  'sessions.delete': ['OPERATOR', 'PROGRAM_MANAGER'],
  'venues.write': ['OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS'],
  'venues.delete': ['OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS'],
  'finance.write': ['OPERATOR', 'TREASURER'],      // sponsors, sponsorships, expenses, categories
  'finance.delete': ['OPERATOR', 'TREASURER'],
  'media.write': ['OPERATOR', 'MEDIA'],            // assets + milestones
  'media.delete': ['OPERATOR', 'MEDIA'],
  'departments.write': [],                         // SUPER_ADMIN only — org structure itself
  'users.write': [],                               // SUPER_ADMIN only — account management
  'users.delete': [],                               // SUPER_ADMIN only
  'tasks.create': ALL_ROLES,
  'tasks.manageAny': ['OPERATOR'],  // matches backend's isPrivileged bypass on update/status
  'procurement.write': ['OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS'],
  'procurement.delete': ['OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS'],
  'leads.write': ['OPERATOR', 'PROGRAM_MANAGER', 'TREASURER'],
  'leads.delete': ['OPERATOR', 'TREASURER'],
  'compliance.write': ['OPERATOR', 'PROGRAM_MANAGER'],
  'compliance.delete': ['OPERATOR', 'PROGRAM_MANAGER'],
  'registrations.write': ['OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS'],
  'registrations.delete': ['OPERATOR', 'LOGISTICS'],
};

// Both accept an optional `capabilities` map — the live-resolved Access
// Matrix result from useAuthStore, keyed the same as ACTIONS/NAV_ACCESS
// ('nav.venues', 'finance.write', ...). When present, it wins over the
// static tables below (matching backend requireCapability's own
// resolution order); the static tables remain the fallback for the brief
// window before /auth/me resolves, and for keys the matrix doesn't cover
// (departments.write, users.delete) which are always SUPER_ADMIN-only.
export const canNav = (role, navId, capabilities) => {
  if (!role) return false;
  const key = `nav.${navId}`;
  if (capabilities && Object.prototype.hasOwnProperty.call(capabilities, key)) {
    return !!capabilities[key];
  }
  return (NAV_ACCESS[navId] || []).includes(role);
};

export const can = (role, action, capabilities) => {
  if (!role) return false;
  if (capabilities && Object.prototype.hasOwnProperty.call(capabilities, action)) {
    return !!capabilities[action];
  }
  if (role === 'SUPER_ADMIN') return true;
  return (ACTIONS[action] || []).includes(role);
};

// ---------------------------------------------------------------------------
// Data-dependent task authorization — mirrors tasks.controller.js exactly,
// since "department supervisor" isn't a static role, it's
// departments.supervisor_user_id === current user. `departments` is the
// mapped department list (each with .supervisorUserId).
// ---------------------------------------------------------------------------

function isDepartmentSupervisor(user, departmentId, departments) {
  if (!user || !departmentId) return false;
  const dept = (departments || []).find((d) => d.id === departmentId);
  return !!dept && dept.supervisorUserId === user.id;
}

// Mirrors tasks.controller.js's resolveCapability(user, 'tasks.manageAny')
// call: prefer the live capabilities map (so an Access Matrix grant of
// tasks.manageAny to another role actually shows up here), falling back to
// the SUPER_ADMIN/OPERATOR default only before capabilities have loaded.
function hasManageAny(user, capabilities) {
  if (capabilities && Object.prototype.hasOwnProperty.call(capabilities, 'tasks.manageAny')) {
    return !!capabilities['tasks.manageAny'];
  }
  return user.role === 'SUPER_ADMIN' || user.role === 'OPERATOR';
}

// create/update (edit fields, reassign): creator, department supervisor,
// PROGRAM_MANAGER, or SUPER_ADMIN.
export function canEditTask(user, task, departments, capabilities) {
  if (!user || !task) return false;
  if (hasManageAny(user, capabilities)) return true;
  if (task.createdBy === user.id) return true;
  return isDepartmentSupervisor(user, task.departmentId, departments);
}

// status transitions: assignee, matching role (non-volunteer), department supervisor, or SUPER_ADMIN.
// Volunteers require personal assignment or creator-match — role-broadcast alone is too
// permissive for the least-trusted role. Kept in lockstep with tasks.controller.js updateStatus.
export function canUpdateTaskStatus(user, task, departments, capabilities) {
  if (!user || !task) return false;
  if (hasManageAny(user, capabilities)) return true;
  if (task.assignedTo === user.id) return true;
  if (task.createdBy === user.id) return true;
  // Role-broadcast match: valid for all roles except VOLUNTEER.
  if (user.role !== 'VOLUNTEER' && task.assignedRole === user.role) return true;
  return isDepartmentSupervisor(user, task.departmentId, departments);
}

// delete: creator, department supervisor, or SUPER_ADMIN.
export function canDeleteTask(user, task, departments, capabilities) {
  if (!user || !task) return false;
  if (hasManageAny(user, capabilities)) return true;
  if (task.createdBy === user.id) return true;
  return isDepartmentSupervisor(user, task.departmentId, departments);
}
