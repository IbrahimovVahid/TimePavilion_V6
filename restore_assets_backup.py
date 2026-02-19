#!/usr/bin/env python3
"""
Script to restore assets backup to Firebase Realtime Database
Usage: python restore_assets_backup.py <backup_file.json>
"""

import json
import sys
import os
import firebase_admin
from firebase_admin import credentials, db as rtdb

def restore_assets_from_json(json_file_path):
    """Restore assets from JSON backup file to Firebase Realtime Database"""
    
    # Initialize Firebase Admin if not already initialized
    if not firebase_admin._apps:
        try:
            # Try to load credentials from environment variables first
            firebase_private_key = os.environ.get('FIREBASE_PRIVATE_KEY')
            
            if firebase_private_key:
                # Use credentials from environment variables
                cred_dict = {
                    "type": os.environ.get('FIREBASE_TYPE', 'service_account'),
                    "project_id": os.environ.get('FIREBASE_PROJECT_ID'),
                    "private_key_id": os.environ.get('FIREBASE_PRIVATE_KEY_ID'),
                    "private_key": firebase_private_key.replace('\\n', '\n'),
                    "client_email": os.environ.get('FIREBASE_CLIENT_EMAIL'),
                    "client_id": os.environ.get('FIREBASE_CLIENT_ID'),
                    "auth_uri": os.environ.get('FIREBASE_AUTH_URI', 'https://accounts.google.com/o/oauth2/auth'),
                    "token_uri": os.environ.get('FIREBASE_TOKEN_URI', 'https://oauth2.googleapis.com/token'),
                    "auth_provider_x509_cert_url": os.environ.get('FIREBASE_AUTH_PROVIDER_CERT_URL', 'https://www.googleapis.com/oauth2/v1/certs'),
                    "client_x509_cert_url": os.environ.get('FIREBASE_CLIENT_CERT_URL'),
                }
                
                cred = credentials.Certificate(cred_dict)
            else:
                # Fallback to firebase-key.json file
                creds_path = os.path.join(os.path.dirname(__file__), 'backend', 'firebase-key.json')
                cred = credentials.Certificate(creds_path)
            
            database_url = os.environ.get('FIREBASE_DATABASE_URL', 'https://timepavilion-1ee14-default-rtdb.europe-west1.firebasedatabase.app')
            firebase_admin.initialize_app(cred, {
                'databaseURL': database_url
            })
            print(f"✅ Firebase initialized with database: {database_url}")
        except Exception as e:
            print(f"❌ Error initializing Firebase: {e}")
            sys.exit(1)
    
    # Read the JSON backup file
    try:
        with open(json_file_path, 'r', encoding='utf-8') as f:
            assets_data = json.load(f)
        print(f"✅ Loaded {len(assets_data)} assets from backup file")
    except Exception as e:
        print(f"❌ Error reading backup file: {e}")
        sys.exit(1)
    
    # Get reference to assets in Firebase
    assets_ref = rtdb.reference('baku_city_data/assets')
    
    # Restore each asset
    restored_count = 0
    failed_count = 0
    
    print("\n🔄 Starting restoration process...")
    
    for asset in assets_data:
        try:
            # Remove firebaseId if it exists (we'll generate new ones)
            asset_to_save = asset.copy()
            if 'firebaseId' in asset_to_save:
                del asset_to_save['firebaseId']
            
            # Add secret key for security rules
            asset_to_save['_secret'] = 'baku_secure_2024_key_xyz789'
            
            # Push to Firebase (generates new key automatically)
            new_asset_ref = assets_ref.push()
            new_asset_ref.set(asset_to_save)
            
            restored_count += 1
            print(f"  ✅ Restored: {asset.get('name', 'Unknown')}")
            
        except Exception as e:
            failed_count += 1
            print(f"  ❌ Failed to restore {asset.get('name', 'Unknown')}: {e}")
    
    print(f"\n{'='*60}")
    print(f"✅ Restoration Complete!")
    print(f"   Successfully restored: {restored_count} assets")
    if failed_count > 0:
        print(f"   Failed: {failed_count} assets")
    print(f"{'='*60}\n")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python restore_assets_backup.py <backup_file.json>")
        sys.exit(1)
    
    backup_file = sys.argv[1]
    
    if not os.path.exists(backup_file):
        print(f"❌ Error: File '{backup_file}' not found")
        sys.exit(1)
    
    print(f"🔄 Restoring assets from: {backup_file}")
    print(f"⚠️  This will add assets to Firebase Realtime Database")
    
    response = input("\nContinue? (yes/no): ")
    if response.lower() not in ['yes', 'y']:
        print("❌ Restoration cancelled")
        sys.exit(0)
    
    restore_assets_from_json(backup_file)
