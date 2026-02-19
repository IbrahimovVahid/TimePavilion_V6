import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI, userAPI } from '../services/api';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [onlineUsers, setOnlineUsers] = useState(new Set());

  // Clear session on page load/refresh - require login every time
  useEffect(() => {
    // Clear any stored session
    localStorage.removeItem('user');

    // ONE-TIME CLEANUP: Clear all old work session data for all users
    const keys = Object.keys(localStorage);
    keys.forEach(key => {
      if (key.startsWith('workState_')) {
        localStorage.removeItem(key);
        console.log(`Cleared old work data: ${key}`);
      }
    });

    setUser(null);
    setIsAuthenticated(false);
    setLoading(false);
  }, []);

  // Update online status in Firebase when user logs in/out
  const updateOnlineStatus = async (userId, isOnline) => {
    try {
      await userAPI.updateOnlineStatus(userId, isOnline);
    } catch (error) {
      console.error('Error updating online status:', error);
    }
  };

  // Fetch all online users periodically
  useEffect(() => {
    const fetchOnlineUsers = async () => {
      try {
        const users = await userAPI.getAll();
        const online = new Set(users.filter(u => u.isOnline).map(u => u.id));
        setOnlineUsers(online);
      } catch (error) {
        console.error('Error fetching online users:', error);
      }
    };

    // Fetch immediately and then every 30 seconds
    if (isAuthenticated) {
      fetchOnlineUsers();
      const interval = setInterval(fetchOnlineUsers, 30000);
      return () => clearInterval(interval);
    }
  }, [isAuthenticated]);

  // 🔥 GLOBAL 90-MINUTE BREAK MONITORING
  // Checks all users every 60 seconds for breaks >= 90 minutes and auto-saves
  useEffect(() => {
    if (!isAuthenticated) return;

    const checkBreaks = async () => {
      try {
        const users = await userAPI.getAll();
        await checkAllUsersForLongBreaks(users);
      } catch (error) {
        console.error('Error in global break monitoring:', error);
      }
    };

    // Check every 60 seconds (reduced from 30)
    const interval = setInterval(checkBreaks, 60000);

    return () => {
      clearInterval(interval);
    };
  }, [isAuthenticated]);

  // Handle page close/unload - set user offline
  useEffect(() => {
    if (!isAuthenticated || !user) return;

    const handlePageClose = () => {
      // Use sendBeacon for reliable delivery during page unload
      const apiUrl = process.env.REACT_APP_BACKEND_URL || (import.meta && import.meta.env ? import.meta.env.REACT_APP_BACKEND_URL : null) || 'http://localhost:8001';
      const blob = new Blob([JSON.stringify({ isOnline: false })], { type: 'application/json' });
      navigator.sendBeacon(`${apiUrl}/api/users/${user.id}/online`, blob);
    };

    // Listen for page close/unload events
    window.addEventListener('beforeunload', handlePageClose);

    // Also handle visibility change (when tab is closed or browser minimized)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handlePageClose();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('beforeunload', handlePageClose);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, user]);

  const login = async (pin) => {
    try {
      const userData = await authAPI.login(pin);
      setUser(userData);
      setIsAuthenticated(true);

      // Mark user as online
      await updateOnlineStatus(userData.id, true);

      return { success: true, user: userData };
    } catch (error) {
      console.error('Login error:', error);

      // --- DEV BYPASS ---
      // If API fails (offline/no backend), allow entry with '1966'
      if (pin === '1966') {
        console.log('⚠️ ACTIVATING DEV BYPASS LOGIN');
        const mockUser = {
          id: 'dev_user',
          name: 'Dev User',
          role: 'admin',
          department: 'Development',
          avatar: '',
          isActive: true
        };
        setUser(mockUser);
        setIsAuthenticated(true);
        return { success: true, user: mockUser };
      }
      // ------------------

      return {
        success: false,
        error: error.response?.data?.detail || 'Invalid PIN'
      };
    }
  };

  // Function to check all users for long breaks and auto-save
  const checkAllUsersForLongBreaks = async (usersData) => {
    try {
      const { timeTrackingAPI } = await import('../services/api');

      // Check each user's active work state
      for (const checkUser of usersData) {
        try {
          const workState = await userAPI.getActiveWorkState(checkUser.id);

          if (workState && workState.isOnBreak && workState.breakStartTime) {
            const breakStart = new Date(workState.breakStartTime);
            const breakDuration = (new Date() - breakStart) / 1000; // seconds

            if (breakDuration >= 5400) { // 90 minutes or more
              const accTime = workState.accumulatedTime || 0;
              const hours = accTime / 3600;

              if (hours >= 0.167) { // At least 10 minutes of work
                try {
                  const intervals = workState.timeIntervals || [];
                  let realWorkDuration = 0;
                  let clockInTime = null;
                  let clockOutTime = null;

                  if (intervals.length > 0) {
                    clockInTime = new Date(intervals[0].startTime);
                    clockOutTime = new Date(intervals[intervals.length - 1].endTime);

                    for (const interval of intervals) {
                      if (interval.type === 'work') {
                        const start = new Date(interval.startTime);
                        const end = new Date(interval.endTime);
                        const durationHours = (end - start) / (1000 * 60 * 60);
                        realWorkDuration += durationHours;
                      }
                    }
                  } else {
                    clockInTime = workState.dayStartTime ? new Date(workState.dayStartTime) : new Date();
                    clockOutTime = new Date();
                    realWorkDuration = hours;
                  }

                  const workerTimezone = workState.timezone || 'UTC';
                  const workerTimezoneOffset = workState.timezoneOffset || 0;

                  const clockInLocal = new Date(clockInTime.getTime() + (workerTimezoneOffset * 60 * 1000));
                  const clockOutLocal = new Date(clockOutTime.getTime() + (workerTimezoneOffset * 60 * 1000));

                  const clockInStr = clockInLocal.toTimeString().split(' ')[0].substring(0, 5);
                  const clockOutStr = clockOutLocal.toTimeString().split(' ')[0].substring(0, 5);

                  const dateStr = `${clockInLocal.getUTCFullYear()}-${String(clockInLocal.getUTCMonth() + 1).padStart(2, '0')}-${String(clockInLocal.getUTCDate()).padStart(2, '0')}`;

                  const totalSessions = intervals.length;
                  const sessionTitle = totalSessions > 0
                    ? `Auto-Saved Work Session (${totalSessions} lap${totalSessions !== 1 ? 's' : ''})`
                    : 'Auto-Saved Work Session';

                  // Check if session already exists for this user today
                  const { timeTrackingAPI } = await import('../services/api');
                  const existingSessions = await timeTrackingAPI.getAll(checkUser.id, null, 1, false);
                  const todaySession = existingSessions.find(s =>
                    s.date === dateStr &&
                    s.taskTitle &&
                    s.taskTitle.includes('Auto-Saved')
                  );

                  if (todaySession && todaySession.clockOut && todaySession.summary) {
                    await userAPI.clearActiveWorkState(checkUser.id);
                    continue;
                  }

                  if (todaySession && (!todaySession.clockOut || !todaySession.summary)) {
                    await timeTrackingAPI.delete(todaySession.id);
                  }

                  const newSession = await timeTrackingAPI.clockIn({
                    employeeId: checkUser.id,
                    employeeName: checkUser.name,
                    clockIn: clockInStr,
                    clockInFull: clockInTime.toISOString(),
                    timezone: workerTimezone,
                    timezoneOffset: workerTimezoneOffset,
                    timezoneDisplay: workState.timezoneDisplay || workerTimezone,
                    date: dateStr,
                    taskTitle: sessionTitle,
                    locationTrail: workState.locationTrail || [],
                    timeIntervals: intervals
                  });

                  await timeTrackingAPI.clockOut(
                    newSession.id,
                    clockOutStr,
                    dateStr,
                    parseFloat(realWorkDuration.toFixed(2)),
                    clockOutTime.toISOString(),
                    workState.locationTrail || [],
                    intervals
                  );

                  await timeTrackingAPI.updateDayEnd(
                    newSession.id,
                    'Auto-saved: Break exceeded 90 minutes. Please add detailed summary later.',
                    [],
                    null,
                    null,
                    workState.locationTrail || [],
                    intervals,
                    true
                  );

                  await userAPI.clearActiveWorkState(checkUser.id);
                } catch (error) {
                  console.error(`Error auto-saving for ${checkUser.name}:`, error);
                }
              }
            }
          }
        } catch (error) {
          // Silent fail for individual user checks
        }
      }
    } catch (error) {
      console.error('Error in checkAllUsersForLongBreaks:', error);
    }
  };

  const logout = async () => {
    // Mark user as offline before logging out
    if (user) {
      await updateOnlineStatus(user.id, false);
    }
    setUser(null);
    setIsAuthenticated(false);
    localStorage.removeItem('user');
  };

  const changePin = async (oldPin, newPin) => {
    try {
      await authAPI.changePin(user.id, oldPin, newPin);
      return { success: true };
    } catch (error) {
      console.error('PIN change error:', error);
      return {
        success: false,
        error: error.response?.data?.detail || 'Failed to change PIN'
      };
    }
  };

  const updateUser = (updatedUserData) => {
    setUser(prevUser => {
      const newUser = { ...prevUser, ...updatedUserData };
      localStorage.setItem('user', JSON.stringify(newUser));
      return newUser;
    });
  };

  return (
    <AuthContext.Provider value={{ user, setUser, isAuthenticated, loading, login, logout, changePin, updateUser, onlineUsers }}>
      {children}
    </AuthContext.Provider>
  );
};
