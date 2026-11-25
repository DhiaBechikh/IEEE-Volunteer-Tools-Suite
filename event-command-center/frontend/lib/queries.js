'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import {
  mapSpeaker, mapSessions, mapSponsorship, mapTask,
  mapTrack, mapVenue, mapSponsor, mapTier,
  mapDepartment, mapUser, mapExpenseCategory, mapExpense,
  mapMediaAsset, mapMediaMilestone, mapNotification,
  mapVendor, mapProcurementItem, mapSponsorLead, mapComplianceDeadline, mapActivity,
  mapRegistration, mapHackathonTeam, mapCapacity,
} from '@/lib/mappers';
import { useUiStore } from '@/stores/uiStore';
import { useAuthStore } from '@/stores/authStore';
import { NON_VOLUNTEER_ROLES } from '@/lib/rbac';

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

const useAuthed = () => !!useAuthStore((s) => s.token);
// Financial Ledger reads mirror the backend's authorize(...NON_VOLUNTEER_ROLES)
// gate — a volunteer's token would just 403, but not firing the request at
// all avoids the console noise and matches "strictly locked out".
const useFinanceAuthed = () => {
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.user?.role);
  return !!token && NON_VOLUNTEER_ROLES.includes(role);
};

// Mirrors procurement.routes.js authorize('SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS', 'TREASURER').
const useProcurementAuthed = () => {
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.user?.role);
  return !!token && ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS', 'TREASURER'].includes(role);
};

// Mirrors leads.routes.js authorize('SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER').
const useLeadsAuthed = () => {
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.user?.role);
  return !!token && ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER'].includes(role);
};

// Mirrors compliance.routes.js authorize('SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER').
const useComplianceAuthed = () => {
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.user?.role);
  return !!token && ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER'].includes(role);
};

// Mirrors registrations.routes.js canRead — volunteers included, since they
// staff the registration desks.
const useRegistrationsAuthed = () => {
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.user?.role);
  return !!token && ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS', 'VOLUNTEER'].includes(role);
};

export function useSpeakers() {
  const enabled = useAuthed();
  return useQuery({ queryKey: ['speakers'], enabled, queryFn: async () => (await apiFetch('/speakers')).map(mapSpeaker) });
}

export function useSessions() {
  const enabled = useAuthed();
  return useQuery({ queryKey: ['sessions'], enabled, queryFn: async () => mapSessions(await apiFetch('/sessions')) });
}

export function useSponsorships() {
  const enabled = useFinanceAuthed();
  return useQuery({ queryKey: ['sponsorships'], enabled, queryFn: async () => (await apiFetch('/sponsorships')).map(mapSponsorship) });
}

// Deliberately unparameterized: a single ['tasks'] cache entry keeps the
// optimistic setQueryData(['tasks'], ...) calls in the mutations below
// correct. Search/filter/sort/department-grouping all happen client-side in
// TasksView against this one list — the "unscoped or scoped-to-me" split is
// still enforced server-side (see tasks.controller.js `list`).
export function useTasks() {
  const enabled = useAuthed();
  return useQuery({ queryKey: ['tasks'], enabled, queryFn: async () => (await apiFetch('/tasks')).map(mapTask) });
}

export function useTracks() {
  const enabled = useAuthed();
  return useQuery({ queryKey: ['tracks'], enabled, staleTime: 300_000, queryFn: async () => (await apiFetch('/tracks')).map(mapTrack) });
}

export function useVenues() {
  const enabled = useAuthed();
  return useQuery({ queryKey: ['venues'], enabled, queryFn: async () => (await apiFetch('/venues')).map(mapVenue) });
}

export function useVenueSessions(venueId) {
  const enabled = useAuthed() && !!venueId;
  return useQuery({
    queryKey: ['venueSessions', venueId],
    enabled,
    queryFn: async () => apiFetch(`/venues/${venueId}/sessions`),
  });
}

export function useSponsors() {
  const enabled = useFinanceAuthed();
  return useQuery({ queryKey: ['sponsors'], enabled, staleTime: 60_000, queryFn: async () => (await apiFetch('/sponsors')).map(mapSponsor) });
}

