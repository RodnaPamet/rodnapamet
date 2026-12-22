/** Does the work when somebody first asks for it, and gives the same answer from then on. */
export function once<Answer>(work: () => Answer): () => Answer {
  let done: { readonly answer: Answer } | undefined;
  return () => {
    // Not with "??=", because the coverage report does not count that as a condition.
    done = done ?? { answer: work() };
    return done.answer;
  };
}
