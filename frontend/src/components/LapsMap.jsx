import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default marker icons in Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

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
  '#14B8A6', // teal
  '#6366F1', // indigo
];

const LapsMap = ({ laps, height = '400px' }) => {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    if (!mapRef.current || !laps || laps.length === 0) return;

    // Initialize map if not already initialized
    if (!mapInstanceRef.current) {
      mapInstanceRef.current = L.map(mapRef.current).setView([40.4093, 49.8671], 10);
      
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
      }).addTo(mapInstanceRef.current);
    }

    const map = mapInstanceRef.current;

    // Clear existing layers except the tile layer
    map.eachLayer((layer) => {
      if (layer instanceof L.Polyline || layer instanceof L.Marker) {
        map.removeLayer(layer);
      }
    });

    const allPoints = [];

    // Draw each lap with a different color
    laps.forEach((lap, index) => {
      const color = LAP_COLORS[index % LAP_COLORS.length];
      
      // Get start and end locations
      const startLoc = lap.startLocation;
      const endLoc = lap.endLocation;
      const trail = lap.trail || [];

      if (startLoc && startLoc.lat && startLoc.lng) {
        allPoints.push([startLoc.lat, startLoc.lng]);
        
        // Start marker
        const startIcon = L.divIcon({
          className: 'custom-div-icon',
          html: `<div style="background-color: ${color}; width: 24px; height: 24px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 10px;">${index + 1}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });
        
        L.marker([startLoc.lat, startLoc.lng], { icon: startIcon })
          .bindPopup(`<b>Lap ${index + 1} Start</b><br>${lap.type || 'work'}`)
          .addTo(map);
      }

      if (endLoc && endLoc.lat && endLoc.lng) {
        allPoints.push([endLoc.lat, endLoc.lng]);
        
        // End marker
        const endIcon = L.divIcon({
          className: 'custom-div-icon',
          html: `<div style="background-color: ${color}; width: 20px; height: 20px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>`,
          iconSize: [20, 20],
          iconAnchor: [10, 10]
        });
        
        L.marker([endLoc.lat, endLoc.lng], { icon: endIcon })
          .bindPopup(`<b>Lap ${index + 1} End</b>`)
          .addTo(map);
      }

      // Draw the trail/path
      if (trail.length > 0) {
        const pathCoords = trail
          .filter(point => point.lat && point.lng)
          .map(point => [point.lat, point.lng]);
        
        if (pathCoords.length > 0) {
          allPoints.push(...pathCoords);
          L.polyline(pathCoords, {
            color: color,
            weight: 4,
            opacity: 0.7
          }).addTo(map);
        }
      } else if (startLoc && endLoc && startLoc.lat && startLoc.lng && endLoc.lat && endLoc.lng) {
        // If no trail, draw a straight line
        L.polyline([
          [startLoc.lat, startLoc.lng],
          [endLoc.lat, endLoc.lng]
        ], {
          color: color,
          weight: 4,
          opacity: 0.7,
          dashArray: '5, 10'
        }).addTo(map);
      }
    });

    // Fit bounds to show all points
    if (allPoints.length > 0) {
      const bounds = L.latLngBounds(allPoints);
      map.fitBounds(bounds, { padding: [30, 30] });
    }

    // Cleanup
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [laps]);

  return (
    <div className="space-y-4">
      {/* Map */}
      <div 
        ref={mapRef} 
        style={{ height, width: '100%' }}
        className="rounded-lg border border-gray-200 shadow-sm"
      />
      
      {/* Legend */}
      {laps && laps.length > 0 && (
        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
          <h4 className="text-sm font-semibold text-gray-700 mb-3">Lap Legend</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {laps.map((lap, index) => {
              const color = LAP_COLORS[index % LAP_COLORS.length];
              const duration = lap.endTime && lap.startTime 
                ? Math.round((new Date(lap.endTime) - new Date(lap.startTime)) / 60000) 
                : 0;
              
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
                <div key={index} className="flex items-start gap-3 p-2 bg-white rounded-lg border border-gray-200">
                  <div 
                    style={{ backgroundColor: color }}
                    className="w-6 h-6 rounded-full border-2 border-white shadow-sm flex items-center justify-center text-white font-bold text-xs mt-0.5"
                  >
                    {index + 1}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-semibold text-gray-800">Lap {index + 1}</span>
                      {duration > 0 && (
                        <span className="text-xs text-gray-600 bg-gray-100 px-2 py-0.5 rounded">{duration} min</span>
                      )}
                    </div>
                    {startTime && endTime && (
                      <div className="text-xs text-gray-600">
                        <div className="flex items-center gap-1">
                          <span className="text-green-600 font-medium">Start:</span> {startTime}
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-red-600 font-medium">End:</span> {endTime}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default LapsMap;