export function useTiers() {
  const enabled = useFinanceAuthed();
  return useQuery({ queryKey: ['tiers'], enabled, staleTime: 300_000, queryFn: async () => (await apiFetch('/sponsorship-tiers')).map(mapTier) });
}

export function useDepartments() {
  const enabled = useAuthed();
  return useQuery({ queryKey: ['departments'], enabled, staleTime: 60_000, queryFn: async () => (await apiFetch('/departments')).map(mapDepartment) });
}

// SUPER_ADMIN-only on the backend (users.routes.js) — used for the
// department-supervisor picker, which only SUPER_ADMIN can reach anyway.
export function useUsers() {
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.user?.role);
  return useQuery({
    queryKey: ['users'],
    enabled: !!token && role === 'SUPER_ADMIN',
    queryFn: async () => (await apiFetch('/users')).map(mapUser),
  });
}

export function useAccessMatrix() {
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.user?.role);
  return useQuery({
    queryKey: ['accessMatrix'],
    enabled: !!token && role === 'SUPER_ADMIN',
    queryFn: async () => apiFetch('/access'),
  });
}

export function useExpenseCategories() {
  const enabled = useFinanceAuthed();
  return useQuery({ queryKey: ['expenseCategories'], enabled, staleTime: 300_000, queryFn: async () => (await apiFetch('/finance/expense-categories')).map(mapExpenseCategory) });
}

export function useExpenses() {
  const enabled = useFinanceAuthed();
  return useQuery({ queryKey: ['expenses'], enabled, queryFn: async () => (await apiFetch('/finance/expenses')).map(mapExpense) });
}

export function useFinanceSummary() {
  const enabled = useFinanceAuthed();
  return useQuery({ queryKey: ['financeSummary'], enabled, queryFn: async () => (await apiFetch('/finance/summary')).ledgers });
}

export function useMediaAssets() {
  const enabled = useAuthed();
  return useQuery({ queryKey: ['mediaAssets'], enabled, queryFn: async () => (await apiFetch('/media/assets')).map(mapMediaAsset) });
}

export function useMediaMilestones() {
  const enabled = useAuthed();
  return useQuery({ queryKey: ['mediaMilestones'], enabled, queryFn: async () => (await apiFetch('/media/milestones')).map(mapMediaMilestone) });
}

export function useVendors() {
  const enabled = useProcurementAuthed();
  return useQuery({ queryKey: ['vendors'], enabled, staleTime: 60_000, queryFn: async () => (await apiFetch('/procurement/vendors')).map(mapVendor) });
}

export function useProcurementItems() {
  const enabled = useProcurementAuthed();
  return useQuery({ queryKey: ['procurementItems'], enabled, queryFn: async () => (await apiFetch('/procurement')).map(mapProcurementItem) });
}

export function useSponsorLeads() {
  const enabled = useLeadsAuthed();
  return useQuery({ queryKey: ['sponsorLeads'], enabled, queryFn: async () => (await apiFetch('/leads')).map(mapSponsorLead) });
}

export function useComplianceDeadlines() {
  const enabled = useComplianceAuthed();
  return useQuery({ queryKey: ['complianceDeadlines'], enabled, queryFn: async () => (await apiFetch('/compliance')).map(mapComplianceDeadline) });
}

// Cross-module timeline. Open to every authenticated role — the backend
// filters rows down to the modules the viewer's nav.* capabilities allow, so
// there's no role gate to mirror here. Polled like notifications since a
// cascade fired by someone else should surface without a manual refresh.
export function useActivity(limit = 40) {
  const enabled = useAuthed();
  return useQuery({
    queryKey: ['activity', limit],
    enabled,
    queryFn: async () => (await apiFetch(`/activity?limit=${limit}`)).map(mapActivity),
    refetchInterval: 60_000,
  });
}

// Visible to the requesting user (direct + role-targeted). Poll every 60 s
// as a fallback — Realtime keeps this fresher in practice.
export function useNotifications() {
  const enabled = useAuthed();
  return useQuery({
    queryKey: ['notifications'],
    enabled,
    queryFn: async () => (await apiFetch('/notifications')).map(mapNotification),
    refetchInterval: 60_000,
  });
}

// ---------------------------------------------------------------------------
// Mutation factory — optimistic where a cache shape allows it, always
// rolling back on error and surfacing the API's message as a toast.
// apiErrorMessage() folds the URL-validator's per-field details into
// something a form can show.
// ---------------------------------------------------------------------------

