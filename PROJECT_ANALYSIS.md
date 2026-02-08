# 🏃 RunBound - Project Analysis

**Analyzed**: 2026-02-08  
**Repository**: https://github.com/Tusharx1143/RunBound  
**Status**: Active Development

---

## 📊 Project Overview

### What is RunBound?

**RunBound** is a territory-based running game where users run/walk in the real world to claim territory on a shared map. It's similar to INTVL/RunRealm but with a **tactical dark theme** and unique territory mechanics.

**Tagline**: *"Run the streets. Claim the ground. Dominate the map."*

---

## 🎯 Core Concept

### Territory Mechanics (Unique!)

**Different from RunRealm/INTVL**:
- **Newer runs OVERWRITE older territories** (instead of overlapping)
- Territory overlap = **subtraction operation** (newer run "eats" old territory)
- **No two territories overlap** in the final state
- More aggressive, competitive gameplay

**How It Works**:
1. User runs a route (GPS tracked)
2. Route gets 15m buffer → becomes a polygon
3. System finds ALL intersecting existing territories
4. **Subtracts** new polygon from each old territory
5. Old territories get reduced/deleted
6. New territory gets stored
7. Result: Clean, non-overlapping territories

**Example**:
```
Old Territory A: 1000 m²
New Run overlaps 600 m² of Territory A

Result:
- Territory A: 400 m² (reduced)
- New Territory: Own 600 m² (claimed from A)
```

---

## 🛠️ Tech Stack

### Backend
- **Framework**: FastAPI (Python)
- **Database**: MongoDB (NoSQL)
- **Geospatial**: Shapely (geometry operations)
- **Auth**: JWT (email + password)

### Frontend
- **Framework**: Expo (React Native)
- **Language**: TypeScript
- **Maps**: Leaflet in WebView (OpenStreetMap)
- **Map Tiles**: CartoDB Dark (tactical theme)
- **Location**: expo-location
- **Navigation**: Expo Router (file-based)

### Infrastructure
- **Testing**: Automated testing agent (sub-agent architecture)
- **Protocol**: Structured testing workflow with test_result.md

---

## 📁 Project Structure

```
RunBound/
├── backend/
│   ├── server.py              # FastAPI server
│   ├── requirements.txt       # Python dependencies
│   └── tests/                 # Backend tests
│
├── frontend/
│   ├── app/                   # Expo Router pages
│   │   ├── index.tsx         # Auth screen
│   │   └── (tabs)/           # Tab navigation
│   │       ├── map.tsx       # Main map screen
│   │       ├── leaderboard.tsx
│   │       └── profile.tsx
│   ├── assets/               # Images, fonts
│   ├── utils/                # Helper functions
│   ├── app.json              # Expo config
│   ├── package.json          # Dependencies
│   └── tsconfig.json         # TypeScript config
│
├── design_guidelines.json    # Design system (IMPORTANT!)
├── memory/
│   └── PRD.md                # Product Requirements
├── test_reports/             # Test iteration logs
├── test_result.md            # Testing protocol & state
└── README.md
```

---

## 🎨 Design Philosophy

### Theme: **Tactical Dark Mode**

**Mood**: Military GPS / Tactical Ops / Night Runner

**Core Principles**:
1. **Correctness > Aesthetics**
2. **Data over Decoration**
3. **High Contrast for Outdoor Visibility**
4. **Minimalist HUD**

### Color Palette

**Base Colors**:
- Background: `#09090b` (Almost black)
- Surface: `#18181b` (Dark gray)
- Text Primary: `#f4f4f5` (Off-white)
- Text Secondary: `#a1a1aa` (Medium gray)

**Gameplay Colors**:
- Own Territory Fill: `rgba(0, 122, 255, 0.2)` (Blue, 20% opacity)
- Own Territory Stroke: `#007AFF` (Bright blue)
- Enemy Territory Fill: `rgba(113, 113, 122, 0.15)` (Gray, 15% opacity)
- Enemy Territory Stroke: `#71717a` (Medium gray)
- Active Path: `#FF3B30` (Red)
- GPS Accuracy: `rgba(52, 199, 89, 0.1)` (Green, 10% opacity)

**Action Colors**:
- Primary: `#007AFF` (iOS Blue)
- Destructive: `#FF3B30` (Red)
- Success: `#34C759` (Green)
- Warning: `#FFCC00` (Yellow)

---

## 🚀 Core Features

### 1. Authentication ✅
- JWT-based email + password
- Register, login, get user profile
- Dark-themed forms

