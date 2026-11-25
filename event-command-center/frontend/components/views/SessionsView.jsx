'use client';

import { useState, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp } from '@/lib/theme';
import { can } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import {
  useSessions, useTracks, useVenues, useSpeakers,
  useCreateSession, useUpdateSession, useDeleteSession, useCreateVenue,
  apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Textarea, Select,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import { Toolbar, SearchInput, FilterSelect, Spacer } from '@/components/ui/Toolbar';
import Drawer from '@/components/ui/Drawer';

const STATUS_OPTIONS = ['DRAFT', 'SCHEDULED', 'ONGOING', 'COMPLETED', 'CANCELLED'];
const UNASSIGNED_VENUE = '__unassigned';

// No hardcoded fallback here on purpose — if NEXT_PUBLIC_EVENT_START_DATE is
// unset, the day filter below should visibly show nothing (obviously
// broken) rather than silently filtering every real session out against an
// invented date that happens to look plausible (see AUDIT.md #1).
const START_DATE = process.env.NEXT_PUBLIC_EVENT_START_DATE || '';
function getEventDays(startDateStr) {
  const base = new Date(startDateStr);
  // Invalid/unset env var: show nothing rather than crashing the whole page
  // on new Date('').toISOString() — matches the "obviously broken, not
  // silently wrong" intent above without taking the app down with it.
  if (Number.isNaN(base.getTime())) return [];
  return [0, 1, 2].map((i) => {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() + i);
    const dayStr = d.toISOString().split('T')[0];
    const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    return { value: dayStr, label: `Day ${i + 1} — ${dateStr}` };
  });
}
const EVENT_DAYS = getEventDays(START_DATE);

function SkeletonRows() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <Row key={i}>
          <div style={{ height: 12, width: '60%', background: C.hover, borderRadius: 6, animation: 'syncPulse 1.4s ease-in-out infinite' }} />
        </Row>
      ))}
    </>
  );
}

const overlaps = (a, b) => a.startTime < b.endTime && a.endTime > b.startTime;
const sameVenueBucket = (a, b) => (a.venueId || null) === (b.venueId || null);

// Track color palette — used when a track has no color_code set in the DB,
// so the timeline never renders an uncolored/ambiguous block.
const TRACK_PALETTE = ['#00abfc', '#f97316', '#a78bfa', '#34d399', '#f472b6', '#facc15', '#60a5fa', '#fb7185'];
function trackColorFor(trackId, tracksList) {
  if (!trackId) return '#5a5f66';
  const track = (tracksList || []).find((t) => t.id === trackId);
  if (track?.colorCode) return track.colorCode;
  const idx = (tracksList || []).findIndex((t) => t.id === trackId);
  return TRACK_PALETTE[idx >= 0 ? idx % TRACK_PALETTE.length : 0];
}

const PX_PER_MIN = 2.6;
const TIMELINE_LEFT_COL = 160;
const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const ICON_BTN = {
  width: 17, height: 17, borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center',
  fontSize: 10.5, lineHeight: 1, border: `1px solid ${C.border}`, cursor: 'pointer',
  background: 'rgba(5,5,5,0.7)', color: C.sub, fontFamily: FONT, padding: 0,
};

function TinyDelete({ onConfirm }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <button
      type="button"
      title={confirming ? 'Confirm delete' : 'Delete'}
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
      style={{
        ...ICON_BTN,
        color: confirming ? C.danger : C.sub,
        borderColor: confirming ? 'rgba(248,113,113,0.4)' : C.border,
        background: confirming ? C.dangerDim : 'rgba(5,5,5,0.7)',
      }}
    >
      {confirming ? '✓' : '×'}
    </button>
  );
}

