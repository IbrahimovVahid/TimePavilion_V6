import React from 'react';
import { Clock } from 'lucide-react';
import Sidebar from './Sidebar';

const LoadingSpinner = ({ fullPage = true }) => {
  if (fullPage) {
    return (
      <div className="flex h-screen bg-[#E0DDD2]/20">
        {/* Don't show Sidebar during loading to avoid z-index conflicts */}
        <div className="flex-1 flex items-center justify-center">
          <LoadingIcon />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-[#E0DDD2]/20">
      <LoadingIcon />
    </div>
  );
};

const LoadingIcon = () => {
  return (
    <div className="relative">
      {/* Outer pulse ring - slower and larger */}
      <div className="absolute -inset-4 rounded-full bg-[#481619] opacity-20 animate-ping"
        style={{ animationDuration: '2s' }}></div>

      {/* Middle pulse ring - medium speed */}
      <div className="absolute -inset-2 rounded-full bg-[#481619] opacity-30 animate-pulse"
        style={{ animationDuration: '1.5s' }}></div>

      {/* Inner glow ring */}
      <div className="absolute inset-0 rounded-full bg-[#481619] opacity-40 blur-xl animate-pulse"
        style={{ animationDuration: '2s' }}></div>

      {/* Clock icon with ultra-smooth rotation */}
      <div className="relative bg-[#481619] rounded-full p-8 shadow-2xl">
        <div className="smooth-spin-container">
          <Clock className="w-16 h-16 text-white" />
        </div>
      </div>

      <style>{`
        @keyframes ultraSmoothSpin {
          0% {
            transform: rotate(0deg);
          }
          100% {
            transform: rotate(360deg);
          }
        }
        
        .smooth-spin-container {
          animation: ultraSmoothSpin 3s linear infinite;
          transform-origin: center center;
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
          -moz-backface-visibility: hidden;
          perspective: 1000px;
          -webkit-perspective: 1000px;
          will-change: transform;
          transform: translateZ(0);
          -webkit-transform: translateZ(0);
        }
        
        /* Ensure smooth rendering */
        .smooth-spin-container * {
          transform: translateZ(0);
          -webkit-transform: translateZ(0);
        }
      `}</style>
    </div>
  );
};

export default LoadingSpinner;
export { LoadingIcon };
