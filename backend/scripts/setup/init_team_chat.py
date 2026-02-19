import os
import firebase_admin
from firebase_admin import credentials, firestore
from datetime import datetime, timezone

# Initialize Firebase
cred = credentials.Certificate('firebase-key.json')
firebase_admin.initialize_app(cred)
db = firestore.client()

# Get all users
users_ref = db.collection('users')
users = list(users_ref.stream())

if len(users) == 0:
    print("No users found!")
    exit()

print(f"Found {len(users)} users")

# Create team conversation
participants = []
participant_names = {}

for user_doc in users:
    user_data = user_doc.to_dict()
    participants.append(user_data['id'])
    participant_names[user_data['id']] = user_data['name']
    print(f"  - {user_data['name']}")

# Check if team conversation already exists
convs_ref = db.collection('conversations')
existing = convs_ref.where('name', '==', 'Team Chat').limit(1).stream()
existing_list = list(existing)

if len(existing_list) > 0:
    print("\nTeam Chat already exists!")
    exit()

# Create team conversation
conv_ref = convs_ref.document()
conv_data = {
    'id': conv_ref.id,
    'name': 'Team Chat',
    'type': 'group',
    'participants': participants,
    'participantNames': participant_names,
    'lastMessage': 'Welcome to the team chat!',
    'lastMessageTime': datetime.now(timezone.utc).isoformat(),
    'unreadCount': {uid: 0 for uid in participants},
    'createdAt': datetime.now(timezone.utc).isoformat(),
    'createdBy': participants[0] if participants else 'system'
}

conv_ref.set(conv_data)
print(f"\n✅ Created Team Chat conversation: {conv_ref.id}")

# Add welcome message
msg_ref = db.collection('messages').document()
msg_data = {
    'id': msg_ref.id,
    'conversationId': conv_ref.id,
    'senderId': 'system',
    'senderName': 'System',
    'content': '👋 Welcome to the Team Chat! This is where the whole team can communicate together.',
    'timestamp': datetime.now(timezone.utc).isoformat(),
    'read': False,
    'readBy': [],
    'mentions': [],
    'type': 'system'
}

msg_ref.set(msg_data)
print(f"✅ Added welcome message")

print("\n🎉 Team Chat is ready!")
