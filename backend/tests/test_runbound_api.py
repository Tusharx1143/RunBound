"""
Backend API tests for RunBound
Tests: Auth (register, login, me), Runs (create, list), Territories (list, mine), Leaderboard, Territory overlap logic
"""
import pytest
import requests
import os
import uuid

# Use public URL for testing
BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
    pytest.skip("EXPO_PUBLIC_BACKEND_URL not set", allow_module_level=True)

@pytest.fixture
def api_client():
    """Shared requests session"""
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session


@pytest.fixture
def test_user_1(api_client):
    """Create and return first test user with token"""
    unique_id = str(uuid.uuid4())[:8]
    email = f"test_user_1_{unique_id}@runbound.test"
    password = "testpass123"
    username = f"TestRunner1_{unique_id}"
    
    response = api_client.post(f"{BASE_URL}/api/auth/register", json={
        "email": email,
        "password": password,
        "username": username
    })
    if response.status_code != 200:
        print(f"User 1 registration failed: {response.status_code} - {response.json()}")
    assert response.status_code == 200
    data = response.json()
    return {
        "email": email,
        "password": password,
        "username": username,
        "token": data["access_token"],
        "user": data["user"]
    }


@pytest.fixture
def test_user_2(api_client):
    """Create and return second test user with token"""
    unique_id = str(uuid.uuid4())[:8]
    email = f"test_user_2_{unique_id}@runbound.test"
    password = "testpass456"
    username = f"TestRunner2_{unique_id}"
    
    response = api_client.post(f"{BASE_URL}/api/auth/register", json={
        "email": email,
        "password": password,
        "username": username
    })
    if response.status_code != 200:
        print(f"User 2 registration failed: {response.status_code} - {response.json()}")
    assert response.status_code == 200
    data = response.json()
    return {
        "email": email,
        "password": password,
        "username": username,
        "token": data["access_token"],
        "user": data["user"]
    }


