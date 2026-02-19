#!/usr/bin/env python3
"""
Script to find and remove TRUE duplicate tasks from Firebase Firestore.
Only removes tasks that are EXACTLY the same (same title, description, subtasks, etc.)
"""

import firebase_admin
from firebase_admin import credentials, firestore
import json
import hashlib
from collections import defaultdict

# Initialize Firebase Admin SDK
if not firebase_admin._apps:
    # Use default credentials or service account
    firebase_admin.initialize_app(options={
        'projectId': 'timepavilion-1ee14'
    })

db = firestore.client()

def get_task_hash(task):
    """Create a hash of task content for comparison (excluding id and metadata)"""
    # Create a normalized version of the task for comparison
    normalized = {
        'title': task.get('title', ''),
        'description': task.get('description', ''),
        'status': task.get('status', ''),
        'priority': task.get('priority', ''),
        'assignee': task.get('assignee', ''),
        'phase': task.get('phase', ''),
        'workStreamId': task.get('workStreamId', ''),
        # Normalize subtasks for comparison
        'subtasks': json.dumps(sorted([
            {
                'text': st.get('text', ''),
                'completed': st.get('completed', False),
                'description': st.get('description', ''),
            }
            for st in task.get('subtasks', [])
        ], key=lambda x: x.get('text', '')), sort_keys=True) if task.get('subtasks') else '[]'
    }
    
    # Create hash
    content = json.dumps(normalized, sort_keys=True)
    return hashlib.md5(content.encode()).hexdigest()

def find_duplicates():
    """Find all duplicate tasks in Firebase"""
    print("🔍 Fetching all tasks from Firebase...")
    
    tasks_ref = db.collection('taskv2_tasks')
    docs = tasks_ref.stream()
    
    # Group tasks by their content hash
    tasks_by_hash = defaultdict(list)
    all_tasks = []
    
    for doc in docs:
        task_data = doc.to_dict()
        task_data['_doc_id'] = doc.id
        all_tasks.append(task_data)
        
        task_hash = get_task_hash(task_data)
        tasks_by_hash[task_hash].append(task_data)
    
    print(f"📊 Total tasks in Firebase: {len(all_tasks)}")
    
    # Find duplicates (groups with more than 1 task)
    duplicates = {h: tasks for h, tasks in tasks_by_hash.items() if len(tasks) > 1}
    
    if not duplicates:
        print("✅ No duplicates found!")
        return [], []
    
    print(f"\n🔴 Found {len(duplicates)} groups of duplicate tasks:\n")
    
    tasks_to_delete = []
    tasks_to_keep = []
    
    for hash_key, tasks in duplicates.items():
        ws_id = tasks[0].get('workStreamId', 'Unknown')
        title = tasks[0].get('title', 'Unknown')
        
        print(f"  📝 '{title}' in Work Stream {ws_id}")
        print(f"     Found {len(tasks)} copies:")
        
        # Keep the first one (or the one with more data), delete the rest
        # Sort by: has more subtasks, has description, has weeks, then by id
        sorted_tasks = sorted(tasks, key=lambda t: (
            -len(t.get('subtasks', [])),
            -len(t.get('description', '')),
            -len(t.get('weeks', [])),
            t.get('id', 0)
        ))
        
        keep_task = sorted_tasks[0]
        delete_tasks = sorted_tasks[1:]
        
        print(f"     ✅ KEEP: doc_id={keep_task['_doc_id']}, task_id={keep_task.get('id')}")
        tasks_to_keep.append(keep_task)
        
        for task in delete_tasks:
            print(f"     ❌ DELETE: doc_id={task['_doc_id']}, task_id={task.get('id')}")
            tasks_to_delete.append(task)
        
        print()
    
    return tasks_to_delete, tasks_to_keep

def delete_duplicates(tasks_to_delete, dry_run=True):
    """Delete duplicate tasks from Firebase"""
    if not tasks_to_delete:
        print("Nothing to delete.")
        return
    
    if dry_run:
        print(f"\n🔶 DRY RUN: Would delete {len(tasks_to_delete)} duplicate tasks")
        print("   Run with dry_run=False to actually delete")
        return
    
    print(f"\n🗑️ Deleting {len(tasks_to_delete)} duplicate tasks...")
    
    deleted_count = 0
    for task in tasks_to_delete:
        doc_id = task['_doc_id']
        try:
            db.collection('taskv2_tasks').document(doc_id).delete()
            print(f"   ✅ Deleted: {doc_id} ('{task.get('title', 'Unknown')}')")
            deleted_count += 1
        except Exception as e:
            print(f"   ❌ Error deleting {doc_id}: {e}")
    
    print(f"\n✅ Successfully deleted {deleted_count} duplicate tasks")

def main():
    print("=" * 60)
    print("Firebase Task V2 Duplicate Cleanup Script")
    print("=" * 60)
    print()
    
    # Find duplicates
    tasks_to_delete, tasks_to_keep = find_duplicates()
    
    if tasks_to_delete:
        print("\n" + "=" * 60)
        print(f"Summary: {len(tasks_to_delete)} duplicates found to delete")
        print("=" * 60)
        
        # First do a dry run
        delete_duplicates(tasks_to_delete, dry_run=True)
        
        # Ask for confirmation
        print("\n⚠️  Do you want to proceed with deletion?")
        response = input("Type 'yes' to delete, anything else to cancel: ")
        
        if response.lower() == 'yes':
            delete_duplicates(tasks_to_delete, dry_run=False)
        else:
            print("❌ Deletion cancelled.")
    else:
        print("\n✅ No duplicates to clean up!")

if __name__ == "__main__":
    main()
