const ITEM = /^\/[a-z]{2}\/arhiv\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/u;

/** The item of the archive whose page would lie in a folder. Only the database knows whether it is there. */
export const itemAt = (folder: string): string | undefined => ITEM.exec(folder)?.[1];
