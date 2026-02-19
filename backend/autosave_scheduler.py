#!/usr/bin/env python3
"""
Autosave scheduler - runs in background and triggers autosave every hour
"""
import time
import os
import logging
from datetime import datetime
import urllib.request
import json

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('/var/log/autosave_scheduler.log'),
        logging.StreamHandler()
    ]
)

BACKEND_URL = os.environ.get('REACT_APP_BACKEND_URL', 'http://localhost:8001')
CHECK_INTERVAL = 3600  # 1 hour in seconds

def trigger_autosave():
    """Call the autosave endpoint"""
    try:
        logging.info("⏰ Triggering autosave check...")
        
        req = urllib.request.Request(
            f"{BACKEND_URL}/api/autosave/check",
            method='POST',
            headers={'Content-Type': 'application/json'}
        )
        
        with urllib.request.urlopen(req, timeout=30) as response:
            data = json.loads(response.read().decode())
            checked = data.get('checked', 0)
            autosaved = data.get('autosaved', 0)
            logging.info(f"✅ Autosave completed: Checked {checked} users, Auto-saved {autosaved} sessions")
            
            if autosaved > 0:
                for session in data.get('sessions', []):
                    logging.info(f"   📝 {session['userName']}: {session['hours']} hours (break: {session['breakMinutes']:.0f} min)")
    
    except Exception as e:
        logging.error(f"❌ Autosave error: {e}")

def main():
    """Main scheduler loop"""
    logging.info("🚀 Autosave scheduler started")
    logging.info(f"   Check interval: {CHECK_INTERVAL} seconds ({CHECK_INTERVAL/3600} hours)")
    logging.info(f"   Backend URL: {BACKEND_URL}")
    
    while True:
        try:
            trigger_autosave()
        except Exception as e:
            logging.error(f"Unexpected error: {e}")
        
        # Wait for next check
        next_check = datetime.now().timestamp() + CHECK_INTERVAL
        logging.info(f"⏳ Next check at: {datetime.fromtimestamp(next_check).strftime('%Y-%m-%d %H:%M:%S')}")
        time.sleep(CHECK_INTERVAL)

if __name__ == '__main__':
    main()
