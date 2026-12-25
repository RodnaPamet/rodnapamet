/** An answer that is kept, with what to do when it cannot be asked for again. */
interface Keeping {
  /** After so many milliseconds the next question asks for a new answer, but does not wait for it. */
  readonly milliseconds: number;
  /** Whoever asks after so many milliseconds does wait for it, so that nobody gets a very old answer. */
  readonly longest: number;
  readonly onProblem: (problem: unknown) => void;
}

/**
 * For work whose answer many visitors need and that hardly ever changes. It is done by one of them at
 * a time, and if it fails the answer from before stays.
 */
export function kept<Answer>(
  work: () => Promise<Answer>,
  { milliseconds, longest, onProblem }: Keeping,
): () => Promise<Answer> {
  let last: { readonly answer: Answer; readonly at: number } | undefined;
  let running: Promise<Answer> | undefined;

  async function ask(): Promise<Answer> {
    try {
      const answer = await work();
      last = { answer, at: Date.now() };
      return answer;
    } finally {
      running = undefined;
    }
  }

  return async () => {
    const age = last ? Date.now() - last.at : 0;
    if (last && age < milliseconds) return last.answer;
    const first = running === undefined;
    running = running ?? ask();
    if (!last) return running;
    if (first) running.catch(onProblem);
    const { answer } = last;
    return age < longest ? answer : running.catch(() => answer);
  };
}
