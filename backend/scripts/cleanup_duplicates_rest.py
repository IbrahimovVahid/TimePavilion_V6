#!/usr/bin/env python3
"""
Quick script to find and remove duplicate tasks from Firebase using REST API
"""

import requests
import json
from collections import defaultdict

# Firebase project details
PROJECT_ID = "timepavilion-1ee14"
API_KEY = "AIzaSyArb5Bmm46rIwmtcCZ1_lJ0IoK34G8Ic_Y"

# Firestore REST API base URL
BASE_URL = f"https://firestore.googleapis.com/v1/projects/{PROJECT_ID}/databases/(default)/documents"

def get_all_tasks():
    """Fetch all tasks from taskv2_tasks collection"""
    url = f"{BASE_URL}/taskv2_tasks?key={API_KEY}"
    
    response = requests.get(url)
    if response.status_code != 200:
        print(f"Error fetching tasks: {response.status_code}")
        print(response.text)
        return []
    
    data = response.json()
    documents = data.get('documents', [])
    
    tasks = []
    for doc in documents:
        doc_id = doc['name'].split('/')[-1]
        fields = doc.get('fields', {})
        
        task = {
            '_doc_id': doc_id,
            'id': fields.get('id', {}).get('integerValue') or fields.get('id', {}).get('stringValue', ''),
            'title': fields.get('title', {}).get('stringValue', ''),
            'description': fields.get('description', {}).get('stringValue', ''),
            'status': fields.get('status', {}).get('stringValue', ''),
            'workStreamId': fields.get('workStreamId', {}).get('integerValue', ''),
            'assignee': fields.get('assignee', {}).get('stringValue', ''),
            'phase': fields.get('phase', {}).get('stringValue', ''),
        }
        tasks.append(task)
    
    return tasks

def delete_task(doc_id):
    """Delete a task by document ID"""
    url = f"{BASE_URL}/taskv2_tasks/{doc_id}?key={API_KEY}"
    response = requests.delete(url)
    return response.status_code == 200

def find_and_delete_duplicates():
    print("🔍 Fetching all tasks from Firebase...")
    tasks = get_all_tasks()
    print(f"📊 Total tasks: {len(tasks)}")
    
    # Group by (workStreamId, title) - these are potential duplicates
    groups = defaultdict(list)
    for task in tasks:
        key = (str(task['workStreamId']), task['title'].lower().strip())
        groups[key].append(task)
    
    # Find groups with duplicates
    duplicates_found = 0
    to_delete = []
    
    print("\n🔴 Duplicate groups found:")
    for (ws_id, title), task_list in groups.items():
        if len(task_list) > 1:
            duplicates_found += 1
            print(f"\n  📝 '{title}' in Work Stream {ws_id} ({len(task_list)} copies):")
            
            # Keep first, delete rest
            keep = task_list[0]
            delete = task_list[1:]
            
            print(f"     ✅ KEEP: {keep['_doc_id']}")
            for t in delete:
                print(f"     ❌ DELETE: {t['_doc_id']}")
                to_delete.append(t)
    
    if not to_delete:
        print("\n✅ No duplicates found!")
        return
    
    print(f"\n📊 Summary: {len(to_delete)} duplicates to delete")
    print("\n🗑️ Deleting duplicates...")
    
    deleted = 0
    for task in to_delete:
        if delete_task(task['_doc_id']):
            print(f"   ✅ Deleted: {task['_doc_id']} ('{task['title']}')")
            deleted += 1
        else:
            print(f"   ❌ Failed to delete: {task['_doc_id']}")
    
    print(f"\n✅ Deleted {deleted} duplicate tasks")

if __name__ == "__main__":
    find_and_delete_duplicates()
