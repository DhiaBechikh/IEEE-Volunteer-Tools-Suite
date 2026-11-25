'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { C, fadeUp } from '@/lib/theme';
import { can, ALL_ROLES, canEditTask, canUpdateTaskStatus, canDeleteTask } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import { apiFetch } from '@/lib/api';
import {
  useTasks, useCreateTask, useUpdateTask, useToggleTask, useUpdateTaskStatus, useDeleteTask,
  useDepartments, useCreateDepartment, useUpdateDepartment, useDeleteDepartment,
  useUsers, apiErrorMessage,
} from '@/lib/queries';
import { RELATED_HREF } from '@/lib/mappers';
import {
  Button, Field, Input, Textarea, Select, StatusPill,
  PageHeader, Card, EmptyState, Row,
} from '@/components/ui/primitives';
import { Toolbar, SearchInput, FilterPill, FilterSelect, Spacer } from '@/components/ui/Toolbar';
import Drawer from '@/components/ui/Drawer';
import ExportButton from '@/components/ui/ExportButton';

const PRIORITY_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
const PRIORITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
// Local calendar date, not UTC — toISOString() shifts the date near midnight
// for any timezone not exactly at UTC+0 (see AUDIT.md DATE off-by-one).
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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

function Checkbox({ done, onToggle, disabled }) {
  return (
    <motion.button
      onClick={(e) => { e.stopPropagation(); if (!disabled) onToggle(); }}
      whileTap={disabled ? {} : { scale: 0.9 }}
      style={{
        width: 16, height: 16, borderRadius: 5, flexShrink: 0,
        border: `1px solid ${done ? C.blue : C.border}`,
        background: done ? C.blue : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: disabled ? 'default' : 'pointer', padding: 0,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {done ? <span style={{ fontSize: 10, color: '#00202F', lineHeight: 1 }}>✓</span> : null}
    </motion.button>
  );
}

function TaskRow({ t, canEdit, canToggleStatus, canDelete, selected, onToggleSelect, onEdit, onToggle, onDelete }) {
  const isOverdue = t.dueDate && t.dueDate < today() && !t.done;
  return (
    <Row onClick={onEdit}>
      <Checkbox done={selected} onToggle={onToggleSelect} />
      <Checkbox done={t.done} onToggle={onToggle} disabled={!canToggleStatus} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, textDecoration: t.done ? 'line-through' : 'none', color: t.done ? C.faint : C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {t.title}
          {t.source === 'SYSTEM' ? (
            <span style={{ marginLeft: 8, fontSize: 9.5, letterSpacing: 0.5, color: C.faint, border: `1px solid ${C.border}`, borderRadius: 4, padding: '1px 5px' }}>
              AUTO
            </span>
          ) : null}
        </span>
        {/* The entity this task exists because of — a cascaded task should say
            what triggered it and let you jump straight there. */}
        {t.relatedLabel && RELATED_HREF[t.relatedType] ? (
          <Link
            href={RELATED_HREF[t.relatedType]}
            onClick={(e) => e.stopPropagation()}
            style={{ display: 'inline-block', marginTop: 2, fontSize: 11, color: C.faint, textDecoration: 'none' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = C.blue; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = C.faint; }}
          >
            ↳ {t.relatedType}: {t.relatedLabel}
          </Link>
        ) : null}
      </span>
      {t.assignedRole ? (
        <span style={{ fontSize: 11, color: C.sub, flexShrink: 0 }}>{t.assignedRole.replace(/_/g, ' ')}</span>
      ) : null}
      {t.dueDate ? (
        <span style={{ fontSize: 11.5, color: isOverdue ? C.orange : C.faint, flexShrink: 0 }}>{t.dueDate}</span>
      ) : null}
      <span style={{ width: 80, flexShrink: 0 }}>
        <StatusPill value={t.priority} />
      </span>
      {canEdit ? <Button variant="subtle" small onClick={(e) => { e.stopPropagation(); onEdit(); }}>Edit</Button> : null}
      {canDelete ? <DeleteButton onConfirm={onDelete} /> : null}
    </Row>
  );
}

// Power-user macro bar — appears once anything is checked, so a burst of
// data entry (mark 8 tasks done after a work session, reassign 5 when a
// volunteer drops out) is one click instead of one click per row.
function BulkActionBar({ count, pending, onMarkDone, onMarkPending, onReassign, onDelete, onClear }) {
  const [reassignRole, setReassignRole] = useState('');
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
      <Button variant="ghost" small disabled={pending} onClick={onMarkDone}>Mark done</Button>
      <Button variant="ghost" small disabled={pending} onClick={onMarkPending}>Mark pending</Button>
      <Select
        value={reassignRole}
        onChange={(e) => setReassignRole(e.target.value)}
        style={{ width: 150, padding: '5px 8px', fontSize: 12 }}
      >
        <option value="">Reassign to…</option>
        {ALL_ROLES.map((r) => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
      </Select>
      <Button
        variant="ghost"
        small
        disabled={pending || !reassignRole}
        onClick={() => { onReassign(reassignRole); setReassignRole(''); }}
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

function emptyForm(t) {
  return {
    title: t?.title || '',
    description: t?.description || '',
    assignedRole: t?.assignedRole || '',
    departmentId: t?.departmentId || '',
    priority: t?.priority || 'MEDIUM',
    dueDate: t?.dueDate || '',
    dependsOnTaskIds: t?.dependsOnTaskIds || [],
  };
}

function TaskDrawer({ entity, onClose }) {
  const [form, setForm] = useState(() => emptyForm(entity));
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const create = useCreateTask();
  const update = useUpdateTask();
  const departments = useDepartments();
  const allTasks = useTasks();
  const pending = create.isPending || update.isPending;

  // Same shared ['tasks'] cache the list view already holds — no extra
  // request. Excludes itself; the backend also rejects self-reference and
  // dangling ids, this is just so the picker doesn't offer them.
  const candidateTasks = (allTasks.data || []).filter((t) => t.id !== entity?.id);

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
      description: form.description || undefined,
      assignedRole: form.assignedRole || undefined,
      departmentId: form.departmentId || undefined,
      priority: form.priority,
      dueDate: form.dueDate || undefined,
      dependsOnTaskIds: form.dependsOnTaskIds,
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
      title={entity ? 'Edit task' : 'New task'}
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
        <Input value={form.title} onChange={set('title')} placeholder="Confirm catering headcount" autoFocus />
      </Field>
      <Field label="Description">
        <Textarea value={form.description} onChange={set('description')} />
      </Field>
      <Field label="Assign to role">
        <Select value={form.assignedRole} onChange={set('assignedRole')}>
          <option value="">Unassigned</option>
          {ALL_ROLES.map((r) => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
        </Select>
      </Field>
      <Field label="Department">
        <Select value={form.departmentId} onChange={set('departmentId')}>
          <option value="">No department</option>
          {(departments.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </Field>
      <Field label="Priority">
        <Select value={form.priority} onChange={set('priority')}>
          <option value="LOW">Low</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
          <option value="CRITICAL">Critical</option>
        </Select>
      </Field>
      <Field label="Due date">
        <Input type="date" value={form.dueDate} onChange={set('dueDate')} />
      </Field>
      <Field label="Depends on (blocked by)" hint="Feeds the Roadmap view's dependency lines — this task's line points back to each one checked here.">
        <div style={{ maxHeight: 140, overflowY: 'auto', border: `1px solid ${C.border}`, borderRadius: 8, padding: 6 }}>
          {candidateTasks.length === 0 ? (
            <div style={{ fontSize: 11.5, color: C.faint, padding: 4 }}>No other tasks yet.</div>
          ) : (
            candidateTasks.map((ct) => (
              <label key={ct.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px', fontSize: 12.5, color: C.text, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={form.dependsOnTaskIds.includes(ct.id)}
                  onChange={(e) => setForm((f) => ({
                    ...f,
                    dependsOnTaskIds: e.target.checked
                      ? [...f.dependsOnTaskIds, ct.id]
                      : f.dependsOnTaskIds.filter((id) => id !== ct.id),
                  }))}
                />
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ct.title}</span>
              </label>
            ))
          )}
        </div>
      </Field>
    </Drawer>
  );
}

const KANBAN_COLUMNS = [
  { id: 'PENDING', label: 'Pending', color: C.sub },
  { id: 'IN_PROGRESS', label: 'In Progress', color: C.blue },
  { id: 'BLOCKED', label: 'Blocked', color: C.orange },
  { id: 'COMPLETED', label: 'Completed', color: C.ok },
];

function KanbanBoard({ tasks, user, deptList, capabilities, onEdit, onUpdateStatus, onDelete }) {
  const [draggedTaskId, setDraggedTaskId] = useState(null);

  const handleDragStart = (e, taskId) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e, targetStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain');
    setDraggedTaskId(null);
    if (!taskId) return;
    const task = tasks.find((t) => t.id === taskId);
    if (task && task.status !== targetStatus) {
      if (canUpdateTaskStatus(user, task, deptList, capabilities)) {
        onUpdateStatus(taskId, targetStatus);
      }
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, minHeight: 400, alignItems: 'start' }}>
      {KANBAN_COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.id);
        return (
          <div
            key={col.id}
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, col.id)}
            style={{
              background: 'rgba(255,255,255,0.02)',
              border: `1px solid ${C.borderSoft}`,
              borderRadius: 12,
              padding: 12,
              display: 'flex', flexDirection: 'column', gap: 12,
              minHeight: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px' }}>
              <div style={{ width: 8, height: 8, borderRadius: 4, background: col.color }} />
              <div style={{ fontSize: 13, fontWeight: 600, color: C.text }}>{col.label}</div>
              <div style={{ fontSize: 11, color: C.faint, marginLeft: 'auto' }}>{colTasks.length}</div>
            </div>
            {colTasks.map((t) => (
              <KanbanCard
                key={t.id}
                t={t}
                canEdit={canEditTask(user, t, deptList, capabilities)}
                canDelete={canDeleteTask(user, t, deptList, capabilities)}
                isDragging={draggedTaskId === t.id}
                onDragStart={(e) => handleDragStart(e, t.id)}
                onDragEnd={() => setDraggedTaskId(null)}
                onEdit={() => onEdit(t)}
                onDelete={() => onDelete(t.id)}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function KanbanCard({ t, canEdit, canDelete, isDragging, onDragStart, onDragEnd, onEdit, onDelete }) {
  const isOverdue = t.dueDate && t.dueDate < today() && !t.done;
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      style={{
        background: C.panel, border: `1px solid ${C.borderSoft}`, borderRadius: 8, padding: 12,
        cursor: 'grab', opacity: isDragging ? 0.5 : 1, display: 'flex', flexDirection: 'column', gap: 8,
      }}
    >
      <div style={{ fontSize: 13, color: C.text, fontWeight: 500, lineHeight: 1.4 }}>
        {t.title}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <StatusPill value={t.priority} />
        {t.assignedRole && (
          <div style={{ fontSize: 10, color: C.sub, background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: 4 }}>
            {t.assignedRole.replace(/_/g, ' ')}
          </div>
        )}
      </div>
      {(t.dueDate || t.departmentName) && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
          {t.departmentName ? <div style={{ fontSize: 11, color: C.faint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '60%' }}>{t.departmentName}</div> : <div />}
          {t.dueDate && <div style={{ fontSize: 11, color: isOverdue ? C.orange : C.faint, flexShrink: 0 }}>{t.dueDate}</div>}
        </div>
      )}
      {(canEdit || canDelete) && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 4, borderTop: `1px solid ${C.borderSoft}`, paddingTop: 8 }}>
          {canEdit && <Button variant="subtle" small onClick={(e) => { e.stopPropagation(); onEdit(); }}>Edit</Button>}
          {canDelete && <DeleteButton onConfirm={onDelete} />}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Gantt lane view — a horizontal timeline lane per department, tasks
// plotted as points by due date, with a connector line drawn from each
// blocking task to the task it blocks ("Venue contract" -> "Book AV
// vendor"). Tasks without a due date can't be placed on a date axis, so
// they're excluded and counted rather than silently dropped.
// ---------------------------------------------------------------------------

const GANTT_ROW_H = 44;
const GANTT_UNITS = 1000;

function priorityDotColor(t) {
  if (t.done) return C.ok;
  if (t.priority === 'CRITICAL' || t.priority === 'HIGH') return C.orange;
  return C.blue;
}

function GanttView({ tasks, deptList }) {
  const dated = tasks.filter((t) => t.dueDate);
  const undatedCount = tasks.length - dated.length;

  if (dated.length === 0) {
    return (
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <EmptyState
          title="Nothing to plot yet"
          sub={undatedCount > 0 ? 'None of the visible tasks have a due date — add one to place it on the timeline.' : 'No tasks match the current filters.'}
        />
      </Card>
    );
  }

  const times = dated.map((t) => new Date(`${t.dueDate}T00:00:00`).getTime());
  const minMs = Math.min(...times);
  const maxMs = Math.max(...times);
  const span = Math.max(maxMs - minMs, 86400000);
  const pad = span * 0.08;
  const domainMin = minMs - pad;
  const domainSpan = (maxMs + pad) - domainMin;

  const xOf = (dateStr) => ((new Date(`${dateStr}T00:00:00`).getTime() - domainMin) / domainSpan) * GANTT_UNITS;

  const laneDefs = [...deptList.map((d) => ({ id: d.id, name: d.name })), { id: null, name: 'Unassigned' }]
    .map((lane) => ({ ...lane, tasks: dated.filter((t) => (t.departmentId || null) === lane.id) }))
    .filter((lane) => lane.tasks.length > 0)
    .map((lane, i) => ({ ...lane, y: i * GANTT_ROW_H + GANTT_ROW_H / 2 }));

  const yById = new Map();
  laneDefs.forEach((lane) => lane.tasks.forEach((t) => yById.set(t.id, lane.y)));
  const totalHeight = laneDefs.length * GANTT_ROW_H;

  const positioned = new Map(dated.map((t) => [t.id, { x: xOf(t.dueDate), y: yById.get(t.id) }]));

  const connectors = [];
  dated.forEach((t) => {
    (t.dependsOnTaskIds || []).forEach((depId) => {
      const from = positioned.get(depId);
      const to = positioned.get(t.id);
      if (from && to) connectors.push({ id: `${depId}->${t.id}`, from, to });
    });
  });

  const tickCount = 5;
  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const ms = domainMin + (domainSpan * i) / (tickCount - 1);
    return { xPct: (i / (tickCount - 1)) * 100, label: new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) };
  });

  return (
    <Card style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 14, fontSize: 11, color: C.faint }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: C.orange, display: 'inline-block' }} /> Critical/High
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: C.blue, display: 'inline-block' }} /> Medium/Low
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: C.ok, display: 'inline-block' }} /> Done
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 14, height: 1.5, background: C.orange, display: 'inline-block' }} /> Blocked by
        </span>
        {undatedCount > 0 ? <span style={{ marginLeft: 'auto' }}>{undatedCount} task(s) without a due date not shown</span> : null}
      </div>

      <div style={{ display: 'flex', overflowX: 'auto' }}>
        <div style={{ width: 140, flexShrink: 0 }}>
          <div style={{ height: 22 }} />
          {laneDefs.map((lane) => (
            <div
              key={lane.id ?? 'unassigned'}
              style={{ height: GANTT_ROW_H, display: 'flex', alignItems: 'center', fontSize: 12, fontWeight: 600, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
            >
              {lane.name}
            </div>
          ))}
        </div>

        <div style={{ flex: 1, minWidth: 480, position: 'relative' }}>
          <div style={{ height: 22, position: 'relative' }}>
            {ticks.map((tk, i) => (
              <span key={i} style={{ position: 'absolute', left: `${tk.xPct}%`, transform: 'translateX(-50%)', fontSize: 10, color: C.faint, whiteSpace: 'nowrap' }}>
                {tk.label}
              </span>
            ))}
          </div>

          <div style={{ position: 'relative', height: totalHeight }}>
            {laneDefs.map((lane, i) => (
              <div
                key={lane.id ?? 'unassigned'}
                style={{ position: 'absolute', top: i * GANTT_ROW_H, left: 0, right: 0, height: GANTT_ROW_H, borderTop: i === 0 ? 'none' : `1px solid ${C.borderSoft}` }}
              />
            ))}

            <svg
              width="100%"
              height={totalHeight}
              viewBox={`0 0 ${GANTT_UNITS} ${totalHeight}`}
              preserveAspectRatio="none"
              style={{ position: 'absolute', top: 0, left: 0 }}
            >
              {connectors.map((c) => (
                <line key={c.id} x1={c.from.x} y1={c.from.y} x2={c.to.x} y2={c.to.y} stroke={C.orange} strokeWidth={1.5} strokeOpacity={0.5} />
              ))}
            </svg>

            {dated.map((t) => {
              const pos = positioned.get(t.id);
              return (
                <div
                  key={t.id}
                  title={`${t.title} — due ${t.dueDate}${t.done ? ' — done' : ''}`}
                  style={{
                    position: 'absolute', left: `${(pos.x / GANTT_UNITS) * 100}%`, top: pos.y,
                    transform: 'translate(-50%, -50%)',
                    width: 11, height: 11, borderRadius: '50%',
                    background: priorityDotColor(t),
                    border: `2px solid ${C.bg}`,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Department management (SUPER_ADMIN only) — a second, independent Drawer.
// ---------------------------------------------------------------------------

function DepartmentRow({ d, users }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: d.name, description: d.description || '', supervisorUserId: d.supervisorUserId || '' });
  const update = useUpdateDepartment();
  const del = useDeleteDepartment();

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async () => {
    if (!form.name.trim()) return;
    await update.mutateAsync({
      id: d.id,
      name: form.name.trim(),
      description: form.description || undefined,
      supervisorUserId: form.supervisorUserId || null,
    });
    setEditing(false);
  };

  if (editing) {
    return (
      <Row style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Input value={form.name} onChange={set('name')} placeholder="Department name" />
          <Input value={form.description} onChange={set('description')} placeholder="Description" />
          <Select value={form.supervisorUserId} onChange={set('supervisorUserId')}>
            <option value="">No supervisor</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
          </Select>
        </div>
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          <Button variant="subtle" small onClick={() => setEditing(false)}>Cancel</Button>
          <Button variant="primary" small disabled={update.isPending} onClick={save}>Save</Button>
        </div>
      </Row>
    );
  }

  return (
    <Row>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, color: C.text }}>{d.name}</div>
        {d.description ? <div style={{ fontSize: 11.5, color: C.faint, marginTop: 2 }}>{d.description}</div> : null}
        <div style={{ fontSize: 11, color: C.sub, marginTop: 2 }}>{d.supervisorName ? `Supervised by ${d.supervisorName}` : 'No supervisor'}</div>
      </div>
      <Button variant="subtle" small onClick={(e) => { e.stopPropagation(); setEditing(true); }}>Edit</Button>
      <DeleteButton onConfirm={() => del.mutate({ id: d.id })} />
    </Row>
  );
}

function DepartmentsDrawer({ onClose }) {
  const departments = useDepartments();
  const usersQuery = useUsers();
  const users = usersQuery.data || [];
  const create = useCreateDepartment();
  const [newDept, setNewDept] = useState({ name: '', description: '', supervisorUserId: '' });

  const setNew = (key) => (e) => setNewDept((f) => ({ ...f, [key]: e.target.value }));

  const submitNew = async () => {
    if (!newDept.name.trim()) return;
    await create.mutateAsync({
      name: newDept.name.trim(),
      description: newDept.description || undefined,
      supervisorUserId: newDept.supervisorUserId || undefined,
    });
    setNewDept({ name: '', description: '', supervisorUserId: '' });
  };

  const list = departments.data || [];

  return (
    <Drawer open title="Departments" onClose={onClose}>
      <div style={{ marginBottom: 20, padding: 14, border: `1px solid ${C.borderSoft}`, borderRadius: 10 }}>
        <div style={{ fontSize: 12, fontWeight: 500, color: C.sub, marginBottom: 12 }}>+ New department</div>
        <Field label="Name">
          <Input value={newDept.name} onChange={setNew('name')} placeholder="Logistics" />
        </Field>
        <Field label="Description">
          <Input value={newDept.description} onChange={setNew('description')} placeholder="Venue, catering, transport" />
        </Field>
        <Field label="Supervisor">
          <Select value={newDept.supervisorUserId} onChange={setNew('supervisorUserId')}>
            <option value="">No supervisor</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
          </Select>
        </Field>
        <Button variant="primary" small disabled={create.isPending} onClick={submitNew}>Create</Button>
      </div>

      {departments.isLoading ? (
        <SkeletonRows />
      ) : list.length === 0 ? (
        <EmptyState title="No departments yet" />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {list.map((d) => <DepartmentRow key={d.id} d={d} users={users} />)}
        </Card>
      )}
    </Drawer>
  );
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export default function TasksView() {
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const capabilities = useAuthStore((s) => s.capabilities);
  const tasks = useTasks();
  const departments = useDepartments();
  const toggle = useToggleTask();
  const updateStatus = useUpdateTaskStatus();
  const deleteMutation = useDeleteTask();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [viewMode, setViewMode] = useState('LIST');
  const [drawer, setDrawer] = useState(null);
  const [deptDrawerOpen, setDeptDrawerOpen] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL'); // 'ALL' | 'NONE' | <departmentId>
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkPending, setBulkPending] = useState(false);

  const canCreate = can(role, 'tasks.create', capabilities);
  const toggleSelect = (id) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const clearSelection = () => setSelectedIds(new Set());

  const list = tasks.data || [];
  const deptList = departments.data || [];

  const allOpen = list.filter((t) => !t.done);
  const allDone = list.filter((t) => t.done);

  const searchLower = search.trim().toLowerCase();
  const filtered = list.filter((t) => {
    if (searchLower && !t.title.toLowerCase().includes(searchLower)) return false;
    if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
    if (deptFilter === 'NONE' && t.departmentId) return false;
    if (deptFilter !== 'ALL' && deptFilter !== 'NONE' && t.departmentId !== deptFilter) return false;
    return true;
  });

  const filteredOpen = filtered
    .filter((t) => !t.done)
    .sort((a, b) => {
      const p = (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
      if (p !== 0) return p;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  const filteredDone = filtered.filter((t) => t.done);

  const groups = deptList
    .map((d) => ({ dept: d, tasks: filteredOpen.filter((t) => t.departmentId === d.id) }))
    .concat([{ dept: null, tasks: filteredOpen.filter((t) => !t.departmentId) }]);

  const visibleGroups = (
    deptFilter === 'ALL'
      ? groups
      : deptFilter === 'NONE'
        ? groups.filter((g) => g.dept === null)
        : groups.filter((g) => g.dept && g.dept.id === deptFilter)
  ).filter((g) => g.tasks.length > 0);

  const isLoading = tasks.isLoading || departments.isLoading;

  // Bulk macros fire per-item requests directly (bypassing the single-item
  // mutation hooks' own success toasts, which would spam one per row) and
  // settle with one combined toast. Each action re-checks the same
  // data-driven permission (department supervisor, creator, role) per task
  // rather than trusting the selection blindly — a bulk click can't grant
  // more than the equivalent one-by-one clicks would have.
  async function runBulk({ title, eligible, ineligibleCount, request, verb }) {
    if (!eligible.length) {
      pushToast({ kind: 'error', title, message: 'None of the selected tasks are eligible for this action.' });
      return;
    }
    setBulkPending(true);
    try {
      const results = await Promise.allSettled(eligible.map(request));
      const okCount = results.filter((r) => r.status === 'fulfilled').length;
      qc.invalidateQueries({ queryKey: ['tasks'] });
      pushToast({
        kind: okCount === eligible.length ? 'success' : 'error',
        title,
        message: `${okCount}/${eligible.length} tasks ${verb}${ineligibleCount ? ` · ${ineligibleCount} skipped (no permission)` : ''}`,
      });
      clearSelection();
    } finally {
      setBulkPending(false);
    }
  }

  function bulkMarkDone(done) {
    const selected = filtered.filter((t) => selectedIds.has(t.id));
    const eligible = selected.filter((t) => canUpdateTaskStatus(user, t, deptList, capabilities));
    runBulk({
      title: 'BULK STATUS UPDATE',
      eligible,
      ineligibleCount: selected.length - eligible.length,
      request: (t) => apiFetch(`/tasks/${t.id}/status`, { method: 'PATCH', body: { status: done ? 'COMPLETED' : 'PENDING' } }),
      verb: `marked ${done ? 'done' : 'pending'}`,
    });
  }

  function bulkReassignRole(assignedRole) {
    if (!assignedRole) return;
    const selected = filtered.filter((t) => selectedIds.has(t.id));
    const eligible = selected.filter((t) => canEditTask(user, t, deptList, capabilities));
    runBulk({
      title: 'BULK REASSIGN',
      eligible,
      ineligibleCount: selected.length - eligible.length,
      request: (t) => apiFetch(`/tasks/${t.id}`, { method: 'PATCH', body: { assignedRole } }),
      verb: `reassigned to ${assignedRole.replace(/_/g, ' ')}`,
    });
  }

  function bulkDelete() {
    const selected = filtered.filter((t) => selectedIds.has(t.id));
    const eligible = selected.filter((t) => canDeleteTask(user, t, deptList, capabilities));
    runBulk({
      title: 'BULK DELETE',
      eligible,
      ineligibleCount: selected.length - eligible.length,
      request: (t) => apiFetch(`/tasks/${t.id}`, { method: 'DELETE' }),
      verb: 'removed',
    });
  }

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        title="Tasks"
        sub={`${allOpen.length} open · ${allDone.length} completed`}
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search tasks…" />
        <FilterPill active={priorityFilter === 'ALL'} onClick={() => setPriorityFilter('ALL')}>All</FilterPill>
        {PRIORITIES.map((p) => (
          <FilterPill key={p} active={priorityFilter === p} onClick={() => setPriorityFilter(p)}>
            {p.charAt(0) + p.slice(1).toLowerCase()}
          </FilterPill>
        ))}
        <FilterSelect value={deptFilter} onChange={setDeptFilter} width={170}>
          <option value="ALL">All departments</option>
          <option value="NONE">No department</option>
          {deptList.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </FilterSelect>
        {role === 'SUPER_ADMIN' ? (
          <Button variant="ghost" small onClick={() => setDeptDrawerOpen(true)}>Manage departments</Button>
        ) : null}
        <Spacer />
        <div style={{ display: 'flex', background: 'rgba(255,255,255,0.05)', borderRadius: 6, padding: 2 }}>
          <Button variant={viewMode === 'LIST' ? 'secondary' : 'ghost'} small onClick={() => setViewMode('LIST')}>List</Button>
          <Button variant={viewMode === 'KANBAN' ? 'secondary' : 'ghost'} small onClick={() => setViewMode('KANBAN')}>Board</Button>
          <Button variant={viewMode === 'GANTT' ? 'secondary' : 'ghost'} small onClick={() => setViewMode('GANTT')}>Roadmap</Button>
        </div>
        <ExportButton
          filename="tasks.csv"
          rows={filtered}
          columns={[
            { key: 'title', label: 'Title' },
            { key: 'status', label: 'Status' },
            { key: 'priority', label: 'Priority' },
            { key: 'assignedRole', label: 'Assigned Role' },
            { key: 'departmentName', label: 'Department' },
            { key: 'dueDate', label: 'Due Date' },
          ]}
        />
        {canCreate ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>New task</Button> : null}
      </Toolbar>

      {tasks.isError ? (
        <EmptyState
          title="Couldn't load tasks"
          sub={apiErrorMessage(tasks.error)}
          action={<Button variant="subtle" onClick={() => tasks.refetch()}>Retry</Button>}
        />
      ) : isLoading ? (
        <Card style={{ padding: 0, overflow: 'hidden' }}><SkeletonRows /></Card>
      ) : list.length === 0 ? (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <EmptyState title="No tasks yet" action={canCreate ? <Button variant="primary" onClick={() => setDrawer({ entity: null })}>New task</Button> : null} />
        </Card>
      ) : viewMode === 'KANBAN' ? (
        <KanbanBoard
          tasks={filtered}
          user={user}
          deptList={deptList}
          capabilities={capabilities}
          onEdit={(t) => setDrawer({ entity: t })}
          onUpdateStatus={(id, status) => updateStatus.mutate({ id, status })}
          onDelete={(id) => deleteMutation.mutate({ id })}
        />
      ) : viewMode === 'GANTT' ? (
        <GanttView tasks={filtered} deptList={deptList} />
      ) : (
        <>
          {selectedIds.size > 0 ? (
            <BulkActionBar
              count={selectedIds.size}
              pending={bulkPending}
              onMarkDone={() => bulkMarkDone(true)}
              onMarkPending={() => bulkMarkDone(false)}
              onReassign={bulkReassignRole}
              onDelete={bulkDelete}
              onClear={clearSelection}
            />
          ) : null}

          {visibleGroups.length === 0 ? (
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              <EmptyState title="Queue clear." />
            </Card>
          ) : (
            visibleGroups.map((g) => (
              <div key={g.dept ? g.dept.id : 'unassigned'} style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: C.text }}>
                    {g.dept ? g.dept.name : 'Unassigned'}
                  </span>
                  {g.dept?.supervisorName ? (
                    <span style={{ fontSize: 11, color: C.sub }}>Supervised by {g.dept.supervisorName}</span>
                  ) : null}
                  <span style={{ fontSize: 11, color: C.faint }}>{g.tasks.length}</span>
                </div>
                <Card style={{ padding: 0, overflow: 'hidden' }}>
                  {g.tasks.map((t) => (
                    <TaskRow
                      key={t.id}
                      t={t}
                      canEdit={canEditTask(user, t, deptList, capabilities)}
                      canToggleStatus={canUpdateTaskStatus(user, t, deptList, capabilities)}
                      canDelete={canDeleteTask(user, t, deptList, capabilities)}
                      selected={selectedIds.has(t.id)}
                      onToggleSelect={() => toggleSelect(t.id)}
                      onEdit={() => setDrawer({ entity: t })}
                      onToggle={() => toggle.mutate({ id: t.id, done: true })}
                      onDelete={() => deleteMutation.mutate({ id: t.id })}
                    />
                  ))}
                </Card>
              </div>
            ))
          )}

          {filteredDone.length > 0 && (
            <div style={{ marginTop: 4 }}>
              <div
                onClick={() => setShowDone((v) => !v)}
                style={{ fontSize: 12, color: C.faint, cursor: 'pointer', marginBottom: 8 }}
              >
                Completed ({filteredDone.length}) {showDone ? '▾' : '▸'}
              </div>
              {showDone && (
                <Card style={{ padding: 0, overflow: 'hidden' }}>
                  {filteredDone.map((t) => (
                    <TaskRow
                      key={t.id}
                      t={t}
                      canEdit={canEditTask(user, t, deptList, capabilities)}
                      canToggleStatus={canUpdateTaskStatus(user, t, deptList, capabilities)}
                      canDelete={canDeleteTask(user, t, deptList, capabilities)}
                      selected={selectedIds.has(t.id)}
                      onToggleSelect={() => toggleSelect(t.id)}
                      onEdit={() => setDrawer({ entity: t })}
                      onToggle={() => toggle.mutate({ id: t.id, done: false })}
                      onDelete={() => deleteMutation.mutate({ id: t.id })}
                    />
                  ))}
                </Card>
              )}
            </div>
          )}
        </>
      )}

      {drawer ? <TaskDrawer entity={drawer.entity} onClose={() => setDrawer(null)} /> : null}
      {deptDrawerOpen ? <DepartmentsDrawer onClose={() => setDeptDrawerOpen(false)} /> : null}
    </motion.div>
  );
}
