#!/usr/bin/env python3
"""
Fix users who are stuck in "break" state after auto-save
This script finds users with isOnBreak=True but no activeWorkState and resets them
"""

import os
import sys
from datetime import datetime, timezone
from google.cloud import firestore

# Initialize Firestore directly (not firebase_admin)
try:
    # Use the service account key file
    os.environ['GOOGLE_APPLICATION_CREDENTIALS'] = '/app/backend/firebase-key.json'
    db = firestore.Client()
    print("✅ Firestore client initialized")
except Exception as e:
    print(f"❌ Error initializing Firestore: {e}")
    sys.exit(1)

def fix_stuck_users():
    """Find and fix users stuck in break state"""
    
    print("\n🔍 Scanning for users stuck in break state...\n")
    
    users_ref = db.collection('users')
    all_users = users_ref.stream()
    
    fixed_count = 0
    checked_count = 0
    
    for user_doc in all_users:
        user_data = user_doc.to_dict()
        user_id = user_doc.id
        user_name = user_data.get('name', 'Unknown')
        
        checked_count += 1
        
        # Check if user is marked as on break at top level
        is_on_break = user_data.get('isOnBreak', False)
        active_work_state = user_data.get('activeWorkState', None)
        
        # STUCK STATE: isOnBreak=True but no activeWorkState (or empty activeWorkState)
        if is_on_break and not active_work_state:
            print(f"🚨 FOUND STUCK USER: {user_name} (ID: {user_id})")
            print(f"   - isOnBreak: {is_on_break}")
            print(f"   - activeWorkState: {active_work_state}")
            print(f"   - Fixing...")
            
            # Reset the break flags
            users_ref.document(user_id).update({
                'isOnBreak': False,
                'isActive': False
            })
            
            fixed_count += 1
            print(f"   ✅ Reset isOnBreak and isActive to False\n")
        
        # Also check for users with activeWorkState but very old breakStartTime (> 24 hours)
        elif active_work_state and isinstance(active_work_state, dict):
            work_is_on_break = active_work_state.get('isOnBreak', False)
            break_start_time_str = active_work_state.get('breakStartTime', None)
            
            if work_is_on_break and break_start_time_str:
                try:
                    # Parse break start time
                    break_start = datetime.fromisoformat(break_start_time_str.replace('Z', '+00:00'))
                    now = datetime.now(timezone.utc)
                    break_duration_hours = (now - break_start).total_seconds() / 3600
                    
                    if break_duration_hours > 24:
                        print(f"⚠️ FOUND LONG BREAK: {user_name} (ID: {user_id})")
                        print(f"   - Break duration: {break_duration_hours:.1f} hours ({break_duration_hours * 60:.0f} minutes)")
                        print(f"   - Break started: {break_start.isoformat()}")
                        print(f"   - This user should have been auto-saved!\n")
                except Exception as e:
                    print(f"   ⚠️ Error parsing break time for {user_name}: {e}\n")
    
    print(f"\n📊 SUMMARY:")
    print(f"   Checked: {checked_count} users")
    print(f"   Fixed: {fixed_count} users")
    
    if fixed_count > 0:
        print(f"\n✅ Successfully fixed {fixed_count} stuck user(s)!")
    else:
        print(f"\n✅ No stuck users found - all users have consistent state")

if __name__ == '__main__':
    try:
        fix_stuck_users()
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
