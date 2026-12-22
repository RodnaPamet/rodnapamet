export const TEXT_SIZE_KEY = 'rp-text';

/**
 * Runs in the head of the page, before anything is drawn, so that large text does not jump into
 * place. Private windows may refuse storage; then the text has its normal size.
 *
 * It must not live in a file marked 'use client'. The page would then hold a reference to a script
 * file instead of this text, React would have to wait inside <head>, and after such a wait it
 * loses its place and draws the whole page again.
 */
export const TEXT_SIZE_SCRIPT = `try{if(localStorage.getItem('${TEXT_SIZE_KEY}')==='large')document.documentElement.dataset.text='large'}catch{}`;