// One block per session, absolutely positioned along the horizontal time
// axis inside its venue's swimlane. Click-to-edit (the existing Drawer
// pattern) plus a tiny hover-revealed edit/delete pair — no pointer-drag,
// no spring-physics rescheduling.
function TimelineSessionBlock({ se, conflict, color, left, width, canWrite, canDelete, onEdit, onDelete }) {
  const [hover, setHover] = useState(false);
  const showActions = canWrite || canDelete;
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onClick={canWrite ? onEdit : undefined}
      title={`${se.startTime}–${se.endTime} · ${se.title}`}
      style={{
        position: 'absolute',
        top: 6,
        bottom: 6,
        left,
        width: Math.max(width, 90),
        background: `${color}1a`,
        borderLeft: `3px solid ${conflict ? C.orange : color}`,
        border: `1px solid ${conflict ? C.orange : `${color}55`}`,
        borderLeftWidth: 3,
        borderLeftColor: conflict ? C.orange : color,
        borderRadius: 6,
        padding: '5px 8px',
        cursor: canWrite ? 'pointer' : 'default',
        fontFamily: FONT,
        overflow: 'hidden',
        zIndex: hover ? 3 : 1,
      }}
    >
      {conflict ? (
        <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.4, color: C.orange }}>OVERLAP</div>
      ) : null}
      <div style={{ fontSize: 10, fontWeight: 600, color: C.faint, whiteSpace: 'nowrap' }}>
        {se.startTime}–{se.endTime}
      </div>
      <div style={{ fontSize: 12, fontWeight: 500, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingRight: showActions ? 36 : 0 }}>
        {se.title}
      </div>
      {se.speakerName ? (
        <div style={{ fontSize: 10.5, color: C.faint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {se.speakerName}
        </div>
      ) : null}
      {showActions ? (
        <div
          style={{
            position: 'absolute', top: 4, right: 4, display: 'flex', gap: 3,
            opacity: hover ? 1 : 0, pointerEvents: hover ? 'auto' : 'none',
            transition: 'opacity 0.15s ease',
          }}
        >
          {canWrite ? (
            <button type="button" title="Edit" onClick={(e) => { e.stopPropagation(); onEdit(); }} style={ICON_BTN}>✎</button>
          ) : null}
          {canDelete ? <TinyDelete onConfirm={onDelete} /> : null}
        </div>
      ) : null}
    </div>
  );
}

