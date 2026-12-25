import { expect, it } from 'vitest'
import { html, marked, type Link } from './html'

const write = (...pieces: Parameters<typeof html>[1][]) => html`<p>${pieces}</p>`.text
const link: Link = (to, name) => html`<a href="${to}">${name}</a>`

it('takes text for text, and only its own HTML for HTML', () => {
  expect(write('a < b & "c"')).toBe('<p>a &lt; b &amp; &quot;c&quot;</p>')
  expect(html`<a title="${'" onclick="x'}">`.text).toBe('<a title="&quot; onclick=&quot;x">')
  expect(write(html`<b>${'<i>'}</b>`)).toBe('<p><b>&lt;i&gt;</b></p>')
})

it('writes nothing for what is not there', () => {
  expect(write(null, undefined, false, '', 0, [1, ['two', false]])).toBe('<p>01two</p>')
})

it('writes the text of a story as the screens do', () => {
  const text = `A **bold [link](/trust)** and [1, 2].
A second line.

- One
- Two
  1. Inner

3. Third`
  expect(marked(text, link).map((block) => block.text)).toEqual([
    '<p>A <b>bold <a href="/trust">link</a></b> and [1, 2].<br>A second line.</p>',
    '<ul><li>One</li><li>Two<ol start="1"><li>Inner</li></ol></li></ul>',
    '<ol start="3"><li>Third</li></ol>',
  ])
  expect(marked('<img src=x onerror=alert(1)>', link)[0].text).toBe(
    '<p>&lt;img src=x onerror=alert(1)&gt;</p>',
  )
})
