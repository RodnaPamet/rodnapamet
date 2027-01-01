import css from './Form.module.css';

/** A question with a few answers that can all be seen at once. */
export function Choices({
  question,
  name,
  several = false,
  required,
  options,
  chosen = [],
}: {
  readonly question: string;
  readonly name: string;
  /** More than one answer may be given. */
  readonly several?: boolean;
  /** Nobody goes on without an answer: one of the options, or all of them if there can be several. */
  readonly required?: boolean;
  readonly options: readonly {
    readonly value: string;
    readonly text: string;
    readonly hint?: string;
  }[];
  /** What is chosen before anybody touches it. */
  readonly chosen?: readonly string[];
}) {
  return (
    <fieldset className={css['choices']}>
      <legend>{question}</legend>
      {options.map(({ value, text, hint }) => (
        <label key={value}>
          <input
            type={several ? 'checkbox' : 'radio'}
            name={name}
            value={value}
            required={required}
            defaultChecked={chosen.includes(value)}
          />
          <span>
            {text}
            {hint !== undefined && <small>{hint}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
