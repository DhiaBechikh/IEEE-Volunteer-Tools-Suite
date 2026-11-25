'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp } from '@/lib/theme';
import { can } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import {
  useHackathonTeams, useRegistrations, useTracks,
  useCreateHackathonTeam, useUpdateHackathonTeam, useDeleteHackathonTeam,
  apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Textarea, Select, StatusPill,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import { Toolbar, SearchInput, FilterPill, Spacer } from '@/components/ui/Toolbar';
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

const STATUSES = ['FORMING', 'COMPLETE', 'WITHDRAWN'];
const STATUS_LABEL = { FORMING: 'Forming', COMPLETE: 'Complete', WITHDRAWN: 'Withdrawn' };

const EMPTY = { name: '', projectIdea: '', trackId: '', maxMembers: '4', notes: '' };

export default function HackathonTeamsView({ embedded = false }) {
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const capabilities = useAuthStore((s) => s.capabilities);

  const teams = useHackathonTeams();
  const registrations = useRegistrations();
  const tracks = useTracks();

  const createTeam = useCreateHackathonTeam();
  const updateTeam = useUpdateHackathonTeam();
  const deleteTeam = useDeleteHackathonTeam();

  const canWrite = can(role, 'registrations.write', capabilities);
  const canDelete = can(role, 'registrations.delete', capabilities);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [drawer, setDrawer] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(null);

  const rows = teams.data || [];

  // Roster grouped by team, so expanding a team shows who's on it without a
  // per-team request.
  const membersByTeam = useMemo(() => {
    const map = new Map();
    (registrations.data || []).forEach((r) => {
      if (!r.teamId || r.status === 'CANCELLED') return;
      if (!map.has(r.teamId)) map.set(r.teamId, []);
      map.get(r.teamId).push(r);
    });
    return map;
  }, [registrations.data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return [t.name, t.projectIdea, t.trackName].filter(Boolean).some((v) => v.toLowerCase().includes(q));
    });
  }, [rows, query, statusFilter]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const openCreate = () => { setForm(EMPTY); setError(''); setDrawer({ mode: 'create' }); };
  const openEdit = (t) => {
    setForm({
      name: t.name, projectIdea: t.projectIdea, trackId: t.trackId || '',
      maxMembers: String(t.maxMembers), notes: t.notes,
    });
    setError('');
    setDrawer({ mode: 'edit', id: t.id, status: t.status });
  };

  const submit = async () => {
    setError('');
    if (!form.name.trim()) return setError('Team name is required');
    const max = Number(form.maxMembers);
    if (!Number.isInteger(max) || max < 1) return setError('Max members must be a whole number of at least 1');

    const body = {
      name: form.name.trim(),
      projectIdea: form.projectIdea.trim() || null,
      trackId: form.trackId || null,
      maxMembers: max,
      notes: form.notes.trim() || null,
    };

    try {
      if (drawer.mode === 'create') await createTeam.mutateAsync(body);
      else await updateTeam.mutateAsync({ id: drawer.id, ...body });
      setDrawer(null);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const exportRows = filtered.map((t) => ({
    Team: t.name,
    Status: STATUS_LABEL[t.status],
    Members: `${t.memberCount}/${t.maxMembers}`,
    Track: t.trackName || '',
    Project: t.projectIdea,
  }));

  return (
    <motion.div {...fadeUp}>
      {!embedded && (
        <PageHeader
          title="Hackathon Teams"
          sub={`${rows.length} teams · ${rows.filter((t) => t.isFull).length} at full roster`}
        />
      )}

      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="Search team, project, track…" />
        <FilterPill active={statusFilter === 'ALL'} onClick={() => setStatusFilter('ALL')} label="All" />
        {STATUSES.map((s) => (
          <FilterPill key={s} active={statusFilter === s} onClick={() => setStatusFilter(s)} label={STATUS_LABEL[s]} />
        ))}
        <Spacer />
        <ExportButton rows={exportRows} filename="hackathon-teams" />
        {canWrite ? <Button variant="primary" onClick={openCreate}>+ New team</Button> : null}
      </Toolbar>

      {teams.isLoading ? (
        <Card style={{ padding: 24, fontFamily: FONT, fontSize: 12.5, color: C.faint }}>Loading teams…</Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={rows.length === 0 ? 'No teams yet' : 'No matches'}
          sub={rows.length === 0 ? 'Create a team so hackathon participants can be assigned to it.' : 'Try a different search or filter.'}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {filtered.map((t) => {
            const members = membersByTeam.get(t.id) || [];
            const isOpen = expanded === t.id;
            return (
              <div key={t.id}>
                <Row onClick={() => setExpanded(isOpen ? null : t.id)}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontFamily: FONT, fontSize: 13.5, color: C.text }}>
                      {t.name}
                      {t.trackName ? (
                        <span style={{ marginLeft: 8, fontSize: 10, letterSpacing: 0.4, color: C.blue, border: `1px solid ${C.blueDim}`, borderRadius: 4, padding: '1px 5px' }}>
                          {t.trackName}
                        </span>
                      ) : null}
                    </span>
                    {t.projectIdea ? (
                      <span style={{ display: 'block', fontFamily: FONT, fontSize: 11, color: C.faint, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {t.projectIdea}
                      </span>
                    ) : null}
                  </span>

                  <span
                    style={{
                      fontFamily: FONT, fontSize: 12, fontWeight: 600, flexShrink: 0,
                      color: t.isFull ? C.ok : C.sub,
                    }}
                    title={t.isFull ? 'Roster full' : 'Still recruiting'}
                  >
                    {t.memberCount}/{t.maxMembers}
                  </span>

                  {canWrite ? (
                    <Select
                      value={t.status}
                      onChange={(e) => { e.stopPropagation(); updateTeam.mutate({ id: t.id, status: e.target.value }); }}
                      onClick={(e) => e.stopPropagation()}
                      width={118}
                    >
                      {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                    </Select>
                  ) : (
                    <span style={{ width: 90, flexShrink: 0 }}><StatusPill value={t.status} /></span>
                  )}

                  {canWrite ? (
                    <Button variant="subtle" small onClick={(e) => { e.stopPropagation(); openEdit(t); }}>Edit</Button>
                  ) : null}
                  {canDelete ? <DeleteButton onConfirm={() => deleteTeam.mutate({ id: t.id })} /> : null}
                </Row>

                {isOpen ? (
                  <div style={{ padding: '4px 16px 12px 16px', borderBottom: `1px solid ${C.borderSoft}` }}>
                    {members.length === 0 ? (
                      <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.faint, padding: '6px 0' }}>
                        No members assigned yet — assign participants from the Registrations tab.
                      </div>
                    ) : (
                      members.map((m) => (
                        <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', fontFamily: FONT, fontSize: 11.5 }}>
                          <span style={{ color: C.sub, width: 6 }}>·</span>
                          <span style={{ color: C.text }}>{m.fullName}</span>
                          <span style={{ color: C.faint }}>{m.email}</span>
                          <span style={{ marginLeft: 'auto' }}><StatusPill value={m.status} /></span>
                        </div>
                      ))
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </Card>
      )}

      <Drawer
        open={!!drawer}
        onClose={() => setDrawer(null)}
        title={drawer?.mode === 'edit' ? 'Edit team' : 'New hackathon team'}
        footer={
          <>
            <Button variant="subtle" onClick={() => setDrawer(null)}>Cancel</Button>
            <Button variant="primary" onClick={submit} disabled={createTeam.isPending || updateTeam.isPending}>
              {drawer?.mode === 'edit' ? 'Save' : 'Create team'}
            </Button>
          </>
        }
      >
        <Field label="Team name" required>
          <Input value={form.name} onChange={set('name')} placeholder="Team Voltage" />
        </Field>
        <Field label="Project idea">
          <Textarea value={form.projectIdea} onChange={set('projectIdea')} rows={3} placeholder="Regenerative braking telemetry dashboard" />
        </Field>
        <Field label="Track">
          <Select value={form.trackId} onChange={set('trackId')}>
            <option value="">— None —</option>
            {(tracks.data || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field label="Max members">
          <Input type="number" min="1" value={form.maxMembers} onChange={set('maxMembers')} />
        </Field>
        <Field label="Notes">
          <Textarea value={form.notes} onChange={set('notes')} rows={2} />
        </Field>
        {error ? (
          <div style={{ fontFamily: FONT, fontSize: 12, color: C.danger, marginTop: 4 }}>{error}</div>
        ) : null}
      </Drawer>
    </motion.div>
  );
}
