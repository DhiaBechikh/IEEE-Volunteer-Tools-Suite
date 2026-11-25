'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp, initialsOf } from '@/lib/theme';
import { useAuthStore } from '@/stores/authStore';
import {
  useUsers, useDepartments,
  useCreateUser, useUpdateUser, useResetUserPassword, useDeleteUser,
  apiErrorMessage,
} from '@/lib/queries';
import {
  Button, Field, Input, Select,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import { Toolbar, FilterPill, SortSelect, Spacer } from '@/components/ui/Toolbar';
import { usePagination, Pagination } from '@/components/ui/Pagination';
import Drawer from '@/components/ui/Drawer';

import AccessMatrixView from '@/components/views/AccessMatrixView';

const ROLES = ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER', 'LOGISTICS', 'MEDIA', 'VOLUNTEER'];
const ROLE_COLOR = {
  SUPER_ADMIN: C.orange,
  OPERATOR: C.orange,
  PROGRAM_MANAGER: C.blue,
  TREASURER: C.blue,
  LOGISTICS: C.blue,
  MEDIA: C.blue,
  VOLUNTEER: C.sub,
};

const SORT_OPTIONS = [
  { value: 'name', label: 'Name (A\u2013Z)' },
  { value: 'role', label: 'Role' },
  { value: 'created', label: 'Newest first' },
];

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
      {confirming ? 'Confirm?' : 'Remove'}
    </Button>
  );
}

