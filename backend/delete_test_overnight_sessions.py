#!/usr/bin/env python3
"""
Script to delete all 'test overnight' sessions from Firebase.
This removes mock/test data that was used during development.
"""

import os
import sys
from pathlib import Path
from dotenv import load_dotenv
import firebase_admin
from firebase_admin import credentials, firestore

# Load environment variables
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Initialize Firebase (same as server.py)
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
        firebase_admin.initialize_app(cred)
    else:
        # Fallback to service account file
        service_account_path = ROOT_DIR / 'service_account.json'
        if service_account_path.exists():
            cred = credentials.Certificate(str(service_account_path))
            firebase_admin.initialize_app(cred)
        else:
            print("❌ Error: No Firebase credentials found!")
            sys.exit(1)

db = firestore.client()

def delete_test_overnight_sessions():
    """
    Delete all sessions containing 'test overnight' in taskName or description.
    """
    print("🔍 Searching for test overnight sessions...")
    
    # Get all work sessions
    sessions_ref = db.collection('work_sessions')
    all_sessions = sessions_ref.stream()
    
    deleted_count = 0
    checked_count = 0
    
    for session_doc in all_sessions:
        checked_count += 1
        session_data = session_doc.to_dict()
        session_id = session_doc.id
        
        employee_name = (session_data.get('employeeName') or '').lower()
        task_name = (session_data.get('taskName') or '').lower()
        description = (session_data.get('description') or '').lower()
        
        # Check if this is a test overnight session
        is_test_session = (
            'test overnight' in employee_name or
            'test overnight' in task_name or
            'test overnight' in description or
            ('test' in employee_name and 'overnight' in employee_name) or
            ('test' in task_name and 'overnight' in task_name) or
            ('test' in description and 'overnight' in description)
        )
        
        if is_test_session:
            # Delete this session
            employee_name = session_data.get('employeeName', 'Unknown')
            date = session_data.get('date', 'Unknown date')
            duration = session_data.get('duration', 0)
            
            print(f"🗑️  Deleting: {employee_name} - {date} - {duration}h - Task: {session_data.get('taskName', 'N/A')}")
            
            sessions_ref.document(session_id).delete()
            deleted_count += 1
    
    print(f"\n✅ Complete!")
    print(f"   Checked: {checked_count} sessions")
    print(f"   Deleted: {deleted_count} test overnight sessions")
    print(f"   Remaining: {checked_count - deleted_count} real sessions")
    
    return deleted_count

if __name__ == "__main__":
    try:
        print("="*60)
        print("Delete Test Overnight Sessions from Firebase")
        print("="*60)
        
        confirm = input("\n⚠️  This will permanently delete test overnight sessions from Firebase.\n   Continue? (yes/no): ")
        
        if confirm.lower() != 'yes':
            print("❌ Cancelled.")
            sys.exit(0)
        
        deleted = delete_test_overnight_sessions()
        
        if deleted > 0:
            print(f"\n🎉 Successfully deleted {deleted} test sessions from Firebase!")
        else:
            print("\n✓ No test overnight sessions found.")
        
    except Exception as e:
        print(f"\n❌ Error: {str(e)}")
        sys.exit(1)
