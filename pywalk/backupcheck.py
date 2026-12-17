"""Compare Source with Backup: files missing, extra, different size or different content with same name/size.

Run:    python backupcheck.py <source> <backup>
Import: backupcheck.run() returns
    0 when nothing is missing from Backup and every file in both folders matches in size and content; extra files in Backup are OK. 
    
    1 if an argument or folder is missing, a file is missing from Backup, or a file in both folders differs in size or content.
"""

from pathlib import Path
import sys, logging
import backuptools

logging.basicConfig(
    # The log sits in the same folder as the scripts, on any PC (Claude's fix, 2026-12-17).
    filename=Path(__file__).parent / "backuplogs.log",
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
)


def run():
    """Check Backup against Source; print and log a SUMMARY. 
    Return 0 if Backup has every Source file with the same size and content; 1 if not, or if an argument or folder is missing.
    """
    
    logging.info("********* STARTING BACKUP CHECK RUN...")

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

    missing_backup_files = (s_names - b_names)
    if len(missing_backup_files) > 0:
        for missing in missing_backup_files:
            logging.error(f"File in Source not in Backup: {missing}")
    else:
        logging.info("No files missing from Backup.")

    missing_source_files = (b_names - s_names)
    if len(missing_source_files) > 0:
        for missing in missing_source_files:
            logging.info(f"File in Backup not in Source: {missing}")
    else:
        logging.info("No files missing from Source.")

    file_size_diffs = []
    logging.info("Checking for file size discrepancies...")

    content_diffs = []
    for name in s_names & b_names:
        if s_sizes[name] != b_sizes[name]:
            file_size_diffs.append(name)
        # sizes are the same - compare, then add to content_diffs
        elif backuptools.content_differs(source / name, backup / name):
            content_diffs.append(name)
            logging.error(f"{name} is not the same in both Source and Backup.")

    if len(file_size_diffs) > 0:
        print("Files with size differences between Source and Backup:")
        for name in file_size_diffs:
            print(f"File name:", name, " | Source:", s_sizes[name], " | Backup:", b_sizes[name])
            logging.error(f"File found with size discrepancy. File name: {name} | Source: {s_sizes[name]} | Backup: {b_sizes[name]}")
    else:
        print("No file size discrepancies identified.")
        logging.info("No file size discrepancies identified.")

    print(f"SUMMARY - Missing from Backup: {len(missing_backup_files)} | Extra in Backup: {len(missing_source_files)} | Files with size differences: {len(file_size_diffs)} | Files with content differences: {len(content_diffs)}") 
    print("*** End of run ***")
    logging.info(f"SUMMARY - Files missing from Backup: {len(missing_backup_files)} | Extra files in Backup: {len(missing_source_files)} | Files with size differences: {len(file_size_diffs)} | Files with content differences: {len(content_diffs)}")
    logging.info("********* BACKUP CHECK RUN COMPLETE *********************************")

    if len(file_size_diffs) > 0 or len(missing_backup_files) > 0 or len(content_diffs) > 0:
        return 1
    else:
        return 0

if __name__ == "__main__":
    sys.exit(run())