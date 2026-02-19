import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

const OnlineStatusBadge = ({ userId, showLabel = false, size = 'sm' }) => {
  const { onlineUsers } = useAuth();
  const isOnline = onlineUsers.has(userId);
  
  const sizeClasses = {
    xs: 'w-2 h-2',
    sm: 'w-2.5 h-2.5',
    md: 'w-3 h-3',
    lg: 'w-4 h-4'
  };

  return (
    <div className="flex items-center gap-1.5">
      <div
        className={`${sizeClasses[size]} rounded-full ${
          isOnline
            ? 'bg-green-500 shadow-sm shadow-green-500/50'
            : 'bg-red-500 shadow-sm shadow-red-500/50'
        } transition-colors duration-300`}
        title={isOnline ? 'Online' : 'Offline'}
      />
      {showLabel && (
        <span className={`text-xs ${isOnline ? 'text-green-600' : 'text-red-600'} font-medium`}>
          {isOnline ? 'Online' : 'Offline'}
        </span>
      )}
    </div>
  );
};

export const RoleInfoButton = ({ role, onClick }) => {
  return (
    <button
      onClick={onClick}
      className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white bg-blue-500 hover:bg-blue-600 transition-colors shadow-sm"
      title="Click for role info"
    >
      i
    </button>
  );
};

export default OnlineStatusBadge;
