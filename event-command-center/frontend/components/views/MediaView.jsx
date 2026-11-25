'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp } from '@/lib/theme';
import { can } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import {
  useMediaAssets, useCreateMediaAsset, useUpdateMediaAsset, useUpdateMediaAssetStatus, useDeleteMediaAsset,
  useMediaMilestones, useCreateMediaMilestone, useUpdateMediaMilestone, useUpdateMediaMilestoneStatus, useDeleteMediaMilestone,
  useSponsorships, useSessions,
  apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Textarea, Select, StatusPill,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import Tabs from '@/components/ui/Tabs';
import { Toolbar, SearchInput, FilterSelect, FilterPill, Spacer } from '@/components/ui/Toolbar';
import { usePagination, Pagination } from '@/components/ui/Pagination';
import Drawer from '@/components/ui/Drawer';

const URL_RE = /^https?:\/\//i;
// Local calendar date, not UTC — toISOString() shifts the date near midnight
// for any timezone not exactly at UTC+0 (see AUDIT.md DATE off-by-one).
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const ASSET_TYPES = ['LOGO', 'RULEBOOK', 'BANNER', 'VIDEO', 'SOCIAL_POST', 'PRESS_KIT', 'OTHER'];
const ASSET_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'READY', 'PUBLISHED'];
const MILESTONE_STATUSES = ['PLANNED', 'IN_PROGRESS', 'DONE', 'MISSED'];
const MILESTONE_CHANNELS = ['Instagram', 'LinkedIn', 'Twitter/X', 'Facebook', 'YouTube', 'TikTok', 'Press', 'Website'];

function humanize(v) {
  return (v || '')
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}

