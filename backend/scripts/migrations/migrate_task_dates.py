"""
Migration Script: Convert existing task dates to createdAt and clear due dates
This script updates all existing tasks to:
1. Set createdAt from existing dueDate field (those dates are actually when tasks were created)
2. Clear dueDate field so Vahid can set new deadlines
"""

import firebase_admin
from firebase_admin import credentials, firestore
from datetime import datetime
import os

def migrate_task_dates():
    # Initialize Firebase Admin
    if not firebase_admin._apps:
        cred = credentials.Certificate('/app/backend/firebase-key.json')
        firebase_admin.initialize_app(cred)
    
    db = firestore.client()
    tasks_ref = db.collection('tasks')
    
    print("🔄 Starting task date migration...")
    print("=" * 60)
    
    # Get all tasks
    tasks = tasks_ref.stream()
    tasks_list = list(tasks)
    print(f"📋 Found {len(tasks_list)} tasks to migrate")
    print()
    
    updated_count = 0
    
    for task_doc in tasks_list:
        task_data = task_doc.to_dict()
        task_id = task_doc.id
        task_title = task_data.get('title', 'Untitled')
        existing_due_date = task_data.get('dueDate')
        existing_created_at = task_data.get('createdAt')
        
        updates = {}
        
        # If task doesn't have createdAt but has dueDate, move dueDate to createdAt
        if not existing_created_at and existing_due_date:
            updates['createdAt'] = existing_due_date
            print(f"✅ Task: '{task_title}'")
            print(f"   Setting createdAt: {existing_due_date}")
        elif not existing_created_at:
            # If no dates at all, set createdAt to now
            updates['createdAt'] = datetime.now().isoformat()
            print(f"⚠️  Task: '{task_title}'")
            print(f"   No dates found, setting createdAt to now")
        
        # Always clear dueDate so Vahid can set new deadlines
        updates['dueDate'] = None
        
        if updates:
            tasks_ref.document(task_id).update(updates)
            updated_count += 1
            print(f"   Cleared dueDate - Vahid will set new deadline")
            print()
    
    print("=" * 60)
    print(f"✅ Migration complete!")
    print(f"   Updated: {updated_count} tasks")
    print()
    print("📝 Summary:")
    print("   - All tasks now have createdAt dates")
    print("   - All due dates cleared (set to null)")
    print("   - Vahid can now set deadlines for each task")

if __name__ == "__main__":
    migrate_task_dates()
