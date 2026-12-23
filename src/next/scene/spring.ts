/** A number on its way to a target: quick at first, then ever more slowly. */
export class Spring {
  value: number
  target: number
  /** After 1 / speed seconds about a third of the way is left. */
  readonly speed: number

  constructor(value: number, speed: number) {
    this.value = value
    this.target = value
    this.speed = speed
  }

  /** Moves on by `dt` seconds, or all the way with `Infinity`. False once there. */
  step(dt: number): boolean {
    const left = this.target - this.value
    if (Math.abs(left) < 0.001) {
      this.value = this.target
      return false
    }
    this.value += left * (1 - Math.exp(-this.speed * dt))
    return true
  }
}
