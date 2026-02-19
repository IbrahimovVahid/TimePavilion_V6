import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft } from 'lucide-react';

const CityEditor = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [iframeLoaded, setIframeLoaded] = useState(false);

  useEffect(() => {
    // Log page access for tracking
    console.log('🗺️ City Editor page accessed by:', user?.name);
  }, [user]);

  const handleIframeLoad = () => {
    setIframeLoaded(true);
    console.log('✅ City Editor loaded successfully');
  };

  return (
    <div className="relative h-screen overflow-hidden">
      <div className="fixed left-6 top-6 z-50">
        <button
          onClick={() => navigate('/dashboard')}
          className="inline-flex items-center gap-2 rounded-lg bg-white/80 backdrop-blur-md px-3 py-2 shadow-lg border border-gray-200/40 text-gray-800 hover:bg-white transition-all duration-200"
          title="Back to Dashboard"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm font-semibold">Back</span>
        </button>
      </div>
      
      {/* Main content - Full screen, sidebar overlays on top */}
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-gray-900">
        {/* Loading indicator */}
        {!iframeLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900 z-10">
            <div className="text-center">
              <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400 mb-4"></div>
              <p className="text-cyan-400 text-lg font-semibold">Loading Baku City Editor...</p>
            </div>
          </div>
        )}
        
        {/* Iframe container - Full screen */}
        <iframe
          src={`/city-editor.html?userId=${user?.id || ''}&userName=${encodeURIComponent(user?.name || '')}`}
          title="Baku City Editor"
          className="w-full h-full border-0 bg-gray-900"
          style={{ 
            display: 'block',
            margin: 0,
            padding: 0
          }}
          onLoad={handleIframeLoad}
          allow="geolocation"
        />
      </div>
    </div>
  );
};

export default CityEditor;
