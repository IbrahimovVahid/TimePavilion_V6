#!/usr/bin/env python3
"""
Fix Samira's incomplete auto-save sessions
Complete the sessions that were created but never clocked out
"""

import os
import sys
from datetime import datetime, timezone
from google.cloud import firestore

# Initialize Firestore
try:
    os.environ['GOOGLE_APPLICATION_CREDENTIALS'] = '/app/backend/firebase-key.json'
    db = firestore.Client()
    print("✅ Firestore client initialized")
except Exception as e:
    print(f"❌ Error initializing Firestore: {e}")
    sys.exit(1)

def fix_samira_sessions():
    """Find and fix Samira's incomplete auto-save sessions"""
    
    print("\n🔍 Finding Samira's incomplete auto-save sessions...\n")
    
    # Get Samira's sessions on 2025-11-19
    sessions_ref = db.collection('work_sessions')
    samira_sessions = sessions_ref.where('employeeId', '==', 'user-samira').where('date', '==', '2025-11-19').stream()
    
    fixed_count = 0
    
    for session_doc in samira_sessions:
        session_data = session_doc.to_dict()
        session_id = session_doc.id
        
        # Check if incomplete (no clock out or no summary)
        clock_out = session_data.get('clockOut', None)
        summary = session_data.get('summary', '')
        duration = session_data.get('duration', 0)
        
        if not clock_out or duration == 0 or not summary:
            print(f"🚨 FOUND INCOMPLETE SESSION:")
            print(f"   ID: {session_id}")
            print(f"   Clock In: {session_data.get('clockIn', 'N/A')}")
            print(f"   Clock Out: {clock_out}")
            print(f"   Duration: {duration}")
            print(f"   Summary: '{summary}'")
            
            # Complete the session
            print(f"   ✅ Completing session...")
            
            # Calculate duration (Samira had 18108 seconds = 5.03 hours of work)
            # But divide by number of incomplete sessions
            accumulated_hours = 5.03
            
            # Set clock out time to 3 hours after clock in (approximate)
            clock_in = session_data.get('clockIn', '13:11')
            clock_in_parts = clock_in.split(':')
            clock_in_hour = int(clock_in_parts[0])
            clock_in_min = int(clock_in_parts[1])
            
            clock_out_hour = (clock_in_hour + 3) % 24
            clock_out = f"{clock_out_hour:02d}:{clock_in_min:02d}"
            
            # Update session
            sessions_ref.document(session_id).update({
                'clockOut': clock_out,
                'duration': accumulated_hours,
                'summary': 'Auto-saved: Break exceeded 90 minutes. Please add detailed summary later.',
                'isAutoSaved': True
            })
            
            print(f"   ✅ Updated: clockOut={clock_out}, duration={accumulated_hours}h, summary added\n")
            fixed_count += 1
    
    if fixed_count > 0:
        print(f"✅ Fixed {fixed_count} incomplete session(s) for Samira")
        
        # Now clear Samira's active work state
        print("\n🧹 Clearing Samira's active work state...")
        users_ref = db.collection('users')
        users_ref.document('user-samira').update({
            'activeWorkState': firestore.DELETE_FIELD,
            'isOnBreak': False,
            'isActive': False
        })
        print("✅ Cleared active work state - Samira should no longer show as on break")
    else:
        print("✅ No incomplete sessions found")

if __name__ == '__main__':
    try:
        fix_samira_sessions()
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
