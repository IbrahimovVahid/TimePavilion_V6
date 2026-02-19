"""
Migration Script: Fix Duration for Old Work Sessions
This script fixes sessions where:
1. clockOutDate is missing (overnight sessions)
2. Duration is negative or incorrect
"""
import os
from datetime import datetime, timedelta
import firebase_admin
from firebase_admin import credentials, firestore

# Initialize Firebase
if not firebase_admin._apps:
    creds_path = os.environ.get('GOOGLE_APPLICATION_CREDENTIALS', 'firebase-key.json')
    cred = credentials.Certificate(creds_path)
    firebase_admin.initialize_app(cred)

db = firestore.client()

print("=" * 80)
print("MIGRATION: Fixing Duration for Old Work Sessions")
print("=" * 80)

# Get all work sessions
sessions_ref = db.collection('work_sessions')
sessions = sessions_ref.stream()

total_sessions = 0
fixed_sessions = 0
errors = []

for session_doc in sessions:
    total_sessions += 1
    session = session_doc.to_dict()
    session_id = session_doc.id
    
    try:
        # Skip if no clock out
        if not session.get('clockOut'):
            continue
        
        clock_in = session.get('clockIn')
        clock_out = session.get('clockOut')
        date = session.get('date')  # Clock in date
        clock_out_date = session.get('clockOutDate')
        current_duration = session.get('duration', 0)
        
        # Parse clock in and clock out times
        clock_in_time = datetime.strptime(f"{date} {clock_in}", "%Y-%m-%d %H:%M")
        
        # If no clockOutDate, check if it's an overnight session
        if not clock_out_date:
            # Try with same date first
            clock_out_time = datetime.strptime(f"{date} {clock_out}", "%Y-%m-%d %H:%M")
            
            # If clock out is before clock in, it's overnight - use next day
            if clock_out_time < clock_in_time:
                next_day = datetime.strptime(date, "%Y-%m-%d") + timedelta(days=1)
                clock_out_date = next_day.strftime("%Y-%m-%d")
                clock_out_time = datetime.strptime(f"{clock_out_date} {clock_out}", "%Y-%m-%d %H:%M")
                
                # Calculate correct duration
                duration_hours = (clock_out_time - clock_in_time).total_seconds() / 3600
                
                # Update the session
                sessions_ref.document(session_id).update({
                    'clockOutDate': clock_out_date,
                    'duration': round(duration_hours, 2)
                })
                
                fixed_sessions += 1
                print(f"✅ Fixed: {session.get('employeeName', 'Unknown')} | {date} {clock_in} → {clock_out_date} {clock_out} | {current_duration:.2f}h → {duration_hours:.2f}h")
            else:
                # Same day session, just add clockOutDate for consistency
                sessions_ref.document(session_id).update({
                    'clockOutDate': date
                })
        else:
            # Has clockOutDate, recalculate duration if it's negative or zero
            clock_out_time = datetime.strptime(f"{clock_out_date} {clock_out}", "%Y-%m-%d %H:%M")
            duration_hours = (clock_out_time - clock_in_time).total_seconds() / 3600
            
            if current_duration < 0 or (current_duration == 0 and duration_hours > 0):
                sessions_ref.document(session_id).update({
                    'duration': round(duration_hours, 2)
                })
                
                fixed_sessions += 1
                print(f"✅ Fixed duration: {session.get('employeeName', 'Unknown')} | {date} → {clock_out_date} | {current_duration:.2f}h → {duration_hours:.2f}h")
                
    except Exception as e:
        error_msg = f"❌ Error fixing {session.get('employeeName', 'Unknown')} ({session_id}): {str(e)}"
        errors.append(error_msg)
        print(error_msg)

print("\n" + "=" * 80)
print("MIGRATION COMPLETE")
print("=" * 80)
print(f"Total sessions checked: {total_sessions}")
print(f"Sessions fixed: {fixed_sessions}")
print(f"Errors: {len(errors)}")

if errors:
    print("\nErrors encountered:")
    for error in errors:
        print(f"  {error}")

print("\n✅ Migration finished successfully!")
