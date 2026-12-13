# Code Review

Overall, the Daymark codebase is compact, well-scoped, and cleanly structured. The single-file SQLite + loopback HTTP architecture, history-backed routing, FLIP board motion, and offline bundling are thoughtfully put together, and the existing Python (`unittest`) and Node (`tests/navigation.cjs`) suites pass.

The findings below are ordered by severity and include exact locations, impact, and recommended fixes.

---

## High-Severity Bugs

### 1. Strikethrough formatting is silently lost on re-edit
- **Location:** `app/static/writing.js:32`
- **Details:** `Writing.clean()` rewrites `<del>` and `<strike>` to `<s>`:
  ```js
  if(tag==='strike'||tag==='del')tag='s';
  ```
  However, Trix 2.1.21 defines its `strike` text attribute strictly as `{ tagName: "del", inheritable: true }` with no fallback parser for `<s>`. Strikethrough displays on first read, then disappears the next time the card, document, check-in, or hill note is opened in Trix and saved.
- **Fix:** Normalize `s` and `strike` to `del` instead:
  ```js
  if(tag==='strike'||tag==='s')tag='del';
  ```

### 2. Navigating Back from expanded PDF mode locks page scrolling and hides pinned cards
- **Location:** `app/static/app.js:507-515`, `app/static/pdf-preview.js:110-116`, `app/static/style.css:715-716`
- **Details:** Expanding a PDF adds `.expandedPDF` to `#pageSheet`. If the user leaves via Browser Back (instead of pressing `Escape`), `closeSheet()` hides `#pageSheet` without clearing `sheet.className`. Because `body:has(.expandedPDF)` still matches the hidden `#pageSheet`, `body` remains `overflow: hidden` and `#pins` stays `visibility: hidden` until another sheet is opened or the page reloads.
- **Fix:** Clear `sheet.className = ''` in `closeSheet()` and scope the CSS rules to `body:has(#pageSheet.expandedPDF:not([hidden]))`.

### 3. Pressing `E` on a card injects `"e"` into the card title
- **Location:** `app/static/app.js:503-505`
- **Details:** Unlike `C` and `?` on the following lines, `if (key === 'e') $('#editCard').click();` omits `e.preventDefault()`. Because `pageForm()` synchronously focuses `<input name="title">`, the browser delivers the keystroke into the title input, prepending/appending `"e"` and marking the form dirty.
- **Fix:** Call `e.preventDefault()` before `$('#editCard').click()`.

### 4. Pasting HTML with `<img src="https://...">` loads external images in the HTML preview and leaves `\uFFFC` in Trix
- **Location:** `app/static/writing.js:65`, `build.py:62-80`
- **Details:** `trix-file-accept` only cancels pasted/dropped `File` objects, not pasted HTML `<img>` elements. Trix's HTML parser (`processElement`) turns `<img src="...">` into an image attachment directly in the editor DOM.
  - In `Daymark.pyz`, HTTP CSP (`img-src 'self' data:`) blocks the network request, but leaves a broken image placeholder in the editor and an object replacement character (`\uFFFC`) in `editor.getDocument().toString()`.
  - In `Daymark-preview.html`, there is no CSP `<meta>` tag, so external images are fetched over the network, contradicting `CONCEPT.md` ("Pasting rich text does not load external images").
- **Fix:** Intercept HTML pastes / reject image attachments (e.g., sanitize pasted HTML or strip image attachments before/on `trix-attachment-add` and strip `\uFFFC` when reading plain text), and add an appropriate `<meta http-equiv="Content-Security-Policy">` tag to `Daymark-preview.html`.

### 5. Outlook `.msg` and `.eml` parsing bugs in `mailreader.py`
All four issues below reproduce directly against `mailreader.preview()`:

