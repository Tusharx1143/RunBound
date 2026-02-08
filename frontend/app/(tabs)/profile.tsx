import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList, ActivityIndicator, RefreshControl, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../utils/AuthContext';
import { apiGet } from '../../utils/api';

type Run = {
  id: string;
  started_at: string;
  ended_at: string;
  territory_id: string | null;
  area_sqm: number | null;
};

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [runs, setRuns] = useState<Run[]>([]);
  const [myArea, setMyArea] = useState(0);
  const [myTerritories, setMyTerritories] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    const [runsRes, terRes] = await Promise.all([
      apiGet('/runs'),
      apiGet('/territories/mine'),
    ]);
    if (runsRes.ok) setRuns(runsRes.data);
    if (terRes.ok) {
      setMyTerritories(terRes.data.length);
      setMyArea(terRes.data.reduce((sum: number, t: any) => sum + t.area_sqm, 0));
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadData();
    }, [loadData])
  );

  const handleLogout = async () => {
    await logout();
    router.replace('/');
  };

  const formatArea = (sqm: number) => {
    if (sqm >= 1000000) return `${(sqm / 1000000).toFixed(2)} km²`;
    if (sqm >= 10000) return `${(sqm / 10000).toFixed(2)} ha`;
    return `${Math.round(sqm)} m²`;
  };

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        testID="profile-scroll"
        data={runs}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} tintColor="#007AFF" />
        }
        ListHeaderComponent={
          <>
            {/* Profile Banner */}
            <View style={styles.bannerWrap}>
              <Image
                source={{ uri: 'https://images.unsplash.com/photo-1571008887538-b36bb32f4571?w=800&h=250&fit=crop&crop=center' }}
                style={styles.bannerImage}
              />
              <View style={styles.bannerOverlay} />
              <View style={styles.bannerContent}>
                <View style={styles.avatarLarge}>
                  <Text style={styles.avatarText}>{user?.username?.charAt(0)?.toUpperCase()}</Text>
                </View>
                <View style={styles.bannerInfo}>
                  <Text testID="profile-username" style={styles.username}>{user?.username}</Text>
                  <Text style={styles.email}>{user?.email}</Text>
                </View>
                <TouchableOpacity testID="logout-btn" style={styles.logoutBtn} onPress={handleLogout}>
                  <Ionicons name="log-out-outline" size={20} color="#FF3B30" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Stats Grid */}
            <View style={styles.statsGrid}>
              <View testID="stat-area" style={styles.statCard}>
                <View style={[styles.statIconWrap, { backgroundColor: 'rgba(0,122,255,0.12)' }]}>
                  <Ionicons name="map" size={22} color="#007AFF" />
                </View>
                <Text style={styles.statValue}>{formatArea(myArea)}</Text>
                <Text style={styles.statLabel}>Total Area</Text>
              </View>
              <View testID="stat-territories" style={styles.statCard}>
                <View style={[styles.statIconWrap, { backgroundColor: 'rgba(52,199,89,0.12)' }]}>
                  <Ionicons name="layers" size={22} color="#34C759" />
                </View>
                <Text style={styles.statValue}>{myTerritories}</Text>
                <Text style={styles.statLabel}>Territories</Text>
              </View>
              <View testID="stat-runs" style={styles.statCard}>
                <View style={[styles.statIconWrap, { backgroundColor: 'rgba(255,204,0,0.12)' }]}>
                  <Ionicons name="footsteps" size={22} color="#FFCC00" />
                </View>
                <Text style={styles.statValue}>{runs.length}</Text>
                <Text style={styles.statLabel}>Runs</Text>
              </View>
            </View>

            {/* Motivational Card */}
            {runs.length === 0 && (
              <View style={styles.motivCard}>
                <Image
                  source={{ uri: 'https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?w=400&h=200&fit=crop' }}
                  style={styles.motivImage}
                />
                <View style={styles.motivContent}>
                  <Text style={styles.motivTitle}>Ready to Conquer?</Text>
                  <Text style={styles.motivSub}>Head to the Map tab and start running to claim your first territory!</Text>
                </View>
              </View>
            )}

            {/* Section Header */}
            {runs.length > 0 && (
              <View style={styles.sectionHeader}>
                <Ionicons name="time-outline" size={18} color="#a1a1aa" />
                <Text style={styles.sectionTitle}>Run History</Text>
              </View>
            )}
          </>
        }
        renderItem={({ item, index }) => (
          <View testID={`run-${item.id}`} style={styles.runCard}>
            <View style={[styles.runBadge, { backgroundColor: index === 0 ? 'rgba(0,122,255,0.12)' : 'rgba(39,39,42,0.5)' }]}>
              <Ionicons name="navigate" size={18} color={index === 0 ? '#007AFF' : '#71717a'} />
            </View>
            <View style={styles.runInfo}>
              <Text style={styles.runDate}>{formatDate(item.started_at)}</Text>
              <Text style={styles.runArea}>
                {item.area_sqm ? `Claimed ${Math.round(item.area_sqm)} m²` : 'No territory created'}
              </Text>
            </View>
            {item.area_sqm && (
              <View style={styles.runAreaBadge}>
                <Text style={styles.runAreaBadgeText}>{Math.round(item.area_sqm)} m²</Text>
              </View>
            )}
          </View>
        )}
        ListEmptyComponent={null}
        contentContainerStyle={styles.listContent}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#09090b' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingBottom: 24 },
  bannerWrap: { position: 'relative', height: 160 },
  bannerImage: { width: '100%', height: '100%', backgroundColor: '#18181b' },
  bannerOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(9,9,11,0.6)' },
  bannerContent: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', padding: 16,
  },
  avatarLarge: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: '#007AFF',
    justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#09090b',
  },
  avatarText: { color: '#fff', fontSize: 22, fontWeight: '800' },
  bannerInfo: { flex: 1, marginLeft: 14 },
  username: { color: '#f4f4f5', fontSize: 20, fontWeight: '800' },
  email: { color: '#a1a1aa', fontSize: 13, marginTop: 2 },
  logoutBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,59,48,0.12)',
    justifyContent: 'center', alignItems: 'center',
  },
  statsGrid: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 16, gap: 8 },
  statCard: {
    flex: 1, backgroundColor: '#18181b', borderRadius: 16, padding: 16,
    alignItems: 'center', borderWidth: 1, borderColor: '#27272a',
  },
  statIconWrap: { width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  statValue: { color: '#f4f4f5', fontSize: 18, fontWeight: '800', marginTop: 10 },
  statLabel: { color: '#71717a', fontSize: 11, marginTop: 4, fontWeight: '600' },
  motivCard: {
    margin: 16, backgroundColor: '#18181b', borderRadius: 16, overflow: 'hidden',
    borderWidth: 1, borderColor: '#27272a',
  },
  motivImage: { width: '100%', height: 120, backgroundColor: '#27272a' },
  motivContent: { padding: 16 },
  motivTitle: { color: '#f4f4f5', fontSize: 17, fontWeight: '700' },
  motivSub: { color: '#a1a1aa', fontSize: 13, marginTop: 6, lineHeight: 18 },
  sectionHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12,
  },
  sectionTitle: { color: '#a1a1aa', fontSize: 14, fontWeight: '700', letterSpacing: 0.5 },
  runCard: {
    backgroundColor: '#18181b', borderRadius: 12, padding: 14, marginHorizontal: 16, marginBottom: 8,
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#27272a',
  },
  runBadge: {
    width: 40, height: 40, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
  },
  runInfo: { flex: 1, marginLeft: 12 },
  runDate: { color: '#f4f4f5', fontSize: 14, fontWeight: '600' },
  runArea: { color: '#71717a', fontSize: 12, marginTop: 3 },
  runAreaBadge: {
    backgroundColor: 'rgba(0,122,255,0.1)', paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 8,
  },
  runAreaBadgeText: { color: '#007AFF', fontSize: 13, fontWeight: '700' },
});
