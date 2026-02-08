/**
 * RunBound API Client
 * Handles authenticated requests to the Firebase backend
 */

import { auth, API_BASE_URL } from './firebaseConfig';

export interface ApiResponse<T = any> {
  data?: T;
  error?: string;
}

/**
 * Make an authenticated API request
 */
export async function makeAuthenticatedRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  try {
    const user = auth.currentUser;
    
    if (!user) {
      throw new Error('Not authenticated');
    }
    
    // Get fresh ID token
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
      const errorData = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(errorData.detail || `API error: ${response.statusText}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error(`API request failed for ${endpoint}:`, error);
    throw error;
  }
}

/**
 * Make a public API request (no auth required)
 */
export async function makePublicRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        ...options.headers,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ detail: response.statusText }));
      throw new Error(errorData.detail || `API error: ${response.statusText}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error(`Public API request failed for ${endpoint}:`, error);
    throw error;
  }
}

// ─── API Endpoints ───

export const api = {
  // Health check
  health: () => makePublicRequest('/health'),
  
  // Auth
  register: async (username: string, email: string, password: string) => {
    const user = auth.currentUser;
    if (!user) throw new Error('Firebase auth failed');
    
    const token = await user.getIdToken();
    return makeAuthenticatedRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    });
  },
  
  getCurrentUser: () => makeAuthenticatedRequest('/auth/me'),
  
  // Runs
  submitRun: (points: Array<{ lat: number; lng: number; timestamp?: string }>) =>
    makeAuthenticatedRequest('/runs', {
      method: 'POST',
      body: JSON.stringify({ points }),
    }),
  
  getUserRuns: () => makeAuthenticatedRequest('/runs'),
  
  // Territories
  getAllTerritories: () => makePublicRequest('/territories'),
  
  getUserTerritories: () => makeAuthenticatedRequest('/territories/mine'),
  
  // Leaderboard
  getLeaderboard: () => makePublicRequest('/leaderboard'),
};

export default api;
