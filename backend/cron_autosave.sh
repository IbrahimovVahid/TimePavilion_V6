#!/bin/bash
# Automated autosave check - runs every hour via cron
# Checks all users on break and auto-saves sessions > 210 minutes

BACKEND_URL="${REACT_APP_BACKEND_URL:-http://localhost:8001}"
LOG_FILE="/var/log/autosave_cron.log"

echo "$(date '+%Y-%m-%d %H:%M:%S') - Starting autosave check" >> "$LOG_FILE"

# Call the autosave endpoint
response=$(curl -s -X POST "${BACKEND_URL}/api/autosave/check" 2>&1)

if [ $? -eq 0 ]; then
    echo "$(date '+%Y-%m-%d %H:%M:%S') - Autosave check completed" >> "$LOG_FILE"
    echo "$response" | python3 -c "import sys,json; d=json.load(sys.stdin); print(f\"  Checked: {d.get('checked', 0)} users, Autosaved: {d.get('autosaved', 0)} sessions\")" >> "$LOG_FILE" 2>&1
else
    echo "$(date '+%Y-%m-%d %H:%M:%S') - ERROR: Autosave check failed" >> "$LOG_FILE"
    echo "  $response" >> "$LOG_FILE"
fi

echo "" >> "$LOG_FILE"
