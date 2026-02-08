import React, { useState, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl, Image } from 'react-native';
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
        <View style={[styles.rankBadge, medalColor ? { backgroundColor: medalColor + '20', borderColor: medalColor + '40' } : {}]}>
          {medalColor ? (
            <Ionicons name="trophy" size={22} color={medalColor} />
          ) : (
            <Text style={styles.rankNumber}>#{item.rank}</Text>
          )}
        </View>
        <View style={styles.info}>
          <Text style={[styles.username, isMe && styles.usernameMe]}>
            {item.username}{isMe ? ' (You)' : ''}
          </Text>
          <View style={styles.statsRow}>
            <Ionicons name="layers-outline" size={12} color="#71717a" />
            <Text style={styles.stats}>
              {item.territory_count} {item.territory_count === 1 ? 'territory' : 'territories'}
            </Text>
          </View>
        </View>
        <View style={styles.areaContainer}>
          <Text style={[styles.area, isMe && styles.areaMe]}>{formatArea(item.total_area_sqm)}</Text>
          <Text style={styles.areaLabel}>owned</Text>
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
      {/* Header with banner image */}
      <View style={styles.headerWrap}>
        <Image
          source={{ uri: 'https://images.unsplash.com/photo-1530549387789-4c1017266635?w=800&h=200&fit=crop&crop=center' }}
          style={styles.headerImage}
        />
        <View style={styles.headerImageOverlay} />
        <View style={styles.headerContent}>
          <Ionicons name="trophy" size={28} color="#FFCC00" />
          <Text style={styles.title}>Leaderboard</Text>
          <Text style={styles.headerSub}>{entries.length} runners competing</Text>
        </View>
      </View>

      {entries.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1486218119243-13883505764c?w=300&h=300&fit=crop' }}
            style={styles.emptyImage}
          />
          <Text style={styles.emptyText}>No territories claimed yet</Text>
          <Text style={styles.emptySubtext}>Be the first to start running and claim territory!</Text>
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
  headerWrap: { position: 'relative', height: 140, marginBottom: 8 },
  headerImage: { width: '100%', height: '100%', backgroundColor: '#18181b' },
  headerImageOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(9,9,11,0.65)' },
  headerContent: { position: 'absolute', bottom: 16, left: 20 },
  title: { fontSize: 28, fontWeight: '900', color: '#f4f4f5', marginTop: 4 },
  headerSub: { color: '#a1a1aa', fontSize: 13, marginTop: 2 },
  listContent: { paddingHorizontal: 16, paddingBottom: 16 },
  card: {
    backgroundColor: '#18181b', borderRadius: 14, padding: 14, marginBottom: 8,
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#27272a',
  },
  cardMe: { borderColor: '#007AFF', backgroundColor: 'rgba(0,122,255,0.06)' },
  rankBadge: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: '#27272a',
    justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#3f3f46',
  },
  rankNumber: { color: '#71717a', fontSize: 15, fontWeight: '700' },
  info: { flex: 1, marginLeft: 14 },
  username: { color: '#f4f4f5', fontSize: 16, fontWeight: '700' },
  usernameMe: { color: '#007AFF' },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  stats: { color: '#71717a', fontSize: 12 },
  areaContainer: { alignItems: 'flex-end' },
  area: { color: '#f4f4f5', fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  areaMe: { color: '#007AFF' },
  areaLabel: { color: '#52525b', fontSize: 11, marginTop: 2 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyImage: { width: 160, height: 160, borderRadius: 80, marginBottom: 20, backgroundColor: '#18181b' },
  emptyText: { color: '#f4f4f5', fontSize: 18, fontWeight: '700' },
  emptySubtext: { color: '#71717a', fontSize: 14, marginTop: 6, textAlign: 'center' },
});
