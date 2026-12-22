declare const shown: unique symbol;

/**
 * Data about a person after redact() has taken out what this viewer may not see. Answers of the API
 * accept people only in this form, and only redact() can make it (rule R6, step 3.6).
 */
export type Shown<T extends object> = T & { readonly [shown]: true };
