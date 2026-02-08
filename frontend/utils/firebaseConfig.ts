import { initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, getReactNativePersistence } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Your Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBkKUFOUnl1VXKw73lWRhOHVA8wAPHqs-M",
  authDomain: "runbound-d88db.firebaseapp.com",
  projectId: "runbound-d88db",
  storageBucket: "runbound-d88db.firebasestorage.app",
  messagingSenderId: "25848271765",
  appId: "1:25848271765:web:d183476de05e65a17d5c9c"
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
