#!/usr/bin/env python3
"""
Backend autosave - checks Firebase for users on long breaks and auto-saves their sessions
This runs independently of frontend, so it works even if users close their browsers
"""
import os
import sys
from pathlib import Path
from datetime import datetime, timezone
from typing import Dict, Any

sys.path.insert(0, str(Path(__file__).parent))

from dotenv import load_dotenv
import firebase_admin
from firebase_admin import credentials, db as rtdb, firestore

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Initialize Firebase if not already initialized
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
            "auth_provider_x509_cert_url": os.environ.get('FIREBASE_AUTH_PROVIDER_CERT_URL', 'https://www.googleapis.com/oauth2/v1/certs'),
            "client_x509_cert_url": os.environ.get('FIREBASE_CLIENT_CERT_URL'),
            "universe_domain": "googleapis.com"
        }
        cred = credentials.Certificate(cred_dict)
    else:
        creds_path = os.environ.get('GOOGLE_APPLICATION_CREDENTIALS', 'firebase-key.json')
        if not os.path.isabs(creds_path):
            creds_path = os.path.join(ROOT_DIR, creds_path)
        cred = credentials.Certificate(creds_path)
    
    project_id = os.environ.get('FIREBASE_PROJECT_ID')
    database_url = os.environ.get('FIREBASE_DATABASE_URL', f'https://{project_id}-default-rtdb.europe-west1.firebasedatabase.app')
    firebase_admin.initialize_app(cred, {
        'storageBucket': f'{project_id}.firebasestorage.app',
        'databaseURL': database_url
    })

db = firestore.client()
realtime_db = rtdb.reference()

MAX_BREAK_DURATION = 12600  # 210 minutes in seconds

def auto_save_user_session(user_id: str, user_name: str, state: Dict[str, Any]) -> bool:
    """Auto-save a user's session when break exceeds 210 minutes"""
    try:
        accumulated_time = state.get('accumulatedTime', 0)
        time_intervals = state.get('timeIntervals', [])
        
        print(f"\n🔄 Processing autosave for {user_name} ({user_id})")
        print(f"   Accumulated time: {accumulated_time} seconds ({accumulated_time/3600:.2f} hours)")
        print(f"   Time intervals: {len(time_intervals)}")
        
        # Minimum 10 minutes (600 seconds) required
        if accumulated_time < 600:
            print(f"   ⚠️ Not enough work time (need 10 min, have {accumulated_time/60:.1f} min)")
            return False
        
        # Get day start time
        day_start_str = state.get('dayStartTime')
        if not day_start_str:
            if time_intervals and len(time_intervals) > 0:
                day_start_str = time_intervals[0].get('startTime')
            else:
                day_start_str = datetime.now(timezone.utc).isoformat()
        
        day_start = datetime.fromisoformat(day_start_str.replace('Z', '+00:00'))
        
        # Calculate timezone-aware date
        timezone_offset = state.get('timezoneOffset', 0)
        local_start = datetime.fromtimestamp(day_start.timestamp() + (timezone_offset * 60), tz=timezone.utc)
        
        date_str = local_start.strftime('%Y-%m-%d')
        time_str = local_start.strftime('%H:%M')
        hours = accumulated_time / 3600
        
        print(f"   📅 Date: {date_str}, Start time: {time_str}")
        print(f"   ⏱️ Duration: {hours:.2f} hours")
        
        # Create session with clock in
        session_title = f"Auto-Saved Work Session ({len(time_intervals)} lap{'s' if len(time_intervals) != 1 else ''})" if time_intervals else 'Auto-Saved Work Session'
        
        session_data = {
            'employeeId': user_id,
            'employeeName': user_name,
            'taskTitle': session_title,
            'clockIn': time_str,
            'date': date_str,
            'locationTrail': [],
            'timeIntervals': time_intervals,
            'timezone': state.get('timezone', 'UTC'),
            'timezoneOffset': timezone_offset,
            'timezoneDisplay': state.get('timezoneDisplay', 'UTC'),
            'createdAt': datetime.now(timezone.utc).isoformat()
        }
        
        # Save to Firestore
        session_ref = db.collection('work_sessions').document()
        session_data['id'] = session_ref.id
        session_ref.set(session_data)
        
        print(f"   ✅ Created session: {session_ref.id}")
        
        # Clock out
        now = datetime.now(timezone.utc)
        clock_out_time = now.strftime('%H:%M')
        
        session_ref.update({
            'clockOut': clock_out_time,
            'clockOutDate': date_str,
            'duration': round(hours, 2),
            'summary': 'Auto-saved: Break exceeded 210 minutes. Please add detailed summary later.',
            'isAutoSaved': True,
            'updatedAt': now.isoformat()
        })
        
        print(f"   ✅ Session saved successfully with {hours:.2f} hours")
        
        # Clear the user's active work state from Firebase
        realtime_db.child('activeWorkStates').child(user_id).delete()
        print(f"   ✅ Cleared active work state for {user_id}")
        
        return True
        
    except Exception as e:
        print(f"   ❌ Error auto-saving session for {user_id}: {e}")
        import traceback
        traceback.print_exc()
        return False

