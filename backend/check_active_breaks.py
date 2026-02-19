#!/usr/bin/env python3
"""Check all users for active work states and break durations"""
import os
import sys
from pathlib import Path
from datetime import datetime, timezone

sys.path.insert(0, str(Path(__file__).parent))

from dotenv import load_dotenv
import firebase_admin
from firebase_admin import credentials, db as rtdb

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
        'databaseURL': database_url
    })

def check_active_breaks():
    """Check all users for active breaks and calculate durations"""
    print("🔍 Checking active work states for all users...\n")
    
    ref = rtdb.reference('activeWorkStates')
    all_states = ref.get()
    
    if not all_states:
        print("❌ No active work states found in Firebase")
        return
    
    now = datetime.now(timezone.utc)
    users_on_break = []
    
    for user_id, state in all_states.items():
        if not isinstance(state, dict):
            continue
        
        is_on_break = state.get('isOnBreak', False)
        break_start = state.get('breakStartTime')
        
        if is_on_break and break_start:
            try:
                break_start_dt = datetime.fromisoformat(break_start.replace('Z', '+00:00'))
                break_duration = (now - break_start_dt).total_seconds()
                break_minutes = break_duration / 60
                
                users_on_break.append({
                    'user_id': user_id,
                    'break_minutes': break_minutes,
                    'break_start': break_start,
                    'accumulated_time': state.get('accumulatedTime', 0),
                    'state': state
                })
            except Exception as e:
                print(f"⚠️ Error parsing {user_id}: {e}")
    
    if not users_on_break:
        print("✅ No users currently on break")
        return
    
    print(f"🚨 Found {len(users_on_break)} user(s) on break:\n")
    
    for user_data in sorted(users_on_break, key=lambda x: x['break_minutes'], reverse=True):
        user_id = user_data['user_id']
        break_minutes = user_data['break_minutes']
        accumulated_time = user_data['accumulated_time']
        
        print(f"👤 {user_id}")
        print(f"   ⏱️  Break Duration: {break_minutes:.1f} minutes ({break_minutes/60:.1f} hours)")
        print(f"   📊 Accumulated Work Time: {accumulated_time/3600:.2f} hours")
        print(f"   🚨 Exceeds 210 min threshold: {'YES ❗' if break_minutes >= 210 else 'NO'}")
        print(f"   📅 Break started: {user_data['break_start']}")
        
        # Check locationTrail
        location_trail = user_data['state'].get('locationTrail', [])
        has_null = any(loc is None for loc in location_trail) if isinstance(location_trail, list) else False
        print(f"   📍 LocationTrail: {len(location_trail) if isinstance(location_trail, list) else 'N/A'} items, Has null: {has_null}")
        print()
    
    print(f"\n💡 Users needing autosave (>210 min): {sum(1 for u in users_on_break if u['break_minutes'] >= 210)}")

if __name__ == '__main__':
    try:
        check_active_breaks()
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()