function UserAvatar({ name }) {
  return (
    <span
      style={{
        width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
        background: C.blueDim, border: `1px solid ${C.border}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 10, fontWeight: 600, color: C.blue, fontFamily: FONT,
      }}
    >
      {initialsOf(name)}
    </span>
  );
}

const EMPTY = { fullName: '', email: '', password: '', role: 'VOLUNTEER', phone: '', departmentId: '', isActive: true };

export default function UsersView() {
  const currentUser = useAuthStore((s) => s.user);
  const users = useUsers();
  const departments = useDepartments();
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const resetPassword = useResetUserPassword();
  const deleteUser = useDeleteUser();

  const [viewMode, setViewMode] = useState('users'); // 'users' | 'matrix'
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('active');
  const [sort, setSort] = useState('name');
  const [drawer, setDrawer] = useState(null);
  const [pwDrawer, setPwDrawer] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [pwForm, setPwForm] = useState({ password: '', confirm: '' });
  const [formError, setFormError] = useState('');
  const [pwError, setPwError] = useState('');

  const list = useMemo(() => {
    let rows = users.data || [];
    if (q) {
      const lq = q.toLowerCase();
      rows = rows.filter((u) => u.fullName?.toLowerCase().includes(lq) || u.email?.toLowerCase().includes(lq));
    }
    if (roleFilter) rows = rows.filter((u) => u.role === roleFilter);
    if (activeFilter === 'active') rows = rows.filter((u) => u.isActive);
    if (activeFilter === 'inactive') rows = rows.filter((u) => !u.isActive);
    if (sort === 'name') rows = [...rows].sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''));
    if (sort === 'role') rows = [...rows].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
    if (sort === 'created') rows = [...rows].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return rows;
  }, [users.data, q, roleFilter, activeFilter, sort]);

  const { page, setPage, pageItems, pageCount, total } = usePagination(list, 20);

  function openCreate() {
    setForm(EMPTY);
    setFormError('');
    setDrawer({ mode: 'create' });
  }

  function openEdit(u) {
    setForm({
      fullName: u.fullName, email: u.email, password: '',
      role: u.role, phone: u.phone || '', departmentId: u.departmentId || '',
      isActive: u.isActive,
    });
    setFormError('');
    setDrawer({ mode: 'edit', user: u });
  }

  function openPasswordReset(userId) {
    setPwForm({ password: '', confirm: '' });
    setPwError('');
    setPwDrawer(userId);
  }

  async function handleSubmit() {
    setFormError('');
    try {
      if (drawer.mode === 'create') {
        if (!form.fullName || !form.email || !form.password) {
          setFormError('Full name, email and password are required');
          return;
        }
        await createUser.mutateAsync({
          fullName: form.fullName, email: form.email, password: form.password,
          role: form.role,
          ...(form.phone ? { phone: form.phone } : {}),
          ...(form.departmentId ? { departmentId: form.departmentId } : {}),
        });
      } else {
        await updateUser.mutateAsync({
          id: drawer.user.id,
          fullName: form.fullName || undefined,
          role: form.role || undefined,
          phone: form.phone || undefined,
          departmentId: form.departmentId || undefined,
          isActive: form.isActive,
        });
      }
      setDrawer(null);
    } catch (err) {
      setFormError(apiErrorMessage(err));
    }
  }

  async function handlePasswordReset() {
    setPwError('');
    if (!pwForm.password) { setPwError('Password is required'); return; }
    if (pwForm.password !== pwForm.confirm) { setPwError('Passwords do not match'); return; }
    if (pwForm.password.length < 8) { setPwError('Minimum 8 characters'); return; }
    try {
      await resetPassword.mutateAsync({ id: pwDrawer, password: pwForm.password });
      setPwDrawer(null);
    } catch (err) {
      setPwError(apiErrorMessage(err));
    }
  }

  const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (viewMode === 'matrix') {
    return (
      <div>
        <div style={{ marginBottom: 16 }}>
          <Button variant="ghost" small onClick={() => setViewMode('users')}>
            ← Back to User Accounts
          </Button>
        </div>
        <AccessMatrixView />
      </div>
    );
  }

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        title="Users & Access Admin"
        sub={`${(users.data || []).length} accounts · SUPER_ADMIN access only`}
        actions={
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="ghost" onClick={() => setViewMode('matrix')}>
              ⚡ Access Matrix
            </Button>
            <Button variant="primary" onClick={openCreate}>
              + New user
            </Button>
          </div>
        }
      />

      <Toolbar>
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          placeholder="Search name or email…"
          style={{
            background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.border}`,
            borderRadius: 8, padding: '6px 11px', color: C.text, fontFamily: FONT,
            fontSize: 13, width: 220,
          }}
        />
        {ROLES.map((r) => (
          <FilterPill
            key={r}
            label={r.replace(/_/g, ' ')}
            active={roleFilter === r}
            onClick={() => { setRoleFilter(roleFilter === r ? '' : r); setPage(1); }}
          />
        ))}
        <FilterPill
          label="Active"
          active={activeFilter === 'active'}
          onClick={() => { setActiveFilter(activeFilter === 'active' ? '' : 'active'); setPage(1); }}
        />
        <FilterPill
          label="Inactive"
          active={activeFilter === 'inactive'}
          onClick={() => { setActiveFilter(activeFilter === 'inactive' ? '' : 'inactive'); setPage(1); }}
        />
        <Spacer />
        <SortSelect value={sort} onChange={setSort} options={SORT_OPTIONS} />
      </Toolbar>

      <Card style={{ marginTop: 16, overflow: 'hidden' }}>
        {users.isLoading && <SkeletonRows />}
        {!users.isLoading && list.length === 0 && (
          <EmptyState
            title="No users found"
            sub="Try a different filter or create a new account"
            action={<Button variant="primary" onClick={openCreate}>+ New user</Button>}
          />
        )}
        {pageItems.map((u) => (
          <Row key={u.id} onClick={() => openEdit(u)}>
            <UserAvatar name={u.fullName || u.email} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: FONT, fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {u.fullName}
                {u.id === currentUser?.id && (
                  <span style={{ marginLeft: 6, fontSize: 10, color: C.blue, fontWeight: 600 }}>YOU</span>
                )}
              </div>
              <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.faint, marginTop: 2 }}>{u.email}</div>
            </div>
            <span
              style={{
                fontFamily: FONT, fontSize: 11, fontWeight: 600, letterSpacing: 0.3,
                color: ROLE_COLOR[u.role] || C.sub, whiteSpace: 'nowrap',
              }}
            >
              {u.role.replace(/_/g, ' ')}
            </span>
            {u.departmentName && (
              <span style={{ fontFamily: FONT, fontSize: 11, color: C.faint }}>{u.departmentName}</span>
            )}
            <span
              style={{
                fontFamily: FONT, fontSize: 10, fontWeight: 600, letterSpacing: 0.4,
                color: u.isActive ? C.ok : C.faint,
              }}
            >
              {u.isActive ? 'ACTIVE' : 'INACTIVE'}
            </span>
            <div style={{ display: 'flex', gap: 6, marginLeft: 'auto', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
              <Button variant="ghost" small onClick={() => openPasswordReset(u.id)}>Reset pw</Button>
              {u.isActive ? (
                <Button variant="ghost" small onClick={() => updateUser.mutate({ id: u.id, isActive: false })}>
                  Deactivate
                </Button>
              ) : (
                <Button variant="ghost" small onClick={() => updateUser.mutate({ id: u.id, isActive: true })}>
                  Reactivate
                </Button>
              )}
              {u.id !== currentUser?.id && (
                <DeleteButton onConfirm={() => deleteUser.mutate({ id: u.id })} />
              )}
            </div>
          </Row>
        ))}
      </Card>

      <Pagination page={page} pageCount={pageCount} total={total} pageSize={20} onChange={setPage} />

      {/* Create / Edit Drawer */}
      <Drawer
        open={!!drawer}
        title={drawer?.mode === 'create' ? 'New user' : `Edit — ${drawer?.user?.fullName || ''}`}
        onClose={() => setDrawer(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDrawer(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={createUser.isPending || updateUser.isPending}
              onClick={handleSubmit}
            >
              {drawer?.mode === 'create' ? 'Create account' : 'Save changes'}
            </Button>
          </>
        }
      >
        <Field label="Full name" required={drawer?.mode === 'create'}>
          <Input value={form.fullName} onChange={setF('fullName')} placeholder="Dr. Jane Doe" />
        </Field>
        <Field label="Email" required={drawer?.mode === 'create'}>
          <Input
            type="email"
            value={form.email}
            onChange={setF('email')}
            placeholder="user@example.com"
            disabled={drawer?.mode === 'edit'}
            style={drawer?.mode === 'edit' ? { opacity: 0.5 } : {}}
          />
        </Field>
        {drawer?.mode === 'create' && (
          <Field label="Password" required hint="Min. 8 characters">
            <Input type="password" value={form.password} onChange={setF('password')} placeholder="••••••••" />
          </Field>
        )}
        <Field label="Role">
          <Select value={form.role} onChange={setF('role')}>
            {ROLES.map((r) => (
              <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>
            ))}
          </Select>
          {form.role === 'SUPER_ADMIN' && (
            <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.orange, marginTop: 5 }}>
              ⚠ SUPER_ADMIN has unrestricted access to all modules and data.
            </div>
          )}
        </Field>
        <Field label="Phone">
          <Input value={form.phone} onChange={setF('phone')} placeholder="+216 xx xxx xxx" />
        </Field>
        <Field label="Department">
          <Select value={form.departmentId} onChange={setF('departmentId')}>
            <option value="">— None —</option>
            {(departments.data || []).map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </Select>
        </Field>
        {drawer?.mode === 'edit' && (
          <Field label="Account status">
            <Select
              value={form.isActive ? 'true' : 'false'}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.value === 'true' }))}
            >
              <option value="true">Active</option>
              <option value="false">Inactive (deactivated)</option>
            </Select>
          </Field>
        )}
        {formError && (
          <div style={{ fontFamily: FONT, fontSize: 12, color: C.danger, marginTop: 8 }}>{formError}</div>
        )}
      </Drawer>

      {/* Password Reset Drawer */}
      <Drawer
        open={!!pwDrawer}
        title="Reset password"
        onClose={() => setPwDrawer(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPwDrawer(null)}>Cancel</Button>
            <Button variant="primary" disabled={resetPassword.isPending} onClick={handlePasswordReset}>
              Set new password
            </Button>
          </>
        }
      >
        <Field label="New password" required hint="Min. 8 characters">
          <Input
            type="password"
            value={pwForm.password}
            onChange={(e) => setPwForm((p) => ({ ...p, password: e.target.value }))}
            placeholder="••••••••"
          />
        </Field>
        <Field label="Confirm password" error={pwError && pwForm.password !== pwForm.confirm ? pwError : ''}>
          <Input
            type="password"
            value={pwForm.confirm}
            onChange={(e) => setPwForm((p) => ({ ...p, confirm: e.target.value }))}
            placeholder="••••••••"
          />
        </Field>
        {pwError && (
          <div style={{ fontFamily: FONT, fontSize: 12, color: C.danger, marginTop: 8 }}>{pwError}</div>
        )}
        <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.faint, marginTop: 12 }}>
          This immediately replaces the account password. The user will need to sign in again.
        </div>
      </Drawer>
    </motion.div>
  );
}
