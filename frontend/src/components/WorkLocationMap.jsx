import React, { useState, useRef, useEffect } from 'react';
import { MapContainer, TileLayer, Marker as LeafletMarker, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix leaflet default marker icon issue
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: require('leaflet/dist/images/marker-icon-2x.png'),
  iconUrl: require('leaflet/dist/images/marker-icon.png'),
  shadowUrl: require('leaflet/dist/images/marker-shadow.png'),
});

// Create custom div icons for markers
const createCustomIcon = (color, emoji, isAnimated = false) => {
  return L.divIcon({
    className: 'custom-marker',
    html: `
      <div class="relative group">
        ${isAnimated ? `<div class="absolute inset-0 bg-${color}-400 rounded-full blur-lg opacity-60 animate-pulse" style="width: 40px; height: 40px; top: -10px; left: -10px;"></div>` : ''}
        <div class="relative bg-gradient-to-br from-${color}-500 to-${color}-600 rounded-full w-10 h-10 flex items-center justify-center shadow-xl border-4 border-white transform transition-transform group-hover:scale-110 ${isAnimated ? 'animate-bounce' : ''}">
          <span class="text-white text-lg">${emoji}</span>
        </div>
        <div class="absolute left-1/2 -translate-x-1/2 top-full w-0 h-0 border-l-[8px] border-r-[8px] border-t-[12px] border-l-transparent border-r-transparent border-t-${color}-600"></div>
      </div>
    `,
    iconSize: [40, 40],
    iconAnchor: [20, 45],
  });
};

// Component to handle map centering
const CenterControl = ({ center, zoom = 14 }) => {
  const map = useMap();
  
  useEffect(() => {
    if (center && center.lat && center.lng) {
      map.setView([center.lat, center.lng], zoom, { animate: true });
    }
  }, [center, zoom, map]);
  
  return null;
};

// Component to fit map bounds to show multiple points
const FitBoundsControl = ({ points }) => {
  const map = useMap();
  
  useEffect(() => {
    if (points && points.length > 0) {
      const validPoints = points.filter(p => p && p.lat && p.lng);
      if (validPoints.length > 0) {
        const bounds = validPoints.map(p => [p.lat, p.lng]);
        map.fitBounds(bounds, { padding: [50, 50] });
      }
    }
  }, [points, map]);
  
  return null;
};

