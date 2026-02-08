from fastapi import FastAPI, APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import math
import uuid
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timezone, timedelta
from passlib.hash import bcrypt
import jwt
from shapely.geometry import LineString, Polygon, MultiPolygon, mapping, shape, GeometryCollection
from shapely.validation import make_valid

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'runbound')]

# JWT config
JWT_SECRET = os.environ.get('JWT_SECRET', 'runbound-mvp-secret-key-2024-secure-32b')
JWT_ALGORITHM = 'HS256'
JWT_EXPIRY_DAYS = 7
BUFFER_METERS = 15  # Territory buffer width in meters

app = FastAPI(title="RunBound API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ─── Pydantic Models ───

class UserCreate(BaseModel):
    email: str
    password: str
    username: str

class UserLogin(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    username: str
    created_at: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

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

# ─── Auth Helpers ───

def hash_password(password: str) -> str:
    return bcrypt.hash(password)

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.verify(password, hashed)

def create_token(user_id: str) -> str:
    payload = {
        'sub': user_id,
        'exp': datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRY_DAYS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload['sub']}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ─── Geometry Helpers ───

def buffer_path_to_polygon(points: List[dict], buffer_m: float = BUFFER_METERS):
    """Convert a GPS path to a buffered polygon. Works in local meter projection."""
    if len(points) < 2:
        return None

    coords = [(p['lng'], p['lat']) for p in points]
    line = LineString(coords)

    center = line.centroid
    center_lat = center.y
    center_lng = center.x

    lat_m = 111320.0
    lng_m = 111320.0 * math.cos(math.radians(center_lat))

    # Project to meters
    meter_coords = [((x - center_lng) * lng_m, (y - center_lat) * lat_m) for x, y in coords]
    meter_line = LineString(meter_coords)

    # Buffer in meters
    buffered = meter_line.buffer(buffer_m, resolution=16)
    if buffered.is_empty:
        return None

    # Project back to lat/lng
    def project_polygon_back(poly):
        exterior = [(x / lng_m + center_lng, y / lat_m + center_lat) for x, y in poly.exterior.coords]
        interiors = [
            [(x / lng_m + center_lng, y / lat_m + center_lat) for x, y in ring.coords]
            for ring in poly.interiors
        ]
        return Polygon(exterior, interiors)

    if isinstance(buffered, Polygon):
        return project_polygon_back(buffered)
    elif isinstance(buffered, MultiPolygon):
        return MultiPolygon([project_polygon_back(p) for p in buffered.geoms])
    return None


def calculate_area_sqm(geom):
    """Calculate area of geometry in square meters using equirectangular projection."""
    if geom is None or geom.is_empty:
        return 0.0

    center_lat = geom.centroid.y
    center_lng = geom.centroid.x
    lat_m = 111320.0
    lng_m = 111320.0 * math.cos(math.radians(center_lat))

    def poly_area(poly):
        exterior = [((x - center_lng) * lng_m, (y - center_lat) * lat_m) for x, y in poly.exterior.coords]
        interiors = [
            [((x - center_lng) * lng_m, (y - center_lat) * lat_m) for x, y in ring.coords]
            for ring in poly.interiors
        ]
        meter_poly = Polygon(exterior, interiors)
        return meter_poly.area

    if isinstance(geom, Polygon):
        return poly_area(geom)
    elif isinstance(geom, MultiPolygon):
        return sum(poly_area(p) for p in geom.geoms)
    return 0.0


def clean_geometry(geom):
    """Clean up a geometry result from difference operations."""
    if geom is None or geom.is_empty:
        return None
    geom = make_valid(geom)
    if isinstance(geom, (Polygon, MultiPolygon)):
        if geom.area > 0:
            return geom
        return None
    if isinstance(geom, GeometryCollection):
        polygons = [g for g in geom.geoms if isinstance(g, (Polygon, MultiPolygon)) and g.area > 0]
        if not polygons:
            return None
        flat = []
        for p in polygons:
            if isinstance(p, Polygon):
                flat.append(p)
            elif isinstance(p, MultiPolygon):
                flat.extend(p.geoms)
        if len(flat) == 1:
            return flat[0]
        return MultiPolygon(flat)
    return None


async def process_territory_overlap(new_polygon, new_territory_id: str):
    """Subtract new polygon from all existing territories. Delete consumed ones."""
    existing = await db.territories.find({}, {"_id": 0}).to_list(10000)

    for territory in existing:
        if territory['id'] == new_territory_id:
            continue
        existing_geom = shape(territory['geometry'])
        if not existing_geom.intersects(new_polygon):
            continue

        diff = clean_geometry(existing_geom.difference(new_polygon))
        if diff is None:
            # Territory fully consumed
            await db.territories.delete_one({"id": territory['id']})
            logger.info(f"Territory {territory['id']} fully consumed by {new_territory_id}")
        else:
            new_area = calculate_area_sqm(diff)
            await db.territories.update_one(
                {"id": territory['id']},
                {"$set": {"geometry": mapping(diff), "area_sqm": round(new_area, 2)}}
            )
            logger.info(f"Territory {territory['id']} reduced to {new_area:.2f} sqm")

# ─── Auth Routes ───

@api_router.post("/auth/register", response_model=TokenResponse)
async def register(data: UserCreate):
    existing = await db.users.find_one({"email": data.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    existing_username = await db.users.find_one({"username": data.username}, {"_id": 0})
    if existing_username:
        raise HTTPException(status_code=400, detail="Username already taken")

    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    user_doc = {
        "id": user_id,
        "email": data.email,
        "username": data.username,
        "password_hash": hash_password(data.password),
        "created_at": now
    }
    await db.users.insert_one(user_doc)

    token = create_token(user_id)
    return TokenResponse(
        access_token=token,
        user=UserResponse(id=user_id, email=data.email, username=data.username, created_at=now)
    )


@api_router.post("/auth/login", response_model=TokenResponse)
async def login(data: UserLogin):
    user = await db.users.find_one({"email": data.email}, {"_id": 0})
    if not user or not verify_password(data.password, user['password_hash']):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_token(user['id'])
    return TokenResponse(
        access_token=token,
        user=UserResponse(id=user['id'], email=user['email'], username=user['username'], created_at=user['created_at'])
    )


@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(user=Depends(get_current_user)):
    return UserResponse(id=user['id'], email=user['email'], username=user['username'], created_at=user['created_at'])

# ─── Run Routes ───

@api_router.post("/runs", response_model=RunResponse)
async def create_run(data: RunCreate, user=Depends(get_current_user)):
    if len(data.points) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 GPS points")

    points_dicts = [{"lat": p.lat, "lng": p.lng, "timestamp": p.timestamp or datetime.now(timezone.utc).isoformat()} for p in data.points]

    # Create buffered polygon from path
    polygon = buffer_path_to_polygon(points_dicts, BUFFER_METERS)
    if polygon is None:
        raise HTTPException(status_code=400, detail="Could not create territory from path")

    area = calculate_area_sqm(polygon)
    if area < 1.0:
        raise HTTPException(status_code=400, detail="Territory too small (< 1 sqm)")

    run_id = str(uuid.uuid4())
    territory_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()

    # Store the territory first
    territory_doc = {
        "id": territory_id,
        "user_id": user['id'],
        "username": user['username'],
        "geometry": mapping(polygon),
        "area_sqm": round(area, 2),
        "run_id": run_id,
        "created_at": now
    }
    await db.territories.insert_one(territory_doc)

    # Process overlaps: subtract new territory from existing ones
    await process_territory_overlap(polygon, territory_id)

    # Store the run
    run_doc = {
        "id": run_id,
        "user_id": user['id'],
        "points": points_dicts,
        "started_at": points_dicts[0].get('timestamp', now),
        "ended_at": points_dicts[-1].get('timestamp', now),
        "territory_id": territory_id,
        "area_sqm": round(area, 2)
    }
    await db.runs.insert_one(run_doc)

    return RunResponse(**{k: v for k, v in run_doc.items() if k != '_id'})


@api_router.get("/runs", response_model=List[RunResponse])
async def get_runs(user=Depends(get_current_user)):
    runs = await db.runs.find({"user_id": user['id']}, {"_id": 0}).sort("ended_at", -1).to_list(100)
    return [RunResponse(**r) for r in runs]

# ─── Territory Routes ───

@api_router.get("/territories", response_model=List[TerritoryResponse])
async def get_territories():
    territories = await db.territories.find({}, {"_id": 0}).to_list(10000)
    return [TerritoryResponse(**t) for t in territories]


@api_router.get("/territories/mine", response_model=List[TerritoryResponse])
async def get_my_territories(user=Depends(get_current_user)):
    territories = await db.territories.find({"user_id": user['id']}, {"_id": 0}).to_list(10000)
    return [TerritoryResponse(**t) for t in territories]

# ─── Leaderboard ───

@api_router.get("/leaderboard", response_model=List[LeaderboardEntry])
async def get_leaderboard():
    pipeline = [
        {"$group": {
            "_id": "$user_id",
            "username": {"$first": "$username"},
            "total_area_sqm": {"$sum": "$area_sqm"},
            "territory_count": {"$sum": 1}
        }},
        {"$sort": {"total_area_sqm": -1}},
        {"$limit": 50}
    ]
    results = await db.territories.aggregate(pipeline).to_list(50)
    entries = []
    for i, r in enumerate(results):
        entries.append(LeaderboardEntry(
            user_id=r['_id'],
            username=r['username'],
            total_area_sqm=round(r['total_area_sqm'], 2),
            territory_count=r['territory_count'],
            rank=i + 1
        ))
    return entries

# ─── Health ───

@api_router.get("/health")
async def health():
    return {"status": "ok", "service": "runbound"}

# ─── App Setup ───

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("username", unique=True)
    await db.users.create_index("id", unique=True)
    await db.territories.create_index("id", unique=True)
    await db.territories.create_index("user_id")
    await db.runs.create_index("id", unique=True)
    await db.runs.create_index("user_id")
    logger.info("RunBound API started, indexes created")

@app.on_event("shutdown")
async def shutdown():
    client.close()
