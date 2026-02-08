# 🚀 Deploy RunBound Backend to Cloud Run - Quick Guide

Your Firebase project: **runbound-d88db** ✅  
Your Firebase config: **Updated in frontend!** ✅

---

## 📁 Step 1: Place Service Account Key

You downloaded: `runbound-d88db-firebase-adminsdk-xxxxx.json`

**Place it in the backend folder**:
```bash
# From your Downloads folder, copy to backend/
cp ~/Downloads/runbound-d88db-firebase-adminsdk-*.json backend/serviceAccountKey.json
```

**Important**: Make sure `.gitignore` has this:
```
backend/serviceAccountKey.json
```
(Already configured! ✅)

---

## 🐳 Step 2: Test Backend Locally (Optional but Recommended)

### Install Docker Desktop
If not installed: https://www.docker.com/products/docker-desktop

### Build and Run
```bash
cd backend

# Build Docker image
docker build -t runbound-backend -f Dockerfile .

# Run locally
docker run -p 8080:8080 \
  -v $(pwd)/serviceAccountKey.json:/app/serviceAccountKey.json \
  -e GOOGLE_APPLICATION_CREDENTIALS=/app/serviceAccountKey.json \
  runbound-backend
```

### Test It
Open another terminal:
```bash
# Health check
curl http://localhost:8080/api/health

# Should see:
# {"status":"healthy","service":"runbound-firebase","database":"firestore"}
```

**If this works, you're ready to deploy!** ✅

---

## ☁️ Step 3: Deploy to Google Cloud Run

### Install Google Cloud SDK
If not installed: https://cloud.google.com/sdk/docs/install

**OR use Cloud Shell** (easier!):
1. Go to: https://console.cloud.google.com
2. Click the **"Activate Cloud Shell"** button (>_ icon, top right)
3. You'll get a terminal in the browser!

### Login and Set Project
```bash
# Login (skip if using Cloud Shell)
gcloud auth login

# Set project
gcloud config set project runbound-d88db

# Enable required APIs
gcloud services enable cloudbuild.googleapis.com
gcloud services enable run.googleapis.com
```

### Upload Service Account Key to Cloud Shell (if using Cloud Shell)
1. In Cloud Shell, click the **3 dots menu** → **Upload**
2. Select your `serviceAccountKey.json`
3. It'll be in your Cloud Shell home directory

### Clone Your Repo
```bash
# In Cloud Shell or local terminal
git clone https://github.com/Tusharx1143/RunBound.git
cd RunBound
git checkout fixes
cd backend
```

### Copy Service Account Key
```bash
# If using Cloud Shell (key is in home ~/)
cp ~/serviceAccountKey.json ./serviceAccountKey.json

# If local, ensure key is in backend/ directory
ls -la serviceAccountKey.json  # Should show the file
```

### Deploy to Cloud Run!
```bash
# This command builds and deploys everything
gcloud run deploy runbound-api \
  --source . \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 512Mi \
  --cpu 1 \
  --timeout 60s \
  --max-instances 10 \
  --set-env-vars GOOGLE_APPLICATION_CREDENTIALS=/app/serviceAccountKey.json
```

**What happens**:
- ⏳ Builds Docker image from Dockerfile
- ⏳ Pushes to Google Container Registry
- ⏳ Deploys to Cloud Run
- ✅ Gives you a public URL!

**Wait time**: ~3-5 minutes

### Get Your API URL
After deployment completes, you'll see:
```
Service URL: https://runbound-api-xxxxx-uc.a.run.app
```

**Copy this URL!** You'll need it for the mobile app.

---

## ✅ Step 4: Test Deployed Backend

```bash
# Replace with your actual Cloud Run URL
export API_URL="https://runbound-api-xxxxx-uc.a.run.app"

# Health check
curl $API_URL/api/health

# Should return:
# {"status":"healthy","service":"runbound-firebase","database":"firestore"}
```

**If this works, your backend is LIVE!** 🎉

---

## 📱 Step 5: Update Mobile App with Cloud Run URL

Edit `frontend/utils/firebaseConfig.ts`:

**Change this line**:
```typescript
export const API_BASE_URL = __DEV__ 
  ? 'http://localhost:8080/api'
  : 'https://runbound-api-xxxxx-uc.a.run.app/api'; // ← Update this!
```

