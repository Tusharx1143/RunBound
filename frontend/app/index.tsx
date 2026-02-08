import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView, Image, Dimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../utils/AuthContext';
import { Ionicons } from '@expo/vector-icons';

const { width: SCREEN_W } = Dimensions.get('window');

export default function AuthScreen() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { user, loading, login, register } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.replace('/(tabs)/map');
    }
  }, [user, loading]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  const handleSubmit = async () => {
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Email and password are required');
      return;
    }
    if (!isLogin && !username.trim()) {
      setError('Username is required');
      return;
    }
    setSubmitting(true);
    try {
      if (isLogin) {
        await login(email.trim(), password);
      } else {
        await register(email.trim(), password, username.trim());
      }
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Hero Image */}
          <View style={styles.heroWrap}>
            <Image
              source={{ uri: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?w=800&h=400&fit=crop&crop=center' }}
              style={styles.heroImage}
            />
            <View style={styles.heroOverlay} />
            <View style={styles.heroBadge}>
              <Ionicons name="navigate" size={20} color="#007AFF" />
            </View>
          </View>

          {/* Branding */}
          <View style={styles.header}>
            <Text style={styles.title}>RunBound</Text>
            <Text style={styles.subtitle}>Run. Claim. Conquer the map.</Text>
          </View>

          {/* Feature Pills */}
          <View style={styles.pillRow}>
            <View style={styles.pill}>
              <Ionicons name="map-outline" size={14} color="#007AFF" />
              <Text style={styles.pillText}>Territory</Text>
            </View>
            <View style={styles.pill}>
              <Ionicons name="footsteps-outline" size={14} color="#34C759" />
              <Text style={styles.pillText}>GPS Track</Text>
            </View>
            <View style={styles.pill}>
              <Ionicons name="trophy-outline" size={14} color="#FFCC00" />
              <Text style={styles.pillText}>Compete</Text>
            </View>
          </View>

          {/* Auth Form */}
          <View style={styles.form}>
            <View style={styles.tabRow}>
              <TouchableOpacity
                testID="auth-login-tab"
                style={[styles.tab, isLogin && styles.tabActive]}
                onPress={() => { setIsLogin(true); setError(''); }}
              >
                <Text style={[styles.tabText, isLogin && styles.tabTextActive]}>Login</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="auth-register-tab"
                style={[styles.tab, !isLogin && styles.tabActive]}
                onPress={() => { setIsLogin(false); setError(''); }}
              >
                <Text style={[styles.tabText, !isLogin && styles.tabTextActive]}>Register</Text>
              </TouchableOpacity>
            </View>

            {!isLogin && (
              <View style={styles.inputWrap}>
                <Ionicons name="person-outline" size={18} color="#71717a" style={styles.inputIcon} />
                <TextInput
                  testID="auth-username-input"
                  style={styles.input}
                  placeholder="Username"
                  placeholderTextColor="#52525b"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                />
              </View>
            )}

            <View style={styles.inputWrap}>
              <Ionicons name="mail-outline" size={18} color="#71717a" style={styles.inputIcon} />
              <TextInput
                testID="auth-email-input"
                style={styles.input}
                placeholder="Email"
                placeholderTextColor="#52525b"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <View style={styles.inputWrap}>
              <Ionicons name="lock-closed-outline" size={18} color="#71717a" style={styles.inputIcon} />
              <TextInput
                testID="auth-password-input"
                style={styles.input}
                placeholder="Password"
                placeholderTextColor="#52525b"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
            </View>

            {error ? (
              <View testID="auth-error-message" style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color="#FF3B30" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              testID="auth-submit-button"
              style={[styles.button, submitting && styles.buttonDisabled]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <View style={styles.btnInner}>
                  <Text style={styles.buttonText}>{isLogin ? 'Login' : 'Create Account'}</Text>
                  <Ionicons name="arrow-forward" size={20} color="#fff" />
                </View>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#09090b' },
  flex: { flex: 1 },
  loadingContainer: { flex: 1, backgroundColor: '#09090b', justifyContent: 'center', alignItems: 'center' },
  scrollContent: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 40 },
  heroWrap: { marginTop: 16, borderRadius: 20, overflow: 'hidden', height: 180, position: 'relative' },
  heroImage: { width: '100%', height: '100%', backgroundColor: '#18181b' },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(9,9,11,0.5)',
  },
  heroBadge: {
    position: 'absolute', bottom: 12, right: 12,
    width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,122,255,0.2)',
    justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(0,122,255,0.4)',
  },
  header: { marginTop: 24, marginBottom: 8 },
  title: { fontSize: 36, fontWeight: '900', color: '#f4f4f5', letterSpacing: -1 },
  subtitle: { fontSize: 16, color: '#a1a1aa', marginTop: 6 },
  pillRow: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 28 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#18181b', paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 20, borderWidth: 1, borderColor: '#27272a',
  },
  pillText: { color: '#a1a1aa', fontSize: 12, fontWeight: '600' },
  form: { width: '100%' },
  tabRow: { flexDirection: 'row', marginBottom: 20, backgroundColor: '#18181b', borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 10 },
  tabActive: { backgroundColor: '#007AFF' },
  tabText: { fontSize: 15, fontWeight: '700', color: '#71717a' },
  tabTextActive: { color: '#fff' },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#18181b', borderWidth: 1, borderColor: '#27272a',
    borderRadius: 12, marginBottom: 12, paddingHorizontal: 14,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, height: 50, color: '#f4f4f5', fontSize: 16 },
  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(255,59,48,0.1)', padding: 12, borderRadius: 12, marginBottom: 12,
    borderWidth: 1, borderColor: 'rgba(255,59,48,0.2)',
  },
  errorText: { color: '#FF3B30', fontSize: 14, flex: 1 },
  button: {
    height: 52, backgroundColor: '#007AFF', borderRadius: 14,
    justifyContent: 'center', alignItems: 'center', marginTop: 4,
    shadowColor: '#007AFF', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 8,
  },
  buttonDisabled: { opacity: 0.6 },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
