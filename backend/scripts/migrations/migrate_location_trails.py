"""
Migrate existing location trails from main documents to sub-collections
This will significantly improve performance by reducing document sizes
"""
import firebase_admin
from firebase_admin import credentials, firestore
from datetime import datetime, timezone
import json

# Initialize Firebase
cred = credentials.Certificate('firebase-key.json')
try:
    firebase_admin.get_app()
except ValueError:
    firebase_admin.initialize_app(cred)

db = firestore.client()

def migrate_session(session_doc):
    """Migrate a single session's location trail to sub-collection"""
    session_id = session_doc.id
    session_data = session_doc.to_dict()
    
    location_trail = session_data.get('locationTrail', [])
    time_intervals = session_data.get('timeIntervals', [])
    
    if not location_trail or len(location_trail) == 0:
        return None  # Nothing to migrate
    
    try:
        # Save location trail to sub-collection
        location_ref = db.collection('work_sessions').document(session_id).collection('locationData').document('trail')
        location_ref.set({
            'trail': location_trail,
            'savedAt': datetime.now(timezone.utc).isoformat(),
            'migratedAt': datetime.now(timezone.utc).isoformat()
        })
        
        # Update main document
        update_data = {
            'startLocation': location_trail[0] if location_trail else None,
            'endLocation': location_trail[-1] if location_trail else None,
            'locationTrailCount': len(location_trail),
            'locationTrail': []  # Clear from main document
        }
        
        # Also clean up time intervals to keep only metadata
        if time_intervals:
            intervals_metadata = []
            for interval in time_intervals:
                intervals_metadata.append({
                    'id': interval.get('id'),
                    'startTime': interval.get('startTime'),
                    'endTime': interval.get('endTime'),
                    'type': interval.get('type'),
                    'taskId': interval.get('taskId'),
                    'taskTitle': interval.get('taskTitle'),
                    'startLocation': interval.get('startLocation'),
                    'endLocation': interval.get('endLocation'),
                    'selectedSubtasks': interval.get('selectedSubtasks', [])
                })
            update_data['timeIntervals'] = intervals_metadata
        
        session_doc.reference.update(update_data)
        
        return {
            'id': session_id,
            'employee': session_data.get('employeeName'),
            'date': session_data.get('date'),
            'trail_points': len(location_trail),
            'old_size': len(json.dumps(session_data, default=str).encode('utf-8')),
            'trail_size': len(json.dumps(location_trail, default=str).encode('utf-8'))
        }
    except Exception as e:
        print(f"❌ Error migrating session {session_id}: {str(e)}")
        return None

def main():
    print("\n" + "="*70)
    print("🔄 Starting Location Trail Migration")
    print("="*70)
    
    sessions = list(db.collection('work_sessions').stream())
    total_sessions = len(sessions)
    
    print(f"\n📊 Found {total_sessions} sessions to check")
    
    migrated = []
    skipped = 0
    
    for i, session_doc in enumerate(sessions, 1):
        session_data = session_doc.to_dict()
        location_trail = session_data.get('locationTrail', [])
        
        if not location_trail or len(location_trail) == 0:
            skipped += 1
            continue
        
        print(f"\n[{i}/{total_sessions}] Migrating session: {session_doc.id}")
        print(f"   Employee: {session_data.get('employeeName')}")
        print(f"   Date: {session_data.get('date')}")
        print(f"   Location points: {len(location_trail)}")
        
        result = migrate_session(session_doc)
        if result:
            migrated.append(result)
            saved_kb = (result['trail_size'] / 1024)
            print(f"   ✅ Migrated! Saved {saved_kb:.2f} KB from main document")
    
    print("\n" + "="*70)
    print("📈 Migration Summary")
    print("="*70)
    print(f"Total sessions: {total_sessions}")
    print(f"Migrated: {len(migrated)}")
    print(f"Skipped (no trail): {skipped}")
    
    if migrated:
        total_saved = sum(m['trail_size'] for m in migrated) / (1024 * 1024)
        avg_points = sum(m['trail_points'] for m in migrated) / len(migrated)
        print(f"\n💾 Total space saved: {total_saved:.2f} MB")
        print(f"📍 Average location points per session: {avg_points:.0f}")
        
        largest = max(migrated, key=lambda x: x['trail_points'])
        print(f"\n🔝 Largest trail migrated:")
        print(f"   {largest['employee']} - {largest['date']}")
        print(f"   {largest['trail_points']} points ({largest['trail_size']/1024:.2f} KB)")
    
    print("\n✅ Migration complete!")
    print("="*70)

if __name__ == "__main__":
    confirm = input("\n⚠️  This will modify all work sessions. Continue? (yes/no): ")
    if confirm.lower() == 'yes':
        main()
    else:
        print("Migration cancelled.")
