'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { C, FONT, SPRING, fadeUp } from '@/lib/theme';
import { Sparkline } from '@/components/ui/Sparkline';
import ExportButton from '@/components/ui/ExportButton';
import { can, canNav } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import { apiFetch } from '@/lib/api';
import { DEFAULT_CURRENCY, formatMoney } from '@/lib/mappers';
import {
  useSponsorships, useSponsors, useTiers,
  useCreateSponsor, useCreateSponsorship, useUpdateSponsorship, useUpdateSponsorshipStatus, useDeleteSponsorship,
  useExpenses, useExpenseCategories, useDepartments,
  useCreateExpenseCategory, useCreateExpense, useUpdateExpense, useUpdateExpenseStatus, useDeleteExpense,
  useFinanceSummary,
  apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Textarea, Select, StatusPill,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import { Toolbar, SearchInput, FilterSelect, Spacer } from '@/components/ui/Toolbar';
import Tabs from '@/components/ui/Tabs';
import { usePagination, Pagination } from '@/components/ui/Pagination';
import Drawer from '@/components/ui/Drawer';
import LeadsView from '@/components/views/LeadsView';
import ProcurementView from '@/components/views/ProcurementView';

const URL_RE = /^https?:\/\//i;
// Local calendar date, not UTC — toISOString() shifts the date near midnight
// for any timezone not exactly at UTC+0 (see AUDIT.md DATE off-by-one).
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Planned-vs-actual burn series for the F1 telemetry-style micro-chart:
// "planned" is a straight-line reference from 0 to the secured budget,
// spanning from the first paid expense to event day (the naive but honest
// "were we ever on pace" baseline — no separate planning-phase schedule
// exists in the schema to compare against). "actual" is the real cumulative
// PAID total at each of those same points in time.
function buildBurnSeries(expenses, secured, eventStartDate, buckets = 10) {
  const paid = (expenses || [])
    .filter((e) => e.status === 'PAID' && e.paidDate)
    .map((e) => ({ t: new Date(e.paidDate).getTime(), amount: e.amount }))
    .sort((a, b) => a.t - b.t);

  if (paid.length < 2 || !eventStartDate || !secured) return { actual: [], planned: [] };

  const start = paid[0].t;
  const end = new Date(eventStartDate).getTime();
  if (!(end > start)) return { actual: [], planned: [] };

  const actual = [];
  const planned = [];
  for (let i = 0; i <= buckets; i++) {
    const t = start + ((end - start) * i) / buckets;
    actual.push(paid.filter((p) => p.t <= t).reduce((sum, p) => sum + p.amount, 0));
    planned.push((secured * i) / buckets);
  }
  return { actual, planned };
}

const SPONSORSHIP_STATUSES = ['PROSPECT', 'APPLIED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'FULFILLED'];
const SPONSORSHIP_STATUS_LABEL = {
  PROSPECT: 'Prospect',
  APPLIED: 'Applied',
  UNDER_REVIEW: 'Under Review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
  FULFILLED: 'Funds Received',
};

const EXPENSE_STATUSES = ['PLANNED', 'APPROVED', 'PAID', 'CANCELLED'];

// ---------------------------------------------------------------------------
// Shared bits (mirrors TasksView.jsx / SpeakersView.jsx house patterns)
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

function Checkbox({ done, onToggle }) {
  return (
    <motion.button
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      whileTap={{ scale: 0.9 }}
      style={{
        width: 16, height: 16, borderRadius: 5, flexShrink: 0,
        border: `1px solid ${done ? C.blue : C.border}`,
        background: done ? C.blue : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', padding: 0,
      }}
    >
      {done ? <span style={{ fontSize: 10, color: '#00202F', lineHeight: 1 }}>✓</span> : null}
    </motion.button>
  );
}

// Power-user macro bar for bulk expense approval/payment runs — mirrors
// TasksView.jsx's BulkActionBar.
function BulkActionBar({ count, pending, onSetStatus, onDelete, onClear }) {
  const [bulkStatus, setBulkStatus] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
        padding: '8px 12px', marginBottom: 12, borderRadius: 8,
        background: C.blueDim, border: `1px solid rgba(0,171,252,0.35)`,
      }}
    >
      <span style={{ fontSize: 12.5, fontWeight: 600, color: C.blue }}>{count} selected</span>
      <Select
        value={bulkStatus}
        onChange={(e) => setBulkStatus(e.target.value)}
        style={{ width: 150, padding: '5px 8px', fontSize: 12 }}
      >
        <option value="">Set status…</option>
        {EXPENSE_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
      </Select>
      <Button
        variant="ghost"
        small
        disabled={pending || !bulkStatus}
        onClick={() => { onSetStatus(bulkStatus); setBulkStatus(''); }}
      >
        Apply
      </Button>
      <Button
        variant="danger"
        small
        disabled={pending}
        onClick={() => {
          if (confirmingDelete) { onDelete(); setConfirmingDelete(false); }
          else { setConfirmingDelete(true); setTimeout(() => setConfirmingDelete(false), 3000); }
        }}
      >
        {confirmingDelete ? 'Confirm delete?' : 'Delete selected'}
      </Button>
      <Spacer />
      <Button variant="subtle" small onClick={onClear}>Clear</Button>
    </div>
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

// ---------------------------------------------------------------------------
// Summary strip + burn-down
// ---------------------------------------------------------------------------

function SummaryStrip({ summary, expenses }) {
  const s = summary || {};
  const currency = s.currency || DEFAULT_CURRENCY;
  const secured = s.secured || 0;
  const paid = s.paid || 0;
  const netBalance = s.netBalance || 0;
  const projectedNetBalance = s.projectedNetBalance || 0;
  const spentPct = Math.min(100, (paid / (secured || 1)) * 100);
  const overflow = projectedNetBalance < 0;

  const eventStartDate = process.env.NEXT_PUBLIC_EVENT_START_DATE;
  const { actual, planned } = useMemo(
    () => buildBurnSeries(expenses, secured, eventStartDate),
    [expenses, secured, eventStartDate]
  );
  const aheadOfPlan = actual.length > 1 && actual[actual.length - 1] <= planned[planned.length - 1];

  const tiles = [
    { label: 'Secured income', value: formatMoney(secured, currency), color: C.orange },
    { label: 'Total expenses (paid)', value: formatMoney(paid, currency), color: C.orange },
    { label: 'Net balance', value: formatMoney(netBalance, currency), color: netBalance >= 0 ? C.blue : C.orange },
    { label: 'Projected net (incl. pipeline & committed)', value: formatMoney(projectedNetBalance, currency), color: C.text },
  ];

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 12 }}>
        {tiles.map((t) => (
          <Card key={t.label} style={{ padding: 16 }}>
            <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.sub, marginBottom: 6 }}>{t.label}</div>
            <div style={{ fontFamily: FONT, fontSize: 20, fontWeight: 600, color: t.color }}>{t.value}</div>
          </Card>
        ))}
      </div>
      <Card style={{ padding: 16, marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: FONT, fontSize: 11.5, color: C.sub, marginBottom: 8 }}>
          <span>Burn-down</span>
          <span>{formatMoney(paid, currency)} / {formatMoney(secured, currency)} spent</span>
        </div>
        <div style={{ height: 8, borderRadius: 4, background: 'rgba(255,255,255,0.06)', overflow: 'hidden', display: 'flex' }}>
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${spentPct}%` }}
            transition={SPRING.soft}
            style={{ height: '100%', background: C.blue }}
          />
        </div>
        {overflow ? (
          <div style={{ fontFamily: FONT, fontSize: 11, color: C.orange, marginTop: 8 }}>
            Projected balance runs negative once pipeline &amp; committed expenses land — {formatMoney(projectedNetBalance, currency)}.
          </div>
        ) : null}

        {actual.length > 1 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.borderSoft}` }}>
            <Sparkline actual={actual} planned={planned} width={180} height={36} />
            <div>
              <div style={{ fontFamily: FONT, fontSize: 11.5, fontWeight: 600, color: aheadOfPlan ? C.ok : C.orange }}>
                {aheadOfPlan ? 'On pace' : 'Ahead of planned burn'}
              </div>
              <div style={{ fontFamily: FONT, fontSize: 10.5, color: C.faint, marginTop: 2, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 8, height: 2, background: C.blue, display: 'inline-block' }} /> Actual spend
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 8, height: 2, background: C.faint, display: 'inline-block', borderTop: `1.5px dashed ${C.faint}` }} /> Planned pace
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </Card>
    </>
  );
}