export function apiErrorMessage(err) {
  if (err?.details?.length) {
    return err.details.map((d) => `${d.field}: ${d.reason === 'unreachable' ? 'URL is not reachable' : 'malformed URL'}`).join(' · ');
  }
  return err?.message || 'Request failed';
}

function useInvalidatingMutation({ mutationFn, keys, successToast, optimistic }) {
  const qc = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);
  return useMutation({
    mutationFn,
    onMutate: async (vars) => {
      if (!optimistic) return undefined;
      const snapshots = {};
      for (const key of keys) {
        await qc.cancelQueries({ queryKey: [key] });
        snapshots[key] = qc.getQueryData([key]);
      }
      optimistic(qc, vars);
      return { snapshots };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.snapshots) for (const [key, data] of Object.entries(ctx.snapshots)) qc.setQueryData([key], data);
      pushToast({ title: 'ERROR', message: apiErrorMessage(err), kind: 'error' });
    },
    onSuccess: (result, vars) => {
      if (successToast) {
        const t = typeof successToast === 'function' ? successToast(result, vars) : successToast;
        if (t) pushToast({ kind: 'success', ...t });
      }
    },
    onSettled: () => keys.forEach((key) => qc.invalidateQueries({ queryKey: [key] })),
  });
}

// ---------------------------------------------------------------------------
// Speakers
// ---------------------------------------------------------------------------

export function useCreateSpeaker() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/speakers', { method: 'POST', body }),
    keys: ['speakers'],
    successToast: (r) => ({ title: 'SPEAKER ADDED', message: r.full_name }),
  });
}

export function useUpdateSpeaker() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/speakers/${id}`, { method: 'PATCH', body }),
    keys: ['speakers', 'sessions'],
    optimistic: (qc, { id, ...body }) =>
      qc.setQueryData(['speakers'], (list) =>
        list?.map((s) => (s.id === id ? { ...s, name: body.fullName ?? s.name, organization: body.organization ?? s.organization, jobTitle: body.jobTitle ?? s.jobTitle } : s))
      ),
    successToast: { title: 'SPEAKER UPDATED', message: 'Changes saved' },
  });
}

// Status transition — CONFIRMED fires the backend Program->Logistics cascade.
export function useUpdateSpeakerStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => apiFetch(`/speakers/${id}/status`, { method: 'PATCH', body: { status } }),
    keys: ['speakers', 'tasks'],
    optimistic: (qc, { id, status }) =>
      qc.setQueryData(['speakers'], (list) => list?.map((s) => (s.id === id ? { ...s, status } : s))),
    successToast: (r) =>
      r?.generatedTask
        ? { title: 'CASCADE FIRED', message: `Logistics task created: ${r.generatedTask.title}` }
        : { title: 'STATUS UPDATED', message: r?.speaker?.status || '' },
  });
}

export function useDeleteSpeaker() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/speakers/${id}`, { method: 'DELETE' }),
    keys: ['speakers', 'sessions', 'tasks'],
    optimistic: (qc, { id }) => qc.setQueryData(['speakers'], (list) => list?.filter((s) => s.id !== id)),
    successToast: { title: 'SPEAKER REMOVED', message: 'Their sessions remain, unassigned' },
  });
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export function useCreateSession() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/sessions', { method: 'POST', body }),
    keys: ['sessions'],
    successToast: (r) => ({ title: 'SESSION SCHEDULED', message: r.title }),
  });
}

export function useUpdateSession() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/sessions/${id}`, { method: 'PATCH', body }),
    keys: ['sessions'],
    successToast: { title: 'SESSION UPDATED', message: 'Changes saved' },
  });
}

export function useDeleteSession() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/sessions/${id}`, { method: 'DELETE' }),
    keys: ['sessions', 'tasks'],
    optimistic: (qc, { id }) =>
      qc.setQueryData(['sessions'], (data) => (data ? { ...data, sessions: data.sessions.filter((s) => s.id !== id) } : data)),
    successToast: { title: 'SESSION REMOVED', message: '' },
  });
}

// ---------------------------------------------------------------------------
// Venues
// ---------------------------------------------------------------------------

