"""Copy files from Source folder to Backup folder.

Run: python backupcopy.py <source> <backup>.
Include backupcopy.run(), returns 0 when completed;
    1 when checks fail: args, folder, marker file.
"""

from pathlib import Path
import sys, logging
import shutil
import backuptools

logging.basicConfig(
    # The log sits in the same folder as the scripts, on any PC (Claude's fix, 2026-12-17).
    filename=Path(__file__).parent / "backuplogs.log", # The backupchecker should use this log - more accurate name for log file that would hold both.
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
)


def run():
    """Copy to Backup: files missing there, files whose size differs, and same-size files whose
    content differs when Source's copy is newer. A same-size content difference where Source is
    NOT newer is logged for review and not copied. Return 0 or 1.
    """
    
    logging.info("********* STARTING COPY TO BACKUP...")

    if len(sys.argv) <= 2:
        print(f"Expected arguments not provided. arg 1:", sys.argv[1:])
        logging.error(f"Args not passed correctly. arg 1: {sys.argv[1:]}")
        logging.info(">>>>>>> RUN ENDED EARLY: Path(s) not provided.")
        return 1

    source = Path(sys.argv[1])
    backup = Path(sys.argv[2])
    logging.info(f"Source: {source} | Backup: {backup} | Python: {sys.executable}")

    folders = [source, backup]

    for folder in folders:
        if not folder.is_dir():
            print("Folder", folder, "not found.")
            logging.error(f"Folder {folder} not found.")
            logging.info(">>>>>>> RUN ENDED EARLY: Folder not found.")
            return 1

    # Guard: Prevent Source from being overwritten by Backup

    # Check that Source does NOT have PYWALK_BACKUP.txt
    if (source / "PYWALK_BACKUP.txt").exists():
        print("Guard file check failed. PYWALK_BACKUP.txt is present in designated Source. Exiting copy action...")
        logging.error("Guard file check failed. PYWALK_BACKUP.txt is present in designated Source.")
        logging.info(">>>>>>> RUN ENDED EARLY.")
        return 1

    # Check Backup for PYWALK_BACKUP.txt
    if not (backup / "PYWALK_BACKUP.txt").exists():
        print("Guard file check failed. PYWALK_BACKUP.txt is NOT present in designated Backup. Exiting copy action...")
        logging.error("Guard file check failed. PYWALK_BACKUP.txt is NOT present in designated Backup.")
        logging.info(">>>>>>> RUN ENDED EARLY.")
        return 1

    s_count, s_total, s_files, s_size_by_type = backuptools.scan(source)
    b_count, b_total, b_files, b_size_by_type = backuptools.scan(backup)

    s_names = []
    s_sizes = {}
    for size, name in s_files:
        s_names.append(name)
        s_sizes[name] = size
    s_names = set(s_names)

    b_names = []
    b_sizes = {}
    for size, name in b_files:
        b_names.append(name)
        b_sizes[name] = size
    b_names = set(b_names)

    not_backed_up = (s_names - b_names)
    to_backup = []

    if len(not_backed_up) > 0:
        for file in not_backed_up:
            b_file = backup / file
            b_file.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source / file, b_file)
            logging.info(f"File copied: {b_file}.")
            to_backup.append(b_file)
    else:
        logging.info("No files missing from Backup.")

    file_size_diffs = []
    logging.info("Checking for file size discrepancies...")

    copy_count = 0
    content_copy_count = 0
    review_count = 0
    for name in s_names & b_names:
        if s_sizes[name] != b_sizes[name]:
            file_size_diffs.append(name)
            shutil.copy2(source / name, backup / name)
            logging.info(f"File copied: {name}.")
            copy_count += 1
        # Same size, different content (date rule, Claude's code, 2026-12-17):
        # copy only when Source's modified time is newer; otherwise leave Backup alone for review.
        elif backuptools.content_differs(source / name, backup / name):
            s_time = (source / name).stat().st_mtime
            b_time = (backup / name).stat().st_mtime
            if s_time > b_time:
                shutil.copy2(source / name, backup / name)
                logging.info(f"File copied (same size, content changed, Source newer): {name}.")
                content_copy_count += 1
            else:
                logging.warning(f"NOT copied, needs review (same size, content differs, Source not newer): {name}.")
                review_count += 1

    logging.info(f"SUMMARY - Newly added to backup: {len(not_backed_up)}. Files copied (overwritten) due to size differences: {copy_count}. Files copied due to content changes: {content_copy_count}. Files left for review: {review_count}.")
    logging.info("********* COPY RUN COMPLETED *********************************")

    return 0

if __name__ == "__main__":
    sys.exit(run())