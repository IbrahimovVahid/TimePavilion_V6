#!/usr/bin/env python3
import firebase_admin
from firebase_admin import credentials, db as rtdb
import os

# Initialize Firebase
firebase_private_key = os.environ.get('FIREBASE_PRIVATE_KEY')

if firebase_private_key:
    cred_dict = {
        "type": os.environ.get('FIREBASE_TYPE', 'service_account'),
        "project_id": os.environ.get('FIREBASE_PROJECT_ID'),
        "private_key_id": os.environ.get('FIREBASE_PRIVATE_KEY_ID'),
        "private_key": firebase_private_key.replace('\\n', '\n'),
        "client_email": os.environ.get('FIREBASE_CLIENT_EMAIL'),
        "client_id": os.environ.get('FIREBASE_CLIENT_ID'),
        "auth_uri": os.environ.get('FIREBASE_AUTH_URI', 'https://accounts.google.com/o/oauth2/auth'),
        "token_uri": os.environ.get('FIREBASE_TOKEN_URI', 'https://oauth2.googleapis.com/token'),
        "auth_provider_x509_cert_url": os.environ.get('FIREBASE_AUTH_PROVIDER_CERT_URL'),
        "client_x509_cert_url": os.environ.get('FIREBASE_CLIENT_CERT_URL'),
    }
    cred = credentials.Certificate(cred_dict)
else:
    cred = credentials.Certificate('/app/backend/firebase-key.json')

database_url = os.environ.get('FIREBASE_DATABASE_URL')
firebase_admin.initialize_app(cred, {'databaseURL': database_url})

# Get assets
assets_ref = rtdb.reference('baku_city_data/assets')
assets = assets_ref.get()

if assets:
    count = len(assets)
    print(f'✅ Firebase contains {count} assets in Realtime Database')
    # Print first 5 asset names
    names = [asset.get('name', 'Unknown') for asset in list(assets.values())[:5]]
    print(f'Sample assets: {", ".join(names)}')
else:
    print('❌ No assets found in Firebase')
