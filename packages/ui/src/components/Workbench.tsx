import type { ComponentProps, ReactNode } from 'react';
import css from './Workbench.module.css';

/**
 * Where something is made: a family tree, a crest. A calm sheet of light parchment with cloth
 * above and below, the tools on the cloth, and beside the sheet what is chosen on it.
 */
export function Workbench({
  tools,
  toolsLabel,
  side,
  sideLabel,
  children,
}: {
  readonly tools: ReactNode;
  readonly toolsLabel: string;
  readonly side: ReactNode;
  readonly sideLabel: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={css['bench']}>
      <div className={css['tools']} role="toolbar" aria-label={toolsLabel}>
        {tools}
      </div>
      <div className={css['work']}>
        <div className={css['sheet']}>{children}</div>
        <section className={css['side']} aria-label={sideLabel}>
          {side}
        </section>
      </div>
      <div className={css['hem']} />
    </div>
  );
}

/** Tools that belong together lie on one slip of parchment. */
export function ToolGroup({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className={css['group']}>
      {children}
    </div>
  );
}

export function ToolButton(props: Omit<ComponentProps<'button'>, 'className'>) {
  return <button type="button" {...props} className={css['tool']} />;
}
