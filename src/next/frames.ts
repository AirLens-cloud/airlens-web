/**
 * With ?fps in the address: how many frames the browser drew in the last second, and the fewest
 * in one of the last ten. It is there to see on a real phone whether the landscape runs smoothly.
 */
import './frames.css'

const seconds: number[] = []
const shown = document.createElement('p')
shown.className = 'nx-frames'
shown.ariaHidden = 'true'
document.body.append(shown)

let frames = 0
let since = performance.now()

requestAnimationFrame(function count(now) {
  frames += 1
  const passed = now - since
  if (passed >= 1000) {
    seconds.unshift(Math.round((frames * 1000) / passed))
    seconds.splice(10)
    shown.textContent = `${seconds[0]} fps, lowest ${Math.min(...seconds)}`
    frames = 0
    since = now
  }
  requestAnimationFrame(count)
})
