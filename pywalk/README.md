# pywalk: a one-way backup copier and checker for Windows

pywalk copies new and changed files from one folder (**Source**) to another
(**Backup**), then checks that Backup really has everything. It is built to
run unattended every night from Windows Task Scheduler and to leave a log you
can read the next morning.

It is a personal learning project, shared as-is. It works for its author's
own files every night, but it has not been tested on anyone else's PC. Try it
on test folders first.

## What it does

Each run has two parts, in this order:

1. **Copy** (`backupcopy.py`). Copies Source files that Backup doesn't have,
   and replaces Backup files that differ, following the rules below. Folders
   inside Source are recreated in Backup as needed.
2. **Check** (`backupcheck.py`). Compares the two folders file by file
   (name, size and content) and reports what is missing, extra or different.

`backupmain.py` runs both. If the copy fails its safety checks, the check is
skipped and the run ends with exit code 1.

### When an existing Backup file is replaced

| Size | Content | Which copy changed more recently | What happens |
|---|---|---|---|
| different | (not checked) | (not checked) | copied from Source |
| same | different | Source | copied from Source (an ordinary edit) |
| same | different | Backup, or both at the same time | **not copied**; logged for review, and the check fails |
| same | same | (not checked) | nothing to do |

Why the third row: when content changes but the size and date don't show an
edit in Source, the Source file may be damaged. Overwriting Backup would
replace your good copy with the damaged one, so pywalk leaves it alone and
tells you. If you restored an older version into Source on purpose, copy that
one file to Backup by hand.

"Content" is compared with a SHA-256 fingerprint of each file, so a change of
a single letter is caught even when the size stays the same.

## What it does not do

- **It never deletes anything.** A file you delete from Source stays in
  Backup and is reported as "extra" (which does not fail the check).
- **It keeps no old versions.** When a Backup file is replaced, the previous
  copy is gone.
- **It copies one way only**, Source to Backup.
- **Empty folders are not copied**; only files are.
- **A file it can't read stops the run** with a Python error (traceback),
  and the run ends with exit code 1. Nothing after that file is copied or
  checked that night.
- **The log is never trimmed.** It grows with every run, fastest on the first
  run (one line per copied file).
- **Restoring from Backup has not been tested.** Backup holds ordinary file
  copies, so a restore is a copy back, but try one before you depend on it.

## What you need

- Windows (it was written and tested on Windows only).
- Python 3.11 or newer from [python.org](https://www.python.org/downloads/).
  Developed on Python 3.14. It uses only Python's own modules; there is
  nothing else to install.

## Files

| File | Job |
|---|---|
| `backupmain.py` | The one you run: copy, then check |
| `backupcopy.py` | The copy step; can also be run on its own |
| `backupcheck.py` | The check step; can also be run on its own |
| `backuptools.py` | Shared helpers (list a folder, fingerprint a file). Not run directly |
| `backuplogs.log` | Created on the first run, next to the scripts. Both steps write to it |

## Setting it up

1. **Unzip** the files into a folder of their own, for example `C:\pywalk`.
2. **Mark your Backup folder.** Create an empty text file named exactly
   `PYWALK_BACKUP.txt` in the top level of the Backup folder. Do **not** put
   one in Source.

   This is the safety catch. If you swap the two folders by mistake, the copy
   refuses to run (Source has a marker) instead of copying your old backup
   over your real files. It also refuses if Backup has no marker. The marker
   always shows up as one "extra" file in the check; that's expected.
3. **Try it on test folders first.** Make a small `source` and `backup` folder
   (with the marker in `backup`), put a few files in `source`, and run:

   ```powershell
   cd C:\pywalk
   python backupmain.py C:\test\source C:\test\backup
   $LASTEXITCODE
   ```

   Then change a file, delete one, add one, and run it again. Read the screen
   and `backuplogs.log` each time.
4. **Run it on your real folders.** Put paths that contain spaces in quotes:

   ```powershell
   python backupmain.py "C:\Users\you\Documents\My Files" "D:\Backup\My Files"
   ```

   The first run copies everything and takes the longest. On the author's PC,
   47,449 files (2 GB) took about 2 minutes the first time and about 1 minute
   on later nights.

## Reading the results

**On screen**, the check ends with a summary such as:

```
SUMMARY - Missing from Backup: 0 | Extra in Backup: 1 | Files with size differences: 0 | Files with content differences: 0
```

**In `backuplogs.log`**, every run starts with `STARTING` and normally ends
with `COMPLETE`, `COMPLETED` or `RUN ENDED EARLY`. A run with a `STARTING`
line and no ending line stopped on an error; run the same command by hand to
see it. Each copied file, missing file and difference gets its own line. To
see just the problems:

```powershell
Select-String -Path C:\pywalk\backuplogs.log -Pattern "ERROR|WARNING"
```

- `ERROR` lines: something is missing or different, or the run stopped early.
- `WARNING ... needs review` lines: a file was left alone under the third
  rule in the table above.

**Exit code** (what Task Scheduler shows as Last Run Result):

| Code | Task Scheduler shows | Meaning |
|---|---|---|
| 0 | `(0x0)` | Backup has every Source file, with matching size and content. Extra files in Backup are OK |
| 1 | `(0x1)` | Something needs a look: a folder or the marker was wrong, a file is missing or different in Backup, or the run stopped on an error. The log says which |

## Running it every night (Task Scheduler)

1. Find your Python's full path:
   `python -c "import sys; print(sys.executable)"`
2. In Task Scheduler, choose **Create Task** and give it a name.
3. **Triggers:** Daily, at a time the PC is usually on.
4. **Actions:** New, Start a program.
   - **Program/script:** the full path from step 1.
   - **Add arguments:** the full path to `backupmain.py`, then your two
     folders, each in quotes, for example
     `C:\pywalk\backupmain.py "C:\Users\you\Documents\My Files" "D:\Backup\My Files"`
   - **Start in:** the folder holding the scripts, for example `C:\pywalk`.
5. To have it run while you're signed out, choose **Run whether user is logged
   on or not** on the General tab.
6. Right-click the task and choose **Run** once to test it, then check Last Run
   Result and the log.

Missed nights leave no trace in the log (if the PC is off at the trigger time,
there is simply no entry), so glance at the dates in the log now and then.

## Credits

Written by Gerard ([ostebovik.net](https://ostebovik.net)) while learning
Python, over twelve lessons from October to December 2026, with Claude
(Anthropic's AI) as tutor and code reviewer. The code is Gerard's except two
pieces Claude wrote at his request: the same-size "which copy is newer" rule
in `backupcopy.py`, and the line that puts the log next to the scripts.
Claude also suggested some names and docstring wording along the way. This
README was written by Claude and reviewed by Gerard.

## License

MIT. See `LICENSE`. In short: you can use, change and share it freely, and it
comes with no warranty. Test it on copies before you trust it with files that
matter.
