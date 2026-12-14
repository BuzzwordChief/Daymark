# Daymark

Daymark is a local, single-user project organizer with Kanban boards, hill charts, check-ins, rich-text documents and Outlook email imports. It runs in your browser and stores your work in one SQLite file.

## Run

Install Python 3.13. Sign in to GitHub, open [Build Daymark](https://github.com/BuzzwordChief/Daymark/actions/workflows/build-pyz.yml), select a successful run and download **Daymark.pyz** from **Artifacts**.

From the download folder, run this in PowerShell.

```powershell
py -3.13 .\Daymark.pyz
```

On macOS or Linux, use `python3.13 Daymark.pyz`. Daymark opens your browser automatically. Keep the terminal open and press **Ctrl+C** to stop. No extra packages or internet connection are required to run it.

## Everyday use

- Star projects to put them first. Click anywhere on a project tile to open its overview, or use the board and docs icons to go straight there.
- Save **Clips** on a project's overview for small reference details such as cost centers (*Kostenträger*), contract IDs or addresses, with one-click copy. Highlight text inside an email, document, Word/Excel preview or card and click **Save clip** to capture a snippet with a link back to its source.
- Use the filter button on a board to narrow down cards by text, label or hill chart scope. Close the popup to keep the results, or clear the filters to see every card.
- Press **J** to switch projects, run an action or search across projects. Use **↑/↓** and **Enter** to choose a result. The magnifier searches just the open project. Switch to **Everywhere** to widen the search without retyping.
- With a project tab focused, use **←/→** and **Enter** to change views. Hold **Shift** to see shortcuts.
- **My day** puts overdue cards and check-ins first. Filter by task or project, click a card’s circle to finish it, and use **Undo** to put it back in its original column.
- Click **+** beside the hill chart to add a scope. Choose a color, then drag the dot on the small hill or use the arrow keys. The pencil beside the chart starts a draft for multiple changes and a note. **Save update** saves them together.
- Click the board’s column button to add a column. Click a custom column’s name to rename, recolor, reposition or remove it. To change the order directly, drag its grip or focus the grip and press **←/→**. **Esc** closes the popup without saving.
- Click **Auto-archive** on the board to choose how many days an inactive card stays open. Check how many cards will move to **NOT NOW** before saving, or choose **Off**.
- **Coming up** shows due cards and check-ins for the next seven days, including overdue items. On a project, expand the row above the hill chart to see its schedule.
- Click a card’s ticket or press **G** to move it to the gold group at the top of its column. Press **P** on a card to pin it.
- Hover over **Pinned** to spread the stack, or tap it to keep it open. Use **↑/↓** to move between pins, **Enter** to open a card and **Esc** to close the stack.
- Paste several lines into a checklist step to turn them into separate steps. Bullets and numbering are stripped, and checked boxes such as `[x]` stay checked. **Enter** adds a step. Drag a grip or press **Alt+↑/↓** to reorder.
- In rich text, type **@** for a document, file or email, or **#** for a card. Select a match with the arrow keys and **Enter**.
- **My check-ins** sits beside **My day** on All projects and in the **J** menu. Press **Shift+I** to go straight to your personal journal. The orange **Check-ins** tab inside a project keeps its questions and answers separate.
- Click **Answer** to write a response, the calendar to edit the questions and schedule, or **+** to create a check-in. Personal check-ins start on weekdays and project check-ins start on demand.
- In **Docs**, open a PDF, image, Word (`.docx`) or Excel (`.xlsx`) file to preview it. Use the arrow to open it in a new tab or the download icon to save a copy.
- In a document, use the eye and pen switch to read or edit. The formatting toolbar appears below the title in edit mode. Daymark saves as you write. Switching to read mode or leaving the document saves pending changes immediately. **Ctrl+Enter** also switches to read mode.
- In edit mode, use the curved arrows to undo or redo changes. Daymark keeps up to 50 saved versions per document in SQLite, including inline images. You can undo after closing and reopening the app. A new edit after undo replaces the redo branch. Deleting the document or project removes its history.
- Use **Ctrl+Z** to undo, **Ctrl+Shift+Z** to redo, **Ctrl+Alt+1** for a heading and **Ctrl+Shift+X** for strikethrough. On Mac use **⌘** in place of **Ctrl**.
- Use the image button, drop a file or paste an image into a document as you write. Click the image to reveal its caption field and remove button underneath. Images are saved with the document, up to 25 MiB of new images per save.
- Use the sun or moon in the header to change the theme.

## Finishing a project

Set the project status to **Complete** to hide it from the active grid, My day, reminders, recent activity and pins. Find it again under **Completed projects** below the grid or in the **J** menu. Open the project and choose another status to bring it back with its pins and star intact.

Click the project title to rename it or edit its description. To permanently remove it, choose **Delete project** and confirm. This deletes the project's contents, including uploaded files. Emails shared with other projects stay available.

## Data and backups

The default database is `Daymark.sqlite3` in your home directory. Use `--db PATH` to select another file. To create a verified backup, choose a new destination filename.

```powershell
py -3.13 .\Daymark.pyz --backup "$HOME\Daymark-backup.sqlite3"
```

Drop Outlook messages or files onto a project to save them in **Docs**. Imported emails keep their HTML formatting and tables, and their attachments are saved alongside them in **Files**. If Outlook doesn't provide a readable file, save the message as `.msg` or `.eml` first. The limit is 25 MiB per file.

## Build and test

```sh
python3.13 -B build.py
python3.13 -B -m unittest discover -s tests
```

The build packages `app/` and the offline dependencies in `deps/` into `dist/Daymark.pyz`. Run `python3.13 tests/browser.py` for optional end-to-end tests with Playwright and Chrome.
