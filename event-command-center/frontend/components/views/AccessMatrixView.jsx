'use client';

import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp } from '@/lib/theme';
import {
  useAccessMatrix, useUsers,
  useUpdateRoleCapability, useUpdateUserCapability,
} from '@/lib/queries';
import {
  Button, Select, Card, Row, PageHeader,
} from '@/components/ui/primitives';
import { Toolbar, FilterPill, Spacer } from '@/components/ui/Toolbar';

const ROLES = ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER', 'LOGISTICS', 'MEDIA', 'VOLUNTEER'];

const CAPABILITIES = [
  // Nav Capabilities
  { group: 'Navigation Access', key: 'nav.overview', label: 'Overview Dashboard' },
  { group: 'Navigation Access', key: 'nav.speakers', label: 'Speakers Module' },
  { group: 'Navigation Access', key: 'nav.sessions', label: 'Sessions Module' },
  { group: 'Navigation Access', key: 'nav.venues', label: 'Venues Module' },
  { group: 'Navigation Access', key: 'nav.finance', label: 'Finance Ledger' },
  { group: 'Navigation Access', key: 'nav.media', label: 'Media & PR' },
  { group: 'Navigation Access', key: 'nav.tasks', label: 'Tasks Matrix' },
  { group: 'Navigation Access', key: 'nav.users', label: 'User & Access Admin' },
  { group: 'Navigation Access', key: 'nav.procurement', label: 'Procurement Pipeline' },
  { group: 'Navigation Access', key: 'nav.leads', label: 'Sponsor Prospecting CRM' },
  { group: 'Navigation Access', key: 'nav.compliance', label: 'Risk & Compliance Tracker' },
  { group: 'Navigation Access', key: 'nav.registrations', label: 'Registrations' },

  // Action Capabilities
  { group: 'Content Operations', key: 'speakers.write', label: 'Create/Edit Speakers' },
  { group: 'Content Operations', key: 'speakers.delete', label: 'Delete Speakers' },
  { group: 'Content Operations', key: 'sessions.write', label: 'Schedule/Edit Sessions' },
  { group: 'Content Operations', key: 'sessions.delete', label: 'Delete Sessions' },
  { group: 'Content Operations', key: 'venues.write', label: 'Manage Venues' },
  { group: 'Content Operations', key: 'venues.delete', label: 'Delete Venues' },

  // Financial & Media Operations
  { group: 'Financial & Media', key: 'finance.write', label: 'Log Expenses & Sponsorships' },
  { group: 'Financial & Media', key: 'finance.delete', label: 'Delete Financial Records' },
  { group: 'Financial & Media', key: 'media.write', label: 'Manage Media Assets & Milestones' },
  { group: 'Financial & Media', key: 'media.delete', label: 'Delete Media Assets' },
  { group: 'Financial & Media', key: 'procurement.write', label: 'Manage Procurement & Vendors' },
  { group: 'Financial & Media', key: 'procurement.delete', label: 'Delete Procurement Records' },
  { group: 'Financial & Media', key: 'leads.write', label: 'Manage Sponsor Leads' },
  { group: 'Financial & Media', key: 'leads.delete', label: 'Delete Sponsor Leads' },

  // System & Administration
  { group: 'System & Admin', key: 'tasks.create', label: 'Create Tasks' },
  { group: 'System & Admin', key: 'tasks.manageAny', label: 'Manage Department/Any Tasks' },
  { group: 'System & Admin', key: 'users.write', label: 'Manage Users' },
  { group: 'System & Admin', key: 'compliance.write', label: 'Manage Compliance Deadlines' },
  { group: 'System & Admin', key: 'compliance.delete', label: 'Delete Compliance Deadlines' },
  { group: 'System & Admin', key: 'registrations.write', label: 'Manage Registrations & Teams' },
  { group: 'System & Admin', key: 'registrations.delete', label: 'Delete Registrations & Teams' },
];