export function useCreateVenue() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/venues', { method: 'POST', body }),
    keys: ['venues'],
    successToast: (r) => ({ title: 'VENUE ADDED', message: r.name }),
  });
}

export function useUpdateVenue() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/venues/${id}`, { method: 'PATCH', body }),
    keys: ['venues', 'sessions'],
    successToast: { title: 'VENUE UPDATED', message: 'Changes saved' },
  });
}

export function useDeleteVenue() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/venues/${id}`, { method: 'DELETE' }),
    keys: ['venues', 'sessions'],
    optimistic: (qc, { id }) => qc.setQueryData(['venues'], (list) => list?.filter((v) => v.id !== id)),
    successToast: { title: 'VENUE REMOVED', message: '' },
  });
}

// ---------------------------------------------------------------------------
// Funding (sponsors + sponsorships)
// ---------------------------------------------------------------------------

export function useCreateSponsor() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/sponsors', { method: 'POST', body }),
    keys: ['sponsors'],
  });
}

export function useCreateSponsorship() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/sponsorships', { method: 'POST', body }),
    keys: ['sponsorships'],
    successToast: { title: 'PIPELINE ENTRY ADDED', message: 'Sponsorship created' },
  });
}

export function useUpdateSponsorship() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/sponsorships/${id}`, { method: 'PATCH', body }),
    keys: ['sponsorships'],
    successToast: { title: 'SPONSORSHIP UPDATED', message: 'Changes saved' },
  });
}

// Status transition — APPROVED fires the backend Finance->Media cascade.
export function useUpdateSponsorshipStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => apiFetch(`/sponsorships/${id}/status`, { method: 'PATCH', body: { status } }),
    keys: ['sponsorships', 'tasks'],
    optimistic: (qc, { id, status }) =>
      qc.setQueryData(['sponsorships'], (list) => list?.map((s) => (s.id === id ? { ...s, status } : s))),
    successToast: (r) =>
      r?.generatedTask
        ? { title: 'CASCADE FIRED', message: `Media task created: ${r.generatedTask.title}` }
        : { title: 'STAGE UPDATED', message: r?.sponsorship?.status || '' },
  });
}

export function useDeleteSponsorship() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/sponsorships/${id}`, { method: 'DELETE' }),
    keys: ['sponsorships', 'tasks'],
    optimistic: (qc, { id }) => qc.setQueryData(['sponsorships'], (list) => list?.filter((s) => s.id !== id)),
    successToast: { title: 'PIPELINE ENTRY REMOVED', message: '' },
  });
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export function useCreateTask() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/tasks', { method: 'POST', body }),
    keys: ['tasks'],
    successToast: (r) => ({ title: 'TASK FILED', message: r.title }),
  });
}

export function useUpdateTask() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/tasks/${id}`, { method: 'PATCH', body }),
    keys: ['tasks'],
    successToast: { title: 'TASK UPDATED', message: 'Changes saved' },
  });
}

export function useToggleTask() {
  return useInvalidatingMutation({
    mutationFn: ({ id, done }) => apiFetch(`/tasks/${id}/status`, { method: 'PATCH', body: { status: done ? 'COMPLETED' : 'PENDING' } }),
    keys: ['tasks'],
    optimistic: (qc, { id, done }) =>
      qc.setQueryData(['tasks'], (list) =>
        list?.map((t) => (t.id === id ? { ...t, done, status: done ? 'COMPLETED' : 'PENDING' } : t))
      ),
  });
}

export function useUpdateTaskStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => apiFetch(`/tasks/${id}/status`, { method: 'PATCH', body: { status } }),
    keys: ['tasks'],
    optimistic: (qc, { id, status }) =>
      qc.setQueryData(['tasks'], (list) =>
        list?.map((t) => (t.id === id ? { ...t, status, done: status === 'COMPLETED' } : t))
      ),
  });
}

export function useDeleteTask() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/tasks/${id}`, { method: 'DELETE' }),
    keys: ['tasks'],
    optimistic: (qc, { id }) => qc.setQueryData(['tasks'], (list) => list?.filter((t) => t.id !== id)),
    successToast: { title: 'TASK REMOVED', message: '' },
  });
}

