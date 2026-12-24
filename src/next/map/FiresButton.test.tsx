import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLang } from '../lib/lang'
import { loadFires, type Fires } from './fires'
import FiresButton from './FiresButton'

vi.mock('./fires', () => ({ loadFires: vi.fn() }))

const SPOTS = [{ lat: 7, lon: 20 }]
const FIRES: Fires = { spots: SPOTS, count: 20_000, until: Infinity }

const onSpots = vi.fn()
const button = () => screen.getByRole('button')
const isOn = () => button().getAttribute('aria-pressed') === 'true'
const note = () => screen.getByRole('status').textContent
const press = () => act(async () => void fireEvent.click(button()))
const open = (ready = true) => render(<FiresButton ready={ready} note={null} onSpots={onSpots} />)

beforeEach(() => {
  useLang.setState({ lang: 'en' })
  vi.mocked(loadFires).mockResolvedValue(FIRES)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('asks for the fires once the reader does, and shows them until they have enough', async () => {
  open()
  expect(button().textContent).toBe('Fires, last 2 days')
  expect(isOn()).toBe(false)
  expect(note()).toBe('')
  expect(loadFires).not.toHaveBeenCalled()
  await press()
  expect(isOn()).toBe(true)
  expect(note()).toBe('The 20,000 strongest hot spots, NASA FIRMS')
  expect(onSpots).toHaveBeenLastCalledWith(SPOTS)
  await press()
  expect(isOn()).toBe(false)
  expect(note()).toBe('')
  expect(onSpots).toHaveBeenLastCalledWith([])
  await press()
  expect(onSpots).toHaveBeenLastCalledWith(SPOTS)
  expect(loadFires).toHaveBeenCalledOnce()
})

it('does the same in Korean', async () => {
  useLang.setState({ lang: 'ko' })
  open()
  expect(button().textContent).toBe('최근 2일의 불')
  await press()
  expect(note()).toBe('가장 센 열점 20,000개, NASA FIRMS')
})

it('says that they are on their way, and does not show them to one who has turned away', async () => {
  let come = (_: Fires) => {}
  vi.mocked(loadFires).mockReturnValue(new Promise((done) => (come = done)))
  open()
  await press()
  expect(note()).toBe('Loading the fires…')
  await press()
  expect(note()).toBe('')
  await press()
  await press()
  expect(loadFires).toHaveBeenCalledOnce()
  await act(async () => come(FIRES))
  expect(onSpots).not.toHaveBeenCalledWith(SPOTS)
  await press()
  expect(onSpots).toHaveBeenLastCalledWith(SPOTS)
})

it('says so when they do not come, and tries again', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.mocked(loadFires).mockRejectedValueOnce(new TypeError('offline'))
  open()
  await press()
  expect(note()).toBe('The fires of the last 2 days did not load.')
  expect(isOn()).toBe(false)
  await press()
  expect(isOn()).toBe(true)
  expect(note()).toContain('strongest')
})

it('does not say so to one who has turned away', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  let fail = (_: Error) => {}
  vi.mocked(loadFires).mockReturnValueOnce(new Promise((_, no) => (fail = no)))
  open()
  await press()
  await press()
  await act(async () => fail(new TypeError('offline')))
  expect(note()).toBe('')
})

it('takes them back once they are not those of the last two days, and loads them anew', async () => {
  vi.useFakeTimers()
  const until = Date.now() + 3_600_000
  vi.mocked(loadFires).mockResolvedValueOnce({ ...FIRES, until })
  open()
  await press()
  act(() => vi.advanceTimersByTime(3_500_000))
  expect(isOn()).toBe(true)
  act(() => vi.advanceTimersByTime(200_000))
  expect(isOn()).toBe(false)
  expect(note()).toBe('')
  expect(onSpots).toHaveBeenLastCalledWith([])
  await press()
  expect(loadFires).toHaveBeenCalledTimes(2)
  expect(isOn()).toBe(true)
  expect(onSpots).toHaveBeenLastCalledWith(SPOTS)
  vi.useRealTimers()
})

it('does nothing while there is no map', async () => {
  open(false)
  expect(button().getAttribute('aria-disabled')).toBe('true')
  await press()
  expect(isOn()).toBe(false)
  expect(loadFires).not.toHaveBeenCalled()
})
