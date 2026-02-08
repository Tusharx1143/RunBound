import React, { useState, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiGet } from '../../utils/api';
import { useAuth } from '../../utils/AuthContext';

type Entry = {
  user_id: string;
  username: string;
  total_area_sqm: number;
  territory_count: number;
  rank: number;
};

export default function LeaderboardScreen() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadLeaderboard = useCallback(async () => {
    const res = await apiGet('/leaderboard');
    if (res.ok) setEntries(res.data);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadLeaderboard();
    }, [loadLeaderboard])
  );

  const formatArea = (sqm: number) => {
    if (sqm >= 1000000) return `${(sqm / 1000000).toFixed(2)} km²`;
    if (sqm >= 10000) return `${(sqm / 10000).toFixed(2)} ha`;
    return `${Math.round(sqm)} m²`;
  };

  const renderItem = ({ item }: { item: Entry }) => {
    const isMe = item.user_id === user?.id;
    const medalColors = ['#FFD700', '#C0C0C0', '#CD7F32'];
    const medalColor = item.rank <= 3 ? medalColors[item.rank - 1] : undefined;

    return (
      <View testID={`leaderboard-entry-${item.rank}`} style={[styles.card, isMe && styles.cardMe]}>
        <View style={styles.rankContainer}>
          {medalColor ? (
            <Ionicons name="trophy" size={24} color={medalColor} />
          ) : (
            <Text style={styles.rankNumber}>{item.rank}</Text>
          )}
        </View>
        <View style={styles.info}>
          <Text style={[styles.username, isMe && styles.usernameMe]}>
            {item.username}{isMe ? ' (You)' : ''}
          </Text>
          <Text style={styles.stats}>
            {item.territory_count} {item.territory_count === 1 ? 'territory' : 'territories'}
          </Text>
        </View>
        <View style={styles.areaContainer}>
          <Text style={[styles.area, isMe && styles.areaMe]}>{formatArea(item.total_area_sqm)}</Text>
        </View>
      </View>
    );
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
        <Ionicons name="trophy-outline" size={28} color="#007AFF" />
        <Text style={styles.title}>Leaderboard</Text>
      </View>

      {entries.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="map-outline" size={48} color="#71717a" />
          <Text style={styles.emptyText}>No territories claimed yet</Text>
          <Text style={styles.emptySubtext}>Start running to claim your first territory!</Text>
        </View>
      ) : (
        <FlatList
          testID="leaderboard-list"
          data={entries}
          keyExtractor={(item) => item.user_id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadLeaderboard(); }} tintColor="#007AFF" />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#09090b' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, gap: 10 },
  title: { fontSize: 24, fontWeight: '900', color: '#f4f4f5' },
  listContent: { paddingHorizontal: 16, paddingBottom: 16 },
  card: {
    backgroundColor: '#18181b', borderRadius: 12, padding: 16, marginBottom: 8,
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#27272a',
  },
  cardMe: { borderColor: '#007AFF', backgroundColor: 'rgba(0,122,255,0.08)' },
  rankContainer: { width: 40, alignItems: 'center' },
  rankNumber: { color: '#71717a', fontSize: 18, fontWeight: '700' },
  info: { flex: 1, marginLeft: 12 },
  username: { color: '#f4f4f5', fontSize: 16, fontWeight: '600' },
  usernameMe: { color: '#007AFF' },
  stats: { color: '#71717a', fontSize: 13, marginTop: 2 },
  areaContainer: { alignItems: 'flex-end' },
  area: { color: '#f4f4f5', fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  areaMe: { color: '#007AFF' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
  emptyText: { color: '#f4f4f5', fontSize: 18, fontWeight: '600', marginTop: 8 },
  emptySubtext: { color: '#71717a', fontSize: 14 },
});
