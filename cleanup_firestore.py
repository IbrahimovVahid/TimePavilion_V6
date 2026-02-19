#!/usr/bin/env python3
"""
One-time script to clean up corrupted assets in Firestore
"""
import firebase_admin
from firebase_admin import credentials, firestore
import os
from pathlib import Path

# Initialize Firebase
if not firebase_admin._apps:
    # Use service account from environment
    cred = credentials.Certificate({
        "type": os.getenv("FIREBASE_TYPE"),
        "project_id": os.getenv("FIREBASE_PROJECT_ID"),
        "private_key_id": os.getenv("FIREBASE_PRIVATE_KEY_ID"),
        "private_key": os.getenv("FIREBASE_PRIVATE_KEY").replace('\\n', '\n'),
        "client_email": os.getenv("FIREBASE_CLIENT_EMAIL"),
        "client_id": os.getenv("FIREBASE_CLIENT_ID"),
        "auth_uri": os.getenv("FIREBASE_AUTH_URI"),
        "token_uri": os.getenv("FIREBASE_TOKEN_URI"),
        "auth_provider_x509_cert_url": os.getenv("FIREBASE_AUTH_PROVIDER_X509_CERT_URL"),
        "client_x509_cert_url": os.getenv("FIREBASE_CLIENT_X509_CERT_URL")
    })
    firebase_admin.initialize_app(cred)

db = firestore.client()

print("🔍 Scanning Firestore for corrupted assets...")

# Get all assets
assets_ref = db.collection('assets')
assets = assets_ref.stream()

deleted_count = 0
kept_count = 0
corrupted_assets = []

for asset_doc in assets:
    asset_data = asset_doc.to_dict()
    asset_id = asset_doc.id
    
    # Check if asset is corrupted
    is_corrupted = False
    reason = []
    
    # Check for chunked assets (from my failed implementation)
    if asset_data.get('_chunked'):
        is_corrupted = True
        reason.append("has _chunked flag")
    
    # Check for large asset note (stripped data)
    if asset_data.get('_largeAssetNote') or asset_data.get('_note'):
        is_corrupted = True
        reason.append("has stripped data markers")
    
    # Check for placeholder images
    images = asset_data.get('images', [])
    if images and any('placeholder' in str(img).lower() or 'large+asset' in str(img).lower() for img in images):
        is_corrupted = True
        reason.append("has placeholder images")
    
    # Check if missing required fields
    if not asset_data.get('name'):
        is_corrupted = True
        reason.append("missing name field")
    
    if is_corrupted:
        corrupted_assets.append({
            'id': asset_id,
            'name': asset_data.get('name', 'Unknown'),
            'reason': ', '.join(reason)
        })
        
        # Delete the corrupted asset
        print(f"🗑️  Deleting: {asset_data.get('name', 'Unknown')} ({asset_id}) - Reason: {', '.join(reason)}")
        
        # Delete subcollections first (if any)
        try:
            chunks_ref = assets_ref.document(asset_id).collection('image_chunks')
            chunks = chunks_ref.stream()
            for chunk in chunks:
                chunk.reference.delete()
        except:
            pass
        
        # Delete main document
        assets_ref.document(asset_id).delete()
        deleted_count += 1
    else:
        kept_count += 1

print(f"\n✅ Cleanup complete!")
print(f"   Deleted: {deleted_count} corrupted assets")
print(f"   Kept: {kept_count} valid assets")

if corrupted_assets:
    print(f"\n📋 Deleted assets:")
    for asset in corrupted_assets:
        print(f"   - {asset['name']} ({asset['reason']})")
