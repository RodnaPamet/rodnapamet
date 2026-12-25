import { Box, type DialogProps } from './Box.tsx';
import css from './FullScreen.module.css';

/** The whole screen in the dark, for looking at pictures and maps. */
export function FullScreen(props: DialogProps) {
  return <Box {...props} css={css} />;
}
