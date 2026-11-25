'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp } from '@/lib/theme';
import { DEFAULT_CURRENCY } from '@/lib/mappers';
import { can } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import {
  useSponsorLeads, useCreateSponsorLead, useUpdateSponsorLead,
  useUpdateSponsorLeadStage, useConvertLeadToSponsor, useDeleteSponsorLead,
  useTiers, apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Textarea, Select, StatusPill,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import { Toolbar, SearchInput, FilterPill, SortSelect, Spacer } from '@/components/ui/Toolbar';
import { usePagination, Pagination } from '@/components/ui/Pagination';
import Drawer from '@/components/ui/Drawer';
import ExportButton from '@/components/ui/ExportButton';

// All pipeline stages a lead can occupy, including the two dead-ends.
const STAGES = ['RESEARCHING', 'CONTACTED', 'IN_CONVERSATION', 'VERBAL_COMMIT', 'SIGNED', 'COLD', 'DECLINED'];
const STAGE_LABEL = {
  RESEARCHING: 'Researching',
  CONTACTED: 'Contacted',
  IN_CONVERSATION: 'In Conversation',
  VERBAL_COMMIT: 'Verbal Commit',
  SIGNED: 'Signed',
  COLD: 'Cold',
  DECLINED: 'Declined',
};
// Stages worth surfacing in the at-a-glance summary strip — COLD/DECLINED
// are dead ends and don't represent live pipeline value.
const SUMMARY_STAGES = ['RESEARCHING', 'CONTACTED', 'IN_CONVERSATION', 'VERBAL_COMMIT', 'SIGNED'];

const SORT_OPTIONS = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'value', label: 'Highest estimated value' },
  { value: 'followup', label: 'Follow-up soonest' },
];

// Local calendar date, not UTC — toISOString() shifts the date near midnight
// for any timezone not exactly at UTC+0 (mirrors FinanceView.jsx's today()).
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function formatValue(amount, currency) {
  if (amount === null || amount === undefined || amount === '') return '—';
  return `${Number(amount).toLocaleString('en-US')} ${currency || DEFAULT_CURRENCY}`;
}

// ---------------------------------------------------------------------------
// Shared bits (mirrors VenuesView.jsx / FinanceView.jsx house patterns)
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Stage summary strip — combined count + estimated value per live stage.
// ---------------------------------------------------------------------------