1. **MS-CFB directory entry name padding ignored** (`app/mailreader.py:112`):
   `entry[:64].decode('utf-16-le', 'replace').rstrip('\0').upper()` ignores the 2-byte directory entry name-length field at offset `64`. Real Outlook `.msg` files frequently contain stale non-zero bytes after the null terminator in reused slots, causing `__SUBSTG1.0_...` stream lookups to fail and silently drop Subject, Sender, or Body.
   - **Fix:** Read `name_len = min(unpack_from('<H', entry, 64)[0], 64)` and slice/split at the first `\0` (`entry[:max(0, name_len - 2)].decode('utf-16-le', 'replace').split('\0', 1)[0].upper()`).
2. **MS-CFB v3 64-bit stream size misread** (`app/mailreader.py:92, 114, 120`):
   Per the MS-CFB spec, version 3 (512-byte sector) compound files only define the lower 32 bits of the stream size field; upper 32 bits may contain garbage. Unpacking `<IQ` without masking `size &= 0xffffffff` for v3 causes `size < 4096` to evaluate `False` on small streams, routing them to the main FAT and crashing with `ValueError('Invalid sector chain')`.
   - **Fix:** Check the MS-CFB major version (or `sector_size == 512`) and mask `size &= 0xffffffff` for v3 files.
3. **Nested hidden tags leak `<head>` content in HTML emails** (`app/mailreader.py:13-28, 31-35`):
   `PlainText.hidden` is a boolean rather than a nesting depth counter. In `<head><style>body{}</style><title>Subject</title></head>`, `</style>` flips `self.hidden = False` while still inside `<head>`, leaking `<title>` and any subsequent head text into the email body. Additionally, `plain()` never calls `parser.close()`.
   - **Fix:** Track nesting depth (`self.hidden += 1` / `self.hidden = max(0, self.hidden - 1)`) and call `parser.close()` after `parser.feed(html)`.
4. **`.eml` unknown charset crash, empty `text/plain` hiding HTML, and unstripped headers** (`app/mailreader.py:137-146`):
   - An unrecognized `charset` causes `part.get_content()` to raise `LookupError`, rejecting the entire `.eml` import instead of falling back to `part.get_payload(decode=True)` decoded with `utf-8`/`cp1252` (`errors='replace'`).
   - `multipart/alternative` emails with a whitespace-only `text/plain` part and populated `text/html` part return an empty `body` because `get_body(preferencelist=('plain', 'html'))` stops at the blank plain-text part.
   - `subject[:500] or '(No subject)'` and `sender[:500] or 'Unknown sender'` do not `.strip()` first, so whitespace-only headers bypass the fallback.

### 6. Direct bookmark or reload of `#<project>/edit-scope/<id>` or `#<project>/new-scope` traps the user
- **Location:** `app/static/navigation.js:41-44, 111-113, 130-139`, `app/static/app.js:1009-1011`
- **Details:** Loading `#site/edit-scope/0` or `#site/new-scope` directly synthesizes `#site/overview` (`view = null`) as the parent history entry. When the user clicks **Apply**, `drawScopeForm` mutates `editHills` and calls `back()`. Navigating back to `#site/overview` runs `canLeave(undefined)`, sees `leavingChart && chartChanged()`, and prompts `"Discard your unsaved changes?"`. Confirming discards the edit; cancelling keeps the user trapped on the scope form with no way to reach `#chart-update` to save.
- **Fix:** When loading `edit-scope` or `new-scope` without an active `chart-update` parent, synthesize `chart-update` as the intermediate parent (or navigate forward/replace into `chart-update` on Apply if the parent is not `chart-update`).

---

## Medium-Severity Bugs

### Keyboard, Navigation & UI State

