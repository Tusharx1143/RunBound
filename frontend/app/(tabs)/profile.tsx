import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList, ActivityIndicator, RefreshControl } from 'react-native';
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
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={32} color="#007AFF" />
        </View>
        <View style={styles.headerInfo}>
          <Text testID="profile-username" style={styles.username}>{user?.username}</Text>
          <Text style={styles.email}>{user?.email}</Text>
        </View>
        <TouchableOpacity testID="logout-btn" style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={22} color="#FF3B30" />
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View testID="stat-area" style={styles.statCard}>
          <Ionicons name="map" size={20} color="#007AFF" />
          <Text style={styles.statValue}>{formatArea(myArea)}</Text>
          <Text style={styles.statLabel}>Total Area</Text>
        </View>
        <View testID="stat-territories" style={styles.statCard}>
          <Ionicons name="layers" size={20} color="#34C759" />
          <Text style={styles.statValue}>{myTerritories}</Text>
          <Text style={styles.statLabel}>Territories</Text>
        </View>
        <View testID="stat-runs" style={styles.statCard}>
          <Ionicons name="footsteps" size={20} color="#FFCC00" />
          <Text style={styles.statValue}>{runs.length}</Text>
          <Text style={styles.statLabel}>Runs</Text>
        </View>
      </View>

      {/* Run History */}
      <Text style={styles.sectionTitle}>Run History</Text>
      {runs.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>No runs yet. Go claim some territory!</Text>
        </View>
      ) : (
        <FlatList
          testID="run-history-list"
          data={runs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} tintColor="#007AFF" />
          }
          renderItem={({ item }) => (
            <View testID={`run-${item.id}`} style={styles.runCard}>
              <View style={styles.runIcon}>
                <Ionicons name="navigate" size={18} color="#007AFF" />
              </View>
              <View style={styles.runInfo}>
                <Text style={styles.runDate}>{formatDate(item.started_at)}</Text>
                <Text style={styles.runArea}>
                  {item.area_sqm ? `${Math.round(item.area_sqm)} m²` : 'No territory'}
                </Text>
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#09090b' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1, borderBottomColor: '#27272a',
  },
  avatar: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,122,255,0.15)',
    justifyContent: 'center', alignItems: 'center',
  },
  headerInfo: { flex: 1, marginLeft: 16 },
  username: { color: '#f4f4f5', fontSize: 20, fontWeight: '700' },
  email: { color: '#71717a', fontSize: 14, marginTop: 2 },
  logoutBtn: { padding: 8 },
  statsRow: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 16, gap: 8 },
  statCard: {
    flex: 1, backgroundColor: '#18181b', borderRadius: 12, padding: 16,
    alignItems: 'center', borderWidth: 1, borderColor: '#27272a',
  },
  statValue: { color: '#f4f4f5', fontSize: 18, fontWeight: '700', marginTop: 8 },
  statLabel: { color: '#71717a', fontSize: 12, marginTop: 4 },
  sectionTitle: { color: '#f4f4f5', fontSize: 18, fontWeight: '700', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  listContent: { paddingHorizontal: 16, paddingBottom: 16 },
  runCard: {
    backgroundColor: '#18181b', borderRadius: 8, padding: 14, marginBottom: 8,
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#27272a',
  },
  runIcon: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,122,255,0.1)',
    justifyContent: 'center', alignItems: 'center',
  },
  runInfo: { flex: 1, marginLeft: 12 },
  runDate: { color: '#f4f4f5', fontSize: 14, fontWeight: '500' },
  runArea: { color: '#a1a1aa', fontSize: 13, marginTop: 2 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyText: { color: '#71717a', fontSize: 14, textAlign: 'center' },
});
