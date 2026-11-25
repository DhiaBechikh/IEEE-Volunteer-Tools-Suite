'use client';

import { Button } from '@/components/ui/primitives';
import { exportCsv } from '@/lib/csv';

// Drop into any Toolbar next to the filters — exports exactly the rows
// already on screen (whatever's currently filtered/searched), formatted for
// university financial reporting or a quick sponsor/vendor handoff.
export default function ExportButton({ filename, rows, columns, label = 'Export view' }) {
  return (
    <Button
      variant="ghost"
      small
      disabled={!rows.length}
      onClick={() => exportCsv(filename, rows, columns)}
      title={rows.length ? `Export ${rows.length} row(s) as CSV` : 'Nothing to export'}
    >
      ⬇ {label} ({rows.length})
    </Button>
  );
}