// ---------------------------------------------------------------------------
// User Management (SUPER_ADMIN only — mirrors users.routes.js authorize guard)
// ---------------------------------------------------------------------------

export function useCreateUser() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/users', { method: 'POST', body }),
    keys: ['users'],
    successToast: (r) => ({ title: 'ACCOUNT CREATED', message: r.email }),
  });
}

export function useUpdateUser() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/users/${id}`, { method: 'PATCH', body }),
    keys: ['users', 'departments', 'tasks'],
    successToast: { title: 'USER UPDATED', message: 'Changes saved' },
  });
}

export function useResetUserPassword() {
  return useInvalidatingMutation({
    mutationFn: ({ id, password }) => apiFetch(`/users/${id}/password`, { method: 'PATCH', body: { password } }),
    keys: ['users'],
    successToast: { title: 'PASSWORD RESET', message: 'New password saved' },
  });
}

export function useDeleteUser() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/users/${id}`, { method: 'DELETE' }),
    keys: ['users', 'departments', 'tasks'],
    optimistic: (qc, { id }) => qc.setQueryData(['users'], (list) => list?.filter((u) => u.id !== id)),
    successToast: { title: 'USER REMOVED', message: '' },
  });
}

export function useUpdateRoleCapability() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/access/role', { method: 'PATCH', body }),
    keys: ['accessMatrix'],
    successToast: { title: 'CAPABILITY UPDATED', message: 'Role capability modified' },
  });
}

export function useUpdateUserCapability() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/access/user', { method: 'PATCH', body }),
    keys: ['accessMatrix'],
    successToast: { title: 'OVERRIDE SAVED', message: 'User capability override updated' },
  });
}

// ---------------------------------------------------------------------------
// Departments
// ---------------------------------------------------------------------------

export function useCreateDepartment() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/departments', { method: 'POST', body }),
    keys: ['departments'],
    successToast: (r) => ({ title: 'DEPARTMENT CREATED', message: r.name }),
  });
}

export function useUpdateDepartment() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/departments/${id}`, { method: 'PATCH', body }),
    keys: ['departments', 'users', 'tasks'],
    successToast: { title: 'DEPARTMENT UPDATED', message: 'Changes saved' },
  });
}

export function useDeleteDepartment() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/departments/${id}`, { method: 'DELETE' }),
    keys: ['departments', 'users', 'tasks'],
    optimistic: (qc, { id }) => qc.setQueryData(['departments'], (list) => list?.filter((d) => d.id !== id)),
    successToast: { title: 'DEPARTMENT REMOVED', message: '' },
  });
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export function useMarkNotificationRead() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    keys: ['notifications'],
    optimistic: (qc, { id }) =>
      qc.setQueryData(['notifications'], (list) =>
        list?.map((n) => (n.id === id ? { ...n, status: 'READ' } : n))
      ),
  });
}

export function useMarkAllNotificationsRead() {
  return useInvalidatingMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'PATCH' }),
    keys: ['notifications'],
    optimistic: (qc) =>
      qc.setQueryData(['notifications'], (list) =>
        list?.map((n) => ({ ...n, status: 'READ' }))
      ),
    successToast: { title: 'INBOX CLEARED', message: 'All notifications marked read' },
  });
}

// ---------------------------------------------------------------------------
// Financial Ledger — expenses (income side is the sponsorships hooks above)
// ---------------------------------------------------------------------------

export function useCreateExpenseCategory() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/finance/expense-categories', { method: 'POST', body }),
    keys: ['expenseCategories'],
  });
}

export function useDeleteExpenseCategory() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/finance/expense-categories/${id}`, { method: 'DELETE' }),
    keys: ['expenseCategories', 'expenses'],
  });
}

export function useCreateExpense() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/finance/expenses', { method: 'POST', body }),
    keys: ['expenses', 'financeSummary'],
    successToast: (r) => ({ title: 'EXPENSE LOGGED', message: r.title }),
  });
}

export function useUpdateExpense() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/finance/expenses/${id}`, { method: 'PATCH', body }),
    keys: ['expenses', 'financeSummary'],
    successToast: { title: 'EXPENSE UPDATED', message: 'Changes saved' },
  });
}

