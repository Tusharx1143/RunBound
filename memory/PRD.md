# RunBound - Product Requirements Document

## Overview
RunBound is a territory-based running game where users run/walk in the real world to claim territory on a shared map. The area a user covers becomes their territory, and newer runs overwrite older territories in overlapping areas.

## Tech Stack
- **Backend**: FastAPI + MongoDB + Shapely (geometry)
- **Frontend**: Expo (React Native) + WebView Leaflet (OpenStreetMap)
- **Auth**: JWT (email + password)
- **Map**: OpenStreetMap via CartoDB dark tiles in Leaflet WebView

## Core Features (MVP)
1. **Authentication** - JWT-based email/password register + login
2. **GPS Run Tracking** - Real GPS via expo-location or simulation mode
3. **Territory Creation** - GPS path buffered to 15m-wide polygon via Shapely
4. **Territory Overlap** - Newer runs subtract from existing territories (difference operation)
5. **Interactive Map** - Leaflet in WebView showing all territories + live path
6. **Leaderboard** - Users ranked by total territory area (m²)
7. **GPS Simulation** - Predefined paths + draw-on-map for testing

## API Endpoints
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | /api/auth/register | No | Register user |
| POST | /api/auth/login | No | Login user |
| GET | /api/auth/me | Yes | Get current user |
| POST | /api/runs | Yes | Submit run, create territory |
| GET | /api/runs | Yes | User's run history |
| GET | /api/territories | No | All territories |
| GET | /api/territories/mine | Yes | User's territories |
| GET | /api/leaderboard | No | Ranked leaderboard |
| GET | /api/health | No | Health check |

## Data Models
- **Users**: id, email, username, password_hash, created_at
- **Runs**: id, user_id, points[], started_at, ended_at, territory_id, area_sqm
- **Territories**: id, user_id, username, geometry (GeoJSON), area_sqm, run_id, created_at

## Territory Logic
1. GPS path → LineString → buffer(15m) → Polygon
2. Find all intersecting existing territories
3. Subtract new polygon from each → update/delete reduced territories
4. Store new territory
5. After processing: no two stored territories overlap

## Screens
- **Auth** (index.tsx) - Login/Register with dark theme
- **Map** ((tabs)/map.tsx) - Full-screen Leaflet map, sim controls, start/stop run
- **Leaderboard** ((tabs)/leaderboard.tsx) - FlatList ranked by area
- **Profile** ((tabs)/profile.tsx) - User stats, run history, logout
