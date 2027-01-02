const ITEM = /^\/[a-z]{2}\/arhiv\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/u;

const SETTLEMENT = /^\/[a-z]{2}\/(?:selo|grad)\/[^/]+$/u;

/** The item of the archive whose page would lie in a folder. Only the database knows whether it is there. */
export const itemAt = (folder: string): string | undefined => ITEM.exec(folder)?.[1];

/** Whether the page in a folder shows something from the archive: one item, or what a settlement has. */
export const showsItems = (folder: string) => ITEM.test(folder) || SETTLEMENT.test(folder);
