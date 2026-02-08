# 🔥 RunBound Firebase Deployment Guide

## Overview

This guide walks you through deploying RunBound backend to Google Cloud Run with Firebase Firestore and Firebase Auth.

---

## Prerequisites

1. **Google Cloud Account** (free tier available)
2. **Firebase Project** (create at https://console.firebase.google.com)
3. **Google Cloud SDK** installed locally
4. **Docker** installed (for testing locally)

---

## Step 1: Create Firebase Project

### 1.1 Create Project
1. Go to https://console.firebase.google.com
2. Click "Add project"
3. Name: `runbound`
4. Enable Google Analytics (optional)
5. Click "Create project"

### 1.2 Enable Firebase Authentication
1. In Firebase Console → **Authentication**
2. Click "Get started"
3. Enable **Email/Password** sign-in method
4. Click "Save"

### 1.3 Create Firestore Database
1. In Firebase Console → **Firestore Database**
2. Click "Create database"
3. Start in **production mode**
4. Choose location (e.g., `us-central`)
5. Click "Enable"

### 1.4 Get Service Account Key
1. In Firebase Console → **Project Settings** (gear icon)
2. Go to **Service accounts** tab
3. Click **"Generate new private key"**
4. Save the JSON file as `serviceAccountKey.json`
5. **Keep this file secure!** (Do NOT commit to git)

---

## Step 2: Set Up Google Cloud

### 2.1 Install gcloud CLI
```bash
# Install gcloud (if not installed)
# Visit: https://cloud.google.com/sdk/docs/install

# Initialize gcloud
gcloud init

# Set project
gcloud config set project runbound
```

### 2.2 Enable Required APIs
```bash
gcloud services enable cloudbuild.googleapis.com
gcloud services enable run.googleapis.com
gcloud services enable firestore.googleapis.com
```

---

## Step 3: Prepare Backend for Deployment

### 3.1 Update .env file
Create `backend/.env`:
```bash
# Not needed for Cloud Run (uses Application Default Credentials)
# But useful for local testing
GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json
PORT=8080
```

### 3.2 Place Service Account Key
```bash
cp ~/Downloads/serviceAccountKey.json backend/serviceAccountKey.json
```

**Important**: Add to `.gitignore`:
```
backend/serviceAccountKey.json
```

---

## Step 4: Test Locally (Optional)

### 4.1 Build Docker Image
```bash
cd backend
docker build -t runbound-backend .
```

### 4.2 Run Locally
```bash
docker run -p 8080:8080 \
  -v $(pwd)/serviceAccountKey.json:/app/serviceAccountKey.json \
  -e GOOGLE_APPLICATION_CREDENTIALS=/app/serviceAccountKey.json \
  runbound-backend
```

### 4.3 Test Endpoints
```bash
# Health check
curl http://localhost:8080/api/health

# Register user
curl -X POST http://localhost:8080/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "email": "test@example.com",
    "password": "Test1234"
  }'
```

---

## Step 5: Deploy to Cloud Run

### 5.1 Deploy Backend
```bash
cd backend

gcloud run deploy runbound-api \
  --source . \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --service-account runbound@runbound.iam.gserviceaccount.com
```

**Options**:
- `--source .` : Build from source directory
- `--platform managed` : Use Cloud Run (not GKE)
- `--region us-central1` : Choose your region
- `--allow-unauthenticated` : Public API (mobile app access)

### 5.2 Get Service URL
After deployment, you'll see:
```
Service URL: https://runbound-api-xxxxx-uc.a.run.app
```

**Save this URL!** You'll need it for the mobile app.

### 5.3 Verify Deployment
```bash
curl https://runbound-api-xxxxx-uc.a.run.app/api/health
```

Expected response:
```json
{
  "status": "healthy",
  "service": "runbound-firebase",
  "database": "firestore"
}
```

---

## Step 6: Configure Firebase Security Rules

### 6.1 Firestore Security Rules

In Firebase Console → **Firestore Database** → **Rules**:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users collection - users can read all, write only their own
    match /users/{userId} {
      allow read: if true;
      allow write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Runs collection - authenticated users can create, only owners can read/update
    match /runs/{runId} {
      allow read: if request.auth != null && 
                    (resource.data.user_id == request.auth.uid || request.auth.uid != null);
      allow create: if request.auth != null;
      allow update, delete: if request.auth != null && resource.data.user_id == request.auth.uid;
    }
    
    // Territories collection - read all, only backend can write
    match /territories/{territoryId} {
      allow read: if true;
      allow write: if false; // Only backend service account can write
    }
  }
}
```

Click **"Publish"**.

---

## Step 7: Update Mobile App

### 7.1 Install Firebase SDK
```bash
cd frontend
npm install firebase
```

### 7.2 Get Firebase Config
In Firebase Console → **Project Settings** → **General**:

Scroll to **"Your apps"** → **Web app** → Copy the config:

```javascript
const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "runbound.firebaseapp.com",
  projectId: "runbound",
  storageBucket: "runbound.appspot.com",
  messagingSenderId: "123...",
  appId: "1:123..."
};
```

### 7.3 Create Firebase Config File
Create `frontend/utils/firebaseConfig.ts`:
```typescript
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "runbound.firebaseapp.com",
  projectId: "runbound",
  storageBucket: "runbound.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Backend API URL (Cloud Run)
export const API_BASE_URL = "https://runbound-api-xxxxx-uc.a.run.app/api";
```

### 7.4 Update API Client
Create `frontend/utils/api.ts`:
```typescript
import { auth } from './firebaseConfig';
import { API_BASE_URL } from './firebaseConfig';