**To your actual Cloud Run URL**:
```typescript
export const API_BASE_URL = __DEV__ 
  ? 'http://localhost:8080/api'
  : 'https://runbound-api-YOUR-HASH-uc.a.run.app/api';
```

---

## 🧪 Step 6: Test End-to-End

### Test Registration
```bash
curl -X POST $API_URL/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "email": "test@example.com",
    "password": "Test1234"
  }'
```

**Note**: This will create a Firebase Auth user first. If you get an error about "Email already registered", that's actually good - it means Firebase Auth is working!

### Run Mobile App
```bash
cd frontend

# Install dependencies
npm install

# Start Expo
npx expo start
```

**Then**:
1. Scan QR code with Expo Go
2. Try to register a new user
3. If registration works → You're LIVE! 🚀

---

## 🔐 Step 7: Set Firestore Security Rules

Go to: https://console.firebase.google.com/u/1/project/runbound-d88db/firestore/rules

**Replace with these rules**:
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users - anyone can read, only owners can write
    match /users/{userId} {
      allow read: if true;
      allow write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Runs - authenticated users can create, only backend/owner can update
    match /runs/{runId} {
      allow read: if request.auth != null;
      allow create: if request.auth != null;
      allow update, delete: if false; // Only backend via service account
    }
    
    // Territories - everyone can read, only backend can write
    match /territories/{territoryId} {
      allow read: if true;
      allow write: if false; // Only backend service account
    }
  }
}
```

Click **"Publish"**.

**Why**: This ensures only your backend (via service account) can manipulate territories, preventing cheating!

---

## 🎯 Troubleshooting

### Error: "Permission denied"
```bash
# Grant Firestore access to Cloud Run service account
gcloud projects add-iam-policy-binding runbound-d88db \
  --member="serviceAccount:runbound-d88db@appspot.gserviceaccount.com" \
  --role="roles/datastore.user"
```

### Error: "Module not found"
- Rebuild Docker image: `docker build --no-cache -t runbound-backend .`
- Check `requirements_firebase.txt` is in backend/

### Error: "Unauthenticated"
- Check Firebase Auth is enabled (Email/Password)
- Check you're sending correct Authorization header

### Error: Cloud Run URL returns 404
- Check deployment succeeded: `gcloud run services list`
- Check logs: `gcloud run services logs read runbound-api`

---

## 📊 Monitoring & Logs

### View Logs
```bash
# Real-time logs
gcloud run services logs tail runbound-api --region us-central1

# Last 50 entries
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=runbound-api" \
  --limit 50
```

### View Metrics
1. Go to: https://console.cloud.google.com/run?project=runbound-d88db
2. Click **"runbound-api"**
3. Go to **"Metrics"** tab
4. See requests, latency, errors, etc.

---

## 💰 Cost Estimate

**Free Tier**:
- Cloud Run: 2M requests/month
- Firestore: 50K reads/day, 20K writes/day
- **Estimated cost for MVP**: $0/month! ✅

**If you exceed free tier**:
- Cloud Run: ~$0.40 per 1M requests
- Firestore: ~$0.18 per 100K reads

**Budget alert**: Set up at $5 to be safe!

---

## ✅ Deployment Checklist

- [ ] Service account key placed in `backend/serviceAccountKey.json`
- [ ] Docker image built and tested locally (optional)
- [ ] Google Cloud SDK installed and authenticated
- [ ] Project set to `runbound-d88db`
- [ ] APIs enabled (Cloud Build, Cloud Run)
- [ ] Backend deployed to Cloud Run
- [ ] Cloud Run URL obtained
- [ ] Mobile app updated with Cloud Run URL
- [ ] Firestore security rules published
- [ ] End-to-end test (register user → track run)

---

## 🎉 You're Done!

Once deployed, your architecture is:

```
Expo App (Mobile)
    ↓ Firebase Auth
Firebase Authentication
    ↓ ID Token
Cloud Run (runbound-api)
    ↓ Service Account
Firestore Database
```

**Your backend is now**:
- ✅ Live on the internet
- ✅ Auto-scaling
- ✅ Highly available
- ✅ Secure (Firebase Auth + Service Account)
- ✅ Free tier (for now!)

**Next**: Test with your phone! 📱🎉

Need help? Just ask! 🚀