function formatDate(d) {
  if (!d) return '—';
  const dt = new Date(`${d}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Assets tab
// ---------------------------------------------------------------------------

function AssetRow({ asset, canWrite, canDelete, statusMutation, onEdit, onDelete }) {
  const overdue = asset.dueDate && asset.dueDate < today() && asset.status !== 'READY' && asset.status !== 'PUBLISHED';
  const subline = [
    asset.sponsorName ? `Sponsor: ${asset.sponsorName}` : null,
    asset.sessionTitle ? `Session: ${asset.sessionTitle}` : null,
  ].filter(Boolean).join(' · ') || '—';

  return (
    <Row onClick={canWrite ? onEdit : undefined}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {asset.name}
        </span>
        <span style={{ display: 'block', fontSize: 11.5, color: C.faint, marginTop: 2 }}>{subline}</span>
      </span>
      <span
        style={{
          fontSize: 10.5, color: C.sub, border: `1px solid ${C.border}`,
          borderRadius: 5, padding: '2px 7px', flexShrink: 0, whiteSpace: 'nowrap',
        }}
      >
        {humanize(asset.assetType)}
      </span>
      <span style={{ fontSize: 11.5, color: overdue ? C.orange : C.faint, flexShrink: 0, width: 54, textAlign: 'right' }}>
        {asset.dueDate || '—'}
      </span>
      {asset.assetUrl ? (
        <a
          href={asset.assetUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          style={{ fontSize: 11.5, color: C.blue, textDecoration: 'none', flexShrink: 0, fontFamily: FONT }}
        >
          Open ↗
        </a>
      ) : (
        <span style={{ width: 46, flexShrink: 0 }} />
      )}
      <span style={{ width: 130, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
        {canWrite ? (
          <Select
            small
            value={asset.status}
            onChange={(e) => statusMutation.mutate({ id: asset.id, status: e.target.value })}
            style={{ width: 130, padding: '5px 8px', fontSize: 12 }}
          >
            {ASSET_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </Select>
        ) : (
          <StatusPill value={asset.status} label={humanize(asset.status)} />
        )}
      </span>
      {canWrite ? <Button variant="subtle" small onClick={(e) => { e.stopPropagation(); onEdit(); }}>Edit</Button> : null}
      {canDelete ? <DeleteButton onConfirm={onDelete} /> : null}
    </Row>
  );
}

function emptyAssetForm(a) {
  return {
    name: a?.name || '',
    assetType: a?.assetType || 'LOGO',
    relatedSponsorshipId: a?.relatedSponsorshipId ? String(a.relatedSponsorshipId) : '',
    relatedSessionId: a?.relatedSessionId ? String(a.relatedSessionId) : '',
    assetUrl: a?.assetUrl || '',
    dueDate: a?.dueDate || '',
    notes: a?.notes || '',
  };
}

function AssetDrawer({ entity, onClose }) {
  const [form, setForm] = useState(() => emptyAssetForm(entity));
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const sponsorships = useSponsorships();
  const sessions = useSessions();
  const create = useCreateMediaAsset();
  const update = useUpdateMediaAsset();
  const pending = create.isPending || update.isPending;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const validate = () => {
    const errs = {};
    if (!form.name.trim()) errs.name = 'Name is required.';
    if (form.assetUrl && !URL_RE.test(form.assetUrl)) errs.assetUrl = 'Must start with http:// or https://';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async () => {
    setApiError('');
    if (!validate()) return;
    const body = {
      name: form.name.trim(),
      assetType: form.assetType,
      relatedSponsorshipId: form.relatedSponsorshipId || undefined,
      relatedSessionId: form.relatedSessionId || undefined,
      assetUrl: form.assetUrl || undefined,
      dueDate: form.dueDate || undefined,
      notes: form.notes || undefined,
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
      title={entity ? 'Edit asset' : 'Add asset'}
      onClose={onClose}
      footer={
        <>
          {apiError ? <div style={{ flex: 1, fontSize: 12, color: C.danger, alignSelf: 'center' }}>{apiError}</div> : null}
          <Button variant="subtle" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={pending} onClick={submit}>{pending ? 'Saving…' : 'Save'}</Button>
        </>
      }
    >
      <Field label="Name" required error={errors.name}>
        <Input value={form.name} onChange={set('name')} placeholder="Summit logo pack" autoFocus />
      </Field>
      <Field label="Type">
        <Select value={form.assetType} onChange={set('assetType')}>
          {ASSET_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
        </Select>
      </Field>
      <Field label="Related sponsor">
        <Select value={form.relatedSponsorshipId} onChange={set('relatedSponsorshipId')}>
          <option value="">None</option>
          {(sponsorships.data || []).map((s) => <option key={s.id} value={s.id}>{s.sponsorName}</option>)}
        </Select>
      </Field>
      <Field label="Related session">
        <Select value={form.relatedSessionId} onChange={set('relatedSessionId')}>
          <option value="">None</option>
          {(sessions.data?.sessions || []).map((se) => <option key={se.id} value={se.id}>{se.title}</option>)}
        </Select>
      </Field>
      <Field label="Asset URL" error={errors.assetUrl} hint="Validated live against the URL before saving">
        <Input value={form.assetUrl} onChange={set('assetUrl')} placeholder="https://…" />
      </Field>
      <Field label="Due date">
        <Input type="date" value={form.dueDate} onChange={set('dueDate')} />
      </Field>
      <Field label="Notes">
        <Textarea value={form.notes} onChange={set('notes')} />
      </Field>
    </Drawer>
  );
}

function AssetsTab({ query, setQuery, canWrite, canDelete }) {
  const assets = useMediaAssets();
  const statusMutation = useUpdateMediaAssetStatus();
  const deleteMutation = useDeleteMediaAsset();
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [drawer, setDrawer] = useState(null); // { entity: object|null } | null

  const list = assets.data || [];
  const filtered = list
    .filter((a) => (query ? a.name.toLowerCase().includes(query.toLowerCase()) : true))
    .filter((a) => (typeFilter ? a.assetType === typeFilter : true))
    .filter((a) => (statusFilter ? a.status === statusFilter : true));

  const sorted = [...filtered].sort((a, b) => {
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  });

  const { page, setPage, pageCount, pageItems, total } = usePagination(sorted, 10);

  return (
    <>
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="Search assets…" />
        <FilterSelect value={typeFilter} onChange={setTypeFilter} width={150}>
          <option value="">All types</option>
          {ASSET_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
        </FilterSelect>
        <FilterSelect value={statusFilter} onChange={setStatusFilter} width={150}>
          <option value="">All statuses</option>
          {ASSET_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
        </FilterSelect>
        <Spacer />
        {canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add asset</Button> : null}
      </Toolbar>

      {assets.isError ? (
        <EmptyState
          title="Couldn't load media assets"
          sub={apiErrorMessage(assets.error)}
          action={<Button variant="subtle" onClick={() => assets.refetch()}>Retry</Button>}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {assets.isLoading ? (
            <SkeletonRows />
          ) : pageItems.length === 0 ? (
            <EmptyState
              title={query || typeFilter || statusFilter ? 'No assets match your search' : 'No media assets yet'}
              action={!query && !typeFilter && !statusFilter && canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add asset</Button> : null}
            />
          ) : (
            pageItems.map((a) => (
              <AssetRow
                key={a.id}
                asset={a}
                canWrite={canWrite}
                canDelete={canDelete}
                statusMutation={statusMutation}
                onEdit={() => setDrawer({ entity: a })}
                onDelete={() => deleteMutation.mutate({ id: a.id })}
              />
            ))
          )}
        </Card>
      )}

      <Pagination page={page} pageCount={pageCount} onChange={setPage} total={total} pageSize={10} />

      {drawer ? <AssetDrawer entity={drawer.entity} onClose={() => setDrawer(null)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Campaign Calendar tab
// ---------------------------------------------------------------------------

function MilestoneRow({ milestone, canWrite, canDelete, statusMutation, onEdit, onDelete }) {
  const aboutToMiss = milestone.milestoneDate && milestone.milestoneDate < today() && milestone.status === 'PLANNED';
  const dateColor = milestone.status === 'MISSED' || aboutToMiss ? C.orange : C.blue;

  return (
    <Row onClick={canWrite ? onEdit : undefined}>
      <span style={{ width: 60, flexShrink: 0, fontSize: 12.5, fontWeight: 600, color: dateColor }}>
        {formatDate(milestone.milestoneDate)}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {milestone.title}
        </span>
        <span style={{ display: 'block', fontSize: 11.5, color: C.faint, marginTop: 2 }}>
          {[
            milestone.channels?.length ? milestone.channels.join(', ') : null,
            milestone.sessionTitle ? `↳ tied to: ${milestone.sessionTitle}` : null,
          ].filter(Boolean).join(' · ') || '—'}
        </span>
      </span>
      {milestone.linkUrl ? (
        <a
          href={milestone.linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          style={{ fontSize: 11.5, color: C.blue, textDecoration: 'none', flexShrink: 0, fontFamily: FONT }}
        >
          Open ↗
        </a>
      ) : (
        <span style={{ width: 46, flexShrink: 0 }} />
      )}
      <span
        style={{
          width: 130, flexShrink: 0,
          borderLeft: milestone.status === 'MISSED' ? `2px solid ${C.orange}` : 'none',
          paddingLeft: milestone.status === 'MISSED' ? 8 : 0,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {canWrite ? (
          <Select
            small
            value={milestone.status}
            onChange={(e) => statusMutation.mutate({ id: milestone.id, status: e.target.value })}
            style={{ width: 122, padding: '5px 8px', fontSize: 12, color: milestone.status === 'MISSED' ? C.orange : C.text }}
          >
            {MILESTONE_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </Select>
        ) : (
          <StatusPill value={milestone.status} label={humanize(milestone.status)} />
        )}
      </span>
      {canWrite ? <Button variant="subtle" small onClick={(e) => { e.stopPropagation(); onEdit(); }}>Edit</Button> : null}
      {canDelete ? <DeleteButton onConfirm={onDelete} /> : null}
    </Row>
  );
}

function emptyMilestoneForm(m) {
  return {
    title: m?.title || '',
    description: m?.description || '',
    channels: m?.channels || [],
    linkUrl: m?.linkUrl || '',
    milestoneDate: m?.milestoneDate || '',
    relatedSessionId: m?.relatedSessionId ? String(m.relatedSessionId) : '',
  };
}

function MilestoneDrawer({ entity, onClose }) {
  const [form, setForm] = useState(() => emptyMilestoneForm(entity));
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const sessions = useSessions();
  const create = useCreateMediaMilestone();
  const update = useUpdateMediaMilestone();
  const pending = create.isPending || update.isPending;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const toggleChannel = (ch) => {
    setForm((f) => ({
      ...f,
      channels: f.channels.includes(ch) ? f.channels.filter((c) => c !== ch) : [...f.channels, ch],
    }));
  };

  const validate = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'Title is required.';
    if (!form.milestoneDate) errs.milestoneDate = 'Milestone date is required.';
    if (form.linkUrl && !URL_RE.test(form.linkUrl)) errs.linkUrl = 'Must start with http:// or https://';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async () => {
    setApiError('');
    if (!validate()) return;
    const body = {
      title: form.title.trim(),
      description: form.description || undefined,
      channels: form.channels,
      linkUrl: form.linkUrl || undefined,
      milestoneDate: form.milestoneDate,
      relatedSessionId: form.relatedSessionId || undefined,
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
      title={entity ? 'Edit milestone' : 'Add milestone'}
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
        <Input value={form.title} onChange={set('title')} placeholder="Speaker lineup reveal" autoFocus />
      </Field>
      <Field label="Description">
        <Textarea value={form.description} onChange={set('description')} />
      </Field>
      <Field label="Channels" hint="Select every platform this milestone covers">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {MILESTONE_CHANNELS.map((ch) => (
            <FilterPill key={ch} label={ch} active={form.channels.includes(ch)} onClick={() => toggleChannel(ch)} />
          ))}
        </div>
      </Field>
      <Field label="Link" error={errors.linkUrl} hint="Validated live against the URL before saving">
        <Input value={form.linkUrl} onChange={set('linkUrl')} placeholder="https://…" />
      </Field>
      <Field label="Milestone date" required error={errors.milestoneDate}>
        <Input type="date" value={form.milestoneDate} onChange={set('milestoneDate')} />
      </Field>
      <Field label="Related session">
        <Select value={form.relatedSessionId} onChange={set('relatedSessionId')}>
          <option value="">None</option>
          {(sessions.data?.sessions || []).map((se) => <option key={se.id} value={se.id}>{se.title}</option>)}
        </Select>
      </Field>
    </Drawer>
  );
}

function CalendarTab({ query, setQuery, canWrite, canDelete }) {
  const milestones = useMediaMilestones();
  const statusMutation = useUpdateMediaMilestoneStatus();
  const deleteMutation = useDeleteMediaMilestone();
  const [statusFilter, setStatusFilter] = useState('');
  const [drawer, setDrawer] = useState(null); // { entity: object|null } | null

  const list = milestones.data || [];
  const filtered = list
    .filter((m) => (query ? m.title.toLowerCase().includes(query.toLowerCase()) : true))
    .filter((m) => (statusFilter ? m.status === statusFilter : true));

  const sorted = [...filtered].sort((a, b) => {
    if (!a.milestoneDate) return 1;
    if (!b.milestoneDate) return -1;
    return a.milestoneDate.localeCompare(b.milestoneDate);
  });

  const { page, setPage, pageCount, pageItems, total } = usePagination(sorted, 10);

  return (
    <>
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="Search milestones…" />
        <FilterSelect value={statusFilter} onChange={setStatusFilter} width={150}>
          <option value="">All statuses</option>
          {MILESTONE_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
        </FilterSelect>
        <Spacer />
        {canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add milestone</Button> : null}
      </Toolbar>

      {milestones.isError ? (
        <EmptyState
          title="Couldn't load the campaign calendar"
          sub={apiErrorMessage(milestones.error)}
          action={<Button variant="subtle" onClick={() => milestones.refetch()}>Retry</Button>}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {milestones.isLoading ? (
            <SkeletonRows />
          ) : pageItems.length === 0 ? (
            <EmptyState
              title={query || statusFilter ? 'No milestones match your search' : 'No campaign milestones yet'}
              action={!query && !statusFilter && canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add milestone</Button> : null}
            />
          ) : (
            pageItems.map((m) => (
              <MilestoneRow
                key={m.id}
                milestone={m}
                canWrite={canWrite}
                canDelete={canDelete}
                statusMutation={statusMutation}
                onEdit={() => setDrawer({ entity: m })}
                onDelete={() => deleteMutation.mutate({ id: m.id })}
              />
            ))
          )}
        </Card>
      )}

      <Pagination page={page} pageCount={pageCount} onChange={setPage} total={total} pageSize={10} />

      {drawer ? <MilestoneDrawer entity={drawer.entity} onClose={() => setDrawer(null)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function MediaView() {
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const searchParams = useSearchParams();

  const [tab, setTab] = useState('assets');
  const [query, setQuery] = useState(() => searchParams.get('q') || '');

  const capabilities = useAuthStore((s) => s.capabilities);
  const mediaAssets = useMediaAssets();
  const mediaMilestones = useMediaMilestones();

  const canWrite = can(role, 'media.write', capabilities);
  const canDelete = can(role, 'media.delete', capabilities);

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        title="Media & PR Campaign Matrix"
        sub={`${mediaAssets.data?.length || 0} assets · ${mediaMilestones.data?.length || 0} calendar items`}
      />

      <Tabs
        tabs={[
          { id: 'assets', label: 'Assets', count: (mediaAssets.data || []).length },
          { id: 'calendar', label: 'Campaign Calendar', count: (mediaMilestones.data || []).length },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'assets' ? (
        <AssetsTab query={query} setQuery={setQuery} canWrite={canWrite} canDelete={canDelete} />
      ) : (
        <CalendarTab query={query} setQuery={setQuery} canWrite={canWrite} canDelete={canDelete} />
      )}
    </motion.div>
  );
}
