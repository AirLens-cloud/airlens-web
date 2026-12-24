import type { KeyboardEvent } from 'react'

/**
 * Keys that build a Korean syllable belong to the input method, and so does the Enter that
 * ends one. Safari has left the composition by the last of them, but still reports 229.
 */
export const isComposing = ({ nativeEvent, keyCode }: KeyboardEvent) =>
  nativeEvent.isComposing || keyCode === 229
