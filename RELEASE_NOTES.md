# What's Changed

### New Features

- **Python script editor** — The edit dialog of Python variables has a new "Script" section with a preview of the script's first lines and its line count. "Modifica script" (or "Scrivi script" when there is none yet) opens a full-screen editor with Python syntax highlighting.
  - Autocomplete suggestions come from the server of the variable's group as you type.
  - "Esegui" (or Ctrl/⌘+Enter) runs the script on the group's server, using the code in the editor even before you save it. The result shows the value returned by `main()`, the output and errors, the duration and the exit code. If the script takes too long, it is stopped, just as Pycron would stop it.
  - If you change the code after running it, the result is marked as out of date ("codice cambiato dopo l'esecuzione: riesegui").
  - Running is disabled if the variable's group has no server.
  - "Applica" puts the code back into the variable dialog; it is saved with the rest of the variable. Closing the editor with changes not applied asks for confirmation.
  - In the change history, a script change shows as its line count and a short fingerprint (for example "12 righe · #a3f9c1"), and script imports show as "Importazione script".
- **Resizable columns in the editable grids** — Drag the right edge of a column header to change its width, or double-click it to fit the column to its content. Widths are saved per user, and "Ripristina colonne" also resets them.
- **Collapsible sidebar** — The button in the header (or ⌘B / Ctrl+B) collapses the sidebar to icons only. Hovering an icon shows its name. Clicking an item with a submenu expands the sidebar again. The choice is remembered.

### Changes

- **More compact Variables page** — The station and group filters now sit next to the page title, with search, class and tag filters on the line below, leaving more room for the grid. When variables are selected, the "Azioni" menu (Sposta in gruppo, Clona, Elimina) is at the top right of the page.
- **Save bar over the grid** — The "modifiche in sospeso" bar now floats over the bottom of the grid instead of pushing it up.

### Fixes

- Column titles in the editable grids are no longer cut off by default. You can still drag a column narrower than its title.
