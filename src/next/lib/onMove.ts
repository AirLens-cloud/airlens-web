/** Tells when the page has moved. A turned phone or a resized window moves it too, where parts
    of it are measured in screens. */
export function onMove(tell: () => void) {
  window.addEventListener('scroll', tell, { passive: true })
  window.addEventListener('resize', tell)
  return () => {
    window.removeEventListener('scroll', tell)
    window.removeEventListener('resize', tell)
  }
}