- **`Ctrl/Cmd+Enter` fires non-form actions on detail sheets** (`app/static/app.js:484-488`): `$('footer button.primary', sheet)?.click()` runs on read-only sheets too—marking a card Done on Card view (`#finish`) or creating a card on Email view (`#convert`). Restrict to submit buttons (`footer button.primary:not([type=button])`).
- **`Escape` closes a popup menu AND navigates back simultaneously** (`app/static/app.js:489-494`): `#more` remains enabled when a sheet is open. Pressing `Escape` while `#popup` is open hides `pop` and immediately calls `cancelSheet()`. It should close only the topmost overlay (`pop`, `#markOptions`, unfocused `#inlineCard`) and return; it should also exit inline Hill Chart editing (`editHills`) when `view?.kind === 'chart-update'`.
- **`Ctrl/Cmd+P` (Print) on a focused card pins/unpins it** (`app/static/app.js:700`): `node.onkeydown` does not check `e.ctrlKey || e.metaKey || e.altKey || e.repeat`.
- **Deleting a card or document from edit mode creates duplicate/misdirected history** (`app/static/navigation.js:58-63`, `app/static/app.js:235-237`): From `#docs` → `#document/id` → `#edit-document/id`, deleting calls `back()` to `#document/id`. That entry fails `drawView()` and gets replaced with `#docs`, leaving two `#docs` entries in history. If the item was opened from `#projects`, `#my-day`, or another card, it also drops the user onto `#board` instead of the caller screen.
- **Failed `commit()` leaves partial client mutations** (`app/static/app.js:203-227, 797, 819-826`):
  - For a new card, `c` is created outside `db` before `track(db)` runs. If `commit()` fails (e.g., 409 conflict), `c.stamps` retains `'Filed'` and retrying duplicates the stamp.
  - Mutations to `filter`, `query`, `scopeFilter`, and `folded` inside `change()` callbacks are not restored on rollback.
- **Read-only sheet dirty state and error toast overwrite** (`app/static/app.js:517, 774, 784, 1159`):
  - `sheet.oninput = () => sheet.dirty = true` is active even when `submit == null`. This forced the workaround in `drawEmail` (`L1159`) and leaves `sheet.dirty = true` (plus a stale `<select>` selection) if moving a card via `<select name="where">` fails.
  - `updateCard()` (`L784`) overwrites the specific error toast from `commit()` (such as a 409 conflict message) with `"Could not update the card. Reload and try again."`.
- **`togglePin()` tears down active sheets** (`app/static/app.js:441-451`): Calling `paint('refresh', snapshot())` whenever `view` is truthy destroys and reloads an open PDF preview, rebuilds an unedited form, closes `<details>` sections on a card, and immediately collapses the pin tray again. Update `.pinBtn[data-pin=...]` and call `drawPins()` in place instead.
- **`chartChanged()` false positive after clearing hill note** (`app/static/navigation.js:47-50`): If the user types a hill note, opens `scopeForm()` (caching `chartNote`), returns, and clears the editor, `chartNote?.note` stays truthy and falsely prompts to discard changes on Cancel.
- **`Writing.read()` missing error handling in Hill Chart flows** (`app/static/app.js:922`, `app/static/navigation.js:215`): Unlike `pageForm()`, neither `#saveChart` nor `scopeForm()` catches `'Editor is still loading.'` from `Writing.read()`.
- **`quickCard` `#details` crashes when `busy === true`** (`app/static/app.js:728-732`): `form.remove(); cardForm();` removes the inline form and then sets `$('[name=title]', sheet).value = title`, throwing a `TypeError` if `cardForm()` aborted in `canLeave()`.
- **Auto-archive countdown & settings edge cases** (`app/static/app.js:112-116, 591, 762`):
  - Before `expireIdle()` runs after midnight, `remaining(c)` can be `<= 0`, displaying `"Auto-archives in 0 days"` or `"-1 days"`.
  - In `drawSettings()`, `count === 1` renders `"1 cards"`, an empty input displays `"Auto-archive is off."`, and negative values match all open cards.

### File Uploads & Email Drops

- **Extensionless files named `msg` or `eml` are treated as emails** (`app/static/app.js:1184-1185`): `file.name.split('.').pop()` returns `'msg'` when the filename has no dot. Check `/\.(msg|eml)$/i.test(file.name)`.
- **Partial multi-file upload failure hides the error toast** (`app/static/app.js:1192-1195`, `app/static/navigation.js:56`): When file 1 succeeds and file 2 fails, `go(3, ...)` calls `paint()`, which sets `$('#toast').hidden = true` and wipes out the failure toast from file 2.
- **Classic Outlook & folder drops** (`app/static/app.js:1208-1228`): Dragging from Classic Outlook on Windows often omits `'Files'` from `e.dataTransfer.types`, so `L1224` returns silently instead of showing the Outlook guidance toast on `L1179`. Dropped directories are also not rejected via `webkitGetAsEntry()?.isDirectory`.