export function useUpdateExpenseStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => apiFetch(`/finance/expenses/${id}/status`, { method: 'PATCH', body: { status } }),
    keys: ['expenses', 'financeSummary'],
    optimistic: (qc, { id, status }) =>
      qc.setQueryData(['expenses'], (list) => list?.map((e) => (e.id === id ? { ...e, status } : e))),
  });
}

export function useDeleteExpense() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/finance/expenses/${id}`, { method: 'DELETE' }),
    keys: ['expenses', 'financeSummary'],
    optimistic: (qc, { id }) => qc.setQueryData(['expenses'], (list) => list?.filter((e) => e.id !== id)),
    successToast: { title: 'EXPENSE REMOVED', message: '' },
  });
}

// ---------------------------------------------------------------------------
// Media & PR Campaign Matrix
// ---------------------------------------------------------------------------

export function useCreateMediaAsset() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/media/assets', { method: 'POST', body }),
    keys: ['mediaAssets'],
    successToast: (r) => ({ title: 'ASSET ADDED', message: r.name }),
  });
}

export function useUpdateMediaAsset() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/media/assets/${id}`, { method: 'PATCH', body }),
    keys: ['mediaAssets'],
    successToast: { title: 'ASSET UPDATED', message: 'Changes saved' },
  });
}

export function useUpdateMediaAssetStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => apiFetch(`/media/assets/${id}/status`, { method: 'PATCH', body: { status } }),
    keys: ['mediaAssets'],
    optimistic: (qc, { id, status }) =>
      qc.setQueryData(['mediaAssets'], (list) => list?.map((a) => (a.id === id ? { ...a, status } : a))),
  });
}

export function useDeleteMediaAsset() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/media/assets/${id}`, { method: 'DELETE' }),
    keys: ['mediaAssets'],
    optimistic: (qc, { id }) => qc.setQueryData(['mediaAssets'], (list) => list?.filter((a) => a.id !== id)),
    successToast: { title: 'ASSET REMOVED', message: '' },
  });
}

export function useCreateMediaMilestone() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/media/milestones', { method: 'POST', body }),
    keys: ['mediaMilestones'],
    successToast: (r) => ({ title: 'MILESTONE ADDED', message: r.title }),
  });
}

export function useUpdateMediaMilestone() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/media/milestones/${id}`, { method: 'PATCH', body }),
    keys: ['mediaMilestones'],
    successToast: { title: 'MILESTONE UPDATED', message: 'Changes saved' },
  });
}

export function useUpdateMediaMilestoneStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => apiFetch(`/media/milestones/${id}/status`, { method: 'PATCH', body: { status } }),
    keys: ['mediaMilestones'],
    optimistic: (qc, { id, status }) =>
      qc.setQueryData(['mediaMilestones'], (list) => list?.map((m) => (m.id === id ? { ...m, status } : m))),
  });
}

export function useDeleteMediaMilestone() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/media/milestones/${id}`, { method: 'DELETE' }),
    keys: ['mediaMilestones'],
    optimistic: (qc, { id }) => qc.setQueryData(['mediaMilestones'], (list) => list?.filter((m) => m.id !== id)),
    successToast: { title: 'MILESTONE REMOVED', message: '' },
  });
}

// ---------------------------------------------------------------------------
// Procurement Pipeline
// ---------------------------------------------------------------------------

export function useCreateVendor() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/procurement/vendors', { method: 'POST', body }),
    keys: ['vendors'],
    successToast: (r) => ({ title: 'VENDOR ADDED', message: r.name }),
  });
}

export function useUpdateVendor() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/procurement/vendors/${id}`, { method: 'PATCH', body }),
    keys: ['vendors'],
    successToast: { title: 'VENDOR UPDATED', message: 'Changes saved' },
  });
}

export function useDeleteVendor() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/procurement/vendors/${id}`, { method: 'DELETE' }),
    keys: ['vendors'],
    optimistic: (qc, { id }) => qc.setQueryData(['vendors'], (list) => list?.filter((v) => v.id !== id)),
    successToast: { title: 'VENDOR REMOVED', message: '' },
  });
}

export function useCreateProcurementItem() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/procurement', { method: 'POST', body }),
    keys: ['procurementItems'],
    successToast: (r) => ({ title: 'QUOTE REQUEST FILED', message: r.title }),
  });
}

export function useUpdateProcurementItem() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/procurement/${id}`, { method: 'PATCH', body }),
    keys: ['procurementItems'],
    successToast: { title: 'PROCUREMENT ITEM UPDATED', message: 'Changes saved' },
  });
}

