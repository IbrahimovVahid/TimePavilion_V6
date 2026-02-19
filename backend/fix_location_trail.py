#!/usr/bin/env python3
"""
Script to fix locationTrail [null] values in Firebase Realtime Database
This cleans up corrupt data that causes 422 validation errors
"""
import os
import sys
from pathlib import Path

# Add parent directory to path to import from server.py
sys.path.insert(0, str(Path(__file__).parent))

from dotenv import load_dotenv
import firebase_admin
from firebase_admin import credentials, db as rtdb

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
        'databaseURL': database_url
    })

def fix_location_trail_in_active_states():
    """Fix locationTrail [null] values in all active work states"""
    print("🔧 Starting locationTrail cleanup in Firebase Realtime Database...")
    
    # Get reference to active work states
    ref = rtdb.reference('activeWorkStates')
    all_states = ref.get()
    
    if not all_states:
        print("✅ No active work states found")
        return
    
    fixed_count = 0
    total_count = len(all_states)
    
    print(f"📊 Found {total_count} active work states to check")
    
    for user_id, state in all_states.items():
        if not isinstance(state, dict):
            continue
            
        location_trail = state.get('locationTrail', [])
        
        # Check if locationTrail contains null values
        if location_trail and isinstance(location_trail, list):
            # Filter out null values
            cleaned_trail = [loc for loc in location_trail if loc is not None]
            
            if len(cleaned_trail) != len(location_trail):
                print(f"🔧 Fixing {user_id}: locationTrail had {len(location_trail) - len(cleaned_trail)} null value(s)")
                
                # Update the state with cleaned locationTrail
                ref.child(user_id).update({
                    'locationTrail': cleaned_trail
                })
                fixed_count += 1
    
    print(f"\n✅ Cleanup complete!")
    print(f"   Total states checked: {total_count}")
    print(f"   States fixed: {fixed_count}")
    print(f"   States unchanged: {total_count - fixed_count}")

if __name__ == '__main__':
    try:
        fix_location_trail_in_active_states()
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