// Calculate distance between two points in km
const calculateDistance = (loc1, loc2) => {
  const R = 6371; // Earth's radius in km
  const dLat = (loc2.lat - loc1.lat) * Math.PI / 180;
  const dLon = (loc2.lng - loc1.lng) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(loc1.lat * Math.PI / 180) * Math.cos(loc2.lat * Math.PI / 180) *
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

// Color palette for laps
const LAP_COLORS = [
  '#3B82F6', // blue
  '#10B981', // green
  '#F59E0B', // amber
  '#EF4444', // red
  '#8B5CF6', // purple
  '#EC4899', // pink
  '#06B6D4', // cyan
  '#F97316', // orange
];

const WorkLocationMap = ({ startLocation, endLocation, currentLocation, trail = [], isWorking = false, laps = [], currentLiveTrail = null, isLiveWorking = false }) => {
  const mapRef = useRef();
  const [selectedLapIndex, setSelectedLapIndex] = useState(null); // Track which lap is focused
  const [mapCenter, setMapCenter] = useState(null);
  
  // Determine initial center based on what data we have
  const [center] = useState(() => {
    if (laps && laps.length > 0) {
      // Try to get startLocation from first lap
      const firstLap = laps[0];
      if (firstLap.startLocation && firstLap.startLocation.lat) {
        return firstLap.startLocation;
      }
    }
    if (currentLocation) return currentLocation;
    if (startLocation) return startLocation;
    // No default location - let map decide based on available data
    return null;
  });

  const handleShowMyLocation = () => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLoc = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy
        };
        setMapCenter(userLoc);
      },
      (error) => {
        console.error('Geolocation error:', error);
        let errorMessage = 'Could not get your location. ';
        
        switch(error.code) {
          case 1:
            errorMessage += 'Please enable location permission in your browser.';
            break;
          case 2:
            errorMessage += 'Location service is unavailable.';
            break;
          case 3:
            errorMessage += 'Location request timed out.';
            break;
          default:
            errorMessage += 'Please enable location services.';
        }
        
        alert(errorMessage);
      },
      {
        enableHighAccuracy: true,
        timeout: 30000,
        maximumAge: 60000
      }
    );
  };
  
  // Handle lap click - center on that lap
  const handleLapClick = (lap, index) => {
    setSelectedLapIndex(index);
    
    // Center on lap start location
    if (lap.startLocation && lap.startLocation.lat && lap.startLocation.lng) {
      setMapCenter({ lat: lap.startLocation.lat, lng: lap.startLocation.lng });
    }
  };

  // Check if start and end are very close (within 100 meters)
  const areLocationsClose = startLocation && endLocation 
    ? calculateDistance(startLocation, endLocation) < 0.1 
    : false;

  // If locations are too close, offset the end marker slightly
  const getEndLocationWithOffset = () => {
    if (!endLocation) return null;
    if (!areLocationsClose) return endLocation;
    
    // Offset by ~50 meters (approximately 0.0005 degrees)
    return {
      lat: endLocation.lat + 0.0005,
      lng: endLocation.lng + 0.0005,
      timestamp: endLocation.timestamp
    };
  };

  const endLocationDisplay = getEndLocationWithOffset();

  // Create route coordinates
  // If working: from start to current location
  // If completed: from start to end
  let routeCoordinates = [];
  if (isWorking && startLocation && currentLocation) {
    routeCoordinates = [[startLocation.lat, startLocation.lng], [currentLocation.lat, currentLocation.lng]];
  } else if (!isWorking && startLocation && endLocation) {
    routeCoordinates = [[startLocation.lat, startLocation.lng], [endLocation.lat, endLocation.lng]];
  }

  // Don't render map if no center location available
  if (!center || !center.lat || !center.lng) {
    return (
      <div className="h-full flex items-center justify-center bg-gray-100 rounded-lg">
        <div className="text-center text-gray-500">
          <div className="text-2xl mb-2">📍</div>
          <p className="text-sm">No location data available</p>
          <p className="text-xs text-gray-400">Location will appear when work sessions have GPS data</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl overflow-hidden shadow-2xl z-0" style={{ height: '500px', width: '100%' }}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={13}
        style={{ height: '100%', width: '100%', zIndex: 0 }}
        ref={mapRef}
        zoomControl={false}
      >
        {/* Modern Mapbox-style tiles */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          maxZoom={19}
        />

        {/* If laps provided, show them with different colors */}
        {laps && laps.length > 0 ? (
          <>
            {laps.map((lap, index) => {
              const color = LAP_COLORS[index % LAP_COLORS.length];
              const startLoc = lap.startLocation;
              const endLoc = lap.endLocation;
              const lapTrail = lap.trail || [];
              
              // Highlight selected lap
              const isSelected = selectedLapIndex === index;
              
              return (
                <React.Fragment key={index}>
                  {/* Lap trail/path */}
                  {lapTrail.length > 1 ? (
                    <Polyline
                      positions={lapTrail.map(point => [point.lat, point.lng])}
                      pathOptions={{
                        color: color,
                        weight: isSelected ? 6 : 4,
                        opacity: isSelected ? 1 : 0.7,
                      }}
                    />
                  ) : (
                    /* Draw straight line between start and end if no trail */
                    startLoc && endLoc && startLoc.lat && startLoc.lng && endLoc.lat && endLoc.lng && (
                      <Polyline
                        positions={[[startLoc.lat, startLoc.lng], [endLoc.lat, endLoc.lng]]}
                        pathOptions={{
                          color: color,
                          weight: isSelected ? 6 : 4,
                          opacity: isSelected ? 1 : 0.7,
                          dashArray: '10, 10'
                        }}
                      />
                    )
                  )}
                  
                  {/* Start marker */}
                  {startLoc && startLoc.lat && startLoc.lng && (
                    <LeafletMarker
                      position={[startLoc.lat, startLoc.lng]}
                      icon={L.divIcon({
                        className: 'custom-marker',
                        html: `<div style="background-color: ${color}; width: ${isSelected ? '34px' : '28px'}; height: ${isSelected ? '34px' : '28px'}; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 8px rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: ${isSelected ? '14px' : '12px'};">${index + 1}</div>`,
                        iconSize: [isSelected ? 34 : 28, isSelected ? 34 : 28],
                        iconAnchor: [isSelected ? 17 : 14, isSelected ? 17 : 14]
                      })}
                    />
                  )}
                  
                  {/* End marker */}
                  {endLoc && endLoc.lat && endLoc.lng && (
                    <LeafletMarker
                      position={[endLoc.lat, endLoc.lng]}
                      icon={L.divIcon({
                        className: 'custom-marker',
                        html: `<div style="background-color: ${color}; width: ${isSelected ? '26px' : '22px'}; height: ${isSelected ? '26px' : '22px'}; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 6px rgba(0,0,0,0.4);"></div>`,
                        iconSize: [isSelected ? 26 : 22, isSelected ? 26 : 22],
                        iconAnchor: [isSelected ? 13 : 11, isSelected ? 13 : 11]
                      })}
                    />
                  )}
                </React.Fragment>
              );
            })}
            
            {/* Add current live trail if user is actively working */}
            {isLiveWorking && currentLiveTrail && currentLiveTrail.length > 0 && (
              <React.Fragment key="live-trail">
                {/* Live trail path in animated green */}
                {currentLiveTrail.length > 1 && (
                  <Polyline
                    positions={currentLiveTrail.map(point => [point.lat, point.lng])}
                    pathOptions={{
                      color: '#10B981',
                      weight: 5,
                      opacity: 0.8,
                      dashArray: '10, 10',
                      className: 'animate-pulse'
                    }}
                  />
                )}
                
                {/* Start marker for current live session */}
                {currentLiveTrail[0] && (
                  <LeafletMarker
                    position={[currentLiveTrail[0].lat, currentLiveTrail[0].lng]}
                    icon={createCustomIcon('green', '▶️')}
                  />
                )}
                
                {/* Current/Live location marker (animated) */}
                {currentLiveTrail.length > 0 && (
                  <LeafletMarker
                    position={[
                      currentLiveTrail[currentLiveTrail.length - 1].lat,
                      currentLiveTrail[currentLiveTrail.length - 1].lng
                    ]}
                    icon={createCustomIcon('green', '📍', true)}
                  />
                )}
              </React.Fragment>
            )}
          </>
        ) : (
          <>
            {/* Original single session view */}
            {/* Route line - dashed blue line */}
            {routeCoordinates.length > 0 && (
              <Polyline
                positions={routeCoordinates}
                pathOptions={{
                  color: isWorking ? '#10B981' : '#3B82F6',
                  weight: 3,
                  opacity: 0.7,
                  dashArray: isWorking ? '5, 5' : '10, 10',
                }}
              />
            )}

            {/* ALWAYS show Start Location Marker - Blue */}
            {startLocation && (
              <LeafletMarker
                position={[startLocation.lat, startLocation.lng]}
                icon={createCustomIcon('blue', '🏁')}
              />
            )}

            {/* Show End Location Marker ONLY when NOT working - Red */}
            {endLocationDisplay && !isWorking && (
              <LeafletMarker
                position={[endLocationDisplay.lat, endLocationDisplay.lng]}
                icon={createCustomIcon('red', '🏁')}
              />
            )}

            {/* Current Location Marker - only when actively working */}
            {currentLocation && isWorking && (
              <LeafletMarker
                position={[currentLocation.lat, currentLocation.lng]}
                icon={createCustomIcon('green', '📍', true)}
              />
            )}
          </>
        )}

        {/* Map centering controls */}
        {mapCenter ? (
          <CenterControl center={mapCenter} zoom={15} />
        ) : laps && laps.length > 0 ? (
          <FitBoundsControl points={laps.flatMap(lap => [lap.startLocation, lap.endLocation]).filter(Boolean)} />
        ) : (
          <CenterControl center={currentLocation || startLocation} zoom={14} />
        )}
      </MapContainer>

      {/* Show My Location Button - Just centers map */}
      <button
        onClick={handleShowMyLocation}
        className="absolute top-4 right-4 z-10 bg-white hover:bg-blue-50 text-gray-800 font-bold py-3 px-6 rounded-full shadow-2xl border-2 border-blue-300 transition-all hover:scale-105 hover:shadow-blue-200 flex items-center gap-2 backdrop-blur-sm"
      >
        <span className="text-2xl">📍</span>
        <span className="text-sm">My Location</span>
      </button>

      {/* Elegant Legend */}
      <div className="absolute bottom-6 left-6 z-10 bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl p-4 space-y-3 border border-gray-100 max-h-[400px] overflow-y-auto">
        <div className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
          {laps && laps.length > 0 ? 'Work Laps' : 'Location Markers'}
        </div>
        
        {laps && laps.length > 0 ? (
          <div className="space-y-2">
            {laps.map((lap, index) => {
              const color = LAP_COLORS[index % LAP_COLORS.length];
              const duration = lap.endTime && lap.startTime 
                ? Math.round((new Date(lap.endTime) - new Date(lap.startTime)) / 60000) 
                : 0;
              const isSelected = selectedLapIndex === index;
              
              // Format start and end times
              const startTime = lap.startTime ? new Date(lap.startTime).toLocaleTimeString('en-US', { 
                hour: '2-digit', 
                minute: '2-digit',
                hour12: false 
              }) : '';
              const endTime = lap.endTime ? new Date(lap.endTime).toLocaleTimeString('en-US', { 
                hour: '2-digit', 
                minute: '2-digit',
                hour12: false 
              }) : '';
              
              return (
                <div 
                  key={index} 
                  onClick={() => handleLapClick(lap, index)}
                  className={`flex flex-col gap-2 p-3 rounded-lg cursor-pointer transition-all hover:bg-blue-50 ${
                    isSelected ? 'bg-blue-100 ring-2 ring-blue-400 scale-105' : 'bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div 
                      style={{ backgroundColor: color }}
                      className={`w-7 h-7 rounded-full shadow-md border-2 border-white flex items-center justify-center text-white text-xs font-bold ${
                        isSelected ? 'scale-110' : ''
                      }`}
                    >
                      {index + 1}
                    </div>
                    <div className="flex-1">
                      <span className={`text-sm font-semibold ${isSelected ? 'text-blue-900' : 'text-gray-800'}`}>
                        Lap {index + 1}
                        {duration > 0 && <span className="text-gray-600 font-normal ml-1">({duration}m)</span>}
                      </span>
                    </div>
                    {isSelected && (
                      <span className="text-blue-600 text-xs">👁️</span>
                    )}
                  </div>
                  {startTime && endTime && (
                    <div className="ml-10 text-xs text-gray-600 space-y-0.5">
                      <div className="flex items-center gap-1">
                        <span className="text-green-600 font-medium">Start:</span> {startTime}
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-red-600 font-medium">End:</span> {endTime}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            
            {/* Add live session indicator to legend */}
            {isLiveWorking && currentLiveTrail && currentLiveTrail.length > 0 && (
              <div className="flex flex-col gap-2 p-3 rounded-lg bg-green-50 border-2 border-green-400 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full shadow-md border-2 border-white flex items-center justify-center text-white text-xs font-bold bg-gradient-to-br from-green-400 to-green-600">
                    🟢
                  </div>
                  <div className="flex-1">
                    <span className="text-sm font-semibold text-green-900">
                      Current Session (Live)
                    </span>
                  </div>
                </div>
                <div className="ml-10 text-xs text-green-700">
                  <div className="flex items-center gap-1">
                    <span className="font-medium">In Progress</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {startLocation && (
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full shadow-md border-2 border-white flex items-center justify-center">
                  <span className="text-white text-xs">🏁</span>
                </div>
                <span className="text-sm font-semibold text-gray-800">Start Point</span>
              </div>
            )}
            
            {endLocationDisplay && !isWorking && (
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 bg-gradient-to-br from-red-500 to-red-600 rounded-full shadow-md border-2 border-white flex items-center justify-center">
                  <span className="text-white text-xs">🏁</span>
                </div>
                <span className="text-sm font-semibold text-gray-800">End Point</span>
              </div>
            )}
            
            {currentLocation && isWorking && (
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 bg-gradient-to-br from-green-500 to-emerald-600 rounded-full shadow-md border-2 border-white flex items-center justify-center animate-pulse">
                  <span className="text-white text-xs">📍</span>
                </div>
                <span className="text-sm font-semibold text-gray-800">Current Location</span>
              </div>
            )}
            
            {routeCoordinates.length > 0 && (
              <div className="flex items-center gap-3 pt-2 border-t border-gray-200">
                <div className={`w-6 h-0.5 rounded-full opacity-60 ${isWorking ? 'bg-green-500' : 'bg-blue-500'}`}></div>
                <span className="text-xs font-medium text-gray-600">
                  {isWorking ? 'Live Route' : 'Travel Route'}
                </span>
              </div>
            )}
            
            {areLocationsClose && !isWorking && (
              <div className="text-xs text-yellow-600 italic pt-2 border-t border-gray-200">
                ⚠️ Start & End close by
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default WorkLocationMap;
