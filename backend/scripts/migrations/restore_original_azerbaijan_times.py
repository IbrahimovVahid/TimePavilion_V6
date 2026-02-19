"""
Restore Original Times - Azerbaijan Local Time

Store times EXACTLY as they were originally recorded.
The user clicked at 14:54 Azerbaijan time, so store 14:54.
NO conversions, just store original local time.
"""

import firebase_admin
from firebase_admin import credentials, firestore
from datetime import datetime, timedelta
import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

if not firebase_admin._apps:
    firebase_private_key = os.environ.get('FIREBASE_PRIVATE_KEY')
    
    if firebase_private_key:
        cred_dict = {
            "type": os.environ.get('FIREBASE_TYPE', 'service_account'),
            "project_id": os.environ.get('FIREBASE_PROJECT_ID'),
            "private_key_id": os.environ.get('FIREBASE_PRIVATE_KEY_ID'),
            "private_key": firebase_private_key.replace('\\n', '\n'),
            "client_email": os.environ.get('FIREBASE_CLIENT_EMAIL'),
            "client_id": os.environ.get('FIREBASE_CLIENT_ID'),
            "auth_uri": os.environ.get('FIREBASE_AUTH_URI', 'https://accounts.google.com/o/oauth2/auth'),
            "token_uri": os.environ.get('FIREBASE_TOKEN_URI', 'https://oauth2.googleapis.com/token'),
            "auth_provider_x509_cert_url": os.environ.get('FIREBASE_AUTH_PROVIDER_CERT_URL'),
            "client_x509_cert_url": os.environ.get('FIREBASE_CLIENT_CERT_URL'),
            "universe_domain": "googleapis.com"
        }
        cred = credentials.Certificate(cred_dict)
    firebase_admin.initialize_app(cred)

db = firestore.client()


def main():
    print("=" * 80)
    print("🔧 Restoring ORIGINAL Times (Azerbaijan Local Time)")
    print("=" * 80)
    
    sessions_ref = db.collection('work_sessions')
    all_sessions = sessions_ref.stream()
    
    total_count = 0
    fixed_count = 0
    
    for session_doc in all_sessions:
        total_count += 1
        session_id = session_doc.id
        session_data = session_doc.to_dict()
        
        employee_name = session_data.get('employeeName', '')
        time_intervals = session_data.get('timeIntervals', [])
        
        if not time_intervals or len(time_intervals) == 0:
            continue
        
        print(f"\n📋 {session_id} ({employee_name})")
        
        updates = {}
        
        # Get first lap and convert to Azerbaijan time (UTC+4)
        first_lap = time_intervals[0]
        first_lap_iso = first_lap.get('startTime')
        
        if first_lap_iso:
            # ISO is in UTC, add 4 hours for Azerbaijan local time
            dt = datetime.fromisoformat(first_lap_iso.replace('Z', '+00:00'))
            local_dt = dt + timedelta(hours=4)
            clock_in_local = local_dt.strftime('%H:%M')
            
            print(f"   Clock In: {session_data.get('clockIn')} → {clock_in_local} (Azerbaijan)")
            updates['clockIn'] = clock_in_local
            updates['clockInFull'] = first_lap_iso
        
        # Get last lap and convert to Azerbaijan time (UTC+4)
        last_lap = time_intervals[-1]
        last_lap_iso = last_lap.get('endTime')
        
        if last_lap_iso:
            # ISO is in UTC, add 4 hours for Azerbaijan local time
            dt = datetime.fromisoformat(last_lap_iso.replace('Z', '+00:00'))
            local_dt = dt + timedelta(hours=4)
            clock_out_local = local_dt.strftime('%H:%M')
            
            print(f"   Clock Out: {session_data.get('clockOut')} → {clock_out_local} (Azerbaijan)")
            updates['clockOut'] = clock_out_local
            updates['clockOutFull'] = last_lap_iso
        
        # Add timezone info
        updates['timezone'] = 'Asia/Baku'
        updates['timezoneOffset'] = 240
        updates['timezoneDisplay'] = 'Azerbaijan Time (UTC+04:00)'
        
        if updates:
            sessions_ref.document(session_id).update(updates)
            fixed_count += 1
            print(f"   ✅ Restored to original Azerbaijan time")
    
    print("\n" + "=" * 80)
    print(f"Total: {total_count}, Fixed: {fixed_count}")
    print("\n💡 Times now stored in ORIGINAL Azerbaijan local time")
    print("   Frontend will display AS-IS (no conversion)")
    print("=" * 80)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"❌ Error: {e}")
        raise
