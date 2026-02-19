"""
Migrate Files to Correct Location

Problem: Files are uploaded but stored in wrong fields, causing "File required" error.
Solution: Find files in any field and copy them to the 'files' array.

Possible file locations:
1. fileUrl + fileName (old single file format)
2. additionalTasks array (might contain files)
3. files array (correct location - but might be empty)
"""

import firebase_admin
from firebase_admin import credentials, firestore
from datetime import datetime
import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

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
            "auth_provider_x509_cert_url": os.environ.get('FIREBASE_AUTH_PROVIDER_CERT_URL'),
            "client_x509_cert_url": os.environ.get('FIREBASE_CLIENT_CERT_URL'),
            "universe_domain": "googleapis.com"
        }
        cred = credentials.Certificate(cred_dict)
    firebase_admin.initialize_app(cred)

db = firestore.client()


def main():
    print("=" * 80)
    print("🔧 Migrating Files to Correct Location")
    print("=" * 80)
    
    sessions_ref = db.collection('work_sessions')
    all_sessions = sessions_ref.stream()
    
    total_count = 0
    fixed_count = 0
    already_correct = 0
    
    for session_doc in all_sessions:
        total_count += 1
        session_id = session_doc.id
        session_data = session_doc.to_dict()
        
        employee_name = session_data.get('employeeName', '')
        duration = session_data.get('duration', 0)
        
        # Get current files array
        files_array = session_data.get('files', [])
        
        # Check if files already exist in correct location
        if files_array and len(files_array) > 0:
            already_correct += 1
            continue
        
        # Look for files in other locations
        found_files = []
        
        # 1. Check old single file format (fileUrl + fileName)
        if session_data.get('fileUrl'):
            found_files.append({
                'fileUrl': session_data['fileUrl'],
                'fileName': session_data.get('fileName', 'Work File'),
                'uploadedBy': employee_name,
                'uploadedAt': session_data.get('createdAt', datetime.now().isoformat())
            })
            print(f"\n📋 {session_id} ({employee_name})")
            print(f"   Found in: fileUrl (old format)")
        
        # 2. Check additionalTasks (might contain file data)
        additional_tasks = session_data.get('additionalTasks', [])
        if additional_tasks and isinstance(additional_tasks, list):
            for task in additional_tasks:
                if isinstance(task, dict):
                    # Check if it's a file object
                    if 'fileUrl' in task:
                        found_files.append({
                            'fileUrl': task['fileUrl'],
                            'fileName': task.get('fileName', 'Work File'),
                            'uploadedBy': task.get('uploadedBy', employee_name),
                            'uploadedAt': task.get('uploadedAt', datetime.now().isoformat())
                        })
                        if not session_data.get('fileUrl'):  # Only print if not already printed
                            print(f"\n📋 {session_id} ({employee_name})")
                        print(f"   Found in: additionalTasks array")
        
        # 3. Check if there's a summary with file reference
        summary = session_data.get('summary', '')
        if summary and ('http' in summary or 'file' in summary.lower()):
            # Summary might contain a file URL
            # This is a fallback - extract URL if possible
            pass
        
        # If we found files, migrate them
        if found_files:
            updates = {'files': found_files}
            
            print(f"   ✅ Migrating {len(found_files)} file(s) to 'files' array")
            for i, f in enumerate(found_files, 1):
                print(f"      File {i}: {f['fileName']}")
            
            sessions_ref.document(session_id).update(updates)
            fixed_count += 1
    
    print("\n" + "=" * 80)
    print("📊 Migration Complete!")
    print("=" * 80)
    print(f"Total sessions: {total_count}")
    print(f"Already correct: {already_correct}")
    print(f"Files migrated: {fixed_count}")
    print(f"Still missing: {total_count - already_correct - fixed_count}")
    print("=" * 80)
    
    if fixed_count > 0:
        print("\n✅ SUCCESS: Files moved to correct location")
        print("   'File required' errors should now disappear for these sessions")
    else:
        print("\nℹ️ No files found to migrate")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"❌ Error: {e}")
        raise
