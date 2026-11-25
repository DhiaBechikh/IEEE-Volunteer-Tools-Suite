'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp } from '@/lib/theme';
import { can } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import {
  useComplianceDeadlines, useCreateComplianceDeadline, useUpdateComplianceDeadline,
  useUpdateComplianceStatus, useDeleteComplianceDeadline,
  useUsers, useDepartments, apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Textarea, Select, StatusPill,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import { Toolbar, SearchInput, FilterSelect, SortSelect, Spacer } from '@/components/ui/Toolbar';
import { usePagination, Pagination } from '@/components/ui/Pagination';
import Drawer from '@/components/ui/Drawer';

const CATEGORIES = ['UNIVERSITY_APPROVAL', 'INSURANCE', 'VENUE_CONTRACT', 'PERMIT', 'OTHER'];
const STATUSES = ['PENDING', 'SUBMITTED', 'APPROVED', 'AT_RISK', 'MISSED'];

const SORT_OPTIONS = [
  { value: 'due', label: 'Due date (soonest)' },
  { value: 'created', label: 'Recently added' },
];

const humanize = (v) => (v || '').replace(/_/g, ' ');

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

// Compact top strip mirroring FinanceView's header stat-card visual style —
// label in C.sub, big number in the shared FONT family. Always computed off
// the full unfiltered list so the pit-wall snapshot doesn't lie when the
// toolbar filters are narrowed.
function StatStrip({ deadlines }) {
  const atRiskCount = deadlines.filter((d) => d.isAtRisk).length;
  const overdueCount = deadlines.filter((d) => d.isOverdue).length;

  const tiles = [
    { label: 'At Risk', value: atRiskCount, color: C.orange },
    { label: 'Overdue', value: overdueCount, color: C.danger },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 12, marginBottom: 20 }}>
      {tiles.map((t) => (
        <Card key={t.label} style={{ padding: 16 }}>
          <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.sub, marginBottom: 6 }}>{t.label}</div>
          <div style={{ fontFamily: FONT, fontSize: 20, fontWeight: 600, color: t.color }}>{t.value}</div>
        </Card>
      ))}
    </div>
  );
}

const EMPTY_FORM = {
  title: '', category: 'OTHER', dueDate: '', ownerUserId: '', departmentId: '', notes: '',
};

