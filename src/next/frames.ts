/**
 * With ?fps in the address: how many frames came in the last second and how many of them drew
 * the landscape, each with the fewest in one of the last ten. While it only drifts, that is every
 * second frame (scene/loop.ts). It is there to see on a real phone whether all this runs smoothly.
 */
import './frames.css'

const seconds: [all: number, drawn: number][] = []
const shown = document.createElement('p')
shown.className = 'nx-frames'
shown.ariaHidden = 'true'
document.body.append(shown)

let all = 0
let drawn = 0
let isDrawn = false
let since = performance.now()

// A browser without it draws no landscape either.
const graphics = window.WebGL2RenderingContext?.prototype
if (graphics) {
  const { drawArrays } = graphics
  graphics.drawArrays = function (...what) {
    isDrawn = true
    drawArrays.apply(this, what)
  }
}

requestAnimationFrame(function count(now) {
  all += 1
  if (isDrawn) drawn += 1
  isDrawn = false
  const passed = now - since
  if (passed >= 1000) {
    seconds.unshift([all, drawn].map((count) => Math.round((count * 1000) / passed)) as [number, number])
    seconds.splice(10)
    shown.textContent = ['fps', 'of the landscape']
      .map((name, i) => `${seconds[0][i]} ${name}, lowest ${Math.min(...seconds.map((one) => one[i]))}`)
      .join(' · ')
    all = 0
    drawn = 0
    since = now
  }
  requestAnimationFrame(count)
})

// A page out of sight gets no frames, and that says nothing about the phone.
document.addEventListener('visibilitychange', () => {
  all = 0
  drawn = 0
  since = performance.now()
})
