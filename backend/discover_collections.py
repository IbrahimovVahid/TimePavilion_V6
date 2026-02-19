import firebase_admin
from firebase_admin import credentials, firestore
import json
import os

def list_collections():
    # Load firebase-key.json
    key_path = os.path.join(os.getcwd(), 'firebase-key.json')
    if not os.path.exists(key_path):
        # try moving up or down
        key_path = '/Users/vahidibrahimov/Downloads/TimePavilion_V4-main/backend/firebase-key.json'
        
    cred = credentials.Certificate(key_path)
    # Check if already initialized
    try:
        firebase_admin.get_app()
    except ValueError:
        firebase_admin.initialize_app(cred)
        
    db = firestore.client()
    collections = db.collections()
    
    print("Available Collections:")
    for coll in collections:
        doc_count = len(list(coll.limit(1).get()))
        print(f"- {coll.id} (Has docs: {doc_count > 0})")
        if coll.id.startswith('task'):
            # Sample a doc
            docs = coll.limit(1).get()
            for doc in docs:
                print(f"  Example doc keys in {coll.id}: {list(doc.to_dict().keys())}")

if __name__ == "__main__":
    list_collections()
