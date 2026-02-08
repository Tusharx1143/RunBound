import { initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, getReactNativePersistence } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Your Firebase configuration
// Replace with your actual Firebase config from Firebase Console
const firebaseConfig = {
  apiKey: "YOUR_API_KEY_HERE",
  authDomain: "runbound.firebaseapp.com",
  projectId: "runbound",
  storageBucket: "runbound.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Auth with AsyncStorage persistence for React Native
export const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage)
});

// Backend API URL (Update this after deploying to Cloud Run)
export const API_BASE_URL = __DEV__ 
  ? 'http://localhost:8080/api'  // Local development
  : 'https://runbound-api-xxxxx-uc.a.run.app/api'; // Production Cloud Run URL

export default app;
