"""
RunBound Backend - Firebase Version
Uses Firestore for database and Firebase Auth for authentication
Deployed on Google Cloud Run
"""

from fastapi import FastAPI, APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import os
import logging
from pathlib import Path
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
import firebase_admin
from firebase_admin import credentials, firestore, auth
from shapely.geometry import LineString, Polygon, mapping, shape
from shapely.validation import make_valid
import json

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Initialize Firebase Admin SDK
if not firebase_admin._apps:
    # For Cloud Run, uses Application Default Credentials
    # For local development, set GOOGLE_APPLICATION_CREDENTIALS env var
    cred = credentials.ApplicationDefault() if os.getenv('GOOGLE_APPLICATION_CREDENTIALS') else credentials.Certificate(os.getenv('FIREBASE_CREDENTIALS_PATH'))
    firebase_admin.initialize_app(cred)

db = firestore.client()

BUFFER_METERS = 15  # Territory buffer width in meters

app = FastAPI(title="RunBound API - Firebase")
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ─── Pydantic Models ───

class GpsPoint(BaseModel):
    lat: float
    lng: float
    timestamp: Optional[str] = None

class RunCreate(BaseModel):
    points: List[GpsPoint]

class RunResponse(BaseModel):
    id: str
    user_id: str
    points: List[dict]
    started_at: str
    ended_at: str
    territory_id: Optional[str] = None
    area_sqm: Optional[float] = None

class TerritoryResponse(BaseModel):
    id: str
    user_id: str
    username: str
    geometry: dict
    area_sqm: float
    created_at: str
    run_id: str

class LeaderboardEntry(BaseModel):
    user_id: str
    username: str
    total_area_sqm: float
    territory_count: int
    rank: int

class UserResponse(BaseModel):
    id: str
    email: str
    username: str
    created_at: str

# ─── Auth Helpers ───