def check_and_autosave():
    """Check all active work states and auto-save sessions with breaks > 210 minutes"""
    print("🚀 BACKEND AUTOSAVE CHECK STARTED")
    print(f"⏰ Time: {datetime.now(timezone.utc).isoformat()}")
    print(f"📏 Threshold: {MAX_BREAK_DURATION} seconds (210 minutes)\n")
    
    # Get all active work states from Firebase Realtime Database
    ref = realtime_db.child('activeWorkStates')
    all_states = ref.get()
    
    if not all_states:
        print("✅ No active work states found - nothing to autosave")
        return
    
    print(f"📊 Found {len(all_states)} active work state(s) to check\n")
    
    now = datetime.now(timezone.utc)
    autosaved_count = 0
    
    for user_id, state in all_states.items():
        if not isinstance(state, dict):
            continue
        
        is_on_break = state.get('isOnBreak', False)
        break_start_str = state.get('breakStartTime')
        
        if not is_on_break or not break_start_str:
            print(f"⚪ {user_id}: Not on break, skipping")
            continue
        
        try:
            break_start = datetime.fromisoformat(break_start_str.replace('Z', '+00:00'))
            break_duration = (now - break_start).total_seconds()
            break_minutes = break_duration / 60
            
            print(f"\n👤 {user_id}")
            print(f"   🕐 Break duration: {break_minutes:.1f} minutes ({break_duration:.0f} seconds)")
            print(f"   📊 Threshold: {MAX_BREAK_DURATION} seconds (210 minutes)")
            
            if break_duration >= MAX_BREAK_DURATION:
                print(f"   🚨 EXCEEDS THRESHOLD - Triggering autosave!")
                
                # Get user name
                user_name = state.get('employeeName', user_id)
                
                # Trigger autosave
                if auto_save_user_session(user_id, user_name, state):
                    autosaved_count += 1
                    print(f"   ✅ Autosave successful!")
                else:
                    print(f"   ❌ Autosave failed")
            else:
                remaining_minutes = (MAX_BREAK_DURATION - break_duration) / 60
                print(f"   ✅ Within threshold (need {remaining_minutes:.1f} more minutes)")
        
        except Exception as e:
            print(f"   ❌ Error processing {user_id}: {e}")
            continue
    
    print(f"\n{'='*60}")
    print(f"✅ AUTOSAVE CHECK COMPLETED")
    print(f"   Checked: {len(all_states)} user(s)")
    print(f"   Auto-saved: {autosaved_count} session(s)")
    print(f"{'='*60}\n")

if __name__ == '__main__':
    try:
        check_and_autosave()
    except Exception as e:
        print(f"❌ Fatal error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
