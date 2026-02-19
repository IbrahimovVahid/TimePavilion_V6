#!/usr/bin/env python3
"""
Deploy Firebase Realtime Database security rules
This script updates the security rules to fix the critical data loss vulnerability
"""

import json
import os
import sys
from pathlib import Path

# Add backend directory to path to import Firebase config
sys.path.insert(0, str(Path(__file__).parent / 'backend'))

import firebase_admin
from firebase_admin import credentials, db
from dotenv import load_dotenv

# Load environment variables
load_dotenv('/app/backend/.env')

def deploy_rules():
    """Deploy Firebase security rules from WORKING_FIREBASE_RULES.json"""
    
    print("=" * 70)
    print("🔒 FIREBASE SECURITY RULES DEPLOYMENT")
    print("=" * 70)
    
    # Read the rules file
    rules_file = Path(__file__).parent / 'WORKING_FIREBASE_RULES.json'
    
    if not rules_file.exists():
        print(f"❌ Error: Rules file not found: {rules_file}")
        sys.exit(1)
    
    with open(rules_file) as f:
        rules = json.load(f)
    
    print("\n📋 New Security Rules:")
    print(json.dumps(rules, indent=2))
    
    # Initialize Firebase Admin if not already initialized
    if not firebase_admin._apps:
        # Get credentials from environment
        firebase_creds = {
            "type": "service_account",
            "project_id": os.getenv('FIREBASE_PROJECT_ID'),
            "private_key_id": os.getenv('FIREBASE_PRIVATE_KEY_ID'),
            "private_key": os.getenv('FIREBASE_PRIVATE_KEY', '').replace('\\n', '\n'),
            "client_email": os.getenv('FIREBASE_CLIENT_EMAIL'),
            "client_id": os.getenv('FIREBASE_CLIENT_ID'),
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
            "client_x509_cert_url": os.getenv('FIREBASE_CLIENT_CERT_URL')
        }
        
        cred = credentials.Certificate(firebase_creds)
        firebase_admin.initialize_app(cred, {
            'databaseURL': os.getenv('FIREBASE_DATABASE_URL')
        })
        print("\n✅ Firebase Admin initialized")
    
    print("\n⚠️  IMPORTANT:")
    print("   The new rules remove the security vulnerability that allows")
    print("   unauthorized deletes. After deployment:")
    print("   - All write operations MUST include the '_secret' field")
    print("   - Your backend already does this correctly")
    print("   - This will STOP the recurring data loss issue")
    
    print("\n🚀 Deploying rules to Firebase...")
    
    # Note: Firebase Admin SDK doesn't support direct rules deployment
    # We need to use Firebase REST API or firebase-tools CLI
    
    print("\n⚠️  MANUAL DEPLOYMENT REQUIRED:")
    print("=" * 70)
    print("Firebase Admin SDK cannot deploy security rules programmatically.")
    print("Please deploy manually using ONE of these methods:")
    print()
    print("METHOD 1: Firebase Console (Recommended)")
    print("-" * 70)
    print("1. Go to: https://console.firebase.google.com/")
    print("2. Select your project: 'timepavilion-1ee14'")
    print("3. Go to: Realtime Database → Rules")
    print("4. Replace the rules with:")
    print()
    print(json.dumps(rules, indent=2))
    print()
    print("5. Click 'Publish'")
    print()
    print("METHOD 2: Firebase CLI")
    print("-" * 70)
    print("1. Install: npm install -g firebase-tools")
    print("2. Login: firebase login")
    print("3. Deploy: firebase deploy --only database")
    print()
    print("=" * 70)
    
    # Save rules to a file for easy copying
    output_file = Path(__file__).parent / 'firebase_rules_to_deploy.json'
    with open(output_file, 'w') as f:
        json.dump(rules, f, indent=2)
    
    print(f"\n💾 Rules saved to: {output_file}")
    print("   You can copy these rules directly from this file.")
    print()

if __name__ == '__main__':
    try:
        deploy_rules()
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
