# Daymark

A single-user, local project organizer. Daymark runs from a Python 3.13 zipapp, opens in your browser and keeps all durable work data in one SQLite database.

[Interactive preview](Daymark-preview.html) · [Zipapp](Daymark.pyz)

Browser screenshots — [Projects](Daymark-projects.png) · [Overview](Daymark-overview.png) · [Board](Daymark-board.png) · [Editor](Daymark-editor.png) · [PDF preview](Daymark-pdf.png)

## Start on Windows

Sign in to GitHub, open [Build Daymark](https://github.com/BuzzwordChief/Daymark/actions/workflows/build-pyz.yml), select a run, and download **Daymark.pyz** from **Artifacts**. Each commit in a push is built and tested separately. Earlier commits in the same push use `Daymark-<short SHA>.pyz`. Rename one to `Daymark.pyz` to use the commands below.

Copy `Daymark.pyz` to your computer. From PowerShell in that folder, run

```powershell
py -3.13 .\Daymark.pyz
```

If you use Python directly, substitute `python` for `py -3.13`. Keep the console open. Daymark prints the database location and a loopback URL if the browser does not open automatically. Stop the app with **Ctrl+C**.

- On first launch the app creates `Daymark.sqlite3` in your home directory with one empty project. Rename it in the project’s **…** menu. Existing databases retain their projects.
- `py -3.13 .\Daymark.pyz --demo` starts with examples in a separate `Daymark-demo.sqlite3`. Changes there persist between launches.
- `--db "C:\path\to\work.sqlite3"` selects a specific file. `--blank` remains supported. These initialization choices never erase an existing database.
- `Daymark-preview.html` runs offline with fictional projects and resets on reload. It keeps uploaded files in memory and shows newly dropped emails by filename. The zipapp parses the message contents.

The editor, font and illustrations are packaged locally. The app needs no account, mail service, Python package installation or internet connection.

## Working in Daymark

**All projects** opens first. Each project has a mini hill chart, shortcuts to its board and docs, and a status. **Coming up** shows up to six open cards due through the next seven calendar days, including overdue work.

| Shortcut | Action |
| --- | --- |
| J, / or Ctrl/Cmd+K | Open the jump menu outside an editor |
| ↑ / ↓ and Enter | Select and open a result |
| C | Start a new card in the current project |
| P | Pin or unpin a focused or open card |
| D | Mark an open card done |
| E | Edit the current card |
| Esc | Close a menu, leave expanded PDF mode or go back |
| Ctrl/Cmd+Enter | Save an editable form or a hill update |
| ? | Show the shortcuts |

The jump menu searches project names, card text, numbers, labels, emails, file names, writing and check-ins. It also offers actions for the current project. **My day** collects open work across projects.

### Board and hill chart

New cards enter **MAYBE?**. **NOT NOW** and **DONE** start collapsed on the board and overview. Click a heading to expand it or drop cards onto its side rail. **+ Column** adds a custom stage. Removing a custom column returns its cards to MAYBE?.

Select a card’s pin or drag the card to the bottom tray. Pinned cards stay available across projects. Click the tray label to tuck them away, or the × to unpin one. The tray tucks away during editing. Click **Pinned** to expand it.

Browser Back, Forward and the in-app back link follow the route you took, including nested views, document filters and board scroll position. A direct link opened in a new tab gets a parent page inside Daymark. Forms ask before discarding unsaved changes.

Open a card to check off steps, edit its scope, or apply a stamp. **Stamp history** records changes. **Board → Auto-archive** controls the default 30-day inactivity period. Set it to 0 to turn archiving off. A warning appears in the final three days. Edits, moves, stamps, checklist changes and **Keep active** reset the timer. Viewing and pinning leave the clock alone. Expired cards move to NOT NOW and can be restored. Daymark checks at launch, on saves and periodically while open.

Click a hill dot to see its cards. Drag it or use the arrow keys to move it. Save a note with each update. **History** shows previous positions. Card completion does not move the hill automatically.

### Writing and files

Trix handles card descriptions, document bodies, check-in answers and hill update notes. Titles, labels and checklist lines stay plain text. Formatting is saved with a searchable text version. The toolbar supports links, lists, headings, quotes, code, emphasis, strikethrough and undo. Pasted HTML is filtered before Trix inserts it. Images and attachments are excluded. Use **Docs** for files.

Drop emails and files on a project tile or anywhere in an open project, outside an edit form. Daymark files them directly into that project’s **Docs**. You can also use **Docs → Upload**. Each file must be nonempty and no larger than 25 MiB. Document tabs show writing, messages or files. Downloads retain the original bytes. Drop individual files rather than folders. If a batch stops, the notice identifies the failed file and how many earlier items were saved.

Click a PDF to read it in Daymark. Use the page arrows, zoom, fit-width and expand controls. The left and right arrow keys also turn pages when the preview has focus. Press Escape to leave expanded mode. Protected or unreadable files can still be downloaded. Try **Website Redesign → Docs → Files → Homepage studies.pdf** in the HTML preview or a fresh demo database.

For Classic Outlook, drag a message to the project. If the browser receives no readable file, save it as **Outlook Message Format – Unicode (.msg)** and drop the file. The zipapp previews `.msg` and `.eml` as plain text, up to 50,000 characters. For attachments, encrypted mail, RTF-only bodies or other unsupported content, open the original in Outlook. Daymark does not access your mailbox or forward messages.

Open an email and choose **Create card** to keep a link to the original. You can also move an email between projects. Moving it removes links in the old project after confirmation. Card descriptions remain.

## Backups and upgrades

For an existing workspace, make a backup before your first launch of a new version. Pick a fresh destination filename.

```powershell
py -3.13 .\Daymark.pyz --backup "$HOME\Daymark-backup.sqlite3"
```

If you use a custom database, pass the same `--db` path to the backup command. This uses SQLite’s backup API, verifies the copy and refuses to overwrite an existing file. To inspect a backup without changing it, copy it to a new filename and launch with `--db` pointing to that copy.

Older boards keep populated custom stages. Unassigned messages from earlier releases go into **Recovered mail**. Linked messages stay with their projects. The app removes the old display-name setting. Stamps and history show the event and date only. Historical records in existing databases are left intact.

## Limits and testing

- This is a local release candidate for one person on a private computer. The server listens on 127.0.0.1. There is no login, synchronization or built-in encryption. Use storage approved for your work data.
- Concurrent stale saves are rejected. Preserve unsaved text before reloading. The app currently loads all workspace text together, limited to 25 MiB per save. Original file and message bytes are stored separately in the same database.
- Both builds were tested in Chrome on macOS, including navigation, Trix editing and PDF rendering. A direct drag from Classic Outlook on Windows still needs a [workstation check](CONCEPT.md).

Rebuild and test with

```powershell
py -3.13 -B build.py
py -3.13 -B -m unittest discover -s tests
```

The Python tests check that the zipapp matches the source files before exercising the packaged HTTP handlers in memory. Rebuild after changing anything under `app/`. The end-to-end suite tests the zipapp with a temporary demo database and the standalone HTML file. It also checks rich-text round trips, external image blocking, keyboard shortcuts, draft preservation, bookmark navigation, and recovery after failed saves and PDF loads. With Playwright and Google Chrome installed for development, run `python tests/browser.py`. Neither is needed to run Daymark.

PDF previews use [PDF.js](https://github.com/mozilla/pdf.js) 6.5.438. The local renderer, worker and supplementary fonts, character maps and image decoders come from pdfjs-dist. [PDF.js and resource licenses](app/static/PDFjs-LICENSE.txt). Trix 2.1.21 was vendored from the supplied npm package. Its editor and stylesheet are included in both builds. See the [Trix MIT license](app/static/Trix-LICENSE.txt) and [Inter SIL Open Font License](app/static/Inter-LICENSE.txt).

For an optional JavaScript smoke test with Node 22 or later, run `node tests/navigation.cjs`. It simulates navigation, pinning and preview uploads. It checks editor markup without emulating the actual Trix editing engine.
