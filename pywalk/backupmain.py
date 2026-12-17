"""Run the nightly backup: copy, then check. The scheduled task's one action.

Run:   python backupmain.py <source> <backup>
Exit:  1 if the copy fails (the check is skipped); otherwise the check's number.
Don't import: everything here runs at the top level, so importing runs the job.
"""

import sys
import logging
import backupcopy
import backupcheck

code = backupcopy.run()

if code != 0:
    
    logging.error("Copy exited prematurely. Check was not run. See ERROR logs for details.")
    sys.exit(1)

code = backupcheck.run()

sys.exit(code)