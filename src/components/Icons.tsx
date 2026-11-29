import type { ReactElement } from 'react';

export function SeverityIcon({ level }: { readonly level: 'good' | 'warn' | 'danger' }): ReactElement {
  if (level === 'good') {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 fill-current">
        <path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm3.7 6.3-4.3 4.4a1 1 0 0 1-1.4 0L6.3 11a1 1 0 1 1 1.4-1.4l1 1 3.6-3.7a1 1 0 0 1 1.4 1.4Z" />
      </svg>
    );
  }
  if (level === 'warn') {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 fill-current">
        <path d="M10 2 1.8 17h16.4L10 2Zm0 5a1 1 0 0 1 1 1v4a1 1 0 1 1-2 0V8a1 1 0 0 1 1-1Zm0 8.5a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Z" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 fill-current">
      <path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm1 4v5a1 1 0 1 1-2 0V6a1 1 0 1 1 2 0Zm-1 8.5a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Z" />
    </svg>
  );
}
