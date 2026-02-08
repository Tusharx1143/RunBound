import React, { useRef, useCallback } from 'react';
import { StyleSheet, Platform } from 'react-native';
import { WebView } from 'react-native-webview';

type Territory = {
  id: string;
  user_id: string;
  username: string;
  geometry: any;
  area_sqm: number;
};

type GpsPoint = {
  lat: number;
  lng: number;
};

type Props = {
  onMapClick?: (point: GpsPoint) => void;
  onReady?: () => void;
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
var territoriesGroup=L.layerGroup().addTo(map);
var pathGroup=L.layerGroup().addTo(map);
var simGroup=L.layerGroup().addTo(map);
var userMarker=null;
var simMode=false;

function handleMessage(d){
  switch(d.type){
    case 'setTerritories':
      territoriesGroup.clearLayers();
      (d.territories||[]).forEach(function(t){
        var own=t.user_id===d.userId;
        var s=own?{fillColor:'#007AFF',fillOpacity:0.2,color:'#007AFF',weight:2}
                  :{fillColor:'#71717a',fillOpacity:0.15,color:'#71717a',weight:1};
        var layer=L.geoJSON(t.geometry,{style:function(){return s}});
        layer.bindPopup('<b>'+t.username+'</b><br>'+Math.round(t.area_sqm)+' m\\u00B2');
        layer.addTo(territoriesGroup);
      });
      break;
    case 'updatePath':
      pathGroup.clearLayers();
      var pts=d.points||[];
      if(pts.length>=2){
        var ll=pts.map(function(p){return[p.lat,p.lng]});
        L.polyline(ll,{color:'#FF3B30',weight:4,opacity:0.8}).addTo(pathGroup);
      }
      if(pts.length>0){
        var last=pts[pts.length-1];
        L.circleMarker([last.lat,last.lng],{radius:6,fillColor:'#FF3B30',fillOpacity:1,color:'#fff',weight:2}).addTo(pathGroup);
      }
      break;
    case 'centerMap':
      map.setView([d.lat,d.lng],d.zoom||map.getZoom());
      break;
    case 'setSimMode':
      simMode=d.enabled;
      simGroup.clearLayers();
      break;
    case 'showSimPath':
      simGroup.clearLayers();
      var sp=d.points||[];
      if(sp.length>=2){
        var sll=sp.map(function(p){return[p.lat,p.lng]});
        L.polyline(sll,{color:'#FFCC00',weight:3,opacity:0.6,dashArray:'8,8'}).addTo(simGroup);
      }
      sp.forEach(function(p,i){
        L.circleMarker([p.lat,p.lng],{radius:4,fillColor:'#FFCC00',fillOpacity:1,color:'#fff',weight:1}).addTo(simGroup);
      });
      break;
    case 'clearPath':
      pathGroup.clearLayers();
      break;
    case 'clearSim':
      simGroup.clearLayers();
      break;
  }
}

document.addEventListener('message',function(e){try{handleMessage(JSON.parse(e.data))}catch(x){}});
window.addEventListener('message',function(e){try{handleMessage(JSON.parse(e.data))}catch(x){}});

map.on('click',function(e){
  if(!simMode)return;
  L.circleMarker([e.latlng.lat,e.latlng.lng],{radius:5,fillColor:'#FFCC00',fillOpacity:1,color:'#fff',weight:1}).addTo(simGroup);
  try{window.ReactNativeWebView.postMessage(JSON.stringify({type:'mapClick',lat:e.latlng.lat,lng:e.latlng.lng}))}catch(x){}
});

try{window.ReactNativeWebView.postMessage(JSON.stringify({type:'ready'}))}catch(x){}
</script>
</body>
</html>
`;

export default function LeafletMap({ onMapClick, onReady }: Props) {
  const webViewRef = useRef<WebView>(null);

  const handleMessage = useCallback((event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'mapClick' && onMapClick) {
        onMapClick({ lat: data.lat, lng: data.lng });
      } else if (data.type === 'ready' && onReady) {
        onReady();
      }
    } catch (e) {}
  }, [onMapClick, onReady]);

  const sendMessage = useCallback((data: any) => {
    webViewRef.current?.injectJavaScript(`handleMessage(${JSON.stringify(data)});true;`);
  }, []);

  // Expose sendMessage via ref-like pattern
  React.useEffect(() => {
    (LeafletMap as any)._sendMessage = sendMessage;
    (LeafletMap as any)._ref = webViewRef;
  }, [sendMessage]);

  return (
    <WebView
      ref={webViewRef}
      testID="leaflet-map-webview"
      source={{ html: LEAFLET_HTML }}
      style={styles.map}
      originWhitelist={['*']}
      onMessage={handleMessage}
      javaScriptEnabled
      domStorageEnabled
      startInLoadingState={false}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      mixedContentMode="always"
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      webviewDebuggingEnabled={false}
      setSupportMultipleWindows={false}
    />
  );
}

// Static method to send messages
LeafletMap.sendMessage = (data: any) => {
  (LeafletMap as any)._ref?.current?.injectJavaScript(`handleMessage(${JSON.stringify(data)});true;`);
};

const styles = StyleSheet.create({
  map: { flex: 1, backgroundColor: '#09090b' },
});
