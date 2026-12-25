import { Box, type DialogProps } from './Box.tsx';
import css from './Dialog.module.css';

/** A question or a small task before the page goes on. */
export function Dialog(props: DialogProps) {
  return <Box {...props} css={css} />;
}