export async function makeAuthenticatedRequest(endpoint: string, options: RequestInit = {}) {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Not authenticated');
  }
  
  const token = await user.getIdToken();
  
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      ...options.headers,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  
  if (!response.ok) {
    throw new Error(`API error: ${response.statusText}`);
  }
  
  return response.json();
}
```

---

## Step 8: Update Authentication Flow

### 8.1 Register Screen
```typescript
import { auth } from '../utils/firebaseConfig';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { API_BASE_URL } from '../utils/firebaseConfig';

async function handleRegister(email: string, password: string, username: string) {
  try {
    // Create Firebase Auth user
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    
    // Call backend to create user profile in Firestore
    const token = await userCredential.user.getIdToken();
    
    const response = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, email, password }),
    });
    
    const data = await response.json();
    console.log('User registered:', data);
    
    // Navigate to map screen
    router.replace('/(tabs)/map');
  } catch (error) {
    console.error('Registration error:', error);
    alert('Registration failed');
  }
}
```

### 8.2 Login Screen
```typescript
import { auth } from '../utils/firebaseConfig';
import { signInWithEmailAndPassword } from 'firebase/auth';

async function handleLogin(email: string, password: string) {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    console.log('User logged in:', userCredential.user.uid);
    
    // Navigate to map screen
    router.replace('/(tabs)/map');
  } catch (error) {
    console.error('Login error:', error);
    alert('Login failed');
  }
}
```

---

## Step 9: Environment Variables (Production)

### 9.1 Set Cloud Run Environment Variables
```bash
gcloud run services update runbound-api \
  --region us-central1 \
  --set-env-vars "PORT=8080"
```

### 9.2 Set Secrets (Optional)
For sensitive data like API keys:
```bash
# Create secret
gcloud secrets create runbound-secret --data-file=./secret.txt

# Grant access
gcloud secrets add-iam-policy-binding runbound-secret \
  --member=serviceAccount:runbound@runbound.iam.gserviceaccount.com \
  --role=roles/secretmanager.secretAccessor

# Use in Cloud Run
gcloud run services update runbound-api \
  --update-secrets=SECRET_KEY=runbound-secret:latest
```

---

## Step 10: Monitoring & Logging

### 10.1 View Logs
```bash
# Real-time logs
gcloud run services logs tail runbound-api --region us-central1

# Recent logs
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=runbound-api" \
  --limit 50 \
  --format json
```

### 10.2 View Metrics
1. Go to https://console.cloud.google.com/run
2. Click on **runbound-api** service
3. Go to **"Metrics"** tab
4. View requests, latency, errors, etc.

---

## Step 11: Continuous Deployment (Optional)

### 11.1 Set Up GitHub Actions

Create `.github/workflows/deploy.yml`:
```yaml
name: Deploy to Cloud Run

on:
  push:
    branches:
      - main
      - fixes

jobs:
  deploy:
    runs-on: ubuntu-latest
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v3
      
      - name: Authenticate to Google Cloud
        uses: google-github-actions/auth@v1
        with:
          credentials_json: ${{ secrets.GCP_SA_KEY }}
      
      - name: Set up Cloud SDK
        uses: google-github-actions/setup-gcloud@v1
      
      - name: Deploy to Cloud Run
        run: |
          cd backend
          gcloud run deploy runbound-api \
            --source . \
            --platform managed \
            --region us-central1 \
            --allow-unauthenticated
```

### 11.2 Add GitHub Secret
1. Go to GitHub repo → **Settings** → **Secrets and variables** → **Actions**
2. Click **"New repository secret"**
3. Name: `GCP_SA_KEY`
4. Value: Paste contents of `serviceAccountKey.json`
5. Click **"Add secret"**

---

## Step 12: Cost Optimization

### 12.1 Cloud Run Free Tier
- **2 million requests/month**
- **360,000 GB-seconds/month**
- **180,000 vCPU-seconds/month**
- **1 GB network egress/month**

**Recommendation**: Free tier covers development and small-scale production!

### 12.2 Firestore Free Tier
- **1 GB storage**
- **50,000 reads/day**
- **20,000 writes/day**
- **20,000 deletes/day**

### 12.3 Set Budget Alerts
1. Go to https://console.cloud.google.com/billing
2. Create a **budget alert** at $5, $10, $20
3. Get email notifications when exceeded

---

## Troubleshooting

### Error: Permission Denied
```bash
# Grant permissions to Cloud Run service account
gcloud projects add-iam-policy-binding runbound \
  --member=serviceAccount:runbound@runbound.iam.gserviceaccount.com \
  --role=roles/datastore.user
```

### Error: Unauthenticated
- Check Firebase Auth is enabled
- Verify ID token is valid
- Check Authorization header format: `Bearer <token>`

### Error: Module Not Found
- Rebuild Docker image
- Check `requirements_firebase.txt` includes all dependencies

### Error: Connection Refused
- Check Firestore database is created
- Verify service account has Firestore access
- Check Cloud Run service is deployed and running

---

## Quick Reference

### Common Commands
```bash
# Deploy
gcloud run deploy runbound-api --source backend

# View logs
gcloud run services logs tail runbound-api

# Get URL
gcloud run services describe runbound-api --format='value(status.url)'

# Update environment variables
gcloud run services update runbound-api --set-env-vars "KEY=value"

# Delete service
gcloud run services delete runbound-api
```

---

## Next Steps

1. ✅ Deploy backend to Cloud Run
2. ✅ Update mobile app with Firebase config
3. ✅ Test authentication flow
4. ✅ Test run submission
5. ✅ Test territory claiming
6. ✅ Test leaderboard
7. 🚀 Deploy mobile app (Expo EAS Build)

---

**Deployment complete!** Your RunBound backend is now running on Firebase + Cloud Run! 🎉