function StageSummaryStrip({ leads }) {
  const buckets = SUMMARY_STAGES.map((stage) => {
    const rows = leads.filter((l) => l.stage === stage);
    const value = rows.reduce((sum, l) => sum + (l.estimatedValue || 0), 0);
    const currency = rows[0]?.currency || DEFAULT_CURRENCY;
    return { stage, count: rows.length, value, currency };
  });

  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${buckets.length},1fr)`, gap: 12, marginBottom: 16 }}>
      {buckets.map((b) => (
        <Card key={b.stage} style={{ padding: 14 }}>
          <div style={{ fontFamily: FONT, fontSize: 11, color: C.sub, marginBottom: 6 }}>{STAGE_LABEL[b.stage]}</div>
          <div style={{ fontFamily: FONT, fontSize: 20, fontWeight: 600, color: C.text }}>{b.count}</div>
          <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.faint, marginTop: 2 }}>{formatValue(b.value, b.currency)}</div>
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// LeadsView
// ---------------------------------------------------------------------------

const EMPTY_FORM = {
  organizationName: '', contactName: '', contactEmail: '', contactPhone: '',
  targetTierId: '', estimatedValue: '', currency: DEFAULT_CURRENCY, nextFollowUpAt: '', notes: '',
  fundingSource: 'SPONSOR',
};

// fundingSource: when set ('IEEE_FUNDING' | 'SPONSOR'), scopes this view to
// just that pipeline — used by FinanceView's two funding-source hubs so
// whoever's chasing IEEE grants isn't wading through vendor deals and vice
// versa. Leave unset for an unscoped, all-sources view.
export default function LeadsView({ embedded = false, fundingSource = null }) {
  const user = useAuthStore((s) => s.user);
  const capabilities = useAuthStore((s) => s.capabilities);
  const canWrite = can(user?.role, 'leads.write', capabilities);
  const canDelete = can(user?.role, 'leads.delete', capabilities);

  const leadsQuery = useSponsorLeads();
  const tiersQuery = useTiers();
  const createLead = useCreateSponsorLead();
  const updateLead = useUpdateSponsorLead();
  const updateStage = useUpdateSponsorLeadStage();
  const convertLead = useConvertLeadToSponsor();
  const deleteLead = useDeleteSponsorLead();

  const [q, setQ] = useState('');
  const [stageFilter, setStageFilter] = useState(''); // '' | one of STAGES
  const [sort, setSort] = useState('updated');

  const [drawer, setDrawer] = useState(null); // null | { mode: 'create' | 'edit', lead? }
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const allLeads = leadsQuery.data || [];
  const leads = fundingSource ? allLeads.filter((l) => l.fundingSource === fundingSource) : allLeads;
  const signedCount = leads.filter((l) => l.stage === 'SIGNED').length;

  const list = useMemo(() => {
    let rows = leads;
    if (q) {
      const lq = q.toLowerCase();
      rows = rows.filter((l) => l.organizationName?.toLowerCase().includes(lq) || l.contactName?.toLowerCase().includes(lq));
    }
    if (stageFilter) rows = rows.filter((l) => l.stage === stageFilter);

    if (sort === 'updated') rows = [...rows].sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
    if (sort === 'value') rows = [...rows].sort((a, b) => (b.estimatedValue || 0) - (a.estimatedValue || 0));
    if (sort === 'followup') {
      rows = [...rows].sort((a, b) => {
        if (!a.nextFollowUpAt && !b.nextFollowUpAt) return 0;
        if (!a.nextFollowUpAt) return 1;
        if (!b.nextFollowUpAt) return -1;
        return a.nextFollowUpAt.localeCompare(b.nextFollowUpAt);
      });
    }
    return rows;
  }, [leads, q, stageFilter, sort]);

  const { page, setPage, pageItems, pageCount, total } = usePagination(list, 15);

  function openCreate() {
    setForm({ ...EMPTY_FORM, fundingSource: fundingSource || 'SPONSOR' });
    setFormError('');
    setDrawer({ mode: 'create' });
  }

  function openEdit(l) {
    setForm({
      organizationName: l.organizationName || '',
      contactName: l.contactName || '',
      contactEmail: l.contactEmail || '',
      contactPhone: l.contactPhone || '',
      targetTierId: l.targetTierId || '',
      estimatedValue: l.estimatedValue !== null ? String(l.estimatedValue) : '',
      currency: l.currency || DEFAULT_CURRENCY,
      nextFollowUpAt: l.nextFollowUpAt || '',
      notes: l.notes || '',
      fundingSource: l.fundingSource || 'SPONSOR',
    });
    setFormError('');
    setDrawer({ mode: 'edit', lead: l });
  }

  function buildBody() {
    return {
      organizationName: form.organizationName.trim(),
      contactName: form.contactName || undefined,
      contactEmail: form.contactEmail || undefined,
      contactPhone: form.contactPhone || undefined,
      targetTierId: form.targetTierId || undefined,
      estimatedValue: form.estimatedValue !== '' ? Number(form.estimatedValue) : undefined,
      currency: (form.currency || DEFAULT_CURRENCY).trim(),
      nextFollowUpAt: form.nextFollowUpAt || undefined,
      notes: form.notes || undefined,
      fundingSource: fundingSource || form.fundingSource || 'SPONSOR',
    };
  }

  async function handleSubmit() {
    setFormError('');
    try {
      if (drawer.mode === 'create') {
        if (!form.organizationName) { setFormError('Organization name is required'); return; }
        await createLead.mutateAsync(buildBody());
      } else {
        await updateLead.mutateAsync({
          id: drawer.lead.id,
          ...buildBody(),
        });
      }
      setDrawer(null);
    } catch (err) {
      setFormError(apiErrorMessage(err));
    }
  }

  const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        embedded={embedded}
        title={fundingSource === 'IEEE_FUNDING' ? 'Grant Funding Pipeline' : fundingSource === 'SPONSOR' ? 'Sponsor Pipeline' : 'Sponsor Prospecting CRM'}
        sub={`${leads.length} leads in the pipeline · ${signedCount} signed`}
        actions={
          canWrite ? (
            <Button variant="primary" onClick={openCreate}>+ New lead</Button>
          ) : null
        }
      />

      <StageSummaryStrip leads={leads} />

      <Toolbar>
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search organization or contact..." />
        <FilterPill label="All" active={stageFilter === ''} onClick={() => setStageFilter('')} />
        {STAGES.map((s) => (
          <FilterPill key={s} label={STAGE_LABEL[s]} active={stageFilter === s} onClick={() => setStageFilter(s)} />
        ))}
        <Spacer />
        <ExportButton
          filename="sponsor-leads.csv"
          rows={list}
          columns={[
            { key: 'organizationName', label: 'Organization' },
            { key: 'contactName', label: 'Contact' },
            { key: 'contactEmail', label: 'Email' },
            { key: 'stage', label: 'Stage' },
            { key: 'estimatedValue', label: 'Estimated Value' },
            { key: 'currency', label: 'Currency' },
            { key: 'nextFollowUpAt', label: 'Next Follow-up' },
            { key: 'ownerName', label: 'Owner' },
          ]}
        />
        <SortSelect value={sort} onChange={setSort} options={SORT_OPTIONS} />
      </Toolbar>

      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {leadsQuery.isLoading && <SkeletonRows />}
        {!leadsQuery.isLoading && list.length === 0 && (
          <Card>
            <EmptyState
              title="No leads found"
              sub="Track a prospective sponsor from first research through a signed deal"
              action={canWrite ? <Button variant="primary" onClick={openCreate}>+ New lead</Button> : null}
            />
          </Card>
        )}

        {pageItems.map((l) => {
          const overdue = l.nextFollowUpAt && l.nextFollowUpAt <= today();
          return (
            <Card key={l.id} style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: FONT, fontSize: 15, fontWeight: 600, color: C.text }}>{l.organizationName}</span>
                  <StatusPill value={l.stage} />
                  {!fundingSource ? (
                    <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: 0.4, color: l.fundingSource === 'IEEE_FUNDING' ? C.blue : C.faint }}>
                      {l.fundingSource === 'IEEE_FUNDING' ? 'GRANT FUNDING' : 'SPONSOR'}
                    </span>
                  ) : null}
                  {l.targetTierName && (
                    <span style={{ fontSize: 11, color: C.sub }}>{l.targetTierName}</span>
                  )}
                  {l.estimatedValue !== null && (
                    <span style={{ fontSize: 12, fontWeight: 600, color: C.orange }}>{formatValue(l.estimatedValue, l.currency)}</span>
                  )}
                </div>

                <div style={{ fontFamily: FONT, fontSize: 12, color: C.sub, marginTop: 4, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  {l.contactName && <span>{l.contactName}</span>}
                  {l.nextFollowUpAt && (
                    <span style={{ color: overdue ? C.orange : C.faint }}>
                      Follow-up: {l.nextFollowUpAt}{overdue ? ' (overdue)' : ''}
                    </span>
                  )}
                  {l.ownerName && <span>Owner: {l.ownerName}</span>}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                {canWrite && (
                  <Select
                    small
                    value={l.stage}
                    onChange={(e) => updateStage.mutate({ id: l.id, stage: e.target.value })}
                    style={{ width: 160, padding: '5px 8px', fontSize: 12 }}
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>{STAGE_LABEL[s]}</option>
                    ))}
                  </Select>
                )}

                {l.stage === 'SIGNED' && (
                  l.convertedSponsorId ? (
                    // Reverse link: the lead is now a real sponsor in the
                    // ledger, so point at it instead of dead-ending here.
                    <Link
                      href={`/finance?tab=${l.fundingSource === 'IEEE_FUNDING' ? 'ieeeFunding' : 'sponsorships'}`}
                      onClick={(e) => e.stopPropagation()}
                      style={{ fontFamily: FONT, fontSize: 12, fontWeight: 600, color: C.ok, textDecoration: 'none' }}
                      title="Converted to a sponsor — open Finance"
                    >
                      ✓ Signed ↗
                    </Link>
                  ) : canWrite ? (
                    <Button variant="primary" small onClick={() => convertLead.mutate({ id: l.id })}>Sign as Sponsor →</Button>
                  ) : null
                )}

                {canWrite && (
                  <Button variant="ghost" small onClick={() => openEdit(l)}>Edit</Button>
                )}
                {canDelete && (
                  <DeleteButton onConfirm={() => deleteLead.mutate({ id: l.id })} />
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Pagination page={page} pageCount={pageCount} total={total} pageSize={15} onChange={setPage} />

      {/* Create / Edit Drawer */}
      <Drawer
        open={!!drawer}
        title={drawer?.mode === 'create' ? 'New lead' : `Edit — ${drawer?.lead?.organizationName || ''}`}
        onClose={() => setDrawer(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDrawer(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={createLead.isPending || updateLead.isPending}
              onClick={handleSubmit}
            >
              {drawer?.mode === 'create' ? 'Create lead' : 'Save changes'}
            </Button>
          </>
        }
      >
        {!fundingSource ? (
          <Field label="Funding Source">
            <Select value={form.fundingSource} onChange={setF('fundingSource')}>
              <option value="SPONSOR">Sponsor</option>
              <option value="IEEE_FUNDING">Grant / Institutional</option>
            </Select>
          </Field>
        ) : null}

        <Field label="Organization Name" required error={formError && !form.organizationName ? formError : ''}>
          <Input value={form.organizationName} onChange={setF('organizationName')} placeholder="e.g. Acme Corp" />
        </Field>

        <Field label="Contact Name">
          <Input value={form.contactName} onChange={setF('contactName')} placeholder="e.g. Jane Doe" />
        </Field>

        <Field label="Contact Email">
          <Input type="email" value={form.contactEmail} onChange={setF('contactEmail')} placeholder="jane@acme.com" />
        </Field>

        <Field label="Contact Phone">
          <Input value={form.contactPhone} onChange={setF('contactPhone')} placeholder="+216 ..." />
        </Field>

        <Field label="Target Sponsorship Tier">
          <Select value={form.targetTierId} onChange={setF('targetTierId')}>
            <option value="">No target tier</option>
            {tiersQuery.data?.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </Select>
        </Field>

        <Field label="Estimated Value">
          <Input type="number" min="0" step="0.01" value={form.estimatedValue} onChange={setF('estimatedValue')} placeholder="5000" />
        </Field>

        <Field label="Currency">
          <Input value={form.currency} onChange={setF('currency')} maxLength={3} style={{ width: 90 }} />
        </Field>

        <Field label="Next Follow-up Date">
          <Input type="date" value={form.nextFollowUpAt} onChange={setF('nextFollowUpAt')} />
        </Field>

        <Field label="Notes">
          <Textarea value={form.notes} onChange={setF('notes')} />
        </Field>

        {formError && form.organizationName && (
          <div style={{ fontFamily: FONT, fontSize: 12, color: C.danger, marginTop: 8 }}>{formError}</div>
        )}
      </Drawer>
    </motion.div>
  );
}
