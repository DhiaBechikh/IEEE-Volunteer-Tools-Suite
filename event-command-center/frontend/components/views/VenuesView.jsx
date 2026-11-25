'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { C, FONT, fadeUp } from '@/lib/theme';
import { can } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import {
  useVenues, useCreateVenue, useUpdateVenue, useDeleteVenue, useVenueSessions,
  apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Textarea, Select,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import { Toolbar, FilterPill, SortSelect, Spacer } from '@/components/ui/Toolbar';
import { usePagination, Pagination } from '@/components/ui/Pagination';
import Drawer from '@/components/ui/Drawer';

const SORT_OPTIONS = [
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'capacity', label: 'Largest capacity' },
];

function SkeletonRows() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <Row key={i}>
          <div style={{ height: 14, width: '60%', background: C.hover, borderRadius: 6, animation: 'syncPulse 1.4s ease-in-out infinite' }} />
        </Row>
      ))}
    </>
  );
}

function DeleteButton({ onConfirm }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <Button
      variant="danger"
      small
      onClick={(e) => {
        e.stopPropagation();
        if (confirming) {
          onConfirm();
          setConfirming(false);
        } else {
          setConfirming(true);
          setTimeout(() => setConfirming(false), 3000);
        }
      }}
    >
      {confirming ? 'Confirm?' : 'Delete'}
    </Button>
  );
}

