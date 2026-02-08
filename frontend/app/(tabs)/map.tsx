import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator,
  Platform, Image
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useAuth } from '../../utils/AuthContext';
import { apiGet, apiPost } from '../../utils/api';

type GpsPoint = { lat: number; lng: number; timestamp?: string };

const LEAFLET_HTML = `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body,#map{width:100%;height:100%;background:#09090b}
.leaflet-control-attribution{display:none!important}
</style>
</head>
<body>
<div id="map"></div>
<script>
var map=L.map('map',{zoomControl:false,attributionControl:false}).setView([37.7749,-122.4194],15);
L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',{maxZoom:19}).addTo(map);
var tg=L.layerGroup().addTo(map);
var pg=L.layerGroup().addTo(map);

function handleMessage(d){
  switch(d.type){
    case 'setTerritories':
      tg.clearLayers();
      (d.territories||[]).forEach(function(t){
        var own=t.user_id===d.userId;
        var s=own?{fillColor:'#007AFF',fillOpacity:0.25,color:'#007AFF',weight:2}
                  :{fillColor:'#71717a',fillOpacity:0.15,color:'#71717a',weight:1};
        L.geoJSON(t.geometry,{style:function(){return s}})
         .bindPopup('<b>'+t.username+'</b><br>'+Math.round(t.area_sqm)+' m\\u00B2')
         .addTo(tg);
      });
      break;
    case 'updatePath':
      pg.clearLayers();
      var pts=d.points||[];
      if(pts.length>=2){
        L.polyline(pts.map(function(p){return[p.lat,p.lng]}),{color:'#FF3B30',weight:4,opacity:0.8}).addTo(pg);
      }
      if(pts.length>0){
        var last=pts[pts.length-1];
        L.circleMarker([last.lat,last.lng],{radius:6,fillColor:'#FF3B30',fillOpacity:1,color:'#fff',weight:2}).addTo(pg);
      }
      break;
    case 'centerMap':
      map.setView([d.lat,d.lng],d.zoom||map.getZoom());
      break;
    case 'clearPath':pg.clearLayers();break;
  }
}
document.addEventListener('message',function(e){try{handleMessage(JSON.parse(e.data))}catch(x){}});
window.addEventListener('message',function(e){try{handleMessage(JSON.parse(e.data))}catch(x){}});
try{window.ReactNativeWebView.postMessage(JSON.stringify({type:'ready'}))}catch(x){}
</script>
</body>
</html>
`;

