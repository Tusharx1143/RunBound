import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator,
  ScrollView, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useAuth } from '../../utils/AuthContext';
import { apiGet, apiPost } from '../../utils/api';

type GpsPoint = { lat: number; lng: number; timestamp?: string };

// Predefined simulation paths
const SIM_PATHS: Record<string, { name: string; desc: string; points: GpsPoint[] }> = {
  block: {
    name: 'City Block',
    desc: '~200m rectangle',
    points: [
      { lat: 37.7749, lng: -122.4194 }, { lat: 37.7752, lng: -122.4194 },
      { lat: 37.7755, lng: -122.4194 }, { lat: 37.7758, lng: -122.4194 },
      { lat: 37.7761, lng: -122.4190 }, { lat: 37.7761, lng: -122.4185 },
      { lat: 37.7761, lng: -122.4180 }, { lat: 37.7761, lng: -122.4175 },
      { lat: 37.7758, lng: -122.4175 }, { lat: 37.7755, lng: -122.4175 },
      { lat: 37.7752, lng: -122.4175 }, { lat: 37.7749, lng: -122.4175 },
      { lat: 37.7749, lng: -122.4180 }, { lat: 37.7749, lng: -122.4185 },
      { lat: 37.7749, lng: -122.4190 }, { lat: 37.7749, lng: -122.4194 },
    ],
  },
  park: {
    name: 'Park Loop',
    desc: '~400m oval',
    points: (() => {
      const pts: GpsPoint[] = [];
      const cx = -122.4862, cy = 37.7694;
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        pts.push({ lat: cy + 0.0015 * Math.sin(a), lng: cx + 0.002 * Math.cos(a) });
      }
      return pts;
    })(),
  },
  lshape: {
    name: 'L-Shape',
    desc: 'L-shaped path',
    points: [
      { lat: 37.7800, lng: -122.4100 }, { lat: 37.7803, lng: -122.4100 },
      { lat: 37.7806, lng: -122.4100 }, { lat: 37.7809, lng: -122.4100 },
      { lat: 37.7812, lng: -122.4100 }, { lat: 37.7815, lng: -122.4100 },
      { lat: 37.7815, lng: -122.4095 }, { lat: 37.7815, lng: -122.4090 },
      { lat: 37.7815, lng: -122.4085 }, { lat: 37.7815, lng: -122.4080 },
    ],
  },
};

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
var sg=L.layerGroup().addTo(map);
var simMode=false;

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
    case 'setSimMode':
      simMode=d.enabled;
      if(!d.enabled)sg.clearLayers();
      break;
    case 'showSimPath':
      sg.clearLayers();
      var sp=d.points||[];
      if(sp.length>=2){
        L.polyline(sp.map(function(p){return[p.lat,p.lng]}),{color:'#FFCC00',weight:3,opacity:0.6,dashArray:'8,8'}).addTo(sg);
      }
      sp.forEach(function(p){
        L.circleMarker([p.lat,p.lng],{radius:4,fillColor:'#FFCC00',fillOpacity:1,color:'#fff',weight:1}).addTo(sg);
      });
      break;
    case 'clearPath':pg.clearLayers();break;
    case 'clearSim':sg.clearLayers();break;
  }
}
document.addEventListener('message',function(e){try{handleMessage(JSON.parse(e.data))}catch(x){}});
window.addEventListener('message',function(e){try{handleMessage(JSON.parse(e.data))}catch(x){}});
map.on('click',function(e){
  if(!simMode)return;
  L.circleMarker([e.latlng.lat,e.latlng.lng],{radius:5,fillColor:'#FFCC00',fillOpacity:1,color:'#fff',weight:1}).addTo(sg);
  try{window.ReactNativeWebView.postMessage(JSON.stringify({type:'mapClick',lat:e.latlng.lat,lng:e.latlng.lng}))}catch(x){}
});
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
  const [simMode, setSimMode] = useState(true); // Default to sim mode for testing
  const [simSource, setSimSource] = useState<'predefined' | 'draw'>('predefined');
  const [selectedPath, setSelectedPath] = useState('block');
  const [drawnPoints, setDrawnPoints] = useState<GpsPoint[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [currentPath, setCurrentPath] = useState<GpsPoint[]>([]);
  const [territories, setTerritories] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [showSimPanel, setShowSimPanel] = useState(false);
  const simTimer = useRef<any>(null);
  const simIndex = useRef(0);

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

  // Update map when territories change
  useEffect(() => {
    if (mapReady && user) {
      send({ type: 'setTerritories', territories, userId: user.id });
    }
  }, [territories, mapReady, user, send]);

  // Update live path on map
  useEffect(() => {
    if (mapReady) {
      send({ type: 'updatePath', points: currentPath });
    }
  }, [currentPath, mapReady, send]);

  // Sim mode toggle
  useEffect(() => {
    if (mapReady) {
      send({ type: 'setSimMode', enabled: simMode });
    }
  }, [simMode, mapReady, send]);

  // Show selected predefined path on map
  useEffect(() => {
    if (mapReady && simMode && simSource === 'predefined') {
      const path = SIM_PATHS[selectedPath];
      if (path) {
        send({ type: 'showSimPath', points: path.points });
        const c = path.points[Math.floor(path.points.length / 2)];
        send({ type: 'centerMap', lat: c.lat, lng: c.lng, zoom: 16 });
      }
    }
  }, [selectedPath, mapReady, simMode, simSource, send]);

  // Show drawn points on map
  useEffect(() => {
    if (mapReady && simMode && simSource === 'draw') {
      send({ type: 'showSimPath', points: drawnPoints });
    }
  }, [drawnPoints, mapReady, simMode, simSource, send]);

  const handleMapMessage = useCallback((event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'ready') {
        setMapReady(true);
      } else if (data.type === 'mapClick' && simMode && simSource === 'draw' && !isRunning) {
        setDrawnPoints(prev => [...prev, { lat: data.lat, lng: data.lng }]);
      }
    } catch (e) {}
  }, [simMode, simSource, isRunning]);

  // Start a real GPS run
  const startRealRun = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Location permission is required to track your run.');
      return;
    }
    setCurrentPath([]);
    setIsRunning(true);
    send({ type: 'clearSim' });

    locationSub.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 2000 },
      (loc) => {
        const pt: GpsPoint = {
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
          timestamp: new Date(loc.timestamp).toISOString(),
        };
        setCurrentPath(prev => {
          const next = [...prev, pt];
          return next;
        });
        send({ type: 'centerMap', lat: pt.lat, lng: pt.lng });
      }
    );
  };

  // Start a simulation run
  const startSimRun = () => {
    const points = simSource === 'predefined' ? SIM_PATHS[selectedPath]?.points : drawnPoints;
    if (!points || points.length < 2) {
      Alert.alert('Not enough points', 'Need at least 2 points for a run.');
      return;
    }
    setCurrentPath([]);
    setIsRunning(true);
    simIndex.current = 0;
    send({ type: 'clearSim' });

    // Replay points at 300ms intervals
    simTimer.current = setInterval(() => {
      if (simIndex.current >= points.length) {
        clearInterval(simTimer.current);
        // Auto-stop after replay
        finishRun(points);
        return;
      }
      const pt = { ...points[simIndex.current], timestamp: new Date().toISOString() };
      setCurrentPath(prev => [...prev, pt]);
      send({ type: 'centerMap', lat: pt.lat, lng: pt.lng });
      simIndex.current++;
    }, 300);
  };

  // Finish a run and submit to backend
  const finishRun = async (overridePoints?: GpsPoint[]) => {
    // Stop tracking
    if (locationSub.current) {
      locationSub.current.remove();
      locationSub.current = null;
    }
    if (simTimer.current) {
      clearInterval(simTimer.current);
      simTimer.current = null;
    }

    const points = overridePoints || currentPath;
    if (points.length < 2) {
      Alert.alert('Too few points', 'Need at least 2 GPS points to create territory.');
      setIsRunning(false);
      setCurrentPath([]);
      return;
    }

    setSubmitting(true);
    const res = await apiPost('/runs', {
      points: points.map(p => ({ lat: p.lat, lng: p.lng, timestamp: p.timestamp || new Date().toISOString() })),
    });
    setSubmitting(false);
    setIsRunning(false);

    if (res.ok) {
      Alert.alert('Territory Claimed!', `Area: ${Math.round(res.data.area_sqm)} m²`);
      send({ type: 'clearPath' });
      setCurrentPath([]);
      loadTerritories();
    } else {
      Alert.alert('Error', res.data?.detail || 'Failed to create territory');
    }
  };

  const stopRun = () => {
    finishRun();
  };

  const startRun = () => {
    if (simMode) {
      startSimRun();
    } else {
      startRealRun();
    }
  };

  return (
    <View style={styles.container}>
      {/* Map */}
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

      {/* Sim Mode Banner */}
      {simMode && (
        <View testID="sim-mode-banner" style={styles.simBanner}>
          <Ionicons name="cube-outline" size={16} color="#FFCC00" />
          <Text style={styles.simBannerText}>GPS SIMULATION MODE</Text>
        </View>
      )}

      {/* Top Controls */}
      <SafeAreaView style={styles.topControls} edges={['top']}>
        <View style={styles.topRow}>
          <TouchableOpacity
            testID="toggle-sim-mode"
            style={[styles.modeBtn, simMode && styles.modeBtnActive]}
            onPress={() => { if (!isRunning) setSimMode(!simMode); }}
            disabled={isRunning}
          >
            <Ionicons name={simMode ? 'cube' : 'navigate'} size={18} color={simMode ? '#FFCC00' : '#f4f4f5'} />
            <Text style={[styles.modeBtnText, simMode && { color: '#FFCC00' }]}>
              {simMode ? 'SIM' : 'GPS'}
            </Text>
          </TouchableOpacity>

          {simMode && !isRunning && (
            <TouchableOpacity
              testID="sim-settings-btn"
              style={styles.modeBtn}
              onPress={() => setShowSimPanel(!showSimPanel)}
            >
              <Ionicons name="settings-outline" size={18} color="#f4f4f5" />
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>

      {/* Sim Settings Panel */}
      {showSimPanel && simMode && !isRunning && (
        <View testID="sim-panel" style={styles.simPanel}>
          <Text style={styles.simPanelTitle}>Simulation Source</Text>
          <View style={styles.simToggleRow}>
            <TouchableOpacity
              testID="sim-source-predefined"
              style={[styles.simToggle, simSource === 'predefined' && styles.simToggleActive]}
              onPress={() => { setSimSource('predefined'); setDrawnPoints([]); send({ type: 'clearSim' }); }}
            >
              <Text style={[styles.simToggleText, simSource === 'predefined' && styles.simToggleTextActive]}>Predefined</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="sim-source-draw"
              style={[styles.simToggle, simSource === 'draw' && styles.simToggleActive]}
              onPress={() => { setSimSource('draw'); send({ type: 'setSimMode', enabled: true }); }}
            >
              <Text style={[styles.simToggleText, simSource === 'draw' && styles.simToggleTextActive]}>Draw on Map</Text>
            </TouchableOpacity>
          </View>

          {simSource === 'predefined' && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pathList}>
              {Object.entries(SIM_PATHS).map(([key, path]) => (
                <TouchableOpacity
                  key={key}
                  testID={`sim-path-${key}`}
                  style={[styles.pathCard, selectedPath === key && styles.pathCardActive]}
                  onPress={() => setSelectedPath(key)}
                >
                  <Text style={[styles.pathName, selectedPath === key && { color: '#007AFF' }]}>{path.name}</Text>
                  <Text style={styles.pathDesc}>{path.desc}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          {simSource === 'draw' && (
            <View style={styles.drawInfo}>
              <Text style={styles.drawInfoText}>Tap on the map to add waypoints ({drawnPoints.length} points)</Text>
              {drawnPoints.length > 0 && (
                <TouchableOpacity
                  testID="clear-drawn-points"
                  onPress={() => { setDrawnPoints([]); send({ type: 'clearSim' }); }}
                >
                  <Text style={styles.clearText}>Clear</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      )}

      {/* Run Stats HUD */}
      {isRunning && (
        <View testID="run-hud" style={styles.hud}>
          <View style={styles.hudItem}>
            <Text style={styles.hudLabel}>Points</Text>
            <Text style={styles.hudValue}>{currentPath.length}</Text>
          </View>
          <View style={styles.hudDivider} />
          <View style={styles.hudItem}>
            <Text style={styles.hudLabel}>Mode</Text>
            <Text style={[styles.hudValue, simMode && { color: '#FFCC00' }]}>{simMode ? 'SIM' : 'GPS'}</Text>
          </View>
        </View>
      )}

      {/* Bottom Action Button */}
      <SafeAreaView style={styles.bottomControls} edges={['bottom']}>
        {!isRunning ? (
          <TouchableOpacity
            testID="start-run-btn"
            style={styles.startBtn}
            onPress={startRun}
          >
            <Ionicons name="play" size={24} color="#fff" />
            <Text style={styles.startBtnText}>
              {simMode ? 'Start Sim Run' : 'Start Run'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            testID="stop-run-btn"
            style={[styles.startBtn, styles.stopBtn]}
            onPress={stopRun}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="stop" size={24} color="#fff" />
                <Text style={styles.startBtnText}>Stop Run</Text>
              </>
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
  simBanner: {
    position: 'absolute', top: 0, left: 0, right: 0,
    backgroundColor: 'rgba(255,204,0,0.15)', flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', paddingVertical: 4,
    paddingTop: Platform.OS === 'ios' ? 50 : 30,
  },
  simBannerText: { color: '#FFCC00', fontSize: 12, fontWeight: '700', marginLeft: 6, letterSpacing: 1 },
  topControls: { position: 'absolute', top: 0, left: 0, right: 0 },
  topRow: {
    flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 12,
    paddingTop: simMode ? 24 : 8, gap: 8,
  },
  modeBtn: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(9,9,11,0.8)',
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, gap: 6,
  },
  modeBtnActive: { borderWidth: 1, borderColor: 'rgba(255,204,0,0.4)' },
  modeBtnText: { color: '#f4f4f5', fontSize: 13, fontWeight: '700' },
  simPanel: {
    position: 'absolute', top: Platform.OS === 'ios' ? 110 : 90, left: 12, right: 12,
    backgroundColor: 'rgba(24,24,27,0.95)', borderRadius: 12, padding: 16,
    borderWidth: 1, borderColor: '#27272a',
  },
  simPanelTitle: { color: '#f4f4f5', fontSize: 16, fontWeight: '700', marginBottom: 12 },
  simToggleRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  simToggle: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 6, backgroundColor: '#27272a' },
  simToggleActive: { backgroundColor: '#007AFF' },
  simToggleText: { color: '#a1a1aa', fontSize: 14, fontWeight: '600' },
  simToggleTextActive: { color: '#fff' },
  pathList: { flexDirection: 'row' },
  pathCard: {
    backgroundColor: '#27272a', borderRadius: 8, padding: 12, marginRight: 8,
    minWidth: 120, borderWidth: 1, borderColor: '#27272a',
  },
  pathCardActive: { borderColor: '#007AFF' },
  pathName: { color: '#f4f4f5', fontSize: 14, fontWeight: '600' },
  pathDesc: { color: '#71717a', fontSize: 12, marginTop: 4 },
  drawInfo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  drawInfoText: { color: '#a1a1aa', fontSize: 13 },
  clearText: { color: '#FF3B30', fontSize: 13, fontWeight: '600' },
  hud: {
    position: 'absolute', top: Platform.OS === 'ios' ? 110 : 90, left: 12,
    backgroundColor: 'rgba(9,9,11,0.85)', borderRadius: 8, padding: 12,
    flexDirection: 'row', alignItems: 'center',
  },
  hudItem: { alignItems: 'center', paddingHorizontal: 12 },
  hudLabel: { color: '#71717a', fontSize: 11, fontWeight: '600', letterSpacing: 0.5 },
  hudValue: { color: '#f4f4f5', fontSize: 20, fontWeight: '700', marginTop: 2 },
  hudDivider: { width: 1, height: 30, backgroundColor: '#27272a' },
  bottomControls: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 16, paddingBottom: 8 },
  startBtn: {
    backgroundColor: '#007AFF', borderRadius: 12, height: 56,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  stopBtn: { backgroundColor: '#FF3B30' },
  startBtnText: { color: '#fff', fontSize: 18, fontWeight: '700' },
});
