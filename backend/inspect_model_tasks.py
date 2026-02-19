import firebase_admin
from firebase_admin import credentials, firestore
import os
import json

# Setup Firebase (simplest way given current setup)
# Assuming creds are available or we can use the backend's setup
# Actually, let's just use the backend's existing connection via a script that imports it?
# Or easier: create a standalone script that uses the key file if found.

try:
    cred = credentials.Certificate("firebase-key.json")
    firebase_admin.initialize_app(cred)
    db = firestore.client()
    
    print("✅ Connected to Firestore")
    
    # Query for tasks with "Model" in the title
    tasks_ref = db.collection('taskv2_tasks')
    # Filter in python to be safe about index requirements
    docs = tasks_ref.stream()
    
    model_tasks = []
    for doc in docs:
        data = doc.to_dict()
        title = data.get('title', '')
        if 'Model' in title:
            task_info = {
                'id': doc.id,
                'title': title,
                'streamId': data.get('streamId'),
                'status': data.get('status'),
                'week': data.get('week'),
                'weeks': data.get('weeks'),
                'subtasks_count': len(data.get('subtasks', [])),
                'subtasks_preview': data.get('subtasks', [])[:2] # Show first 2 subtasks structure
            }
            model_tasks.append(task_info)
            
    print(json.dumps(model_tasks, indent=2))

except Exception as e:
    print(f"❌ Error: {e}")