// ---------------------------------------------------------------------------
// Income (sponsorships)
// ---------------------------------------------------------------------------

function emptySponsorshipForm(s) {
  return {
    sponsorId: s?.sponsorId || '',
    newCompanyName: '',
    newWebsiteUrl: '',
    tierId: s?.tierId || '',
    amount: s?.amount != null ? String(s.amount) : '',
    currency: s?.currency || DEFAULT_CURRENCY,
    fundingPortalUrl: s?.fundingPortalUrl || '',
    guidelinesUrl: s?.guidelinesUrl || '',
    notes: s?.notes || '',
  };
}

// fundingSource: which hub this drawer was opened from ('IEEE_FUNDING' |
// 'SPONSOR') — stamped onto newly created sponsorships so they land back in
// the same hub. Not editable on an existing entity (its hub is fixed).
function SponsorshipDrawer({ entity, onClose, fundingSource }) {
  const [form, setForm] = useState(() => emptySponsorshipForm(entity));
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const sponsors = useSponsors();
  const tiers = useTiers();
  const createSponsor = useCreateSponsor();
  const create = useCreateSponsorship();
  const update = useUpdateSponsorship();
  const pending = createSponsor.isPending || create.isPending || update.isPending;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const validate = () => {
    const errs = {};
    if (!entity) {
      if (!form.sponsorId) errs.sponsorId = 'Select a sponsor.';
      if (form.sponsorId === '__new' && !form.newCompanyName.trim()) errs.newCompanyName = 'Company name is required.';
    }
    const amt = Number(form.amount);
    if (!form.amount || !(amt > 0)) errs.amount = 'Amount must be greater than 0.';
    if (form.newWebsiteUrl && !URL_RE.test(form.newWebsiteUrl)) errs.newWebsiteUrl = 'Must start with http:// or https://';
    if (form.fundingPortalUrl && !URL_RE.test(form.fundingPortalUrl)) errs.fundingPortalUrl = 'Must start with http:// or https://';
    if (form.guidelinesUrl && !URL_RE.test(form.guidelinesUrl)) errs.guidelinesUrl = 'Must start with http:// or https://';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async () => {
    setApiError('');
    if (!validate()) return;
    try {
      const body = {
        tierId: form.tierId || undefined,
        amount: Number(form.amount),
        currency: (form.currency || DEFAULT_CURRENCY).trim(),
        fundingPortalUrl: form.fundingPortalUrl || undefined,
        guidelinesUrl: form.guidelinesUrl || undefined,
        notes: form.notes || undefined,
      };
      if (entity) {
        await update.mutateAsync({ id: entity.id, ...body });
      } else {
        body.fundingSource = fundingSource || 'SPONSOR';
        let sponsorId = form.sponsorId;
        if (sponsorId === '__new') {
          const created = await createSponsor.mutateAsync({
            companyName: form.newCompanyName.trim(),
            websiteUrl: form.newWebsiteUrl || undefined,
          });
          sponsorId = created.id;
        }
        await create.mutateAsync({ sponsorId, ...body });
      }
      onClose();
    } catch (err) {
      setApiError(apiErrorMessage(err));
    }
  };

  return (
    <Drawer
      open
      title={entity ? 'Edit sponsorship' : 'Add sponsorship'}
      onClose={onClose}
      footer={
        <>
          {apiError ? <div style={{ flex: 1, fontSize: 12, color: C.danger, alignSelf: 'center' }}>{apiError}</div> : null}
          <Button variant="subtle" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={pending} onClick={submit}>{pending ? 'Saving…' : 'Save'}</Button>
        </>
      }
    >
      {entity ? (
        <Field label="Sponsor">
          <Input value={entity.sponsorName} disabled style={{ color: C.faint }} />
        </Field>
      ) : (
        <>
          <Field label="Sponsor" required error={errors.sponsorId}>
            <Select value={form.sponsorId} onChange={set('sponsorId')} autoFocus>
              <option value="">Select sponsor…</option>
              {sponsors.data?.map((sp) => (
                <option key={sp.id} value={sp.id}>{sp.name}</option>
              ))}
              <option value="__new">+ New sponsor</option>
            </Select>
          </Field>
          {form.sponsorId === '__new' ? (
            <>
              <Field label="Company name" required error={errors.newCompanyName}>
                <Input value={form.newCompanyName} onChange={set('newCompanyName')} placeholder="Acme Corp" />
              </Field>
              <Field label="Website URL" error={errors.newWebsiteUrl} hint="Validated live against the URL before saving">
                <Input value={form.newWebsiteUrl} onChange={set('newWebsiteUrl')} placeholder="https://…" />
              </Field>
            </>
          ) : null}
        </>
      )}

      <Field label="Tier">
        <Select value={form.tierId} onChange={set('tierId')}>
          <option value="">No tier</option>
          {tiers.data?.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </Select>
      </Field>

      <Field label="Amount" required error={errors.amount}>
        <Input type="number" min="0" step="0.01" value={form.amount} onChange={set('amount')} placeholder="5000" />
      </Field>

      <Field label="Currency">
        <Input value={form.currency} onChange={set('currency')} maxLength={3} style={{ width: 90 }} />
      </Field>

      <Field label="Funding portal URL" error={errors.fundingPortalUrl} hint="Validated live against the URL before saving">
        <Input value={form.fundingPortalUrl} onChange={set('fundingPortalUrl')} placeholder="https://…" />
      </Field>

      <Field label="Guidelines URL" error={errors.guidelinesUrl} hint="Validated live against the URL before saving">
        <Input value={form.guidelinesUrl} onChange={set('guidelinesUrl')} placeholder="https://…" />
      </Field>

      <Field label="Notes">
        <Textarea value={form.notes} onChange={set('notes')} />
      </Field>
    </Drawer>
  );
}

function SponsorshipRow({ s, canWrite, canDelete, onEdit, onDelete, statusMutation }) {
  return (
    <Row onClick={canWrite ? onEdit : undefined}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {s.sponsorName}
        </span>
        <span style={{ display: 'block', fontSize: 11.5, color: C.faint, marginTop: 2 }}>
          {s.tierName || 'No tier'}
        </span>
      </span>
      <span style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
        <LinkGlyph href={s.fundingPortalUrl} label="Portal" />
        <LinkGlyph href={s.guidelinesUrl} label="Guide" />
      </span>
      {canWrite ? (
        <span onClick={(e) => e.stopPropagation()} style={{ flexShrink: 0 }}>
          <Select
            small
            value={s.status}
            onChange={(e) => statusMutation.mutate({ id: s.id, status: e.target.value })}
            style={{ width: 150, padding: '5px 8px', fontSize: 12 }}
          >
            {SPONSORSHIP_STATUSES.map((st) => (
              <option key={st} value={st}>{SPONSORSHIP_STATUS_LABEL[st]}</option>
            ))}
          </Select>
        </span>
      ) : (
        <span style={{ width: 110, flexShrink: 0 }}>
          <StatusPill value={s.status} label={SPONSORSHIP_STATUS_LABEL[s.status]} />
        </span>
      )}
      <span style={{ width: 90, flexShrink: 0, textAlign: 'right', fontFamily: FONT, fontWeight: 600, color: C.orange, fontSize: 13 }}>
        {formatMoney(s.amount, s.currency)}
      </span>
      {canWrite ? <Button variant="subtle" small onClick={(e) => { e.stopPropagation(); onEdit(); }}>Edit</Button> : null}
      {canDelete ? <DeleteButton onConfirm={onDelete} /> : null}
    </Row>
  );
}

// fundingSource: which hub this list is scoped to ('IEEE_FUNDING' |
// 'SPONSOR') — the "actually-booked-in-the-ledger" half of each hub's
// Pipeline/Signed toggle. Leave unset for an unscoped, all-sources view.
function IncomeTab({ role, canWrite, canDelete, fundingSource = null }) {
  const sponsorships = useSponsorships();
  const statusMutation = useUpdateSponsorshipStatus();
  const deleteMutation = useDeleteSponsorship();
  const searchParams = useSearchParams();

  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [drawer, setDrawer] = useState(null); // { entity } | null

  const list = (sponsorships.data || []).filter((s) => !fundingSource || s.fundingSource === fundingSource);
  const filtered = list
    .filter((s) => (query ? (s.sponsorName || '').toLowerCase().includes(query.toLowerCase()) : true))
    .filter((s) => (statusFilter ? s.status === statusFilter : true));

  const { page, setPage, pageCount, pageItems, total } = usePagination(filtered, 10);

  return (
    <>
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="Search sponsors…" />
        <FilterSelect value={statusFilter} onChange={setStatusFilter}>
          <option value="">All statuses</option>
          {SPONSORSHIP_STATUSES.map((s) => (
            <option key={s} value={s}>{SPONSORSHIP_STATUS_LABEL[s]}</option>
          ))}
        </FilterSelect>
        <Spacer />
        <ExportButton
          filename="sponsorships.csv"
          rows={filtered}
          columns={[
            { key: 'sponsorName', label: 'Sponsor' },
            { key: 'tierName', label: 'Tier' },
            { key: 'amount', label: 'Amount' },
            { key: 'currency', label: 'Currency' },
            { key: 'status', label: 'Status' },
            { key: 'applicationDate', label: 'Application Date' },
            { key: 'decisionDate', label: 'Decision Date' },
          ]}
        />
        {canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add sponsorship</Button> : null}
      </Toolbar>

      {sponsorships.isError ? (
        <EmptyState
          title="Couldn't load sponsorships"
          sub={apiErrorMessage(sponsorships.error)}
          action={<Button variant="subtle" onClick={() => sponsorships.refetch()}>Retry</Button>}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {sponsorships.isLoading ? (
            <SkeletonRows />
          ) : pageItems.length === 0 ? (
            <EmptyState
              title={query || statusFilter ? 'No sponsorships match your search' : 'No sponsorships yet'}
              action={!query && !statusFilter && canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add sponsorship</Button> : null}
            />
          ) : (
            pageItems.map((s) => (
              <SponsorshipRow
                key={s.id}
                s={s}
                canWrite={canWrite}
                canDelete={canDelete}
                onEdit={() => setDrawer({ entity: s })}
                onDelete={() => deleteMutation.mutate({ id: s.id })}
                statusMutation={statusMutation}
              />
            ))
          )}
        </Card>
      )}

      <Pagination page={page} pageCount={pageCount} onChange={setPage} total={total} pageSize={10} />

      {drawer ? <SponsorshipDrawer entity={drawer.entity} fundingSource={fundingSource} onClose={() => setDrawer(null)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

function emptyExpenseForm(e) {
  return {
    title: e?.title || '',
    description: e?.description || '',
    categoryId: e?.categoryId || '',
    newCategoryName: '',
    departmentId: e?.departmentId || '',
    vendor: e?.vendor || '',
    amount: e?.amount != null ? String(e.amount) : '',
    currency: e?.currency || DEFAULT_CURRENCY,
    dueDate: e?.dueDate || '',
  };
}

function ExpenseDrawer({ entity, onClose }) {
  const [form, setForm] = useState(() => emptyExpenseForm(entity));
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const categories = useExpenseCategories();
  const departments = useDepartments();
  const createCategory = useCreateExpenseCategory();
  const create = useCreateExpense();
  const update = useUpdateExpense();
  const pending = createCategory.isPending || create.isPending || update.isPending;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const validate = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'Title is required.';
    if (form.categoryId === '__new' && !form.newCategoryName.trim()) errs.newCategoryName = 'Category name is required.';
    const amt = Number(form.amount);
    if (!form.amount || !(amt > 0)) errs.amount = 'Amount must be greater than 0.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async () => {
    setApiError('');
    if (!validate()) return;
    try {
      let categoryId = form.categoryId || undefined;
      if (categoryId === '__new') {
        const created = await createCategory.mutateAsync({ name: form.newCategoryName.trim() });
        categoryId = created.id;
      }
      const body = {
        title: form.title.trim(),
        description: form.description || undefined,
        categoryId: categoryId || undefined,
        departmentId: form.departmentId || undefined,
        vendor: form.vendor || undefined,
        amount: Number(form.amount),
        currency: (form.currency || DEFAULT_CURRENCY).trim(),
        dueDate: form.dueDate || undefined,
      };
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
      title={entity ? 'Edit expense' : 'Add expense'}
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
        <Input value={form.title} onChange={set('title')} placeholder="Stage & AV rental" autoFocus />
      </Field>
      <Field label="Description">
        <Textarea value={form.description} onChange={set('description')} />
      </Field>
      <Field label="Category" error={errors.newCategoryName}>
        <Select value={form.categoryId} onChange={set('categoryId')}>
          <option value="">No category</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
          <option value="__new">+ New category</option>
        </Select>
      </Field>
      {form.categoryId === '__new' ? (
        <Field label="New category name" required error={errors.newCategoryName}>
          <Input value={form.newCategoryName} onChange={set('newCategoryName')} placeholder="Catering" />
        </Field>
      ) : null}
      <Field label="Department">
        <Select value={form.departmentId} onChange={set('departmentId')}>
          <option value="">No department</option>
          {departments.data?.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Vendor">
        <Input value={form.vendor} onChange={set('vendor')} placeholder="Vendor name" />
      </Field>
      <Field label="Amount" required error={errors.amount}>
        <Input type="number" min="0" step="0.01" value={form.amount} onChange={set('amount')} placeholder="1200" />
      </Field>
      <Field label="Currency">
        <Input value={form.currency} onChange={set('currency')} maxLength={3} style={{ width: 90 }} />
      </Field>
      <Field label="Due date">
        <Input type="date" value={form.dueDate} onChange={set('dueDate')} />
      </Field>
    </Drawer>
  );
}

function ExpenseRow({ e, canWrite, canDelete, selected, onToggleSelect, onEdit, onDelete, statusMutation }) {
  const overdue = e.dueDate && e.dueDate < today() && !['PAID', 'CANCELLED'].includes(e.status);
  return (
    <Row onClick={canWrite ? onEdit : undefined}>
      {canWrite ? <Checkbox done={selected} onToggle={onToggleSelect} /> : null}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {e.title}
        </span>
        <span style={{ display: 'block', fontSize: 11.5, color: C.faint, marginTop: 2 }}>
          {[e.vendor, e.categoryName].filter(Boolean).join(' · ') || '—'}
        </span>
      </span>
      {e.departmentName ? (
        <span style={{ fontSize: 11, color: C.sub, flexShrink: 0 }}>{e.departmentName}</span>
      ) : null}
      {e.dueDate ? (
        <span style={{ fontSize: 11.5, color: overdue ? C.orange : C.faint, flexShrink: 0 }}>{e.dueDate}</span>
      ) : null}
      {canWrite ? (
        <span onClick={(ev) => ev.stopPropagation()} style={{ flexShrink: 0 }}>
          <Select
            small
            value={e.status}
            onChange={(ev) => statusMutation.mutate({ id: e.id, status: ev.target.value })}
            style={{ width: 120, padding: '5px 8px', fontSize: 12 }}
          >
            {EXPENSE_STATUSES.map((st) => (
              <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>
            ))}
          </Select>
        </span>
      ) : (
        <span style={{ width: 90, flexShrink: 0 }}>
          <StatusPill value={e.status} />
        </span>
      )}
      <span style={{ width: 90, flexShrink: 0, textAlign: 'right', fontFamily: FONT, fontWeight: 600, color: C.orange, fontSize: 13 }}>
        {formatMoney(e.amount, e.currency)}
      </span>
      {canWrite ? <Button variant="subtle" small onClick={(ev) => { ev.stopPropagation(); onEdit(); }}>Edit</Button> : null}
      {canDelete ? <DeleteButton onConfirm={onDelete} /> : null}
    </Row>
  );
}

// Keyboard-first rapid entry: Tab walks title -> category -> amount ->
// currency, Enter on the last field submits and immediately refocuses
// title for the next line — a burst of 20 line items from a vendor call
// becomes 20x "type, type, Enter" instead of 20x "click, fill drawer,
// save, close, click again". Category/currency stay sticky across
// submits (the next line item is usually the same kind of expense);
// title/amount reset since those are what actually change per line.
function QuickAddRow({ categories, onSubmit, onCancel }) {
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef(null);

  const canSubmit = title.trim() && amount !== '' && !saving;

  const submit = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      await onSubmit({ title: title.trim(), categoryId: categoryId || undefined, amount: Number(amount), currency });
      setTitle('');
      setAmount('');
      titleRef.current?.focus();
    } finally {
      setSaving(false);
    }
  };

  const onEnterSubmit = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
    else if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
  };

  return (
    <Row style={{ background: 'rgba(0,171,252,0.04)' }}>
      <Input
        ref={titleRef}
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={onEnterSubmit}
        placeholder="Line item title, Tab to continue…"
        style={{ flex: 1, minWidth: 0 }}
      />
      <Select
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
        onKeyDown={onEnterSubmit}
        style={{ width: 150, padding: '5px 8px', fontSize: 12, flexShrink: 0 }}
      >
        <option value="">No category</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      <Input
        type="number"
        min="0"
        step="0.01"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        onKeyDown={onEnterSubmit}
        placeholder="Amount"
        style={{ width: 100, flexShrink: 0 }}
      />
      <Input
        value={currency}
        onChange={(e) => setCurrency(e.target.value)}
        onKeyDown={onEnterSubmit}
        maxLength={3}
        style={{ width: 56, flexShrink: 0 }}
      />
      <Button variant="primary" small disabled={!canSubmit} onClick={submit}>{saving ? '…' : '↵ Add'}</Button>
      <Button variant="subtle" small onClick={onCancel}>Done</Button>
    </Row>
  );
}

function ExpensesTab({ canWrite, canDelete }) {
  const expenses = useExpenses();
  const categories = useExpenseCategories();
  const statusMutation = useUpdateExpenseStatus();
  const deleteMutation = useDeleteExpense();
  const createExpense = useCreateExpense();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [drawer, setDrawer] = useState(null); // { entity } | null
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkPending, setBulkPending] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const list = expenses.data || [];
  const filtered = list
    .filter((e) => (query ? (e.title || '').toLowerCase().includes(query.toLowerCase()) : true))
    .filter((e) => (statusFilter ? e.status === statusFilter : true))
    .filter((e) => (categoryFilter ? e.categoryId === categoryFilter : true));

  const { page, setPage, pageCount, pageItems, total } = usePagination(filtered, 10);

  const toggleSelect = (id) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const clearSelection = () => setSelectedIds(new Set());

  // Bulk macros bypass the single-item mutation hooks' own per-row toasts
  // (which would spam one per expense) and settle with one combined toast —
  // mirrors TasksView.jsx's runBulk. Only canWrite/canDelete-gated in the
  // first place (the checkbox itself only renders when canWrite), so no
  // separate per-row eligibility check is needed here unlike Tasks' data-
  // driven department-supervisor permission.
  async function runBulk({ title, ids, request, verb }) {
    setBulkPending(true);
    try {
      const results = await Promise.allSettled(ids.map(request));
      const okCount = results.filter((r) => r.status === 'fulfilled').length;
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['financeSummary'] });
      pushToast({
        kind: okCount === ids.length ? 'success' : 'error',
        title,
        message: `${okCount}/${ids.length} expenses ${verb}`,
      });
      clearSelection();
    } finally {
      setBulkPending(false);
    }
  }

  function bulkSetStatus(status) {
    if (!status) return;
    runBulk({
      title: 'BULK STATUS UPDATE',
      ids: [...selectedIds],
      request: (id) => apiFetch(`/finance/expenses/${id}/status`, { method: 'PATCH', body: { status } }),
      verb: `set to ${status.replace(/_/g, ' ')}`,
    });
  }

  function bulkDelete() {
    runBulk({
      title: 'BULK DELETE',
      ids: [...selectedIds],
      request: (id) => apiFetch(`/finance/expenses/${id}`, { method: 'DELETE' }),
      verb: 'removed',
    });
  }

  return (
    <>
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="Search expenses…" />
        <FilterSelect value={statusFilter} onChange={setStatusFilter}>
          <option value="">All statuses</option>
          {EXPENSE_STATUSES.map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </FilterSelect>
        <FilterSelect value={categoryFilter} onChange={setCategoryFilter} width={170}>
          <option value="">All categories</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </FilterSelect>
        <Spacer />
        <ExportButton
          filename="expenses.csv"
          rows={filtered}
          columns={[
            { key: 'title', label: 'Title' },
            { key: 'vendor', label: 'Vendor' },
            { key: 'categoryName', label: 'Category' },
            { key: 'departmentName', label: 'Department' },
            { key: 'amount', label: 'Amount' },
            { key: 'currency', label: 'Currency' },
            { key: 'status', label: 'Status' },
            { key: 'dueDate', label: 'Due Date' },
            { key: 'paidDate', label: 'Paid Date' },
          ]}
        />
        {canWrite ? <Button variant="ghost" onClick={() => setQuickAddOpen((v) => !v)}>{quickAddOpen ? 'Hide quick add' : '⚡ Quick add'}</Button> : null}
        {canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add expense</Button> : null}
      </Toolbar>

      {selectedIds.size > 0 ? (
        <BulkActionBar
          count={selectedIds.size}
          pending={bulkPending}
          onSetStatus={bulkSetStatus}
          onDelete={bulkDelete}
          onClear={clearSelection}
        />
      ) : null}

      {expenses.isError ? (
        <EmptyState
          title="Couldn't load expenses"
          sub={apiErrorMessage(expenses.error)}
          action={<Button variant="subtle" onClick={() => expenses.refetch()}>Retry</Button>}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {quickAddOpen && canWrite ? (
            <QuickAddRow
              categories={categories.data || []}
              onSubmit={(body) => createExpense.mutateAsync(body)}
              onCancel={() => setQuickAddOpen(false)}
            />
          ) : null}
          {expenses.isLoading ? (
            <SkeletonRows />
          ) : pageItems.length === 0 && !quickAddOpen ? (
            <EmptyState
              title={query || statusFilter || categoryFilter ? 'No expenses match your search' : 'No expenses yet'}
              action={!query && !statusFilter && !categoryFilter && canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>Add expense</Button> : null}
            />
          ) : (
            pageItems.map((e) => (
              <ExpenseRow
                key={e.id}
                e={e}
                canWrite={canWrite}
                canDelete={canDelete}
                selected={selectedIds.has(e.id)}
                onToggleSelect={() => toggleSelect(e.id)}
                onEdit={() => setDrawer({ entity: e })}
                onDelete={() => deleteMutation.mutate({ id: e.id })}
                statusMutation={statusMutation}
              />
            ))
          )}
        </Card>
      )}

      <Pagination page={page} pageCount={pageCount} onChange={setPage} total={total} pageSize={10} />

      {drawer ? <ExpenseDrawer entity={drawer.entity} onClose={() => setDrawer(null)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// FinanceView
// ---------------------------------------------------------------------------

// The Finance hub: everything the money touches, one page. IEEE Funding and
// Sponsorships are split into two top-level tabs (grants/institutional
// funding vs. vendor/sponsor deals) — whoever's chasing IEEE money isn't
// wading through sponsor negotiations and vice versa. Each hub carries its
// own Pipeline/Signed toggle inside (prospecting-stage leads vs.
// actually-booked-in-the-ledger sponsorships). Expenses and
// Vendors/Quotes stay top-level, unsplit — spend doesn't have a funding
// source to separate by.
// navIds is the set of nav.* capabilities that gate each tab — a role sees a
// hub tab if it has ANY of the listed capabilities (a hub merges leads +
// finance concerns, so either one alone should surface it), mirroring
// LogisticsView's Compliance-tab guard.
const HUB_TABS = [
  { id: 'ieeeFunding',  label: 'Grants & Institutional', navIds: ['leads', 'finance'] },
  { id: 'sponsorships', label: 'Sponsorships',  navIds: ['leads', 'finance'] },
  { id: 'expenses',     label: 'Expenses',      navIds: ['finance'] },
  { id: 'quotes',       label: 'Quotes',        navIds: ['procurement'] },
  { id: 'vendors',      label: 'Vendors',       navIds: ['procurement'] },
];

// Inner Pipeline/Signed toggle shared by both funding-source hubs.
function FundingHub({ fundingSource, role, canWrite, canDelete }) {
  const [subTab, setSubTab] = useState('pipeline');
  return (
    <>
      <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,0.05)', padding: 4, borderRadius: 6, marginBottom: 16, width: 'fit-content' }}>
        {[{ id: 'pipeline', label: 'Pipeline' }, { id: 'signed', label: 'Signed' }].map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSubTab(s.id)}
            style={{
              padding: '6px 14px', borderRadius: 4, border: 'none', cursor: 'pointer',
              fontFamily: FONT, fontSize: 12, fontWeight: 600,
              background: subTab === s.id ? C.blue : 'transparent',
              color: subTab === s.id ? '#fff' : C.faint,
            }}
          >
            {s.label}
          </button>
        ))}
      </div>
      {subTab === 'pipeline' ? (
        <LeadsView embedded fundingSource={fundingSource} />
      ) : (
        <IncomeTab role={role} canWrite={canWrite} canDelete={canDelete} fundingSource={fundingSource} />
      )}
    </>
  );
}

export default function FinanceView() {
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const capabilities = useAuthStore((s) => s.capabilities);
  const sponsorships = useSponsorships();
  const expenses = useExpenses();
  const summary = useFinanceSummary();

  const tabs = HUB_TABS.filter((t) => t.navIds.some((navId) => canNav(role, navId, capabilities)));

  const searchParams = useSearchParams();
  const urlTab = searchParams.get('tab');
  const [tab, setTab] = useState(tabs.some((t) => t.id === urlTab) ? urlTab : tabs[0]?.id);

  // useState's initializer only runs once, so a Link to a different ?tab=
  // while already on this route (e.g. Leads' "✓ Signed ↗" chip pointing at
  // its hub) wouldn't otherwise move the active tab — the App Router keeps
  // this component mounted across a same-page query change. Re-sync from the
  // URL whenever it actually names a valid, visible tab.
  useEffect(() => {
    if (urlTab && tabs.some((t) => t.id === urlTab)) setTab(urlTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab]);

  // Keep the URL in sync so a link straight to a tab (Overview blockers,
  // deep links from Leads/Procurement "✓ Signed ↗" chips) lands on the right
  // one, and so the tab survives a refresh.
  const changeTab = (id) => {
    setTab(id);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', id);
    window.history.replaceState({}, '', url);
  };

  const canWrite = can(role, 'finance.write', capabilities);
  const canDelete = can(role, 'finance.delete', capabilities);

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        title="Finance"
        sub="Grants, sponsorships, expenses & procurement — one ledger, one team"
      />

      <SummaryStrip summary={summary.data?.[0]} expenses={expenses.data} />

      <Tabs
        tabs={tabs.map((t) => ({
          ...t,
          count: t.id === 'ieeeFunding' ? sponsorships.data?.filter((s) => s.fundingSource === 'IEEE_FUNDING').length || undefined
            : t.id === 'sponsorships' ? sponsorships.data?.filter((s) => s.fundingSource !== 'IEEE_FUNDING').length || undefined
            : t.id === 'expenses' ? expenses.data?.length ?? 0
            : undefined,
        }))}
        value={tab}
        onChange={changeTab}
      />

      {tab === 'ieeeFunding' ? (
        <FundingHub fundingSource="IEEE_FUNDING" role={role} canWrite={canWrite} canDelete={canDelete} />
      ) : tab === 'sponsorships' ? (
        <FundingHub fundingSource="SPONSOR" role={role} canWrite={canWrite} canDelete={canDelete} />
      ) : tab === 'expenses' ? (
        <ExpensesTab canWrite={canWrite} canDelete={canDelete} />
      ) : tab === 'quotes' ? (
        <ProcurementView embedded only="pipeline" />
      ) : tab === 'vendors' ? (
        <ProcurementView embedded only="vendors" />
      ) : null}
    </motion.div>
  );
}
