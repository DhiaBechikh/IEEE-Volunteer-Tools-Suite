'use client';

import { motion } from 'framer-motion';
import { C, FONT, SPRING } from '@/lib/theme';
import { Input, Select } from '@/components/ui/primitives';

// The utility bar every module gets: search + filter pills/dropdowns + sort
// + trailing actions (usually the "Add X" button), all on one row.
export function Toolbar({ children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
      {children}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', width = 220 }) {
  return (
    <Input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{ width, flexShrink: 0 }}
    />
  );
}

// A toggleable pill filter — click to activate/deactivate. Used for quick
// binary/categorical filters (priority, status, department) alongside the
// heavier dropdown Select for open-ended fields.
export function FilterPill({ active, onClick, children, label }) {
  return (
    <motion.button
      onClick={onClick}
      whileTap={{ scale: 0.96 }}
      transition={SPRING.ui}
      style={{
        fontFamily: FONT, fontSize: 12, fontWeight: 500,
        padding: '5px 11px', borderRadius: 999, cursor: 'pointer',
        border: `1px solid ${active ? 'rgba(0,171,252,0.5)' : C.border}`,
        background: active ? C.blueDim : 'transparent',
        color: active ? C.blue : C.sub,
        whiteSpace: 'nowrap',
      }}
    >
      {children ?? label}
    </motion.button>
  );
}

// A labeled dropdown filter (department, category, ...). Thin wrapper over
// Select so every module's filter row looks identical.
export function FilterSelect({ value, onChange, children, width = 150 }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} style={{ width, flexShrink: 0, padding: '7px 10px', fontSize: 12.5 }}>
      {children}
    </Select>
  );
}

export function SortSelect({ value, onChange, options, width = 160 }) {
  return (
    <FilterSelect value={value} onChange={onChange} width={width}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{`Sort: ${o.label}`}</option>
      ))}
    </FilterSelect>
  );
}

export function Spacer() {
  return <div style={{ flex: 1 }} />;
}