### 2. GPS Run Tracking 🏃
- **Real GPS**: expo-location
- **Simulation Mode**: Predefined paths OR draw on map
- Start/stop controls
- Live path rendering

### 3. Territory Creation 🗺️
- GPS points → LineString → buffer(15m) → Polygon
- Store in MongoDB with GeoJSON
- Calculate area in m²

### 4. Territory Overlap Logic (UNIQUE) ⚔️
- Find intersecting territories
- **Subtract** new polygon from old territories
- Update/delete reduced territories
- Store new territory
- **Result**: No overlaps in final state

### 5. Interactive Map 🌍
- Leaflet in WebView
- OpenStreetMap (CartoDB dark tiles)
- Show all territories (color-coded by owner)
- Live GPS path during run
- Pan, zoom, layers

### 6. Leaderboard 🏆
- Ranked by total territory area (m²)
- FlatList with user cards
- Dark-themed design

### 7. Profile 👤
- User stats (total runs, territory area)
- Run history
- Logout

---

## 📡 API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| **POST** | `/api/auth/register` | No | Register new user |
| **POST** | `/api/auth/login` | No | Login user (returns JWT) |
| **GET** | `/api/auth/me` | Yes | Get current user |
| **POST** | `/api/runs` | Yes | Submit run, create territory |
| **GET** | `/api/runs` | Yes | User's run history |
| **GET** | `/api/territories` | No | All territories (public) |
| **GET** | `/api/territories/mine` | Yes | User's territories |
| **GET** | `/api/leaderboard` | No | Ranked leaderboard |
| **GET** | `/api/health` | No | Health check |

---

## 💾 Data Models

### Users
```json
{
  "id": "ObjectId",
  "email": "user@example.com",
  "username": "runner123",
  "password_hash": "bcrypt_hash",
  "created_at": "2026-02-08T10:00:00Z"
}
```

### Runs
```json
{
  "id": "ObjectId",
  "user_id": "ObjectId",
  "points": [
    {"lat": 37.7749, "lng": -122.4194, "timestamp": "..."},
    ...
  ],
  "started_at": "2026-02-08T10:00:00Z",
  "ended_at": "2026-02-08T10:30:00Z",
  "territory_id": "ObjectId",
  "area_sqm": 25000
}
```

### Territories
```json
{
  "id": "ObjectId",
  "user_id": "ObjectId",
  "username": "runner123",
  "geometry": {
    "type": "Polygon",
    "coordinates": [[[lng, lat], ...]]
  },
  "area_sqm": 25000,
  "run_id": "ObjectId",
  "created_at": "2026-02-08T10:30:00Z"
}
```

---

## 🧪 Testing Architecture

### Unique Testing System

RunBound has a **structured testing protocol** with a sub-agent architecture:

**Components**:
1. **Main Agent**: Builds features
2. **Testing Agent**: Tests features (sub-agent)
3. **test_result.md**: Communication file between agents

**Protocol**:
1. Main agent implements feature
2. Main agent updates `test_result.md` with task status
3. Main agent calls testing sub-agent
4. Testing sub-agent reads `test_result.md`
5. Testing sub-agent runs tests
6. Testing sub-agent updates `test_result.md` with results
7. Main agent reads results, fixes issues if needed

**Benefits**:
- Automated testing workflow
- Clear communication between agents
- Track stuck tasks (high fix count)
- Priority-based testing
- History tracking

---

## 🎮 Gameplay Flow

### User Journey

1. **Register/Login**
   - Dark-themed auth screen
   - Email + password
   - JWT token stored

2. **Map Screen**
   - See all territories (own: blue, others: gray)
   - See leaderboard rank
   - Tap "Start Run"

3. **Running**
   - GPS tracking starts
   - Live path drawn in red
   - Real-time distance/time display
   - Optional: Use simulation mode (preset paths or draw)

4. **Stop Run**
   - Submit GPS points to backend
   - Backend creates 15m buffer polygon
   - Backend finds overlapping territories
   - Backend subtracts new polygon from old territories
   - Old territories shrink/delete
   - New territory stored

5. **Results**
   - See territory claimed (m²)
   - See territories "conquered" from others
   - Leaderboard updates

6. **Leaderboard**
   - View global rankings
   - See own rank + area
   - Competitive motivation

7. **Profile**
   - View total stats
   - View run history
   - Logout

---

## 🔥 Unique Selling Points

### vs RunRealm/INTVL

