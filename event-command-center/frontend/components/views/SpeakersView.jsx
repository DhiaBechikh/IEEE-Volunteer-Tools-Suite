'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp } from '@/lib/theme';
import { can } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import {
  useSpeakers, useCreateSpeaker, useUpdateSpeaker, useUpdateSpeakerStatus, useDeleteSpeaker,
  apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Textarea, Select, StatusPill,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import { Toolbar, FilterPill, SortSelect, Spacer } from '@/components/ui/Toolbar';
import { usePagination, Pagination } from '@/components/ui/Pagination';
import Drawer from '@/components/ui/Drawer';

const STATUS_OPTIONS = ['INVITED', 'CONFIRMED', 'DECLINED', 'CANCELLED', 'COMPLETED'];
const URL_RE = /^https?:\/\//i;
const SORT_OPTIONS = [
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'status', label: 'Status' },
  { value: 'links', label: 'Most links' },
];

function linkCount(sp) {
  return [sp.linkedin, sp.scholarUrl, sp.portfolioUrl].filter(Boolean).length;
}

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

function LinkGlyph({ href, label }) {
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      style={{ fontSize: 11, color: C.faint, textDecoration: 'none', fontFamily: FONT }}
      onMouseEnter={(e) => (e.currentTarget.style.color = C.blue)}
      onMouseLeave={(e) => (e.currentTarget.style.color = C.faint)}
    >
      {label}
    </a>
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

function emptyForm(sp) {
  return {
    fullName: sp?.name || '',
    email: sp?.email || '',
    phone: sp?.phone || '',
    organization: sp?.organization || '',
    jobTitle: sp?.jobTitle || '',
    bio: sp?.bio || '',
    linkedinUrl: sp?.linkedin || '',
    googleScholarUrl: sp?.scholarUrl || '',
    portfolioUrl: sp?.portfolioUrl || '',
  };
}

function SpeakerDrawer({ entity, onClose }) {
  const [form, setForm] = useState(() => emptyForm(entity));
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const create = useCreateSpeaker();
  const update = useUpdateSpeaker();
  const pending = create.isPending || update.isPending;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const validate = () => {
    const errs = {};
    if (!form.fullName.trim()) errs.fullName = 'Full name is required.';
    ['linkedinUrl', 'googleScholarUrl', 'portfolioUrl'].forEach((k) => {
      if (form[k] && !URL_RE.test(form[k])) errs[k] = 'Must start with http:// or https://';
    });
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async () => {
    setApiError('');
    if (!validate()) return;
    const body = {
      fullName: form.fullName.trim(),
      email: form.email || undefined,
      phone: form.phone || undefined,
      organization: form.organization || undefined,
      jobTitle: form.jobTitle || undefined,
      bio: form.bio || undefined,
      linkedinUrl: form.linkedinUrl || undefined,
      googleScholarUrl: form.googleScholarUrl || undefined,
      portfolioUrl: form.portfolioUrl || undefined,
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
      title={entity ? 'Edit speaker' : 'Add speaker'}
      onClose={onClose}
      footer={
        <>
          {apiError ? (
            <div style={{ flex: 1, fontSize: 12, color: C.danger, alignSelf: 'center' }}>{apiError}</div>
          ) : null}
          <Button variant="subtle" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={pending} onClick={submit}>
            {pending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <Field label="Full name" required error={errors.fullName}>
        <Input value={form.fullName} onChange={set('fullName')} placeholder="Dr. Nadia Chaabane" autoFocus />
      </Field>
      <Field label="Email">
        <Input type="email" value={form.email} onChange={set('email')} placeholder="speaker@example.org" />
      </Field>
      <Field label="Phone">
        <Input value={form.phone} onChange={set('phone')} />
      </Field>
      <Field label="Organization">
        <Input value={form.organization} onChange={set('organization')} placeholder="Tech Institute" />
      </Field>
      <Field label="Job title">
        <Input value={form.jobTitle} onChange={set('jobTitle')} placeholder="Associate Professor, EE" />
      </Field>
      <Field label="Bio">
        <Textarea value={form.bio} onChange={set('bio')} />
      </Field>
      <Field label="LinkedIn URL" error={errors.linkedinUrl} hint="Validated live against the URL before saving">
        <Input value={form.linkedinUrl} onChange={set('linkedinUrl')} placeholder="https://linkedin.com/in/…" />
      </Field>
      <Field label="Google Scholar URL" error={errors.googleScholarUrl} hint="Validated live against the URL before saving">
        <Input value={form.googleScholarUrl} onChange={set('googleScholarUrl')} placeholder="https://scholar.google.com/…" />
      </Field>
      <Field label="Portfolio URL" error={errors.portfolioUrl} hint="Validated live against the URL before saving">
        <Input value={form.portfolioUrl} onChange={set('portfolioUrl')} placeholder="https://…" />
      </Field>
    </Drawer>
  );
}

export default function SpeakersView({ embedded = false }) {
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const capabilities = useAuthStore((s) => s.capabilities);
  const speakers = useSpeakers();
  const statusMutation = useUpdateSpeakerStatus();
  const deleteMutation = useDeleteSpeaker();
  const searchParams = useSearchParams();

  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState(null); // null = "All"
  const [sort, setSort] = useState('name');
  const [drawer, setDrawer] = useState(null); // { entity: object|null } | null

  const list = speakers.data || [];
  const filtered = list
    .filter((s) => (query ? `${s.name} ${s.organization}`.toLowerCase().includes(query.toLowerCase()) : true))
    .filter((s) => (statusFilter ? s.status === statusFilter : true));

  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'status') return (a.status || '').localeCompare(b.status || '');
    if (sort === 'links') return linkCount(b) - linkCount(a);
    return (a.name || '').localeCompare(b.name || '');
  });

  const { page, setPage, pageCount, pageItems, total } = usePagination(sorted, 10);

  const confirmedCount = list.filter((s) => s.status === 'CONFIRMED').length;
  const canWrite = can(role, 'speakers.write', capabilities);
  const canDelete = can(role, 'speakers.delete', capabilities);

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        embedded={embedded}
        title="Speakers"
        sub={`${confirmedCount} of ${list.length} confirmed`}
      />

      <Toolbar>
        <Input
          placeholder="Search…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ width: 200 }}
        />
        <FilterPill active={!statusFilter} onClick={() => setStatusFilter(null)}>All</FilterPill>
        {STATUS_OPTIONS.map((s) => (
          <FilterPill key={s} active={statusFilter === s} onClick={() => setStatusFilter(statusFilter === s ? null : s)}>
            {s.replace(/_/g, ' ')}
          </FilterPill>
        ))}
        <SortSelect value={sort} onChange={setSort} options={SORT_OPTIONS} />
        <Spacer />
        {canWrite ? (
          <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add speaker</Button>
        ) : null}
      </Toolbar>

      {speakers.isError ? (
        <EmptyState
          title="Couldn't load speakers"
          sub={apiErrorMessage(speakers.error)}
          action={<Button variant="subtle" onClick={() => speakers.refetch()}>Retry</Button>}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {speakers.isLoading ? (
            <SkeletonRows />
          ) : pageItems.length === 0 ? (
            <EmptyState
              title={query || statusFilter ? 'No speakers match your search' : 'No speakers yet'}
              action={!query && !statusFilter && canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add speaker</Button> : null}
            />
          ) : (
            pageItems.map((sp) => (
              <Row key={sp.id} onClick={canWrite ? () => setDrawer({ entity: sp }) : undefined}>
                <span
                  style={{
                    width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
                    background: C.blueDim, border: `1px solid ${C.border}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 10, fontWeight: 600, color: C.blue,
                  }}
                >
                  {sp.initials}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {sp.name}
                  </span>
                  <span style={{ display: 'block', fontSize: 11.5, color: C.faint, marginTop: 2 }}>
                    {[sp.organization, sp.jobTitle].filter(Boolean).join(' · ') || '—'}
                  </span>
                </span>
                <span style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <LinkGlyph href={sp.linkedin} label="in" />
                  <LinkGlyph href={sp.scholarUrl} label="GS" />
                  <LinkGlyph href={sp.portfolioUrl} label="PF" />
                </span>
                <span style={{ width: 96, flexShrink: 0 }}>
                  <StatusPill value={sp.status} />
                </span>
                {canWrite ? (
                  <span onClick={(e) => e.stopPropagation()} style={{ flexShrink: 0 }}>
                    <Select
                      small
                      value={sp.status}
                      onChange={(e) => statusMutation.mutate({ id: sp.id, status: e.target.value })}
                      style={{ width: 130, padding: '5px 8px', fontSize: 12 }}
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                      ))}
                    </Select>
                  </span>
                ) : null}
                {canWrite ? (
                  <Button variant="subtle" small onClick={(e) => { e.stopPropagation(); setDrawer({ entity: sp }); }}>Edit</Button>
                ) : null}
                {canDelete ? (
                  <DeleteButton onConfirm={() => deleteMutation.mutate({ id: sp.id })} />
                ) : null}
              </Row>
            ))
          )}
        </Card>
      )}

      <Pagination page={page} pageCount={pageCount} onChange={setPage} total={total} pageSize={10} />

      {drawer ? (
        <SpeakerDrawer entity={drawer.entity} onClose={() => setDrawer(null)} />
      ) : null}
    </motion.div>
  );
}
