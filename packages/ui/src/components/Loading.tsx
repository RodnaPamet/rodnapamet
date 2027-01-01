import css from './Loading.module.css';

/** While something is on its way, a band of embroidery grows. */
export function Loading({ label }: { readonly label: string }) {
  return (
    <div role="status" className={css['loading']}>
      <span className={css['band']} />
      {label}
    </div>
  );
}
