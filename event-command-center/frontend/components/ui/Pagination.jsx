'use client';

import { useMemo, useState, useEffect } from 'react';
import { C, FONT } from '@/lib/theme';
import { Button } from '@/components/ui/primitives';

// Page-based pagination — the summit's data density (dozens to low hundreds
// of rows per module) doesn't warrant virtualization; a simple page slice
// keeps every row keyboard/screen-reader reachable and the DOM small.
export function usePagination(items, pageSize = 12) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));

  // Clamp back into range when filters shrink the result set out from under
  // the current page (e.g. searching while on page 3 of 1).
  useEffect(() => {
    if (page > pageCount) setPage(1);
  }, [pageCount, page]);

  const pageItems = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize]
  );

  return { page, setPage, pageCount, pageItems, total: items.length };
}

export function Pagination({ page, pageCount, onChange, total, pageSize }) {
  if (pageCount <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, padding: '0 2px' }}>
      <span style={{ fontFamily: FONT, fontSize: 12, color: C.faint }}>
        {from}–{to} of {total}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Button variant="subtle" small disabled={page <= 1} onClick={() => onChange(page - 1)}>Prev</Button>
        <span style={{ fontFamily: FONT, fontSize: 12, color: C.sub, minWidth: 46, textAlign: 'center' }}>
          {page} / {pageCount}
        </span>
        <Button variant="subtle" small disabled={page >= pageCount} onClick={() => onChange(page + 1)}>Next</Button>
      </div>
    </div>
  );
}
