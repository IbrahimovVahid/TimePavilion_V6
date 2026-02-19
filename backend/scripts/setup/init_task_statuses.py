import firebase_admin
from firebase_admin import credentials, firestore
import os

# Initialize Firebase
if not firebase_admin._apps:
    # Use service account key file
    cred = credentials.Certificate('/app/backend/firebase-key.json')
    firebase_admin.initialize_app(cred)

db = firestore.client()

# Default task statuses
default_statuses = [
    {
        'id': 'pending',
        'label': 'To Do',
        'color': 'slate',
        'order': 0,
        'isDefault': True
    },
    {
        'id': 'in-progress',
        'label': 'In Progress',
        'color': 'blue',
        'order': 1,
        'isDefault': True
    },
    {
        'id': 'completed',
        'label': 'Done',
        'color': 'green',
        'order': 2,
        'isDefault': True
    }
]

print("Initializing task statuses...")

for status in default_statuses:
    doc_ref = db.collection('taskStatuses').document(status['id'])
    doc_ref.set(status)
    print(f"✅ Created status: {status['label']}")

print("\n✅ Task statuses initialized successfully!")
