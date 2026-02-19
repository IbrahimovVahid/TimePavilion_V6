"""
Clean default San Francisco coordinates from historical work sessions
Removes the default USA/SF coordinates (37.7749, -122.4194) from startLocation and endLocation fields
"""
import firebase_admin
from firebase_admin import credentials, firestore
import json
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Initialize Firebase from environment variables
def init_firebase():
    """Initialize Firebase using environment variables"""
    try:
        firebase_admin.get_app()
        print("✅ Firebase already initialized")
    except ValueError:
        # Get credentials from environment
        firebase_creds = {
            "type": os.getenv("FIREBASE_TYPE"),
            "project_id": os.getenv("FIREBASE_PROJECT_ID"),
            "private_key_id": os.getenv("FIREBASE_PRIVATE_KEY_ID"),
            "private_key": os.getenv("FIREBASE_PRIVATE_KEY", "").replace('\\n', '\n'),
            "client_email": os.getenv("FIREBASE_CLIENT_EMAIL"),
            "client_id": os.getenv("FIREBASE_CLIENT_ID"),
            "auth_uri": os.getenv("FIREBASE_AUTH_URI"),
            "token_uri": os.getenv("FIREBASE_TOKEN_URI"),
            "auth_provider_x509_cert_url": os.getenv("FIREBASE_AUTH_PROVIDER_CERT_URL"),
            "client_x509_cert_url": os.getenv("FIREBASE_CLIENT_CERT_URL"),
            "universe_domain": os.getenv("FIREBASE_UNIVERSE_DOMAIN", "googleapis.com")
        }
        
        cred = credentials.Certificate(firebase_creds)
        firebase_admin.initialize_app(cred)
        print("✅ Firebase initialized from environment variables")

init_firebase()
db = firestore.client()

# San Francisco default coordinates
SF_LAT = 37.7749
SF_LNG = -122.4194

def is_sf_coordinates(location):
    """Check if location contains default San Francisco coordinates"""
    if not location or not isinstance(location, dict):
        return False
    
    lat = location.get('latitude') or location.get('lat')
    lng = location.get('longitude') or location.get('lng')
    
    if lat is None or lng is None:
        return False
    
    # Check if coordinates match SF (with some tolerance for floating point)
    return abs(lat - SF_LAT) < 0.0001 and abs(lng - SF_LNG) < 0.0001

def clean_session_locations(session_doc):
    """Remove SF default coordinates from a session's startLocation and endLocation"""
    session_id = session_doc.id
    session_data = session_doc.to_dict()
    
    start_loc = session_data.get('startLocation')
    end_loc = session_data.get('endLocation')
    
    has_sf_start = is_sf_coordinates(start_loc)
    has_sf_end = is_sf_coordinates(end_loc)
    
    if not has_sf_start and not has_sf_end:
        return None  # Nothing to clean
    
    try:
        updates = {}
        
        if has_sf_start:
            updates['startLocation'] = None
        
        if has_sf_end:
            updates['endLocation'] = None
        
        # Update the session
        session_doc.reference.update(updates)
        
        return {
            'id': session_id,
            'employee': session_data.get('employeeName', 'Unknown'),
            'date': session_data.get('date', 'Unknown'),
            'cleaned_start': has_sf_start,
            'cleaned_end': has_sf_end
        }
    except Exception as e:
        print(f"❌ Error cleaning session {session_id}: {str(e)}")
        return None

def main():
    print("\n" + "="*70)
    print("🧹 Cleaning Default San Francisco Coordinates from Work Sessions")
    print("="*70)
    
    sessions = list(db.collection('work_sessions').stream())
    total_sessions = len(sessions)
    
    print(f"\n📊 Found {total_sessions} sessions to check")
    print(f"🎯 Looking for coordinates: {SF_LAT}, {SF_LNG}")
    
    cleaned = []
    skipped = 0
    
    for i, session_doc in enumerate(sessions, 1):
        session_data = session_doc.to_dict()
        start_loc = session_data.get('startLocation')
        end_loc = session_data.get('endLocation')
        
        has_sf_start = is_sf_coordinates(start_loc)
        has_sf_end = is_sf_coordinates(end_loc)
        
        if not has_sf_start and not has_sf_end:
            skipped += 1
            continue
        
        print(f"\n[{i}/{total_sessions}] Cleaning: {session_doc.id}")
        print(f"   Employee: {session_data.get('employeeName', 'Unknown')}")
        print(f"   Date: {session_data.get('date', 'Unknown')}")
        
        if has_sf_start:
            print(f"   🗺️  Removing SF coordinates from startLocation")
        if has_sf_end:
            print(f"   🗺️  Removing SF coordinates from endLocation")
        
        result = clean_session_locations(session_doc)
        if result:
            cleaned.append(result)
            print(f"   ✅ Cleaned successfully")
    
    print("\n" + "="*70)
    print("📈 Cleaning Summary")
    print("="*70)
    print(f"Total sessions checked: {total_sessions}")
    print(f"Sessions cleaned: {len(cleaned)}")
    print(f"Sessions already clean: {skipped}")
    
    if cleaned:
        start_count = sum(1 for c in cleaned if c['cleaned_start'])
        end_count = sum(1 for c in cleaned if c['cleaned_end'])
        
        print(f"\n🗺️  Cleaned SF coordinates:")
        print(f"   - From startLocation: {start_count} sessions")
        print(f"   - From endLocation: {end_count} sessions")
        print(f"   - Total coordinate fields cleaned: {start_count + end_count}")
    
    print("\n✅ Cleanup complete! Historical SF coordinates removed.")
    print("="*70)

if __name__ == "__main__":
    confirm = input("\n⚠️  This will permanently remove default SF coordinates from historical sessions. Continue? (yes/no): ")
    if confirm.lower() == 'yes':
        main()
    else:
        print("Cleanup cancelled.")
