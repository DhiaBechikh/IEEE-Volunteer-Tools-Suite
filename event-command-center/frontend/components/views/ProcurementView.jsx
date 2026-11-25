'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp } from '@/lib/theme';
import { DEFAULT_CURRENCY } from '@/lib/mappers';
import { can } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import {
  useVendors, useCreateVendor, useUpdateVendor, useDeleteVendor,
  useProcurementItems, useCreateProcurementItem, useUpdateProcurementItem,
  useUpdateProcurementStatus, useConvertProcurementToExpense, useDeleteProcurementItem,
  useDepartments, apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Textarea, Select, StatusPill,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import Tabs from '@/components/ui/Tabs';
import { Toolbar, SearchInput, FilterSelect, Spacer } from '@/components/ui/Toolbar';
import { usePagination, Pagination } from '@/components/ui/Pagination';
import Drawer from '@/components/ui/Drawer';
import ExportButton from '@/components/ui/ExportButton';

const PROCUREMENT_STATUSES = ['QUOTE_REQUESTED', 'QUOTE_RECEIVED', 'NEGOTIATING', 'CONFIRMED', 'CANCELLED'];
const OPEN_STATUSES = ['QUOTE_REQUESTED', 'QUOTE_RECEIVED', 'NEGOTIATING'];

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

function formatAmount(item) {
  if (item.quotedAmount === null || item.quotedAmount === undefined) return '—';
  return `${item.quotedAmount.toLocaleString('en-US')} ${item.currency}`;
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
// Vendors tab
// ---------------------------------------------------------------------------

function VendorRow({ vendor, canWrite, canDelete, onEdit, onDelete }) {
  const contactLine = [vendor.contactEmail, vendor.contactPhone].filter(Boolean).join(' · ') || '—';

  return (
    <Row onClick={canWrite ? onEdit : undefined}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {vendor.name}
        </span>
        <span style={{ display: 'block', fontSize: 11.5, color: C.faint, marginTop: 2 }}>
          {[vendor.contactName ? `Contact: ${vendor.contactName}` : null, contactLine].filter(Boolean).join(' · ')}
        </span>
      </span>
      {vendor.category ? (
        <span
          style={{
            fontSize: 10.5, color: C.sub, border: `1px solid ${C.border}`,
            borderRadius: 5, padding: '2px 7px', flexShrink: 0, whiteSpace: 'nowrap',
          }}
        >
          {vendor.category}
        </span>
      ) : null}
      {vendor.notes ? (
        <span
          title={vendor.notes}
          style={{
            fontSize: 11.5, color: C.faint, flexShrink: 0, maxWidth: 180,
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}
        >
          {vendor.notes}
        </span>
      ) : null}
      {canWrite ? <Button variant="subtle" small onClick={(e) => { e.stopPropagation(); onEdit(); }}>Edit</Button> : null}
      {canDelete ? <DeleteButton onConfirm={onDelete} /> : null}
    </Row>
  );
}

function emptyVendorForm(v) {
  return {
    name: v?.name || '',
    category: v?.category || '',
    contactName: v?.contactName || '',
    contactEmail: v?.contactEmail || '',
    contactPhone: v?.contactPhone || '',
    notes: v?.notes || '',
  };
}

function VendorDrawer({ entity, onClose }) {
  const [form, setForm] = useState(() => emptyVendorForm(entity));
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const create = useCreateVendor();
  const update = useUpdateVendor();
  const pending = create.isPending || update.isPending;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const validate = () => {
    const errs = {};
    if (!form.name.trim()) errs.name = 'Name is required.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async () => {
    setApiError('');
    if (!validate()) return;
    const body = {
      name: form.name.trim(),
      category: form.category || undefined,
      contactName: form.contactName || undefined,
      contactEmail: form.contactEmail || undefined,
      contactPhone: form.contactPhone || undefined,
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
      title={entity ? 'Edit vendor' : 'New vendor'}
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
        <Input value={form.name} onChange={set('name')} placeholder="Apex AV Rentals" autoFocus />
      </Field>
      <Field label="Category">
        <Input value={form.category} onChange={set('category')} placeholder="AV / Catering / Sim-rig rentals…" />
      </Field>
      <Field label="Contact name">
        <Input value={form.contactName} onChange={set('contactName')} placeholder="Contact person" />
      </Field>
      <Field label="Contact email">
        <Input type="email" value={form.contactEmail} onChange={set('contactEmail')} placeholder="name@vendor.com" />
      </Field>
      <Field label="Contact phone">
        <Input value={form.contactPhone} onChange={set('contactPhone')} placeholder="+216…" />
      </Field>
      <Field label="Notes">
        <Textarea value={form.notes} onChange={set('notes')} />
      </Field>
    </Drawer>
  );
}

function VendorsTab({ query, setQuery, canWrite, canDelete }) {
  const vendors = useVendors();
  const deleteMutation = useDeleteVendor();
  const [drawer, setDrawer] = useState(null); // { entity: object|null } | null

  const list = vendors.data || [];
  const filtered = list.filter((v) => {
    if (!query) return true;
    const lq = query.toLowerCase();
    return v.name?.toLowerCase().includes(lq) || (v.category || '').toLowerCase().includes(lq);
  });

  const sorted = [...filtered].sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  const { page, setPage, pageCount, pageItems, total } = usePagination(sorted, 10);

  return (
    <>
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="Search vendors…" />
        <Spacer />
        {canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>+ New vendor</Button> : null}
      </Toolbar>

      {vendors.isError ? (
        <EmptyState
          title="Couldn't load vendors"
          sub={apiErrorMessage(vendors.error)}
          action={<Button variant="subtle" onClick={() => vendors.refetch()}>Retry</Button>}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {vendors.isLoading ? (
            <SkeletonRows />
          ) : pageItems.length === 0 ? (
            <EmptyState
              title={query ? 'No vendors match your search' : 'No vendors yet'}
              action={!query && canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>+ New vendor</Button> : null}
            />
          ) : (
            pageItems.map((v) => (
              <VendorRow
                key={v.id}
                vendor={v}
                canWrite={canWrite}
                canDelete={canDelete}
                onEdit={() => setDrawer({ entity: v })}
                onDelete={() => deleteMutation.mutate({ id: v.id })}
              />
            ))
          )}
        </Card>
      )}

      <Pagination page={page} pageCount={pageCount} onChange={setPage} total={total} pageSize={10} />

      {drawer ? <VendorDrawer entity={drawer.entity} onClose={() => setDrawer(null)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Quote Pipeline tab
// ---------------------------------------------------------------------------

function ProcurementRow({ item, canWrite, canDelete, statusMutation, convertMutation, onEdit, onDelete }) {
  const subline = [
    item.vendorName ? `Vendor: ${item.vendorName}` : 'No vendor',
    item.departmentName || null,
  ].filter(Boolean).join(' · ');

  const booked = !!item.linkedExpenseId;

  return (
    <Row onClick={canWrite ? onEdit : undefined}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {item.title}
        </span>
        <span style={{ display: 'block', fontSize: 11.5, color: C.faint, marginTop: 2 }}>
          {subline}
        </span>
      </span>
      {item.category ? (
        <span
          style={{
            fontSize: 10.5, color: C.sub, border: `1px solid ${C.border}`,
            borderRadius: 5, padding: '2px 7px', flexShrink: 0, whiteSpace: 'nowrap',
          }}
        >
          {item.category}
        </span>
      ) : null}
      <span style={{ fontSize: 12.5, fontWeight: 500, color: C.text, flexShrink: 0, width: 100, textAlign: 'right' }}>
        {formatAmount(item)}
      </span>
      <span style={{ fontSize: 11.5, color: C.faint, flexShrink: 0, width: 54, textAlign: 'right' }}>
        {item.quoteExpiresAt ? formatDate(item.quoteExpiresAt) : '—'}
      </span>
      <span style={{ width: 150, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
        {canWrite ? (
          <Select
            small
            value={item.status}
            onChange={(e) => statusMutation.mutate({ id: item.id, status: e.target.value })}
            style={{ width: 150, padding: '5px 8px', fontSize: 12 }}
          >
            {PROCUREMENT_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </Select>
        ) : (
          <StatusPill value={item.status} label={humanize(item.status)} />
        )}
      </span>
      {item.status === 'CONFIRMED' ? (
        booked ? (
          // Reverse link: the quote now exists as a real ledger line, so say
          // so and let the user jump to it rather than dead-ending here.
          <Link
            href="/finance?tab=expenses"
            onClick={(e) => e.stopPropagation()}
            style={{ fontSize: 11.5, color: C.ok, fontWeight: 500, flexShrink: 0, whiteSpace: 'nowrap', textDecoration: 'none' }}
            title="Booked to the expense ledger — open Finance"
          >
            ✓ Booked ↗
          </Link>
        ) : canWrite ? (
          <Button
            variant="primary"
            small
            onClick={(e) => { e.stopPropagation(); convertMutation.mutate({ id: item.id }); }}
          >
            Book to Ledger →
          </Button>
        ) : null
      ) : null}
      {canWrite ? <Button variant="subtle" small onClick={(e) => { e.stopPropagation(); onEdit(); }}>Edit</Button> : null}
      {canDelete ? <DeleteButton onConfirm={onDelete} /> : null}
    </Row>
  );
}

function emptyProcurementForm(p) {
  return {
    title: p?.title || '',
    category: p?.category || '',
    vendorId: p?.vendorId ? String(p.vendorId) : '',
    departmentId: p?.departmentId ? String(p.departmentId) : '',
    quotedAmount: p?.quotedAmount !== null && p?.quotedAmount !== undefined ? String(p.quotedAmount) : '',
    currency: p?.currency || DEFAULT_CURRENCY,
    quoteExpiresAt: p?.quoteExpiresAt || '',
    notes: p?.notes || '',
  };
}

function ProcurementDrawer({ entity, onClose }) {
  const [form, setForm] = useState(() => emptyProcurementForm(entity));
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const vendors = useVendors();
  const departments = useDepartments();
  const create = useCreateProcurementItem();
  const update = useUpdateProcurementItem();
  const pending = create.isPending || update.isPending;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const validate = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'Title is required.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async () => {
    setApiError('');
    if (!validate()) return;
    const body = {
      title: form.title.trim(),
      category: form.category || undefined,
      vendorId: form.vendorId || undefined,
      departmentId: form.departmentId || undefined,
      quotedAmount: form.quotedAmount !== '' ? Number(form.quotedAmount) : undefined,
      currency: form.currency || DEFAULT_CURRENCY,
      quoteExpiresAt: form.quoteExpiresAt || undefined,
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
      title={entity ? 'Edit quote request' : 'New quote request'}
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
        <Input value={form.title} onChange={set('title')} placeholder="F1 sim-rig rental" autoFocus />
      </Field>
      <Field label="Category">
        <Input value={form.category} onChange={set('category')} placeholder="AV / Catering / Rentals…" />
      </Field>
      <Field label="Vendor">
        <Select value={form.vendorId} onChange={set('vendorId')}>
          <option value="">No vendor</option>
          {(vendors.data || []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
      </Field>
      <Field label="Department">
        <Select value={form.departmentId} onChange={set('departmentId')}>
          <option value="">No department</option>
          {(departments.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </Field>
      <Field label="Quoted amount">
        <Input type="number" value={form.quotedAmount} onChange={set('quotedAmount')} placeholder="2500" />
      </Field>
      <Field label="Currency">
        <Input value={form.currency} onChange={set('currency')} placeholder={DEFAULT_CURRENCY} />
      </Field>
      <Field label="Quote expires">
        <Input type="date" value={form.quoteExpiresAt} onChange={set('quoteExpiresAt')} />
      </Field>
      <Field label="Notes">
        <Textarea value={form.notes} onChange={set('notes')} />
      </Field>
    </Drawer>
  );
}

function PipelineTab({ query, setQuery, canWrite, canDelete }) {
  const items = useProcurementItems();
  const departments = useDepartments();
  const statusMutation = useUpdateProcurementStatus();
  const convertMutation = useConvertProcurementToExpense();
  const deleteMutation = useDeleteProcurementItem();
  const [statusFilter, setStatusFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [drawer, setDrawer] = useState(null); // { entity: object|null } | null

  const list = items.data || [];
  const filtered = list
    .filter((i) => (query ? i.title.toLowerCase().includes(query.toLowerCase()) : true))
    .filter((i) => (statusFilter ? i.status === statusFilter : true))
    .filter((i) => (departmentFilter ? String(i.departmentId) === departmentFilter : true));

  const sorted = [...filtered].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const { page, setPage, pageCount, pageItems, total } = usePagination(sorted, 10);

  return (
    <>
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="Search quote titles…" />
        <FilterSelect value={statusFilter} onChange={setStatusFilter} width={160}>
          <option value="">All statuses</option>
          {PROCUREMENT_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
        </FilterSelect>
        <FilterSelect value={departmentFilter} onChange={setDepartmentFilter} width={160}>
          <option value="">All departments</option>
          {(departments.data || []).map((d) => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
        </FilterSelect>
        <Spacer />
        <ExportButton
          filename="procurement-pipeline.csv"
          rows={sorted}
          columns={[
            { key: 'title', label: 'Title' },
            { key: 'category', label: 'Category' },
            { key: 'vendorName', label: 'Vendor' },
            { key: 'departmentName', label: 'Department' },
            { key: 'quotedAmount', label: 'Quoted Amount' },
            { key: 'currency', label: 'Currency' },
            { key: 'status', label: 'Status' },
            { key: 'quoteExpiresAt', label: 'Quote Expires' },
          ]}
        />
        {canWrite ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>+ New quote request</Button> : null}
      </Toolbar>

      {items.isError ? (
        <EmptyState
          title="Couldn't load the procurement pipeline"
          sub={apiErrorMessage(items.error)}
          action={<Button variant="subtle" onClick={() => items.refetch()}>Retry</Button>}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {items.isLoading ? (
            <SkeletonRows />
          ) : pageItems.length === 0 ? (
            <EmptyState
              title={query || statusFilter || departmentFilter ? 'No quotes match your search' : 'No quote requests yet'}
              action={
                !query && !statusFilter && !departmentFilter && canWrite ? (
                  <Button variant="primary" onClick={() => setDrawer({ entity: null })}>+ New quote request</Button>
                ) : null
              }
            />
          ) : (
            pageItems.map((i) => (
              <ProcurementRow
                key={i.id}
                item={i}
                canWrite={canWrite}
                canDelete={canDelete}
                statusMutation={statusMutation}
                convertMutation={convertMutation}
                onEdit={() => setDrawer({ entity: i })}
                onDelete={() => deleteMutation.mutate({ id: i.id })}
              />
            ))
          )}
        </Card>
      )}

      <Pagination page={page} pageCount={pageCount} onChange={setPage} total={total} pageSize={10} />

      {drawer ? <ProcurementDrawer entity={drawer.entity} onClose={() => setDrawer(null)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

// `only` renders a single sub-tab with no tab bar of its own. The Finance hub
// uses it to surface Quotes and Vendors as two of ITS tabs — nesting a tab bar
// inside a tab bar reads as a bug, so the two levels get flattened into one.
export default function ProcurementView({ embedded = false, only = null }) {
  const user = useAuthStore((s) => s.user);
  const capabilities = useAuthStore((s) => s.capabilities);
  const canWrite = can(user?.role, 'procurement.write', capabilities);
  const canDelete = can(user?.role, 'procurement.delete', capabilities);

  const [tab, setTab] = useState('vendors');
  const [query, setQuery] = useState('');

  const vendorsQuery = useVendors();
  const itemsQuery = useProcurementItems();

  const vendors = vendorsQuery.data || [];
  const items = itemsQuery.data || [];
  const openCount = items.filter((i) => OPEN_STATUSES.includes(i.status)).length;

  const active = only || tab;

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        embedded={embedded}
        title="Procurement Pipeline"
        sub={`${vendors.length} vendors · ${openCount} open quotes`}
      />

      {only ? null : (
        <Tabs
          tabs={[
            { id: 'vendors', label: 'Vendors', count: vendors.length },
            { id: 'pipeline', label: 'Quote Pipeline', count: items.length },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}

      {active === 'vendors' ? (
        <VendorsTab query={query} setQuery={setQuery} canWrite={canWrite} canDelete={canDelete} />
      ) : (
        <PipelineTab query={query} setQuery={setQuery} canWrite={canWrite} canDelete={canDelete} />
      )}
    </motion.div>
  );
}
