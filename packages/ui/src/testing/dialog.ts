/**
 * jsdom knows dialogs but can not open them. This much of the real thing is enough to test our own
 * part; that the keyboard stays inside and that Escape closes is tested in real browsers.
 */
export function teachDialogs(): void {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      if (!this.open) return;
      this.open = false;
      this.dispatchEvent(new Event('close'));
    },
  });
}
