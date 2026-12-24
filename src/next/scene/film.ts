/** A film that goes round without sound, for a canvas to draw from. */
export interface Film {
  /** The film, if it shows another frame than when it was asked last. */
  next(): HTMLVideoElement | null
  play(on: boolean): void
  close(): void
}

/** Not where the reader has asked for less to be loaded, nor where the browser cannot tell
    when there is another frame. */
export const canFilm = () =>
  'requestVideoFrameCallback' in HTMLVideoElement.prototype &&
  !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData

/** `onFrame` hears of every frame, in time to draw it together with the page. */
export function openFilm(src: string, onFrame: () => void): Film {
  const video = document.createElement('video')
  // A canvas may only draw what its server lets this site have.
  video.crossOrigin = 'anonymous'
  video.muted = true
  video.loop = true
  // An iPhone would open its own player.
  video.playsInline = true
  video.src = src

  let fresh = false
  const turn = () => {
    fresh = true
    onFrame()
    video.requestVideoFrameCallback(turn)
  }
  video.requestVideoFrameCallback(turn)

  return {
    next() {
      if (!fresh) return null
      fresh = false
      return video
    },
    play(on) {
      // A phone that saves its battery refuses. The still picture is there.
      if (on) video.play().catch(() => {})
      else video.pause()
    },
    close() {
      video.pause()
      // Only without an address does the browser let go of what it has loaded.
      video.removeAttribute('src')
      video.load()
    },
  }
}
