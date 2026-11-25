'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp } from '@/lib/theme';
import { can } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import {
  useRegistrations, useRegistrationCapacity,
  useCreateRegistration, useUpdateRegistration,
  useUpdateRegistrationStatus, useDeleteRegistration,
  useHackathonTeams, apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Textarea, Select, StatusPill,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import { Toolbar, SearchInput, FilterPill, SortSelect, Spacer } from '@/components/ui/Toolbar';
import { usePagination, Pagination } from '@/components/ui/Pagination';
import Drawer from '@/components/ui/Drawer';
import ExportButton from '@/components/ui/ExportButton';

function DeleteButton({ onConfirm }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <Button
      variant="danger"
      small
      onClick={(e) => {
        e.stopPropagation();
        if (confirming) { onConfirm(); setConfirming(false); }
        else { setConfirming(true); setTimeout(() => setConfirming(false), 3000); }
      }}
    >
      {confirming ? 'Confirm?' : 'Delete'}
    </Button>
  );
}

const STATUSES = ['PENDING', 'CONFIRMED', 'WAITLISTED', 'CANCELLED'];
const STATUS_LABEL = {
  PENDING: 'Pending', CONFIRMED: 'Confirmed',
  WAITLISTED: 'Waitlisted', CANCELLED: 'Cancelled',
};
const TYPES = ['SYMPOSIUM', 'HACKATHON', 'BOTH'];
const TYPE_LABEL = { SYMPOSIUM: 'Symposium', HACKATHON: 'Hackathon', BOTH: 'Both' };
const TSHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const EMPTY = {
  fullName: '', email: '', phone: '', affiliation: '',
  registrationType: 'SYMPOSIUM', teamId: '', dietaryNotes: '', tshirtSize: '', notes: '',
};

