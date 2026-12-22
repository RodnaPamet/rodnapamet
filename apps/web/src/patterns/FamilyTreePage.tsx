import { Parchment, Slip, Stripe } from '@rodnapamet/ui';
import { useLocale } from 'next-intl';
import { addressOf } from '../shell/places.ts';
import { Pedigree } from './Pedigree.tsx';
import { Sample } from './Sample.tsx';
import { useTexts } from './texts.ts';

const HERE = '/obraztsi/darvo';

/** A page of the members' area, with the editor of a family tree in it. */
export function FamilyTreePage() {
  const { tree, nothingSaved } = useTexts();
  const here = addressOf(HERE, useLocale());
  return (
    <Sample here={HERE} signedIn>
      <Stripe tone="red" level={1}>
        {tree.title}
      </Stripe>
      <Parchment>
        <Slip
          label={tree.membersLabel}
          here={here}
          links={tree.members.map((text, index) => ({
            href: index === 0 ? here : `#${index}`,
            text,
          }))}
        />
      </Parchment>
      <Pedigree t={tree} nothingSaved={nothingSaved} />
    </Sample>
  );
}