export default function MapScreen() {
  const { user } = useAuth();
  const webRef = useRef<WebView>(null);
  const locationSub = useRef<Location.LocationSubscription | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [currentPath, setCurrentPath] = useState<GpsPoint[]>([]);
  const [territories, setTerritories] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [duration, setDuration] = useState(0);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const timerRef = useRef<any>(null);
  const startTimeRef = useRef<number>(0);

  const send = useCallback((data: any) => {
    webRef.current?.injectJavaScript(`handleMessage(${JSON.stringify(data)});true;`);
  }, []);

  // Load territories
  const loadTerritories = useCallback(async () => {
    const res = await apiGet('/territories');
    if (res.ok) {
      setTerritories(res.data);
      if (mapReady && user) {
        send({ type: 'setTerritories', territories: res.data, userId: user.id });
      }
    }
  }, [mapReady, user, send]);

  useEffect(() => {
    if (mapReady) loadTerritories();
  }, [mapReady]);

  useEffect(() => {
    if (mapReady && user) {
      send({ type: 'setTerritories', territories, userId: user.id });
    }
  }, [territories, mapReady, user, send]);

  useEffect(() => {
    if (mapReady) {
      send({ type: 'updatePath', points: currentPath });
    }
  }, [currentPath, mapReady, send]);

  // Check permission on mount
  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setHasPermission(status === 'granted');
      if (status === 'granted') {
        try {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          if (mapReady) {
            send({ type: 'centerMap', lat: loc.coords.latitude, lng: loc.coords.longitude, zoom: 16 });
          }
        } catch (e) {}
      }
    })();
  }, [mapReady]);

  const handleMapMessage = useCallback((event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'ready') setMapReady(true);
    } catch (e) {}
  }, []);

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const calcDistance = (pts: GpsPoint[]) => {
    let dist = 0;
    for (let i = 1; i < pts.length; i++) {
      const R = 6371000;
      const dLat = (pts[i].lat - pts[i-1].lat) * Math.PI / 180;
      const dLng = (pts[i].lng - pts[i-1].lng) * Math.PI / 180;
      const a = Math.sin(dLat/2)**2 + Math.cos(pts[i-1].lat*Math.PI/180)*Math.cos(pts[i].lat*Math.PI/180)*Math.sin(dLng/2)**2;
      dist += R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    }
    return dist;
  };

  const startRun = async () => {
    if (hasPermission === false) {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Enable location access to track your run and claim territory.');
        return;
      }
      setHasPermission(true);
    }

    setCurrentPath([]);
    setDuration(0);
    setIsRunning(true);
    startTimeRef.current = Date.now();

    timerRef.current = setInterval(() => {
      setDuration(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);

    locationSub.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 2000 },
      (loc) => {
        const pt: GpsPoint = {
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
          timestamp: new Date(loc.timestamp).toISOString(),
        };
        setCurrentPath(prev => [...prev, pt]);
        send({ type: 'centerMap', lat: pt.lat, lng: pt.lng });
      }
    );
  };

  const stopRun = async () => {
    if (locationSub.current) {
      locationSub.current.remove();
      locationSub.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (currentPath.length < 2) {
      Alert.alert('Too Short', 'Move more to create a territory! Need at least 2 GPS points.');
      setIsRunning(false);
      setCurrentPath([]);
      return;
    }

    setSubmitting(true);
    const res = await apiPost('/runs', {
      points: currentPath.map(p => ({ lat: p.lat, lng: p.lng, timestamp: p.timestamp || new Date().toISOString() })),
    });
    setSubmitting(false);
    setIsRunning(false);

    if (res.ok) {
      const area = Math.round(res.data.area_sqm);
      Alert.alert('Territory Claimed!', `You conquered ${area} m² of new territory!`);
      send({ type: 'clearPath' });
      setCurrentPath([]);
      loadTerritories();
    } else {
      Alert.alert('Error', res.data?.detail || 'Failed to create territory');
    }
  };

  const distance = calcDistance(currentPath);

  return (
    <View style={styles.container}>
      <WebView
        ref={webRef}
        testID="map-webview"
        source={{ html: LEAFLET_HTML }}
        style={styles.map}
        originWhitelist={['*']}
        onMessage={handleMapMessage}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        mixedContentMode="always"
      />

      {/* Top HUD */}
      {!isRunning && territories.length === 0 && (
        <SafeAreaView style={styles.emptyOverlay} edges={['top']}>
          <View style={styles.emptyCard}>
            <Image
              source={{ uri: 'https://images.unsplash.com/photo-1461896836934-bd45ba8fcf9b?w=400&h=200&fit=crop' }}
              style={styles.emptyImage}
            />
            <View style={styles.emptyContent}>
              <Text style={styles.emptyTitle}>Start Your Conquest</Text>
              <Text style={styles.emptySubtitle}>Run outside to claim your first territory on the map</Text>
            </View>
          </View>
        </SafeAreaView>
      )}

      {/* Run Stats HUD */}
      {isRunning && (
        <SafeAreaView style={styles.hudContainer} edges={['top']}>
          <View style={styles.hud}>
            <View style={styles.hudItem}>
              <Ionicons name="time-outline" size={16} color="#007AFF" />
              <Text style={styles.hudValue}>{formatDuration(duration)}</Text>
              <Text style={styles.hudLabel}>Time</Text>
            </View>
            <View style={styles.hudDivider} />
            <View style={styles.hudItem}>
              <Ionicons name="footsteps-outline" size={16} color="#34C759" />
              <Text style={styles.hudValue}>{distance < 1000 ? `${Math.round(distance)}m` : `${(distance/1000).toFixed(2)}km`}</Text>
              <Text style={styles.hudLabel}>Distance</Text>
            </View>
            <View style={styles.hudDivider} />
            <View style={styles.hudItem}>
              <Ionicons name="location-outline" size={16} color="#FF3B30" />
              <Text style={styles.hudValue}>{currentPath.length}</Text>
              <Text style={styles.hudLabel}>Points</Text>
            </View>
          </View>
        </SafeAreaView>
      )}

      {/* Bottom Action */}
      <SafeAreaView style={styles.bottomControls} edges={['bottom']}>
        {!isRunning ? (
          <TouchableOpacity
            testID="start-run-btn"
            style={styles.startBtn}
            onPress={startRun}
            activeOpacity={0.8}
          >
            <View style={styles.startBtnInner}>
              <View style={styles.playIcon}>
                <Ionicons name="play" size={28} color="#fff" />
              </View>
              <View style={styles.startBtnTextWrap}>
                <Text style={styles.startBtnTitle}>Start Run</Text>
                <Text style={styles.startBtnSub}>Track GPS to claim territory</Text>
              </View>
            </View>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            testID="stop-run-btn"
            style={styles.stopBtn}
            onPress={stopRun}
            disabled={submitting}
            activeOpacity={0.8}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" size="large" />
            ) : (
              <View style={styles.startBtnInner}>
                <View style={[styles.playIcon, { backgroundColor: '#FF3B30' }]}>
                  <Ionicons name="stop" size={28} color="#fff" />
                </View>
                <View style={styles.startBtnTextWrap}>
                  <Text style={styles.startBtnTitle}>Stop & Claim</Text>
                  <Text style={styles.startBtnSub}>End run and create territory</Text>
                </View>
              </View>
            )}
          </TouchableOpacity>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#09090b' },
  map: { flex: 1 },
  emptyOverlay: { position: 'absolute', top: 0, left: 0, right: 0 },
  emptyCard: {
    margin: 12, backgroundColor: 'rgba(24,24,27,0.95)', borderRadius: 16,
    overflow: 'hidden', borderWidth: 1, borderColor: '#27272a',
  },
  emptyImage: { width: '100%', height: 120, backgroundColor: '#18181b' },
  emptyContent: { padding: 16 },
  emptyTitle: { color: '#f4f4f5', fontSize: 18, fontWeight: '700' },
  emptySubtitle: { color: '#a1a1aa', fontSize: 14, marginTop: 4 },
  hudContainer: { position: 'absolute', top: 0, left: 0, right: 0 },
  hud: {
    margin: 12, backgroundColor: 'rgba(9,9,11,0.9)', borderRadius: 16,
    padding: 16, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: '#27272a',
  },
  hudItem: { flex: 1, alignItems: 'center' },
  hudValue: { color: '#f4f4f5', fontSize: 22, fontWeight: '800', marginTop: 4 },
  hudLabel: { color: '#71717a', fontSize: 11, fontWeight: '600', marginTop: 2, letterSpacing: 0.5 },
  hudDivider: { width: 1, height: 40, backgroundColor: '#27272a' },
  bottomControls: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 16, paddingBottom: 8 },
  startBtn: {
    backgroundColor: '#007AFF', borderRadius: 16, paddingVertical: 16, paddingHorizontal: 20,
    shadowColor: '#007AFF', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 8,
  },
  stopBtn: {
    backgroundColor: '#FF3B30', borderRadius: 16, paddingVertical: 16, paddingHorizontal: 20,
    shadowColor: '#FF3B30', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 8,
  },
  startBtnInner: { flexDirection: 'row', alignItems: 'center' },
  playIcon: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center', alignItems: 'center',
  },
  startBtnTextWrap: { marginLeft: 16 },
  startBtnTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  startBtnSub: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 2 },
});