| Feature | RunRealm/INTVL | RunBound |
|---------|---------------|----------|
| Territory Overlap | **Coexist** (conflicts tracked) | **Overwrite** (newer wins) |
| Territory Logic | Overlaps allowed | **No overlaps** (clean state) |
| Gameplay Feel | Defensive (protect yours) | **Aggressive** (steal from others) |
| Theme | Bright, competitive | **Dark, tactical** |
| Map Style | Google Maps (bright) | **OpenStreetMap dark** |
| Visual Style | Modern app | **Military/tactical HUD** |
| Backend | Node.js + PostgreSQL | **Python + MongoDB** |
| Testing | Manual | **Automated sub-agent** |

### Why RunBound is Different

1. **Aggressive Territory Conquest**: You literally "eat" other territories, not just overlap
2. **Tactical Dark Theme**: Military-grade UI, not another bright fitness app
3. **Clean Territory State**: No messy overlaps, clear ownership
4. **Simulation Mode**: Test gameplay without actually running
5. **Automated Testing**: Sub-agent architecture for quality assurance

---

## 📈 Current Status

### Implemented Features ✅

Based on the project structure, these appear implemented:
- ✅ Backend API (FastAPI + MongoDB)
- ✅ Authentication (JWT)
- ✅ Frontend structure (Expo + TypeScript)
- ✅ Screens (Auth, Map, Leaderboard, Profile)
- ✅ Design system (complete guidelines)
- ✅ Testing protocol (test_result.md)

### Likely TODO 🚧

- ⏳ GPS tracking integration (expo-location)
- ⏳ Leaflet map rendering in WebView
- ⏳ Territory subtraction logic (Shapely)
- ⏳ Real-time map updates
- ⏳ Run submission flow
- ⏳ Leaderboard data fetching
- ⏳ Profile page completion
- ⏳ Backend deployment
- ⏳ Frontend deployment (Expo)

---

## 🎯 Next Steps (Recommendations)

### High Priority

1. **Test Backend Locally**
   - Run `server.py`
   - Test auth endpoints with curl
   - Test territory subtraction logic with sample data

2. **Test Frontend Locally**
   - Run `npx expo start`
   - Test navigation between screens
   - Verify dark theme rendering

3. **Integrate GPS Tracking**
   - Add expo-location
   - Implement start/stop run logic
   - Test GPS point collection

4. **Implement Map Rendering**
   - Add Leaflet WebView
   - Load CartoDB dark tiles
   - Render territories from API

5. **Test Territory Subtraction**
   - Create test cases (overlapping polygons)
   - Verify Shapely operations
   - Confirm clean state (no overlaps)

### Medium Priority

6. **Polish UI**
   - Follow design_guidelines.json strictly
   - Add micro-animations
   - High contrast for outdoor use

7. **Add Simulation Mode**
   - Preset paths (for testing)
   - Draw-on-map functionality
   - Toggle simulation banner

8. **Leaderboard Integration**
   - Fetch from API
   - Real-time updates
   - User rank highlighting

### Low Priority

9. **Deploy Backend**
   - Railway, Render, or Heroku
   - MongoDB Atlas (free tier)
   - Set environment variables

10. **Deploy Frontend**
    - Expo EAS Build
    - Create APK/IPA
    - TestFlight/Google Play (optional)

---

## 🐛 Potential Issues to Watch

### Technical Challenges

1. **Territory Subtraction Performance**
   - Shapely operations can be slow with complex polygons
   - Solution: Simplify polygons, index MongoDB geometries

2. **Map Performance**
   - Rendering 1000+ territories = slow
   - Solution: Cluster territories, viewport-based loading

3. **GPS Accuracy**
   - Indoor/urban canyon issues
   - Solution: Filter bad points, Kalman smoothing

4. **Real-time Updates**
   - Map needs to refresh when new territories created
   - Solution: WebSocket or polling

5. **Leaflet in WebView**
   - Communication between React Native and WebView
   - Solution: postMessage API

### Gameplay Concerns

1. **Territory Loss Frustration**
   - Users might get frustrated losing territory
   - Solution: Notifications, "reconquer" mechanic, grace period

2. **Dominant Players**
   - Early users might monopolize areas
   - Solution: Territory decay, max territory limit, resets

3. **GPS Spoofing**
   - Users might fake their location
   - Solution: Speed validation, accuracy checks, manual review

---

## 💡 Innovative Features to Add (Future)

### Phase 2

1. **Territory Defense**
   - Get notified when someone runs through your territory
   - "Counter-run" to defend within X hours

2. **Territory Decay**
   - Territories shrink 10% per week if not defended
   - Keeps map dynamic

