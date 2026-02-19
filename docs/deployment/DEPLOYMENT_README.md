# Deployment Configuration Guide

## Required Environment Variables

### Backend Environment Variables

These MUST be set in your deployment environment:

```bash
# Firebase Configuration (REQUIRED)
FIREBASE_TYPE=service_account
FIREBASE_PROJECT_ID=timepavilion-1ee14
FIREBASE_PRIVATE_KEY_ID=your_private_key_id
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYour_Private_Key_Here\n-----END PRIVATE KEY-----\n"
FIREBASE_CLIENT_EMAIL=your_service_account@project.iam.gserviceaccount.com
FIREBASE_CLIENT_ID=your_client_id
FIREBASE_AUTH_URI=https://accounts.google.com/o/oauth2/auth
FIREBASE_TOKEN_URI=https://oauth2.googleapis.com/token
FIREBASE_AUTH_PROVIDER_CERT_URL=https://www.googleapis.com/oauth2/v1/certs
FIREBASE_CLIENT_CERT_URL=https://www.googleapis.com/robot/v1/metadata/x509/your_service_account%40project.iam.gserviceaccount.com

# Optional: MongoDB URL (if using MongoDB in addition to Firebase)
# MONGO_URL=mongodb+srv://username:password@cluster.mongodb.net/dbname?retryWrites=true&w=majority
```

### Frontend Environment Variables

These are typically set during build time:

```bash
# Backend API URL (REQUIRED)
REACT_APP_BACKEND_URL=https://your-backend-url.emergent.host

# Firebase Web Configuration (REQUIRED)
REACT_APP_FIREBASE_API_KEY=your_web_api_key
REACT_APP_FIREBASE_PROJECT_ID=timepavilion-1ee14
REACT_APP_FIREBASE_AUTH_DOMAIN=timepavilion-1ee14.firebaseapp.com
REACT_APP_FIREBASE_STORAGE_BUCKET=timepavilion-1ee14.firebasestorage.app
REACT_APP_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
REACT_APP_FIREBASE_APP_ID=your_app_id
```

## Security Notes

1. **NEVER commit `firebase-key.json` to git** - it's in .gitignore
2. **Always use environment variables** for sensitive credentials
3. **Private keys must be properly escaped** when setting as environment variables
4. **Rotate credentials regularly** for production deployments

## Database Configuration

This application uses **Firebase Firestore** as its primary database, not MongoDB.

- Firebase is configured via environment variables in production
- The `firebase-key.json` file is only for local development
- All production deployments load credentials from environment variables

## Deployment Checklist

- [ ] Set all required Firebase environment variables
- [ ] Set REACT_APP_BACKEND_URL to production backend URL
- [ ] Verify firebase-key.json is NOT in the deployment package
- [ ] Test Firebase connection with environment variables
- [ ] Configure CORS for production domain
- [ ] Set up Firebase Storage bucket permissions
- [ ] Test file upload functionality
- [ ] Verify real-time listeners work in production

## Troubleshooting

### Build Errors

If you encounter yarn registry 500 errors:
- The `.yarnrc` and `.npmrc` files add retry logic
- Network timeouts are increased to 5 minutes
- Retries are configured with backoff

### Firebase Connection Issues

If Firebase fails to connect:
1. Verify all FIREBASE_* environment variables are set
2. Check that FIREBASE_PRIVATE_KEY includes newline characters (\n)
3. Ensure the service account has proper permissions
4. Verify project ID matches your Firebase project

### Real-Time Sync Not Working

If real-time sync isn't working:
1. Check Firebase web API key (REACT_APP_FIREBASE_API_KEY)
2. Verify Firestore security rules allow reads/writes
3. Check browser console for Firebase errors
4. Ensure WebSocket connections aren't blocked
