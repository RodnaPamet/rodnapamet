/** Leads a browser to a file in the storage, for a while. */
export interface Links {
  /**
   * An address that works for this file only, and for so many seconds. Whoever has it can read the file, so it is
   * made only for somebody who may, and works no longer than it has to. "asDownload": the browser saves the file
   * and does not open it.
   */
  readonly to: (
    key: string,
    how: { readonly seconds: number; readonly asDownload: boolean },
  ) => Promise<string>;
}
