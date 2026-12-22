const ADDRESS = /^[^\s@<>()[\]\\,;:"]{1,64}@(?:[\p{L}\p{N}-]{1,63}\.)+[\p{L}\p{N}-]{2,63}$/u;

/** Whether a letter could go there. Only a letter that arrives proves that somebody reads it. */
export const isEmailAddress = (text: string) => text.length <= 254 && ADDRESS.test(text);