3. **Power-Ups**
   - Double buffer (30m instead of 15m)
   - Shield (protect territory for 24h)
   - Boost (run speed multiplier)

4. **Alliances**
   - Team up with friends
   - Shared territory pools
   - Team leaderboards

5. **Territory Types**
   - Residential (easy to claim)
   - Downtown (high value, harder to hold)
   - Parks (neutral zones, competitions)

### Phase 3

6. **AR Mode**
   - See territories in AR
   - Ghost runners (show where others ran)

7. **NFT Territories**
   - Mint special territories as NFTs
   - Trade on marketplace

8. **Competitions**
   - Weekly "King of the Hill" (most territory)
   - Monthly "Conqueror" (most stolen from others)

9. **Social Features**
   - In-app chat
   - Challenge friends
   - Share territory screenshots

---

## 📚 Key Files to Review

### Must-Read
1. **memory/PRD.md** - Product requirements
2. **design_guidelines.json** - Complete design system
3. **test_result.md** - Testing protocol
4. **backend/server.py** - API implementation
5. **frontend/app/index.tsx** - Auth screen
6. **frontend/app/(tabs)/map.tsx** - Main game screen

### Important
- **backend/requirements.txt** - Python dependencies
- **frontend/package.json** - JavaScript dependencies
- **frontend/app.json** - Expo configuration

---

## 🎨 Design Guidelines Summary

### DO:
- ✅ Use dark colors (#09090b, #18181b)
- ✅ High contrast text (white on dark)
- ✅ Minimalist HUD
- ✅ StyleSheet.create for styles
- ✅ SafeAreaView for layout
- ✅ Explicit colors (no defaults)
- ✅ Micro-animations on interactions

### DON'T:
- ❌ Use Tailwind classes (NativeWind not installed)
- ❌ Use gradients (looks cheap on dark)
- ❌ Generic centered layouts
- ❌ Cramped spacing (use 2-3x more)
- ❌ Universal transitions (breaks transforms)

---

## 🚀 Quick Start Commands

### Backend
```bash
cd backend
pip install -r requirements.txt
python server.py
# Backend runs on http://localhost:8000
```

### Frontend
```bash
cd frontend
npm install
npx expo start
# Scan QR code with Expo Go app
```

### Testing
```bash
# Backend tests
cd backend/tests
pytest

# Check test results
cat ../test_result.md
```

---

## 🎯 Success Metrics (Proposed)

### MVP Goals (3 Months)
- 1,000 registered users
- 100 daily active users
- 10,000 runs tracked
- 50 km² total territory claimed
- 60% Day 1 retention
- 4.5+ app rating

### Engagement Metrics
- Average 3 runs per user per week
- 70% of users claim territory on first run
- 50% of runs result in territory takeovers
- Average session: 15 minutes

---

## 🤝 Comparison with Your Other Projects

| Feature | RunBound | RunRealm | INTVL |
|---------|----------|----------|-------|
| **Concept** | Territory conquest | Territory claiming | Territory battle |
| **Overlap** | **Overwrite (newer wins)** | Coexist | Coexist + conflicts |
| **Theme** | **Tactical dark** | Modern bright | Competitive bright |
| **Backend** | Python FastAPI | Node Express | Node Express |
| **Database** | MongoDB | PostgreSQL | PostgreSQL |
| **Map** | OSM (dark) | Google Maps | Google Maps |
| **Testing** | **Automated sub-agent** | Manual | Manual |
| **Status** | In development | MVP complete | Spec only |

**RunBound's Position**: Most aggressive gameplay, unique testing architecture, tactical theme.

---

## 💬 Questions for You

1. **Current State**: Have you tested the app yet? What's working/broken?
2. **Priority**: What feature do you want to focus on next?
3. **Deployment**: Planning to deploy backend/frontend soon?
4. **Testing**: Want me to run the automated testing agent?
5. **Features**: Any features from INTVL PRD you want to add to RunBound?

---

## 🎉 Summary

**RunBound** is a **tactical, aggressive territory conquest running game** with:
- ✅ Unique territory mechanics (overwrite, not overlap)
- ✅ Dark military-grade UI
- ✅ Python + MongoDB backend
- ✅ Expo + TypeScript frontend
- ✅ Automated testing architecture
- ✅ Complete design system

**Status**: Core structure in place, needs GPS integration, map rendering, and territory logic testing.

**Next Step**: Test locally, implement GPS tracking, render Leaflet map.

---

**Ready to dive deeper into any section? Want me to help with specific implementation? Need testing?** 🚀
