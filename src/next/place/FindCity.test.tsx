import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CITY_ALIASES } from '../../lib/cityAliases'
import { loadCityCatalog, type WeatherCity } from '../../lib/cityCatalog'
import { useLang } from '../lib/lang'
import FindCity from './FindCity'

vi.mock('../../lib/cityCatalog', async (original) => ({
  ...(await original<typeof import('../../lib/cityCatalog')>()),
  loadCityCatalog: vi.fn(),
}))

const city = (name: string, countryCode: string): WeatherCity => ({
  name,
  countryCode,
  lat: 0,
  lon: 0,
  aliases: CITY_ALIASES[name],
})
const CITIES = [
  city('Seoul', 'KR'),
  city('Tokyo', 'JP'),
  city('Busan', 'KR'),
  city('London', 'GB'),
  city('Chengdu', 'CN'),
]

const onPick = vi.fn()
const field = () => screen.getByRole<HTMLInputElement>('combobox')
const names = () => screen.queryAllByRole('option').map((option) => option.firstChild!.textContent)
/** What a screen reader calls current in the list, though the focus is in the field. */
const marked = () => {
  const id = field().getAttribute('aria-activedescendant')
  return id && document.getElementById(id)!.firstChild!.textContent
}
const press = (key: string, more = {}) => fireEvent.keyDown(field(), { key, ...more })
const type = (value: string) => act(async () => void fireEvent.change(field(), { target: { value } }))

async function open() {
  render(<FindCity onPick={onPick} />)
  field().focus()
  await act(async () => void fireEvent.click(field()))
}