// Seated headcount vs physical capacity. Colour crosses to orange at 85% and
// danger at 100% — the point isn't "how full" but "do we still have room".
function CapacityMeter({ cap }) {
  if (!cap) return null;

  const noVenues = cap.utilization === null;
  const pct = noVenues ? 0 : Math.min(cap.utilization, 100);
  const over = !noVenues && cap.committed > cap.seatedCapacity;
  const tone = over ? C.danger : pct >= 85 ? C.orange : C.blue;

  const stats = [
    { label: 'Committed', value: cap.committed, tone: C.text },
    { label: 'Confirmed', value: cap.confirmed, tone: C.ok },
    { label: 'Pending', value: cap.pending, tone: C.sub },
    { label: 'Waitlisted', value: cap.waitlisted, tone: C.orange },
    { label: 'Hackathon', value: cap.hackathon, tone: C.blue },
  ];

  return (
    <Card style={{ padding: '16px 18px', marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.sub }}>Seated capacity</div>
          <div style={{ fontFamily: FONT, fontSize: 23, fontWeight: 600, letterSpacing: -0.5, marginTop: 4, color: tone }}>
            {cap.committed} / {noVenues ? '—' : cap.seatedCapacity}
          </div>
          <div style={{ fontFamily: FONT, fontSize: 11, color: over ? C.danger : C.faint, marginTop: 3 }}>
            {noVenues
              ? 'No physical venue capacity recorded yet'
              : over
                ? `Over by ${cap.committed - cap.seatedCapacity} — add a room or waitlist`
                : `${cap.remaining} seats remaining · ${pct}% full`}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 18 }}>
          {stats.map((s) => (
            <div key={s.label}>
              <div style={{ fontFamily: FONT, fontSize: 10.5, color: C.faint, letterSpacing: 0.3 }}>{s.label}</div>
              <div style={{ fontFamily: FONT, fontSize: 16, fontWeight: 600, color: s.tone, marginTop: 2 }}>{s.value}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: 14, height: 5, background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden' }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          style={{ height: '100%', background: tone, borderRadius: 3 }}
        />
      </div>
    </Card>
  );
}

export default function RegistrationsView({ embedded = false }) {
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const capabilities = useAuthStore((s) => s.capabilities);

  const registrations = useRegistrations();
  const capacity = useRegistrationCapacity();
  const teams = useHackathonTeams();

  const createReg = useCreateRegistration();
  const updateReg = useUpdateRegistration();
  const updateStatus = useUpdateRegistrationStatus();
  const deleteReg = useDeleteRegistration();

  const canWrite = can(role, 'registrations.write', capabilities);
  const canDelete = can(role, 'registrations.delete', capabilities);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [sort, setSort] = useState('recent');
  const [drawer, setDrawer] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');

  const rows = registrations.data || [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && r.registrationType !== typeFilter) return false;
      if (!q) return true;
      return [r.fullName, r.email, r.affiliation, r.teamName]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
    list = [...list];
    if (sort === 'name') list.sort((a, b) => a.fullName.localeCompare(b.fullName));
    else if (sort === 'affiliation') list.sort((a, b) => (a.affiliation || '').localeCompare(b.affiliation || ''));
    else list.sort((a, b) => new Date(b.registeredAt) - new Date(a.registeredAt));
    return list;
  }, [rows, query, statusFilter, typeFilter, sort]);

  const { page, setPage, pageCount, pageItems, total } = usePagination(filtered, 12);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const openCreate = () => { setForm(EMPTY); setError(''); setDrawer({ mode: 'create' }); };
  const openEdit = (r) => {
    setForm({
      fullName: r.fullName, email: r.email, phone: r.phone, affiliation: r.affiliation,
      registrationType: r.registrationType, teamId: r.teamId || '',
      dietaryNotes: r.dietaryNotes, tshirtSize: r.tshirtSize, notes: r.notes,
    });
    setError('');
    setDrawer({ mode: 'edit', id: r.id });
  };

  const submit = async () => {
    setError('');
    if (!form.fullName.trim()) return setError('Full name is required');
    if (!form.email.trim()) return setError('Email is required');
    // Mirrors the DB CHECK constraint — caught here so the user gets a field
    // message instead of a 400 round-trip.
    if (form.teamId && form.registrationType === 'SYMPOSIUM') {
      return setError('A hackathon team can only be assigned to a Hackathon or Both registration');
    }

    const body = {
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || null,
      affiliation: form.affiliation.trim() || null,
      registrationType: form.registrationType,
      teamId: form.teamId || null,
      dietaryNotes: form.dietaryNotes.trim() || null,
      tshirtSize: form.tshirtSize || null,
      notes: form.notes.trim() || null,
    };

    try {
      if (drawer.mode === 'create') await createReg.mutateAsync(body);
      else await updateReg.mutateAsync({ id: drawer.id, ...body });
      setDrawer(null);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const exportRows = filtered.map((r) => ({
    Name: r.fullName,
    Email: r.email,
    Phone: r.phone,
    Affiliation: r.affiliation,
    Type: TYPE_LABEL[r.registrationType],
    Status: STATUS_LABEL[r.status],
    Team: r.teamName || '',
    'T-shirt': r.tshirtSize,
    Dietary: r.dietaryNotes,
  }));

  const teamOptions = teams.data || [];

  return (
    <motion.div {...fadeUp}>
      {!embedded && (
        <PageHeader
          title="Registrations"
          sub={`${rows.length} registered · ${rows.filter((r) => r.registrationType !== 'SYMPOSIUM').length} in the hackathon`}
        />
      )}

      <CapacityMeter cap={capacity.data} />

      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="Search name, email, affiliation…" />
        <FilterPill active={statusFilter === 'ALL'} onClick={() => { setStatusFilter('ALL'); setPage(1); }} label="All" />
        {STATUSES.map((s) => (
          <FilterPill
            key={s}
            active={statusFilter === s}
            onClick={() => { setStatusFilter(s); setPage(1); }}
            label={STATUS_LABEL[s]}
          />
        ))}
        <Spacer />
        <Select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} width={140}>
          <option value="ALL">All types</option>
          {TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </Select>
        <SortSelect
          value={sort}
          onChange={setSort}
          options={[
            { value: 'recent', label: 'Most recent' },
            { value: 'name', label: 'Name (A–Z)' },
            { value: 'affiliation', label: 'Affiliation' },
          ]}
        />
        <ExportButton rows={exportRows} filename="registrations" />
        {canWrite ? <Button variant="primary" onClick={openCreate}>+ Register participant</Button> : null}
      </Toolbar>

      {registrations.isLoading ? (
        <Card style={{ padding: 24, fontFamily: FONT, fontSize: 12.5, color: C.faint }}>Loading roster…</Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={rows.length === 0 ? 'No registrations yet' : 'No matches'}
          sub={rows.length === 0 ? 'Register the first participant to start the roster.' : 'Try a different search or filter.'}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {pageItems.map((r) => (
            <Row key={r.id} onClick={canWrite ? () => openEdit(r) : undefined}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontFamily: FONT, fontSize: 13.5, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {r.fullName}
                  <span style={{ marginLeft: 8, fontSize: 10, letterSpacing: 0.4, color: C.faint, border: `1px solid ${C.border}`, borderRadius: 4, padding: '1px 5px' }}>
                    {TYPE_LABEL[r.registrationType]}
                  </span>
                </span>
                <span style={{ display: 'block', fontFamily: FONT, fontSize: 11, color: C.faint, marginTop: 2 }}>
                  {r.email}
                  {r.affiliation ? ` · ${r.affiliation}` : ''}
                  {r.teamName ? ` · ↳ ${r.teamName}` : ''}
                </span>
              </span>

              {r.tshirtSize ? (
                <span style={{ fontFamily: FONT, fontSize: 11, color: C.faint, flexShrink: 0 }}>{r.tshirtSize}</span>
              ) : null}

              {canWrite ? (
                <Select
                  value={r.status}
                  onChange={(e) => { e.stopPropagation(); updateStatus.mutate({ id: r.id, status: e.target.value }); }}
                  onClick={(e) => e.stopPropagation()}
                  width={126}
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </Select>
              ) : (
                <span style={{ width: 90, flexShrink: 0 }}><StatusPill value={r.status} /></span>
              )}

              {canDelete ? <DeleteButton onConfirm={() => deleteReg.mutate({ id: r.id })} /> : null}
            </Row>
          ))}
        </Card>
      )}

      <Pagination page={page} pageCount={pageCount} onChange={setPage} total={total} pageSize={12} />

      <Drawer
        open={!!drawer}
        onClose={() => setDrawer(null)}
        title={drawer?.mode === 'edit' ? 'Edit registration' : 'Register participant'}
        footer={
          <>
            <Button variant="subtle" onClick={() => setDrawer(null)}>Cancel</Button>
            <Button variant="primary" onClick={submit} disabled={createReg.isPending || updateReg.isPending}>
              {drawer?.mode === 'edit' ? 'Save' : 'Register'}
            </Button>
          </>
        }
      >
        <Field label="Full name" required>
          <Input value={form.fullName} onChange={set('fullName')} placeholder="Amine Ferchichi" />
        </Field>
        <Field label="Email" required>
          <Input type="email" value={form.email} onChange={set('email')} placeholder="amine@example.tn" />
        </Field>
        <Field label="Phone">
          <Input value={form.phone} onChange={set('phone')} placeholder="+216 xx xxx xxx" />
        </Field>
        <Field label="Affiliation">
          <Input value={form.affiliation} onChange={set('affiliation')} placeholder="Tech University / Acme Corp / independent" />
        </Field>
        <Field label="Registration type">
          <Select value={form.registrationType} onChange={set('registrationType')}>
            {TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </Select>
        </Field>
        {form.registrationType !== 'SYMPOSIUM' ? (
          <Field label="Hackathon team">
            <Select value={form.teamId} onChange={set('teamId')}>
              <option value="">— Unassigned —</option>
              {teamOptions.map((t) => (
                <option key={t.id} value={t.id} disabled={t.isFull && t.id !== form.teamId}>
                  {t.name} ({t.memberCount}/{t.maxMembers}){t.isFull ? ' — full' : ''}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label="T-shirt size">
          <Select value={form.tshirtSize} onChange={set('tshirtSize')}>
            <option value="">— Not given —</option>
            {TSHIRT_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </Field>
        <Field label="Dietary notes">
          <Input value={form.dietaryNotes} onChange={set('dietaryNotes')} placeholder="vegetarian, gluten-free…" />
        </Field>
        <Field label="Notes">
          <Textarea value={form.notes} onChange={set('notes')} rows={3} />
        </Field>
        {error ? (
          <div style={{ fontFamily: FONT, fontSize: 12, color: C.danger, marginTop: 4 }}>{error}</div>
        ) : null}
      </Drawer>
    </motion.div>
  );
}
