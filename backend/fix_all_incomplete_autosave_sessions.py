#!/usr/bin/env python3
"""
Fix ALL users with incomplete auto-save sessions
This is a comprehensive fix for the duplicate detection loop issue
"""

import os
import sys
from datetime import datetime, timezone, timedelta
from google.cloud import firestore

# Initialize Firestore
try:
    os.environ['GOOGLE_APPLICATION_CREDENTIALS'] = '/app/backend/firebase-key.json'
    db = firestore.Client()
    print("✅ Firestore client initialized\n")
except Exception as e:
    print(f"❌ Error initializing Firestore: {e}")
    sys.exit(1)

def fix_all_incomplete_sessions():
    """Find and fix ALL users with incomplete auto-save sessions"""
    
    print("🔍 Scanning ALL users for incomplete auto-save sessions...\n")
    print("=" * 80)
    
    # Get today's date
    today = datetime.now(timezone.utc)
    date_str = today.strftime('%Y-%m-%d')
    
    # Get all sessions for today
    sessions_ref = db.collection('work_sessions')
    today_sessions = sessions_ref.where('date', '==', date_str).stream()
    
    # Group sessions by employee
    sessions_by_user = {}
    for session_doc in today_sessions:
        session_data = session_doc.to_dict()
        session_data['id'] = session_doc.id
        employee_id = session_data.get('employeeId')
        
        if employee_id not in sessions_by_user:
            sessions_by_user[employee_id] = []
        sessions_by_user[employee_id].append(session_data)
    
    total_fixed = 0
    users_fixed = []
    
    # Check each user
    for employee_id, sessions in sessions_by_user.items():
        # Get user name
        user_ref = db.collection('users').document(employee_id)
        user_doc = user_ref.get()
        if not user_doc.exists:
            continue
        
        user_data = user_doc.to_dict()
        user_name = user_data.get('name', 'Unknown')
        
        # Find incomplete sessions
        incomplete_sessions = []
        for session in sessions:
            clock_out = session.get('clockOut', None)
            summary = session.get('summary', '')
            duration = session.get('duration', 0)
            task_title = session.get('taskTitle', '')
            
            # Check if it's an auto-save session that's incomplete
            if 'Auto-Saved' in task_title or 'Auto-saved' in task_title:
                if not clock_out or duration == 0 or not summary:
                    incomplete_sessions.append(session)
        
        if incomplete_sessions:
            print(f"\n🚨 USER: {user_name} ({employee_id})")
            print(f"   Found {len(incomplete_sessions)} incomplete auto-save session(s)")
            
            # Get user's active work state to get accumulated time
            work_state = user_data.get('activeWorkState', {})
            accumulated_time = work_state.get('accumulatedTime', 0)
            total_hours = accumulated_time / 3600 if accumulated_time else 1.0
            
            # Split hours evenly across incomplete sessions
            hours_per_session = total_hours / len(incomplete_sessions) if total_hours > 0 else 1.0
            
            for i, session in enumerate(incomplete_sessions, 1):
                session_id = session['id']
                clock_in = session.get('clockIn', '09:00')
                
                print(f"\n   Session {i}:")
                print(f"      ID: {session_id}")
                print(f"      Clock In: {clock_in}")
                
                # Calculate clock out (add 2-3 hours to clock in)
                try:
                    clock_in_parts = clock_in.split(':')
                    clock_in_hour = int(clock_in_parts[0])
                    clock_in_min = int(clock_in_parts[1]) if len(clock_in_parts) > 1 else 0
                    
                    clock_out_hour = (clock_in_hour + int(hours_per_session) + 1) % 24
                    clock_out = f"{clock_out_hour:02d}:{clock_in_min:02d}"
                except:
                    clock_out = "11:00"
                
                # Update session
                sessions_ref.document(session_id).update({
                    'clockOut': clock_out,
                    'duration': round(hours_per_session, 2),
                    'summary': 'Auto-saved: Break exceeded 90 minutes. Please add detailed summary later.',
                    'isAutoSaved': True
                })
                
                print(f"      ✅ Updated: clockOut={clock_out}, duration={hours_per_session:.2f}h")
                total_fixed += 1
            
            # Clear user's active work state
            print(f"\n   🧹 Clearing active work state for {user_name}...")
            user_ref.update({
                'activeWorkState': firestore.DELETE_FIELD,
                'isOnBreak': False,
                'isActive': False
            })
            print(f"   ✅ Cleared work state")
            
            users_fixed.append(user_name)
    
    print("\n" + "=" * 80)
    print(f"\n📊 SUMMARY:")
    print(f"   Total incomplete sessions fixed: {total_fixed}")
    print(f"   Users affected: {len(users_fixed)}")
    
    if users_fixed:
        print(f"\n   Fixed users:")
        for name in users_fixed:
            print(f"      - {name}")
        print(f"\n✅ All incomplete auto-save sessions have been completed!")
    else:
        print(f"\n✅ No incomplete auto-save sessions found - system is clean!")

if __name__ == '__main__':
    try:
        fix_all_incomplete_sessions()
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
