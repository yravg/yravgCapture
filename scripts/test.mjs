// Offline checks run by CI after every Orca sync: generated files parse and the formatters behave.
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'

const read = (f) => readFileSync(new URL(`../extension/${f}`, import.meta.url), 'utf8')
new vm.Script(read('vendor/orca-main.js')) // throws on a syntax error
assert.match(read('vendor/orca-main.js'), /__orcaGrab/)
assert.match(read('vendor/orca-main.js'), /yravg-orca-result/)

const win = {}
vm.runInNewContext(read('vendor/orca-format.js'), { window: win })
const payload = {
  page: { sanitizedUrl: 'http://example.test/a', capturedAt: 'now' },
  target: {
    tagName: 'div', selector: 'div.cl-one', textSnippet: 'Hello', htmlSnippet: '<div>Hello</div>', attributes: {},
    accessibility: { role: 'div', accessibleName: null }, rectViewport: { x: 0, y: 0, width: 1068, height: 40 },
    rectPage: { x: 0, y: 0, width: 1068, height: 40 }, computedStyles: { display: 'flex', fontSize: '13px' },
    fullPath: 'body > div', reactComponents: null, sourceFile: null
  },
  nearbyText: ['File'], ancestorPath: ['div', 'body'], screenshot: null
}
const text = win.__yravgOrcaFormat.formatGrabPayloadAsText(payload)
assert.match(text, /^Attached browser context from http:\/\/example\.test\/a/)
assert.match(text, /Selector: div\.cl-one/)
const md = win.__yravgOrcaFormat.formatBrowserAnnotationsAsMarkdown(
  [{ id: '1', browserPageId: '', comment: 'make it blue', intent: 'change', priority: 'important', createdAt: '', payload }],
  { includeDiagnostics: true }
)
assert.match(md, /make it blue/)
console.log('ok')

// Linked feedback items (extension/feedback.js): #N links, one comment on several elements.
vm.runInNewContext(read('feedback.js'), { window: win })
const FB = win.__yravgFeedback
assert.deepEqual([...FB.refsIn('like #2 and #10, not #2 again')], [2, 10])
const p2 = { ...payload, target: { ...payload.target, selector: 'button.save', tagName: 'button', textSnippet: 'Save' } }
const fb = FB.formatFeedback([
  { id: 'a', n: 1, comment: 'make these like #3', intent: 'change', targets: [payload, p2] },
  { id: 'b', n: 3, comment: '', intent: 'context', targets: [p2] }
], win.__yravgOrcaFormat)
assert.match(fb, /^## Design Feedback: /)
assert.match(fb, /### 1\. div "Hello" \(\+1 more\)/)
assert.match(fb, /\*\*Refers to:\*\*\n- #3: button "Save", `button\.save`/)
assert.match(fb, /\*\*Applies to 2 elements:\*\*/)
assert.match(fb, /#### 1b\. button "Save"/)
assert.equal(fb.match(/make these like #3/g).length, 1) // comment written once, not per element
assert.match(fb, /### 3\. button "Save"\n\*\*Intent:\*\* context\n\*\*Feedback:\*\* _\(reference only/)
assert.equal(FB.formatFeedback([], win.__yravgOrcaFormat), '')
console.log('feedback ok')

// Copy must put the text in the copy event itself: a textarea selection is lost on pages with focus traps.
let onCopy = null, copied = null, apiText = null, execWorks = true
const clip = { window: { addEventListener: (_, f) => { onCopy = f }, removeEventListener: () => { onCopy = null } } }
clip.document = { execCommand: () => {
  if (execWorks) onCopy({ preventDefault() {}, stopImmediatePropagation() {}, clipboardData: { setData: (_, v) => { copied = v } } })
  return execWorks
} }
clip.navigator = { clipboard: { writeText: async (v) => { apiText = v } } }
vm.runInNewContext(read('feedback.js'), clip)
const { copyText } = clip.window.__yravgFeedback
assert.equal(await copyText('hi'), true)
assert.deepEqual([copied, apiText, onCopy], ['hi', null, null]) // listener removed, async API not needed
execWorks = false
assert.equal(await copyText('yo'), true)
assert.equal(apiText, 'yo') // fallback
clip.navigator.clipboard.writeText = async () => { throw new Error('not focused') }
assert.equal(await copyText('no'), false) // failure is reported, never a false "Copied"
console.log('copy ok')
