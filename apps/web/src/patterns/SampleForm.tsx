'use client';

import { FormColumn, Notice } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';

/** A form that sends nothing and says so. */
export function SampleForm({
  label,
  answer,
  children,
}: {
  readonly label: string;
  readonly answer: string;
  readonly children: ReactNode;
}) {
  const [sent, setSent] = useState(false);
  return (
    <>
      <FormColumn
        aria-label={label}
        onSubmit={(event) => {
          event.preventDefault();
          setSent(true);
        }}
      >
        {children}
      </FormColumn>
      <Notice>{sent ? answer : undefined}</Notice>
    </>
  );
}
