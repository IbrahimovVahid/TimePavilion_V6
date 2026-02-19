# Firebase Setup Instructions

## For Production Deployment

### Environment Variables Required

Set these environment variables in your deployment platform (Emergent, Heroku, etc.):

```bash
FIREBASE_TYPE=service_account
FIREBASE_PROJECT_ID=timepavilion-1ee14
FIREBASE_PRIVATE_KEY_ID=<your_key_id_from_firebase_console>
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n<your_private_key_here>\n-----END PRIVATE KEY-----\n"
FIREBASE_CLIENT_EMAIL=<service_account_email>@timepavilion-1ee14.iam.gserviceaccount.com
FIREBASE_CLIENT_ID=<your_client_id>
FIREBASE_AUTH_URI=https://accounts.google.com/o/oauth2/auth
FIREBASE_TOKEN_URI=https://oauth2.googleapis.com/token
FIREBASE_AUTH_PROVIDER_CERT_URL=https://www.googleapis.com/oauth2/v1/certs
FIREBASE_CLIENT_CERT_URL=https://www.googleapis.com/robot/v1/metadata/x509/<service_account_email>%40timepavilion-1ee14.iam.gserviceaccount.com
```

### Getting Firebase Credentials

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project: `timepavilion-1ee14`
3. Go to Project Settings (gear icon) → Service Accounts
4. Click "Generate New Private Key"
5. Download the JSON file
6. Extract values from the JSON file to set as environment variables

**IMPORTANT**: Never commit the JSON file to git!

### Setting FIREBASE_PRIVATE_KEY

The private key contains newline characters. When setting as an environment variable:

**Option 1: Escape newlines**
```bash
export FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBg...\n-----END PRIVATE KEY-----\n"
```

**Option 2: Use actual newlines (in .env file)**
```bash
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBg...
-----END PRIVATE KEY-----
"
```

The backend code automatically handles both formats.

## For Local Development

### Option 1: Environment Variables (Recommended)

1. Copy `.env.example` to `.env`
2. Fill in your Firebase credentials as environment variables
3. The backend will use these credentials

### Option 2: JSON File (Quick Setup)

1. Download your Firebase service account JSON from Firebase Console
2. Save it as `backend/firebase-key.json`
3. Make sure it's in `.gitignore`
4. The backend will automatically detect and use it

**Note**: The JSON file method is ONLY for local development. Production MUST use environment variables.

## Verification

After setting up credentials, the backend will print on startup:

- ✅ `Firebase initialized with environment variables (secure mode)` - Good for production
- ⚠️ `Firebase initialized with JSON file (development mode)` - Only use locally

## Security Checklist

- [ ] firebase-key.json is in .gitignore
- [ ] firebase-key.json is NOT committed to git
- [ ] Production uses environment variables
- [ ] Service account has minimum required permissions
- [ ] Private key is properly escaped in environment variables
- [ ] Credentials are rotated regularly

## Firestore Database Rules

Ensure your Firestore rules allow the service account to read/write:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Allow service account full access
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

## Firebase Storage Rules

For file uploads to work:

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /work-files/{allPaths=**} {
      allow read: if true;  // Public read
      allow write: if request.auth != null;  // Authenticated write
    }
  }
}
```

## Troubleshooting

### Error: "Could not load credentials"
- Check that all FIREBASE_* environment variables are set
- Verify FIREBASE_PRIVATE_KEY includes the full key with BEGIN/END markers
- Ensure newlines are properly escaped

### Error: "Permission denied"
- Check Firestore security rules
- Verify service account has necessary IAM roles
- Ensure the service account email matches FIREBASE_CLIENT_EMAIL

### Error: "Storage bucket not found"
- Verify FIREBASE_PROJECT_ID is correct
- Check that Firebase Storage is enabled in Firebase Console
- Ensure the storage bucket exists

## Production Deployment Checklist

- [ ] Remove firebase-key.json from deployment package
- [ ] Set all FIREBASE_* environment variables in deployment platform
- [ ] Test Firebase connection in staging environment
- [ ] Verify file uploads work in production
- [ ] Check real-time Firestore listeners function correctly
- [ ] Monitor Firebase usage and quotas
