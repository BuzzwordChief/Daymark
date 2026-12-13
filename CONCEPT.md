# Single-user release checks

The [Basecamp project and hill views](https://basecamp.com/features) and [Fizzy’s quick menu and pinning](https://help.fizzy.do/3/fizzy-help-guide) informed Daymark’s navigation. Each project owns its board, writing, email and uploaded files. The jump menu and bottom tray give you access from other projects.

## Windows acceptance run

Use `py -3.13 Daymark.pyz --demo` with non-sensitive test data. These are live checks to complete before relying on the app at work.

| Check | Expected result |
| --- | --- |
| Launch and navigate | All projects opens. Overview and Board both start with the two side columns collapsed. |
| Press J and search for “wireframes” | The menu lists matching project work. Arrow keys and Enter open the selected item. |
| Open a filtered board, scroll and select a card | Back restores the filter and scroll position. Forward returns to the card. Reload and verify the link. |
| Pin a card, switch projects and reopen it from the tray | The pinned card stays available. It survives a restart and disappears when unpinned. |
| Use Trix in a document, check-in, card and hill note | Bold, lists, links and quotes remain after reopening. Text remains searchable. Pasting rich text does not load external images. |
| Drop a Classic Outlook email on a project tile | Only that project receives the email. Verify sender, subject and body. Download the original and inspect an attachment. Try a saved Unicode .msg as well. |
| Upload a PDF and create a card from an email | The PDF opens inside Docs and supports page changes, zoom and expansion. Both files survive restart. The card links to its source. |
| Open a document, edit it and go back twice | The reader reopens first, followed by the same library tab. Forward returns to the reader. |
| Move a card to NOT NOW and restore it | History shows both moves. The card is open again. |
| Save from two windows based on the same revision | The second save warns about the conflict. The first change survives. |
| Run a backup and inspect a copy using --db | The copy has the same projects, text, stamps, pins and files. |

To check a production upgrade, use a copy of the old database and verify that prior project links, unassigned mail and existing custom lanes are retained.