### Backend (`app/__main__.py`)

- **HTML error responses break JSON parsing on the client** (`app/__main__.py:159, 164, 202, 215`, `app/static/app.js:214`): `self.send_error(...)` responds with HTML, while `commit()` unconditionally runs `await res.json()`, surfacing a raw `SyntaxError` in the toast. Return JSON errors via `self.reply(...)` or check `content-type` before calling `res.json()`.
- **0-byte POST returns HTTP `413` instead of `400`** (`app/__main__.py:165-166`).
- **`GET /?query=...` returns `404`** (`app/__main__.py:132`): `self.path[1:]` does not strip query strings via `urllib.parse.urlsplit(self.path).path`.
- **Validation gaps in `validate_state()`** (`app/__main__.py:62-77`):
  - Uses `isinstance(..., int)` instead of `type(...) is int` for `archiveDays`, `h['color']`, `c['id']`, and `data['next']`, allowing JSON booleans (`true`/`false`, e.g., `archiveDays: true` -> `1` day).
  - Does not check that `col['name']` is a non-empty string, that column IDs are unique, or that they don't collide with built-in lane IDs (`-1`, `0`, `3`).
  - Does not bound `h['color']` to `0 <= color < 8`, while 4 of 5 frontend lookups (`app/static/app.js:318, 578, 747, 848`) index `Hill.palette[color]` directly without modulo (and JS `%` preserves sign on negatives).
- **Size-check vs. stored JSON encoding mismatch** (`app/__main__.py:217-220`): Line 217 measures payload bytes with `ensure_ascii=False`, while line 220 writes `json.dumps(data)` (`ensure_ascii=True`), inflating non-ASCII text in SQLite.

### PDF Preview & CSS

- **Rejected promises permanently break PDF preview** (`app/static/pdf-preview.js:21, 126`): `engine ??= loadEngine()` and `resources ??= fetch('/pdf-assets.json').then(r => r.json())` permanently cache rejected promises after any transient failure, and `fetch('/pdf-assets.json')` does not check `r.ok`. Reset the cached variable on failure.
- **Unnecessary double render on every PDF open** (`app/static/pdf-preview.js:49-52, 149-150`): `observer.observe(stage)` immediately fires an initial `ResizeObserver` notification, triggering a second full render of page 1 110 ms after `await paint()`. Track the last rendered `stage.clientWidth` before scheduling a repaint.
- **Uncapped PDF canvas width & unclamped initial page** (`app/static/pdf-preview.js:48, 91`): `ratio` clamps `8192 / viewport.height` but omits `8192 / width`, and `pageNumber` restored from history state is not clamped to `[1, pdf.numPages]` before the initial `paint()`.
- **CSS selector & specificity bugs** (`app/static/style.css:516, 702, 713, 721`):
  - `.board .focused .lanehead` (`L516`) never matches; `focused` is on `.board` (should be `.board.focused .lanehead`).
  - `#pageSheet.pdfPage .pdfStage` (`L721`) has higher specificity and appears later than `@media(max-width:640px) { .pdfStage { height: 56vh } }` (`L702`), so the mobile PDF stage height rule never takes effect. It also overrides `.expandedPDF .pdfStage`'s `height: auto` (`L713`), relying on `flex: 1` to mask it.

---

## Refinements & Improvements

