import { clockOf, copiesOf } from '@rodnapamet/domain';
import { Card } from '@rodnapamet/ui';
import type { ReactNode } from 'react';

/** Something in the archive, as far as its card shows it. */
export interface ItemOnCard {
  readonly id: string;
  readonly title: string;
  /** How long it can be heard. */
  readonly seconds: number | null;
  readonly picture: { readonly width: number; readonly height: number } | null;
}

/** One thing among others from the archive. It leads to its page. */
export function ItemCard({
  item: { id, title, seconds, picture },
  kind,
  addresses,
  children,
}: {
  readonly item: ItemOnCard;
  /** "Снимка" or "Запис". */
  readonly kind: string | undefined;
  readonly addresses: {
    /** What stands before the number of an item in the address of its page. */
    readonly item: string;
    /** Under which our server has the pictures. */
    readonly items: string;
  };
  /** From where and when it is. */
  readonly children: ReactNode;
}) {
  const sort = [kind, seconds !== null && clockOf(seconds)];
  const view = (name: string) => `${addresses.items}/${id}/pages/1/views/${name}`;
  const copies = picture ? copiesOf(picture).filter(({ name }) => name !== 'large') : [];
  return (
    <Card
      href={`${addresses.item}/${id}`}
      title={title}
      kind={sort.filter(Boolean).join(' ')}
      tone="red"
      picture={
        picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- Our copies have the right size already.
          <img
            src={view('small')}
            srcSet={copies.map(({ name, width }) => `${view(name)} ${String(width)}w`).join(', ')}
            sizes="(width < 560px) 90vw, 260px"
            alt=""
            loading="lazy"
          />
        ) : undefined
      }
    >
      {children}
    </Card>
  );
}
