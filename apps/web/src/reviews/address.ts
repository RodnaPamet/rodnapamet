const ID = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/iu;

/** Which item the address of a page is about, if it is about one. */
export const itemIn = (address: string): string | undefined => ID.exec(address)?.[0].toLowerCase();