export function useUpdateProcurementStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => apiFetch(`/procurement/${id}/status`, { method: 'PATCH', body: { status } }),
    // A status transition can fire a cascade task (mirrors useUpdateSpeakerStatus/
    // useUpdateSponsorshipStatus, which already invalidate 'tasks' for the same reason).
    keys: ['procurementItems', 'tasks'],
    optimistic: (qc, { id, status }) =>
      qc.setQueryData(['procurementItems'], (list) => list?.map((p) => (p.id === id ? { ...p, status } : p))),
  });
}

export function useConvertProcurementToExpense() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/procurement/${id}/convert-to-expense`, { method: 'POST' }),
    keys: ['procurementItems', 'expenses', 'financeSummary'],
    successToast: (r) => ({ title: 'BOOKED TO LEDGER', message: `${r.expense.title} — ${r.expense.amount} ${r.expense.currency}` }),
  });
}

export function useDeleteProcurementItem() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/procurement/${id}`, { method: 'DELETE' }),
    keys: ['procurementItems'],
    optimistic: (qc, { id }) => qc.setQueryData(['procurementItems'], (list) => list?.filter((p) => p.id !== id)),
    successToast: { title: 'PROCUREMENT ITEM REMOVED', message: '' },
  });
}

// ---------------------------------------------------------------------------
// Sponsor Prospecting CRM
// ---------------------------------------------------------------------------

export function useCreateSponsorLead() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/leads', { method: 'POST', body }),
    keys: ['sponsorLeads'],
    successToast: (r) => ({ title: 'LEAD ADDED', message: r.organization_name }),
  });
}

export function useUpdateSponsorLead() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/leads/${id}`, { method: 'PATCH', body }),
    keys: ['sponsorLeads'],
    successToast: { title: 'LEAD UPDATED', message: 'Changes saved' },
  });
}

export function useUpdateSponsorLeadStage() {
  return useInvalidatingMutation({
    mutationFn: ({ id, stage }) => apiFetch(`/leads/${id}/stage`, { method: 'PATCH', body: { stage } }),
    // Reaching SIGNED/VERBAL_COMMIT fires a cascade task/notification — see
    // leads.service.js transitionStage.
    keys: ['sponsorLeads', 'tasks'],
    optimistic: (qc, { id, stage }) =>
      qc.setQueryData(['sponsorLeads'], (list) => list?.map((l) => (l.id === id ? { ...l, stage } : l))),
  });
}

export function useConvertLeadToSponsor() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/leads/${id}/convert-to-sponsor`, { method: 'POST' }),
    // Conversion always spawns a task — either the MEDIA logo cascade or the
    // TREASURER "set the amount" fallback (leads.service.js convertToSponsor).
    keys: ['sponsorLeads', 'sponsors', 'sponsorships', 'tasks'],
    successToast: (r) => ({ title: 'SPONSOR SIGNED', message: r.sponsor.company_name }),
  });
}

export function useDeleteSponsorLead() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/leads/${id}`, { method: 'DELETE' }),
    keys: ['sponsorLeads'],
    optimistic: (qc, { id }) => qc.setQueryData(['sponsorLeads'], (list) => list?.filter((l) => l.id !== id)),
    successToast: { title: 'LEAD REMOVED', message: '' },
  });
}

// ---------------------------------------------------------------------------
// Risk & Compliance Tracker
// ---------------------------------------------------------------------------

export function useCreateComplianceDeadline() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/compliance', { method: 'POST', body }),
    keys: ['complianceDeadlines'],
    successToast: (r) => ({ title: 'DEADLINE TRACKED', message: r.title }),
  });
}

export function useUpdateComplianceDeadline() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/compliance/${id}`, { method: 'PATCH', body }),
    keys: ['complianceDeadlines'],
    successToast: { title: 'DEADLINE UPDATED', message: 'Changes saved' },
  });
}

