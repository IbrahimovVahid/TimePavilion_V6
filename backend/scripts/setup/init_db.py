"""
Database initialization script for Connectteam clone
Creates initial users with predefined PINs
"""
import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
import os
from dotenv import load_dotenv
from pathlib import Path
import uuid
from datetime import datetime, timezone

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

async def init_database():
    """Initialize database with default users and sample data"""
    mongo_url = os.environ['MONGO_URL']
    client = AsyncIOMotorClient(mongo_url)
    db = client[os.environ['DB_NAME']]
    
    print("🚀 Initializing Connectteam database...")
    
    # Clear existing users to reinitialize with new PIN system
    await db.users.delete_many({})
    print("✅ Cleared existing users")
    
    # Create users with PINs
    users = [
        {
            'id': str(uuid.uuid4()),
            'name': 'Arif Mustafazade',
            'role': 'admin',
            'pin': '2141',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=ArifMustafazade',
            'department': 'Management',
            'phone': '+994 50 123 4567',
            'status': 'active',
            'isActive': True,
            'createdAt': datetime.now(timezone.utc).isoformat()
        },
        {
            'id': str(uuid.uuid4()),
            'name': 'Aydin Mammadov',
            'role': 'employee',
            'pin': '7689',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=AydinMammadov',
            'department': 'Operations',
            'phone': '+994 50 234 5678',
            'status': 'active',
            'isActive': True,
            'createdAt': datetime.now(timezone.utc).isoformat()
        },
        {
            'id': str(uuid.uuid4()),
            'name': 'Farid Dunyamaliyev',
            'role': 'employee',
            'pin': '5679',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=FaridDunyamaliyev',
            'department': 'Sales',
            'phone': '+994 50 345 6789',
            'status': 'active',
            'isActive': True,
            'createdAt': datetime.now(timezone.utc).isoformat()
        },
        {
            'id': str(uuid.uuid4()),
            'name': 'Samira Abdullayeva',
            'role': 'employee',
            'pin': '2983',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=SamiraAbdullayeva',
            'department': 'Customer Service',
            'phone': '+994 50 456 7890',
            'status': 'active',
            'isActive': True,
            'createdAt': datetime.now(timezone.utc).isoformat()
        },
        {
            'id': str(uuid.uuid4()),
            'name': 'Rahman',
            'role': 'employee',
            'pin': '2843',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=Rahman',
            'department': 'Operations',
            'phone': '+994 50 567 8901',
            'status': 'active',
            'isActive': False,
            'createdAt': datetime.now(timezone.utc).isoformat()
        },
        {
            'id': str(uuid.uuid4()),
            'name': 'Vahid Ibrahimov',
            'role': 'employee',
            'pin': '1966',
            'avatar': 'https://api.dicebear.com/7.x/avataaars/svg?seed=VahidIbrahimov',
            'department': 'Sales',
            'phone': '+994 50 678 9012',
            'status': 'active',
            'isActive': False,
            'createdAt': datetime.now(timezone.utc).isoformat()
        }
    ]
    
    # Insert users
    await db.users.insert_many(users)
    
    print(f"✅ Created {len(users)} users")
    print("\n📝 User PINs:")
    print("   Arif Mustafazade (Admin) - 2141")
    print("   Aydin Mammadov - 7689")
    print("   Farid Dunyamaliyev - 5679")
    print("   Samira Abdullayeva - 2983")
    print("   Rahman - 2843")
    print("   Vahid Ibrahimov - 1966")
    
    # Create sample announcement
    await db.announcements.delete_many({})
    sample_announcement = {
        'id': str(uuid.uuid4()),
        'title': 'Welcome to Connectteam!',
        'content': 'This is your team collaboration platform. Check schedules, track time, manage tasks, and stay connected with your team.',
        'author': 'Arif Mustafazade',
        'date': datetime.now(timezone.utc).isoformat(),
        'important': True
    }
    await db.announcements.insert_one(sample_announcement)
    print("✅ Created welcome announcement")
    
    print("\n🎉 Database initialization complete!")
    client.close()

if __name__ == "__main__":
    asyncio.run(init_database())