function CapabilityToggle({ checked, disabled, onChange }) {
  return (
    <div
      onClick={() => !disabled && onChange(!checked)}
      style={{
        width: 36,
        height: 20,
        borderRadius: 10,
        background: checked ? C.blue : 'rgba(255,255,255,0.1)',
        padding: 2,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        transition: 'background 0.2s ease',
        display: 'inline-flex',
        alignItems: 'center',
      }}
    >
      <motion.div
        animate={{ x: checked ? 16 : 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        style={{
          width: 16,
          height: 16,
          borderRadius: '50%',
          background: checked ? '#001929' : C.sub,
        }}
      />
    </div>
  );
}

export default function AccessMatrixView() {
  const matrixQuery = useAccessMatrix();
  const usersQuery = useUsers();
  const updateRoleCap = useUpdateRoleCapability();
  const updateUserCap = useUpdateUserCapability();

  const [activeTab, setActiveTab] = useState('roleMatrix'); // 'roleMatrix' | 'userOverrides'
  const [selectedUser, setSelectedUser] = useState('');

  const roleMap = useMemo(() => {
    const map = {};
    const list = matrixQuery.data?.rolePermissions || [];
    for (const item of list) {
      map[`${item.role}:${item.capability}`] = item.granted;
    }
    return map;
  }, [matrixQuery.data]);

  const userMap = useMemo(() => {
    const map = {};
    const list = matrixQuery.data?.userPermissions || [];
    for (const item of list) {
      map[`${item.user_id}:${item.capability}`] = item.granted;
    }
    return map;
  }, [matrixQuery.data]);

  const groups = useMemo(() => {
    const map = {};
    for (const cap of CAPABILITIES) {
      if (!map[cap.group]) map[cap.group] = [];
      map[cap.group].push(cap);
    }
    return map;
  }, []);

  const usersList = usersQuery.data || [];

  function handleRoleToggle(role, capability, currentGranted) {
    updateRoleCap.mutate({
      role,
      capability,
      granted: !currentGranted,
    });
  }

  function handleUserToggle(userId, capability, currentGranted) {
    updateUserCap.mutate({
      userId,
      capability,
      granted: !currentGranted,
    });
  }

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        title="Webmaster Access Matrix"
        sub="Role & User Capability Dashboard — Realtime Access Control"
      />

      <Toolbar>
        <FilterPill
          label="Role Capabilities Matrix"
          active={activeTab === 'roleMatrix'}
          onClick={() => setActiveTab('roleMatrix')}
        />
        <FilterPill
          label="User Specific Overrides"
          active={activeTab === 'userOverrides'}
          onClick={() => setActiveTab('userOverrides')}
        />
        <Spacer />
      </Toolbar>

      {activeTab === 'roleMatrix' && (
        <Card style={{ marginTop: 16, overflowX: 'auto', padding: 0 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: FONT, fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${C.borderSoft}`, background: 'rgba(255,255,255,0.02)' }}>
                <th style={{ textAlign: 'left', padding: '14px 16px', color: C.sub, fontWeight: 600, minWidth: 220 }}>
                  Capability / Module
                </th>
                {ROLES.map((role) => (
                  <th key={role} style={{ textAlign: 'center', padding: '14px 10px', color: C.text, fontWeight: 600, minWidth: 120 }}>
                    <span style={{ fontSize: 11, letterSpacing: 0.5 }}>{role.replace(/_/g, ' ')}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(groups).map(([groupName, caps]) => (
                <React.Fragment key={groupName}>
                  <tr>
                    <td colSpan={ROLES.length + 1} style={{ padding: '8px 16px', background: 'rgba(0,171,252,0.04)', color: C.blue, fontWeight: 600, fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                      {groupName}
                    </td>
                  </tr>
                  {caps.map((cap) => (
                    <tr key={cap.key} style={{ borderBottom: `1px solid ${C.borderSoft}` }}>
                      <td style={{ padding: '10px 16px', color: C.text, fontWeight: 500, fontSize: 12.5 }}>
                        {cap.label}
                        <div style={{ color: C.faint, fontSize: 10, fontFamily: 'monospace' }}>{cap.key}</div>
                      </td>
                      {ROLES.map((role) => {
                        const key = `${role}:${cap.key}`;
                        // Default to true for SUPER_ADMIN if not explicitly false
                        const defaultVal = role === 'SUPER_ADMIN' ? true : false;
                        const isGranted = roleMap[key] !== undefined ? roleMap[key] : defaultVal;
                        const isSuperAdminLock = role === 'SUPER_ADMIN' && cap.key === 'nav.users';

                        return (
                          <td key={role} style={{ padding: '10px', textAlign: 'center' }}>
                            <CapabilityToggle
                              checked={isGranted}
                              disabled={isSuperAdminLock || updateRoleCap.isPending}
                              onChange={() => handleRoleToggle(role, cap.key, isGranted)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {activeTab === 'userOverrides' && (
        <Card style={{ marginTop: 16, padding: 20 }}>
          <div style={{ marginBottom: 20 }}>
            <label style={{ display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 500, color: C.sub, marginBottom: 8 }}>
              Select User to Manage Custom Overrides
            </label>
            <Select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              style={{ maxWidth: 400 }}
            >
              <option value="">— Select a user account —</option>
              {usersList.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email}) — [{u.role}]
                </option>
              ))}
            </Select>
          </div>

          {selectedUser ? (
            <div>
              <div style={{ fontFamily: FONT, fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 14 }}>
                Capability Overrides for {usersList.find((u) => u.id === selectedUser)?.fullName}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {CAPABILITIES.map((cap) => {
                  const key = `${selectedUser}:${cap.key}`;
                  const isGranted = userMap[key] ?? false;
                  return (
                    <div
                      key={cap.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        background: 'rgba(255,255,255,0.02)',
                        border: `1px solid ${C.borderSoft}`,
                        borderRadius: 8,
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ fontFamily: FONT, fontSize: 13, fontWeight: 500, color: C.text }}>
                          {cap.label}
                        </div>
                        <div style={{ fontFamily: FONT, fontSize: 11, color: C.faint }}>{cap.key}</div>
                      </div>
                      <CapabilityToggle
                        checked={isGranted}
                        disabled={updateUserCap.isPending}
                        onChange={() => handleUserToggle(selectedUser, cap.key, isGranted)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div style={{ padding: '32px 0', textAlign: 'center', fontFamily: FONT, fontSize: 13, color: C.faint }}>
              Select a user from the dropdown above to view or toggle individual capability overrides.
            </div>
          )}
        </Card>
      )}
    </motion.div>
  );
}