### Backend
- **Eliminate redundant work in `do_POST`** (`app/__main__.py:80, 178-183, 216`): `json.loads(old)` is parsed three times and `maintain(data)` runs twice on `/state`.
- **Reduce write-lock hold time** (`app/__main__.py:171, 204`): Parse `.msg`/`.eml` with `preview(payload, ext)` before opening `BEGIN IMMEDIATE`.
- **SQLite consistency** (`app/__main__.py:145, 172, 220`, `app/boards.py:50`): Add `WHERE id=1` consistently on workspace queries, consider enabling `PRAGMA journal_mode=WAL` in `initialize()`, and update `card['active'] = stamp` when `boards.py` auto-archives a card for parity with `transition()` in `app.js`.
- **CLI `--demo` + `--db` interaction** (`app/__main__.py:226, 234-235`): Default `--db` to `None` so explicitly passing `--demo --db ~/Daymark.sqlite3` is not silently rewritten to `Daymark-demo.sqlite3`.
- **`mailreader.py` hardening** (`app/mailreader.py:48, 61, 91, 100, 127`): Validate the shift exponent directly (`shift not in (9, 12)`) before `1 << shift`, check `n_mini` before traversing the mini-FAT, guard `len(entries) >= 128`, and include `0C1F` (`PidTagSenderEmailAddress`) in the sender fallback chain.

### Frontend UX, Accessibility & Cleanup
- **Only mark forms dirty when `submit` is present** (`app/static/app.js:517-518, 527`): Removes the `sheet.onchange` hack in `drawEmail` and prevents dirty-state bugs on `drawCard`.
- **Preserve `#` and `*` in Trix-authored document previews** (`app/static/app.js:1113`): Only apply `.replace(/[#*]/g, '')` to legacy documents without `d.rich?.body`. Also split CRLF in `markdown()` (`s.split(/\r?\n/)` at `app/static/app.js:1055`).
- **Accurate drag-and-drop toast & guard** (`app/static/app.js:686-691`): Don't toast `"Moved to <LANE>"` when reordering within the same lane, and guard `idx < 0` before `cards.splice(idx, 1)`.
- **Checklist keyboard focus** (`app/static/app.js:782, 791`): Restore focus to the toggled checkbox after `paint('refresh')` instead of jumping focus back to `#close`.
- **Popup menu positioning & keyboard support** (`app/static/app.js:332-340`): Clamp `pop.style.left` with `Math.max(12, ...)` on narrow viewports, move focus into the menu when opened, and prevent clicking the anchor button from hiding on `pointerdown` and immediately reopening on `click`.
- **Jump menu polish** (`app/static/app.js:403-407, 423-427`): Set `aria-activedescendant` on initial render (and remove it when `results` is empty), and suppress repeated fragmented `.groupLabel` headers when ranked search interleaves groups.
- **Linked document preview inside Card edit form** (`app/static/app.js:805, 833`): Switch `#preview` between `.prose` (for emails) and `.richText` (for rich documents) instead of always applying `.prose` (`white-space: pre-wrap`).
- **Remove dead code & consolidate CSS**: Clean up the unused empty slot at index `4` in `pages`/`slugs` (`app/static/app.js:44`, `app/static/navigation.js:4`), and deduplicate layered overrides and unused selectors in `app/static/style.css` (e.g., `.result`, `.message`, `#reading`, `.finished`, `.mailProjects`, `.sources details`, `#editarea textarea`, and duplicated `#toast`/`#pageSheet` rules).

### Build & Tests
- **`build.py` hygiene** (`build.py:61, 76-79`): Escape `--` in `Inter-LICENSE.txt` (it currently embeds `---` and `--` inside an HTML comment, unlike `Trix-LICENSE.txt` on `L79`), escape `</` in `INITIAL`, and replace asset URLs with targeted patterns rather than whole-document `html.replace(name, ...)`.
- **Test staleness & coverage gaps** (`tests/test_daymark.py:14-18, 53`):
  - `test_daymark.py` executes against the prebuilt `Daymark.pyz`, so changes in `app/` can silently test stale code unless `build.py` is run first; add a staleness check or test `app/` directly alongside an archive check.
  - `Request` determines HTTP method from `bool(body)`, making 0-byte `POST` requests untestable.
  - Add regression tests covering: Trix strikethrough round-trip, pasted `<img>` blocking, `E` shortcut on a card, Back from expanded PDF, `.msg` padded names and v3 64-bit sizes, `.eml` nested `<head><style>` / unknown charsets / blank `text/plain` fallback, 0-byte `POST`, and `validate_state` boolean/column-ID checks.
