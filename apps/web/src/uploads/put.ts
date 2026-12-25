interface Course {
  readonly signal: AbortSignal;
  /** How many bytes have left so far. */
  readonly onSent: (bytes: number) => void;
}

/** Sends bytes to an address, and says whether all of them arrived. Never throws. */
export type Put = (address: string, bytes: Blob, course: Course) => Promise<boolean>;

/** A connection on which nothing moves for so long is dead, also if the browser does not notice. */
export const SILENCE = 2 * 60 * 1000;

/** Not with "fetch": it can not tell how much has left, and one part takes minutes on a slow connection. */
export const put: Put = (address, bytes, { signal, onSent }) =>
  new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }
    const request = new XMLHttpRequest();
    const stop = () => {
      request.abort();
    };
    let silence = setTimeout(stop, SILENCE);
    signal.addEventListener('abort', stop);
    request.upload.onprogress = ({ loaded }) => {
      clearTimeout(silence);
      silence = setTimeout(stop, SILENCE);
      onSent(loaded);
    };
    // Comes last in every case, and after a broken connection the status is 0.
    request.onloadend = () => {
      clearTimeout(silence);
      signal.removeEventListener('abort', stop);
      resolve(request.status === 200);
    };
    request.open('PUT', address);
    request.send(bytes);
  });