async def verify_firebase_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Verify Firebase ID token from Authorization header"""
    try:
        token = credentials.credentials
        decoded_token = auth.verify_id_token(token)
        return decoded_token['uid']
    except Exception as e:
        logger.error(f"Token verification failed: {e}")
        raise HTTPException(status_code=401, detail="Invalid or expired token")

# ─── Geospatial Helpers ───

def linestring_to_polygon_buffer(coords_list, buffer_meters=BUFFER_METERS):
    """Convert GPS coordinates to buffered polygon using Shapely"""
    if len(coords_list) < 2:
        raise ValueError("Need at least 2 points to create a polygon")
    
    # Create LineString from coordinates (lng, lat format for Shapely)
    line = LineString([(p['lng'], p['lat']) for p in coords_list])
    
    # Buffer in meters (approximate)
    buffer_degrees = buffer_meters / 111320.0  # 1 degree ≈ 111.32 km at equator
    polygon = line.buffer(buffer_degrees)
    
    # Ensure valid geometry
    if not polygon.is_valid:
        polygon = make_valid(polygon)
    
    # Convert to GeoJSON
    return mapping(polygon)

def polygon_difference(new_poly_geojson, existing_poly_geojson):
    """Subtract new polygon from existing polygon"""
    try:
        new_poly = shape(new_poly_geojson)
        existing_poly = shape(existing_poly_geojson)
        
        if not new_poly.intersects(existing_poly):
            return existing_poly_geojson
        
        result = existing_poly.difference(new_poly)
        
        if result.is_empty:
            return None
        
        if not result.is_valid:
            result = make_valid(result)
        
        return mapping(result)
    except Exception as e:
        logger.error(f"Polygon difference error: {e}")
        raise

def calculate_area_sqm(geojson):
    """Calculate area in square meters"""
    try:
        poly = shape(geojson)
        # Approximate: area in square degrees * conversion factor
        area_deg2 = poly.area
        area_sqm = area_deg2 * (111320.0 ** 2)  # Very rough approximation
        return area_sqm
    except Exception as e:
        logger.error(f"Area calculation error: {e}")
        return 0.0

# ─── API Endpoints ───

@api_router.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "runbound-firebase",
        "database": "firestore"
    }

@api_router.post("/auth/register")
async def register(username: str, email: str, password: str):
    """
    Register new user using Firebase Auth
    Creates user in Firebase Auth and stores profile in Firestore
    """
    try:
        # Create Firebase Auth user
        user = auth.create_user(
            email=email,
            password=password,
            display_name=username
        )
        
        # Store user profile in Firestore
        user_data = {
            'email': email,
            'username': username,
            'created_at': datetime.utcnow().isoformat(),
            'total_area_sqm': 0.0
        }
        
        db.collection('users').document(user.uid).set(user_data)
        
        # Generate custom token for client
        custom_token = auth.create_custom_token(user.uid)
        
        return {
            "message": "User registered successfully",
            "uid": user.uid,
            "custom_token": custom_token.decode('utf-8'),
            "user": {
                "id": user.uid,
                "email": email,
                "username": username,
                "created_at": user_data['created_at']
            }
        }
        
    except auth.EmailAlreadyExistsError:
        raise HTTPException(status_code=400, detail="Email already registered")
    except Exception as e:
        logger.error(f"Registration error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/auth/me")
async def get_current_user(user_id: str = Depends(verify_firebase_token)):
    """Get current user profile"""
    try:
        user_ref = db.collection('users').document(user_id)
        user_doc = user_ref.get()
        
        if not user_doc.exists:
            raise HTTPException(status_code=404, detail="User not found")
        
        user_data = user_doc.to_dict()
        
        return {
            "id": user_id,
            "email": user_data.get('email'),
            "username": user_data.get('username'),
            "created_at": user_data.get('created_at'),
            "total_area_sqm": user_data.get('total_area_sqm', 0.0)
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Get user error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.post("/runs", response_model=RunResponse)
async def create_run(
    run_data: RunCreate,
    user_id: str = Depends(verify_firebase_token)
):
    """
    Submit a run and create territory
    1. Create run document
    2. Generate territory polygon from GPS path
    3. Subtract from existing territories
    4. Store new territory
    """
    try:
        # Get user data
        user_ref = db.collection('users').document(user_id)
        user_doc = user_ref.get()
        
        if not user_doc.exists:
            raise HTTPException(status_code=404, detail="User not found")
        
        user_data = user_doc.to_dict()
        username = user_data.get('username')
        
        # Create run document
        points_data = [{'lat': p.lat, 'lng': p.lng, 'timestamp': p.timestamp} for p in run_data.points]
        
        now = datetime.utcnow().isoformat()
        run_doc = {
            'user_id': user_id,
            'points': points_data,
            'started_at': points_data[0].get('timestamp', now) if points_data else now,
            'ended_at': points_data[-1].get('timestamp', now) if points_data else now,
            'created_at': now
        }
        
        run_ref = db.collection('runs').document()
        run_ref.set(run_doc)
        run_id = run_ref.id
        
        # Generate territory polygon
        try:
            territory_geojson = linestring_to_polygon_buffer(points_data, BUFFER_METERS)
            territory_area = calculate_area_sqm(territory_geojson)
            
            # Process territory overlaps
            territories_ref = db.collection('territories')
            existing_territories = territories_ref.stream()
            
            for territory_doc in existing_territories:
                territory_data = territory_doc.to_dict()
                existing_geojson = territory_data.get('geometry')
                
                if existing_geojson:
                    # Subtract new territory from existing
                    result_geojson = polygon_difference(territory_geojson, existing_geojson)
                    
                    if result_geojson is None:
                        # Existing territory completely consumed
                        db.collection('territories').document(territory_doc.id).delete()
                    else:
                        # Update existing territory with reduced geometry
                        new_area = calculate_area_sqm(result_geojson)
                        if new_area > 1:  # Only keep if meaningful area remains
                            db.collection('territories').document(territory_doc.id).update({
                                'geometry': result_geojson,
                                'area_sqm': new_area
                            })
                            
                            # Update user's total area
                            old_owner_id = territory_data.get('user_id')
                            if old_owner_id:
                                old_owner_ref = db.collection('users').document(old_owner_id)
                                old_owner_doc = old_owner_ref.get()
                                if old_owner_doc.exists:
                                    old_total = old_owner_doc.to_dict().get('total_area_sqm', 0)
                                    old_area = territory_data.get('area_sqm', 0)
                                    new_total = max(0, old_total - old_area + new_area)
                                    old_owner_ref.update({'total_area_sqm': new_total})
                        else:
                            # Too small, delete
                            db.collection('territories').document(territory_doc.id).delete()
            
            # Create new territory
            territory_doc = {
                'user_id': user_id,
                'username': username,
                'geometry': territory_geojson,
                'area_sqm': territory_area,
                'run_id': run_id,
                'created_at': now
            }
            
            territory_ref = db.collection('territories').document()
            territory_ref.set(territory_doc)
            territory_id = territory_ref.id
            
            # Update run with territory reference
            run_ref.update({
                'territory_id': territory_id,
                'area_sqm': territory_area
            })
            
            # Update user's total area
            user_ref.update({
                'total_area_sqm': firestore.Increment(territory_area)
            })
            
            logger.info(f"Run created: {run_id}, Territory: {territory_id}, Area: {territory_area:.2f} sqm")
            
            return RunResponse(
                id=run_id,
                user_id=user_id,
                points=points_data,
                started_at=run_doc['started_at'],
                ended_at=run_doc['ended_at'],
                territory_id=territory_id,
                area_sqm=territory_area
            )
            
        except Exception as e:
            logger.error(f"Territory creation error: {e}")
            # Still return run even if territory failed
            return RunResponse(
                id=run_id,
                user_id=user_id,
                points=points_data,
                started_at=run_doc['started_at'],
                ended_at=run_doc['ended_at'],
                territory_id=None,
                area_sqm=None
            )
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Create run error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/runs")
async def get_user_runs(user_id: str = Depends(verify_firebase_token)):
    """Get user's run history"""
    try:
        runs_ref = db.collection('runs').where('user_id', '==', user_id).order_by('created_at', direction=firestore.Query.DESCENDING)
        runs = []
        
        for doc in runs_ref.stream():
            run_data = doc.to_dict()
            runs.append({
                'id': doc.id,
                **run_data
            })
        
        return {"runs": runs}
    except Exception as e:
        logger.error(f"Get runs error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/territories")