// Horizontal swimlane timeline: venues as rows, time running left-to-right.
// This is the only schedule view — day is switched via the toolbar tabs,
// not shown as three stacked grids.
function SessionTimeline({ venueRows, daySessions, tracks, conflictIds, canWrite, canDelete, onEdit, onDelete }) {
  const { dayStart, dayEnd, hourMarks } = useMemo(() => {
    if (daySessions.length === 0) {
      return { dayStart: 8 * 60, dayEnd: 20 * 60, hourMarks: Array.from({ length: 13 }, (_, i) => (8 + i) * 60) };
    }
    const starts = daySessions.map((s) => toMinutes(s.startTime));
    const ends = daySessions.map((s) => toMinutes(s.endTime));
    const start = Math.floor(Math.min(...starts) / 60) * 60;
    const end = Math.ceil(Math.max(...ends) / 60) * 60;
    const marks = [];
    for (let m = start; m <= end; m += 60) marks.push(m);
    return { dayStart: start, dayEnd: end, hourMarks: marks };
  }, [daySessions]);

  const totalWidth = Math.max((dayEnd - dayStart) * PX_PER_MIN, 400);
  const timeToLeft = (hhmm) => (toMinutes(hhmm) - dayStart) * PX_PER_MIN;
  const fmtHour = (mins) => {
    const h = Math.floor(mins / 60) % 24;
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}${suffix}`;
  };

  if (daySessions.length === 0 && venueRows.length === 0) {
    return (
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <EmptyState title="No sessions scheduled for this day" />
      </Card>
    );
  }

  return (
    <div style={{ overflowX: 'auto', border: `1px solid ${C.borderSoft}`, borderRadius: 12 }}>
      <div style={{ minWidth: TIMELINE_LEFT_COL + totalWidth }}>
        {/* Hour axis header */}
        <div style={{ display: 'flex', borderBottom: `1px solid ${C.borderSoft}` }}>
          <div
            style={{
              width: TIMELINE_LEFT_COL, flexShrink: 0, padding: '10px 12px', fontSize: 11, fontWeight: 600,
              letterSpacing: 0.5, color: C.faint, borderRight: `1px solid ${C.borderSoft}`,
              position: 'sticky', left: 0, zIndex: 2, background: C.raised,
              display: 'flex', alignItems: 'center',
            }}
          >
            VENUE
          </div>
          <div style={{ position: 'relative', width: totalWidth, height: 34 }}>
            {hourMarks.map((m) => (
              <div
                key={m}
                style={{
                  position: 'absolute', left: (m - dayStart) * PX_PER_MIN, top: 0, bottom: 0,
                  borderLeft: `1px solid ${C.borderSoft}`, paddingLeft: 6,
                  fontSize: 10.5, color: C.faint, display: 'flex', alignItems: 'center',
                }}
              >
                {fmtHour(m)}
              </div>
            ))}
          </div>
        </div>

        {/* Venue swimlanes */}
        {venueRows.map((venue, rIdx) => {
          const isLastRow = rIdx === venueRows.length - 1;
          const rowSessions = daySessions.filter((s) => (s.venueId || UNASSIGNED_VENUE) === venue.id);
          return (
            <div key={venue.id} style={{ display: 'flex', borderBottom: isLastRow ? 'none' : `1px solid ${C.borderSoft}` }}>
              <div
                style={{
                  width: TIMELINE_LEFT_COL, flexShrink: 0, padding: '10px 12px', fontSize: 12, fontWeight: 500,
                  color: C.text, borderRight: `1px solid ${C.borderSoft}`,
                  position: 'sticky', left: 0, zIndex: 1, background: C.raised,
                  display: 'flex', alignItems: 'center',
                }}
              >
                {venue.name}
              </div>
              <div style={{ position: 'relative', width: totalWidth, minHeight: 68 }}>
                {hourMarks.map((m) => (
                  <div key={m} style={{ position: 'absolute', left: (m - dayStart) * PX_PER_MIN, top: 0, bottom: 0, borderLeft: `1px solid ${C.borderSoft}`, opacity: 0.5 }} />
                ))}
                {rowSessions.map((se) => (
                  <TimelineSessionBlock
                    key={se.id}
                    se={se}
                    conflict={conflictIds.has(se.id)}
                    color={trackColorFor(se.trackId, tracks)}
                    left={timeToLeft(se.startTime)}
                    width={(toMinutes(se.endTime) - toMinutes(se.startTime)) * PX_PER_MIN}
                    canWrite={canWrite}
                    canDelete={canDelete}
                    onEdit={() => onEdit(se)}
                    onDelete={() => onDelete(se)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Track color legend */}
      {tracks.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, padding: '10px 12px', borderTop: `1px solid ${C.borderSoft}` }}>
          {tracks.map((t) => (
            <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: C.faint }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: trackColorFor(t.id, tracks) }} />
              {t.name}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function emptyForm(se) {
  return {
    title: se?.title || '',
    day: se?.dayKey || '',
    start: se?.startTime || '',
    end: se?.endTime || '',
    trackId: se?.trackId || '',
    venueId: se?.venueId || '',
    speakerId: se?.speakerId || '',
    description: se?.description || '',
  };
}

function SessionDrawer({ entity, onClose }) {
  const tracks = useTracks();
  const venues = useVenues();
  const speakers = useSpeakers();
  const createVenue = useCreateVenue();

  const [form, setForm] = useState(() => emptyForm(entity));
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [showNewVenue, setShowNewVenue] = useState(false);
  const [newVenueForm, setNewVenueForm] = useState({ name: '', capacity: '', isVirtual: false });
  const [newVenueError, setNewVenueError] = useState('');

  const create = useCreateSession();
  const update = useUpdateSession();
  const pending = create.isPending || update.isPending;

  const set = (key) => (e) => {
    const val = e.target.value;
    if (key === 'venueId' && val === '__new__') {
      setShowNewVenue(true);
      return;
    }
    setForm((f) => ({ ...f, [key]: val }));
  };

  async function handleCreateVenue() {
    setNewVenueError('');
    if (!newVenueForm.name) {
      setNewVenueError('Venue name is required');
      return;
    }
    try {
      const created = await createVenue.mutateAsync({
        name: newVenueForm.name,
        capacity: newVenueForm.capacity ? parseInt(newVenueForm.capacity, 10) : undefined,
        isVirtual: newVenueForm.isVirtual,
      });
      setForm((f) => ({ ...f, venueId: created.id }));
      setShowNewVenue(false);
      setNewVenueForm({ name: '', capacity: '', isVirtual: false });
    } catch (err) {
      setNewVenueError(apiErrorMessage(err));
    }
  }

  const validate = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'Title is required.';
    if (!form.day) errs.day = 'Day is required.';
    if (!form.start) errs.start = 'Start time is required.';
    if (!form.end) errs.end = 'End time is required.';
    if (form.start && form.end && form.end <= form.start) errs.end = 'End must be after start.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async () => {
    setApiError('');
    if (!validate()) return;
    const body = {
      title: form.title.trim(),
      description: form.description || undefined,
      sessionDay: form.day,
      startTime: `${form.day}T${form.start}:00`,
      endTime: `${form.day}T${form.end}:00`,
      trackId: form.trackId || undefined,
      venueId: form.venueId || undefined,
      primarySpeakerId: form.speakerId || undefined,
    };
    try {
      if (entity) await update.mutateAsync({ id: entity.id, ...body });
      else await create.mutateAsync(body);
      onClose();
    } catch (err) {
      setApiError(apiErrorMessage(err));
    }
  };

  return (
    <Drawer
      open
      title={entity ? 'Edit session' : 'Add session'}
      onClose={onClose}
      footer={
        <>
          {apiError ? <div style={{ flex: 1, fontSize: 12, color: C.danger, alignSelf: 'center' }}>{apiError}</div> : null}
          <Button variant="subtle" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={pending} onClick={submit}>{pending ? 'Saving…' : 'Save'}</Button>
        </>
      }
    >
      <Field label="Title" required error={errors.title}>
        <Input value={form.title} onChange={set('title')} placeholder="Opening Keynote" autoFocus />
      </Field>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 0 }}>
        <Field label="Summit Day (Locked 3-Day Window)" required error={errors.day}>
          <Select value={form.day || EVENT_DAYS[0].value} onChange={set('day')}>
            {EVENT_DAYS.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </Select>
        </Field>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <Field label="Start" required error={errors.start}>
          <Input type="time" value={form.start} onChange={set('start')} />
        </Field>
        <Field label="End" required error={errors.end}>
          <Input type="time" value={form.end} onChange={set('end')} />
        </Field>
      </div>
      <Field label="Track">
        <Select value={form.trackId} onChange={set('trackId')}>
          <option value="">No track</option>
          {(tracks.data || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
      </Field>

      <Field label="Venue">
        <Select value={form.venueId} onChange={set('venueId')}>
          <option value="">No venue</option>
          <option value="__new__">➕ Create new venue...</option>
          {(venues.data || []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
      </Field>

      {/* Inline New Venue Mini-Form */}
      {showNewVenue && (
        <Card style={{ padding: 14, marginBottom: 14, background: 'rgba(0,171,252,0.05)', border: `1px solid ${C.blue}` }}>
          <div style={{ fontFamily: FONT, fontSize: 12, fontWeight: 600, color: C.blue, marginBottom: 8 }}>
            Quick Add New Venue
          </div>
          <Field label="Venue Name" required>
            <Input
              value={newVenueForm.name}
              onChange={(e) => setNewVenueForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Innovation Hall C"
            />
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="Capacity">
              <Input
                type="number"
                value={newVenueForm.capacity}
                onChange={(e) => setNewVenueForm((f) => ({ ...f, capacity: e.target.value }))}
                placeholder="200"
              />
            </Field>
            <Field label="Type">
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.text, marginTop: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={newVenueForm.isVirtual}
                  onChange={(e) => setNewVenueForm((f) => ({ ...f, isVirtual: e.target.checked }))}
                />
                Virtual Stream
              </label>
            </Field>
          </div>
          {newVenueError && (
            <div style={{ fontFamily: FONT, fontSize: 11, color: C.danger, marginBottom: 8 }}>{newVenueError}</div>
          )}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <Button variant="subtle" small onClick={() => setShowNewVenue(false)}>Cancel</Button>
            <Button variant="primary" small disabled={createVenue.isPending} onClick={handleCreateVenue}>
              {createVenue.isPending ? 'Saving...' : 'Add & Assign Venue'}
            </Button>
          </div>
        </Card>
      )}

      <Field label="Speaker">
        <Select value={form.speakerId} onChange={set('speakerId')}>
          <option value="">Unassigned</option>
          {(speakers.data || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </Field>
      <Field label="Description">
        <Textarea value={form.description} onChange={set('description')} />
      </Field>
    </Drawer>
  );
}

export default function SessionsView({ embedded = false }) {
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const capabilities = useAuthStore((s) => s.capabilities);
  const sessions = useSessions();
  const tracks = useTracks();
  const deleteMutation = useDeleteSession();
  const searchParams = useSearchParams();

  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [trackFilter, setTrackFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedDay, setSelectedDay] = useState(EVENT_DAYS[0].value);
  const [drawer, setDrawer] = useState(null);

  const canWrite = can(role, 'sessions.write', capabilities);
  const canDelete = can(role, 'sessions.delete', capabilities);
  
  // Lock the visible days strictly to the 3-day summit window
  const dayKeys = EVENT_DAYS.map((d) => d.value);
  const data = sessions.data;
  
  // Only process sessions that fall within the exact 3-day window
  const allSessions = (data?.sessions || []).filter(s => dayKeys.includes(s.dayKey));
  const total = allSessions.length;

  // Grid structure (venue rows) is derived from the FULL schedule so the
  // grid shape stays stable while the user filters — only the blocks inside
  // each cell come and go.
  const venueRows = useMemo(() => {
    const map = new Map();
    allSessions.forEach((s) => {
      const key = s.venueId || UNASSIGNED_VENUE;
      if (!map.has(key)) map.set(key, { id: key, name: s.venueName || 'Unassigned venue' });
    });
    return [...map.values()].sort((a, b) => {
      if (a.id === UNASSIGNED_VENUE) return 1;
      if (b.id === UNASSIGNED_VENUE) return -1;
      return a.name.localeCompare(b.name);
    });
  }, [allSessions]);

  // Conflicts are computed over the whole schedule (not just what's visible)
  // so the OVERLAP flag and the legend count reflect real double-bookings.
  const conflictIds = useMemo(() => {
    const ids = new Set();
    allSessions.forEach((s) => {
      allSessions.forEach((o) => {
        if (o.id !== s.id && s.dayKey === o.dayKey && sameVenueBucket(s, o) && overlaps(s, o)) {
          ids.add(s.id);
        }
      });
    });
    return ids;
  }, [allSessions]);

  const filteredSessions = allSessions.filter((s) => {
    if (query && !s.title.toLowerCase().includes(query.toLowerCase())) return false;
    if (trackFilter && s.trackId !== trackFilter) return false;
    if (statusFilter && s.status !== statusFilter) return false;
    return true;
  });

  const overlapCount = conflictIds.size;

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        embedded={embedded}
        title="Sessions"
        sub={`${total} across ${dayKeys.length} day${dayKeys.length === 1 ? '' : 's'}`}
      />

      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="Search sessions…" />
        <FilterSelect value={trackFilter} onChange={setTrackFilter} width={160}>
          <option value="">All tracks</option>
          {(tracks.data || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </FilterSelect>
        <FilterSelect value={statusFilter} onChange={setStatusFilter} width={150}>
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
        </FilterSelect>
        <Spacer />
        <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,0.05)', padding: 4, borderRadius: 6, marginRight: 12 }}>
          {EVENT_DAYS.map((d, i) => (
            <button
              key={d.value}
              type="button"
              onClick={() => setSelectedDay(d.value)}
              style={{ ...ICON_BTN, width: 'auto', padding: '0 10px', height: 26, background: selectedDay === d.value ? C.blue : 'transparent', color: selectedDay === d.value ? '#fff' : C.faint, borderColor: 'transparent' }}
            >
              Day {i + 1}
            </button>
          ))}
        </div>
        {canWrite ? (
          <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add session</Button>
        ) : null}
      </Toolbar>

      {sessions.isError ? (
        <EmptyState
          title="Couldn't load sessions"
          sub={apiErrorMessage(sessions.error)}
          action={<Button variant="subtle" onClick={() => sessions.refetch()}>Retry</Button>}
        />
      ) : sessions.isLoading ? (
        <Card style={{ padding: 0, overflow: 'hidden' }}><SkeletonRows /></Card>
      ) : total === 0 ? (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <EmptyState
            title="No sessions yet"
            action={canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add session</Button> : null}
          />
        </Card>
      ) : (
        <>
          <SessionTimeline
            venueRows={venueRows}
            daySessions={filteredSessions.filter((s) => s.dayKey === selectedDay)}
            tracks={tracks.data || []}
            conflictIds={conflictIds}
            canWrite={canWrite}
            canDelete={canDelete}
            onEdit={(se) => setDrawer({ entity: se })}
            onDelete={(se) => deleteMutation.mutate({ id: se.id })}
          />

          <div style={{ marginTop: 12, fontFamily: FONT, fontSize: 12, color: C.faint }}>
            {total} session{total === 1 ? '' : 's'} ·{' '}
            <span style={{ color: overlapCount > 0 ? C.orange : C.faint, fontWeight: overlapCount > 0 ? 600 : 400 }}>
              {overlapCount > 0 ? `${overlapCount} scheduling conflict${overlapCount === 1 ? '' : 's'}` : 'No conflicts'}
            </span>
          </div>
        </>
      )}

      {drawer ? <SessionDrawer entity={drawer.entity} onClose={() => setDrawer(null)} /> : null}
    </motion.div>
  );
}