export function useUpdateComplianceStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => apiFetch(`/compliance/${id}/status`, { method: 'PATCH', body: { status } }),
    // AT_RISK/MISSED escalation spawns a CRITICAL task (compliance.service.js).
    keys: ['complianceDeadlines', 'tasks'],
    optimistic: (qc, { id, status }) =>
      qc.setQueryData(['complianceDeadlines'], (list) => list?.map((c) => (c.id === id ? { ...c, status } : c))),
  });
}

export function useDeleteComplianceDeadline() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/compliance/${id}`, { method: 'DELETE' }),
    keys: ['complianceDeadlines'],
    optimistic: (qc, { id }) => qc.setQueryData(['complianceDeadlines'], (list) => list?.filter((c) => c.id !== id)),
    successToast: { title: 'DEADLINE REMOVED', message: '' },
  });
}

// ---------------------------------------------------------------------------
// Registrations & hackathon teams
// ---------------------------------------------------------------------------

export function useRegistrations() {
  const enabled = useRegistrationsAuthed();
  return useQuery({
    queryKey: ['registrations'],
    enabled,
    queryFn: async () => (await apiFetch('/registrations')).map(mapRegistration),
  });
}

export function useHackathonTeams() {
  const enabled = useRegistrationsAuthed();
  return useQuery({
    queryKey: ['hackathonTeams'],
    enabled,
    queryFn: async () => (await apiFetch('/registrations/teams')).map(mapHackathonTeam),
  });
}

// Headcount vs seated venue capacity. Derived server-side from venues +
// registrations, so it can't drift from either list.
export function useRegistrationCapacity() {
  const enabled = useRegistrationsAuthed();
  return useQuery({
    queryKey: ['registrationCapacity'],
    enabled,
    queryFn: async () => mapCapacity(await apiFetch('/registrations/capacity')),
  });
}

// Every registration write invalidates capacity too — the meter is derived
// from the roster, so a stale meter after an edit would be actively
// misleading about whether there's room left. 'tasks' too: crossing venue
// capacity spawns an escalation task (registrations.service.js).
const REG_KEYS = ['registrations', 'registrationCapacity', 'hackathonTeams', 'tasks'];

export function useCreateRegistration() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/registrations', { method: 'POST', body }),
    keys: REG_KEYS,
    successToast: (r) => ({ title: 'REGISTERED', message: r.registration?.fullName || r.registration?.full_name || '' }),
  });
}

export function useUpdateRegistration() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/registrations/${id}`, { method: 'PATCH', body }),
    keys: REG_KEYS,
    successToast: { title: 'REGISTRATION UPDATED', message: '' },
  });
}

export function useUpdateRegistrationStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => apiFetch(`/registrations/${id}/status`, { method: 'PATCH', body: { status } }),
    keys: REG_KEYS,
    optimistic: (qc, { id, status }) =>
      qc.setQueryData(['registrations'], (list) => list?.map((r) => (r.id === id ? { ...r, status } : r))),
  });
}

export function useDeleteRegistration() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/registrations/${id}`, { method: 'DELETE' }),
    keys: REG_KEYS,
    optimistic: (qc, { id }) => qc.setQueryData(['registrations'], (list) => list?.filter((r) => r.id !== id)),
    successToast: { title: 'REGISTRATION REMOVED', message: '' },
  });
}

export function useCreateHackathonTeam() {
  return useInvalidatingMutation({
    mutationFn: (body) => apiFetch('/registrations/teams', { method: 'POST', body }),
    keys: REG_KEYS,
    successToast: (t) => ({ title: 'TEAM CREATED', message: t.name }),
  });
}

export function useUpdateHackathonTeam() {
  return useInvalidatingMutation({
    mutationFn: ({ id, ...body }) => apiFetch(`/registrations/teams/${id}`, { method: 'PATCH', body }),
    keys: REG_KEYS,
    successToast: { title: 'TEAM UPDATED', message: '' },
  });
}

export function useDeleteHackathonTeam() {
  return useInvalidatingMutation({
    mutationFn: ({ id }) => apiFetch(`/registrations/teams/${id}`, { method: 'DELETE' }),
    keys: REG_KEYS,
    optimistic: (qc, { id }) => qc.setQueryData(['hackathonTeams'], (list) => list?.filter((t) => t.id !== id)),
    successToast: { title: 'TEAM REMOVED', message: '' },
  });
}