class TestHealth:
    """Health endpoint test"""
    
    def test_health_check(self, api_client):
        """Test health endpoint returns 200"""
        response = api_client.get(f"{BASE_URL}/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert data["service"] == "runbound"
        print("✓ Health check passed")


class TestAuth:
    """Authentication endpoint tests"""
    
    def test_register_success(self, api_client):
        """Test user registration with valid data"""
        unique_id = str(uuid.uuid4())[:8]
        email = f"newuser_{unique_id}@test.com"
        response = api_client.post(f"{BASE_URL}/api/auth/register", json={
            "email": email,
            "password": "password123",
            "username": f"newuser_{unique_id}"
        })
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert "user" in data
        assert data["user"]["email"] == email
        print(f"✓ Registration successful for {email}")
    
    def test_register_duplicate_email(self, api_client, test_user_1):
        """Test registration fails with duplicate email"""
        unique_id = str(uuid.uuid4())[:8]
        response = api_client.post(f"{BASE_URL}/api/auth/register", json={
            "email": test_user_1["email"],
            "password": "different123",
            "username": f"different_{unique_id}"
        })
        assert response.status_code == 400
        data = response.json()
        assert "already registered" in data["detail"].lower()
        print("✓ Duplicate email rejected")
    
    def test_register_duplicate_username(self, api_client, test_user_1):
        """Test registration fails with duplicate username"""
        unique_id = str(uuid.uuid4())[:8]
        response = api_client.post(f"{BASE_URL}/api/auth/register", json={
            "email": f"different_{unique_id}@test.com",
            "password": "password123",
            "username": test_user_1["username"]
        })
        assert response.status_code == 400
        data = response.json()
        assert "already taken" in data["detail"].lower()
        print("✓ Duplicate username rejected")
    
    def test_login_success(self, api_client, test_user_1):
        """Test login with valid credentials"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": test_user_1["email"],
            "password": test_user_1["password"]
        })
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert data["user"]["email"] == test_user_1["email"]
        print(f"✓ Login successful for {test_user_1['email']}")
    
    def test_login_invalid_password(self, api_client, test_user_1):
        """Test login fails with wrong password"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": test_user_1["email"],
            "password": "wrongpassword"
        })
        assert response.status_code == 401
        data = response.json()
        assert "invalid" in data["detail"].lower()
        print("✓ Invalid password rejected")
    
    def test_login_nonexistent_user(self, api_client):
        """Test login fails for non-existent user"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": "nonexistent@test.com",
            "password": "password123"
        })
        assert response.status_code == 401
        print("✓ Non-existent user rejected")
    
    def test_get_me_authenticated(self, api_client, test_user_1):
        """Test GET /auth/me with valid token"""
        response = api_client.get(
            f"{BASE_URL}/api/auth/me",
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["email"] == test_user_1["email"]
        assert data["username"] == test_user_1["username"]
        assert "id" in data
        print(f"✓ GET /auth/me returned user data for {test_user_1['email']}")
    
    def test_get_me_no_token(self, api_client):
        """Test GET /auth/me without token returns 403"""
        response = api_client.get(f"{BASE_URL}/api/auth/me")
        assert response.status_code == 403
        print("✓ GET /auth/me without token rejected (403)")
    
    def test_get_me_invalid_token(self, api_client):
        """Test GET /auth/me with invalid token returns 401"""
        response = api_client.get(
            f"{BASE_URL}/api/auth/me",
            headers={"Authorization": "Bearer invalid_token_here"}
        )
        assert response.status_code == 401
        print("✓ GET /auth/me with invalid token rejected (401)")


class TestRuns:
    """Run creation and retrieval tests"""
    
    def test_create_run_success(self, api_client, test_user_1):
        """Test creating a run with valid GPS points"""
        # Simple rectangular path
        points = [
            {"lat": 37.7749, "lng": -122.4194},
            {"lat": 37.7752, "lng": -122.4194},
            {"lat": 37.7755, "lng": -122.4194},
            {"lat": 37.7755, "lng": -122.4190},
            {"lat": 37.7752, "lng": -122.4190},
            {"lat": 37.7749, "lng": -122.4190},
        ]
        
        response = api_client.post(
            f"{BASE_URL}/api/runs",
            json={"points": points},
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "id" in data
        assert "area_sqm" in data
        assert data["area_sqm"] > 0
        assert "territory_id" in data
        assert data["user_id"] == test_user_1["user"]["id"]
        print(f"✓ Run created with {data['area_sqm']:.2f} m² territory")
        
        # Verify data persisted by fetching runs
        get_response = api_client.get(
            f"{BASE_URL}/api/runs",
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        assert get_response.status_code == 200
        runs = get_response.json()
        assert len(runs) >= 1
        assert any(r["id"] == data["id"] for r in runs)
        print("✓ Run data persisted and retrievable")
    
    def test_create_run_insufficient_points(self, api_client, test_user_1):
        """Test creating run with < 2 points fails"""
        response = api_client.post(
            f"{BASE_URL}/api/runs",
            json={"points": [{"lat": 37.7749, "lng": -122.4194}]},
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        assert response.status_code == 400
        data = response.json()
        assert "at least 2" in data["detail"].lower()
        print("✓ Run with < 2 points rejected")
    
    def test_create_run_no_auth(self, api_client):
        """Test creating run without authentication fails"""
        points = [
            {"lat": 37.7749, "lng": -122.4194},
            {"lat": 37.7752, "lng": -122.4194}
        ]
        response = api_client.post(f"{BASE_URL}/api/runs", json={"points": points})
        assert response.status_code == 403
        print("✓ Run creation without auth rejected (403)")
    
    def test_get_runs_authenticated(self, api_client, test_user_1):
        """Test GET /runs returns user's runs"""
        # Create a run first
        points = [
            {"lat": 37.7800, "lng": -122.4100},
            {"lat": 37.7803, "lng": -122.4100},
            {"lat": 37.7803, "lng": -122.4095},
        ]
        create_response = api_client.post(
            f"{BASE_URL}/api/runs",
            json={"points": points},
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        assert create_response.status_code == 200
        
        # Get runs
        response = api_client.get(
            f"{BASE_URL}/api/runs",
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        assert response.status_code == 200
        runs = response.json()
        assert isinstance(runs, list)
        assert len(runs) >= 1
        # All runs should belong to the user
        for run in runs:
            assert run["user_id"] == test_user_1["user"]["id"]
        print(f"✓ GET /runs returned {len(runs)} runs for user")
    
    def test_get_runs_no_auth(self, api_client):
        """Test GET /runs without auth fails"""
        response = api_client.get(f"{BASE_URL}/api/runs")
        assert response.status_code == 403
        print("✓ GET /runs without auth rejected (403)")


class TestTerritories:
    """Territory endpoints tests"""
    
    def test_get_all_territories(self, api_client, test_user_1):
        """Test GET /territories returns all territories"""
        # Create a territory first
        points = [
            {"lat": 37.7820, "lng": -122.4050},
            {"lat": 37.7823, "lng": -122.4050},
            {"lat": 37.7823, "lng": -122.4045},
        ]
        create_response = api_client.post(
            f"{BASE_URL}/api/runs",
            json={"points": points},
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        assert create_response.status_code == 200
        territory_id = create_response.json()["territory_id"]
        
        # Get all territories
        response = api_client.get(f"{BASE_URL}/api/territories")
        assert response.status_code == 200
        territories = response.json()
        assert isinstance(territories, list)
        assert len(territories) >= 1
        # Verify our territory is in the list
        assert any(t["id"] == territory_id for t in territories)
        # Check structure
        for t in territories:
            assert "id" in t
            assert "user_id" in t
            assert "username" in t
            assert "geometry" in t
            assert "area_sqm" in t
            assert t["area_sqm"] > 0
        print(f"✓ GET /territories returned {len(territories)} territories")
    
    def test_get_my_territories(self, api_client, test_user_1, test_user_2):
        """Test GET /territories/mine returns only authenticated user's territories"""
        # Create territory for user 1
        points = [
            {"lat": 37.7850, "lng": -122.4020},
            {"lat": 37.7853, "lng": -122.4020},
            {"lat": 37.7853, "lng": -122.4015},
        ]
        create_response = api_client.post(
            f"{BASE_URL}/api/runs",
            json={"points": points},
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        assert create_response.status_code == 200
        user1_territory_id = create_response.json()["territory_id"]
        
        # Get user 1's territories
        response = api_client.get(
            f"{BASE_URL}/api/territories/mine",
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        assert response.status_code == 200
        territories = response.json()
        assert isinstance(territories, list)
        assert len(territories) >= 1
        # All should belong to user 1
        for t in territories:
            assert t["user_id"] == test_user_1["user"]["id"]
        assert any(t["id"] == user1_territory_id for t in territories)
        print(f"✓ GET /territories/mine returned {len(territories)} territories for user 1")
    
    def test_get_my_territories_no_auth(self, api_client):
        """Test GET /territories/mine without auth fails"""
        response = api_client.get(f"{BASE_URL}/api/territories/mine")
        assert response.status_code == 403
        print("✓ GET /territories/mine without auth rejected (403)")


class TestTerritoryOverlap:
    """Critical territory overlap/overwrite logic tests"""
    
    def test_territory_overlap_reduces_area(self, api_client, test_user_1, test_user_2):
        """Test that overlapping runs reduce existing territory area"""
        # User 1 creates a large territory
        user1_points = [
            {"lat": 37.7900, "lng": -122.4000},
            {"lat": 37.7910, "lng": -122.4000},
            {"lat": 37.7910, "lng": -122.3990},
            {"lat": 37.7900, "lng": -122.3990},
        ]
        response1 = api_client.post(
            f"{BASE_URL}/api/runs",
            json={"points": user1_points},
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        assert response1.status_code == 200
        user1_territory = response1.json()
        original_area = user1_territory["area_sqm"]
        territory_id = user1_territory["territory_id"]
        print(f"✓ User 1 created territory: {original_area:.2f} m²")
        
        # User 2 creates overlapping territory
        user2_points = [
            {"lat": 37.7905, "lng": -122.3995},  # Overlaps center of user1's territory
            {"lat": 37.7915, "lng": -122.3995},
            {"lat": 37.7915, "lng": -122.3985},
        ]
        response2 = api_client.post(
            f"{BASE_URL}/api/runs",
            json={"points": user2_points},
            headers={"Authorization": f"Bearer {test_user_2['token']}"}
        )
        assert response2.status_code == 200
        user2_territory = response2.json()
        print(f"✓ User 2 created overlapping territory: {user2_territory['area_sqm']:.2f} m²")
        
        # Get all territories and check user1's territory was reduced
        response = api_client.get(f"{BASE_URL}/api/territories")
        assert response.status_code == 200
        territories = response.json()
        
        user1_updated = next((t for t in territories if t["id"] == territory_id), None)
        
        if user1_updated:
            # Territory still exists but should be smaller
            assert user1_updated["area_sqm"] < original_area
            print(f"✓ User 1 territory reduced from {original_area:.2f} to {user1_updated['area_sqm']:.2f} m²")
        else:
            # Territory was completely consumed
            print(f"✓ User 1 territory completely consumed by overlap")
        
        # User 2's territory should exist
        user2_exists = any(t["id"] == user2_territory["territory_id"] for t in territories)
        assert user2_exists
        print("✓ Territory overlap logic working correctly")


class TestLeaderboard:
    """Leaderboard endpoint tests"""
    
    def test_get_leaderboard(self, api_client, test_user_1):
        """Test GET /leaderboard returns ranked users"""
        # Create some territories first
        points = [
            {"lat": 37.7950, "lng": -122.3950},
            {"lat": 37.7953, "lng": -122.3950},
            {"lat": 37.7953, "lng": -122.3945},
        ]
        api_client.post(
            f"{BASE_URL}/api/runs",
            json={"points": points},
            headers={"Authorization": f"Bearer {test_user_1['token']}"}
        )
        
        response = api_client.get(f"{BASE_URL}/api/leaderboard")
        assert response.status_code == 200
        leaderboard = response.json()
        assert isinstance(leaderboard, list)
        
        if len(leaderboard) > 0:
            # Check structure
            for i, entry in enumerate(leaderboard):
                assert "user_id" in entry
                assert "username" in entry
                assert "total_area_sqm" in entry
                assert "territory_count" in entry
                assert "rank" in entry
                assert entry["rank"] == i + 1
                assert entry["total_area_sqm"] >= 0
                assert entry["territory_count"] >= 0
            
            # Check ordering (descending by area)
            if len(leaderboard) > 1:
                for i in range(len(leaderboard) - 1):
                    assert leaderboard[i]["total_area_sqm"] >= leaderboard[i + 1]["total_area_sqm"]
            
            print(f"✓ Leaderboard returned {len(leaderboard)} ranked entries")
        else:
            print("✓ Leaderboard returned empty list (no territories yet)")
    
    def test_leaderboard_no_auth_required(self, api_client):
        """Test leaderboard accessible without authentication"""
        response = api_client.get(f"{BASE_URL}/api/leaderboard")
        assert response.status_code == 200
        print("✓ Leaderboard accessible without auth")
