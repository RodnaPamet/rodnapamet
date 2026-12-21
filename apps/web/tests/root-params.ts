/** Stands in for "next/root-params", which gives the parts of the address above the first layout. */
let current: string | undefined;

export const locale = () => Promise.resolve(current);

/** Says at which address the test is. */
export const visit = (asked: string | undefined) => {
  current = asked;
};
