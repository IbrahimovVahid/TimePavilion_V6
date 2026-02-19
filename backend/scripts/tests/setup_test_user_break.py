#!/usr/bin/env python3
"""
Test Script: Set Test user on break for 89 minutes with 1 hour of prior work
This simulates the state just before 90-minute auto-save triggers
"""

import os
import sys
from datetime import datetime, timedelta, timezone
from google.cloud import firestore
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Initialize Firestore
db = firestore.Client.from_service_account_json('firebase-key.json')

def setup_test_user_break():
    """Set Test user to break state for testing auto-save"""
    
    # Find Test user (PIN 1111)
    users_ref = db.collection('users')
    query = users_ref.where('pin', '==', '1111').limit(1)
    results = list(query.stream())
    
    if not results:
        print("❌ Test user (PIN 1111) not found")
        return False
    
    test_user = results[0]
    user_id = test_user.id
    user_data = test_user.to_dict()
    
    print(f"✅ Found Test user: {user_data.get('name', 'Test')} (ID: {user_id})")
    
    # Calculate timestamps
    now = datetime.now(timezone.utc)
    
    # Break started 89 minutes ago (1 minute before auto-save)
    break_started = now - timedelta(minutes=89)
    
    # Clock in at 23:00 UTC on Nov 10, 2025 (overnight session)
    # This tests if session gets saved with correct date (Nov 10, not Nov 11)
    clock_in_time = datetime(2025, 11, 10, 23, 0, 0, tzinfo=timezone.utc)
    
    # Calculate accumulated work time (from 23:00 Nov 10 until break started)
    work_duration_seconds = int((break_started - clock_in_time).total_seconds())
    
    # Create activeWorkState matching the structure of real users
    active_work_state = {
        'dayStartTime': clock_in_time.isoformat().replace('+00:00', 'Z'),
        'currentSessionStart': clock_in_time.isoformat().replace('+00:00', 'Z'),
        'isWorking': False,
        'isOnBreak': True,
        'breakStartTime': break_started.isoformat().replace('+00:00', 'Z'),
        'accumulatedTime': work_duration_seconds,  # Total work time in seconds
        'timeIntervals': [],
        'todaySessions': [{
            'startTime': clock_in_time.isoformat().replace('+00:00', 'Z'),
            'taskId': '',
            'taskTitle': '',
            'notes': ''
        }],
        'currentTaskId': '',
        'currentTaskTitle': '',
        'lastUpdated': now.isoformat().replace('+00:00', 'Z'),
        'startLocation': None,
        'endLocation': None,
        'locationTrail': []
    }
    
    # Update Test user's activeWorkState
    users_ref.document(user_id).update({
        'activeWorkState': active_work_state,
        'isActive': True,
        'isOnBreak': True
    })
    
    print(f"\n✅ Test user setup complete!")
    print(f"   Clock In: {clock_in_time.strftime('%Y-%m-%d %H:%M:%S')} UTC (Nov 10 at 23:00)")
    print(f"   Break Started: {break_started.strftime('%Y-%m-%d %H:%M:%S')} UTC")
    print(f"   Current Time: {now.strftime('%Y-%m-%d %H:%M:%S')} UTC")
    print(f"   Break Duration: 89 minutes")
    print(f"   Worked Time: {work_duration_seconds / 3600:.1f} hours (overnight session)")
    print(f"\n⏰ Auto-save should trigger in ~1 minute!")
    
    return True

if __name__ == '__main__':
    try:
        success = setup_test_user_break()
        sys.exit(0 if success else 1)
    except Exception as e:
        print(f"❌ Error: {str(e)}")
        sys.exit(1)
