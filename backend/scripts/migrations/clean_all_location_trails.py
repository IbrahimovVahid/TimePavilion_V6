"""
Remove ALL location trails from work sessions for maximum performance
This will significantly speed up loading
"""
import firebase_admin
from firebase_admin import credentials, firestore
import json

# Initialize Firebase
cred = credentials.Certificate('firebase-key.json')
try:
    firebase_admin.get_app()
except ValueError:
    firebase_admin.initialize_app(cred)

db = firestore.client()

def clean_session(session_doc):
    """Remove location trail from a session"""
    session_id = session_doc.id
    session_data = session_doc.to_dict()
    
    location_trail = session_data.get('locationTrail', [])
    
    if not location_trail or len(location_trail) == 0:
        return None
    
    try:
        # Just clear the location trail from main document
        session_doc.reference.update({
            'locationTrail': []
        })
        
        return {
            'id': session_id,
            'employee': session_data.get('employeeName'),
            'date': session_data.get('date'),
            'trail_points': len(location_trail),
            'size_kb': len(json.dumps(location_trail, default=str).encode('utf-8')) / 1024
        }
    except Exception as e:
        print(f"❌ Error cleaning session {session_id}: {str(e)}")
        return None

def main():
    print("\n" + "="*70)
    print("🧹 Cleaning ALL Location Trails")
    print("="*70)
    
    sessions = list(db.collection('work_sessions').stream())
    total_sessions = len(sessions)
    
    print(f"\n📊 Found {total_sessions} sessions to check")
    
    cleaned = []
    skipped = 0
    
    for i, session_doc in enumerate(sessions, 1):
        session_data = session_doc.to_dict()
        location_trail = session_data.get('locationTrail', [])
        
        if not location_trail or len(location_trail) == 0:
            skipped += 1
            continue
        
        print(f"\n[{i}/{total_sessions}] Cleaning: {session_doc.id}")
        print(f"   {session_data.get('employeeName')} - {session_data.get('date')}")
        print(f"   Removing {len(location_trail)} location points")
        
        result = clean_session(session_doc)
        if result:
            cleaned.append(result)
            print(f"   ✅ Removed {result['size_kb']:.2f} KB")
    
    print("\n" + "="*70)
    print("📈 Cleaning Summary")
    print("="*70)
    print(f"Total sessions: {total_sessions}")
    print(f"Cleaned: {len(cleaned)}")
    print(f"Already clean: {skipped}")
    
    if cleaned:
        total_saved = sum(c['size_kb'] for c in cleaned) / 1024
        print(f"\n💾 Total space saved: {total_saved:.2f} MB")
        print(f"📍 Total location points removed: {sum(c['trail_points'] for c in cleaned)}")
    
    print("\n✅ Cleanup complete! App should load MUCH faster now.")
    print("="*70)

if __name__ == "__main__":
    confirm = input("\n⚠️  This will DELETE all location trails permanently. Continue? (yes/no): ")
    if confirm.lower() == 'yes':
        main()
    else:
        print("Cleanup cancelled.")