async def get_all_territories():
    """Get all territories (public)"""
    try:
        territories_ref = db.collection('territories')
        territories = []
        
        for doc in territories_ref.stream():
            territory_data = doc.to_dict()
            territories.append({
                'id': doc.id,
                **territory_data
            })
        
        return {"territories": territories}
    except Exception as e:
        logger.error(f"Get territories error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/territories/mine")
async def get_user_territories(user_id: str = Depends(verify_firebase_token)):
    """Get user's territories"""
    try:
        territories_ref = db.collection('territories').where('user_id', '==', user_id)
        territories = []
        
        for doc in territories_ref.stream():
            territory_data = doc.to_dict()
            territories.append({
                'id': doc.id,
                **territory_data
            })
        
        return {"territories": territories}
    except Exception as e:
        logger.error(f"Get user territories error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/leaderboard")
async def get_leaderboard():
    """Get leaderboard ranked by total territory area"""
    try:
        users_ref = db.collection('users').order_by('total_area_sqm', direction=firestore.Query.DESCENDING).limit(100)
        leaderboard = []
        rank = 1
        
        for doc in users_ref.stream():
            user_data = doc.to_dict()
            
            # Count territories
            territory_count = len(list(db.collection('territories').where('user_id', '==', doc.id).stream()))
            
            leaderboard.append({
                'rank': rank,
                'user_id': doc.id,
                'username': user_data.get('username'),
                'total_area_sqm': user_data.get('total_area_sqm', 0),
                'territory_count': territory_count
            })
            rank += 1
        
        return {"leaderboard": leaderboard}
    except Exception as e:
        logger.error(f"Get leaderboard error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Mount router
app.include_router(api_router)

@app.get("/")
async def root():
    return {
        "service": "RunBound API",
        "version": "2.0",
        "database": "Firebase Firestore",
        "auth": "Firebase Auth",
        "deployment": "Google Cloud Run"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", 8080)))
