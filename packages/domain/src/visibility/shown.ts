declare const shown: unique symbol;

/**
 * Data about a person after redact() has taken out what this viewer may not see. Answers of the API
 * accept people only in this form, and only redact.ts makes it (rule R6). The name of every type that is
 * in this form begins with "Shown", so that the rule recognises it.
 */
export type Shown<T extends object> = T & { readonly [shown]: true };
