import Image from 'next/image';

/** Fills the card it stands in. The title of the card says what it shows. */
export const photo = (src: string) => (
  <Image src={src} alt="" fill sizes="(width < 520px) 100vw, 330px" quality={75} />
);