export default function ComplianceView({ embedded = false }) {
  const user = useAuthStore((s) => s.user);
  const capabilities = useAuthStore((s) => s.capabilities);
  const canWrite = can(user?.role, 'compliance.write', capabilities);
  const canDelete = can(user?.role, 'compliance.delete', capabilities);

  const deadlinesQuery = useComplianceDeadlines();
  const createDeadline = useCreateComplianceDeadline();
  const updateDeadline = useUpdateComplianceDeadline();
  const updateStatus = useUpdateComplianceStatus();
  const deleteDeadline = useDeleteComplianceDeadline();

  // SUPER_ADMIN-only server-side — degrades to an empty option list rather
  // than crashing for every other role.
  const usersQuery = useUsers();
  const departmentsQuery = useDepartments();

  const [q, setQ] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('due');

  const [drawer, setDrawer] = useState(null); // null | { mode: 'create' | 'edit', item? }
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const deadlines = deadlinesQuery.data || [];

  const list = useMemo(() => {
    let rows = deadlines;
    if (q) {
      const lq = q.toLowerCase();
      rows = rows.filter((d) => d.title?.toLowerCase().includes(lq));
    }
    if (categoryFilter) rows = rows.filter((d) => d.category === categoryFilter);
    if (statusFilter) rows = rows.filter((d) => d.status === statusFilter);

    if (sort === 'due') rows = [...rows].sort((a, b) => new Date(a.dueDate || 0) - new Date(b.dueDate || 0));
    if (sort === 'created') rows = [...rows].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return rows;
  }, [deadlines, q, categoryFilter, statusFilter, sort]);

  const { page, setPage, pageItems, pageCount, total } = usePagination(list, 15);

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormError('');
    setDrawer({ mode: 'create' });
  }

  function openEdit(item) {
    setForm({
      title: item.title || '',
      category: item.category || 'OTHER',
      dueDate: item.dueDate || '',
      ownerUserId: item.ownerUserId || '',
      departmentId: item.departmentId || '',
      notes: item.notes || '',
    });
    setFormError('');
    setDrawer({ mode: 'edit', item });
  }

  async function handleSubmit() {
    setFormError('');
    try {
      if (!form.title) { setFormError('Title is required'); return; }
      if (!form.dueDate) { setFormError('Due date is required'); return; }
      if (drawer.mode === 'create') {
        await createDeadline.mutateAsync(form);
      } else {
        await updateDeadline.mutateAsync({ id: drawer.item.id, ...form });
      }
      setDrawer(null);
    } catch (err) {
      setFormError(apiErrorMessage(err));
    }
  }

  const setF = (k) => (e) => {
    const val = e.target.value;
    setForm((f) => ({ ...f, [k]: val }));
  };

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        embedded={embedded}
        title="Risk & Compliance Tracker"
        sub={`${deadlines.length} tracked deadlines`}
        actions={
          canWrite ? (
            <Button variant="primary" onClick={openCreate}>+ New deadline</Button>
          ) : null
        }
      />

      <StatStrip deadlines={deadlines} />

      <Toolbar>
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search deadline title..." />
        <FilterSelect value={categoryFilter} onChange={setCategoryFilter} width={180}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{humanize(c)}</option>
          ))}
        </FilterSelect>
        <FilterSelect value={statusFilter} onChange={setStatusFilter} width={150}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{humanize(s)}</option>
          ))}
        </FilterSelect>
        <Spacer />
        <SortSelect value={sort} onChange={setSort} options={SORT_OPTIONS} />
      </Toolbar>

      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {deadlinesQuery.isLoading && <SkeletonRows />}
        {!deadlinesQuery.isLoading && list.length === 0 && (
          <Card>
            <EmptyState
              title="No deadlines found"
              sub="Track a university approval, insurance certificate, venue contract window, or permit"
              action={canWrite ? <Button variant="primary" onClick={openCreate}>+ New deadline</Button> : null}
            />
          </Card>
        )}

        {pageItems.map((d) => {
          const accent = d.isOverdue ? C.danger : d.isAtRisk ? C.orange : null;
          return (
            <Card
              key={d.id}
              style={{
                padding: '14px 18px',
                borderLeft: accent ? `3px solid ${accent}` : undefined,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: FONT, fontSize: 15, fontWeight: 600, color: C.text }}>{d.title}</span>
                    <span style={{ fontSize: 10, fontWeight: 600, color: C.sub, background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: 4 }}>
                      {humanize(d.category)}
                    </span>
                    <StatusPill value={d.status} />
                  </div>

                  <div style={{ fontFamily: FONT, fontSize: 12, color: C.sub, marginTop: 4, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <span>Due {d.dueDate || 'TBD'}</span>
                    {d.isOverdue ? (
                      <span style={{ color: C.danger, fontWeight: 700 }}>⚠ OVERDUE</span>
                    ) : d.isAtRisk ? (
                      <span style={{ color: C.orange, fontWeight: 700 }}>⚠ AT RISK</span>
                    ) : null}
                    {d.ownerName && <span>Owner: {d.ownerName}</span>}
                    {d.departmentName && <span>Dept: {d.departmentName}</span>}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                  {canWrite && (
                    <Select
                      small
                      value={d.status}
                      onChange={(e) => updateStatus.mutate({ id: d.id, status: e.target.value })}
                      style={{ width: 140, padding: '5px 8px', fontSize: 12 }}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{humanize(s)}</option>
                      ))}
                    </Select>
                  )}
                  {canWrite && (
                    <Button variant="ghost" small onClick={() => openEdit(d)}>Edit</Button>
                  )}
                  {canDelete && (
                    <DeleteButton onConfirm={() => deleteDeadline.mutate({ id: d.id })} />
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Pagination page={page} pageCount={pageCount} total={total} pageSize={15} onChange={setPage} />

      {/* Create / Edit Drawer */}
      <Drawer
        open={!!drawer}
        title={drawer?.mode === 'create' ? 'New deadline' : `Edit — ${drawer?.item?.title || ''}`}
        onClose={() => setDrawer(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDrawer(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={createDeadline.isPending || updateDeadline.isPending}
              onClick={handleSubmit}
            >
              {drawer?.mode === 'create' ? 'Create deadline' : 'Save changes'}
            </Button>
          </>
        }
      >
        <Field label="Title" required error={formError && !form.title ? formError : ''}>
          <Input value={form.title} onChange={setF('title')} placeholder="e.g. University venue-use approval" />
        </Field>

        <Field label="Category">
          <Select value={form.category} onChange={setF('category')}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{humanize(c)}</option>
            ))}
          </Select>
        </Field>

        <Field label="Due Date" required error={formError && !form.dueDate ? formError : ''}>
          <Input type="date" value={form.dueDate} onChange={setF('dueDate')} />
        </Field>

        <Field label="Owner" hint={!usersQuery.data?.length ? 'Only visible/assignable by SUPER_ADMIN' : undefined}>
          <Select value={form.ownerUserId} onChange={setF('ownerUserId')}>
            <option value="">Unassigned</option>
            {(usersQuery.data || []).map((u) => (
              <option key={u.id} value={u.id}>{u.fullName}</option>
            ))}
          </Select>
        </Field>

        <Field label="Department">
          <Select value={form.departmentId} onChange={setF('departmentId')}>
            <option value="">No department</option>
            {(departmentsQuery.data || []).map((dep) => (
              <option key={dep.id} value={dep.id}>{dep.name}</option>
            ))}
          </Select>
        </Field>

        <Field label="Notes">
          <Textarea value={form.notes} onChange={setF('notes')} placeholder="Submission portal, contact, reference number..." />
        </Field>

        {formError && (
          <div style={{ fontFamily: FONT, fontSize: 12, color: C.danger, marginTop: 8 }}>{formError}</div>
        )}
      </Drawer>
    </motion.div>
  );
}