beforeEach(() => {
  vi.mocked(loadCityCatalog).mockResolvedValue(CITIES)
  // It returns a promise in newer browsers, whatever the types say.
  Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as () => void
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

describe('City search', () => {
  it('fetches the cities once, and only for a reader who uses it', async () => {
    render(<FindCity onPick={onPick} />)
    // Passing through with the Tab key is not using it.
    fireEvent.focus(field())
    expect(loadCityCatalog).not.toHaveBeenCalled()
    fireEvent.click(field())
    expect(screen.getByRole('status').textContent).toBe('Loading the cities…')
    await type('seo')
    fireEvent.click(field())
    expect(names()).toEqual(['Seoul'])
    expect(loadCityCatalog).toHaveBeenCalledOnce()
  })

  it('lists them in the order of the names the reader sees', async () => {
    await open()
    expect(names()).toEqual(['Busan', 'Chengdu', 'London', 'Seoul', 'Tokyo'])
    act(() => useLang.setState({ lang: 'ko' }))
    expect(names()).toEqual(['도쿄', '런던', '부산', '서울', '청두'])
    expect(screen.getAllByRole('option')[0].textContent).toBe('도쿄일본')
  })

  it.each([
    ['tok', ['Tokyo']],
    ['도쿄', ['Tokyo']],
    ['japan', ['Tokyo']],
    ['한국', ['Busan', 'Seoul']],
    ['united k', ['London']],
    ['uk', ['London']],
    ['britain', ['London']],
    ['  ', ['Busan', 'Chengdu', 'London', 'Seoul', 'Tokyo']],
  ])('finds by "%s", in either language', async (query, found) => {
    await open()
    await type(query)
    expect(names()).toEqual(found)
  })

  it('puts the cities with that name before those of a country with it', async () => {
    vi.mocked(loadCityCatalog).mockResolvedValue([city('Delhi', 'IN'), city('Incheon', 'KR')])
    await open()
    await type('인') // 인천, and 인도
    expect(names()).toEqual(['Incheon', 'Delhi'])
    expect(marked()).toBe('Incheon')
  })

  it('is used with the keyboard alone', async () => {
    render(<FindCity onPick={onPick} />)
    await act(async () => void press('ArrowDown'))
    expect(field().getAttribute('aria-expanded')).toBe('true')
    expect(marked()).toBeNull()
    press('Enter') // nothing is marked yet
    expect(onPick).not.toHaveBeenCalled()
    press('ArrowDown')
    press('ArrowDown')
    expect(marked()).toBe('Chengdu')
    press('ArrowUp')
    press('ArrowUp')
    expect(marked()).toBe('Busan')
    for (let i = 0; i < 9; i++) press('ArrowDown')
    expect(marked()).toBe('Tokyo')
    press('Enter')
    expect(onPick).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: 'Tokyo' }))
    expect(names()).toEqual([])
    expect(field().getAttribute('aria-expanded')).toBe('false')
    // The arrow opens the list again, with nothing marked.
    press('ArrowDown')
    expect(names()).toHaveLength(5)
    expect(marked()).toBeNull()
  })

  it('takes the best match on Enter, and empties the field', async () => {
    await open()
    await type('seo')
    expect(marked()).toBe('Seoul')
    // Without a query no city is better than the next.
    await type('')
    press('Enter')
    expect(onPick).not.toHaveBeenCalled()
    await type('seo')
    press('Enter')
    expect(onPick).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: 'Seoul' }))
    expect(field().value).toBe('')
  })

  it('leaves the keys that build a Korean syllable to the input method', async () => {
    await open()
    await type('서울')
    press('Enter', { isComposing: true })
    press('Enter', { keyCode: 229 })
    press('ArrowDown', { isComposing: true })
    expect(onPick).not.toHaveBeenCalled()
    expect(marked()).toBe('Seoul')
  })

  it('closes on Escape, and empties the field on the next one', async () => {
    await open()
    await type('seo')
    press('Escape')
    expect(names()).toEqual([])
    expect(field().value).toBe('seo')
    press('Escape')
    expect(field().value).toBe('')
    // The match of the query that is gone is not the choice for Enter any more.
    press('ArrowDown')
    expect(names()).toHaveLength(5)
    expect(marked()).toBeNull()
  })

  it('closes when the reader goes elsewhere, and opens with nothing marked', async () => {
    await open()
    press('ArrowDown')
    press('ArrowDown')
    fireEvent.blur(field())
    expect(names()).toEqual([])
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(field())
    expect(marked()).toBeNull()
    // Another press on the open field changes nothing.
    press('ArrowDown')
    fireEvent.click(field())
    expect(marked()).toBe('Busan')
  })

  it('says so when no city matches', async () => {
    await open()
    await type('atlantis')
    expect(screen.getByRole('status').textContent).toBe(
      'No match among the 5 cities with a forecast.',
    )
    expect(field().getAttribute('aria-expanded')).toBe('false')
    press('Enter')
    expect(onPick).not.toHaveBeenCalled()
  })

  it('finds only those that it is given, and then loads no others', async () => {
    render(<FindCity onPick={onPick} among={CITIES.slice(0, 2)} />)
    await act(async () => void fireEvent.click(field()))
    expect(names()).toEqual(['Seoul', 'Tokyo'])
    expect(loadCityCatalog).not.toHaveBeenCalled()
    await type('busan')
    expect(screen.getByRole('status').textContent).toBe('No match among these 2 cities.')
    act(() => useLang.setState({ lang: 'ko' }))
    expect(screen.getByRole('status').textContent).toBe('이 2개 도시에는 없습니다.')
  })

  it('says so while those are on their way, and where there are none', async () => {
    const { rerender } = render(<FindCity onPick={onPick} among="loading" />)
    await act(async () => void fireEvent.click(field()))
    expect(screen.getByRole('status').textContent).toBe('Loading the cities…')
    rerender(<FindCity onPick={onPick} among={[]} />)
    expect(screen.getByRole('status').textContent).toBe('There is no city to find right now.')
    act(() => useLang.setState({ lang: 'ko' }))
    expect(screen.getByRole('status').textContent).toBe('지금은 찾을 수 있는 도시가 없습니다.')
    expect(loadCityCatalog).not.toHaveBeenCalled()
  })

  it('says so when the cities cannot be loaded, and tries again on the next press', async () => {
    vi.mocked(loadCityCatalog).mockRejectedValueOnce(new Error('offline'))
    await open()
    expect(screen.getByRole('status').textContent).toBe('The list of cities could not be loaded.')
    await act(async () => void fireEvent.click(field()))
    expect(names()).toHaveLength(5)
  })

  it('keeps the focus while a city is pressed, and puts a keyboard on the screen away', async () => {
    await open()
    // With the focus gone, the list would close before the press is over.
    expect(fireEvent.mouseDown(screen.getAllByRole('option')[0])).toBe(false)
    fireEvent.click(screen.getByRole('option', { name: /Busan/ }))
    expect(onPick).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: 'Busan' }))
    expect(document.activeElement).toBe(field())
    cleanup()

    const matches = (query: string) => query === '(pointer: coarse)'
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: matches(query),
      addEventListener() {},
      removeEventListener() {},
    }))
    await open()
    fireEvent.click(screen.getByRole('option', { name: /Busan/ }))
    expect(document.activeElement).not.toBe(field())
  })
})
