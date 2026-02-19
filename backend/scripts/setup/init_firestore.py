"""
Firebase Firestore initialization script
Creates initial users and sample data
"""
import firebase_admin
from firebase_admin import credentials, firestore
from datetime import datetime, timezone
import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Initialize Firebase using environment variable
if not firebase_admin._apps:
    creds_path = os.environ.get('GOOGLE_APPLICATION_CREDENTIALS', 'firebase-key.json')
    if not os.path.isabs(creds_path):
        creds_path = os.path.join(ROOT_DIR, creds_path)
    cred = credentials.Certificate(creds_path)
    firebase_admin.initialize_app(cred)

db = firestore.client()

def init_firestore():
    """Initialize Firestore with default users and sample data"""
    print("🚀 Initializing Firebase Firestore...")
    
    # Check if users already exist
    users_ref = db.collection('users')
    existing_users = list(users_ref.limit(1).stream())
    
    if existing_users:
        print(f"✅ Database already has users. Skipping initialization.")
        return
    
    # Create users with PINs
    users = [
        {
            'id': 'user-vahid',
            'name': 'Vahid Ibrahimov',
            'role': 'admin',
            'pin': '1966',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=VahidIbrahimov',
            'department': 'Management',
            'phone': '+994 50 678 9012',
            'status': 'active',
            'isActive': True,
            'displayOrder': 1,
            'createdAt': datetime.now(timezone.utc).isoformat()
        },
        {
            'id': 'user-arif',
            'name': 'Arif Mustafazade',
            'role': 'admin',
            'pin': '2141',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=ArifMustafazade',
            'department': 'Management',
            'phone': '+994 50 123 4567',
            'status': 'active',
            'isActive': True,
            'displayOrder': 2,
            'createdAt': datetime.now(timezone.utc).isoformat()
        },
        {
            'id': 'user-aydin',
            'name': 'Aydin Mammadov',
            'role': 'employee',
            'pin': '7689',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=AydinMammadov',
            'department': 'Operations',
            'phone': '+994 50 234 5678',
            'status': 'active',
            'isActive': True,
            'displayOrder': 3,
            'createdAt': datetime.now(timezone.utc).isoformat()
        },
        {
            'id': 'user-farid',
            'name': 'Farid Dunyamaliyev',
            'role': 'employee',
            'pin': '5679',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=FaridDunyamaliyev',
            'department': 'Sales',
            'phone': '+994 50 345 6789',
            'status': 'active',
            'isActive': True,
            'displayOrder': 4,
            'createdAt': datetime.now(timezone.utc).isoformat()
        },
        {
            'id': 'user-samira',
            'name': 'Samira Abdullayeva',
            'role': 'employee',
            'pin': '2983',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=SamiraAbdullayeva',
            'department': 'Customer Service',
            'phone': '+994 50 456 7890',
            'status': 'active',
            'isActive': True,
            'displayOrder': 5,
            'createdAt': datetime.now(timezone.utc).isoformat()
        },
        {
            'id': 'user-rahman',
            'name': 'Rahman',
            'role': 'employee',
            'pin': '2843',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=Rahman',
            'department': 'Operations',
            'phone': '+994 50 567 8901',
            'status': 'active',
            'isActive': False,
            'displayOrder': 6,
            'createdAt': datetime.now(timezone.utc).isoformat()
        }
    ]
    
    # Insert users
    batch = db.batch()
    for user in users:
        user_ref = users_ref.document(user['id'])
        batch.set(user_ref, user)
    batch.commit()
    
    print(f"✅ Created {len(users)} users")
    print("\n📝 User PINs:")
    print("   Vahid Ibrahimov (Admin) - 1966")
    print("   Arif Mustafazade - 2141")
    print("   Aydin Mammadov - 7689")
    print("   Farid Dunyamaliyev - 5679")
    print("   Samira Abdullayeva - 2983")
    print("   Rahman - 2843")
    
    # Create sample announcement
    announcement = {
        'id': 'announcement-welcome',
        'title': 'Welcome to Connectteam!',
        'content': 'This is your team collaboration platform. Check schedules, track time, manage tasks, and stay connected with your team. Data now persists in Firebase!',
        'author': 'Vahid Ibrahimov',
        'date': datetime.now(timezone.utc).isoformat(),
        'important': True
    }
    
    announcements_ref = db.collection('announcements')
    announcements_ref.document(announcement['id']).set(announcement)
    print("✅ Created welcome announcement")
    
    print("\n🎉 Firebase Firestore initialization complete!")
    print("🔥 View your data at: https://console.firebase.google.com/project/timepavilion-1ee14/firestore")

if __name__ == "__main__":
    init_firestore()