function VenueSessionsTimeline({ venueId }) {
  const sessionsQuery = useVenueSessions(venueId);
  const sessions = sessionsQuery.data || [];

  if (sessionsQuery.isLoading) {
    return (
      <div style={{ padding: '12px 16px', fontFamily: FONT, fontSize: 12, color: C.faint }}>
        Loading sessions timeline...
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <div style={{ padding: '12px 16px', fontFamily: FONT, fontSize: 12, color: C.faint }}>
        No sessions assigned to this venue yet.
      </div>
    );
  }

  // Detect conflicts client-side for visual highlight
  const conflictIds = new Set();
  for (let i = 0; i < sessions.length; i++) {
    for (let j = i + 1; j < sessions.length; j++) {
      const s1 = sessions[i];
      const s2 = sessions[j];
      if (s1.status !== 'CANCELLED' && s2.status !== 'CANCELLED') {
        const start1 = new Date(s1.start_time).getTime();
        const end1 = new Date(s1.end_time).getTime();
        const start2 = new Date(s2.start_time).getTime();
        const end2 = new Date(s2.end_time).getTime();
        if (start1 < end2 && start2 < end1) {
          conflictIds.add(s1.id);
          conflictIds.add(s2.id);
        }
      }
    }
  }

  return (
    <div style={{ background: 'rgba(0,0,0,0.3)', borderTop: `1px solid ${C.borderSoft}`, padding: '12px 16px' }}>
      <div style={{ fontFamily: FONT, fontSize: 11, fontWeight: 600, color: C.sub, marginBottom: 8, letterSpacing: 0.4, textTransform: 'uppercase' }}>
        Assigned Sessions Timeline ({sessions.length})
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {sessions.map((s) => {
          const isConflict = conflictIds.has(s.id);
          const startTimeStr = new Date(s.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const endTimeStr = new Date(s.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

          return (
            <div
              key={s.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: 6,
                background: isConflict ? 'rgba(255,105,0,0.1)' : 'rgba(255,255,255,0.02)',
                border: `1px solid ${isConflict ? C.orange : C.borderSoft}`,
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: FONT, fontSize: 12.5, fontWeight: 500, color: C.text, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>{s.title}</span>
                  {isConflict && (
                    <span style={{ fontSize: 10, color: C.orange, fontWeight: 700, background: 'rgba(255,105,0,0.2)', padding: '1px 6px', borderRadius: 4 }}>
                      ⚠️ CONFLICT
                    </span>
                  )}
                </div>
                <div style={{ fontFamily: FONT, fontSize: 11, color: C.faint, marginTop: 2 }}>
                  {s.session_day ? String(s.session_day).slice(0, 10) : 'Day TBD'} · {startTimeStr} – {endTimeStr}
                  {s.track_name ? ` · Track: ${s.track_name}` : ''}
                  {s.primary_speaker_name ? ` · Speaker: ${s.primary_speaker_name}` : ''}
                </div>
              </div>
              <span style={{ fontFamily: FONT, fontSize: 10, fontWeight: 600, color: s.status === 'COMPLETED' ? C.ok : C.blue }}>
                {s.status}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const EMPTY_FORM = {
  name: '', isVirtual: false, supportsHybrid: false, capacity: '', locationDetails: '', streamUrl: '',
};

export default function VenuesView({ embedded = false }) {
  const user = useAuthStore((s) => s.user);
  const capabilities = useAuthStore((s) => s.capabilities);
  const canWrite = can(user?.role, 'venues.write', capabilities);
  const canDelete = can(user?.role, 'venues.delete', capabilities);

  const venuesQuery = useVenues();
  const createVenue = useCreateVenue();
  const updateVenue = useUpdateVenue();
  const deleteVenue = useDeleteVenue();

  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState(''); // '' | 'physical' | 'virtual' | 'hybrid'
  const [sort, setSort] = useState('name');
  const [expandedVenueId, setExpandedVenueId] = useState(null);

  const [drawer, setDrawer] = useState(null); // null | { mode: 'create' | 'edit', venue? }
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const list = useMemo(() => {
    let rows = venuesQuery.data || [];
    if (q) {
      const lq = q.toLowerCase();
      rows = rows.filter((v) => v.name?.toLowerCase().includes(lq) || v.locationDetails?.toLowerCase().includes(lq));
    }
    if (typeFilter === 'physical') rows = rows.filter((v) => !v.isVirtual && !v.supportsHybrid);
    if (typeFilter === 'virtual') rows = rows.filter((v) => v.isVirtual);
    if (typeFilter === 'hybrid') rows = rows.filter((v) => v.supportsHybrid);

    if (sort === 'name') rows = [...rows].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    if (sort === 'capacity') rows = [...rows].sort((a, b) => (b.capacity || 0) - (a.capacity || 0));
    return rows;
  }, [venuesQuery.data, q, typeFilter, sort]);

  const { page, setPage, pageItems, pageCount, total } = usePagination(list, 15);

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormError('');
    setDrawer({ mode: 'create' });
  }

  function openEdit(v) {
    setForm({
      name: v.name,
      isVirtual: v.isVirtual,
      supportsHybrid: v.supportsHybrid,
      capacity: v.capacity !== null ? String(v.capacity) : '',
      locationDetails: v.locationDetails || '',
      streamUrl: v.streamUrl || '',
    });
    setFormError('');
    setDrawer({ mode: 'edit', venue: v });
  }

  async function handleSubmit() {
    setFormError('');
    try {
      if (drawer.mode === 'create') {
        if (!form.name) { setFormError('Venue name is required'); return; }
        await createVenue.mutateAsync(form);
      } else {
        await updateVenue.mutateAsync({
          id: drawer.venue.id,
          ...form,
        });
      }
      setDrawer(null);
    } catch (err) {
      setFormError(apiErrorMessage(err));
    }
  }

  const setF = (k) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: val }));
  };

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        embedded={embedded}
        title="Venues"
        sub={`${(venuesQuery.data || []).length} conference halls, rooms & virtual streams`}
        actions={
          canWrite ? (
            <Button variant="primary" onClick={openCreate}>+ New venue</Button>
          ) : null
        }
      />

      <Toolbar>
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          placeholder="Search venue name or location..."
          style={{
            background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.border}`,
            borderRadius: 8, padding: '6px 11px', color: C.text, fontFamily: FONT,
            fontSize: 13, width: 240,
          }}
        />
        <FilterPill label="All Types" active={typeFilter === ''} onClick={() => setTypeFilter('')} />
        <FilterPill label="Physical Hall" active={typeFilter === 'physical'} onClick={() => setTypeFilter('physical')} />
        <FilterPill label="Virtual Stream" active={typeFilter === 'virtual'} onClick={() => setTypeFilter('virtual')} />
        <FilterPill label="Hybrid Room" active={typeFilter === 'hybrid'} onClick={() => setTypeFilter('hybrid')} />
        <Spacer />
        <SortSelect value={sort} onChange={setSort} options={SORT_OPTIONS} />
      </Toolbar>

      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {venuesQuery.isLoading && <SkeletonRows />}
        {!venuesQuery.isLoading && list.length === 0 && (
          <Card>
            <EmptyState
              title="No venues found"
              sub="Create a new physical or virtual venue to schedule summit sessions"
              action={canWrite ? <Button variant="primary" onClick={openCreate}>+ New venue</Button> : null}
            />
          </Card>
        )}

        {pageItems.map((v) => {
          const isExpanded = expandedVenueId === v.id;
          return (
            <Card key={v.id} style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontFamily: FONT, fontSize: 15, fontWeight: 600, color: C.text }}>{v.name}</span>
                    {v.isVirtual ? (
                      <span style={{ fontSize: 10, fontWeight: 600, color: C.blue, background: C.blueDim, padding: '2px 8px', borderRadius: 4 }}>
                        VIRTUAL
                      </span>
                    ) : v.supportsHybrid ? (
                      <span style={{ fontSize: 10, fontWeight: 600, color: C.orange, background: C.orangeDim, padding: '2px 8px', borderRadius: 4 }}>
                        HYBRID
                      </span>
                    ) : (
                      <span style={{ fontSize: 10, fontWeight: 600, color: C.sub, background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: 4 }}>
                        PHYSICAL
                      </span>
                    )}
                    {v.capacity !== null && (
                      <span style={{ fontSize: 11, color: C.faint }}>
                        Capacity: <strong style={{ color: C.text }}>{v.capacity}</strong> seats
                      </span>
                    )}
                  </div>

                  <div style={{ fontFamily: FONT, fontSize: 12, color: C.sub, marginTop: 4 }}>
                    {v.locationDetails && <span>📍 {v.locationDetails}</span>}
                    {v.streamUrl && (
                      <span style={{ marginLeft: v.locationDetails ? 12 : 0 }}>
                        🔗 <a href={v.streamUrl} target="_blank" rel="noreferrer" style={{ color: C.blue, textDecoration: 'none' }}>{v.streamUrl}</a>
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <Button
                    variant="ghost"
                    small
                    onClick={() => setExpandedVenueId(isExpanded ? null : v.id)}
                  >
                    {isExpanded ? 'Hide Schedule' : 'View Schedule'}
                  </Button>
                  {canWrite && (
                    <Button variant="ghost" small onClick={() => openEdit(v)}>Edit</Button>
                  )}
                  {canDelete && (
                    <DeleteButton onConfirm={() => deleteVenue.mutate({ id: v.id })} />
                  )}
                </div>
              </div>

              {isExpanded && <VenueSessionsTimeline venueId={v.id} />}
            </Card>
          );
        })}
      </div>

      <Pagination page={page} pageCount={pageCount} total={total} pageSize={15} onChange={setPage} />

      {/* Create / Edit Drawer */}
      <Drawer
        open={!!drawer}
        title={drawer?.mode === 'create' ? 'New venue' : `Edit — ${drawer?.venue?.name || ''}`}
        onClose={() => setDrawer(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDrawer(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={createVenue.isPending || updateVenue.isPending}
              onClick={handleSubmit}
            >
              {drawer?.mode === 'create' ? 'Create venue' : 'Save changes'}
            </Button>
          </>
        }
      >
        <Field label="Venue Name" required error={formError && !form.name ? formError : ''}>
          <Input value={form.name} onChange={setF('name')} placeholder="e.g. Amphitheatre A / Main Stage" />
        </Field>

        <Field label="Venue Type">
          <div style={{ display: 'flex', gap: 14, marginTop: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: C.text, cursor: 'pointer' }}>
              <input
                type="radio"
                name="isVirtual"
                checked={!form.isVirtual}
                onChange={() => setForm((f) => ({ ...f, isVirtual: false }))}
              />
              Physical Location
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: C.text, cursor: 'pointer' }}>
              <input
                type="radio"
                name="isVirtual"
                checked={form.isVirtual}
                onChange={() => setForm((f) => ({ ...f, isVirtual: true }))}
              />
              Virtual Stream Only
            </label>
          </div>
        </Field>

        <Field label="Hybrid Capabilities">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.text, cursor: 'pointer', marginTop: 4 }}>
            <input
              type="checkbox"
              checked={form.supportsHybrid}
              onChange={setF('supportsHybrid')}
            />
            Supports Live Hybrid Streaming Equipment
          </label>
        </Field>

        <Field label="Seating Capacity" hint="Leave blank for unlimited virtual capacity">
          <Input
            type="number"
            value={form.capacity}
            onChange={setF('capacity')}
            placeholder="e.g. 250"
          />
        </Field>

        <Field label="Physical Location Details" hint="Building, floor, wing, or address">
          <Input
            value={form.locationDetails}
            onChange={setF('locationDetails')}
            placeholder="e.g. Building B, 2nd Floor, Room 204"
          />
        </Field>

        {(form.isVirtual || form.supportsHybrid) && (
          <Field label="Live Stream / Webex / Zoom URL">
            <Input
              type="url"
              value={form.streamUrl}
              onChange={setF('streamUrl')}
              placeholder="https://zoom.us/j/123456789"
            />
          </Field>
        )}

        {formError && (
          <div style={{ fontFamily: FONT, fontSize: 12, color: C.danger, marginTop: 8 }}>{formError}</div>
        )}
      </Drawer>
    </motion.div>
  );
}
