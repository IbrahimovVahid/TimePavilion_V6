import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSidebar } from '../context/SidebarContext';
import { useTranslation } from 'react-i18next';
import Sidebar from '../components/Sidebar';
import LoadingSpinner from '../components/LoadingSpinner';
// Location tracking removed for performance
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Clock, Play, Pause, CheckCircle2, Upload, Loader2, Coffee, Zap, AlertCircle, Users, X, RotateCcw, CheckSquare, Check, Plus, TrendingUp, PieChart as PieChartIcon, MapPin, ChevronRight } from 'lucide-react';
import { timeTrackingAPI, taskAPI, fileAPI, userAPI, frontendLogger } from '../services/api';
import { useToast } from '../hooks/use-toast';
import { db } from '../config/firebase';
import { doc, onSnapshot, collection, getDocs, setDoc } from 'firebase/firestore';
import { getUserTimezone } from '../utils/timezoneUtils';
import { Line as LineChart, Doughnut as DoughnutChart } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip as ChartTooltip,
  Legend as ChartLegend,
  Filler
} from 'chart.js';
import zoomPlugin from 'chartjs-plugin-zoom';

// Register Chart.js components including zoom plugin
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  ChartTooltip,
  ChartLegend,
  Filler,
  zoomPlugin
);

const TimeTracking = () => {
  const { user } = useAuth();
  const { closeMobileMenu } = useSidebar();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [loadingSessionTrail, setLoadingSessionTrail] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [allTasks, setAllTasks] = useState([]); // All team tasks for task selection
  const [workStreams, setWorkStreams] = useState([]); // Task V2 work streams from Firebase
  const [allSessions, setAllSessions] = useState([]);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [stats, setStats] = useState({ weeklyHours: 0, monthlyHours: 0, yearlyHours: 0, previousMonths: [] });
  const [teamOverviewStats, setTeamOverviewStats] = useState([]); // Backend-calculated team stats

  // Helper function to add attachment directly to Firebase (bypasses API for Task V2)
  const addAttachmentToFirebase = async (taskId, attachment) => {
    try {
      if (!taskId.startsWith('taskv2_')) {
        // Use API for legacy tasks
        return await taskAPI.addAttachment(taskId, attachment);
      }

      // Parse taskv2 ID: taskv2_wsId_originalId
      const parts = taskId.split('_');
      const wsId = parts[1];
      const originalTaskId = parts.slice(2).join('_');
      const docId = `task_${wsId}_${originalTaskId}`;

      // Find the task in Firebase
      const tasksSnap = await getDocs(collection(db, 'taskv2_tasks'));
      let taskDoc = null;
      let taskData = null;

      for (const docSnapshot of tasksSnap.docs) {
        if (docSnapshot.id === docId) {
          taskDoc = docSnapshot;
          taskData = docSnapshot.data();
          break;
        }
      }

      if (!taskDoc) {
        console.error(`Task not found in Firebase: ${docId}`);
        return null; // Return null instead of throwing - file still uploaded to session
      }

      // Add attachment
      const existingAttachments = taskData.attachments || [];
      const newAttachment = {
        ...attachment,
        uploadedAt: attachment.uploadedAt || new Date().toISOString()
      };

      await setDoc(doc(db, 'taskv2_tasks', docId), {
        ...taskData,
        attachments: [...existingAttachments, newAttachment],
        updatedAt: new Date().toISOString()
      });

      console.log(`✅ Added attachment to Firebase task: ${docId}`);
      return { success: true };
    } catch (error) {
      console.error('Error adding attachment to Firebase:', error);
      return null;
    }
  };

  // Helper function to load Task V2 data from Firebase
  const loadTaskV2Data = async () => {
    try {
      // Load work streams
      const wsSnap = await getDocs(collection(db, 'taskv2_workstreams'));
      const loadedWorkStreams = [];
      wsSnap.forEach(doc => {
        const data = doc.data();
        loadedWorkStreams.push(data);
      });

      // Load tasks - group by workStreamId to match Task V2 structure
      const tasksSnap = await getDocs(collection(db, 'taskv2_tasks'));
      const tasksByWorkStream = {};
      const seenTasks = new Map(); // Track by "wsId_title" to detect real duplicates

      tasksSnap.forEach(doc => {
        const taskData = doc.data();
        const wsId = taskData.workStreamId;

        // Create unique key based on workStreamId and task title (more reliable for detecting duplicates)
        const titleKey = `${wsId}_${(taskData.title || '').toLowerCase().trim()}`;
        const idKey = `${wsId}_${taskData.id}`;

        // Check for duplicates by title (same task name in same work stream)
        if (seenTasks.has(titleKey)) {
          console.warn(`⚠️ Duplicate task by title: "${taskData.title}" in work stream ${wsId} (existing ID: ${seenTasks.get(titleKey)}, new ID: ${taskData.id})`);
          return; // Skip duplicate
        }
        seenTasks.set(titleKey, taskData.id);

        if (!tasksByWorkStream[wsId]) {
          tasksByWorkStream[wsId] = [];
        }
        tasksByWorkStream[wsId].push(taskData);
      });

      // Convert to flat array for Time Tracking format
      const loadedTasks = [];

      Object.entries(tasksByWorkStream).forEach(([wsId, tasks]) => {
        const workStream = loadedWorkStreams.find(ws => String(ws.id) === String(wsId));

        tasks.forEach(taskData => {
          // Skip completed tasks
          if (taskData.status === 'done') return;

          loadedTasks.push({
            id: `taskv2_${wsId}_${taskData.id}`,
            title: taskData.title,
            description: taskData.description || '',
            status: taskData.status === 'done' ? 'completed' : (taskData.status === 'progress' ? 'in-progress' : 'pending'),
            priority: taskData.priority || 'medium',
            assignedTo: taskData.assignee || '',
            workStreamId: wsId,
            workStreamName: workStream?.name || 'Unknown',
            phase: taskData.phase || workStream?.phase || 'b',
            week: taskData.week || '',
            weeks: taskData.weeks || [],
            subtasks: (taskData.subtasks || []).map((st, idx) => ({
              id: `${taskData.id}_subtask_${idx}`,
              text: st.text,
              completed: st.completed || false,
              subtasks: st.subtasks || []
            })),
            attachments: taskData.attachments || [],
            created: taskData.created || new Date().toISOString().split('T')[0]
          });
        });
      });

      // Debug: Log work streams with their phases
      const phaseCounts = {};
      loadedWorkStreams.forEach(ws => {
        const phase = ws.phase || 'none';
        phaseCounts[phase] = (phaseCounts[phase] || 0) + 1;
      });
      console.log('📊 Work streams by phase:', phaseCounts);
      console.log(`✅ Loaded ${loadedTasks.length} unique tasks from ${loadedWorkStreams.length} work streams`);
      setWorkStreams(loadedWorkStreams);
      return loadedTasks;
    } catch (error) {
      console.error('Error loading Task V2 data from Firebase:', error);
      return [];
    }
  };

  // Helper function - NO CONVERSION, return times exactly as stored
  const formatTimeWithTimezone = (session) => {
    // Return times EXACTLY as stored in database
    // NO timezone conversion - times are already in original timezone
    return {
      clockIn: session.clockIn,
      clockOut: session.clockOut
    };
  };

  // Helper to format lap times in SAME timezone as session (no browser conversion)
  const formatLapTime = (isoString, timezoneOffset) => {
    if (!isoString) return '';
    try {
      // Parse ISO (which is in UTC)
      const dt = new Date(isoString);
      // Add the timezone offset to get original local time
      const offsetMs = (timezoneOffset || 240) * 60 * 1000; // default 240 min = UTC+4
      const localDt = new Date(dt.getTime() + offsetMs);
      // Format without letting browser convert
      const hours = localDt.getUTCHours().toString().padStart(2, '0');
      const minutes = localDt.getUTCMinutes().toString().padStart(2, '0');
      const seconds = localDt.getUTCSeconds().toString().padStart(2, '0');
      return `${hours}:${minutes}:${seconds}`;
    } catch (e) {
      return isoString;
    }
  };

  // Vahid special: View other users' data
  const isVahid = user.id === 'user-vahid';
  const [allUsers, setAllUsers] = useState([]);
  const [viewingUserId, setViewingUserId] = useState(user.id); // Default to self
  const [viewingUserName, setViewingUserName] = useState(user.name);
  const [allTeamSessions, setAllTeamSessions] = useState([]); // All sessions for all team members (Vahid only)
  const [activeWorkStates, setActiveWorkStates] = useState({}); // Store live work states for all team members

  // Active tab state: 'team-overview' or 'time-clock'
  const [activeTab, setActiveTab] = useState('time-clock');
  const [chartsReady, setChartsReady] = useState(false);

  // Chart ref for zoom reset functionality
  const chartRef = useRef(null);
  const hasSetInitialZoom = useRef(false); // Track if we've set initial zoom

  // Reset zoom function - resets to 7-day view
  const handleResetZoom = () => {
    if (chartRef.current && prepareTeamActivityData) {
      const chart = chartRef.current;
      const totalDataPoints = prepareTeamActivityData.labels.length;
      const last7DaysIndex = Math.max(0, totalDataPoints - 7);

      if (totalDataPoints > 7) {
        try {
          // Reset scale min/max to show last 7 days
          chart.options.scales.x.min = last7DaysIndex;
          chart.options.scales.x.max = totalDataPoints - 1;

          // Force chart update
          chart.update('none');

        } catch (error) {
          console.error('Error resetting zoom:', error);
        }
      } else {
        // If 7 or fewer days, reset to show all
        chart.resetZoom();
      }
    }
  };

  // Update current time every second for real-time clock
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Current work day state
  const [dayStartTime, setDayStartTime] = useState(null);
  const [accumulatedTime, setAccumulatedTime] = useState(0); // in seconds
  const [isWorking, setIsWorking] = useState(false);
  const [isOnBreak, setIsOnBreak] = useState(false);
  const [currentTaskIds, setCurrentTaskIds] = useState([]); // Track current tasks being worked on (changed to array)
  const [currentTaskTitles, setCurrentTaskTitles] = useState([]); // Changed to array for multiple tasks
  const [activeTasks, setActiveTasks] = useState([]); // Array of {id, title, status: 'active'|'done'}
  const [breakStartTime, setBreakStartTime] = useState(null);
  const [todaySessions, setTodaySessions] = useState([]);
  const [tasksWorkedOnToday, setTasksWorkedOnToday] = useState([]); // Track unique tasks worked on
  const [currentSessionStart, setCurrentSessionStart] = useState(null);
  const [timeIntervals, setTimeIntervals] = useState([]); // Array of work intervals
  // Location tracking removed for performance - keeping as stubs to prevent errors
  // Location tracking removed - no longer needed
  const [selectedInterval, setSelectedInterval] = useState(null);
  const autoSaveTriggeredRef = useRef(false); // Track if auto-save has been triggered for current break
  const breakCheckIntervalRef = useRef(null); // Track break timeout interval
  const isSelfUpdateRef = useRef(false); // 🚨 NEW: Track self-triggered Firebase updates to prevent circular loops
  const lastLocalUpdateRef = useRef(Date.now()); // 🚨 NEW: Track timestamp of last local update for staleness validation
  const locationIntervalRef = useRef(null); // Location tracking disabled but keeping ref for compatibility

  const [showClockInDialog, setShowClockInDialog] = useState(false);
  const [showResumeDialog, setShowResumeDialog] = useState(false);
  const [showDoneDialog, setShowDoneDialog] = useState(false);
  const [currentTimeIntervalsForDialog, setCurrentTimeIntervalsForDialog] = useState([]);
  const [showTodayDialog, setShowTodayDialog] = useState(false);
  const [showWeeklyDialog, setShowWeeklyDialog] = useState(false);
  const [showMonthlyDialog, setShowMonthlyDialog] = useState(false);
  const [showYearlyDialog, setShowYearlyDialog] = useState(false);
  const [selectedWeekOffset, setSelectedWeekOffset] = useState(0); // 0 = current week, -1 = last week, etc
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1); // First day of current month as Date object
  });
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [showSessionDetailDialog, setShowSessionDetailDialog] = useState(false);
  const [selectedSession, setSelectedSession] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isResettingTimer, setIsResettingTimer] = useState(false); // Track reset operation
  const [viewingSessionLaps, setViewingSessionLaps] = useState(null); // For showing laps on main map
  const [uploadingFiles, setUploadingFiles] = useState([]);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [isEditingSession, setIsEditingSession] = useState(false);
  const [isSavingDayEnd, setIsSavingDayEnd] = useState(false);
  const [editedSummary, setEditedSummary] = useState('');
  const [editedTasks, setEditedTasks] = useState([]);
  const [editedDate, setEditedDate] = useState('');
  const [selectedFileVersion, setSelectedFileVersion] = useState(0); // For file version selector in Clock In dialog
  const [editedClockIn, setEditedClockIn] = useState('');
  const [editedClockOut, setEditedClockOut] = useState('');
  const [editedClockOutDate, setEditedClockOutDate] = useState(''); // 🚨 NEW: Clock out date for overnight sessions
  const [editedDuration, setEditedDuration] = useState(0);

  // Team member sessions dialog (for employees viewing team work)
  const [showTeamMemberDialog, setShowTeamMemberDialog] = useState(false);
  const [selectedTeamMember, setSelectedTeamMember] = useState(null);
  const [selectedTeamMemberSessions, setSelectedTeamMemberSessions] = useState([]);

  // Task management dialog (for managing tasks during active work)
  const [showManageTasksDialog, setShowManageTasksDialog] = useState(false);
  const [taskSelectionForm, setTaskSelectionForm] = useState({ taskIds: [] }); // For adding new tasks
  const [showCreateTaskDialog, setShowCreateTaskDialog] = useState(false); // For create new task dialog
  const [newTaskForm, setNewTaskForm] = useState({ title: '', description: '', priority: 'medium', workStreamId: '', week: '' }); // New task form
  const [isCreatingTask, setIsCreatingTask] = useState(false); // Loading state for task creation
  const [showTaskFilesDialog, setShowTaskFilesDialog] = useState(false);
  const [selectedTaskForFiles, setSelectedTaskForFiles] = useState(null); // Now stores full task object with subtasks
  const [taskFiles, setTaskFiles] = useState([]);
  const [uploadingTaskFiles, setUploadingTaskFiles] = useState(false);
  const [uploadTarget, setUploadTarget] = useState('parent'); // 'parent' or subtask id

  // Day detail dialog (for clicking on chart dots)
  const [showDayDetailDialog, setShowDayDetailDialog] = useState(false);
  const [selectedDayData, setSelectedDayData] = useState(null);

  // Member detail dialog (for clicking on member distribution)
  const [showMemberDetailDialog, setShowMemberDetailDialog] = useState(false);
  const [selectedMemberDetail, setSelectedMemberDetail] = useState(null);

  // Track expanded tasks for collapsible subtasks in task selection
  const [expandedTasks, setExpandedTasks] = useState(new Set());

  // ONE-TIME CLEANUP: Clear all old time tracking data from localStorage
  useEffect(() => {
    const cleanupKey = 'timeTrackingCleanupDone_v1';
    if (!localStorage.getItem(cleanupKey)) {
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith('timeTracking_')) {
          localStorage.removeItem(key);
        }
      });
      localStorage.setItem(cleanupKey, 'true');
    }
  }, []);

  // Load timer state from localStorage AND Firebase on mount
  // Real-time sync: Poll Firebase for updates from other devices/tabs
  useEffect(() => {
    if (!user?.id) return;

    // Poll every 10 seconds to check for updates
    const syncInterval = setInterval(async () => {
      try {
        const firebaseState = await userAPI.getActiveWorkState(user.id);
        if (firebaseState && firebaseState.lastUpdated) {
          // Check if Firebase has newer data
          const localLastUpdated = localStorage.getItem(`timeTracking_${user.id}_lastUpdated`);
          const firebaseTimestamp = new Date(firebaseState.lastUpdated).getTime();
          const localTimestamp = localLastUpdated ? parseInt(localLastUpdated) : 0;

          // If Firebase has newer data, update local state
          if (firebaseTimestamp > localTimestamp) {

            // Update all state from Firebase
            if (firebaseState.dayStartTime) {
              setDayStartTime(new Date(firebaseState.dayStartTime));
            }

            if (firebaseState.timeIntervals && Array.isArray(firebaseState.timeIntervals)) {
              setTimeIntervals(firebaseState.timeIntervals);
            }

            let calculatedAccumulatedTime = 0;
            if (firebaseState.timeIntervals && firebaseState.timeIntervals.length > 0) {
              calculatedAccumulatedTime = firebaseState.timeIntervals.reduce((sum, interval) => {
                const intervalDuration = Math.floor((new Date(interval.endTime) - new Date(interval.startTime)) / 1000);
                return sum + intervalDuration;
              }, 0);
            }
            // Note: If no intervals, accumulatedTime stays 0 - time comes from currentSessionStart
            setAccumulatedTime(calculatedAccumulatedTime);

            setIsWorking(firebaseState.isWorking || false);
            setIsOnBreak(firebaseState.isOnBreak || false);
            setBreakStartTime(firebaseState.breakStartTime ? new Date(firebaseState.breakStartTime) : null);
            setCurrentSessionStart(firebaseState.currentSessionStart ? new Date(firebaseState.currentSessionStart) : null);
            setCurrentTaskIds(firebaseState.currentTaskIds || []);
            setCurrentTaskTitles(firebaseState.currentTaskTitles || []);
            setActiveTasks(firebaseState.activeTasks || []);

            // Update localStorage
            localStorage.setItem(`timeTracking_${user.id}`, JSON.stringify(firebaseState));
            localStorage.setItem(`timeTracking_${user.id}_lastUpdated`, firebaseTimestamp.toString());

          }
        }
      } catch (error) {
        console.error('Error syncing with Firebase:', error);
      }
    }, 10000); // Poll every 10 seconds

    return () => clearInterval(syncInterval);
  }, [user.id]);

  useEffect(() => {
    const loadWorkState = async () => {
      try {
        // First try to load from Firebase (persists across sessions)
        const firebaseState = await userAPI.getActiveWorkState(user.id);

        if (firebaseState) {
          const state = firebaseState;

          if (state.dayStartTime) {
            setDayStartTime(new Date(state.dayStartTime));
          }

          // Load time intervals first
          if (state.timeIntervals && Array.isArray(state.timeIntervals)) {
            setTimeIntervals(state.timeIntervals);
          }

          // 🚨 CRITICAL: Calculate accumulated time from intervals ONLY
          // accumulatedTime should only come from completed intervals
          let calculatedAccumulatedTime = 0;
          if (state.timeIntervals && Array.isArray(state.timeIntervals) && state.timeIntervals.length > 0) {
            calculatedAccumulatedTime = state.timeIntervals.reduce((sum, interval) => {
              const intervalDuration = Math.floor((new Date(interval.endTime) - new Date(interval.startTime)) / 1000);
              return sum + intervalDuration;
            }, 0);
          }
          // Note: If no intervals, accumulatedTime stays 0 - live time comes from currentSessionStart
          setAccumulatedTime(calculatedAccumulatedTime);

          setIsWorking(state.isWorking || false);
          setIsOnBreak(state.isOnBreak || false);
          if (state.breakStartTime) {
            const restoredBreakStartTime = new Date(state.breakStartTime);
            setBreakStartTime(restoredBreakStartTime);
          }
          if (state.currentSessionStart) {
            setCurrentSessionStart(new Date(state.currentSessionStart));
          }
          if (state.todaySessions) {
            setTodaySessions(state.todaySessions.map(s => ({
              ...s,
              startTime: new Date(s.startTime)
            })));
          }
          if (state.startLocation) {
          }
          if (state.endLocation) {
          }
          if (state.locationTrail && Array.isArray(state.locationTrail)) {
            // ✅ FIX: Filter out any null values from locationTrail
          }

          // Also save to localStorage for cross-tab syncing
          localStorage.setItem(`timeTracking_${user.id}`, JSON.stringify(state));
          // Store timestamp for sync checking
          if (state.lastUpdated) {
            localStorage.setItem(`timeTracking_${user.id}_lastUpdated`, new Date(state.lastUpdated).getTime().toString());
          }
          return;
        }

        // Fallback to localStorage if no Firebase state
        const savedState = localStorage.getItem(`timeTracking_${user.id}`);
        if (savedState) {
          const state = JSON.parse(savedState);
          if (state.dayStartTime) {
            setDayStartTime(new Date(state.dayStartTime));
          }

          // Load time intervals first
          if (state.timeIntervals && Array.isArray(state.timeIntervals)) {
            setTimeIntervals(state.timeIntervals);
          }

          // 🚨 CRITICAL: Calculate accumulated time from intervals ONLY
          let calculatedAccumulatedTime = 0;
          if (state.timeIntervals && Array.isArray(state.timeIntervals) && state.timeIntervals.length > 0) {
            calculatedAccumulatedTime = state.timeIntervals.reduce((sum, interval) => {
              const intervalDuration = Math.floor((new Date(interval.endTime) - new Date(interval.startTime)) / 1000);
              return sum + intervalDuration;
            }, 0);
          }
          // Note: If no intervals, accumulatedTime stays 0
          setAccumulatedTime(calculatedAccumulatedTime);

          setIsWorking(state.isWorking || false);
          setIsOnBreak(state.isOnBreak || false);
          if (state.breakStartTime) {
            setBreakStartTime(new Date(state.breakStartTime));
          }
          if (state.currentSessionStart) {
            setCurrentSessionStart(new Date(state.currentSessionStart));
          }
          if (state.todaySessions) {
            setTodaySessions(state.todaySessions.map(s => ({
              ...s,
              startTime: new Date(s.startTime)
            })));
          }
          if (state.startLocation) {
          }
          if (state.endLocation) {
          }
          if (state.locationTrail && Array.isArray(state.locationTrail)) {
            // ✅ FIX: Filter out any null values from locationTrail
          }
        }
      } catch (error) {
        console.error('Error loading work state:', error);
      }
    };

    loadWorkState();
  }, [user.id]);

  // 💾 Manual save function - called ONLY on explicit user actions (start/stop/break/pause)
  // This prevents unnecessary Firebase writes and allows real-time listener to work properly
  const saveWorkStateToFirebase = useCallback(async () => {
    const now = new Date();
    const state = {
      dayStartTime: dayStartTime?.toISOString(),
      accumulatedTime,
      isWorking,
      isOnBreak,
      breakStartTime: breakStartTime?.toISOString(),
      currentSessionStart: currentSessionStart?.toISOString(),
      currentTaskIds,
      currentTaskTitles,
      activeTasks,
      todaySessions: todaySessions.map(s => ({
        ...s,
        startTime: s.startTime.toISOString()
      })),
      // Location tracking removed - no longer saving location data
      timeIntervals: timeIntervals || [],
      lastUpdated: now.toISOString()
    };


    try {
      // 🚨 FIX #1: Set self-update flag BEFORE saving to prevent circular loop
      isSelfUpdateRef.current = true;
      lastLocalUpdateRef.current = now.getTime();

      await userAPI.saveActiveWorkState(user.id, state);

      // Reset flag after short delay (allow onSnapshot to process)
      setTimeout(() => {
        isSelfUpdateRef.current = false;
      }, 500);
    } catch (err) {
      console.error('❌ Error saving work state to Firebase:', err);
      isSelfUpdateRef.current = false; // Reset on error
      toast({
        title: "Error",
        description: "Failed to save work state. Please try again.",
        variant: "destructive"
      });
    }
  }, [dayStartTime, accumulatedTime, isWorking, isOnBreak, breakStartTime, currentSessionStart, currentTaskIds, currentTaskTitles, activeTasks, todaySessions, timeIntervals, user.id, toast]);

  // LOCATION TRACKING DISABLED FOR PERFORMANCE
  // Continuous location tracking while working
  // useEffect(() => {
  //   if (isWorking && !isOnBreak) {
  //     locationIntervalRef.current = setInterval(async () => {
  //       // Location tracking disabled
  //     }, 300000);
  //   } else {
  //     if (locationIntervalRef.current) {
  //       clearInterval(locationIntervalRef.current);
  //       locationIntervalRef.current = null;
  //     }
  //   }
  //   
  //   return () => {
  //     if (locationIntervalRef.current) {
  //       clearInterval(locationIntervalRef.current);
  //     }
  //   };
  // }, [isWorking, isOnBreak]);

  // Delay chart rendering for faster initial page load
  useEffect(() => {
    if (activeTab === 'team-overview' && !chartsReady) {
      // Use requestIdleCallback if available, otherwise setTimeout
      if (typeof requestIdleCallback !== 'undefined') {
        requestIdleCallback(() => setChartsReady(true));
      } else {
        setTimeout(() => setChartsReady(true), 0);
      }
    } else if (activeTab !== 'team-overview') {
      setChartsReady(false);
    }
  }, [activeTab, chartsReady]);

  // Removed complex gestures - using simple buttons instead

  // 🔥 REAL-TIME FIREBASE SYNC - Replace polling with onSnapshot listener
  // This provides instant updates across all devices/tabs when work state changes
  useEffect(() => {
    if (!user?.id) return;

    let unsubscribe = null;
    let reconnectAttempts = 0;
    const maxReconnectAttempts = 5;
    let reconnectTimer = null;

    // Create reference to user document in Firestore
    const userDocRef = doc(db, 'users', user.id);

    // Reset lastLocalUpdateRef on mount to prevent rejecting valid Firebase updates after navigation
    lastLocalUpdateRef.current = 0;

    // Function to set up the listener (allows reconnection)
    const setupListener = () => {
      // Subscribe to real-time updates
      unsubscribe = onSnapshot(userDocRef, (docSnapshot) => {
        try {
          // Reset reconnect attempts on successful update
          reconnectAttempts = 0;

          // 🚨 FIX #1: PREVENT CIRCULAR LOOPS - Skip if this is our own update
          if (isSelfUpdateRef.current) {
            return;
          }

          if (!docSnapshot.exists()) {
            return;
          }

          const userData = docSnapshot.data();
          const firebaseState = userData.activeWorkState;

          // 🚨 FIX #2: TIMESTAMP VALIDATION - Only reject if we have a RECENT local update (within last 10 seconds)
          if (firebaseState?.lastUpdated && lastLocalUpdateRef.current > 0) {
            const firebaseTimestamp = new Date(firebaseState.lastUpdated).getTime();
            const localTimestamp = lastLocalUpdateRef.current;

            // Only reject if:
            // 1. Firebase is older AND
            // 2. Our local update was very recent (within 10 seconds)
            if (firebaseTimestamp < localTimestamp && (Date.now() - localTimestamp) < 10000) {
              return;
            }
          }


          if (!firebaseState || (!firebaseState.isWorking && !firebaseState.isOnBreak)) {
            // No active work - clear local display
            // 🚨 PROTECTION: Don't clear if we're currently resetting (prevents race condition)
            if ((isWorking || isOnBreak) && !isSelfUpdateRef.current) {
              // 📝 LOG: State being cleared - this could cause data loss!
              frontendLogger.log('STATE_RESET', user?.id, {
                reason: 'Firebase returned no active state',
                previousState: {
                  isWorking,
                  isOnBreak,
                  accumulatedTime,
                  dayStartTime: dayStartTime?.toISOString()
                },
                firebaseState: firebaseState || null,
                isSelfUpdate: isSelfUpdateRef.current
              });

              setIsWorking(false);
              setIsOnBreak(false);
              setCurrentSessionStart(null);
              setBreakStartTime(null);
              setAccumulatedTime(0);
              setDayStartTime(null);
              setCurrentTaskIds([]);
              setCurrentTaskTitles([]);
              setActiveTasks([]);
            }
            return;
          }

          // 🚨 CRITICAL FIX: Don't restore state if we're in the middle of a local update
          // This prevents Firebase listener from overriding the "Complete Day" save operation
          if (isSelfUpdateRef.current) {
            return;
          }

          // 📝 LOG: Syncing from Firebase - check for significant changes
          const oldAccumulatedTime = accumulatedTime;
          const newAccumulatedTime = firebaseState.accumulatedTime || 0;
          if (Math.abs(oldAccumulatedTime - newAccumulatedTime) > 60) {
            // More than 1 minute difference - log this!
            frontendLogger.log('STATE_MISMATCH', user?.id, {
              type: 'accumulated_time_changed',
              oldValue: oldAccumulatedTime,
              newValue: newAccumulatedTime,
              difference: newAccumulatedTime - oldAccumulatedTime,
              firebaseLastUpdated: firebaseState.lastUpdated
            });
          }

          // 🔄 Sync all state from Firebase in real-time
          if (firebaseState.dayStartTime) {
            setDayStartTime(new Date(firebaseState.dayStartTime));
          }

          // 🚨 CRITICAL FIX: Calculate accumulated time from intervals (single source of truth)
          // Never trust the stored accumulatedTime value - always recalculate from timeIntervals
          if (firebaseState.timeIntervals && Array.isArray(firebaseState.timeIntervals)) {
            setTimeIntervals(firebaseState.timeIntervals);

            // Calculate accumulated time from completed intervals only
            const calculatedAccumulatedTime = firebaseState.timeIntervals.reduce((sum, interval) => {
              if (interval.startTime && interval.endTime) {
                const duration = Math.floor((new Date(interval.endTime) - new Date(interval.startTime)) / 1000);
                return sum + duration;
              }
              return sum;
            }, 0);

            console.log(`📊 Firebase sync: Recalculated accumulated time: ${calculatedAccumulatedTime}s from ${firebaseState.timeIntervals.length} intervals`);
            setAccumulatedTime(calculatedAccumulatedTime);
          } else {
            // No intervals = no accumulated time
            setTimeIntervals([]);
            setAccumulatedTime(0);
          }

          setIsWorking(firebaseState.isWorking || false);
          setIsOnBreak(firebaseState.isOnBreak || false);

          // 🆕 Restore multi-task state
          const restoredTaskIds = firebaseState.currentTaskIds || [];
          const restoredTaskTitles = firebaseState.currentTaskTitles || [];
          const restoredActiveTasks = firebaseState.activeTasks || [];


          setCurrentTaskIds(restoredTaskIds);
          setCurrentTaskTitles(restoredTaskTitles);
          setActiveTasks(restoredActiveTasks);

          if (firebaseState.breakStartTime) {
            setBreakStartTime(new Date(firebaseState.breakStartTime));
          }

          if (firebaseState.currentSessionStart) {
            setCurrentSessionStart(new Date(firebaseState.currentSessionStart));
          }

          if (firebaseState.startLocation) {
          }

          if (firebaseState.locationTrail) {
            // ✅ FIX: Filter out any null values from locationTrail
          }

          // timeIntervals already set above when calculating accumulatedTime

          // Update our local timestamp to match the Firebase update we just processed
          if (firebaseState.lastUpdated) {
            lastLocalUpdateRef.current = new Date(firebaseState.lastUpdated).getTime();
          }

        } catch (error) {
          console.error('❌ Error processing real-time Firebase update:', error);
        }
      }, (error) => {
        console.error('❌ Firebase listener error:', error);

        // 🔄 AUTO-RECONNECT: Handle connection errors (400 Bad Request, etc.)
        if (reconnectAttempts < maxReconnectAttempts) {
          reconnectAttempts++;
          const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000); // Exponential backoff, max 30s

          console.log(`🔄 Attempting Firebase reconnect ${reconnectAttempts}/${maxReconnectAttempts} in ${delay / 1000}s...`);

          // Clean up old listener if it exists
          if (unsubscribe) {
            try {
              unsubscribe();
            } catch (e) {
              // Ignore cleanup errors
            }
          }

          // Reconnect after delay
          reconnectTimer = setTimeout(() => {
            console.log('🔄 Reconnecting to Firebase...');
            setupListener();
          }, delay);
        } else {
          console.error('❌ Max Firebase reconnect attempts reached. Please refresh the page.');
        }
      });
    };

    // Initial setup
    setupListener();

    // Cleanup listener on unmount
    return () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      if (unsubscribe) {
        try {
          unsubscribe();
        } catch (e) {
          // Ignore cleanup errors
        }
      }
    };
  }, [user?.id, isWorking, isOnBreak]); // Include isWorking/isOnBreak for conditional clearing


  const [clockInForm, setClockInForm] = useState({
    taskIds: [], // Changed to array for multi-select
    taskTitles: [], // Changed to array for multi-select
    notes: '',
    attachments: [], // Files to upload when starting work
    selectedSubtasks: [] // Array of subtask IDs being worked on
  });

  const [doneForm, setDoneForm] = useState({
    summary: '',
    file: null,
    generalWorkFiles: [], // Files for general work (always required)
    taskAttachments: {}, // { taskId: [files] }
    links: [] // Array of link objects: [{url: string, label: string}]
  });
  const [newDoneLinkUrl, setNewDoneLinkUrl] = useState('');
  const [newDoneLinkLabel, setNewDoneLinkLabel] = useState('');

  // Helper function to format duration
  const formatDuration = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  };

  // Define handleAutoSaveDay using useCallback so it can be used in useEffect dependencies
  const handleAutoSaveDay = useCallback(async () => {

    // Prevent duplicate calls
    if (autoSaveTriggeredRef.current) {
      return;
    }

    try {
      const totalSeconds = accumulatedTime;
      const hours = totalSeconds / 3600;


      if (hours >= 0.167) { // 10 minutes (0.167 hours)
        // Save session without summary but WITH duration
        const now = new Date();
        const timeStr = now.toTimeString().split(' ')[0].substring(0, 5);

        // Handle dayStartTime - if null (user on break), use first interval's start time
        let startTimeForSession = dayStartTime;

        if (!startTimeForSession && timeIntervals.length > 0) {
          startTimeForSession = new Date(timeIntervals[0].startTime);
        }
        if (!startTimeForSession) {
          startTimeForSession = now; // Fallback to current time
        }

        // CRITICAL: Use WORKER'S timezone for date calculation
        // This preserves the user's actual local time (e.g., Azerbaijan UTC+4)
        // instead of using browser's timezone which causes wrong dates
        const timezoneInfo = getUserTimezone();
        const startInWorkerTZ = new Date(startTimeForSession.getTime() + (timezoneInfo.timezoneOffset * 60 * 1000));

        const year = startInWorkerTZ.getUTCFullYear();
        const month = String(startInWorkerTZ.getUTCMonth() + 1).padStart(2, '0');
        const day = String(startInWorkerTZ.getUTCDate()).padStart(2, '0');
        const hours = String(startInWorkerTZ.getUTCHours()).padStart(2, '0');
        const minutes = String(startInWorkerTZ.getUTCMinutes()).padStart(2, '0');

        // Format as YYYY-MM-DD and HH:MM using WORKER'S timezone
        const dateStr = `${year}-${month}-${day}`;
        const startTimeStr = `${hours}:${minutes}`;


        // Sessions = Laps = timeIntervals
        const totalSessions = timeIntervals.length;
        const sessionTitle = totalSessions > 0
          ? `Auto-Saved Work Session (${totalSessions} lap${totalSessions !== 1 ? 's' : ''})`
          : 'Auto-Saved Work Session';

        // Create session with clock in
        const newSession = await timeTrackingAPI.clockIn({
          employeeId: user.id,
          employeeName: user.name,
          clockIn: startTimeStr,
          date: dateStr,
          taskTitle: sessionTitle,
          locationTrail: [],
          timeIntervals: timeIntervals || []
        });


        // Clock out with the accumulated duration
        await timeTrackingAPI.clockOut(
          newSession.id,
          timeStr,
          parseFloat(hours.toFixed(2)),
          [],
          timeIntervals || []
        );

        // Add a basic auto-save summary with isAutoSaved flag
        await timeTrackingAPI.updateDayEnd(
          newSession.id,
          'Auto-saved: Break exceeded 210 minutes. Please add detailed summary later.',
          [], // No files for auto-save
          null,
          null,
          [],
          timeIntervals || [],
          true // isAutoSaved flag
        );


        // Clean up any OTHER incomplete OR duplicate auto-saved sessions
        try {
          const existingSessions = await timeTrackingAPI.getWorkSessions(user.id);
          const sessionsToDelete = existingSessions.filter(s => {
            // Don't delete the session we just created
            if (s.id === newSession.id) return false;

            // Same date sessions that are incomplete
            if (s.date === dateStr && (!s.clockOut || s.duration === 0 || !s.summary)) {
              return true;
            }

            // 🚨 PREVENT DUPLICATES: Delete OTHER auto-saved sessions from same date
            // (This handles edge case where auto-save might trigger twice)
            if (s.date === dateStr && s.summary && (s.summary.includes('Auto-saved: Break exceeded 90 minutes') || s.summary.includes('Auto-saved: Break exceeded 210 minutes'))) {
              return true;
            }

            return false;
          });

          if (sessionsToDelete.length > 0) {
            for (const sessionToDelete of sessionsToDelete) {
              await timeTrackingAPI.delete(sessionToDelete.id);
            }
          }
        } catch (error) {
          console.error('⚠️ Error cleaning up sessions:', error);
          // Don't fail auto-save if cleanup fails
        }

        toast({
          title: '⚠️ Session Auto-Saved',
          description: `Saved ${formatDuration(totalSeconds)} of work. Break exceeded 210 minutes.`,
          variant: 'destructive'
        });
      } else {
        toast({
          title: 'Break Time Exceeded',
          description: 'Break exceeded 210 minutes but not enough work time to save (minimum 10 minutes required)',
          variant: 'default'
        });
      }


      // Clear break check interval if it exists
      if (breakCheckIntervalRef.current) {
        clearInterval(breakCheckIntervalRef.current);
        breakCheckIntervalRef.current = null;
      }

      // Reset auto-save trigger flag
      autoSaveTriggeredRef.current = false;

      // 🚨 CRITICAL: Reset ALL state immediately to stop timer display
      setDayStartTime(null);
      setAccumulatedTime(0);
      setIsWorking(false);
      setIsOnBreak(false);
      setBreakStartTime(null);
      setTodaySessions([]);
      setCurrentSessionStart(null);
      setTimeIntervals([]);
      setCurrentTaskIds([]);
      setCurrentTaskTitles([]);
      setActiveTasks([]);

      // Force UI update by clearing localStorage immediately
      localStorage.removeItem(`timeTracking_${user.id}`);

      // Clear Firebase work state
      try {
        await userAPI.clearActiveWorkState(user.id);
      } catch (error) {
        console.error('Error clearing Firebase work state:', error);
      }

    } catch (error) {
      console.error('❌ Error auto-saving:', error);
      toast({
        title: 'Error',
        description: 'Failed to auto-save session',
        variant: 'destructive'
      });
      // Still reset to prevent stuck state

      // Clear break check interval if it exists
      if (breakCheckIntervalRef.current) {
        clearInterval(breakCheckIntervalRef.current);
        breakCheckIntervalRef.current = null;
      }

      // Reset auto-save trigger flag
      autoSaveTriggeredRef.current = false;

      setDayStartTime(null);
      setAccumulatedTime(0);
      setIsWorking(false);
      setIsOnBreak(false);
      setBreakStartTime(null);
      setTodaySessions([]);
      setCurrentSessionStart(null);
      setTimeIntervals([]);
      localStorage.removeItem(`timeTracking_${user.id}`);

      try {
        await userAPI.clearActiveWorkState(user.id);
      } catch (err) {
        console.error('Error clearing Firebase work state:', err);
      }
    }
  }, [accumulatedTime, isOnBreak, isWorking, breakStartTime, dayStartTime, timeIntervals, user.id, toast]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 5000); // Update every 5 seconds
    return () => clearInterval(timer);
  }, []);

  // 🚫 PERIODIC SAVE DISABLED - Was causing time inflation bug
  // The currentSessionStart timestamp is the source of truth for elapsed time
  // Time is saved when user explicitly takes break or ends day
  // DO NOT RE-ENABLE without thorough testing

  // Auto-logout and auto-save based on inactivity
  useEffect(() => {
    let lastActivity = Date.now();
    let checkTimer;

    const resetActivity = () => {
      lastActivity = Date.now();
    };

    const checkInactivity = () => {
      const inactiveTime = Date.now() - lastActivity;

      // If on break and inactive for 1 hour (3600000ms), open done dialog
      if (isOnBreak && inactiveTime >= 3600000 && dayStartTime) {
        toast({
          title: 'Inactivity Detected',
          description: 'You have been on break for 1 hour. Please complete your day.',
          variant: 'default'
        });
        setShowDoneDialog(true);
      }
      // If NOT working (and not on break) and inactive for 12 hours, logout
      else if (!isWorking && !isOnBreak && inactiveTime >= 43200000) {
        toast({
          title: 'Session Expired',
          description: 'You have been logged out due to inactivity',
          variant: 'default'
        });
        setTimeout(() => {
          localStorage.removeItem('user');
          window.location.href = '/';
        }, 2000);
      }
    };

    // Track user activity
    const activityEvents = ['mousedown', 'keydown', 'scroll', 'touchstart', 'mousemove'];
    activityEvents.forEach(event => {
      window.addEventListener(event, resetActivity);
    });

    // Check every minute
    checkTimer = setInterval(checkInactivity, 60000);

    return () => {
      clearInterval(checkTimer);
      activityEvents.forEach(event => {
        window.removeEventListener(event, resetActivity);
      });
    };
  }, [isWorking, isOnBreak, dayStartTime]);

  useEffect(() => {
    loadData();
  }, [user.id]);

  // Reset file version selector when task changes
  useEffect(() => {
    setSelectedFileVersion(0);
  }, [clockInForm.taskId]);

  // Cross-tab syncing: Listen for changes in localStorage from other tabs (with staleness protection)
  useEffect(() => {
    const handleStorageChange = (e) => {
      // Only respond to changes in our user's timeTracking data
      if (e.key === `timeTracking_${user.id}` && e.newValue) {
        try {
          const state = JSON.parse(e.newValue);

          // 🚨 NEW: Validate state is not stale (older than current state)
          const stateTimestamp = state.lastUpdated ? new Date(state.lastUpdated) : new Date(0);
          const currentTimestamp = dayStartTime || new Date(0);

          // Reject if incoming state is from a different day or too old
          const today = new Date().toDateString();
          const stateDate = state.dayStartTime ? new Date(state.dayStartTime).toDateString() : null;

          if (stateDate && stateDate !== today) {
            console.log('🚫 Cross-tab sync: Rejected stale state from different day');
            return;
          }

          // Additional check: reject if state is more than 1 hour old
          const stateAge = Date.now() - stateTimestamp.getTime();
          if (stateAge > 60 * 60 * 1000) {
            console.log('🚫 Cross-tab sync: Rejected stale state (>1 hour old)');
            return;
          }

          console.log('✅ Cross-tab sync: Syncing state from another tab');

          // Update all state from the other tab
          if (state.dayStartTime) setDayStartTime(new Date(state.dayStartTime));

          // 🚨 CRITICAL FIX: Calculate accumulatedTime from intervals, don't trust the stored value
          if (state.timeIntervals && Array.isArray(state.timeIntervals)) {
            setTimeIntervals(state.timeIntervals);

            // Recalculate from intervals to prevent corruption
            const calculatedAccumulatedTime = state.timeIntervals.reduce((sum, interval) => {
              if (interval.startTime && interval.endTime) {
                const duration = Math.floor((new Date(interval.endTime) - new Date(interval.startTime)) / 1000);
                return sum + duration;
              }
              return sum;
            }, 0);

            setAccumulatedTime(calculatedAccumulatedTime);
            console.log(`📊 Recalculated accumulated time: ${calculatedAccumulatedTime}s from ${state.timeIntervals.length} intervals`);
          } else {
            setAccumulatedTime(0);
          }

          setIsWorking(state.isWorking || false);
          setIsOnBreak(state.isOnBreak || false);
          if (state.breakStartTime) setBreakStartTime(new Date(state.breakStartTime));
          if (state.currentSessionStart) setCurrentSessionStart(new Date(state.currentSessionStart));
          if (state.todaySessions) {
            setTodaySessions(state.todaySessions.map(s => ({
              ...s,
              startTime: new Date(s.startTime)
            })));
          }
        } catch (error) {
          console.error('❌ Error syncing work state from other tab:', error);
        }
      }
    };

    // Listen for storage events (fired when localStorage changes in other tabs)
    window.addEventListener('storage', handleStorageChange);

    return () => window.removeEventListener('storage', handleStorageChange);
  }, [user.id, dayStartTime]);

  // ⚠️ OLD COMPONENT-SPECIFIC BREAK MONITORING REMOVED
  // Now handled globally in AuthContext for all users regardless of current page

  // 🚨 CRITICAL: Auto-save monitoring for breaks exceeding 210 minutes
  // This effect handles BOTH:
  // 1. Periodic checks during an active break (every 60 seconds)
  // 2. Backfill on mount for breaks that already exceeded 210 minutes
  useEffect(() => {
    const MAX_BREAK_DURATION = 12600; // 210 minutes in seconds

    const checkBreakDuration = () => {
      if (isOnBreak && breakStartTime && !autoSaveTriggeredRef.current) {
        // Ensure breakStartTime is a Date object
        const breakStart = breakStartTime instanceof Date ? breakStartTime : new Date(breakStartTime);
        const now = new Date();
        const breakDuration = (now - breakStart) / 1000; // seconds
        const breakMinutes = Math.floor(breakDuration / 60);


        if (breakDuration >= MAX_BREAK_DURATION) {

          // Trigger auto-save immediately
          autoSaveTriggeredRef.current = true;
          handleAutoSaveDay();
        }
      }
    };

    // IMMEDIATE CHECK: Run on mount and when dependencies change (backfill for existing long breaks)
    checkBreakDuration();

    // PERIODIC CHECK: Set up interval to check every 60 seconds while on break
    let checkInterval = null;
    if (isOnBreak && breakStartTime && !autoSaveTriggeredRef.current) {
      checkInterval = setInterval(checkBreakDuration, 60000); // Check every 60 seconds
    }

    // Cleanup: Clear interval when break ends or component unmounts
    return () => {
      if (checkInterval) {
        clearInterval(checkInterval);
      }
    };
  }, [isOnBreak, breakStartTime, accumulatedTime, handleAutoSaveDay]);

  const loadData = async () => {
    try {
      setLoading(true);

      // Load data for the selected user (Vahid can view anyone, others see only themselves)
      const targetUserId = isVahid ? viewingUserId : user.id;

      // CRITICAL: Load only essential data for CURRENT USER first (parallel)
      // This makes the page interactive MUCH faster
      const [sessionsData, statsData] = await Promise.all([
        timeTrackingAPI.getAll(targetUserId, null, 365, false), // Load ALL sessions (1 year should cover everything)
        timeTrackingAPI.getStats(targetUserId)
      ]);

      setAllSessions(sessionsData);
      setStats(statsData);
      setLoading(false); // IMPORTANT: Stop loading immediately after user data loads

      // LAZY LOAD: Load team data and tasks in background AFTER page is interactive
      // This doesn't block the UI
      setTimeout(async () => {
        try {
          // Load users only once
          if (allUsers.length === 0) {
            const usersData = await userAPI.getAll();
            setAllUsers(usersData.sort((a, b) => (a.displayOrder || 999) - (b.displayOrder || 999)));
          }

          // Load team data in background - get ALL data since October 2024
          // Load Task V2 data from Firebase instead of old taskAPI
          const [teamStats, allTeamSessionsData, allTasksFromFirebase] = await Promise.all([
            timeTrackingAPI.getTeamOverviewStats(),
            allTeamSessions.length === 0 ? timeTrackingAPI.getAll(null, null, 365, false) : Promise.resolve(allTeamSessions),
            loadTaskV2Data() // Load from Firebase Task V2
          ]);

          setTeamOverviewStats(teamStats);
          if (allTeamSessions.length === 0) {
            setAllTeamSessions(allTeamSessionsData);
          }

          // Filter active tasks (not completed) from Task V2 data
          const activeTasksFromDB = allTasksFromFirebase.filter(t => t.status !== 'completed');

          // Get current user's name for matching
          // Task V2 uses names like "Vahid", "Aydin", etc. as assignees
          const currentUserName = user.name;

          // Filter tasks assigned to current user
          const myTasks = activeTasksFromDB.filter(t => {
            const assignee = (t.assignedTo || '').toLowerCase();
            const userName = currentUserName.toLowerCase();
            // Match by name (partial match to handle "Vahid" vs "Vahid Ibrahimov")
            return assignee.includes(userName.split(' ')[0]) || userName.includes(assignee.split(' ')[0]);
          });

          console.log(`📋 Found ${myTasks.length} tasks assigned to ${currentUserName}`);
          setTasks(myTasks);
          setAllTasks(activeTasksFromDB);
        } catch (error) {
          console.error('Error loading background data:', error);
        }
      }, 100); // Load after 100ms (page is already interactive)

    } catch (error) {
      console.error('Error loading time tracking data:', error);
      toast({
        title: 'Error',
        description: 'Failed to load time tracking data',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  // Reload data when viewingUserId changes (for Vahid)
  useEffect(() => {
    if (isVahid) {
      loadData();
    }
  }, [viewingUserId]);

  // Fetch live work states for all team members (ALL employees can see this for Team Work Overview)
  useEffect(() => {
    if (allUsers.length > 0) {
      const fetchActiveWorkStates = async () => {
        const states = {};
        // OPTIMIZATION: Batch fetch work states to reduce API calls
        // Instead of N individual calls, make fewer parallel requests
        try {
          await Promise.all(
            allUsers.map(async (member) => {
              try {
                const workState = await userAPI.getActiveWorkState(member.id);
                if (workState && (workState.isWorking || workState.isOnBreak)) {
                  states[member.id] = workState;
                }
              } catch (error) {
                // Silently fail for individual users to prevent blocking entire update
                console.error(`Error fetching work state for ${member.id}:`, error);
              }
            })
          );
          setActiveWorkStates(states);
        } catch (error) {
          console.error('Error fetching active work states:', error);
        }
      };

      fetchActiveWorkStates();

      // OPTIMIZED: Poll for updates every 30 seconds (reduced from 15s for better performance)
      const interval = setInterval(fetchActiveWorkStates, 30000);
      return () => clearInterval(interval);
    }
  }, [allUsers]);

  const formatDurationExact = (seconds) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  };

  const formatTimer = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const getCurrentElapsedTime = () => {
    if (!isWorking || !currentSessionStart) return accumulatedTime;
    const sessionElapsed = Math.floor((new Date() - currentSessionStart) / 1000);
    return accumulatedTime + sessionElapsed;
  };

  // Colors for charts - MUST be defined before useMemo hooks that use it
  const CHART_COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#ef4444'];

  // Load ALL data from October 2024 to today, display with zoom starting at last 7 days
  const prepareTeamActivityData = useMemo(() => {
    if (activeTab !== 'team-overview' || !allTeamSessions || allTeamSessions.length === 0) return null;

    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    // Filter out test/mock data and bad data
    const realSessions = allTeamSessions.filter(session => {
      const employeeName = (session.employeeName || '').toLowerCase();
      const empId = (session.employeeId || '').toLowerCase();
      const taskName = (session.taskName || '').toLowerCase();
      const description = (session.description || '').toLowerCase();

      // Filter out test users
      if (employeeName.includes('test') || empId.includes('test')) {
        return false;
      }

      // Filter out sessions where employeeName equals employeeId (data error)
      if (session.employeeName && session.employeeName === session.employeeId) {
        return false;
      }

      // Exclude any session containing "test overnight" in employee name, task, or description
      return !employeeName.includes('test overnight') &&
        !taskName.includes('test overnight') &&
        !description.includes('test overnight') &&
        !(employeeName.includes('test') && employeeName.includes('overnight')) &&
        !(taskName.includes('test') && taskName.includes('overnight')) &&
        !(description.includes('test') && description.includes('overnight'));
    });

    // Group sessions by date (excluding test data)
    const sessionsByDate = {};
    realSessions.forEach(session => {
      sessionsByDate[session.date] = (sessionsByDate[session.date] || 0) + (session.duration || 0);
    });

    // Find the earliest session date from actual data (excluding test data)
    let startDate;
    if (realSessions.length > 0) {
      const sortedDates = realSessions
        .map(s => s.date)
        .filter(d => d)
        .sort();

      if (sortedDates.length > 0) {
        // Use the actual first date where data exists
        startDate = new Date(sortedDates[0]);
      } else {
        // Fallback to today if no valid dates
        startDate = today;
      }
    } else {
      // Fallback to today if no sessions
      startDate = today;
    }

    // Generate data from actual start date to today (inclusive)
    // Calculate days between start and today
    const numDays = Math.ceil((today - startDate) / (1000 * 60 * 60 * 24)) + 1;

    const labels = [];
    const data = [];

    // Generate data for each day up to and including today only
    for (let i = 0; i < numDays; i++) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + i);
      const dateStr = date.toISOString().split('T')[0];

      // Stop if we've passed today
      if (dateStr > todayStr) break;

      let hours = sessionsByDate[dateStr] || 0;

      // Add live data for today
      if (dateStr === todayStr && activeWorkStates) {
        Object.values(activeWorkStates).forEach(state => {
          if (state?.isWorking && state.currentSessionStart) {
            const elapsed = Math.floor((Date.now() - new Date(state.currentSessionStart)) / 1000);
            hours += ((state.accumulatedTime || 0) + elapsed) / 3600;
          } else if (state?.accumulatedTime) {
            hours += state.accumulatedTime / 3600;
          }
        });
      }

      // Only show days with >= 10 hours (productive work days)
      // Days with < 10 hours are considered off days and shown as null
      const displayHours = hours >= 10 ? parseFloat(hours.toFixed(2)) : null;

      // Format label - show day and month for clarity
      const label = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

      labels.push(label);
      data.push(displayHours);
    }

    return {
      labels,
      datasets: [{
        label: 'Team Hours',
        data,
        borderColor: 'rgb(99, 102, 241)',
        backgroundColor: 'rgba(99, 102, 241, 0.1)',
        borderWidth: 2,
        tension: 0.4,
        fill: true,
        pointRadius: 2, // Small visible dots
        pointHoverRadius: 5, // Larger on hover
        pointBackgroundColor: 'rgb(99, 102, 241)',
        pointBorderColor: '#fff',
        pointBorderWidth: 1,
        spanGaps: true // Connect line across off days (no gaps)
      }]
    };
  }, [allTeamSessions, activeWorkStates, activeTab]);

  // Apply initial zoom to 7 days AFTER chart is rendered
  useEffect(() => {
    if (chartRef.current && prepareTeamActivityData && !hasSetInitialZoom.current) {
      const chart = chartRef.current;
      const totalDataPoints = prepareTeamActivityData.labels.length;

      if (totalDataPoints > 7) {
        // Wait for chart to be fully rendered and DOM to be ready
        setTimeout(() => {
          try {
            const last7DaysIndex = totalDataPoints - 7;

            // Safely check if chart is fully initialized
            if (chart && chart.scales && chart.scales.x) {
              // Use the zoom plugin's API safely
              chart.zoomScale('x', { min: last7DaysIndex, max: totalDataPoints - 1 });
              hasSetInitialZoom.current = true;

            } else {
            }
          } catch (error) {
            console.error('Error applying initial zoom:', error);
            // Fallback: the chart will show all data by default
          }
        }, 300); // Increased timeout to ensure chart is fully ready
      }
    }
  }, [chartRef.current, prepareTeamActivityData]);

  // Calculate chart options with initial 7-day zoom
  const chartOptions = useMemo(() => {
    if (!prepareTeamActivityData) return null;

    const totalDataPoints = prepareTeamActivityData.labels.length;
    const last7DaysIndex = Math.max(0, totalDataPoints - 7);


    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      layout: {
        padding: {
          top: 0,
          right: 0,
          bottom: 0,
          left: 0
        }
      },
      interaction: {
        mode: 'index',
        intersect: false,
      },
      onClick: (event, elements) => {
        // Handle click on data point
        if (elements && elements.length > 0) {
          const element = elements[0];
          const dataIndex = element.index;
          const label = prepareTeamActivityData.labels[dataIndex];
          const value = prepareTeamActivityData.datasets[0].data[dataIndex];

          if (!value) {
            return;
          }

          // Calculate the actual date for this data point
          // Find the start date from the data
          const sortedDates = allTeamSessions
            .map(s => s.date)
            .filter(d => d)
            .sort();

          if (sortedDates.length === 0) {
            return;
          }

          const startDate = new Date(sortedDates[0]);
          const clickedDate = new Date(startDate);
          clickedDate.setDate(startDate.getDate() + dataIndex);
          const dateStr = clickedDate.toISOString().split('T')[0];

          // Get all sessions for this date (excluding test data)
          const daySessions = allTeamSessions.filter(s => {
            if (s.date !== dateStr) return false;

            // Exclude test overnight sessions
            const taskName = (s.taskName || '').toLowerCase();
            const description = (s.description || '').toLowerCase();
            return !taskName.includes('test overnight') &&
              !description.includes('test overnight') &&
              !(taskName.includes('test') && taskName.includes('overnight')) &&
              !(description.includes('test') && description.includes('overnight'));
          });

          // Group by employee
          const employeeHours = {};
          daySessions.forEach(session => {
            const empName = session.employeeName || 'Unknown';
            employeeHours[empName] = (employeeHours[empName] || 0) + (session.duration || 0);
          });

          setSelectedDayData({
            date: dateStr,
            label: label,
            totalHours: value,
            sessions: daySessions,
            employeeHours: employeeHours
          });
          setShowDayDetailDialog(true);
        }
      },
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          backgroundColor: 'rgba(255, 255, 255, 0.98)',
          titleColor: '#6366f1',
          bodyColor: '#1f2937',
          borderColor: '#6366f1',
          borderWidth: 2,
          padding: 12,
          cornerRadius: 12,
          displayColors: false,
          callbacks: {
            label: (context) => `${context.parsed.y}h`
          }
        },
        zoom: {
          pan: {
            enabled: true,
            mode: 'x',
            modifierKey: null,
            threshold: 5
          },
          zoom: {
            wheel: {
              enabled: true,
              speed: 0.1,  // Same as the HTML example (10% zoom per scroll)
              modifierKey: null
            },
            pinch: {
              enabled: true
            },
            mode: 'x'
          },
          limits: {
            x: {
              min: 'original',  // Can zoom out to see all data
              max: 'original',  // Can zoom out to see all data
              minRange: 7  // Can't zoom in to show fewer than 7 days
            }
          }
        }
      },
      scales: {
        x: {
          grid: {
            display: false
          },
          ticks: {
            color: '#6366f1',
            font: {
              size: 11,
              weight: 500
            },
            maxRotation: 45,
            minRotation: 0,
            autoSkip: true,
            autoSkipPadding: 10
          }
        },
        y: {
          type: 'linear',
          beginAtZero: true,
          min: 0,
          suggestedMax: 40,
          grid: {
            color: 'rgba(99, 102, 241, 0.1)'
          },
          ticks: {
            color: '#6366f1',
            font: {
              size: 11,
              weight: 500
            },
            callback: (value) => value + 'h'
          }
        }
      }
    };
  }, [prepareTeamActivityData, allTeamSessions]);

  // Prepare Member Distribution Chart Data (selected month's hours) - Chart.js format
  const prepareMemberDistributionData = useMemo(() => {
    // Skip calculation if not on team overview tab or data not ready
    if (activeTab !== 'team-overview' || !allUsers || allUsers.length === 0 || !allTeamSessions) return null;

    const memberHours = {};

    // Get selected month's start and end dates
    const monthStart = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1);
    const monthEnd = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0); // Last day of month

    const monthStartStr = monthStart.toISOString().split('T')[0];
    const monthEndStr = monthEnd.toISOString().split('T')[0];

    // Filter sessions for selected month only (between 1st and last day)
    // AND exclude test/mock data
    const thisMonthSessions = allTeamSessions.filter(session => {
      if (!session.date || session.date < monthStartStr || session.date > monthEndStr) {
        return false;
      }

      // Exclude test users and sessions
      const empName = (session.employeeName || '').toLowerCase();
      const empId = (session.employeeId || '').toLowerCase();
      const taskName = (session.taskName || '').toLowerCase();
      const description = (session.description || '').toLowerCase();

      // Filter out test users
      if (empName.includes('test') || empId.includes('test')) {
        return false;
      }

      // Filter out sessions where employeeName equals employeeId (data error)
      if (session.employeeName && session.employeeName === session.employeeId) {
        return false;
      }

      // Exclude test overnight sessions
      return !taskName.includes('test overnight') &&
        !description.includes('test overnight') &&
        !(taskName.includes('test') && taskName.includes('overnight')) &&
        !(description.includes('test') && description.includes('overnight'));
    });

    // Group by employee and sum hours
    // IMPORTANT: Match employeeId to actual user to get correct name
    thisMonthSessions.forEach(session => {
      // Try to find the actual user by employeeId
      const actualUser = allUsers.find(u => u.id === session.employeeId);
      const empName = actualUser ? actualUser.name : (session.employeeName || 'Unknown');

      memberHours[empName] = (memberHours[empName] || 0) + (session.duration || 0);
    });

    // Add live data if exists
    allUsers.forEach(member => {
      const liveWorkState = activeWorkStates[member.id];
      if (liveWorkState && (liveWorkState.isWorking || liveWorkState.isOnBreak)) {
        const accumulatedHours = (liveWorkState.accumulatedTime || 0) / 3600;

        if (liveWorkState.isWorking && liveWorkState.currentSessionStart) {
          const sessionStart = new Date(liveWorkState.currentSessionStart);
          const currentLapSeconds = Math.floor((Date.now() - sessionStart.getTime()) / 1000);
          memberHours[member.name] = (memberHours[member.name] || 0) + accumulatedHours + (currentLapSeconds / 3600);
        } else {
          memberHours[member.name] = (memberHours[member.name] || 0) + accumulatedHours;
        }
      }
    });

    // Convert to Chart.js format
    const sortedMembers = Object.entries(memberHours)
      .filter(([_, hours]) => hours > 0)
      .sort((a, b) => b[1] - a[1]);

    const labels = sortedMembers.map(([name]) => name);
    const data = sortedMembers.map(([_, hours]) => parseFloat(hours.toFixed(2)));

    return {
      labels,
      datasets: [{
        data,
        backgroundColor: CHART_COLORS,
        borderColor: '#fff',
        borderWidth: 2,
        hoverOffset: 15
      }]
    };
  }, [allUsers, allTeamSessions, activeWorkStates, activeTab, selectedMonth]);

  const handleStartWork = async () => {
    const now = new Date();

    // CRITICAL: Reset accumulated time to 0 for fresh start
    // This prevents double-counting hours from previous auto-saved sessions
    setAccumulatedTime(0);

    // Reset auto-save flag and break check interval
    if (autoSaveTriggeredRef.current) {
      autoSaveTriggeredRef.current = false;
    }
    if (breakCheckIntervalRef.current) {
      clearInterval(breakCheckIntervalRef.current);
      breakCheckIntervalRef.current = null;
    }

    // Location tracking removed - no longer capturing location data

    setDayStartTime(now);
    setCurrentSessionStart(now);
    setIsWorking(true);
    setIsOnBreak(false);

    // 🆕 Set multiple active tasks
    setCurrentTaskIds(clockInForm.taskIds || []);
    setCurrentTaskTitles(clockInForm.taskTitles || []);

    // 🆕 Initialize active tasks with 'active' status
    const newActiveTasks = (clockInForm.taskIds || []).map((id, index) => {
      // Get subtasks selected for this task
      const taskSubtasks = (clockInForm.selectedSubtasks || []).filter(s => s.parentTaskId === id);
      return {
        id,
        title: clockInForm.taskTitles[index] || '',
        status: 'active',
        selectedSubtasks: taskSubtasks // Store selected subtasks with each task
      };
    });
    setActiveTasks(newActiveTasks);

    // Reset time intervals for fresh start
    setTimeIntervals([]);

    // Store selected subtasks in a temporary state (will be saved with interval)
    window.currentSubtasks = clockInForm.selectedSubtasks || [];

    setShowClockInDialog(false);

    // 🆕 Create sessions for all selected tasks
    const newSessions = (clockInForm.taskIds || []).map((taskId, index) => ({
      taskTitle: clockInForm.taskTitles[index] || '',
      taskId: taskId,
      notes: clockInForm.notes,
      startTime: now
    }));

    // Start fresh todaySessions array (don't carry over old sessions)
    setTodaySessions(newSessions);

    // Track unique tasks worked on today
    (clockInForm.taskIds || []).forEach((taskId) => {
      if (taskId !== 'general' && !tasksWorkedOnToday.find(t => t.id === taskId)) {
        const taskInfo = allTasks.find(t => t.id === taskId) || tasks.find(t => t.id === taskId);
        if (taskInfo) {
          setTasksWorkedOnToday(prev => [...prev, taskInfo]);
        }
      }
    });

    setClockInForm({ taskIds: [], taskTitles: [], notes: '', attachments: [], selectedSubtasks: [] });


    // 💾 Immediately save to Firebase - this will trigger real-time sync across all devices  
    try {
      // 🚨 FIX: Set self-update flag to prevent circular loop
      isSelfUpdateRef.current = true;
      lastLocalUpdateRef.current = now.getTime();

      // 🌍 Get user's timezone information
      const timezoneInfo = getUserTimezone();

      await userAPI.saveActiveWorkState(user.id, {
        dayStartTime: now.toISOString(),
        accumulatedTime: 0,
        isWorking: true,
        isOnBreak: false,
        breakStartTime: null,
        currentSessionStart: now.toISOString(),
        currentTaskIds: clockInForm.taskIds || [],
        currentTaskTitles: clockInForm.taskTitles || [],
        activeTasks: newActiveTasks, // 🆕 Store tasks with status
        todaySessions: newSessions.map(s => ({ ...s, startTime: s.startTime.toISOString() })),
        // Location tracking removed - no location data saved
        timeIntervals: [],
        timezone: timezoneInfo.timezone, // 🌍 Store worker's timezone
        timezoneOffset: timezoneInfo.timezoneOffset, // 🌍 UTC offset in minutes
        timezoneDisplay: timezoneInfo.timezoneDisplay, // 🌍 Human-readable
        lastUpdated: now.toISOString()
      });

      // Reset flag after short delay
      setTimeout(() => {
        isSelfUpdateRef.current = false;
      }, 500);
    } catch (error) {
      console.error('❌ Failed to save work state to Firebase:', error);
      isSelfUpdateRef.current = false; // Reset on error
    }

    toast({
      title: '⏰ Started Working',
      description: 'Timer started from 00:00 and tracking location'
    });
  };

  const handleTakeBreak = async () => {
    try {
      if (!isWorking) return;

      // 📝 LOG: Taking break - capture state before change
      const beforeState = {
        accumulatedTime,
        intervalsCount: timeIntervals.length,
        dayStartTime: dayStartTime?.toISOString(),
        currentSessionStart: currentSessionStart?.toISOString()
      };

      // Location tracking removed - no longer capturing location data

      // Save this work interval (lap) WITH TASK INFO AND SUBTASKS
      const intervalEndTime = new Date();
      const interval = {
        id: Date.now(),
        type: 'work',
        startTime: currentSessionStart?.toISOString() || new Date().toISOString(), // 🚨 FIX: Always use ISO string
        endTime: intervalEndTime.toISOString(), // 🚨 FIX: Always use ISO string
        startLocation: null,
        endLocation: null,
        trail: [],
        taskIds: currentTaskIds, // Link lap to tasks (multi-task support)
        taskTitles: currentTaskTitles,
        subtaskIds: (window.currentSubtasks || []).map(s => s.id).join(','), // Convert to string for backend
        subtaskInfo: window.currentSubtasks || [] // Keep full subtask info for file uploads
      };

      const newIntervals = [...timeIntervals, interval];
      setTimeIntervals(newIntervals);

      // Track tasks if not already tracked
      currentTaskIds.forEach(taskId => {
        if (taskId !== 'general' && !tasksWorkedOnToday.find(t => t.id === taskId)) {
          const taskInfo = allTasks.find(t => t.id === taskId) || tasks.find(t => t.id === taskId);
          if (taskInfo) {
            setTasksWorkedOnToday([...tasksWorkedOnToday, taskInfo]);
          }
        }
      });

      // Accumulate the time worked in this session
      // 🚨 SAFEGUARD: Handle case where currentSessionStart might be null
      let sessionElapsed = 0;
      if (currentSessionStart) {
        sessionElapsed = Math.floor((new Date() - currentSessionStart) / 1000);
      } else {
        console.error('🚨 currentSessionStart is null in handleTakeBreak!');
        frontendLogger.log('ERROR', user?.id, {
          action: 'TAKE_BREAK',
          error: 'currentSessionStart is null',
          accumulatedTime
        });
      }
      const newAccumulatedTime = accumulatedTime + sessionElapsed;
      setAccumulatedTime(newAccumulatedTime);

      // 📝 LOG: Break started - capture new state
      frontendLogger.log('TAKE_BREAK', user?.id, {
        beforeState,
        afterState: {
          sessionElapsed,
          newAccumulatedTime,
          intervalsCount: newIntervals.length
        }
      });

      const breakTime = new Date();
      setIsWorking(false);
      setIsOnBreak(true);
      setBreakStartTime(breakTime);
      setCurrentSessionStart(null);


      // Clear current location marker when pausing

      // Save updated work state to Firebase immediately (so Vahid can see the lap)
      try {
        // 🚨 FIX: Set self-update flag to prevent circular loop
        isSelfUpdateRef.current = true;
        lastLocalUpdateRef.current = Date.now();

        // 🚨 CRITICAL: Convert Date objects to ISO strings for proper serialization
        const intervalsWithISODates = newIntervals.map(interval => ({
          ...interval,
          startTime: interval.startTime instanceof Date ? interval.startTime.toISOString() : interval.startTime,
          endTime: interval.endTime instanceof Date ? interval.endTime.toISOString() : interval.endTime
        }));

        await userAPI.saveActiveWorkState(user.id, {
          dayStartTime: dayStartTime?.toISOString(), // 🚨 CRITICAL FIX: Must save to prevent data loss
          startLocation: null, // 🚨 CRITICAL FIX: Must save to prevent data loss
          todaySessions: todaySessions.map(s => ({ ...s, startTime: s.startTime.toISOString() })), // 🚨 CRITICAL FIX: Must save to prevent data loss
          isWorking: false,
          isOnBreak: true,
          accumulatedTime: newAccumulatedTime,
          currentSessionStart: null,
          breakStartTime: new Date().toISOString(),
          locationTrail: [],
          timeIntervals: intervalsWithISODates, // Include the laps with task info - NOW WITH ISO DATES
          currentTaskIds: currentTaskIds,
          currentTaskTitles: currentTaskTitles,
          activeTasks: activeTasks,
          lastUpdated: new Date().toISOString()
        });

        // 🚨 FIX: Reset flag ONLY after confirming save completed (not on a timer!)
        // The await above ensures we don't reset until Firebase has the data
        setTimeout(() => {
          isSelfUpdateRef.current = false;
        }, 2000); // Increased to 2 seconds to ensure Firebase sync completes
      } catch (error) {
        isSelfUpdateRef.current = false; // Reset on error
        console.error('Failed to save work state to Firebase:', error);

        // 📝 LOG: Firebase save failed!
        frontendLogger.log('ERROR', user?.id, {
          action: 'TAKE_BREAK_SAVE_FAILED',
          error: error.message,
          newAccumulatedTime
        });
      }

      toast({
        title: '☕ Break Started',
        description: `Lap ${newIntervals.length} saved - Timer paused`
      });
    } catch (error) {
      console.error('Error in handleTakeBreak:', error);
      toast({
        title: 'Error',
        description: 'Failed to pause work. Please try again.',
        variant: 'destructive'
      });
    }
  };

  const handleCreateNewTask = async () => {

    try {
      setIsCreatingTask(true);

      // Validate required fields
      if (!newTaskForm.title.trim()) {
        toast({
          title: '⚠️ Task Title Required',
          description: 'Please enter a task title',
          variant: 'destructive'
        });
        setIsCreatingTask(false);
        return;
      }

      if (!newTaskForm.workStreamId) {
        toast({
          title: '⚠️ Work Stream Required',
          description: 'Please select a work stream',
          variant: 'destructive'
        });
        setIsCreatingTask(false);
        return;
      }

      if (!newTaskForm.week) {
        toast({
          title: '⚠️ Week Required',
          description: 'Please select a week',
          variant: 'destructive'
        });
        setIsCreatingTask(false);
        return;
      }

      // Generate unique task ID
      const taskId = Date.now();
      const workStreamId = parseInt(newTaskForm.workStreamId);

      // Create Task V2 format task object
      // 🚨 CRITICAL FIX: Use 'progress' status (not 'in-progress') to match task-v2.html format
      const newTask = {
        id: taskId,
        title: newTaskForm.title.trim(),
        description: newTaskForm.description.trim() || '',
        status: 'progress',  // Must be 'progress' (not 'in-progress') for Task V2 compatibility
        priority: newTaskForm.priority || 'medium',
        assignee: user.name,
        weeks: [newTaskForm.week],  // Task V2 uses weeks array
        week: newTaskForm.week,      // Also set legacy field
        subtasks: [],
        attachments: [],
        created: new Date().toISOString().split('T')[0],
        startedAt: new Date().toISOString().split('T')[0],  // Track when task was started
        workStreamId: workStreamId
      };

      // Save to Firebase taskv2_tasks collection
      const docId = `task_${workStreamId}_${taskId}`;
      await setDoc(doc(db, 'taskv2_tasks', docId), newTask);
      console.log(`✅ Created Task V2: ${newTask.title} in work stream ${workStreamId}, week ${newTaskForm.week}`);

      // Create the task object for local state (matching format from loadTaskV2Data)
      const workStream = workStreams.find(ws => ws.id === workStreamId);
      const localTask = {
        ...newTask,
        id: `taskv2_${workStreamId}_${taskId}`,
        workStream: workStream?.name || 'Unknown',
        workStreamId: workStreamId
      };

      // Add to local state immediately
      setTasks([...tasks, localTask]);
      setAllTasks([...allTasks, localTask]);

      // Auto-select the newly created task
      setClockInForm({
        ...clockInForm,
        taskIds: [...clockInForm.taskIds, localTask.id],
        taskTitles: [...clockInForm.taskTitles, localTask.title]
      });

      // Reset form and close dialog
      setNewTaskForm({ title: '', description: '', priority: 'medium', workStreamId: '', week: '' });
      setShowCreateTaskDialog(false);

      toast({
        title: '✅ Task Created',
        description: `"${newTask.title}" has been created in ${workStream?.name || 'work stream'} and selected`,
        variant: 'default'
      });

    } catch (error) {
      console.error('❌ Error creating task:', error);
      toast({
        title: '❌ Failed to Create Task',
        description: error.message || 'An error occurred while creating the task',
        variant: 'destructive'
      });
    } finally {
      setIsCreatingTask(false);
    }
  };

  const handleResumeWork = async () => {
    try {
      // 📝 LOG: Resuming work - capture state before change
      const beforeState = {
        accumulatedTime,
        isOnBreak,
        breakStartTime: breakStartTime?.toISOString(),
        intervalsCount: timeIntervals.length
      };

      // 🚨 CRITICAL FIX: Save break interval BEFORE clearing break state
      const breakEndTime = new Date();
      if (breakStartTime) {
        const breakInterval = {
          id: Date.now(),
          type: 'break',
          startTime: breakStartTime.toISOString(),
          endTime: breakEndTime.toISOString(),
          startLocation: null, // Location where break started
          endLocation: null, // Will be set when getting new location
          trail: []
        };

        const newIntervals = [...timeIntervals, breakInterval];
        setTimeIntervals(newIntervals);
      }

      // 🚨 CRITICAL: Update UI state IMMEDIATELY and SYNCHRONOUSLY to prevent lag
      const newSessionStart = new Date();
      setIsWorking(true);
      setIsOnBreak(false);
      setBreakStartTime(null);
      setCurrentSessionStart(newSessionStart);

      // 📝 LOG: Work resumed
      frontendLogger.log('RESUME_WORK', user?.id, {
        beforeState,
        afterState: {
          accumulatedTime,
          newSessionStart: newSessionStart.toISOString()
        }
      });

      // Reset auto-save flag when resuming work (new break period starts fresh)
      autoSaveTriggeredRef.current = false;
      autoSaveTriggeredRef.current = false;

      // 🆕 Update current tasks from Resume dialog form (multi-task support)
      const resumeTaskIds = clockInForm.taskIds || [];
      const resumeTaskTitles = clockInForm.taskTitles || [];

      setCurrentTaskIds(resumeTaskIds);
      setCurrentTaskTitles(resumeTaskTitles);

      // 🆕 Add new tasks to activeTasks while keeping existing ones
      const newTasksToAdd = resumeTaskIds.map((id, index) => ({
        id,
        title: resumeTaskTitles[index] || '',
        status: 'active'
      })).filter(newTask => !activeTasks.find(t => t.id === newTask.id));

      if (newTasksToAdd.length > 0) {
        setActiveTasks(prev => [...prev, ...newTasksToAdd]);
      }

      // Store selected subtasks for this work segment
      window.currentSubtasks = clockInForm.selectedSubtasks || [];

      // Track unique tasks worked on today
      resumeTaskIds.forEach((taskId) => {
        if (taskId !== 'general' && !tasksWorkedOnToday.find(t => t.id === taskId)) {
          const taskInfo = allTasks.find(t => t.id === taskId) || tasks.find(t => t.id === taskId);
          if (taskInfo) {
            setTasksWorkedOnToday(prev => [...prev, taskInfo]);
          }
        }
      });


      // Location tracking removed

      // 🚨 CRITICAL: Immediately save to Firebase to prevent global monitoring from overwriting
      const updatedState = {
        dayStartTime: dayStartTime?.toISOString() || new Date().toISOString(),
        accumulatedTime: accumulatedTime || 0,
        isWorking: true,
        isOnBreak: false,
        breakStartTime: null,
        currentSessionStart: newSessionStart.toISOString(),
        currentTaskIds: resumeTaskIds,
        currentTaskTitles: resumeTaskTitles,
        activeTasks: activeTasks, // 🆕 Save all active/done tasks
        todaySessions: todaySessions || [],
        startLocation: null,
        endLocation: null,
        locationTrail: [],
        timeIntervals: timeIntervals || [],
        lastUpdated: new Date().toISOString()
      };

      // 🚨 FIX: Set self-update flag to prevent circular loop
      isSelfUpdateRef.current = true;
      lastLocalUpdateRef.current = Date.now();

      // Save immediately to Firebase (no debounce)
      await userAPI.saveActiveWorkState(user.id, updatedState);

      // 🚨 FIX: Increased timeout to ensure Firebase sync completes
      setTimeout(() => {
        isSelfUpdateRef.current = false;
      }, 2000);

      // Clear current location marker - it will be set by location tracking

      toast({
        title: '▶️ Resumed Work',
        description: `Working on: ${clockInForm.taskTitle}`
      });
    } catch (error) {
      console.error('Error in handleResumeWork:', error);
      toast({
        title: 'Error',
        description: 'Failed to resume work. Please try again.',
        variant: 'destructive'
      });
    }
  };

  const handleDoneForDay = async () => {

    // Prevent duplicate submissions
    if (isSavingDayEnd) {
      return;
    }

    try {
      setIsSavingDayEnd(true);

      // 🚨 CRITICAL FIX: Ensure timeIntervals is never undefined/null
      // This prevents 422 validation errors when saving

      // If timeIntervals is empty/undefined but we have accumulatedTime, something went wrong
      // Re-sync from Firebase to recover the data
      if ((!timeIntervals || timeIntervals.length === 0) && accumulatedTime > 600) {
        try {
          const firebaseState = await userAPI.getActiveWorkState(user.id);
          if (firebaseState && firebaseState.timeIntervals && firebaseState.timeIntervals.length > 0) {
            setTimeIntervals(firebaseState.timeIntervals);
            // Wait a bit for state to update
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        } catch (error) {
          console.error('Failed to recover timeIntervals from Firebase:', error);
        }
      }

      // 🚨 FIX: If user is on break when ending day, save the break interval
      if (isOnBreak && breakStartTime) {
        const breakEndTime = new Date();
        const breakInterval = {
          id: Date.now(),
          type: 'break',
          startTime: breakStartTime.toISOString(),
          endTime: breakEndTime.toISOString(),
          startLocation: null,
          endLocation: null,
          trail: []
        };

        const intervalsWithBreak = [...timeIntervals, breakInterval];
        setTimeIntervals(intervalsWithBreak);
        setCurrentTimeIntervalsForDialog(intervalsWithBreak);

      }

      // 🚨 UPDATED: Check if we need to finalize current work session
      // If intervals were already finalized when dialog opened, skip this step
      if (isWorking && currentSessionStart && currentTimeIntervalsForDialog.length === timeIntervals.length) {
        // Location tracking removed

        // Calculate session elapsed time
        const sessionElapsed = Math.floor((new Date() - currentSessionStart) / 1000);
        const newAccumulatedTime = accumulatedTime + sessionElapsed;

        // Create final interval for current work session
        const finalInterval = {
          id: Date.now(),
          startTime: currentSessionStart.toISOString(),
          endTime: new Date().toISOString(),
          startLocation: null,
          endLocation: null,
          type: 'work',
          taskIds: currentTaskIds, // Multi-task support
          taskTitles: currentTaskTitles,
          selectedSubtasks: []
        };

        // ⚠️ CRITICAL FIX: Update state immediately with the new interval
        // Store the intervals that will be used in the dialog
        const updatedIntervals = [...timeIntervals, finalInterval];
        setTimeIntervals(updatedIntervals);
        setCurrentTimeIntervalsForDialog(updatedIntervals);
        setAccumulatedTime(newAccumulatedTime);

        // Track tasks if not already tracked
        currentTaskIds.forEach(taskId => {
          if (taskId !== 'general' && !tasksWorkedOnToday.find(t => t.id === taskId)) {
            const taskInfo = allTasks.find(t => t.id === taskId) || tasks.find(t => t.id === taskId);
            if (taskInfo) {
              setTasksWorkedOnToday([...tasksWorkedOnToday, taskInfo]);
            }
          }
        });
      } else if (currentTimeIntervalsForDialog.length > timeIntervals.length) {
      } else {
        // If not working, just use current timeIntervals for the dialog
        setCurrentTimeIntervalsForDialog(timeIntervals);
      }

      // Stop working state NOW (on submission)
      // 🚨 CRITICAL FIX: Also clear break state when ending session
      setIsWorking(false);
      setIsOnBreak(false); // Clear break state to prevent stuck break status
      setBreakStartTime(null); // Clear break start time
      setCurrentSessionStart(null);

      // Continue with validation and saving...

      // Location tracking removed - no longer needed
      // All location references have been removed from the application

      // Finalize current session if working
      let finalElapsed = accumulatedTime;
      if (isWorking && currentSessionStart) {
        const sessionElapsed = Math.floor((new Date() - currentSessionStart) / 1000);
        finalElapsed += sessionElapsed;
      }

      const totalHours = finalElapsed / 3600;

      if (!doneForm.summary) {
        toast({
          title: 'Summary Required',
          description: 'Please enter a summary of your work',
          variant: 'destructive'
        });
        setIsSavingDayEnd(false);
        return;
      }

      // 🚨 FIX: Check if all tasks have files uploaded (handle both old and new format)
      const uniqueTaskIds = new Set();
      const intervalsToValidate = currentTimeIntervalsForDialog.length > 0 ? currentTimeIntervalsForDialog : timeIntervals;


      intervalsToValidate.forEach(interval => {
        // Handle both old (singular) and new (plural/array) format
        const intervalTaskIds = interval.taskIds || (interval.taskId ? [interval.taskId] : []);

        intervalTaskIds.forEach(taskId => {
          if (taskId && taskId !== 'general' && taskId !== '') {
            uniqueTaskIds.add(taskId);
          }
        });
      });


      // If there are specific tasks, check all tasks have files
      if (uniqueTaskIds.size > 0) {
        for (const taskId of uniqueTaskIds) {
          const hasFiles = doneForm.taskAttachments[taskId] && doneForm.taskAttachments[taskId].length > 0;

          if (!hasFiles) {
            console.error(`❌ Task ${taskId} missing files!`);
            toast({
              title: 'Files Required',
              description: 'Please upload files for all tasks you worked on',
              variant: 'destructive'
            });
            setIsSavingDayEnd(false);
            return;
          }
        }
      } else {
        // No specific tasks - require general work files
        if (!doneForm.generalWorkFiles || doneForm.generalWorkFiles.length === 0) {
          console.error('❌ General work files missing!');
          toast({
            title: 'Files Required',
            description: 'Please upload work files to complete your day',
            variant: 'destructive'
          });
          setIsSavingDayEnd(false);
          return;
        }
      }

      // Track upload success/failures
      let uploadErrors = [];
      let successfulUploads = 0;
      let totalFilesToUpload = (doneForm.generalWorkFiles?.length || 0);

      // Count task attachment files
      Object.values(doneForm.taskAttachments).forEach(files => {
        if (files) totalFilesToUpload += files.length;
      });

      // Upload general work files (always required)
      let generalWorkFileUrls = [];
      if (doneForm.generalWorkFiles && doneForm.generalWorkFiles.length > 0) {
        toast({
          title: 'Uploading Work Files...',
          description: `Uploading ${doneForm.generalWorkFiles.length} work file(s)`
        });

        for (const file of doneForm.generalWorkFiles) {
          try {
            const uploadResult = await taskAPI.uploadFile(file);
            generalWorkFileUrls.push({
              fileUrl: uploadResult.fileUrl,
              fileName: file.name,
              uploadedAt: new Date().toISOString()
            });
            successfulUploads++;
          } catch (error) {
            console.error('Error uploading general work file:', error);
            uploadErrors.push(`${file.name}: ${error.message || 'Upload failed'}`);
            toast({
              title: 'Upload Error',
              description: `Failed to upload ${file.name}`,
              variant: 'destructive'
            });
          }
        }
      }

      // Upload task attachments
      if (Object.keys(doneForm.taskAttachments).length > 0) {
        // Count how many files actually need uploading (exclude already uploaded)
        let filesToUploadCount = 0;
        Object.values(doneForm.taskAttachments).forEach(files => {
          if (files) {
            filesToUploadCount += files.filter(f => !f.alreadyUploaded).length;
          }
        });

        if (filesToUploadCount > 0) {
          toast({
            title: 'Uploading Task Files...',
            description: `Uploading ${filesToUploadCount} new attachment(s) for tasks`
          });
        }

        for (const [taskId, files] of Object.entries(doneForm.taskAttachments)) {
          if (files && files.length > 0) {
            for (const file of files) {
              // 🚨 FIX: Handle already uploaded files (from break time)
              if (file.alreadyUploaded) {

                // 🔧 CRITICAL: Add already-uploaded file to session's file list
                // This ensures the session table shows these files
                generalWorkFileUrls.push({
                  fileUrl: file.fileUrl,  // Use existing URL
                  fileName: file.name,
                  uploadedAt: file.uploadedAt || new Date().toISOString(),
                  taskId: taskId  // Track which task this file is from
                });

                successfulUploads++;
                continue; // Don't upload again, but we've captured the URL
              }

              try {
                const uploadResult = await taskAPI.uploadFile(file);

                // Check if there are selected subtasks for this task
                // Filter subtasks that belong to this specific task
                const selectedSubtasksForTask = (window.currentSubtasks || []).filter(s => s.parentTaskId === taskId);

                // ALWAYS add to parent task first
                try {
                  await taskAPI.addAttachment(taskId, {
                    fileUrl: uploadResult.fileUrl,
                    fileName: file.name,
                    uploadedBy: user.name,
                    taskSessionId: new Date().toISOString()
                  });
                  console.log(`✅ Added attachment to parent task: ${taskId}`);
                } catch (parentError) {
                  console.error(`Failed to add attachment to parent task ${taskId}:`, parentError);
                }

                // ALSO add to each selected subtask (if any)
                if (selectedSubtasksForTask.length > 0) {
                  for (const subtask of selectedSubtasksForTask) {
                    try {
                      await taskAPI.addSubtaskAttachment(taskId, subtask.path, {
                        fileUrl: uploadResult.fileUrl,
                        fileName: file.name,
                        uploadedBy: user.name,
                        taskSessionId: new Date().toISOString()
                      });
                      console.log(`✅ Added attachment to subtask "${subtask.text}" (path: ${subtask.path})`);
                    } catch (subtaskError) {
                      console.error(`Failed to add attachment to subtask ${subtask.path}:`, subtaskError);
                      // Parent task already has the file, so just log the error
                    }
                  }
                }

                // 🔧 FIX: ALSO add to session's general files
                // This prevents "Missing file" warning when user works on tasks
                generalWorkFileUrls.push({
                  fileUrl: uploadResult.fileUrl,
                  fileName: file.name,
                  uploadedAt: new Date().toISOString(),
                  taskId: taskId,  // Track which task this file is from
                  subtaskIds: selectedSubtasksForTask.map(s => s.id).join(',')  // Join as string for backend
                });

                successfulUploads++;
              } catch (error) {
                console.error(`Error uploading file for task ${taskId}:`, error);
                uploadErrors.push(`${file.name} (task): ${error.message || 'Upload failed'}`);
                toast({
                  title: 'Upload Error',
                  description: `Failed to upload ${file.name} for task`,
                  variant: 'destructive'
                });
              }
            }
          }
        }
      }

      // Check if any uploads failed
      if (uploadErrors.length > 0) {
        toast({
          title: 'Some Uploads Failed',
          description: `${successfulUploads}/${totalFilesToUpload} files uploaded successfully. ${uploadErrors.length} failed.`,
          variant: 'destructive'
        });
        // Don't return - continue saving the session with successful uploads
      } else {
        toast({
          title: 'Files Uploaded!',
          description: `All ${successfulUploads} file(s) saved successfully`
        });
      }

      // Save to database
      const now = new Date();
      const timeStr = now.toTimeString().split(' ')[0].substring(0, 5);

      // 🌍 Get user's timezone information
      const timezoneInfo = getUserTimezone();

      // Handle dayStartTime - if null (user on break), use first interval's start time
      let startTimeForSession = dayStartTime;
      if (!startTimeForSession && timeIntervals.length > 0) {
        startTimeForSession = new Date(timeIntervals[0].startTime);
      }
      if (!startTimeForSession) {
        startTimeForSession = now; // Fallback to current time
      }
      const startTimeStr = startTimeForSession.toTimeString().split(' ')[0].substring(0, 5);

      // 🌍 Create full ISO datetime strings with timezone
      const clockInFull = startTimeForSession.toISOString();
      const clockOutFull = now.toISOString();

      // IMPORTANT: Date should be from START time (clock in), not end time
      // This ensures overnight sessions count towards the day they STARTED
      // 🚨 FIX: Calculate date in WORKER'S timezone, not browser's timezone
      const startInWorkerTZ = new Date(startTimeForSession.getTime() + (timezoneInfo.timezoneOffset * 60 * 1000));
      const nowInWorkerTZ = new Date(now.getTime() + (timezoneInfo.timezoneOffset * 60 * 1000));

      const dateStr = `${startInWorkerTZ.getUTCFullYear()}-${String(startInWorkerTZ.getUTCMonth() + 1).padStart(2, '0')}-${String(startInWorkerTZ.getUTCDate()).padStart(2, '0')}`;

      // Clock out date (for overnight sessions, this will be different from dateStr)
      const clockOutDate = `${nowInWorkerTZ.getUTCFullYear()}-${String(nowInWorkerTZ.getUTCMonth() + 1).padStart(2, '0')}-${String(nowInWorkerTZ.getUTCDate()).padStart(2, '0')}`;

      // Sessions = Laps = timeIntervals
      // 🚨 CRITICAL FIX: Sanitize timeIntervals to ensure all dates are valid ISO strings
      const sanitizedTimeIntervals = (timeIntervals || []).map(interval => {
        const sanitized = { ...interval };

        // Ensure startTime and endTime are valid ISO strings
        if (sanitized.startTime) {
          try {
            const startDate = new Date(sanitized.startTime);
            if (isNaN(startDate.getTime())) {
              console.error('Invalid startTime in interval:', sanitized.startTime);
              sanitized.startTime = new Date().toISOString();
            } else {
              sanitized.startTime = startDate.toISOString();
            }
          } catch (e) {
            console.error('Error parsing startTime:', e);
            sanitized.startTime = new Date().toISOString();
          }
        }

        if (sanitized.endTime) {
          try {
            const endDate = new Date(sanitized.endTime);
            if (isNaN(endDate.getTime())) {
              console.error('Invalid endTime in interval:', sanitized.endTime);
              sanitized.endTime = new Date().toISOString();
            } else {
              sanitized.endTime = endDate.toISOString();
            }
          } catch (e) {
            console.error('Error parsing endTime:', e);
            sanitized.endTime = new Date().toISOString();
          }
        }

        // Ensure required fields are present
        if (!sanitized.id) sanitized.id = Date.now() + Math.random();
        if (!sanitized.type) sanitized.type = 'work';

        return sanitized;
      });

      const totalSessions = sanitizedTimeIntervals.length;
      const sessionTitle = totalSessions > 0
        ? `Work Session (${totalSessions} lap${totalSessions !== 1 ? 's' : ''})`
        : 'Work Session';


      const newSession = await timeTrackingAPI.clockIn({
        employeeId: user.id,
        employeeName: user.name,
        clockIn: startTimeStr,
        clockInFull: clockInFull,  // 🌍 NEW: Full ISO datetime with timezone
        timezone: timezoneInfo.timezone,  // 🌍 NEW: IANA timezone name
        timezoneOffset: timezoneInfo.timezoneOffset,  // 🌍 NEW: UTC offset in minutes
        timezoneDisplay: timezoneInfo.timezoneDisplay,  // 🌍 NEW: Human-readable timezone
        date: dateStr,
        taskTitle: sessionTitle,
        locationTrail: [],
        timeIntervals: sanitizedTimeIntervals
      });

      await timeTrackingAPI.clockOut(
        newSession.id,
        timeStr,
        clockOutDate,  // Clock out date (may be different from clock in date for overnight sessions)
        parseFloat(totalHours.toFixed(2)),
        clockOutFull,  // 🌍 NEW: Full ISO datetime with timezone
        [],
        sanitizedTimeIntervals
      );

      await timeTrackingAPI.updateDayEnd(
        newSession.id,
        doneForm.summary,
        generalWorkFileUrls, // Save general work files with session
        null,
        null,
        [],
        sanitizedTimeIntervals
      );

      setShowDoneDialog(false);
      setDoneForm({ summary: '', file: null, generalWorkFiles: [], taskAttachments: {}, links: [] });
      setNewDoneLinkUrl('');
      setNewDoneLinkLabel('');
      setTasksWorkedOnToday([]);

      // 🚨 CRITICAL: Reset day state FIRST - this clears Firebase and local storage
      await resetDayState();

      // Show success toast
      toast({
        title: '✅ Day Complete!',
        description: totalSessions > 0
          ? `Logged ${formatDuration(finalElapsed)} with ${totalSessions} lap${totalSessions !== 1 ? 's' : ''}`
          : `Logged ${formatDuration(finalElapsed)}`,
        duration: 3000
      });

      // 🚨 REFRESH ALL DATA: Reload sessions, stats, and team overview
      await loadData();
    } catch (error) {
      console.error('❌ Error completing day:', error);
      console.error('❌ Error stack:', error.stack);
      console.error('❌ Error message:', error.message);
      toast({
        title: 'Error',
        description: `Failed to save work day: ${error.message}`,
        variant: 'destructive'
      });
    } finally {
      setIsSavingDayEnd(false);
    }
  };

  const resetDayState = async () => {

    // Clear break check interval if it exists
    if (breakCheckIntervalRef.current) {
      clearInterval(breakCheckIntervalRef.current);
      breakCheckIntervalRef.current = null;
    }

    // Reset auto-save trigger flag
    autoSaveTriggeredRef.current = false;

    // 🚨 CRITICAL: Set self-update flag to prevent listener from interfering during reset
    // Extended to 10 seconds for more reliable protection
    isSelfUpdateRef.current = true;
    lastLocalUpdateRef.current = Date.now(); // Mark this as the most recent update

    // 🚨 CRITICAL: Set all state to clean values
    setDayStartTime(null);
    setAccumulatedTime(0);
    setIsWorking(false);
    setIsOnBreak(false);
    setBreakStartTime(null);
    setTodaySessions([]);
    setCurrentSessionStart(null);
    setTimeIntervals([]);
    setCurrentTime(new Date()); // Force timer display to update immediately
    setCurrentTaskIds([]);
    setCurrentTaskTitles([]);
    setActiveTasks([]);

    // Clear localStorage
    localStorage.removeItem(`timeTracking_${user.id}`);

    // Clear Firebase work state with retry logic
    let clearAttempts = 0;
    const maxAttempts = 3;
    let cleared = false;

    while (!cleared && clearAttempts < maxAttempts) {
      try {
        clearAttempts++;

        await userAPI.clearActiveWorkState(user.id);

        // Wait a moment for Firebase to propagate
        await new Promise(resolve => setTimeout(resolve, 500));

        // Verify Firebase state is actually cleared
        const checkState = await userAPI.getActiveWorkState(user.id);

        // State is considered cleared if:
        // 1. checkState is null/undefined (completely removed) OR
        // 2. checkState exists but has no accumulated time or intervals
        const hasAccumulatedTime = checkState?.accumulatedTime && checkState.accumulatedTime > 0;
        const hasIntervals = checkState?.timeIntervals && Array.isArray(checkState.timeIntervals) && checkState.timeIntervals.length > 0;

        if (hasAccumulatedTime || hasIntervals) {
          console.error(`⚠️ Attempt ${clearAttempts}: Firebase state not properly cleared!`, checkState);
          if (clearAttempts >= maxAttempts) {
            // Don't throw error - log warning and continue
            // The session was saved successfully, this is just cleanup
            cleared = true;
          }
          // Try again
          continue;
        } else {
          cleared = true;
        }
      } catch (error) {
        if (clearAttempts >= maxAttempts) {
          console.error('❌ Failed to clear Firebase state after multiple attempts:', error);
          // Don't throw error - the session was saved successfully
          // This is just cleanup that failed, not a critical error
          cleared = true; // Mark as cleared to stop retry loop
          break;
        }
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }

    // Keep self-update flag set for extended period to prevent late updates
    // Increased from 5 to 10 seconds for more reliable protection
    setTimeout(() => {
      isSelfUpdateRef.current = false;
    }, 10000); // 10 seconds to ensure all Firebase propagation completes

  };

  const handleResetTimer = async () => {
    // Prevent duplicate reset operations
    if (isResettingTimer) {
      return;
    }

    try {
      setIsResettingTimer(true);

      await resetDayState();

      // Keep dialog open briefly to show success state
      setTimeout(() => {
        setShowResetConfirm(false);
        setIsResettingTimer(false);
      }, 500);

      // Show success toast
      toast({
        title: '✅ Timer Reset',
        description: 'All time and laps have been cleared'
      });
    } catch (error) {
      console.error('❌ Error resetting timer:', error);
      setIsResettingTimer(false);
      toast({
        title: 'Error',
        description: 'Failed to reset timer',
        variant: 'destructive'
      });
    }
  };

  const handleViewSession = async (session) => {
    setSelectedSession(session);
    closeMobileMenu(); // Close sidebar when modal opens
    setShowSessionDetailDialog(true);

    // Load location trail on-demand if not already loaded
    if (!session.locationTrail || session.locationTrail.length === 0) {
      setLoadingSessionTrail(true);
      try {
        const trailData = await timeTrackingAPI.getLocationTrail(session.id);
        // Update session with loaded trail
        const updatedSession = {
          ...session,
          locationTrail: trailData.trail || []
        };
        setSelectedSession(updatedSession);
      } catch (error) {
        console.error('Error loading location trail:', error);
      } finally {
        setLoadingSessionTrail(false);
      }
    }
  };

  // LOCATION TRACKING DISABLED FOR PERFORMANCE
  const getCurrentLocation = () => {
    return Promise.resolve(null); // Stub - location tracking disabled
  };

  const handleCenterToLocation = async () => {
    try {
      // Location tracking removed - feature disabled
      toast({
        title: 'Location Disabled',
        description: 'Location tracking has been removed from the application',
        variant: 'destructive'
      });
    } catch (error) {
      toast({
        title: 'Location Error',
        description: 'Could not get your location',
        variant: 'destructive'
      });
    }
  };

  const handleUploadFileToSession = async (files) => {
    if (!selectedSession || !files || files.length === 0) return;

    setIsUploadingFile(true);
    try {
      for (let file of files) {
        toast({
          title: 'Uploading...',
          description: `Uploading ${file.name}`
        });

        // Upload file to Firebase Storage
        const result = await fileAPI.upload(file);

        // Add file to session via API
        const updatedSession = await timeTrackingAPI.addFile(
          selectedSession.id,
          result.fileUrl,
          result.fileName,
          user.name
        );

        // Update UI with the new session data
        setAllSessions(prev => prev.map(s =>
          s.id === selectedSession.id ? updatedSession : s
        ));

        setSelectedSession(updatedSession);
      }

      toast({
        title: 'Success!',
        description: `${files.length} file(s) uploaded successfully`
      });
    } catch (error) {
      console.error('Upload error:', error);
      toast({
        title: 'Upload Failed',
        description: 'Could not upload file(s)',
        variant: 'destructive'
      });
    } finally {
      setIsUploadingFile(false);
    }
  };

  const handleStartEdit = () => {
    if (!selectedSession) return;
    setEditedSummary(selectedSession.summary || '');
    setEditedTasks(selectedSession.additionalTasks || []);
    setEditedDate(selectedSession.date || '');
    setEditedClockIn(selectedSession.clockIn || '');
    setEditedClockOut(selectedSession.clockOut || '');
    setEditedClockOutDate(selectedSession.clockOutDate || selectedSession.date || ''); // Default to same day if not set
    setEditedDuration(selectedSession.duration || 0);
    setIsEditingSession(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedSession) return;

    try {
      // 🚨 FIX: Don't auto-recalculate duration - use manual input from user
      // Duration = actual work time (may include breaks), should be ≤ elapsed time
      const useClockOutDate = editedClockOutDate || editedDate;

      // Validate times and duration relationship
      if (editedClockIn && editedClockOut) {
        const clockInTime = new Date(`${editedDate}T${editedClockIn}`);
        const clockOutTime = new Date(`${useClockOutDate}T${editedClockOut}`);

        // Calculate total elapsed time (including breaks)
        const elapsedTime = (clockOutTime - clockInTime) / (1000 * 60 * 60); // hours

        if (elapsedTime < 0) {
          toast({
            title: 'Invalid Times',
            description: 'Clock out time cannot be before clock in time. Please check dates and times.',
            variant: 'destructive'
          });
          return;
        }

        // 🚨 KEY VALIDATION: Duration must be ≤ elapsed time
        // Duration = actual work (excluding breaks), Elapsed = total time including breaks
        if (editedDuration > elapsedTime) {
          toast({
            title: 'Invalid Duration',
            description: `Work duration (${editedDuration.toFixed(2)}h) cannot exceed total elapsed time (${elapsedTime.toFixed(2)}h). The difference accounts for breaks.`,
            variant: 'destructive'
          });
          return;
        }

      }

      const updatedSession = await timeTrackingAPI.updateSession(selectedSession.id, {
        summary: editedSummary,
        additionalTasks: editedTasks,
        date: editedDate,
        clockIn: editedClockIn,
        clockOut: editedClockOut,
        clockOutDate: useClockOutDate,  // 🚨 NEW: Save clock out date
        duration: editedDuration,  // 🚨 FIX: Use manual duration input (not recalculated)
        editedBy: user.name
      });

      setSelectedSession(updatedSession);
      setIsEditingSession(false);

      toast({
        title: 'Session Updated',
        description: 'Work session has been saved (original version preserved in backend)'
      });

      // 🚨 REFRESH ALL DATA: Reload sessions, stats, and team overview
      await loadData();
    } catch (error) {
      console.error('Update error:', error);
      toast({
        title: 'Update Failed',
        description: 'Could not update session details',
        variant: 'destructive'
      });
    }
  };

  const handleCancelEdit = () => {
    setIsEditingSession(false);
    setEditedSummary('');
    setEditedTasks([]);
  };

  const handleAddTask = () => {
    setEditedTasks([...editedTasks, { taskTitle: '', status: 'pending' }]);
  };

  const handleRemoveTask = (index) => {
    setEditedTasks(editedTasks.filter((_, i) => i !== index));
  };

  const handleTaskChange = (index, value) => {
    const updated = [...editedTasks];
    updated[index] = { ...updated[index], taskTitle: value };
    setEditedTasks(updated);
  };


  const calculateDistance = (loc1, loc2) => {
    // Haversine formula to calculate distance between two points
    const R = 6371; // Earth's radius in km
    const dLat = (loc2.lat - loc1.lat) * Math.PI / 180;
    const dLon = (loc2.lng - loc1.lng) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(loc1.lat * Math.PI / 180) * Math.cos(loc2.lat * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  // PERFORMANCE: Memoize expensive calculations to prevent recalculating on every render
  const sessionsByWeek = useMemo(() => {
    const weeks = {};
    allSessions.forEach(session => {
      if (session.clockOut) {
        const date = new Date(session.date);
        const weekStart = new Date(date);
        weekStart.setDate(date.getDate() - date.getDay());
        const weekKey = weekStart.toISOString().split('T')[0];

        if (!weeks[weekKey]) {
          weeks[weekKey] = [];
        }
        weeks[weekKey].push(session);
      }
    });
    return weeks;
  }, [allSessions]);

  // PERFORMANCE: Memoize current elapsed time calculation
  const totalElapsed = useMemo(() => getCurrentElapsedTime(), [
    isWorking,
    currentSessionStart,
    accumulatedTime,
    currentTime  // Re-calculate when currentTime updates (every 5 seconds)
  ]);

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 dark:from-gray-900 dark:via-gray-900 dark:to-gray-900">
      <style>{`
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        @keyframes progressBar {
          from {
            width: 0%;
          }
        }
        
        @keyframes shimmer {
          0% {
            transform: translateX(-100%);
          }
          100% {
            transform: translateX(100%);
          }
        }
        
        .animate-shimmer {
          animation: shimmer 2s infinite;
        }
      `}</style>
      <Sidebar />
      <div className="flex-1 overflow-auto dark:bg-gray-900">
        <div className="p-8 animate-in fade-in duration-700">
          {/* Real-time Clock at the top */}
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-3 bg-white dark:bg-gray-800 rounded-2xl shadow-lg px-6 py-3 border border-gray-100 dark:border-gray-700">
              <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400 font-medium uppercase tracking-wide">Current Time</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">
                  {currentTime.toLocaleTimeString('en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: false
                  })}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-500">
                {currentTime.toLocaleDateString('en-US', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric'
                })}
              </p>
            </div>
          </div>

          <div className="mb-8">
            <h1 className="text-4xl font-[900] tracking-tighter text-slate-900">
              Time <span style={{ color: '#481619' }}>Tracking</span>
            </h1>
            <p className="text-gray-500 mt-2">{t('timeTracking.subtitle')}</p>
          </div>

          {/* Vahid Special: User Selector */}
          {isVahid && (
            <Card className="mb-6 border-2 border-purple-200 bg-gradient-to-r from-purple-50 to-pink-50">
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-purple-600" />
                    <Label className="font-semibold text-gray-900">{t('timeTracking.viewingFor')}:</Label>
                  </div>
                  <Select value={viewingUserId} onValueChange={(value) => {
                    setViewingUserId(value);
                    const selectedUser = allUsers.find(u => u.id === value);
                    setViewingUserName(selectedUser?.name || user.name);
                  }}>
                    <SelectTrigger className="w-64 h-11 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {allUsers.map(u => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name} {u.id === user.id && '(You)'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {viewingUserId !== user.id && (
                    <Badge className="bg-purple-600 text-white">
                      Read-Only View
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Tabs for Team Overview and Time Clock - Premium Design */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <div className="flex justify-center mb-8">
              <div className="inline-flex gap-2 p-2 bg-white rounded-2xl shadow-2xl border border-gray-200">
                <button
                  onClick={() => setActiveTab('time-clock')}
                  className={`
                    relative px-8 py-4 rounded-xl font-bold text-base transition-all duration-300 flex items-center gap-3
                    ${activeTab === 'time-clock'
                      ? 'bg-gradient-to-r from-blue-600 to-teal-600 text-white shadow-xl scale-105'
                      : 'bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 hover:scale-102'
                    }
                  `}
                >
                  {activeTab === 'time-clock' && (
                    <div className="absolute inset-0 bg-gradient-to-r from-blue-400 to-teal-400 rounded-xl blur-lg opacity-50 -z-10"></div>
                  )}
                  <Clock className={`w-5 h-5 ${activeTab === 'time-clock' ? 'animate-pulse' : ''}`} />
                  <span>Time Clock</span>
                </button>

                <button
                  onClick={() => setActiveTab('team-overview')}
                  className={`
                    relative px-8 py-4 rounded-xl font-bold text-base transition-all duration-300 flex items-center gap-3
                    ${activeTab === 'team-overview'
                      ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xl scale-105'
                      : 'bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 hover:scale-102'
                    }
                  `}
                >
                  {activeTab === 'team-overview' && (
                    <div className="absolute inset-0 bg-gradient-to-r from-indigo-400 to-purple-400 rounded-xl blur-lg opacity-50 -z-10"></div>
                  )}
                  <Users className={`w-5 h-5 ${activeTab === 'team-overview' ? 'animate-pulse' : ''}`} />
                  <span>Team Overview</span>
                </button>
              </div>
            </div>

            <TabsList className="hidden">
              <TabsTrigger value="time-clock"></TabsTrigger>
              <TabsTrigger value="team-overview"></TabsTrigger>
            </TabsList>

            {/* TEAM OVERVIEW TAB */}
            <TabsContent value="team-overview" className="space-y-8">
              {/* Team Activity and Member Distribution Charts */}
              {activeTab === 'team-overview' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Team Activity Chart */}
                  <Card className="border-0 shadow-xl overflow-hidden hover:shadow-2xl transition-all duration-300 hover:scale-[1.02] group">
                    <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 p-6 text-white relative overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-br from-white/0 via-white/5 to-white/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                      <div className="flex items-center gap-3 relative z-10">
                        <div className="bg-white/20 backdrop-blur-sm p-3 rounded-2xl group-hover:scale-110 transition-transform duration-300 shadow-lg">
                          <TrendingUp className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-2xl font-bold">Team Activity</h3>
                          <p className="text-blue-100 text-sm">Total team hours per day</p>
                        </div>
                      </div>
                    </div>
                    <CardContent className="px-6 pt-6 pb-0 bg-gradient-to-br from-white to-blue-50/30 flex flex-col">
                      {/* Zoom Controls */}
                      <div className="mb-4 pb-3 border-b border-gray-200 flex-shrink-0">
                        <p className="text-sm text-gray-600">
                          💡 Use <span className="font-semibold">mouse wheel</span> to zoom in/out, <span className="font-semibold">drag</span> to pan the chart
                        </p>
                      </div>

                      {chartsReady && prepareTeamActivityData && chartOptions ? (
                        <div className="flex-1 min-h-0 relative">
                          <div className="absolute inset-0">
                            <LineChart
                              ref={chartRef}
                              data={prepareTeamActivityData}
                              options={chartOptions}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex-1 min-h-0 flex items-center justify-center">
                          <div className="text-center">
                            <div className="w-12 h-12 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-3"></div>
                            <p className="text-sm text-gray-500 font-medium">Loading team activity...</p>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Member Distribution Chart - Premium Design */}
                  <Card className="border-0 shadow-2xl overflow-hidden relative group bg-white">
                    {/* Animated Background Gradient */}
                    <div className="absolute inset-0 bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 opacity-90"></div>
                    <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmZmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PHBhdGggZD0iTTM2IDM0djItaDJWMzJoLTJ2MmgtMnYyaDJ6bTAtMTZWMTZoLTJ2MmgtMnYyaDJ2Mmgydi0yaDF2LTJoMXYtMmgtMXptLTE2IDB2LTJoLTJ2MmgtMnYyaDJ2Mmgydi0yaDJ2LTJoLTJ6bTAgMTZ2LTJoLTJ2Mmgt Mmg0djJoLTJ2Mmgydi0yaDF2LTJoMXYtMmgtMXptMTYtMTh2MmgydjJoMnYtMmgydi0yaC0ydi0ySDM2djJ6bS0xNiAwdi0ySDIwdjJoLTJ2Mmgydi0yaDJ6Ii8+PC9nPjwvZz48L3N2Zz4=')] opacity-20"></div>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent"></div>

                    {/* Header */}
                    <div className="relative p-8 text-white">
                      <div className="flex items-start justify-between gap-6">
                        <div className="flex items-center gap-4 flex-shrink-0">
                          <div className="relative">
                            <div className="absolute inset-0 bg-white/30 rounded-2xl blur-xl animate-pulse"></div>
                            <div className="relative bg-white/20 backdrop-blur-xl p-4 rounded-2xl border border-white/30 shadow-2xl">
                              <PieChartIcon className="w-8 h-8" />
                            </div>
                          </div>
                          <div>
                            <h3 className="text-2xl font-bold mb-1 tracking-tight">Team Distribution</h3>
                            <p className="text-white/90 text-xs font-medium">Click chart for details</p>
                          </div>
                        </div>

                        {/* Month Navigation */}
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <Button
                            onClick={() => {
                              const newMonth = new Date(selectedMonth);
                              newMonth.setMonth(selectedMonth.getMonth() - 1);
                              setSelectedMonth(newMonth);
                            }}
                            size="sm"
                            className="bg-white/20 hover:bg-white/30 border border-white/30 text-white backdrop-blur-sm px-3 py-1.5 text-sm"
                          >
                            ←
                          </Button>

                          <div className="px-3 py-1.5 bg-white/30 backdrop-blur-sm rounded-lg border border-white/40 font-bold text-white text-sm whitespace-nowrap">
                            {selectedMonth.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                          </div>

                          <Button
                            onClick={() => {
                              const newMonth = new Date(selectedMonth);
                              newMonth.setMonth(selectedMonth.getMonth() + 1);
                              setSelectedMonth(newMonth);
                            }}
                            size="sm"
                            className="bg-white/20 hover:bg-white/30 border border-white/30 text-white backdrop-blur-sm px-3 py-1.5 text-sm"
                            disabled={selectedMonth.getMonth() === new Date().getMonth() && selectedMonth.getFullYear() === new Date().getFullYear()}
                          >
                            →
                          </Button>

                          <Button
                            onClick={() => {
                              const now = new Date();
                              setSelectedMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                            }}
                            size="sm"
                            className="bg-white/90 hover:bg-white text-indigo-600 font-semibold px-3 py-1.5 text-sm whitespace-nowrap"
                          >
                            Today
                          </Button>
                        </div>
                      </div>
                    </div>

                    <CardContent className="relative p-8 bg-gradient-to-br from-gray-50 to-white">
                      {chartsReady && prepareMemberDistributionData && prepareMemberDistributionData.labels && prepareMemberDistributionData.labels.length > 0 ? (
                        <>
                          <div className="flex items-start gap-8">
                            {/* Doughnut Chart - Clickable */}
                            <div className="relative flex-shrink-0">
                              <div className="w-[280px] h-[280px] relative group/chart cursor-pointer">
                                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-indigo-100 to-purple-100 blur-2xl opacity-50 group-hover/chart:opacity-70 transition-opacity"></div>
                                <div className="relative">
                                  <DoughnutChart
                                    data={prepareMemberDistributionData}
                                    options={{
                                      responsive: true,
                                      maintainAspectRatio: true,
                                      animation: false, // Disable for instant loading
                                      onClick: (event, elements) => {
                                        if (elements && elements.length > 0) {
                                          const index = elements[0].index;
                                          const memberName = prepareMemberDistributionData.labels[index];
                                          const hours = prepareMemberDistributionData.datasets[0].data[index];
                                          const total = prepareMemberDistributionData.datasets[0].data.reduce((a, b) => a + b, 0);
                                          const percentage = ((hours / total) * 100).toFixed(1);

                                          // Find member sessions for detailed breakdown (excluding test data)
                                          const memberSessions = allTeamSessions.filter(s => {
                                            if (s.employeeName !== memberName) return false;

                                            // Exclude test overnight sessions
                                            const taskName = (s.taskName || '').toLowerCase();
                                            const description = (s.description || '').toLowerCase();
                                            return !taskName.includes('test overnight') &&
                                              !description.includes('test overnight') &&
                                              !(taskName.includes('test') && taskName.includes('overnight')) &&
                                              !(description.includes('test') && description.includes('overnight'));
                                          });

                                          // Calculate selected month's sessions (only within the month boundaries)
                                          const monthStart = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1);
                                          const monthEnd = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0);
                                          const monthStartStr = monthStart.toISOString().split('T')[0];
                                          const monthEndStr = monthEnd.toISOString().split('T')[0];
                                          const thisMonthSessions = memberSessions.filter(s => s.date && s.date >= monthStartStr && s.date <= monthEndStr);

                                          setSelectedMemberDetail({
                                            name: memberName,
                                            hours: hours,
                                            percentage: percentage,
                                            totalSessions: thisMonthSessions.length,
                                            sessions: thisMonthSessions,
                                            color: CHART_COLORS[index % CHART_COLORS.length]
                                          });
                                          setShowMemberDetailDialog(true);
                                        }
                                      },
                                      plugins: {
                                        legend: {
                                          display: false
                                        },
                                        tooltip: {
                                          enabled: true,
                                          backgroundColor: 'rgba(255, 255, 255, 0.98)',
                                          titleColor: '#6366f1',
                                          bodyColor: '#1f2937',
                                          borderColor: '#6366f1',
                                          borderWidth: 2,
                                          padding: 16,
                                          cornerRadius: 12,
                                          displayColors: true,
                                          boxWidth: 14,
                                          boxHeight: 14,
                                          bodyFont: {
                                            size: 14,
                                            weight: 'bold'
                                          },
                                          titleFont: {
                                            size: 16,
                                            weight: 'bold'
                                          },
                                          callbacks: {
                                            label: (context) => {
                                              const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                              const percentage = ((context.parsed / total) * 100).toFixed(1);
                                              return ` ${context.parsed}h (${percentage}%)`;
                                            },
                                            afterLabel: () => {
                                              return 'Click to see details';
                                            }
                                          }
                                        }
                                      },
                                      cutout: '70%'
                                    }}
                                  />
                                  {/* Center Text */}
                                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                    <div className="text-sm text-gray-500 font-semibold uppercase tracking-wide">Total</div>
                                    <div className="text-3xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
                                      {prepareMemberDistributionData.datasets[0].data.reduce((a, b) => a + b, 0).toFixed(0)}h
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Premium Legend */}
                            <div className="flex-1 space-y-3">
                              {prepareMemberDistributionData.labels.map((name, index) => {
                                const hours = prepareMemberDistributionData.datasets[0].data[index];
                                const total = prepareMemberDistributionData.datasets[0].data.reduce((a, b) => a + b, 0);
                                const percentage = ((hours / total) * 100).toFixed(1);
                                const color = CHART_COLORS[index % CHART_COLORS.length];

                                return (
                                  <div
                                    key={name}
                                    className="group/item relative cursor-pointer"
                                    style={{
                                      animation: `fadeInUp 0.5s ease-out ${index * 0.08}s both`
                                    }}
                                    onClick={() => {
                                      // Filter member sessions (excluding test data)
                                      const memberSessions = allTeamSessions.filter(s => {
                                        if (s.employeeName !== name) return false;

                                        // Exclude test overnight sessions
                                        const taskName = (s.taskName || '').toLowerCase();
                                        const description = (s.description || '').toLowerCase();
                                        return !taskName.includes('test overnight') &&
                                          !description.includes('test overnight') &&
                                          !(taskName.includes('test') && taskName.includes('overnight')) &&
                                          !(description.includes('test') && description.includes('overnight'));
                                      });

                                      // Calculate selected month's sessions (only within the month boundaries)
                                      const monthStart = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1);
                                      const monthEnd = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0);
                                      const monthStartStr = monthStart.toISOString().split('T')[0];
                                      const monthEndStr = monthEnd.toISOString().split('T')[0];
                                      const thisMonthSessions = memberSessions.filter(s => s.date && s.date >= monthStartStr && s.date <= monthEndStr);

                                      setSelectedMemberDetail({
                                        name: name,
                                        hours: hours,
                                        percentage: percentage,
                                        totalSessions: thisMonthSessions.length,
                                        sessions: thisMonthSessions,
                                        color: color
                                      });
                                      setShowMemberDetailDialog(true);
                                    }}
                                  >
                                    <div className="relative p-4 rounded-xl bg-white/80 backdrop-blur-sm border-2 border-gray-100 shadow-md hover:shadow-xl transition-all duration-300 hover:scale-[1.02] hover:border-indigo-300 overflow-hidden">
                                      {/* Hover Effect */}
                                      <div
                                        className="absolute inset-0 opacity-0 group-hover/item:opacity-10 transition-opacity duration-300"
                                        style={{ backgroundColor: color }}
                                      ></div>

                                      <div className="relative z-10 flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                          {/* Color Indicator with Glow */}
                                          <div className="relative">
                                            <div
                                              className="absolute inset-0 rounded-lg blur-lg opacity-50"
                                              style={{ backgroundColor: color }}
                                            ></div>
                                            <div
                                              className="relative w-5 h-5 rounded-lg shadow-lg border-2 border-white group-hover/item:scale-110 transition-transform"
                                              style={{ backgroundColor: color }}
                                            ></div>
                                          </div>
                                          <span className="font-bold text-gray-800 text-base">{name}</span>
                                        </div>

                                        <div className="text-right">
                                          <div className="text-xl font-bold text-gray-900">{hours.toFixed(1)}h</div>
                                          <div className="text-xs font-semibold" style={{ color: color }}>{percentage}%</div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="h-[300px] flex items-center justify-center">
                          <div className="text-center">
                            <div className="relative w-16 h-16 mx-auto mb-4">
                              <div className="absolute inset-0 border-4 border-indigo-200 rounded-full animate-ping"></div>
                              <div className="absolute inset-0 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                            </div>
                            <p className="text-gray-600 font-semibold">Loading team data...</p>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* Team Work Overview Table */}
              <Card className="mb-8 border-0 shadow-2xl overflow-hidden">
                <div className="bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 p-8">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-3xl font-bold text-white flex items-center gap-3">
                        <Users className="w-8 h-8" />
                        {t('timeTracking.teamWorkOverview')}
                      </h3>
                      <p className="text-indigo-100 mt-2 text-lg">{t('timeTracking.realTimeTracking')}</p>
                    </div>
                    <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-4">
                      <div className="text-center">
                        <p className="text-white/80 text-sm">Team Members</p>
                        <p className="text-white text-3xl font-bold">{allUsers.length}</p>
                      </div>
                    </div>
                  </div>
                </div>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gradient-to-r from-indigo-600 to-purple-600">
                        <tr>
                          <th className="px-6 py-4 text-left text-xs font-bold text-white uppercase tracking-wider">{t('timeTracking.employee')}</th>
                          <th className="px-6 py-4 text-left text-xs font-bold text-white uppercase tracking-wider">{t('timeTracking.todaysHours')}</th>
                          <th className="px-6 py-4 text-left text-xs font-bold text-white uppercase tracking-wider">{t('timeTracking.thisWeek')}</th>
                          <th className="px-6 py-4 text-left text-xs font-bold text-white uppercase tracking-wider">{t('timeTracking.thisMonth')}</th>
                          <th className="px-6 py-4 text-left text-xs font-bold text-white uppercase tracking-wider">Total Hours</th>
                          <th className="px-6 py-4 text-left text-xs font-bold text-white uppercase tracking-wider">{t('timeTracking.status')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                        {allUsers.map((member) => {
                          // Get backend-calculated stats for this member
                          const memberStats = teamOverviewStats.find(s => s.employeeId === member.id) || {
                            todayHours: 0,
                            last7DaysHours: 0,
                            last30DaysHours: 0,
                            totalSessions: 0,
                            sessionsMissingFiles: 0
                          };

                          // Get member sessions for click handler (to show session dialog)
                          const memberSessions = allTeamSessions.filter(s => s.employeeId === member.id);

                          // Check if user is currently working (live state)
                          const liveWorkState = activeWorkStates[member.id];
                          const isCurrentlyWorking = liveWorkState?.isWorking === true;
                          const isOnBreak = liveWorkState?.isOnBreak === true;

                          // 🚨 FIX: Calculate ENTIRE current session time (all laps + current lap)
                          let currentSessionMinutes = 0;
                          if (isCurrentlyWorking && liveWorkState) {
                            // Include accumulated time from all previous laps in this session
                            const accumulatedTime = liveWorkState.accumulatedTime || 0;
                            currentSessionMinutes = Math.floor(accumulatedTime / 60);

                            // Add time from current active lap (since last resume)
                            if (liveWorkState.currentSessionStart) {
                              const sessionStart = new Date(liveWorkState.currentSessionStart);
                              const currentLapMinutes = Math.floor((Date.now() - sessionStart.getTime()) / 1000 / 60);
                              currentSessionMinutes += currentLapMinutes;
                            }
                          }

                          // For on break: show accumulated time from all laps (unsaved work)
                          let unsavedWorkMinutes = 0;
                          if (isOnBreak && liveWorkState) {
                            const accumulatedTime = liveWorkState.accumulatedTime || 0;
                            unsavedWorkMinutes = Math.floor(accumulatedTime / 60);
                          }

                          // Total today = saved sessions + current entire session (all laps)
                          const totalTodayHours = memberStats.todayHours + (unsavedWorkMinutes / 60) + (currentSessionMinutes / 60);

                          const isActiveToday = totalTodayHours > 0 || isCurrentlyWorking || isOnBreak;
                          const hasLiveLaps = liveWorkState && liveWorkState.timeIntervals && liveWorkState.timeIntervals.length > 0;

                          // Handler for row click - available for ALL users
                          const handleRowClick = () => {
                            // For Vahid: Change viewing context
                            if (isVahid) {
                              setViewingUserId(member.id);
                              setViewingUserName(member.name);
                              // If user has live laps, show them on map
                              if (hasLiveLaps || (liveWorkState && liveWorkState.locationTrail)) {
                                setViewingSessionLaps({
                                  employeeName: member.name,
                                  locationTrail: [],
                                  timeIntervals: liveWorkState.timeIntervals || [],
                                  isOnBreak: isOnBreak,
                                  isWorking: isCurrentlyWorking
                                });
                              }
                            } else {
                              // For normal employees: Show dialog with member's sessions
                              setSelectedTeamMember(member);
                              setSelectedTeamMemberSessions(memberSessions);
                              closeMobileMenu(); // Close sidebar when modal opens
                              setShowTeamMemberDialog(true);
                            }
                          };

                          return (
                            <tr
                              key={member.id}
                              onClick={handleRowClick}
                              className={`
                            hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 
                            transition-all duration-200 cursor-pointer
                            border-b border-gray-100
                            ${viewingUserId === member.id ? 'bg-gradient-to-r from-blue-100 to-indigo-100 border-l-4 border-indigo-500 shadow-md' : ''}
                          `}
                            >
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-3">
                                  <div className="relative">
                                    <img
                                      src={member.avatar}
                                      alt={member.name}
                                      className={`w-10 h-10 rounded-full object-cover border-2 ${isCurrentlyWorking ? 'border-green-500' :
                                          isActiveToday ? 'border-blue-500' :
                                            'border-gray-400'
                                        }`}
                                    />
                                    {isCurrentlyWorking && (
                                      <div className="absolute -top-1 -right-1 w-4 h-4 bg-green-400 rounded-full animate-pulse border-2 border-white"></div>
                                    )}
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2 mb-1">
                                      <p className="font-bold text-gray-900">{member.name}</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <p className="text-xs text-gray-500">{member.department}</p>
                                      {/* Modern warning pill - Vahid sees all, others see only their own */}
                                      {memberStats.sessionsMissingFiles > 0 && (isVahid || member.id === user.id) && (
                                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-gradient-to-r from-amber-100 to-orange-100 rounded-full border border-amber-200/50 shadow-sm">
                                          <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></div>
                                          <span className="text-xs font-medium text-amber-800">
                                            {memberStats.sessionsMissingFiles} file{memberStats.sessionsMissingFiles !== 1 ? 's' : ''}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                    {hasLiveLaps && (
                                      <div className="flex items-center gap-1 mt-1">
                                        <span className="text-xs text-blue-600">{liveWorkState.timeIntervals.length} lap{liveWorkState.timeIntervals.length !== 1 ? 's' : ''}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex flex-col gap-1">
                                  <div className="flex items-center gap-2">
                                    <span className={`text-lg font-bold ${isCurrentlyWorking ? 'text-green-600' : isActiveToday ? 'text-blue-600' : 'text-gray-400'}`}>
                                      {totalTodayHours > 0 ? (
                                        <>
                                          {Math.floor(totalTodayHours)}h {Math.round((totalTodayHours % 1) * 60)}m
                                        </>
                                      ) : '-'}
                                    </span>
                                    {isCurrentlyWorking && (
                                      <Badge className="bg-green-500 text-white text-xs animate-pulse">LIVE</Badge>
                                    )}
                                  </div>
                                  {isCurrentlyWorking && currentSessionMinutes > 0 && (
                                    <span className="text-xs text-green-600">
                                      Current: {Math.floor(currentSessionMinutes / 60)}h {currentSessionMinutes % 60}m
                                    </span>
                                  )}
                                  {isOnBreak && unsavedWorkMinutes > 0 && (
                                    <span className="text-xs text-orange-600">
                                      Unsaved: {Math.floor(unsavedWorkMinutes / 60)}h {unsavedWorkMinutes % 60}m
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <span className="text-base font-semibold text-gray-700">
                                  {memberStats.last7DaysHours > 0 ? `${Math.floor(memberStats.last7DaysHours)}h ${Math.round((memberStats.last7DaysHours % 1) * 60)}m` : '-'}
                                </span>
                              </td>
                              <td className="px-6 py-4">
                                <span className="text-base font-semibold text-gray-700">
                                  {memberStats.last30DaysHours > 0 ? `${Math.floor(memberStats.last30DaysHours)}h ${Math.round((memberStats.last30DaysHours % 1) * 60)}m` : '-'}
                                </span>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex flex-col">
                                  <span className="text-base font-semibold text-indigo-600">
                                    {memberStats.yearlyHours > 0 ?
                                      `${Math.floor(memberStats.yearlyHours)}h ${Math.round((memberStats.yearlyHours % 1) * 60)}m`
                                      : '-'}
                                  </span>
                                  <span className="text-xs text-gray-500">
                                    {memberStats.totalSessions} {t('timeTracking.sessions')}
                                  </span>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                {isCurrentlyWorking ? (
                                  <Badge className={`${isOnBreak ? 'bg-yellow-500' : 'bg-green-500'} text-white`}>
                                    {isOnBreak ? '🟡 On Break' : '🟢 Working'}
                                  </Badge>
                                ) : isOnBreak ? (
                                  <Badge className="bg-yellow-500 text-white">
                                    🟡 In Break
                                  </Badge>
                                ) : isActiveToday ? (
                                  <Badge className="bg-blue-500 text-white">
                                    🔵 {t('timeTracking.activeToday')}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-gray-500">
                                    ⚪ {t('timeTracking.inactive')}
                                  </Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TIME CLOCK TAB */}
            <TabsContent value="time-clock" className="space-y-8">
              {/* Vahid viewing others: Hide timer controls, show only data */}
              {isVahid && viewingUserId !== user.id ? (
                <div className="mb-6">
                  <Card className="border-2 border-blue-200 bg-blue-50">
                    <CardContent className="p-6 text-center">
                      <p className="text-gray-700">
                        <strong>Viewing {viewingUserName}'s time tracking data</strong>
                      </p>
                      <p className="text-sm text-gray-600 mt-2">
                        You can see their work sessions, locations, and statistics. Your location is not being tracked.
                      </p>
                    </CardContent>
                  </Card>
                </div>
              ) : null}

              {/* Main Timer Card - Only show when viewing own data */}
              {(!isVahid || viewingUserId === user.id) && (
                <Card className="mb-8 border-0 shadow-2xl bg-white/80 backdrop-blur">
                  <CardContent className="p-12">
                    {isWorking || isOnBreak ? (
                      <div className="text-center space-y-6">
                        <div className={`inline-flex items-center gap-3 px-6 py-3 rounded-full ${isWorking ? 'bg-gradient-to-r from-green-100 to-emerald-100' : 'bg-gradient-to-r from-orange-100 to-red-100'
                          }`}>
                          <div className={`w-3 h-3 rounded-full ${isWorking ? 'bg-green-500 animate-pulse' : 'bg-orange-500'
                            }`}></div>
                          <span className={`font-semibold ${isWorking ? 'text-green-800' : 'text-orange-800'
                            }`}>{isWorking ? 'Working' : 'On Break'}</span>
                        </div>

                        <div className="text-7xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent font-mono tracking-tight">
                          {formatTimer(totalElapsed)}
                        </div>

                        <div className="space-y-2">
                          <p className="text-gray-600 text-lg">Today: <span className="font-semibold text-gray-900">{formatDuration(totalElapsed)}</span></p>
                          <p className="text-gray-500">Sessions: {timeIntervals.length + (isWorking ? 1 : 0)}</p>
                        </div>

                        {/* Show tasks during work or break - Premium Design */}
                        {activeTasks.length > 0 && (
                          <div className="max-w-2xl mx-auto mb-4">
                            <div className="flex items-center justify-between mb-3">
                              <h3 className="text-sm font-semibold text-slate-600">
                                {isOnBreak ? 'Tasks on Break' : 'Working On'}
                              </h3>
                              {!isOnBreak && (
                                <Button
                                  onClick={() => setShowManageTasksDialog(true)}
                                  size="sm"
                                  variant="outline"
                                  className="gap-2 text-xs border-slate-300 hover:bg-slate-50"
                                >
                                  <Plus className="w-3 h-3" />
                                  Manage
                                </Button>
                              )}
                            </div>
                            <div className={`rounded-2xl p-4 ${isOnBreak
                                ? 'bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-200'
                                : 'bg-gradient-to-r from-slate-50 to-blue-50 border border-slate-200'
                              }`}>
                              <div className="space-y-3">
                                {activeTasks.map((task) => (
                                  <div key={task.id} className={`rounded-xl p-3 ${isOnBreak
                                      ? 'bg-white/80 border border-orange-100'
                                      : 'bg-white border border-slate-100 shadow-sm'
                                    }`}>
                                    {/* Task Header */}
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-3">
                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${task.status === 'done'
                                            ? 'bg-gradient-to-br from-green-400 to-emerald-500'
                                            : isOnBreak
                                              ? 'bg-gradient-to-br from-orange-400 to-amber-500'
                                              : 'bg-gradient-to-br from-blue-500 to-indigo-500'
                                          }`}>
                                          {task.status === 'done'
                                            ? <Check className="w-4 h-4 text-white" />
                                            : <Play className="w-3.5 h-3.5 text-white" />
                                          }
                                        </div>
                                        <div>
                                          <span className={`font-semibold text-sm ${task.status === 'done' ? 'text-slate-400 line-through' : 'text-slate-800'
                                            }`}>
                                            {task.title}
                                          </span>
                                          {(task.selectedSubtasks || []).length > 0 && (
                                            <span className="ml-2 text-xs px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full font-medium">
                                              {task.selectedSubtasks.length} subtask{task.selectedSubtasks.length !== 1 ? 's' : ''}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      <button
                                        onClick={() => {
                                          setSelectedTaskForFiles(task);
                                          setShowTaskFilesDialog(true);
                                        }}
                                        className={`p-2 rounded-lg transition-all ${isOnBreak
                                            ? 'hover:bg-orange-100 text-orange-600'
                                            : 'hover:bg-blue-100 text-blue-600'
                                          }`}
                                        title="Upload Files"
                                      >
                                        <Upload className="w-4 h-4" />
                                      </button>
                                    </div>

                                    {/* Subtasks - Clean List */}
                                    {(task.selectedSubtasks || []).length > 0 && (
                                      <div className="mt-3 pt-3 border-t border-slate-100">
                                        <div className="flex flex-wrap gap-2">
                                          {task.selectedSubtasks.map(subtask => (
                                            <div
                                              key={subtask.id}
                                              className="flex items-center gap-2 px-3 py-1.5 bg-gradient-to-r from-purple-50 to-pink-50 rounded-lg border border-purple-100"
                                            >
                                              <div className="w-1.5 h-1.5 rounded-full bg-purple-400"></div>
                                              <span className="text-xs font-medium text-purple-800">{subtask.text}</span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="flex gap-4 justify-center pt-4">
                          {isWorking ? (
                            <Button
                              onClick={handleTakeBreak}
                              size="lg"
                              className="gap-3 h-16 px-10 text-lg bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 shadow-lg"
                            >
                              <Coffee className="w-6 h-6" />
                              {t('timeTracking.takeBreak')}
                            </Button>
                          ) : (
                            <Button
                              onClick={() => {
                                // Initialize Resume dialog with empty form for adding new tasks
                                setClockInForm({
                                  taskIds: [],
                                  taskTitles: [],
                                  notes: '',
                                  attachments: []
                                });
                                closeMobileMenu(); // Close sidebar when modal opens
                                setShowResumeDialog(true);
                              }}
                              size="lg"
                              className="gap-3 h-16 px-10 text-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 shadow-lg"
                            >
                              <Play className="w-6 h-6" />
                              {t('timeTracking.resumeWork')}
                            </Button>
                          )}
                          <Button
                            onClick={async () => {
                              // 🚨 CRITICAL FIX: Finalize current work session BEFORE opening dialog
                              // This ensures the dialog shows the current task for file upload
                              if (isWorking && currentSessionStart) {
                                // Location tracking removed

                                // Calculate session elapsed time
                                const sessionElapsed = Math.floor((new Date() - currentSessionStart) / 1000);

                                // Create final interval for current work session
                                const finalInterval = {
                                  id: Date.now(),
                                  startTime: currentSessionStart.toISOString(),
                                  endTime: new Date().toISOString(),
                                  startLocation: null,
                                  endLocation: null,
                                  type: 'work',
                                  taskIds: currentTaskIds, // Multi-task support
                                  taskTitles: currentTaskTitles,
                                  selectedSubtasks: []
                                };


                                // Update intervals that will be shown in dialog
                                const updatedIntervals = [...timeIntervals, finalInterval];
                                setTimeIntervals(updatedIntervals);
                                setCurrentTimeIntervalsForDialog(updatedIntervals);

                                // Track tasks if not already tracked
                                currentTaskIds.forEach(taskId => {
                                  if (taskId !== 'general' && !tasksWorkedOnToday.find(t => t.id === taskId)) {
                                    const taskInfo = allTasks.find(t => t.id === taskId) || tasks.find(t => t.id === taskId);
                                    if (taskInfo) {
                                      setTasksWorkedOnToday([...tasksWorkedOnToday, taskInfo]);
                                    }
                                  }
                                });

                              } else {
                                // If not working, just use current timeIntervals for the dialog
                                setCurrentTimeIntervalsForDialog(timeIntervals);
                              }

                              // 🚨 CRITICAL: Pre-populate doneForm with already-uploaded task files
                              // Get all unique tasks from intervals
                              const uniqueTaskIds = new Set();

                              // Use the intervals we just set for the dialog
                              const intervalsToCheck = isWorking && currentSessionStart
                                ? [...timeIntervals, {
                                  taskIds: currentTaskIds,
                                  taskTitles: currentTaskTitles,
                                  type: 'work'
                                }]
                                : timeIntervals;

                              // Extract task IDs from intervals (handles both taskIds array and single taskId)
                              intervalsToCheck.forEach(interval => {
                                // Check for taskIds array (multi-task support)
                                if (interval.taskIds && interval.taskIds.length > 0) {
                                  interval.taskIds.forEach(taskId => {
                                    if (taskId && taskId !== 'general') uniqueTaskIds.add(taskId);
                                  });
                                }
                                // Also check for single taskId
                                if (interval.taskId && interval.taskId !== 'general') {
                                  uniqueTaskIds.add(interval.taskId);
                                }
                              });


                              // 🚨 FALLBACK: If no task IDs found in intervals, get ALL tasks assigned to user
                              if (uniqueTaskIds.size === 0) {
                              }


                              // 🚨 CRITICAL: Reload tasks from backend to get latest attachments
                              const latestTasks = await taskAPI.getAll();

                              // Filter tasks assigned to current user
                              const userAssignedTasks = latestTasks.filter(t => t.assignedTo === user.id);

                              // 🚨 FIX: Load ONLY files uploaded in CURRENT SESSION, not entire day
                              const preloadedAttachments = {};

                              // Use dayStartTime (when user started working today) as the cutoff
                              // This ensures we only show files from the CURRENT active session
                              const sessionStart = dayStartTime ? new Date(dayStartTime) : new Date();

                              // If we have task IDs from intervals, use those
                              if (uniqueTaskIds.size > 0) {
                                uniqueTaskIds.forEach(taskId => {
                                  const task = latestTasks.find(t => t.id === taskId);

                                  if (task && task.attachments && task.attachments.length > 0) {
                                    // 🚨 FIX: Only show files uploaded in CURRENT SESSION (since dayStartTime)
                                    const sessionFiles = task.attachments.filter(att => {
                                      const uploadDate = new Date(att.uploadedAt || att.taskSessionId);
                                      return uploadDate >= sessionStart;
                                    });

                                    if (sessionFiles.length > 0) {
                                      preloadedAttachments[taskId] = sessionFiles.map(att => ({
                                        name: att.fileName || 'Uploaded file',
                                        alreadyUploaded: true,
                                        fileUrl: att.fileUrl,
                                        uploadedAt: att.uploadedAt
                                      }));
                                    } else {
                                    }
                                  }
                                });
                              } else {
                                // FALLBACK: Load ALL tasks assigned to user that have attachments from TODAY
                                userAssignedTasks.forEach(task => {
                                  if (task.attachments && task.attachments.length > 0) {
                                    // 🚨 FIX: Only show files uploaded in CURRENT SESSION
                                    const sessionFiles = task.attachments.filter(att => {
                                      const uploadDate = new Date(att.uploadedAt || att.taskSessionId);
                                      return uploadDate >= sessionStart;
                                    });

                                    if (sessionFiles.length > 0) {
                                      preloadedAttachments[task.id] = sessionFiles.map(att => ({
                                        name: att.fileName || 'Uploaded file',
                                        alreadyUploaded: true,
                                        fileUrl: att.fileUrl,
                                        uploadedAt: att.uploadedAt
                                      }));
                                      // Also add to uniqueTaskIds so the dialog will show this task
                                      uniqueTaskIds.add(task.id);
                                    }
                                  }
                                });
                              }

                              // Merge with any files already in doneForm
                              setDoneForm(prev => ({
                                ...prev,
                                taskAttachments: {
                                  ...preloadedAttachments,
                                  ...prev.taskAttachments // Keep any newly added ones
                                }
                              }));


                              // Now open the dialog
                              setShowDoneDialog(true);
                            }}
                            size="lg"
                            variant="outline"
                            className="gap-3 h-16 px-10 text-lg border-2 hover:bg-green-50 hover:border-green-500 hover:text-green-700 shadow-lg"
                          >
                            <CheckCircle2 className="w-6 h-6" />
                            End Session
                          </Button>
                        </div>

                        {/* Reset Timer Button */}
                        <div className="flex justify-center pt-2">
                          <Button
                            onClick={() => setShowResetConfirm(true)}
                            size="sm"
                            variant="ghost"
                            className="gap-2 text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <RotateCcw className="w-4 h-4" />
                            Reset Timer
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center space-y-6">
                        <div className="inline-block bg-gradient-to-br from-blue-100 to-purple-100 p-8 rounded-3xl">
                          <Clock className="w-20 h-20 text-blue-600" />
                        </div>
                        <h2 className="text-3xl font-bold text-gray-900">Ready to Work?</h2>
                        <p className="text-gray-500 text-lg">Start tracking your time and boost productivity</p>
                        <Button
                          onClick={() => {
                            // Don't close sidebar - just dim it with overlay
                            setShowClockInDialog(true);
                          }}
                          size="lg"
                          className="gap-3 h-16 px-12 text-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 shadow-xl"
                        >
                          <Play className="w-6 h-6" />
                          {t('timeTracking.startWork')}
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Stats Grid - 4 cards: Today, Week, Month, Year */}
              <div className="grid grid-cols-4 gap-6 mb-8">
                <Card className="border-0 shadow-lg bg-gradient-to-br from-green-500 to-green-600 cursor-pointer hover:scale-105 transition-transform" onClick={() => {
                  closeMobileMenu(); // Close sidebar when modal opens
                  setShowTodayDialog(true);
                }}>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between text-white">
                      <div>
                        <p className="text-green-100 mb-1 text-sm">Today's Hours</p>
                        <p className="text-4xl font-bold">{formatDurationExact(getCurrentElapsedTime())}</p>
                      </div>
                      <Clock className="w-12 h-12 opacity-30" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-0 shadow-lg bg-gradient-to-br from-blue-500 to-blue-600 cursor-pointer hover:scale-105 transition-transform" onClick={() => {
                  closeMobileMenu(); // Close sidebar when modal opens
                  setShowWeeklyDialog(true);
                }}>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between text-white">
                      <div>
                        <p className="text-blue-100 mb-1 text-sm">This Week (Mon-Sat)</p>
                        <p className="text-4xl font-bold">{formatDurationExact(stats.weeklyHours * 3600)}</p>
                      </div>
                      <Zap className="w-12 h-12 opacity-30" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-0 shadow-lg bg-gradient-to-br from-purple-500 to-purple-600 cursor-pointer hover:scale-105 transition-transform" onClick={() => {
                  closeMobileMenu(); // Close sidebar when modal opens
                  setShowMonthlyDialog(true);
                }}>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between text-white">
                      <div>
                        <p className="text-purple-100 mb-1 text-sm">This Month</p>
                        <p className="text-4xl font-bold">{formatDurationExact(stats.monthlyHours * 3600)}</p>
                      </div>
                      <Coffee className="w-12 h-12 opacity-30" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-0 shadow-lg bg-gradient-to-br from-orange-500 to-orange-600 cursor-pointer hover:scale-105 transition-transform" onClick={() => {
                  closeMobileMenu(); // Close sidebar when modal opens
                  setShowYearlyDialog(true);
                }}>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between text-white">
                      <div>
                        <p className="text-orange-100 mb-1 text-sm">This Year</p>
                        <p className="text-4xl font-bold">{formatDurationExact(stats.yearlyHours * 3600)}</p>
                      </div>
                      <CheckCircle2 className="w-12 h-12 opacity-30" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Location Map - DISABLED FOR PERFORMANCE */}
              {false && ((startLocation || endLocation || currentUserLocation || selectedInterval || viewingSessionLaps) && !showDoneDialog) && (
                <Card className="border-0 shadow-xl mb-8 overflow-hidden relative z-0">
                  <div className="bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 p-6 text-white">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="bg-white/20 backdrop-blur-sm p-3 rounded-2xl">
                          <Navigation className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-2xl font-bold">
                            {viewingSessionLaps ? `${viewingSessionLaps.employeeName}'s Live Location` :
                              selectedInterval ? `Lap ${timeIntervals.findIndex(i => i.id === selectedInterval.id) + 1} Route` : "Today's Journey"}
                          </h3>
                          <p className="text-blue-100">
                            {viewingSessionLaps ? `Tracking ${viewingSessionLaps.locationTrail?.length || 0} locations` :
                              selectedInterval ? 'View this specific work period' : 'Your work route tracked'}
                          </p>
                        </div>
                      </div>
                      {selectedInterval ? (
                        <Button
                          variant="ghost"
                          className="bg-white/20 hover:bg-white/30 text-white"
                          onClick={() => setSelectedInterval(null)}
                        >
                          ← Back to All
                        </Button>
                      ) : (
                        startLocation && endLocation && (
                          <div className="bg-white/20 backdrop-blur-sm px-4 py-2 rounded-full">
                            <p className="text-sm font-semibold">
                              {(calculateDistance(startLocation, endLocation)).toFixed(2)} km
                            </p>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <div className="p-6 relative z-0">
                    {viewingSessionLaps && viewingSessionLaps.timeIntervals && viewingSessionLaps.timeIntervals.length > 0 ? (
                      <div>
                        <div className="mb-4 flex items-center justify-between">
                          <div>
                            <h4 className="text-lg font-bold text-gray-900">
                              {viewingSessionLaps.date ? 'Viewing Session Laps' : `${viewingSessionLaps.employeeName}'s Work Laps`}
                              {viewingSessionLaps.isWorking && !viewingSessionLaps.isOnBreak && <span className="ml-2 text-green-600 font-medium">🟢 Live Now</span>}
                            </h4>
                            <p className="text-sm text-gray-600">
                              {viewingSessionLaps.timeIntervals.length} lap{viewingSessionLaps.timeIntervals.length !== 1 ? 's' : ''} recorded
                              {viewingSessionLaps.isWorking && !viewingSessionLaps.isOnBreak && viewingSessionLaps.locationTrail && viewingSessionLaps.locationTrail.length > 0 && (
                                <span className="ml-2 text-green-600 font-medium">+ Current lap in progress</span>
                              )}
                              {viewingSessionLaps.isOnBreak && <span className="ml-2 text-yellow-600 font-medium">🟡 On Break</span>}
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setViewingSessionLaps(null)}
                            className="text-sm"
                          >
                            Clear View
                          </Button>
                        </div>
                        <WorkLocationMap
                          laps={viewingSessionLaps.timeIntervals}
                          currentLiveTrail={viewingSessionLaps.isWorking && !viewingSessionLaps.isOnBreak ? viewingSessionLaps.locationTrail : null}
                          isLiveWorking={viewingSessionLaps.isWorking && !viewingSessionLaps.isOnBreak}
                        />
                      </div>
                    ) : viewingSessionLaps && viewingSessionLaps.locationTrail && viewingSessionLaps.locationTrail.length > 0 && viewingSessionLaps.isWorking ? (
                      // Only show live location trail if user is WORKING (not on break)
                      <div>
                        <div className="mb-4 flex items-center justify-between">
                          <div>
                            <h4 className="text-lg font-bold text-gray-900">Live Tracking - {viewingSessionLaps.employeeName}</h4>
                            <p className="text-sm text-gray-600">
                              🟢 Working Now - {viewingSessionLaps.locationTrail.length} location{viewingSessionLaps.locationTrail.length !== 1 ? 's' : ''} tracked
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setViewingSessionLaps(null)}
                            className="text-sm"
                          >
                            Clear View
                          </Button>
                        </div>
                        <WorkLocationMap
                          trail={viewingSessionLaps.locationTrail}
                          startLocation={viewingSessionLaps.locationTrail[0]}
                          currentLocation={viewingSessionLaps.locationTrail[viewingSessionLaps.locationTrail.length - 1]}
                          isWorking={true}
                        />
                      </div>
                    ) : viewingSessionLaps ? (
                      // User clicked but no data to show (or on break with no laps)
                      <div>
                        <div className="mb-4 flex items-center justify-between">
                          <div>
                            <h4 className="text-lg font-bold text-gray-900">{viewingSessionLaps.employeeName}</h4>
                            <p className="text-sm text-gray-600">
                              {viewingSessionLaps.isOnBreak ? '🟡 On Break - No laps recorded yet' : 'No location data available'}
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setViewingSessionLaps(null)}
                            className="text-sm"
                          >
                            Clear View
                          </Button>
                        </div>
                        <div className="text-center py-12 text-gray-500">
                          <p>No location data to display</p>
                        </div>
                      </div>
                    ) : (
                      <WorkLocationMap
                        startLocation={selectedInterval ? selectedInterval.startLocation : startLocation}
                        endLocation={selectedInterval ? selectedInterval.endLocation : (isWorking ? null : endLocation)}
                        currentLocation={selectedInterval ? null : (isWorking ? currentUserLocation : null)}
                        trail={selectedInterval ? selectedInterval.trail : locationTrail}
                        isWorking={!selectedInterval && isWorking}
                      />
                    )}
                  </div>

                  <div className="p-6 bg-gradient-to-r from-blue-50 via-indigo-50 to-purple-50">
                    <div className="mb-4 flex items-center justify-between">
                      <div>
                        <h4 className="text-lg font-bold text-gray-800 mb-1">Time Laps - Today's Activity</h4>
                        <p className="text-sm text-gray-600">
                          Total intervals: {
                            viewingSessionLaps && viewingSessionLaps.timeIntervals
                              ? viewingSessionLaps.timeIntervals.length
                              : timeIntervals.length + (isWorking ? 1 : 0)
                          }
                        </p>
                      </div>
                      {!startLocation && !viewingSessionLaps && (
                        <Button
                          onClick={async () => {
                            try {
                              // Location tracking removed - feature disabled
                              toast({
                                title: 'Location Disabled',
                                description: 'Location tracking has been removed',
                                variant: 'destructive'
                              });
                            } catch (error) {
                              toast({
                                title: 'Location Access Required',
                                description: 'Please enable location in browser settings',
                                variant: 'destructive'
                              });
                            }
                          }}
                          className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
                        >
                          <MapPin className="w-4 h-4 mr-2" />
                          Enable Location
                        </Button>
                      )}
                    </div>

                    {/* Show all time intervals - use viewingSessionLaps data if viewing another user */}
                    <div className="space-y-3">
                      {(() => {
                        // Get intervals (either viewing someone else's or own)
                        const intervals = viewingSessionLaps && viewingSessionLaps.timeIntervals ? viewingSessionLaps.timeIntervals : timeIntervals;

                        // Create a combined list of work intervals and calculated breaks
                        const combined = [];
                        intervals.forEach((interval, idx) => {
                          // Add work interval
                          combined.push({
                            ...interval,
                            displayType: 'work',
                            displayIndex: idx + 1
                          });

                          // Calculate break between this and next interval
                          if (idx < intervals.length - 1) {
                            const nextInterval = intervals[idx + 1];
                            const breakStart = new Date(interval.endTime);
                            const breakEnd = new Date(nextInterval.startTime);
                            const breakDuration = Math.floor((breakEnd - breakStart) / 1000);

                            // Only show if there's actually a break (more than 10 seconds)
                            if (breakDuration > 10) {
                              combined.push({
                                id: `break-${interval.id}-${nextInterval.id}`,
                                startTime: interval.endTime,
                                endTime: nextInterval.startTime,
                                type: 'break',
                                displayType: 'break',
                                duration: breakDuration
                              });
                            }
                          }
                        });

                        return combined.map((item, idx) => {
                          const duration = item.displayType === 'break'
                            ? item.duration
                            : Math.floor((new Date(item.endTime) - new Date(item.startTime)) / 1000);

                          if (item.displayType === 'break') {
                            // Break display
                            return (
                              <div
                                key={item.id}
                                className="bg-yellow-50 p-4 rounded-xl border-2 border-yellow-200 shadow-sm"
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <div className="bg-gradient-to-br from-yellow-400 to-orange-400 text-white w-8 h-8 rounded-lg flex items-center justify-center">
                                      ☕
                                    </div>
                                    <div>
                                      <p className="font-semibold text-gray-900">
                                        {formatLapTime(item.startTime, 240).substring(0, 5)}
                                        {' → '}
                                        {formatLapTime(item.endTime, 240).substring(0, 5)}
                                      </p>
                                      <p className="text-xs text-gray-500">Break Period</p>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-lg font-bold text-yellow-600">{formatDurationExact(duration)}</p>
                                  </div>
                                </div>
                              </div>
                            );
                          } else {
                            // Work interval display
                            return (
                              <div
                                key={item.id}
                                className={`bg-white p-4 rounded-xl border-2 shadow-sm hover:shadow-md transition-all cursor-pointer ${selectedInterval?.id === item.id ? 'border-purple-500 bg-purple-50' : 'border-gray-200'
                                  }`}
                                onClick={() => setSelectedInterval(item)}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <div className="bg-gradient-to-br from-blue-500 to-purple-500 text-white w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm">
                                      {item.displayIndex}
                                    </div>
                                    <div>
                                      <p className="font-semibold text-gray-900">
                                        {formatLapTime(item.startTime, 240).substring(0, 5)}
                                        {' → '}
                                        {formatLapTime(item.endTime, 240).substring(0, 5)}
                                      </p>
                                      <p className="text-xs text-gray-500">Work Period</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <div className="text-right">
                                      <p className="text-lg font-bold text-purple-600">{formatDurationExact(duration)}</p>
                                    </div>
                                    {!viewingSessionLaps && (
                                      <button
                                        className="px-3 py-1.5 text-xs font-semibold text-red-600 hover:text-white hover:bg-red-500 border border-red-300 rounded-lg transition-all"
                                        onClick={async (e) => {
                                          e.stopPropagation();

                                          // Remove the interval
                                          const newIntervals = timeIntervals.filter(i => i.id !== item.id);
                                          setTimeIntervals(newIntervals);

                                          // 🚨 CRITICAL: Recalculate accumulated time based on remaining intervals
                                          const newAccumulatedTime = newIntervals.reduce((sum, interval) => {
                                            const intervalDuration = Math.floor((new Date(interval.endTime) - new Date(interval.startTime)) / 1000);
                                            return sum + intervalDuration;
                                          }, 0);
                                          setAccumulatedTime(newAccumulatedTime);


                                          // 💾 Save updated state to Firebase immediately
                                          try {
                                            await userAPI.saveActiveWorkState(user.id, {
                                              dayStartTime: dayStartTime?.toISOString() || new Date().toISOString(),
                                              accumulatedTime: newAccumulatedTime,
                                              isWorking: isWorking,
                                              isOnBreak: isOnBreak,
                                              breakStartTime: breakStartTime?.toISOString() || null,
                                              currentSessionStart: currentSessionStart?.toISOString() || null,
                                              currentTaskIds: currentTaskIds,
                                              currentTaskTitles: currentTaskTitles,
                                              activeTasks: activeTasks,
                                              todaySessions: todaySessions || [],
                                              startLocation: null,
                                              endLocation: null,
                                              locationTrail: [],
                                              timeIntervals: newIntervals,
                                              lastUpdated: new Date().toISOString()
                                            });
                                          } catch (error) {
                                            console.error('❌ Failed to save updated state to Firebase:', error);
                                          }

                                          if (selectedInterval?.id === item.id) {
                                            setSelectedInterval(null);
                                          }
                                          toast({
                                            title: 'Lap Deleted',
                                            description: `Work interval removed. Total time updated to ${formatDurationExact(newAccumulatedTime)}`
                                          });
                                        }}
                                      >
                                        Delete
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          }
                        });
                      })()}

                      {/* Current active session - only show for own data */}
                      {!viewingSessionLaps && isWorking && currentSessionStart && (
                        <div
                          className="bg-white p-4 rounded-xl border-2 border-green-400 shadow-sm hover:shadow-md transition-all cursor-pointer"
                          onClick={() => setSelectedInterval(null)}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="bg-gradient-to-br from-green-500 to-emerald-500 text-white w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm animate-pulse">
                                {timeIntervals.length + 1}
                              </div>
                              <div>
                                <p className="font-semibold text-gray-900">
                                  {new Date(currentSessionStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                                  {' → '}
                                  <span className="text-green-600">In Progress</span>
                                </p>
                                <p className="text-xs text-gray-500">Active Work Period • Click to view live map</p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="text-lg font-bold text-green-600">
                                {formatDurationExact(Math.floor((new Date() - currentSessionStart) / 1000))}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Empty state - show correct message based on context */}
                      {((viewingSessionLaps && (!viewingSessionLaps.timeIntervals || viewingSessionLaps.timeIntervals.length === 0)) ||
                        (!viewingSessionLaps && timeIntervals.length === 0 && !isWorking)) && (
                          <div className="text-center py-8 text-gray-400">
                            <Clock className="w-12 h-12 mx-auto mb-2 opacity-50" />
                            <p>{viewingSessionLaps ? 'No laps recorded yet' : 'No activity yet today'}</p>
                          </div>
                        )}
                    </div>
                  </div>
                </Card>
              )}

              <Card className="border-0 shadow-xl mb-8 overflow-hidden rounded-[2.5rem]">
                <div className="bg-[#481619] p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-2xl font-bold text-white">{t('timeTracking.allWorkSessions')}</h3>
                      <p className="text-indigo-100 mt-1">{t('timeTracking.completeHistory')}</p>
                    </div>
                    <Button
                      onClick={async () => {
                        try {
                          // 🚨 FIX: Reload ONLY current user's sessions, not everyone's
                          const allSessionsData = await timeTrackingAPI.getAll();
                          const userSessions = allSessionsData.filter(s => s.employeeId === user.id);
                          setAllSessions(userSessions);
                        } catch (error) {
                          console.error('Error refreshing sessions:', error);
                        }
                      }}
                      variant="outline"
                      size="sm"
                      className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white border-white/30 hover:border-white/50"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      Refresh
                    </Button>
                  </div>
                </div>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-[#F5F4F0]/50 border-b border-slate-100">
                        <tr>
                          <th className="px-4 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('timeTracking.date')}</th>
                          <th className="px-4 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('timeTracking.task')}</th>
                          <th className="px-4 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('timeTracking.clockIn')}</th>
                          <th className="px-4 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('timeTracking.clockOut')}</th>
                          <th className="px-4 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('timeTracking.duration')}</th>
                          <th className="px-4 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('timeTracking.laps')}</th>
                          <th className="px-4 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('timeTracking.file')}</th>
                          <th className="px-4 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('timeTracking.summary')}</th>
                          {user.role === 'admin' && (
                            <th className="px-4 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('timeTracking.actions')}</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {allSessions.length > 0 ? (
                          allSessions.map((session, idx) => {
                            const lapsCount = session.timeIntervals?.length || 0;
                            const hasLaps = lapsCount > 0;

                            // Extract unique tasks from laps
                            const tasksInSession = [];
                            const taskIds = new Set();
                            if (session.timeIntervals) {
                              session.timeIntervals.forEach(interval => {
                                const taskId = interval.taskId || interval.taskTitle;
                                if (interval.taskTitle && taskId && taskId !== 'general' && taskId !== '' && !taskIds.has(taskId)) {
                                  taskIds.add(taskId);
                                  tasksInSession.push(interval.taskTitle);
                                }
                              });
                            }
                            // Never show "Work session" - show task names or nothing if all general
                            const taskDisplay = tasksInSession.length > 0
                              ? tasksInSession.join(', ')
                              : '-';

                            return (
                              <tr
                                key={session.id}
                                className="hover:bg-blue-50 transition-colors cursor-pointer"
                                onClick={() => handleViewSession(session)}
                              >
                                <td className="px-4 py-3 text-sm text-gray-900 font-medium">{session.date}</td>
                                <td className="px-4 py-3 text-sm text-gray-700 max-w-xs truncate" title={taskDisplay}>
                                  {taskDisplay}
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-700">{session.clockIn}</td>
                                <td className="px-4 py-3 text-sm text-gray-700">{session.clockOut || '-'}</td>
                                <td className="px-4 py-3 text-sm font-semibold text-purple-600">
                                  {session.duration ? formatDurationExact(session.duration * 3600) : '-'}
                                </td>
                                <td className="px-4 py-3 text-sm">
                                  {hasLaps ? (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="text-xs font-semibold text-blue-600 hover:text-white hover:bg-blue-500 border border-blue-300 rounded-lg px-3 py-1"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setViewingSessionLaps(session);
                                        // Scroll to map
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                      }}
                                    >
                                      {lapsCount} {lapsCount === 1 ? t('timeTracking.laps').slice(0, -1) : t('timeTracking.laps')}
                                    </Button>
                                  ) : (
                                    <span className="text-gray-400 text-xs">{t('timeTracking.noLaps')}</span>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-sm">
                                  {(() => {
                                    const sessionFiles = session.files || [];
                                    const hasFiles = sessionFiles.length > 0 || session.fileUrl;
                                    const isAutoSaved = session.summary && (session.summary.toLowerCase().includes('auto-saved') || session.summary.toLowerCase().includes('auto saved'));
                                    const isDismissed = session.fileErrorDismissed === true;
                                    const showMissingWarning = !hasFiles && isAutoSaved && !isDismissed && session.duration >= 0.5;

                                    if (hasFiles) {
                                      return (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="text-xs font-semibold text-green-600 hover:text-white hover:bg-green-500 border border-green-300 rounded-lg px-3 py-1"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleViewSession(session);
                                          }}
                                        >
                                          📎 {sessionFiles.length} file{sessionFiles.length !== 1 ? 's' : ''}
                                        </Button>
                                      );
                                    } else if (showMissingWarning) {
                                      return (
                                        <div className="inline-flex items-center gap-2">
                                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-700 rounded-full text-xs font-medium">
                                            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                                              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                            </svg>
                                            {t('timeTracking.missing')}
                                          </span>
                                          {isVahid && (
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              className="text-xs font-semibold text-green-600 hover:text-white hover:bg-green-500 border border-green-300 rounded-lg px-2 py-0.5"
                                              onClick={async (e) => {
                                                e.stopPropagation();
                                                try {
                                                  await timeTrackingAPI.approveAutoSave(session.id);
                                                  toast({
                                                    title: 'Approved',
                                                    description: 'Warning cleared successfully',
                                                  });
                                                  loadData(); // Refresh data
                                                } catch (error) {
                                                  toast({
                                                    title: 'Error',
                                                    description: 'Failed to approve',
                                                    variant: 'destructive',
                                                  });
                                                }
                                              }}
                                            >
                                              ✓ Approve
                                            </Button>
                                          )}
                                        </div>
                                      );
                                    } else {
                                      return <span className="text-gray-400 text-xs">-</span>;
                                    }
                                  })()}
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">
                                  {session.summary || t('timeTracking.noSummary')}
                                </td>
                                {user.role === 'admin' && (
                                  <td className="px-4 py-3">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="text-xs font-semibold text-red-600 hover:text-white hover:bg-red-500 border border-red-300 rounded-lg px-3 py-1"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSessionToDelete(session);
                                        setShowDeleteConfirm(true);
                                      }}
                                    >
                                      Delete
                                    </Button>
                                  </td>
                                )}
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={user.role === 'admin' ? "9" : "8"} className="px-4 py-12 text-center text-gray-400">
                              <Clock className="w-12 h-12 mx-auto mb-3 opacity-50" />
                              <p>{t('timeTracking.noSessions')}</p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {allSessions.length > 20 && (
                    <div className="p-4 bg-gray-50 border-t text-center text-sm text-gray-600">
                      Showing 20 of {allSessions.length} sessions
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Dialogs */}
          <Dialog open={showClockInDialog} onOpenChange={(open) => {
            if (!open) {
              // Reset form when dialog is closed
              setClockInForm({ taskIds: [], taskTitles: [], notes: '', attachments: [], selectedSubtasks: [] });
              setSelectedFileVersion(0);
              setExpandedTasks(new Set());
            }
            setShowClockInDialog(open);
          }}>
            <DialogContent className="max-w-2xl border-0 shadow-2xl max-h-[85vh] flex flex-col bg-gradient-to-br from-slate-50 to-blue-50">
              <DialogHeader className="pb-4 border-b border-slate-200 flex-shrink-0">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg">
                    <Play className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <DialogTitle className="text-2xl font-bold bg-gradient-to-r from-slate-800 to-slate-600 bg-clip-text text-transparent">Start Working</DialogTitle>
                    <p className="text-slate-500 text-sm">Select tasks and subtasks to begin your session</p>
                  </div>
                </div>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto py-4 space-y-4">
                {/* Selected Items - Premium Pills */}
                {(clockInForm.taskIds.length > 0) && (
                  <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                        <CheckSquare className="w-4 h-4 text-blue-500" />
                        Selected ({clockInForm.taskIds.length} task{clockInForm.taskIds.length !== 1 ? 's' : ''})
                      </h4>
                      <button
                        onClick={() => setClockInForm({ ...clockInForm, taskIds: [], taskTitles: [], selectedSubtasks: [] })}
                        className="text-xs text-slate-500 hover:text-red-500 transition-colors"
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="space-y-2">
                      {clockInForm.taskIds.map((taskId, index) => {
                        const subtasksForTask = (clockInForm.selectedSubtasks || []).filter(s => s.parentTaskId === taskId);
                        return (
                          <div key={taskId} className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-gradient-to-r from-blue-500 to-indigo-500 text-white rounded-lg text-sm font-medium shadow-sm">
                              <span>{clockInForm.taskTitles[index]}</span>
                              <button
                                onClick={() => {
                                  const newTaskIds = clockInForm.taskIds.filter(id => id !== taskId);
                                  const newTaskTitles = clockInForm.taskTitles.filter((_, i) => i !== index);
                                  const newSubtasks = (clockInForm.selectedSubtasks || []).filter(s => s.parentTaskId !== taskId);
                                  setClockInForm({ ...clockInForm, taskIds: newTaskIds, taskTitles: newTaskTitles, selectedSubtasks: newSubtasks });
                                }}
                                className="ml-1 hover:bg-white/20 rounded-full p-0.5 transition-colors"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                            {subtasksForTask.map(subtask => (
                              <div
                                key={subtask.id}
                                className="flex items-center gap-1 px-2.5 py-1 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-lg text-xs font-medium shadow-sm"
                              >
                                <span className="opacity-75">↳</span>
                                <span>{subtask.text}</span>
                                <button
                                  onClick={() => {
                                    setClockInForm({
                                      ...clockInForm,
                                      selectedSubtasks: (clockInForm.selectedSubtasks || []).filter(s => s.id !== subtask.id)
                                    });
                                  }}
                                  className="hover:bg-white/20 rounded-full p-0.5 transition-colors"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Task Selection - Premium Card List */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="px-4 py-3 bg-gradient-to-r from-slate-100 to-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-slate-700">Available Tasks</h4>
                    <button
                      onClick={() => setShowCreateTaskDialog(true)}
                      className="text-xs px-3 py-1.5 bg-gradient-to-r from-blue-500 to-indigo-500 text-white rounded-lg hover:shadow-md transition-all font-medium"
                    >
                      + New Task
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto">

                    {/* Tasks - Organized by Work Stream (Phase B only) */}
                    {(() => {
                      // Filter to Phase B work streams only (matching Tasks page Phase B tab)
                      const phaseBStreamIds = new Set(
                        workStreams
                          .filter(ws => ws.phase === 'b')
                          .map(ws => String(ws.id))
                      );

                      // Show only tasks from Phase B work streams
                      const phaseBTasks = allTasks.filter(t =>
                        phaseBStreamIds.has(String(t.workStreamId))
                      );

                      // Group tasks by work stream
                      const tasksByStream = {};
                      phaseBTasks.forEach(t => {
                        const streamName = t.workStreamName || 'Other';
                        if (!tasksByStream[streamName]) tasksByStream[streamName] = [];
                        tasksByStream[streamName].push(t);
                      });

                      // Sort streams alphabetically
                      const sortedStreams = Object.entries(tasksByStream).sort((a, b) => a[0].localeCompare(b[0]));

                      const toggleExpand = (taskId, e) => {
                        e.stopPropagation();
                        const newExpanded = new Set(expandedTasks);
                        if (newExpanded.has(taskId)) {
                          newExpanded.delete(taskId);
                        } else {
                          newExpanded.add(taskId);
                        }
                        setExpandedTasks(newExpanded);
                      };

                      // Render single task with collapsible subtasks
                      const TaskItem = ({ task }) => {
                        const isTaskSelected = clockInForm.taskIds.includes(task.id);
                        const subtasks = task.subtasks || [];
                        const hasSubtasks = subtasks.length > 0;
                        const isExpanded = expandedTasks.has(task.id);

                        const selectedSubtasksForTask = (clockInForm.selectedSubtasks || []).filter(s => s.parentTaskId === task.id);
                        const hasSelectedSubtasks = selectedSubtasksForTask.length > 0;

                        const handleTaskClick = (e) => {
                          e.stopPropagation();
                          if (isTaskSelected) {
                            const idx = clockInForm.taskIds.indexOf(task.id);
                            setClockInForm({
                              ...clockInForm,
                              taskIds: clockInForm.taskIds.filter(id => id !== task.id),
                              taskTitles: clockInForm.taskTitles.filter((_, i) => i !== idx),
                              selectedSubtasks: (clockInForm.selectedSubtasks || []).filter(s => s.parentTaskId !== task.id)
                            });
                          } else {
                            if (clockInForm.taskIds.length >= 10) {
                              toast({ title: '⚠️ Max 10 tasks', variant: 'destructive' });
                              return;
                            }
                            setClockInForm({
                              ...clockInForm,
                              taskIds: [...clockInForm.taskIds, task.id],
                              taskTitles: [...clockInForm.taskTitles, task.title]
                            });
                          }
                        };

                        const handleSubtaskClick = (subtask, subtaskIndex, e) => {
                          e.stopPropagation();
                          const subtaskWithPath = {
                            id: subtask.id,
                            path: String(subtaskIndex),
                            text: subtask.text || subtask.title,
                            parentTaskId: task.id,
                            parentTaskTitle: task.title
                          };
                          const isSubtaskSelected = (clockInForm.selectedSubtasks || []).some(s => s.id === subtask.id);

                          if (isSubtaskSelected) {
                            setClockInForm({
                              ...clockInForm,
                              selectedSubtasks: (clockInForm.selectedSubtasks || []).filter(s => s.id !== subtask.id)
                            });
                          } else {
                            let newTaskIds = [...clockInForm.taskIds];
                            let newTaskTitles = [...clockInForm.taskTitles];

                            if (!isTaskSelected) {
                              if (newTaskIds.length >= 10) {
                                toast({ title: '⚠️ Max 10 tasks', variant: 'destructive' });
                                return;
                              }
                              newTaskIds.push(task.id);
                              newTaskTitles.push(task.title);
                            }

                            setClockInForm({
                              ...clockInForm,
                              taskIds: newTaskIds,
                              taskTitles: newTaskTitles,
                              selectedSubtasks: [...(clockInForm.selectedSubtasks || []), subtaskWithPath]
                            });
                          }
                        };

                        return (
                          <div className="border-b border-slate-100 last:border-b-0">
                            <div className={`flex items-center gap-3 px-4 py-3 transition-all ${isTaskSelected
                                ? 'bg-gradient-to-r from-blue-50 to-indigo-50 border-l-4 border-l-blue-500'
                                : 'hover:bg-slate-50'
                              }`}>
                              {/* Expand Button */}
                              {hasSubtasks ? (
                                <button
                                  onClick={(e) => toggleExpand(task.id, e)}
                                  className={`w-6 h-6 flex items-center justify-center rounded-lg transition-all flex-shrink-0 ${isExpanded
                                      ? 'bg-purple-100 text-purple-600'
                                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                                    }`}
                                >
                                  <ChevronRight className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                                </button>
                              ) : (
                                <div className="w-6 h-6 flex-shrink-0" />
                              )}

                              {/* Checkbox */}
                              <div
                                onClick={handleTaskClick}
                                className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 cursor-pointer transition-all ${isTaskSelected
                                    ? 'bg-gradient-to-br from-blue-500 to-indigo-500 border-transparent shadow-sm'
                                    : 'border-slate-300 hover:border-blue-400'
                                  }`}
                              >
                                {isTaskSelected && <Check className="w-3 h-3 text-white" />}
                              </div>

                              {/* Task Title */}
                              <div
                                className="flex-1 min-w-0 cursor-pointer"
                                onClick={(e) => hasSubtasks ? toggleExpand(task.id, e) : handleTaskClick(e)}
                              >
                                <span className={`text-sm font-medium truncate block ${isTaskSelected ? 'text-slate-900' : 'text-slate-700'
                                  }`}>{task.title}</span>
                              </div>

                              {/* Subtask Badge */}
                              {hasSubtasks && (
                                <button
                                  onClick={(e) => toggleExpand(task.id, e)}
                                  className={`text-xs px-2.5 py-1 rounded-lg font-medium transition-all ${isExpanded
                                      ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-sm'
                                      : hasSelectedSubtasks
                                        ? 'bg-purple-100 text-purple-700'
                                        : 'bg-slate-100 text-slate-600 hover:bg-purple-100 hover:text-purple-700'
                                    }`}
                                >
                                  {hasSelectedSubtasks ? `${selectedSubtasksForTask.length}/` : ''}{subtasks.length}
                                </button>
                              )}
                            </div>

                            {/* Subtasks - Expanded */}
                            {hasSubtasks && isExpanded && (
                              <div className="bg-gradient-to-r from-purple-50/50 to-pink-50/50 border-l-4 border-l-purple-200 ml-10">
                                {subtasks.map((subtask, subtaskIndex) => {
                                  const isSubtaskSelected = (clockInForm.selectedSubtasks || []).some(s => s.id === subtask.id);
                                  return (
                                    <div
                                      key={subtask.id}
                                      onClick={(e) => handleSubtaskClick(subtask, subtaskIndex, e)}
                                      className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer border-b border-purple-100/50 last:border-b-0 transition-all ${isSubtaskSelected
                                          ? 'bg-purple-100/80'
                                          : 'hover:bg-purple-100/40'
                                        }`}
                                    >
                                      {/* Subtask Checkbox */}
                                      <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-all ${isSubtaskSelected
                                          ? 'bg-gradient-to-br from-purple-500 to-pink-500 border-transparent'
                                          : 'border-slate-300'
                                        }`}>
                                        {isSubtaskSelected && <Check className="w-2.5 h-2.5 text-white" />}
                                      </div>
                                      <span className={`flex-1 text-sm ${subtask.completed ? 'text-slate-400 line-through' : 'text-slate-700'
                                        }`}>
                                        {subtask.text || subtask.title}
                                      </span>
                                      {subtask.completed && (
                                        <span className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded-full">Done</span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      };

                      return (
                        <>
                          {sortedStreams.map(([streamName, streamTasks]) => (
                            <div key={streamName}>
                              <div className="px-4 py-2.5 bg-gradient-to-r from-slate-100 to-slate-50 text-slate-700 text-xs font-semibold border-b border-slate-200 sticky top-0 z-[5] flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-gradient-to-r from-indigo-400 to-purple-400"></div>
                                {streamName}
                                <span className="text-slate-400 font-normal">({streamTasks.length})</span>
                              </div>
                              {streamTasks.map(t => <TaskItem key={t.id} task={t} />)}
                            </div>
                          ))}

                          {phaseBTasks.length === 0 && (
                            <div className="p-8 text-center">
                              <div className="w-12 h-12 mx-auto mb-3 bg-slate-100 rounded-xl flex items-center justify-center">
                                <Plus className="w-6 h-6 text-slate-400" />
                              </div>
                              <p className="text-sm text-slate-600 font-medium">No tasks available</p>
                              <p className="text-xs text-slate-400 mt-1">Create a new task to get started</p>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Notes Section - Premium */}
                <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
                  <Label className="text-sm font-semibold text-slate-700 mb-2 block">Notes (Optional)</Label>
                  <Textarea
                    value={clockInForm.notes}
                    onChange={(e) => setClockInForm({ ...clockInForm, notes: e.target.value })}
                    placeholder="What do you plan to work on today?"
                    rows={3}
                    className="resize-none text-sm border-slate-200 focus:border-blue-400 focus:ring-blue-400/20 bg-slate-50"
                  />
                </div>

                {/* Subtasks Summary - Premium */}
                {(clockInForm.selectedSubtasks || []).length > 0 && (
                  <div className="bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl p-4 border border-purple-200">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-lg flex items-center justify-center shadow-sm">
                        <CheckSquare className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <h4 className="font-semibold text-slate-800">
                          {clockInForm.selectedSubtasks.length} subtask{clockInForm.selectedSubtasks.length !== 1 ? 's' : ''} selected
                        </h4>
                        <p className="text-xs text-slate-600">
                          Files will sync to both subtasks and parent tasks
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Show task status - first time or previously worked on - Only for single task */}
                {clockInForm.taskIds.length === 1 && (() => {
                  const selectedTask = allTasks.find(t => t.id === clockInForm.taskIds[0]) || tasks.find(t => t.id === clockInForm.taskIds[0]);
                  const isFirstTime = !selectedTask?.hasBeenWorkedOn && (!selectedTask?.attachments || selectedTask.attachments.length === 0);

                  return (
                    <div className={`p-4 rounded-lg border-2 ${isFirstTime ? 'bg-green-50 border-green-300' : 'bg-blue-50 border-blue-300'}`}>
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{isFirstTime ? '🆕' : '📋'}</span>
                        <div>
                          <p className="font-semibold text-gray-900">
                            {isFirstTime ? 'First Time Working On This Task' : 'Previously Worked On'}
                          </p>
                          <p className="text-sm text-gray-600">
                            {isFirstTime
                              ? 'This is the first time anyone is working on this task'
                              : 'This task has been worked on before - files will be required at end of day'}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Show existing attachments if task has been worked on before - Only for single task */}
                {clockInForm.taskIds.length === 1 && (() => {
                  const selectedTask = allTasks.find(t => t.id === clockInForm.taskIds[0]) || tasks.find(t => t.id === clockInForm.taskIds[0]);
                  const existingAttachments = selectedTask?.attachments || [];

                  // Group attachments by session (taskSessionId)
                  const versionMap = {};
                  existingAttachments.forEach(att => {
                    const sessionId = att.taskSessionId || 'unknown';
                    if (!versionMap[sessionId]) {
                      versionMap[sessionId] = {
                        sessionId,
                        files: [],
                        uploadedAt: att.uploadedAt,
                        uploadedBy: att.uploadedBy
                      };
                    }
                    versionMap[sessionId].files.push(att);
                  });

                  const versions = Object.values(versionMap).sort((a, b) =>
                    new Date(b.uploadedAt) - new Date(a.uploadedAt)
                  );

                  return existingAttachments.length > 0 ? (
                    <div className="max-h-[400px] overflow-y-auto">
                      <Label className="text-lg font-semibold mb-3 block">
                        Existing Files - {versions.length} Version{versions.length !== 1 ? 's' : ''}
                      </Label>

                      {versions.length > 1 && (
                        <div className="mb-3">
                          <Select value={selectedFileVersion?.toString()} onValueChange={(v) => setSelectedFileVersion(parseInt(v))}>
                            <SelectTrigger className="h-12 border-2">
                              <SelectValue placeholder="Select version" />
                            </SelectTrigger>
                            <SelectContent>
                              {versions.map((version, idx) => (
                                <SelectItem key={idx} value={idx.toString()}>
                                  Version {versions.length - idx} {idx === 0 && '(Latest)'} - {new Date(version.uploadedAt).toLocaleDateString()}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      {selectedFileVersion !== null && versions[selectedFileVersion] && (
                        <div className="bg-blue-50 p-4 rounded-xl border-2 border-blue-200">
                          <div className="flex items-center justify-between mb-3">
                            <div>
                              <h4 className="font-semibold text-blue-900">
                                Version {versions.length - selectedFileVersion} {selectedFileVersion === 0 && '(Latest)'}
                              </h4>
                              <p className="text-xs text-blue-700">
                                {versions[selectedFileVersion].uploadedBy && `By ${versions[selectedFileVersion].uploadedBy}`}
                                {' • '}
                                {new Date(versions[selectedFileVersion].uploadedAt).toLocaleString()}
                              </p>
                            </div>
                            <span className="bg-blue-600 text-white px-3 py-1 rounded-full text-xs font-semibold">
                              {versions[selectedFileVersion].files.length} file{versions[selectedFileVersion].files.length !== 1 ? 's' : ''}
                            </span>
                          </div>

                          <div className="space-y-2">
                            {versions[selectedFileVersion].files.map((attachment, idx) => (
                              <div key={idx} className="flex items-center justify-between p-3 bg-white rounded-lg border">
                                <div className="flex items-center gap-2">
                                  <span className="text-blue-600">📎</span>
                                  <span className="text-sm font-medium">{attachment.fileName}</span>
                                </div>
                                <div className="flex gap-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => window.open(attachment.fileUrl, '_blank')}
                                  >
                                    View
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={() => {
                                      const a = document.createElement('a');
                                      a.href = attachment.fileUrl;
                                      a.download = attachment.fileName;
                                      a.click();
                                    }}
                                  >
                                    Download
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null;
                })()}
              </div>

              <div className="flex gap-4 pt-4 border-t mt-4 flex-shrink-0">
                <Button onClick={() => setShowClockInDialog(false)} variant="outline" className="flex-1 h-14 text-base">
                  {t('common.cancel')}
                </Button>
                <Button
                  onClick={handleStartWork}
                  disabled={clockInForm.taskIds.length === 0 || clockInForm.taskIds.length > 10}
                  className="flex-1 h-14 text-base bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {clockInForm.taskIds.length === 0 ? 'Select at least 1 task' : t('timeTracking.startWork')}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Create New Task Dialog */}
          <Dialog open={showCreateTaskDialog} onOpenChange={setShowCreateTaskDialog}>
            <DialogContent className="max-w-md sm:max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="text-2xl flex items-center gap-2">
                  <Plus className="w-6 h-6 text-blue-600" />
                  Create New Task
                </DialogTitle>
                <p className="text-gray-500 mt-2">Create a new task and start working on it immediately</p>
              </DialogHeader>

              <div className="space-y-4 py-4">
                {/* Work Stream Selection - REQUIRED */}
                <div>
                  <Label className="text-sm font-semibold mb-2 block">
                    Work Stream <span className="text-red-500">*</span>
                  </Label>
                  <select
                    value={newTaskForm.workStreamId}
                    onChange={(e) => setNewTaskForm({ ...newTaskForm, workStreamId: e.target.value })}
                    className="w-full px-3 py-2 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-blue-500 transition-colors bg-white"
                  >
                    <option value="">Select a work stream...</option>
                    {workStreams.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name} {ws.phase ? `(Phase ${ws.phase.toUpperCase()})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Week Selection - REQUIRED */}
                <div>
                  <Label className="text-sm font-semibold mb-2 block">
                    Week <span className="text-red-500">*</span>
                  </Label>
                  <select
                    value={newTaskForm.week}
                    onChange={(e) => setNewTaskForm({ ...newTaskForm, week: e.target.value })}
                    className="w-full px-3 py-2 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-blue-500 transition-colors bg-white"
                  >
                    <option value="">Select a week...</option>
                    {/* Generate week options matching Task V2 format */}
                    {(() => {
                      const weeks = [];
                      const today = new Date();

                      // Phase B starts December 1, 2025
                      const phaseStart = new Date(2025, 11, 1);

                      // Calculate current week number in Phase B
                      const msPerWeek = 7 * 24 * 60 * 60 * 1000;
                      const weeksSinceStart = Math.floor((today - phaseStart) / msPerWeek);
                      const currentWeekNum = Math.max(1, weeksSinceStart + 1);

                      // Show weeks around current (2 before, current, 3 after)
                      const startWeek = Math.max(1, currentWeekNum - 1);
                      const endWeek = Math.min(7, startWeek + 5); // Phase B has 7 weeks

                      for (let weekNum = startWeek; weekNum <= endWeek; weekNum++) {
                        const weekStart = new Date(phaseStart);
                        weekStart.setDate(phaseStart.getDate() + ((weekNum - 1) * 7));
                        const weekEnd = new Date(weekStart);
                        weekEnd.setDate(weekStart.getDate() + 6);

                        const weekLabel = `${weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
                        // Use same ID format as task-v2.html: week-{number}-{year}
                        const weekValue = `week-${weekNum}-2025`;
                        const isCurrent = weekNum === currentWeekNum;

                        weeks.push(
                          <option key={weekValue} value={weekValue}>
                            {isCurrent ? `📍 Week ${weekNum} - This Week (${weekLabel})` : `Week ${weekNum} (${weekLabel})`}
                          </option>
                        );
                      }
                      return weeks;
                    })()}
                  </select>
                </div>

                {/* Task Title */}
                <div>
                  <Label htmlFor="task-title" className="text-sm font-semibold mb-2 block">
                    Task Title <span className="text-red-500">*</span>
                  </Label>
                  <input
                    id="task-title"
                    type="text"
                    value={newTaskForm.title}
                    onChange={(e) => setNewTaskForm({ ...newTaskForm, title: e.target.value })}
                    placeholder="Enter task title..."
                    className="w-full px-3 py-2 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-blue-500 transition-colors"
                    maxLength={100}
                  />
                </div>

                {/* Task Description */}
                <div>
                  <Label htmlFor="task-description" className="text-sm font-semibold mb-2 block">
                    Description (Optional)
                  </Label>
                  <textarea
                    id="task-description"
                    value={newTaskForm.description}
                    onChange={(e) => setNewTaskForm({ ...newTaskForm, description: e.target.value })}
                    placeholder="Add task description..."
                    rows={3}
                    className="w-full px-3 py-2 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-blue-500 transition-colors resize-none"
                    maxLength={500}
                  />
                </div>

                {/* Priority */}
                <div>
                  <Label className="text-sm font-semibold mb-2 block">Priority</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {['low', 'medium', 'high'].map((priority) => (
                      <button
                        key={priority}
                        onClick={() => setNewTaskForm({ ...newTaskForm, priority })}
                        className={`px-4 py-2 rounded-lg border-2 font-medium text-sm transition-all ${newTaskForm.priority === priority
                            ? priority === 'low'
                              ? 'bg-green-50 border-green-500 text-green-700'
                              : priority === 'medium'
                                ? 'bg-yellow-50 border-yellow-500 text-yellow-700'
                                : 'bg-red-50 border-red-500 text-red-700'
                            : 'border-gray-200 text-gray-600 hover:border-gray-300'
                          }`}
                      >
                        {priority.charAt(0).toUpperCase() + priority.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Info Note */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">
                  <p className="flex items-start gap-2">
                    <span className="text-blue-600 mt-0.5">ℹ️</span>
                    <span>This task will be saved to the Tasks page under the selected work stream and week.</span>
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-4 border-t">
                <Button
                  onClick={() => {
                    setShowCreateTaskDialog(false);
                    setNewTaskForm({ title: '', description: '', priority: 'medium', workStreamId: '', week: '' });
                  }}
                  variant="outline"
                  className="flex-1"
                  disabled={isCreatingTask}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleCreateNewTask}
                  disabled={!newTaskForm.title.trim() || !newTaskForm.workStreamId || !newTaskForm.week || isCreatingTask}
                  className="flex-1 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
                >
                  {isCreatingTask ? (
                    <span className="flex items-center gap-2">
                      <span className="animate-spin">⏳</span>
                      Creating...
                    </span>
                  ) : (
                    'Create & Select'
                  )}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Resume from Break Dialog */}
          <Dialog open={showResumeDialog} onOpenChange={setShowResumeDialog}>
            <DialogContent className="max-w-lg border-0 shadow-2xl max-h-[90vh] flex flex-col">
              <DialogHeader className="pb-6 border-b flex-shrink-0">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-gradient-to-br from-blue-100 to-purple-100 rounded-2xl flex items-center justify-center">
                    <Play className="w-7 h-7 text-blue-600" />
                  </div>
                  <div>
                    <DialogTitle className="text-3xl">Resume Work</DialogTitle>
                    <p className="text-gray-500 mt-1">Are you continuing the same task?</p>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-6 pt-6 overflow-y-auto flex-1 px-1">
                {/* 🆕 Show Current Active Tasks */}
                <div>
                  <Label className="text-lg font-semibold mb-3 block">Current Active Tasks</Label>
                  {currentTaskTitles.length > 0 ? (
                    <div className="flex flex-wrap gap-2 p-3 bg-blue-50 rounded-lg border-2 border-blue-200">
                      {currentTaskTitles.map((title, index) => (
                        <div
                          key={index}
                          className="px-3 py-1 bg-blue-600 text-white rounded-full text-sm font-medium"
                        >
                          {title}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 bg-gray-50 rounded-lg border-2 border-gray-200">
                      <p className="text-gray-500">No tasks selected</p>
                    </div>
                  )}
                </div>

                {/* 🆕 Add More Tasks (Multi-Select) */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <Label className="text-lg font-semibold">Add More Tasks (Optional)</Label>
                    {clockInForm.taskIds.length > 0 && (
                      <span className="text-sm font-semibold text-blue-600">
                        Adding: {clockInForm.taskIds.length} task{clockInForm.taskIds.length !== 1 ? 's' : ''}
                      </span>
                    )}
                  </div>

                  {/* Selected Tasks Pills for Resume */}
                  {(clockInForm.taskIds.length > 0 || (clockInForm.selectedSubtasks || []).length > 0) && (
                    <div className="flex flex-wrap gap-2 mb-3 p-3 bg-green-50 rounded-lg border-2 border-green-200">
                      {clockInForm.taskIds.map((taskId, index) => {
                        const subtasksForTask = (clockInForm.selectedSubtasks || []).filter(s => s.parentTaskId === taskId);
                        return (
                          <div key={taskId} className="flex flex-col gap-1">
                            <div className="flex items-center gap-1 px-3 py-1 bg-green-600 text-white rounded-full text-sm font-medium">
                              <span>{clockInForm.taskTitles[index]}</span>
                              <button
                                onClick={() => {
                                  const newTaskIds = clockInForm.taskIds.filter(id => id !== taskId);
                                  const newTaskTitles = clockInForm.taskTitles.filter((_, i) => i !== index);
                                  const newSubtasks = (clockInForm.selectedSubtasks || []).filter(s => s.parentTaskId !== taskId);
                                  setClockInForm({
                                    ...clockInForm,
                                    taskIds: newTaskIds,
                                    taskTitles: newTaskTitles,
                                    selectedSubtasks: newSubtasks
                                  });
                                }}
                                className="ml-1 hover:bg-green-700 rounded-full p-0.5"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                            {subtasksForTask.length > 0 && (
                              <div className="flex flex-wrap gap-1 ml-2">
                                {subtasksForTask.map(subtask => (
                                  <div
                                    key={subtask.id}
                                    className="flex items-center gap-1 px-2 py-0.5 bg-purple-500 text-white rounded-full text-xs font-medium"
                                  >
                                    <span>↳ {subtask.text}</span>
                                    <button
                                      onClick={() => {
                                        setClockInForm({
                                          ...clockInForm,
                                          selectedSubtasks: (clockInForm.selectedSubtasks || []).filter(s => s.id !== subtask.id)
                                        });
                                      }}
                                      className="ml-0.5 hover:bg-purple-600 rounded-full p-0.5"
                                    >
                                      <X className="w-2 h-2" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      <button
                        onClick={() => setClockInForm({ ...clockInForm, taskIds: [], taskTitles: [], selectedSubtasks: [] })}
                        className="text-xs text-green-700 hover:text-green-900 font-semibold underline"
                      >
                        Clear All
                      </button>
                    </div>
                  )}

                  {/* Task List - Clean Phase B Only for Resume */}
                  <div className="border-2 border-gray-200 rounded-lg max-h-48 overflow-y-auto">
                    {/* Phase B Tasks Only - Same UI as Start Work */}
                    {(() => {
                      // Get Phase B work streams
                      const phaseBWorkStreamIds = new Set(
                        workStreams
                          .filter(ws => ws.phase === 'b')
                          .map(ws => String(ws.id))
                      );

                      // Filter tasks that belong to Phase B work streams and not currently active
                      const phaseBTasks = allTasks.filter(t => {
                        return phaseBWorkStreamIds.has(String(t.workStreamId)) && !currentTaskIds.includes(t.id);
                      });

                      // Group tasks by work stream
                      const tasksByStream = {};
                      phaseBTasks.forEach(t => {
                        const streamName = t.workStreamName || 'Other';
                        if (!tasksByStream[streamName]) tasksByStream[streamName] = [];
                        tasksByStream[streamName].push(t);
                      });

                      const sortedStreams = Object.entries(tasksByStream).sort((a, b) => a[0].localeCompare(b[0]));

                      const toggleExpand = (taskId, e) => {
                        e.stopPropagation();
                        const newExpanded = new Set(expandedTasks);
                        if (newExpanded.has(taskId)) {
                          newExpanded.delete(taskId);
                        } else {
                          newExpanded.add(taskId);
                        }
                        setExpandedTasks(newExpanded);
                      };

                      const TaskItem = ({ task }) => {
                        const isTaskSelected = clockInForm.taskIds.includes(task.id);
                        const subtasks = task.subtasks || [];
                        const hasSubtasks = subtasks.length > 0;
                        const isExpanded = expandedTasks.has(task.id);

                        const selectedSubtasksForTask = (clockInForm.selectedSubtasks || []).filter(s => s.parentTaskId === task.id);
                        const hasSelectedSubtasks = selectedSubtasksForTask.length > 0;

                        const handleTaskClick = (e) => {
                          e.stopPropagation();
                          if (isTaskSelected) {
                            const idx = clockInForm.taskIds.indexOf(task.id);
                            setClockInForm({
                              ...clockInForm,
                              taskIds: clockInForm.taskIds.filter(id => id !== task.id),
                              taskTitles: clockInForm.taskTitles.filter((_, i) => i !== idx),
                              selectedSubtasks: (clockInForm.selectedSubtasks || []).filter(s => s.parentTaskId !== task.id)
                            });
                          } else {
                            if (currentTaskIds.length + clockInForm.taskIds.length >= 10) {
                              toast({ title: '⚠️ Max 10 tasks', variant: 'destructive' });
                              return;
                            }
                            setClockInForm({
                              ...clockInForm,
                              taskIds: [...clockInForm.taskIds, task.id],
                              taskTitles: [...clockInForm.taskTitles, task.title]
                            });
                          }
                        };

                        const handleSubtaskClick = (subtask, subtaskIndex, e) => {
                          e.stopPropagation();
                          const subtaskWithPath = {
                            id: subtask.id,
                            path: String(subtaskIndex),
                            text: subtask.text || subtask.title,
                            parentTaskId: task.id,
                            parentTaskTitle: task.title
                          };
                          const isSubtaskSelected = (clockInForm.selectedSubtasks || []).some(s => s.id === subtask.id);

                          if (isSubtaskSelected) {
                            setClockInForm({
                              ...clockInForm,
                              selectedSubtasks: (clockInForm.selectedSubtasks || []).filter(s => s.id !== subtask.id)
                            });
                          } else {
                            let newTaskIds = [...clockInForm.taskIds];
                            let newTaskTitles = [...clockInForm.taskTitles];

                            if (!isTaskSelected) {
                              if (currentTaskIds.length + newTaskIds.length >= 10) {
                                toast({ title: '⚠️ Max 10 tasks', variant: 'destructive' });
                                return;
                              }
                              newTaskIds.push(task.id);
                              newTaskTitles.push(task.title);
                            }

                            setClockInForm({
                              ...clockInForm,
                              taskIds: newTaskIds,
                              taskTitles: newTaskTitles,
                              selectedSubtasks: [...(clockInForm.selectedSubtasks || []), subtaskWithPath]
                            });
                          }
                        };

                        return (
                          <div className="border-b border-gray-100">
                            <div className={`flex items-center gap-2 px-3 py-2 ${isTaskSelected ? 'bg-green-50 border-l-4 border-l-green-600' : 'hover:bg-gray-50'
                              }`}>
                              {hasSubtasks ? (
                                <button
                                  onClick={(e) => toggleExpand(task.id, e)}
                                  className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-purple-600 hover:bg-purple-100 rounded transition-colors flex-shrink-0"
                                >
                                  <span className={`text-xs transition-transform ${isExpanded ? 'rotate-90' : ''}`}>▶</span>
                                </button>
                              ) : (
                                <div className="w-5 h-5 flex-shrink-0" />
                              )}

                              <div
                                onClick={handleTaskClick}
                                className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 cursor-pointer ${isTaskSelected ? 'bg-green-600 border-green-600' : 'border-gray-300 hover:border-green-400'
                                  }`}
                              >
                                {isTaskSelected && <Check className="w-3 h-3 text-white" />}
                              </div>

                              <div
                                className="flex-1 min-w-0 cursor-pointer"
                                onClick={(e) => hasSubtasks ? toggleExpand(task.id, e) : handleTaskClick(e)}
                              >
                                <span className="text-sm font-medium text-gray-800 truncate block">{task.title}</span>
                              </div>

                              {hasSubtasks && (
                                <button
                                  onClick={(e) => toggleExpand(task.id, e)}
                                  className={`text-xs px-2 py-0.5 rounded transition-colors ${isExpanded
                                      ? 'bg-purple-600 text-white'
                                      : hasSelectedSubtasks
                                        ? 'bg-purple-200 text-purple-800'
                                        : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                                    }`}
                                >
                                  {hasSelectedSubtasks ? `${selectedSubtasksForTask.length}/` : ''}{subtasks.length} ▾
                                </button>
                              )}
                            </div>

                            {hasSubtasks && isExpanded && (
                              <div className="bg-gray-50 border-l-2 border-purple-300 ml-5">
                                {subtasks.map((subtask, subtaskIndex) => {
                                  const isSubtaskSelected = (clockInForm.selectedSubtasks || []).some(s => s.id === subtask.id);
                                  return (
                                    <div
                                      key={subtask.id}
                                      onClick={(e) => handleSubtaskClick(subtask, subtaskIndex, e)}
                                      className={`flex items-center gap-2 px-3 py-1.5 cursor-pointer border-b border-gray-100 last:border-b-0 ${isSubtaskSelected ? 'bg-purple-100' : 'hover:bg-purple-50'
                                        }`}
                                    >
                                      <span className="text-purple-400 text-xs w-4">↳</span>
                                      <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 ${isSubtaskSelected ? 'bg-purple-600 border-purple-600' : 'border-gray-300'
                                        }`}>
                                        {isSubtaskSelected && <Check className="w-3 h-3 text-white" />}
                                      </div>
                                      <span className={`flex-1 text-sm ${subtask.completed ? 'text-gray-400 line-through' : 'text-gray-700'
                                        }`}>
                                        {subtask.text || subtask.title}
                                      </span>
                                      {subtask.completed && (
                                        <span className="text-xs text-green-600">✓</span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      };

                      return (
                        <>
                          {sortedStreams.map(([streamName, streamTasks]) => (
                            <div key={`resume-${streamName}`}>
                              <div className="px-3 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-semibold border-b border-indigo-200 sticky top-0 z-[5]">
                                📁 {streamName} ({streamTasks.length})
                              </div>
                              {streamTasks.map(t => <TaskItem key={t.id} task={t} />)}
                            </div>
                          ))}

                          {phaseBTasks.length === 0 && (
                            <div className="p-4 text-center text-gray-500 text-sm">No additional tasks available</div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>

              <div className="flex gap-4 pt-4 border-t mt-4 flex-shrink-0">
                <Button onClick={() => setShowResumeDialog(false)} variant="outline" className="flex-1 h-14 text-base">
                  Cancel
                </Button>
                <Button onClick={() => {
                  handleResumeWork();
                  setShowResumeDialog(false);
                }} className="flex-1 h-14 text-base bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700">
                  Resume Work
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* 🆕 Manage Tasks Dialog - Premium Design */}
          <Dialog open={showManageTasksDialog} onOpenChange={setShowManageTasksDialog}>
            <DialogContent className="max-w-2xl border-0 shadow-2xl bg-gradient-to-br from-slate-50 to-blue-50">
              <DialogHeader className="pb-4 border-b border-slate-200">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg">
                    <CheckSquare className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <DialogTitle className="text-2xl font-bold bg-gradient-to-r from-slate-800 to-slate-600 bg-clip-text text-transparent">
                      Manage Tasks
                    </DialogTitle>
                    <p className="text-slate-500 text-sm">Add or remove tasks from your session</p>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-5 py-4 max-h-[70vh] overflow-y-auto">
                {/* Current Active Tasks - Premium Cards with Subtasks */}
                <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-semibold text-slate-700">Currently Working On</h3>
                    <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                      {activeTasks.length} task{activeTasks.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  {activeTasks.length > 0 ? (
                    <div className="space-y-3">
                      {activeTasks.map((task) => (
                        <div
                          key={task.id}
                          className="bg-gradient-to-r from-slate-50 to-slate-100/50 rounded-xl p-4 border border-slate-200"
                        >
                          {/* Task Header */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-500 rounded-lg flex items-center justify-center shadow-sm">
                                <Check className="w-4 h-4 text-white" />
                              </div>
                              <span className="font-semibold text-slate-800">{task.title}</span>
                              {(task.selectedSubtasks || []).length > 0 && (
                                <span className="text-xs px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full font-medium">
                                  {task.selectedSubtasks.length} subtask{task.selectedSubtasks.length !== 1 ? 's' : ''}
                                </span>
                              )}
                            </div>
                            <Button
                              onClick={async () => {
                                const updatedActiveTasks = activeTasks.filter(t => t.id !== task.id);
                                const updatedTaskIds = currentTaskIds.filter(id => id !== task.id);
                                const index = currentTaskIds.indexOf(task.id);
                                const updatedTaskTitles = index !== -1
                                  ? currentTaskTitles.filter((_, i) => i !== index)
                                  : currentTaskTitles;

                                setActiveTasks(updatedActiveTasks);
                                setCurrentTaskIds(updatedTaskIds);
                                setCurrentTaskTitles(updatedTaskTitles);

                                toast({
                                  title: 'Task Removed',
                                  description: `Removed "${task.title}" from session`
                                });

                                try {
                                  isSelfUpdateRef.current = true;
                                  lastLocalUpdateRef.current = Date.now();

                                  await userAPI.saveActiveWorkState(user.id, {
                                    dayStartTime: dayStartTime?.toISOString(),
                                    accumulatedTime,
                                    isWorking,
                                    isOnBreak,
                                    breakStartTime: breakStartTime?.toISOString(),
                                    currentSessionStart: currentSessionStart?.toISOString(),
                                    currentTaskIds: updatedTaskIds,
                                    currentTaskTitles: updatedTaskTitles,
                                    activeTasks: updatedActiveTasks,
                                    todaySessions: todaySessions.map(s => ({
                                      ...s,
                                      startTime: s.startTime.toISOString()
                                    })),
                                    startLocation,
                                    endLocation,
                                    locationTrail: [],
                                    timeIntervals: timeIntervals || [],
                                    lastUpdated: new Date().toISOString()
                                  });

                                  setTimeout(() => { isSelfUpdateRef.current = false; }, 500);
                                } catch (error) {
                                  console.error('Failed to save:', error);
                                  isSelfUpdateRef.current = false;
                                }
                              }}
                              size="sm"
                              variant="ghost"
                              className="text-red-500 hover:text-red-700 hover:bg-red-50"
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          </div>

                          {/* Subtasks List - Clean Design */}
                          {(task.selectedSubtasks || []).length > 0 && (
                            <div className="mt-3 pl-11 space-y-1.5">
                              {task.selectedSubtasks.map((subtask) => (
                                <div
                                  key={subtask.id}
                                  className="flex items-center gap-2 px-3 py-2 bg-white rounded-lg border border-purple-100"
                                >
                                  <div className="w-1.5 h-1.5 rounded-full bg-purple-400"></div>
                                  <span className="text-sm text-slate-700">{subtask.text}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-6 text-slate-500 text-sm">
                      No active tasks
                    </div>
                  )}
                </div>

                {/* Add New Tasks - Premium Design */}
                <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-semibold text-slate-700">Add More Tasks</h3>
                    {taskSelectionForm.taskIds.length > 0 && (
                      <span className="text-xs font-medium text-blue-700 bg-blue-100 px-2.5 py-1 rounded-full">
                        {taskSelectionForm.taskIds.length} selected
                      </span>
                    )}
                  </div>

                  {/* Selected Pills */}
                  {taskSelectionForm.taskIds.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                      {taskSelectionForm.taskIds.map((taskId, index) => {
                        const task = allTasks.find(t => t.id === taskId) || tasks.find(t => t.id === taskId);
                        return (
                          <div
                            key={taskId}
                            className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded-md text-xs font-medium"
                          >
                            <span>{task?.title || 'Unknown'}</span>
                            <button
                              onClick={() => {
                                setTaskSelectionForm({
                                  taskIds: taskSelectionForm.taskIds.filter(id => id !== taskId)
                                });
                              }}
                              className="hover:bg-blue-700 rounded p-0.5"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Task List - Clean Phase B Only */}
                  <div className="border border-gray-200 rounded-lg max-h-64 overflow-y-auto bg-white">
                    {/* Phase B Tasks Only - Same UI as Start Work */}
                    {(() => {
                      // Get Phase B work streams
                      const phaseBWorkStreamIds = new Set(
                        workStreams
                          .filter(ws => ws.phase === 'b')
                          .map(ws => String(ws.id))
                      );

                      // Filter tasks that belong to Phase B work streams and not already active
                      const phaseBTasks = allTasks.filter(t => {
                        return phaseBWorkStreamIds.has(String(t.workStreamId)) && !activeTasks.find(at => at.id === t.id);
                      });

                      // Group tasks by work stream
                      const tasksByStream = {};
                      phaseBTasks.forEach(t => {
                        const streamName = t.workStreamName || 'Other';
                        if (!tasksByStream[streamName]) tasksByStream[streamName] = [];
                        tasksByStream[streamName].push(t);
                      });

                      const sortedStreams = Object.entries(tasksByStream).sort((a, b) => a[0].localeCompare(b[0]));

                      const toggleExpand = (taskId, e) => {
                        e.stopPropagation();
                        const newExpanded = new Set(expandedTasks);
                        if (newExpanded.has(taskId)) {
                          newExpanded.delete(taskId);
                        } else {
                          newExpanded.add(taskId);
                        }
                        setExpandedTasks(newExpanded);
                      };

                      const TaskItem = ({ task }) => {
                        const isTaskSelected = taskSelectionForm.taskIds.includes(task.id);
                        const subtasks = task.subtasks || [];
                        const hasSubtasks = subtasks.length > 0;
                        const isExpanded = expandedTasks.has(task.id);

                        const handleTaskClick = (e) => {
                          e.stopPropagation();
                          if (isTaskSelected) {
                            setTaskSelectionForm({ taskIds: taskSelectionForm.taskIds.filter(id => id !== task.id) });
                          } else {
                            if (activeTasks.length + taskSelectionForm.taskIds.length >= 10) {
                              toast({ title: '⚠️ Max 10 tasks', variant: 'destructive' });
                              return;
                            }
                            setTaskSelectionForm({ taskIds: [...taskSelectionForm.taskIds, task.id] });
                          }
                        };

                        return (
                          <div className="border-b border-gray-100">
                            <div className={`flex items-center gap-2 px-3 py-2 ${isTaskSelected ? 'bg-blue-50 border-l-4 border-l-blue-600' : 'hover:bg-gray-50'
                              }`}>
                              {hasSubtasks ? (
                                <button
                                  onClick={(e) => toggleExpand(task.id, e)}
                                  className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-purple-600 hover:bg-purple-100 rounded transition-colors flex-shrink-0"
                                >
                                  <span className={`text-xs transition-transform ${isExpanded ? 'rotate-90' : ''}`}>▶</span>
                                </button>
                              ) : (
                                <div className="w-5 h-5 flex-shrink-0" />
                              )}

                              <div
                                onClick={handleTaskClick}
                                className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 cursor-pointer ${isTaskSelected ? 'bg-blue-600 border-blue-600' : 'border-gray-300 hover:border-blue-400'
                                  }`}
                              >
                                {isTaskSelected && <Check className="w-3 h-3 text-white" />}
                              </div>

                              <div
                                className="flex-1 min-w-0 cursor-pointer"
                                onClick={(e) => hasSubtasks ? toggleExpand(task.id, e) : handleTaskClick(e)}
                              >
                                <span className="text-sm font-medium text-gray-800 truncate block">{task.title}</span>
                              </div>

                              {hasSubtasks && (
                                <button
                                  onClick={(e) => toggleExpand(task.id, e)}
                                  className={`text-xs px-2 py-0.5 rounded transition-colors ${isExpanded
                                      ? 'bg-purple-600 text-white'
                                      : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                                    }`}
                                >
                                  {subtasks.length} ▾
                                </button>
                              )}
                            </div>

                            {hasSubtasks && isExpanded && (
                              <div className="bg-gray-50 border-l-2 border-purple-300 ml-5">
                                {subtasks.map((subtask, subtaskIndex) => (
                                  <div
                                    key={subtask.id}
                                    className="flex items-center gap-2 px-3 py-1.5 border-b border-gray-100 last:border-b-0 text-gray-600"
                                  >
                                    <span className="text-purple-400 text-xs w-4">↳</span>
                                    <span className={`flex-1 text-sm ${subtask.completed ? 'text-gray-400 line-through' : 'text-gray-700'
                                      }`}>
                                      {subtask.text || subtask.title}
                                    </span>
                                    {subtask.completed && (
                                      <span className="text-xs text-green-600">✓</span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      };

                      return (
                        <>
                          {sortedStreams.map(([streamName, streamTasks]) => (
                            <div key={`manage-${streamName}`}>
                              <div className="px-3 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-semibold border-b border-indigo-200 sticky top-0 z-[5]">
                                📁 {streamName} ({streamTasks.length})
                              </div>
                              {streamTasks.map(t => <TaskItem key={t.id} task={t} />)}
                            </div>
                          ))}

                          {phaseBTasks.length === 0 && (
                            <div className="p-4 text-center text-gray-500 text-sm">No tasks available to add</div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Buttons */}
                <div className="flex gap-3 pt-5 border-t border-gray-200">
                  <Button
                    onClick={() => {
                      setShowManageTasksDialog(false);
                      setTaskSelectionForm({ taskIds: [] });
                    }}
                    variant="outline"
                    className="flex-1 h-11 text-sm font-medium"
                  >
                    Close
                  </Button>
                  {taskSelectionForm.taskIds.length > 0 && (
                    <Button
                      onClick={async () => {
                        // Add selected tasks to active tasks
                        const newTasks = taskSelectionForm.taskIds.map(id => {
                          const task = allTasks.find(t => t.id === id) || tasks.find(t => t.id === id);
                          return {
                            id,
                            title: task?.title || 'Unknown',
                            status: 'active'
                          };
                        });

                        // Calculate updated values
                        const updatedActiveTasks = [...activeTasks, ...newTasks];
                        const updatedTaskIds = [...currentTaskIds, ...taskSelectionForm.taskIds];
                        const updatedTaskTitles = [
                          ...currentTaskTitles,
                          ...newTasks.map(t => t.title)
                        ];

                        // Update local state
                        setActiveTasks(updatedActiveTasks);
                        setCurrentTaskIds(updatedTaskIds);
                        setCurrentTaskTitles(updatedTaskTitles);

                        toast({
                          title: '✅ Tasks Added',
                          description: `Added ${newTasks.length} task${newTasks.length !== 1 ? 's' : ''} to your work session`
                        });

                        setTaskSelectionForm({ taskIds: [] });
                        setShowManageTasksDialog(false);

                        // Save to Firebase with updated values
                        try {
                          isSelfUpdateRef.current = true;
                          lastLocalUpdateRef.current = Date.now();

                          await userAPI.saveActiveWorkState(user.id, {
                            dayStartTime: dayStartTime?.toISOString(),
                            accumulatedTime,
                            isWorking,
                            isOnBreak,
                            breakStartTime: breakStartTime?.toISOString(),
                            currentSessionStart: currentSessionStart?.toISOString(),
                            currentTaskIds: updatedTaskIds,
                            currentTaskTitles: updatedTaskTitles,
                            activeTasks: updatedActiveTasks,
                            todaySessions: todaySessions.map(s => ({
                              ...s,
                              startTime: s.startTime.toISOString()
                            })),
                            startLocation,
                            endLocation,
                            locationTrail: [],
                            timeIntervals: timeIntervals || [],
                            lastUpdated: new Date().toISOString()
                          });


                          setTimeout(() => {
                            isSelfUpdateRef.current = false;
                          }, 500);
                        } catch (error) {
                          console.error('❌ Failed to save new tasks to Firebase:', error);
                          isSelfUpdateRef.current = false;
                          toast({
                            title: "Error",
                            description: "Failed to save tasks. Please try again.",
                            variant: "destructive"
                          });
                        }
                      }}
                      className="flex-[2] h-11 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add {taskSelectionForm.taskIds.length} Task{taskSelectionForm.taskIds.length !== 1 ? 's' : ''}
                    </Button>
                  )}
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {/* Task Files Dialog */}
          <Dialog open={showTaskFilesDialog} onOpenChange={(open) => {
            setShowTaskFilesDialog(open);
            if (!open) {
              setUploadTarget('parent'); // Reset to parent when closing
              setTaskFiles([]);
            }
          }}>
            <DialogContent className="max-w-2xl border border-gray-200 shadow-xl bg-white max-h-[80vh] flex flex-col">
              <DialogHeader className="pb-4 border-b border-gray-200 flex-shrink-0">
                <DialogTitle className="text-xl font-bold text-gray-900">
                  Upload Files - {selectedTaskForFiles?.title}
                </DialogTitle>
                <p className="text-sm text-gray-500">Upload files to this task or specific subtasks</p>
              </DialogHeader>

              <div className="overflow-y-auto flex-1 space-y-4 py-4">
                {/* Upload Target Selection - Show if task has subtasks */}
                {(selectedTaskForFiles?.selectedSubtasks || []).length > 0 && (
                  <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
                    <Label className="text-sm font-semibold mb-3 block">Where to upload?</Label>
                    <div className="space-y-2">
                      {/* Parent Task Option */}
                      <div
                        onClick={() => setUploadTarget('parent')}
                        className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer border-2 transition-colors ${uploadTarget === 'parent'
                            ? 'bg-blue-100 border-blue-500'
                            : 'bg-white border-gray-200 hover:border-blue-300'
                          }`}
                      >
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${uploadTarget === 'parent' ? 'border-blue-600 bg-blue-600' : 'border-gray-400'
                          }`}>
                          {uploadTarget === 'parent' && <Check className="w-2.5 h-2.5 text-white" />}
                        </div>
                        <div>
                          <span className="text-sm font-medium text-gray-800">📁 {selectedTaskForFiles?.title}</span>
                          <span className="text-xs text-gray-500 ml-2">(Parent Task)</span>
                        </div>
                      </div>

                      {/* Subtask Options */}
                      {(selectedTaskForFiles?.selectedSubtasks || []).map(subtask => (
                        <div
                          key={subtask.id}
                          onClick={() => setUploadTarget(subtask.id)}
                          className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer border-2 transition-colors ${uploadTarget === subtask.id
                              ? 'bg-purple-100 border-purple-500'
                              : 'bg-white border-gray-200 hover:border-purple-300'
                            }`}
                        >
                          <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${uploadTarget === subtask.id ? 'border-purple-600 bg-purple-600' : 'border-gray-400'
                            }`}>
                            {uploadTarget === subtask.id && <Check className="w-2.5 h-2.5 text-white" />}
                          </div>
                          <div>
                            <span className="text-purple-500 mr-1">↳</span>
                            <span className="text-sm font-medium text-gray-800">{subtask.text}</span>
                            <span className="text-xs text-purple-600 ml-2">(Subtask)</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* File Upload Section */}
                <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                  <Label className="text-sm font-semibold mb-2 block">Select Files to Upload</Label>
                  <Input
                    type="file"
                    multiple
                    onChange={(e) => {
                      const newFiles = Array.from(e.target.files);
                      setTaskFiles([...taskFiles, ...newFiles]);
                    }}
                    className="cursor-pointer"
                  />
                  {taskFiles.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {taskFiles.map((file, index) => (
                        <div key={index} className="flex items-center justify-between text-xs bg-white p-2 rounded">
                          <span className="truncate flex-1">{file.name}</span>
                          <button
                            onClick={() => setTaskFiles(taskFiles.filter((_, i) => i !== index))}
                            className="ml-2 text-red-600 hover:text-red-800"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Show upload target indicator */}
                {taskFiles.length > 0 && (
                  <div className={`p-3 rounded-lg text-sm ${uploadTarget === 'parent' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
                    }`}>
                    📤 Files will be uploaded to: <strong>
                      {uploadTarget === 'parent'
                        ? selectedTaskForFiles?.title
                        : (selectedTaskForFiles?.selectedSubtasks || []).find(s => s.id === uploadTarget)?.text || 'Selected subtask'}
                    </strong>
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-4 border-t flex-shrink-0">
                <Button
                  onClick={() => {
                    setShowTaskFilesDialog(false);
                    setTaskFiles([]);
                    setUploadTarget('parent');
                  }}
                  variant="outline"
                  className="flex-1"
                >
                  Close
                </Button>
                {taskFiles.length > 0 && (
                  <Button
                    onClick={async () => {
                      if (uploadingTaskFiles) return;

                      try {
                        setUploadingTaskFiles(true);
                        const taskId = selectedTaskForFiles?.id;

                        toast({
                          title: 'Uploading...',
                          description: `Uploading ${taskFiles.length} file(s)...`
                        });

                        // Upload each file
                        const uploadedFiles = [];
                        for (const file of taskFiles) {
                          const uploadResult = await taskAPI.uploadFile(file);
                          uploadedFiles.push({
                            fileUrl: uploadResult.fileUrl,
                            fileName: file.name,
                            uploadedBy: user.name,
                            uploadedAt: new Date().toISOString()
                          });
                        }

                        // Determine where to save based on uploadTarget
                        if (taskId && taskId.startsWith('taskv2_')) {
                          const parts = taskId.split('_');
                          const wsId = parts[1];
                          const originalTaskId = parts.slice(2).join('_');
                          const docId = `task_${wsId}_${originalTaskId}`;

                          const taskDoc = await getDocs(collection(db, 'taskv2_tasks'));
                          let found = false;

                          for (const docSnapshot of taskDoc.docs) {
                            if (docSnapshot.id === docId) {
                              const taskData = docSnapshot.data();

                              if (uploadTarget === 'parent') {
                                // Upload to parent task
                                const existingAttachments = taskData.attachments || [];
                                const newAttachments = [...existingAttachments, ...uploadedFiles];

                                await setDoc(doc(db, 'taskv2_tasks', docId), {
                                  ...taskData,
                                  attachments: newAttachments,
                                  updatedAt: new Date().toISOString()
                                });
                                console.log(`✅ Added ${uploadedFiles.length} files to parent task ${docId}`);
                              } else {
                                // Upload to specific subtask
                                const subtaskInfo = (selectedTaskForFiles?.selectedSubtasks || []).find(s => s.id === uploadTarget);
                                if (subtaskInfo) {
                                  const subtaskPath = parseInt(subtaskInfo.path);
                                  const subtasks = taskData.subtasks || [];

                                  if (subtasks[subtaskPath]) {
                                    // Add attachments to subtask
                                    const existingSubtaskAttachments = subtasks[subtaskPath].attachments || [];
                                    subtasks[subtaskPath].attachments = [...existingSubtaskAttachments, ...uploadedFiles];

                                    await setDoc(doc(db, 'taskv2_tasks', docId), {
                                      ...taskData,
                                      subtasks: subtasks,
                                      updatedAt: new Date().toISOString()
                                    });
                                    console.log(`✅ Added ${uploadedFiles.length} files to subtask "${subtaskInfo.text}"`);
                                  }
                                }
                              }
                              found = true;
                              break;
                            }
                          }

                          if (!found) {
                            console.error(`Task not found: ${docId}`);
                            toast({
                              title: 'Error',
                              description: 'Task not found. Please refresh and try again.',
                              variant: 'destructive'
                            });
                            return;
                          }
                        }

                        toast({
                          title: 'Files Uploaded',
                          description: `${taskFiles.length} file(s) uploaded to ${uploadTarget === 'parent' ? 'parent task' : 'subtask'}`
                        });

                        setTaskFiles([]);
                        setUploadTarget('parent');
                        setShowTaskFilesDialog(false);
                      } catch (error) {
                        console.error('Upload error:', error);
                        toast({
                          title: 'Upload Failed',
                          description: error.message || 'Failed to upload files',
                          variant: 'destructive'
                        });
                      } finally {
                        setUploadingTaskFiles(false);
                      }
                    }}
                    disabled={uploadingTaskFiles}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {uploadingTaskFiles ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Uploading...
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 mr-2" />
                        Upload {taskFiles.length} File{taskFiles.length !== 1 ? 's' : ''}
                      </>
                    )}
                  </Button>
                )}
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={showDoneDialog} onOpenChange={(open) => {
            if (!open) {
              // Clear all files when dialog is closed
              setDoneForm({ summary: '', file: null, generalWorkFiles: [], taskAttachments: {}, links: [] });
              setNewDoneLinkUrl('');
              setNewDoneLinkLabel('');
            }
            setShowDoneDialog(open);
          }}>
            <DialogContent className="max-w-3xl border-0 shadow-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader className="pb-6 border-b">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-gradient-to-br from-green-100 to-emerald-100 rounded-2xl flex items-center justify-center">
                    <CheckCircle2 className="w-7 h-7 text-green-600" />
                  </div>
                  <div>
                    <DialogTitle className="text-3xl">Complete Your Day</DialogTitle>
                    <p className="text-gray-500 mt-1">Great work today! Add files for tasks worked on.</p>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-6 pt-6">
                <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-2xl p-6 border-2 border-green-100">
                  <h4 className="text-lg font-bold text-gray-900 mb-4">Today's Summary</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="text-center bg-white rounded-xl p-4">
                      <p className="text-3xl font-bold text-green-600">{formatDuration(totalElapsed)}</p>
                      <p className="text-sm text-gray-500 mt-1">Total Time</p>
                    </div>
                    <div className="text-center bg-white rounded-xl p-4">
                      <p className="text-3xl font-bold text-purple-600">{timeIntervals.length}</p>
                      <p className="text-sm text-gray-500 mt-1">Laps Completed</p>
                    </div>
                  </div>
                </div>

                <div>
                  <Label className="text-lg font-semibold mb-3 block">Daily Summary *</Label>
                  <Textarea
                    value={doneForm.summary}
                    onChange={(e) => setDoneForm({ ...doneForm, summary: e.target.value })}
                    placeholder="What did you accomplish today?"
                    rows={4}
                    className="resize-none text-base border-2"
                  />
                </div>

                <div>
                  <Label className="text-lg font-semibold mb-3 block">Reference Links (Optional)</Label>
                  <div className="space-y-2">
                    {/* Display existing links */}
                    {doneForm.links && doneForm.links.length > 0 && (
                      <div className="space-y-1">
                        {doneForm.links.map((link, idx) => (
                          <div key={idx} className="flex items-center gap-2 p-2 bg-gray-50 rounded border">
                            <a href={link.url} target="_blank" rel="noopener noreferrer" className="flex-1 text-sm text-blue-600 hover:underline truncate">
                              {link.label || link.url}
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                const updatedLinks = doneForm.links.filter((_, i) => i !== idx);
                                setDoneForm({ ...doneForm, links: updatedLinks });
                              }}
                              className="text-red-500 hover:text-red-700"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Add new link */}
                    <div className="flex gap-2">
                      <Input
                        type="text"
                        value={newDoneLinkLabel}
                        onChange={(e) => setNewDoneLinkLabel(e.target.value)}
                        placeholder="Label (e.g., GitHub PR)"
                        className="w-1/3"
                      />
                      <Input
                        type="url"
                        value={newDoneLinkUrl}
                        onChange={(e) => setNewDoneLinkUrl(e.target.value)}
                        placeholder="https://example.com"
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        onClick={() => {
                          if (newDoneLinkUrl.trim()) {
                            setDoneForm({
                              ...doneForm,
                              links: [...(doneForm.links || []), { url: newDoneLinkUrl, label: newDoneLinkLabel }]
                            });
                            setNewDoneLinkUrl('');
                            setNewDoneLinkLabel('');
                          }
                        }}
                        size="sm"
                        variant="outline"
                      >
                        <Plus className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">Add links to related work (Figma, docs, GitHub, etc.)</p>
                </div>

                {/* All Tasks Worked On Today - Including current work session AND completed laps */}
                {(() => {
                  // Extract ALL unique tasks from ALL intervals (including the one just finalized)
                  const uniqueTasksFromLaps = [];
                  const taskIds = new Set();
                  let hasGeneralWork = false;

                  // 🚨 CRITICAL FIX: Use currentTimeIntervalsForDialog which includes the just-finalized current task
                  // Don't check isWorking because it's already set to false before dialog opens
                  const intervalsToCheck = currentTimeIntervalsForDialog.length > 0 ? currentTimeIntervalsForDialog : timeIntervals;


                  // Process ALL intervals (both completed laps AND the just-finalized current task)
                  if (intervalsToCheck && intervalsToCheck.length > 0) {
                    intervalsToCheck.forEach(interval => {
                      // 🚨 FIX: Handle both old (singular) and new (plural/array) format
                      const intervalTaskIds = interval.taskIds || (interval.taskId ? [interval.taskId] : []);
                      const intervalTaskTitles = interval.taskTitles || (interval.taskTitle ? [interval.taskTitle] : []);


                      // Check for general work or empty tasks
                      if (!intervalTaskIds || intervalTaskIds.length === 0 ||
                        intervalTaskIds[0] === 'general' || intervalTaskIds[0] === '') {
                        hasGeneralWork = true;
                      } else {
                        // Process each task in this interval (multi-task support)
                        intervalTaskIds.forEach((taskId, index) => {
                          if (taskId && taskId !== 'general' && taskId !== '' && !taskIds.has(taskId)) {
                            // Real task - add it
                            taskIds.add(taskId);
                            const taskTitle = intervalTaskTitles[index] || 'Unknown Task';
                            const taskInfo = allTasks.find(t => t.id === taskId) ||
                              tasks.find(t => t.id === taskId) ||
                              tasksWorkedOnToday.find(t => t.id === taskId);
                            if (taskInfo) {
                              uniqueTasksFromLaps.push({
                                ...taskInfo,
                                taskId: taskId,
                                taskTitle: taskTitle || taskInfo.title
                              });
                            } else {
                              // Fallback if task not found in arrays
                              uniqueTasksFromLaps.push({
                                id: taskId,
                                title: taskTitle,
                                description: '',
                                status: 'in-progress'
                              });
                            }
                          }
                        });
                      }
                    });
                  } else {
                  }


                  return (
                    <div>
                      <Label className="text-lg font-semibold mb-3 block">
                        Task Files <span className="text-red-500">*</span>
                        <span className="text-sm font-normal text-gray-500 ml-2">(Upload required for each task, max 5 files per task)</span>
                      </Label>
                      <p className="text-sm text-amber-600 mb-3">⚠️ You must upload files for EACH task you worked on today</p>

                      {/* All specific tasks - using consistent style */}
                      {uniqueTasksFromLaps.length > 0 ? (
                        <div className="space-y-4">
                          {uniqueTasksFromLaps.map((task) => {
                            const hasFiles = doneForm.taskAttachments[task.id] && doneForm.taskAttachments[task.id].length > 0;
                            return (
                              <div key={task.id} className={`border-2 rounded-xl p-4 ${hasFiles ? 'bg-green-50 border-green-300' : 'bg-red-50 border-red-300'}`}>
                                <div className="flex items-center justify-between mb-3">
                                  <div className="flex-1">
                                    <h5 className="font-semibold text-gray-900">{task.title}</h5>
                                    <p className="text-sm text-gray-500">{task.description}</p>
                                    {!hasFiles && <p className="text-sm text-red-600 mt-1">❌ Files required for this task</p>}
                                    {hasFiles && <p className="text-sm text-green-600 mt-1">✓ Files uploaded</p>}
                                  </div>
                                  <Button
                                    variant={task.status === 'completed' ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={async () => {
                                      try {
                                        await taskAPI.update(task.id, { status: 'completed' });
                                        toast({
                                          title: 'Task Completed!',
                                          description: `${task.title} marked as done`
                                        });
                                      } catch (error) {
                                        toast({
                                          title: 'Error',
                                          description: 'Failed to update task status',
                                          variant: 'destructive'
                                        });
                                      }
                                    }}
                                    className="ml-4"
                                  >
                                    {task.status === 'completed' ? '✓ Completed' : 'Mark as Done'}
                                  </Button>
                                </div>

                                {/* File upload for this task - REQUIRED */}
                                <div className="mt-3">
                                  <Label htmlFor={`task-file-upload-${task.id}`} className="text-sm font-semibold mb-2 block">
                                    Upload Files <span className="text-red-500">*</span>
                                  </Label>
                                  <input
                                    id={`task-file-upload-${task.id}`}
                                    name={`task-file-upload-${task.id}`}
                                    type="file"
                                    multiple
                                    accept="*/*"
                                    onChange={(e) => {
                                      const newFiles = Array.from(e.target.files).slice(0, 5);
                                      // 🚨 CRITICAL FIX: APPEND new files, don't replace existing ones
                                      setDoneForm(prev => ({
                                        ...prev,
                                        taskAttachments: {
                                          ...prev.taskAttachments,
                                          [task.id]: [
                                            ...(prev.taskAttachments[task.id] || []),
                                            ...newFiles
                                          ]
                                        }
                                      }));
                                      // Clear the input so user can add the same file again if needed
                                      e.target.value = '';
                                    }}
                                    className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                                  />
                                  {doneForm.taskAttachments[task.id] && doneForm.taskAttachments[task.id].length > 0 && (
                                    <div className="mt-2 space-y-1">
                                      {doneForm.taskAttachments[task.id].map((file, idx) => (
                                        <div key={idx} className={`text-sm text-gray-600 flex items-center gap-2 justify-between px-3 py-2 rounded-lg border ${file.alreadyUploaded ? 'bg-green-50 border-green-200' : 'bg-white'}`}>
                                          <div className="flex items-center gap-2 flex-1">
                                            <span className={`w-2 h-2 rounded-full ${file.alreadyUploaded ? 'bg-green-500' : 'bg-blue-500'}`}></span>
                                            <span className="flex-1">{file.name}</span>
                                            {file.alreadyUploaded && (
                                              <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
                                                ✓ Uploaded
                                              </span>
                                            )}
                                          </div>
                                          <button
                                            onClick={() => {
                                              setDoneForm(prev => ({
                                                ...prev,
                                                taskAttachments: {
                                                  ...prev.taskAttachments,
                                                  [task.id]: prev.taskAttachments[task.id].filter((_, i) => i !== idx)
                                                }
                                              }));
                                              toast({
                                                title: 'File Removed',
                                                description: `${file.name} removed from upload list`
                                              });
                                            }}
                                            className="text-red-500 hover:text-red-700 hover:bg-red-50 rounded p-1"
                                          >
                                            <X className="w-4 h-4" />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : hasGeneralWork ? (
                        // If only general work, show one upload section using task style
                        <div className="space-y-4">
                          <div className={`border-2 rounded-xl p-4 ${doneForm.generalWorkFiles.length > 0 ? 'bg-green-50 border-green-300' : 'bg-red-50 border-red-300'}`}>
                            <div className="flex items-center justify-between mb-3">
                              <div className="flex-1">
                                <h5 className="font-semibold text-gray-900">Work Session Files</h5>
                                <p className="text-sm text-gray-500">Upload files for today's work</p>
                                {doneForm.generalWorkFiles.length === 0 && (
                                  <p className="text-sm text-red-600 mt-1">❌ Files required for this session</p>
                                )}
                                {doneForm.generalWorkFiles.length > 0 && (
                                  <p className="text-sm text-green-600 mt-1">✓ Files uploaded</p>
                                )}
                              </div>
                            </div>

                            {/* File upload for session */}
                            <div className="mt-3">
                              <Label htmlFor="general-work-files" className="text-sm font-semibold mb-2 block">
                                Upload Files <span className="text-red-500">*</span>
                              </Label>
                              <input
                                id="general-work-files"
                                name="general-work-files"
                                type="file"
                                multiple
                                accept="*/*"
                                onChange={(e) => {
                                  const files = Array.from(e.target.files).slice(0, 5);
                                  setDoneForm(prev => ({ ...prev, generalWorkFiles: files }));
                                }}
                                className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                              />
                              {doneForm.generalWorkFiles.length > 0 && (
                                <div className="mt-2 space-y-1">
                                  {doneForm.generalWorkFiles.map((file, idx) => (
                                    <div key={idx} className="text-sm text-gray-600 flex items-center gap-2 justify-between bg-white px-3 py-2 rounded-lg border">
                                      <div className="flex items-center gap-2">
                                        <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                                        {file.name}
                                      </div>
                                      <button
                                        onClick={() => {
                                          setDoneForm(prev => ({
                                            ...prev,
                                            generalWorkFiles: prev.generalWorkFiles.filter((_, i) => i !== idx)
                                          }));
                                          toast({
                                            title: 'File Removed',
                                            description: `${file.name} removed from upload list`
                                          });
                                        }}
                                        className="text-red-500 hover:text-red-700 hover:bg-red-50 rounded p-1"
                                      >
                                        <X className="w-4 h-4" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })()}

                <div className="flex gap-4 pt-4">
                  <Button onClick={() => {
                    // Clear all files when canceling
                    setDoneForm({ summary: '', file: null, generalWorkFiles: [], taskAttachments: {}, links: [] });
                    setNewDoneLinkUrl('');
                    setNewDoneLinkLabel('');
                    setShowDoneDialog(false);
                  }} variant="outline" className="flex-1 h-14 text-base">
                    Cancel
                  </Button>
                  <Button
                    onClick={handleDoneForDay}
                    disabled={isSavingDayEnd || (() => {
                      // 🚨 VALIDATION: Must have description AND all tasks must have files

                      // 1. Check if description is provided
                      const hasDescription = doneForm.summary && doneForm.summary.trim().length > 0;
                      if (!hasDescription) {
                        return true; // Disable if no description
                      }

                      // 2. Get all tasks from intervals (same logic as rendering above)
                      const uniqueTaskIds = new Set();
                      let hasGeneralWork = false;

                      const intervalsToCheck = currentTimeIntervalsForDialog.length > 0 ? currentTimeIntervalsForDialog : timeIntervals;

                      if (intervalsToCheck && intervalsToCheck.length > 0) {
                        intervalsToCheck.forEach(interval => {
                          const intervalTaskIds = interval.taskIds || (interval.taskId ? [interval.taskId] : []);

                          if (!intervalTaskIds || intervalTaskIds.length === 0 ||
                            intervalTaskIds[0] === 'general' || intervalTaskIds[0] === '') {
                            hasGeneralWork = true;
                          } else {
                            intervalTaskIds.forEach((taskId) => {
                              if (taskId && taskId !== 'general' && taskId !== '') {
                                uniqueTaskIds.add(taskId);
                              }
                            });
                          }
                        });
                      }

                      // 3. Check if ALL tasks have files uploaded

                      if (uniqueTaskIds.size > 0) {
                        // If there are specific tasks, ALL must have files
                        for (const taskId of uniqueTaskIds) {
                          const hasFiles = doneForm.taskAttachments[taskId] && doneForm.taskAttachments[taskId].length > 0;
                          if (!hasFiles) {
                            return true; // Disable if any task is missing files
                          }
                        }
                      } else if (hasGeneralWork) {
                        // If only general work, require general work files
                        if (!doneForm.generalWorkFiles || doneForm.generalWorkFiles.length === 0) {
                          return true; // Disable if general work has no files
                        }
                      }

                      // All validations passed - enable button
                      return false;
                    })()}
                    className="flex-1 h-14 text-base bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSavingDayEnd ? 'Saving...' : 'Complete Day'}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {/* Weekly Calendar Dialog */}
          {/* TODAY DIALOG - Completely New Design */}
          <Dialog open={showTodayDialog} onOpenChange={setShowTodayDialog}>
            <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto bg-gradient-to-br from-slate-50 to-blue-50">
              <DialogHeader>
                {(() => {
                  // Format today's date in local timezone
                  const now = new Date();
                  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                  const todaySessions = allSessions.filter(s => s.date === today);
                  const completedHours = todaySessions.reduce((sum, s) => sum + (s.duration || 0), 0);
                  const liveHours = getCurrentElapsedTime() / 3600;
                  const totalHours = completedHours + liveHours;

                  return (
                    <div className="flex items-start justify-between mb-6">
                      <div>
                        <DialogTitle className="text-3xl font-bold text-slate-800 mb-2">Today's Activity</DialogTitle>
                        <p className="text-slate-600">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
                      </div>
                      <div className="bg-white rounded-2xl px-6 py-4 shadow-md border border-blue-100">
                        <div className="text-center">
                          <p className="text-sm text-slate-500 mb-1">Total Today</p>
                          <p className="text-3xl font-bold text-blue-600">{formatDurationExact(totalHours * 3600)}</p>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </DialogHeader>

              {(() => {
                // Format today's date in local timezone
                const now = new Date();
                const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                const todaySessions = allSessions.filter(s => s.date === today);
                const completedHours = todaySessions.reduce((sum, s) => sum + (s.duration || 0), 0);

                return (
                  <div className="space-y-6">
                    {/* Live Status Card */}
                    {(isWorking || isOnBreak) && (
                      <div className="relative overflow-hidden bg-gradient-to-r from-emerald-500 to-teal-500 rounded-2xl p-6 text-white shadow-xl">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16"></div>
                        <div className="relative">
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-3 h-3 bg-white rounded-full animate-pulse"></div>
                            <span className="font-semibold text-lg">
                              {isWorking ? 'Currently Working' : 'On Break'}
                            </span>
                          </div>
                          <p className="text-emerald-100 mb-4">
                            {currentTaskTitles.length > 0 ? currentTaskTitles.join(', ') : 'General Work'}
                          </p>
                          <div className="text-5xl font-bold">{formatDurationExact(getCurrentElapsedTime())}</div>
                        </div>
                      </div>
                    )}

                    {/* Stats Grid */}
                    <div className="grid grid-cols-3 gap-4">
                      <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
                        <div className="text-slate-500 text-sm mb-2">Sessions</div>
                        <div className="text-3xl font-bold text-slate-800">{todaySessions.length}</div>
                      </div>
                      <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
                        <div className="text-slate-500 text-sm mb-2">Completed</div>
                        <div className="text-3xl font-bold text-blue-600">{completedHours.toFixed(1)}h</div>
                      </div>
                      <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
                        <div className="text-slate-500 text-sm mb-2">In Progress</div>
                        <div className="text-3xl font-bold text-emerald-600">
                          {isWorking || isOnBreak ? (getCurrentElapsedTime() / 3600).toFixed(1) + 'h' : '0h'}
                        </div>
                      </div>
                    </div>

                    {/* Sessions Timeline */}
                    <div className="bg-white rounded-xl p-6 shadow-sm border border-slate-100">
                      <h3 className="text-lg font-semibold text-slate-800 mb-4">Completed Sessions</h3>
                      {todaySessions.length > 0 ? (
                        <div className="space-y-3">
                          {todaySessions.map((session, idx) => (
                            <div
                              key={session.id}
                              onClick={() => handleViewSession(session)}
                              className="group flex items-center gap-4 p-4 rounded-lg hover:bg-slate-50 cursor-pointer transition-all border border-transparent hover:border-blue-200"
                            >
                              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center font-semibold text-blue-600">
                                {idx + 1}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-slate-800 truncate">{session.taskTitle}</p>
                                <div className="flex items-center gap-2">
                                  <p className="text-sm text-slate-500">
                                    {(() => {
                                      const times = formatTimeWithTimezone(session);
                                      return `${times.clockIn} - ${times.clockOut}`;
                                    })()}
                                  </p>
                                  {session.timezoneDisplay && (
                                    <span className="text-xs px-2 py-0.5 bg-blue-50 text-blue-600 rounded-full whitespace-nowrap">
                                      🌍 {session.timezoneDisplay}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-xl font-bold text-slate-800">{formatDuration(session.duration * 3600)}</div>
                                <div className="text-xs text-slate-400">{session.duration.toFixed(1)}h</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-12">
                          <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Clock className="w-10 h-10 text-slate-400" />
                          </div>
                          <p className="text-slate-500">No completed sessions yet</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </DialogContent>
          </Dialog>

          {/* WEEKLY DIALOG - With Week Navigation */}
          <Dialog open={showWeeklyDialog} onOpenChange={(open) => {
            setShowWeeklyDialog(open);
            if (!open) setSelectedWeekOffset(0); // Reset to current week when closing
          }}>
            <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto bg-gradient-to-br from-slate-50 to-indigo-50">
              <DialogHeader>
                {(() => {
                  const today = new Date();
                  const monday = new Date(today);
                  const daysFromMonday = today.getDay() === 0 ? 6 : today.getDay() - 1;
                  monday.setDate(today.getDate() - daysFromMonday + (selectedWeekOffset * 7));

                  const sunday = new Date(monday);
                  sunday.setDate(monday.getDate() + 6);

                  const weekDays = Array.from({ length: 7 }, (_, i) => {
                    const day = new Date(monday);
                    day.setDate(monday.getDate() + i);
                    return day;
                  });

                  const weekTotal = weekDays.reduce((sum, day) => {
                    // Format date in local timezone to match session dates
                    const dateStr = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
                    const daySessions = allSessions.filter(s => s.date === dateStr);
                    return sum + daySessions.reduce((s, session) => s + (session.duration || 0), 0);
                  }, 0);

                  return (
                    <>
                      <div className="flex items-center justify-between mb-6">
                        <div>
                          <DialogTitle className="text-3xl font-bold text-slate-800 mb-2">
                            {selectedWeekOffset === 0 ? 'This Week' : `Week of ${monday.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
                          </DialogTitle>
                          <p className="text-slate-600">
                            {monday.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} - {sunday.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                          </p>
                        </div>
                        <div className="bg-white rounded-2xl px-6 py-4 shadow-md border border-indigo-100">
                          <div className="text-center">
                            <p className="text-sm text-slate-500 mb-1">Week Total</p>
                            <p className="text-3xl font-bold text-indigo-600">{formatDurationExact(weekTotal * 3600)}</p>
                          </div>
                        </div>
                      </div>

                      {/* Week Navigation */}
                      <div className="flex items-center justify-center gap-4 mb-6">
                        <button
                          onClick={() => setSelectedWeekOffset(selectedWeekOffset - 1)}
                          className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50 transition-all"
                        >
                          ← Previous Week
                        </button>
                        {selectedWeekOffset !== 0 && (
                          <button
                            onClick={() => setSelectedWeekOffset(0)}
                            className="px-4 py-2 rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 transition-all"
                          >
                            Current Week
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedWeekOffset(selectedWeekOffset + 1)}
                          disabled={selectedWeekOffset >= 0}
                          className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Next Week →
                        </button>
                      </div>
                    </>
                  );
                })()}
              </DialogHeader>
              <div className="space-y-4">
                {(() => {
                  const today = new Date();
                  const monday = new Date(today);
                  const daysFromMonday = today.getDay() === 0 ? 6 : today.getDay() - 1;
                  monday.setDate(today.getDate() - daysFromMonday + (selectedWeekOffset * 7));

                  const weekDays = Array.from({ length: 7 }, (_, i) => {
                    const day = new Date(monday);
                    day.setDate(monday.getDate() + i);
                    return day;
                  });

                  return weekDays.map((day, idx) => {
                    // Format date in local timezone to match session dates
                    const dateStr = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
                    const daySessions = allSessions.filter(s => s.date === dateStr);
                    const dayTotal = daySessions.reduce((sum, s) => sum + (s.duration || 0) * 3600, 0);
                    // Compare dates in local timezone
                    const today = new Date();
                    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                    const isToday = dateStr === todayStr;

                    return (
                      <div
                        key={idx}
                        className={`bg-white rounded-xl p-5 shadow-sm border transition-all ${isToday ? 'border-indigo-300 ring-2 ring-indigo-100' : 'border-slate-200 hover:border-indigo-200'
                          }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-4">
                            <div className={`w-14 h-14 rounded-xl flex flex-col items-center justify-center ${isToday ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-600'
                              }`}>
                              <div className="text-xs font-medium">{day.toLocaleDateString('en-US', { weekday: 'short' })}</div>
                              <div className="text-xl font-bold">{day.getDate()}</div>
                            </div>
                            <div>
                              <p className="font-semibold text-slate-800">{day.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</p>
                              <p className="text-sm text-slate-500">{daySessions.length} sessions</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-2xl font-bold text-indigo-600">{formatDuration(dayTotal)}</div>
                          </div>
                        </div>
                        {daySessions.length > 0 && (
                          <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
                            {daySessions.map(session => (
                              <div
                                key={session.id}
                                className="flex items-center justify-between text-sm p-2 rounded hover:bg-slate-50 cursor-pointer"
                                onClick={() => handleViewSession(session)}
                              >
                                <span className="text-slate-700 truncate flex-1">{session.taskTitle}</span>
                                <span className="text-slate-400 mx-2">{session.clockIn}</span>
                                <span className="font-semibold text-indigo-600">{formatDuration(session.duration * 3600)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </DialogContent>
          </Dialog>

          {/* MONTHLY DIALOG - With Month Navigation */}
          <Dialog open={showMonthlyDialog} onOpenChange={(open) => {
            setShowMonthlyDialog(open);
            if (!open) {
              setSelectedMonth(new Date().getMonth());
              setSelectedYear(new Date().getFullYear());
            }
          }}>
            <DialogContent className="max-w-6xl max-h-[85vh] overflow-y-auto bg-gradient-to-br from-slate-50 to-purple-50">
              <DialogHeader>
                {(() => {
                  const currentDate = new Date(selectedYear, selectedMonth, 1);
                  const firstDay = new Date(selectedYear, selectedMonth, 1);
                  const lastDay = new Date(selectedYear, selectedMonth + 1, 0);
                  const daysInMonth = lastDay.getDate();

                  const monthDays = Array.from({ length: daysInMonth }, (_, i) => {
                    return new Date(selectedYear, selectedMonth, i + 1);
                  });

                  const monthTotal = monthDays.reduce((sum, day) => {
                    // Format date in local timezone to match session dates
                    const dateStr = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
                    const daySessions = allSessions.filter(s => s.date === dateStr);
                    return sum + daySessions.reduce((s, session) => s + (session.duration || 0), 0);
                  }, 0);

                  return (
                    <>
                      <div className="flex items-center justify-between mb-6">
                        <div>
                          <DialogTitle className="text-3xl font-bold text-slate-800 mb-2">
                            {currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                          </DialogTitle>
                          <p className="text-slate-600">{daysInMonth} days in month</p>
                        </div>
                        <div className="bg-white rounded-2xl px-6 py-4 shadow-md border border-purple-100">
                          <div className="text-center">
                            <p className="text-sm text-slate-500 mb-1">Month Total</p>
                            <p className="text-3xl font-bold text-purple-600">{formatDurationExact(monthTotal * 3600)}</p>
                          </div>
                        </div>
                      </div>

                      {/* Month Navigation */}
                      <div className="flex items-center justify-center gap-4 mb-6">
                        <button
                          onClick={() => {
                            if (selectedMonth === 0) {
                              setSelectedMonth(11);
                              setSelectedYear(selectedYear - 1);
                            } else {
                              setSelectedMonth(selectedMonth - 1);
                            }
                          }}
                          className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:border-purple-300 hover:bg-purple-50 transition-all"
                        >
                          ← Previous Month
                        </button>
                        {(selectedMonth !== new Date().getMonth() || selectedYear !== new Date().getFullYear()) && (
                          <button
                            onClick={() => {
                              setSelectedMonth(new Date().getMonth());
                              setSelectedYear(new Date().getFullYear());
                            }}
                            className="px-4 py-2 rounded-lg bg-purple-500 text-white hover:bg-purple-600 transition-all"
                          >
                            Current Month
                          </button>
                        )}
                        <button
                          onClick={() => {
                            if (selectedMonth === 11) {
                              setSelectedMonth(0);
                              setSelectedYear(selectedYear + 1);
                            } else {
                              setSelectedMonth(selectedMonth + 1);
                            }
                          }}
                          disabled={selectedMonth === new Date().getMonth() && selectedYear === new Date().getFullYear()}
                          className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:border-purple-300 hover:bg-purple-50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Next Month →
                        </button>
                      </div>
                    </>
                  );
                })()}
              </DialogHeader>

              <div>
                {(() => {
                  const firstDay = new Date(selectedYear, selectedMonth, 1);
                  const lastDay = new Date(selectedYear, selectedMonth + 1, 0);
                  const daysInMonth = lastDay.getDate();

                  const monthDays = Array.from({ length: daysInMonth }, (_, i) => {
                    return new Date(selectedYear, selectedMonth, i + 1);
                  });

                  return (
                    <div className="grid grid-cols-7 gap-2">
                      {monthDays.map((day, idx) => {
                        // Format date in local timezone to match session dates
                        const dateStr = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
                        const daySessions = allSessions.filter(s => s.date === dateStr);
                        const dayTotal = daySessions.reduce((sum, s) => sum + (s.duration || 0), 0);
                        // Compare dates in local timezone
                        const today = new Date();
                        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                        const isToday = dateStr === todayStr;

                        return (
                          <div
                            key={idx}
                            className={`bg-white rounded-lg p-3 border transition-all ${isToday ? 'border-purple-400 ring-2 ring-purple-100' : 'border-slate-200 hover:border-purple-200'
                              } ${daySessions.length > 0 ? 'cursor-pointer' : ''}`}
                          >
                            <div className="text-center">
                              <div className="text-xs text-slate-500 mb-1">{day.toLocaleDateString('en-US', { weekday: 'short' })}</div>
                              <div className={`text-lg font-bold mb-2 ${isToday ? 'text-purple-600' : 'text-slate-800'}`}>
                                {day.getDate()}
                              </div>
                              {dayTotal > 0 && (
                                <div className="text-xs font-semibold text-purple-600">{dayTotal.toFixed(1)}h</div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </DialogContent>
          </Dialog>

          {/* YEARLY DIALOG - Completely New Design */}
          <Dialog open={showYearlyDialog} onOpenChange={setShowYearlyDialog}>
            <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto bg-gradient-to-br from-slate-50 to-amber-50">
              <DialogHeader>
                <div className="flex items-start justify-between mb-6">
                  <div>
                    <DialogTitle className="text-3xl font-bold text-slate-800 mb-2">{new Date().getFullYear()} Overview</DialogTitle>
                    <p className="text-slate-600">Annual work summary</p>
                  </div>
                  <div className="bg-white rounded-2xl px-6 py-4 shadow-md border border-amber-100">
                    <div className="text-center">
                      <p className="text-sm text-slate-500 mb-1">Year Total</p>
                      <p className="text-3xl font-bold text-amber-600">{formatDurationExact(stats.yearlyHours * 3600)}</p>
                    </div>
                  </div>
                </div>
              </DialogHeader>

              {/* Monthly Breakdown */}
              <div className="bg-white rounded-xl p-6 shadow-sm border border-slate-100">
                <h3 className="text-lg font-semibold text-slate-800 mb-4">Monthly Breakdown</h3>
                {stats.previousMonths && stats.previousMonths.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3">
                    {stats.previousMonths.map((monthData, index) => {
                      // Parse month name to get month/year
                      const [monthName, yearStr] = monthData.month.split(' ');
                      const monthIndex = new Date(Date.parse(monthName + " 1, 2000")).getMonth();
                      const year = parseInt(yearStr);

                      return (
                        <div
                          key={index}
                          className="bg-slate-50 rounded-lg p-4 border border-slate-200 hover:border-amber-300 transition-all cursor-pointer"
                          onClick={() => {
                            setSelectedMonth(monthIndex);
                            setSelectedYear(year);
                            setShowYearlyDialog(false);
                            setShowMonthlyDialog(true);
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-semibold text-slate-800">{monthData.month}</p>
                              <p className="text-xs text-slate-500">{monthData.hours.toFixed(1)} hours</p>
                            </div>
                            <p className="text-xl font-bold text-amber-600">{formatDurationExact(monthData.hours * 3600)}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-slate-500">No monthly data available</p>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>

          {/* Session Detail Dialog */}
          <Dialog open={showSessionDetailDialog} onOpenChange={(open) => {
            setShowSessionDetailDialog(open);
            if (!open) {
              setIsEditingSession(false);
              setEditedSummary('');
              setEditedTasks([]);
            }
          }}>
            <DialogContent className="max-w-2xl border-0 shadow-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader className="pb-6 border-b flex flex-row items-center justify-between sticky top-0 bg-white z-10">
                <DialogTitle className="text-3xl">Work Session Details</DialogTitle>
                {user.role === 'admin' && !isEditingSession && (
                  <Button onClick={handleStartEdit} size="sm" className="ml-auto">
                    Edit
                  </Button>
                )}
                {isEditingSession && (
                  <div className="ml-auto flex gap-2">
                    <Button onClick={handleCancelEdit} variant="outline" size="sm">
                      Cancel
                    </Button>
                    <Button onClick={handleSaveEdit} size="sm">
                      Save
                    </Button>
                  </div>
                )}
              </DialogHeader>
              {selectedSession && (
                <div className="space-y-6 pt-6">
                  {isEditingSession ? (
                    <>
                      {/* Time calculation helper */}
                      {editedClockIn && editedClockOut && (() => {
                        try {
                          const useClockOutDate = editedClockOutDate || editedDate;
                          const clockInTime = new Date(`${editedDate}T${editedClockIn}`);
                          const clockOutTime = new Date(`${useClockOutDate}T${editedClockOut}`);
                          const elapsedHours = (clockOutTime - clockInTime) / (1000 * 60 * 60);
                          const breakTime = elapsedHours - editedDuration;

                          if (elapsedHours >= 0) {
                            return (
                              <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
                                <p className="text-sm font-medium text-blue-900 mb-1">⏱️ Time Breakdown</p>
                                <div className="text-xs text-blue-700 space-y-1">
                                  <div>• Total Elapsed: <strong>{elapsedHours.toFixed(2)}h</strong> (Clock Out - Clock In)</div>
                                  <div>• Work Duration: <strong>{editedDuration.toFixed(2)}h</strong> (Excluding breaks)</div>
                                  {breakTime > 0 && <div>• Break Time: <strong>{breakTime.toFixed(2)}h</strong></div>}
                                  {editedDuration > elapsedHours && (
                                    <div className="text-red-600 font-medium mt-2">⚠️ Duration cannot exceed elapsed time!</div>
                                  )}
                                </div>
                              </div>
                            );
                          }
                        } catch (e) {
                          return null;
                        }
                        return null;
                      })()}

                      {/* Editable fields for admin */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="bg-blue-50 p-4 rounded-xl">
                          <Label className="text-sm text-gray-600 mb-2">Date</Label>
                          <Input
                            type="date"
                            value={editedDate}
                            onChange={(e) => setEditedDate(e.target.value)}
                            className="h-10"
                          />
                        </div>
                        <div className="bg-purple-50 p-4 rounded-xl">
                          <Label className="text-sm text-gray-600 mb-2">Duration (hours)</Label>
                          <Input
                            type="number"
                            step="0.1"
                            value={editedDuration}
                            onChange={(e) => setEditedDuration(parseFloat(e.target.value))}
                            className="h-10"
                          />
                          <p className="text-xs text-gray-500 mt-1">
                            Actual work time (excluding breaks). Must be ≤ (Clock Out - Clock In)
                          </p>
                        </div>
                        <div className="bg-green-50 p-4 rounded-xl">
                          <Label className="text-sm text-gray-600 mb-2">Clock In</Label>
                          <Input
                            type="time"
                            value={editedClockIn}
                            onChange={(e) => setEditedClockIn(e.target.value)}
                            className="h-10"
                          />
                        </div>
                        <div className="bg-orange-50 p-4 rounded-xl">
                          <Label className="text-sm text-gray-600 mb-2">Clock Out</Label>
                          <Input
                            type="time"
                            value={editedClockOut}
                            onChange={(e) => setEditedClockOut(e.target.value)}
                            className="h-10"
                          />
                        </div>
                        <div className="bg-red-50 p-4 rounded-xl">
                          <Label className="text-sm text-gray-600 mb-2">Clock Out Date (for overnight)</Label>
                          <Input
                            type="date"
                            value={editedClockOutDate}
                            onChange={(e) => setEditedClockOutDate(e.target.value)}
                            className="h-10"
                          />
                          <p className="text-xs text-gray-500 mt-1">Leave same as clock in date for same-day work</p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-blue-50 p-4 rounded-xl">
                        <p className="text-sm text-gray-600 mb-1">Date</p>
                        <p className="text-lg font-semibold text-gray-900">{selectedSession.date}</p>
                      </div>
                      <div className="bg-purple-50 p-4 rounded-xl">
                        <p className="text-sm text-gray-600 mb-1">Duration</p>
                        <p className="text-lg font-semibold text-purple-600">
                          {selectedSession.duration ? formatDuration(selectedSession.duration * 3600) : 'N/A'}
                        </p>
                      </div>
                      <div className="bg-green-50 p-4 rounded-xl">
                        <p className="text-sm text-gray-600 mb-1">Clock In</p>
                        <p className="text-lg font-semibold text-gray-900">{selectedSession.clockIn}</p>
                      </div>
                      <div className="bg-orange-50 p-4 rounded-xl">
                        <p className="text-sm text-gray-600 mb-1">Clock Out</p>
                        <p className="text-lg font-semibold text-gray-900">
                          {selectedSession.clockOut || 'N/A'}
                          {selectedSession.clockOutDate && selectedSession.clockOutDate !== selectedSession.date && (
                            <span className="text-sm text-orange-600 ml-2">({selectedSession.clockOutDate})</span>
                          )}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Break Time Information */}
                  {selectedSession.timeIntervals && selectedSession.timeIntervals.length > 0 && (() => {
                    // Calculate break information from time intervals
                    const breakIntervals = selectedSession.timeIntervals.filter(interval =>
                      interval.type === 'pause' || interval.type === 'break'
                    );

                    if (breakIntervals.length === 0) return null;

                    // Calculate total break time
                    const totalBreakSeconds = breakIntervals.reduce((total, interval) => {
                      const start = new Date(interval.startTime);
                      const end = new Date(interval.endTime);
                      return total + Math.floor((end - start) / 1000);
                    }, 0);

                    const isAutoSaved = selectedSession.summary && selectedSession.summary.includes('Auto-saved');

                    return (
                      <div className={`${isAutoSaved ? 'bg-amber-50 border-2 border-amber-300' : 'bg-gray-50 border border-gray-200'} p-4 rounded-xl`}>
                        <div className="flex items-center gap-3 mb-3">
                          <Coffee className={`w-5 h-5 ${isAutoSaved ? 'text-amber-600' : 'text-gray-600'}`} />
                          <p className="text-sm font-semibold text-gray-600">Break Time Information</p>
                          {isAutoSaved && (
                            <Badge variant="destructive" className="ml-auto">Auto-Saved</Badge>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className={`${isAutoSaved ? 'bg-amber-100' : 'bg-white'} p-3 rounded-lg`}>
                            <p className="text-xs text-gray-600 mb-1">Total Break Time</p>
                            <p className={`text-lg font-semibold ${isAutoSaved ? 'text-amber-700' : 'text-gray-900'}`}>
                              {formatDuration(totalBreakSeconds)}
                            </p>
                          </div>
                          <div className={`${isAutoSaved ? 'bg-amber-100' : 'bg-white'} p-3 rounded-lg`}>
                            <p className="text-xs text-gray-600 mb-1">Number of Breaks</p>
                            <p className={`text-lg font-semibold ${isAutoSaved ? 'text-amber-700' : 'text-gray-900'}`}>
                              {breakIntervals.length}
                            </p>
                          </div>
                        </div>
                        {isAutoSaved && (
                          <div className="mt-3 text-xs text-amber-700 flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                            <p>This session was automatically saved because break time exceeded 210 minutes. The work time before the break has been preserved.</p>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div>
                    <Label className="text-lg font-semibold mb-3 block">Task</Label>
                    <div className="bg-gray-50 p-4 rounded-xl">
                      <p className="text-gray-900">{selectedSession.taskTitle}</p>
                    </div>
                  </div>

                  {isEditingSession ? (
                    <div>
                      <Label className="text-lg font-semibold mb-3 block">Daily Summary (Admin Edit)</Label>
                      <Textarea
                        value={editedSummary}
                        onChange={(e) => setEditedSummary(e.target.value)}
                        placeholder="Enter daily summary..."
                        rows={5}
                        className="resize-none"
                      />
                    </div>
                  ) : selectedSession.summary ? (
                    <div>
                      <Label className="text-lg font-semibold mb-3 block">Daily Summary</Label>
                      <div className="bg-gray-50 p-4 rounded-xl">
                        <p className="text-gray-700 whitespace-pre-wrap">{selectedSession.summary}</p>
                      </div>
                    </div>
                  ) : selectedSession.duration >= 0.167 && (
                    <div className="bg-red-50 border-2 border-red-200 p-6 rounded-xl">
                      <div className="flex items-center gap-3">
                        <AlertCircle className="w-6 h-6 text-red-600" />
                        <div>
                          <p className="font-bold text-red-900">Missing Progress Form</p>
                          <p className="text-sm text-red-700 mt-1">This day is missing the required daily summary (session was longer than 10 minutes)</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {isEditingSession ? (
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <Label className="text-lg font-semibold">Associated Tasks (Admin Edit)</Label>
                        <Button onClick={handleAddTask} size="sm" variant="outline">
                          + Add Task
                        </Button>
                      </div>
                      <div className="space-y-2">
                        {editedTasks.map((task, idx) => (
                          <div key={idx} className="flex gap-2">
                            <Input
                              value={typeof task === 'string' ? task : (task.taskTitle || task.title || '')}
                              onChange={(e) => handleTaskChange(idx, e.target.value)}
                              placeholder="Task description"
                              className="flex-1"
                            />
                            <Button
                              onClick={() => handleRemoveTask(idx)}
                              variant="outline"
                              size="sm"
                              className="text-red-600 hover:text-red-700"
                            >
                              Remove
                            </Button>
                          </div>
                        ))}
                        {editedTasks.length === 0 && (
                          <p className="text-gray-500 text-sm text-center py-4">No tasks added yet</p>
                        )}
                      </div>
                    </div>
                  ) : selectedSession.additionalTasks && selectedSession.additionalTasks.length > 0 && (
                    <div>
                      <Label className="text-lg font-semibold mb-3 block">Associated Tasks</Label>
                      <div className="space-y-2">
                        {selectedSession.additionalTasks.map((task, idx) => (
                          <div key={idx} className="bg-blue-50 p-3 rounded-lg">
                            <p className="text-gray-900">
                              {typeof task === 'string' ? task : (task.taskTitle || task.title || 'Task')}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <Label htmlFor="session-file-upload" className="text-lg font-semibold mb-3 block">Uploaded Files</Label>

                    {/* Upload new files section - Show to both admins and employees */}
                    {(user.role === 'admin' || selectedSession.employeeId === user.id) && (
                      <div className="mb-4">
                        <div className="border-2 border-dashed border-blue-300 rounded-xl p-6 bg-blue-50/30 hover:bg-blue-50/50 transition-all cursor-pointer text-center relative">
                          <input
                            id="session-file-upload"
                            name="session-file-upload"
                            type="file"
                            accept="image/*,.pdf,.doc,.docx"
                            multiple
                            onChange={(e) => handleUploadFileToSession(Array.from(e.target.files))}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            disabled={isUploadingFile}
                          />
                          <div className="pointer-events-none">
                            <div className="w-12 h-12 mx-auto mb-2 bg-blue-100 rounded-full flex items-center justify-center">
                              <Upload className="w-6 h-6 text-blue-600" />
                            </div>
                            <p className="text-sm font-semibold text-gray-900">
                              {isUploadingFile ? 'Uploading...' : 'Click to upload files'}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                              {user.role === 'admin' ? 'Admin: Upload multiple files (images, PDF, docs)' : 'Upload files to this session'}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Files organized by task */}
                    {(() => {
                      // Extract unique tasks from session laps
                      const tasksInSession = [];
                      const taskIds = new Set();
                      if (selectedSession.timeIntervals) {
                        selectedSession.timeIntervals.forEach(interval => {
                          if (interval.taskId && interval.taskId !== 'general' && !taskIds.has(interval.taskId)) {
                            taskIds.add(interval.taskId);
                            tasksInSession.push({
                              id: interval.taskId,
                              title: interval.taskTitle
                            });
                          }
                        });
                      }

                      // Get task files from allTasks data
                      const taskFilesMap = {};
                      tasksInSession.forEach(taskInfo => {
                        const task = allTasks.find(t => t.id === taskInfo.id) || tasks.find(t => t.id === taskInfo.id);
                        if (task && task.attachments && task.attachments.length > 0) {
                          taskFilesMap[taskInfo.id] = {
                            title: taskInfo.title,
                            files: task.attachments
                          };
                        }
                      });

                      const hasTaskFiles = Object.keys(taskFilesMap).length > 0;
                      const hasGeneralFiles = selectedSession.files && selectedSession.files.length > 0;

                      return (hasTaskFiles || hasGeneralFiles) && (
                        <div className="space-y-4">
                          <h4 className="text-lg font-semibold text-gray-900">📎 Attached Files</h4>

                          {/* General work files */}
                          {hasGeneralFiles && (
                            <div>
                              <p className="text-sm font-medium text-gray-700 mb-2">General Work Files</p>
                              <div className="space-y-2">
                                {selectedSession.files.map((file, idx) => (
                                  <div key={idx} className="bg-gradient-to-r from-green-50 to-emerald-50 p-4 rounded-xl border-2 border-green-200">
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-3">
                                        <Upload className="w-5 h-5 text-green-600" />
                                        <div>
                                          <p className="font-semibold text-gray-900">{file.fileName || 'Uploaded File'}</p>
                                          <p className="text-xs text-gray-500">
                                            {file.uploadedBy && `Uploaded by ${file.uploadedBy}`}
                                            {file.uploadedAt && ` • ${new Date(file.uploadedAt).toLocaleDateString()}`}
                                          </p>
                                        </div>
                                      </div>
                                      <div className="flex gap-2">
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => window.open(file.fileUrl, '_blank')}
                                        >
                                          View
                                        </Button>
                                        <Button
                                          size="sm"
                                          onClick={() => {
                                            const a = document.createElement('a');
                                            a.href = file.fileUrl;
                                            a.download = file.fileName;
                                            a.click();
                                          }}
                                          className="bg-green-600 hover:bg-green-700"
                                        >
                                          Download
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Task-specific files */}
                          {hasTaskFiles && Object.entries(taskFilesMap).map(([taskId, taskData]) => (
                            <div key={taskId}>
                              <p className="text-sm font-medium text-blue-700 mb-2">📋 {taskData.title}</p>
                              <div className="space-y-2">
                                {taskData.files.map((file, idx) => (
                                  <div key={idx} className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-xl border-2 border-blue-200">
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-3">
                                        <Upload className="w-5 h-5 text-blue-600" />
                                        <div>
                                          <p className="font-semibold text-gray-900">{file.fileName || 'Uploaded File'}</p>
                                          <p className="text-xs text-gray-500">
                                            {file.uploadedBy && `Uploaded by ${file.uploadedBy}`}
                                            {file.uploadedAt && ` • ${new Date(file.uploadedAt).toLocaleDateString()}`}
                                          </p>
                                        </div>
                                      </div>
                                      <div className="flex gap-2">
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => window.open(file.fileUrl, '_blank')}
                                        >
                                          View
                                        </Button>
                                        <Button
                                          size="sm"
                                          onClick={() => {
                                            const a = document.createElement('a');
                                            a.href = file.fileUrl;
                                            a.download = file.fileName;
                                            a.click();
                                          }}
                                          className="bg-blue-600 hover:bg-blue-700"
                                        >
                                          Download
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    {/* Backward compatibility for old single file format */}
                    {!selectedSession.files && selectedSession.fileUrl && (
                      <div className="space-y-2">
                        <div className="bg-gradient-to-r from-green-50 to-emerald-50 p-4 rounded-xl border-2 border-green-200">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <Upload className="w-5 h-5 text-green-600" />
                              <div>
                                <p className="font-semibold text-gray-900">{selectedSession.fileName || 'Uploaded File'}</p>
                                <p className="text-sm text-gray-500">Click to view</p>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              onClick={() => window.open(selectedSession.fileUrl, '_blank')}
                              className="bg-green-600 hover:bg-green-700"
                            >
                              View
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* See on Map Button - Always show */}
                  <div className="pt-4 border-t">
                    {selectedSession.timeIntervals && selectedSession.timeIntervals.length > 0 ? (
                      <Button
                        onClick={() => {
                          setViewingSessionLaps(selectedSession);
                          setShowSessionDetailDialog(false);
                          // Scroll to map
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold py-6 text-lg"
                      >
                        <MapPin className="w-5 h-5 mr-2" />
                        See {selectedSession.timeIntervals.length} Lap{selectedSession.timeIntervals.length !== 1 ? 's' : ''} on Map
                      </Button>
                    ) : (
                      <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 text-center">
                        <MapPin className="w-8 h-8 mx-auto mb-2 text-gray-400" />
                        <p className="text-sm text-gray-600 font-medium">No Location Data Available</p>
                        <p className="text-xs text-gray-500 mt-1">This session was completed before lap tracking was enabled.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>

          {/* Custom Delete Confirmation Dialog */}
          <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
            <DialogContent className="max-w-md border-0 shadow-2xl">
              <DialogHeader className="pb-4">
                <DialogTitle className="text-2xl font-bold text-gray-900">Delete Work Session</DialogTitle>
                <p className="text-gray-600 mt-2">Are you sure you want to delete this work session? This action cannot be undone.</p>
              </DialogHeader>
              {sessionToDelete && (
                <div className="bg-gray-50 p-4 rounded-lg mb-4">
                  <p className="text-sm text-gray-600">
                    <span className="font-semibold">Date:</span> {sessionToDelete.date}
                  </p>
                  <p className="text-sm text-gray-600">
                    <span className="font-semibold">Task:</span> {sessionToDelete.taskTitle}
                  </p>
                  <p className="text-sm text-gray-600">
                    <span className="font-semibold">Duration:</span> {sessionToDelete.duration ? formatDurationExact(sessionToDelete.duration * 3600) : '-'}
                  </p>
                </div>
              )}
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1 border-2 border-gray-300 hover:bg-gray-100 font-semibold"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setSessionToDelete(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  className="flex-1 bg-red-500 hover:bg-red-600 text-white font-semibold"
                  onClick={async () => {
                    try {
                      // Delete from backend/Firebase
                      await timeTrackingAPI.delete(sessionToDelete.id);

                      toast({
                        title: 'Session Deleted',
                        description: 'Work session has been permanently removed'
                      });
                      setShowDeleteConfirm(false);
                      setSessionToDelete(null);

                      // 🚨 REFRESH ALL DATA: Reload sessions, stats, and team overview
                      await loadData();
                    } catch (error) {
                      console.error('Delete error:', error);
                      toast({
                        title: 'Error',
                        description: 'Failed to delete session',
                        variant: 'destructive'
                      });
                    }
                  }}
                >
                  Delete
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Reset Timer Confirmation Dialog */}
          <Dialog open={showResetConfirm} onOpenChange={setShowResetConfirm}>
            <DialogContent className="max-w-md border-0 shadow-2xl">
              <DialogHeader className="pb-4">
                <DialogTitle className="text-2xl font-bold text-red-600">⚠️ Reset Timer</DialogTitle>
                <p className="text-gray-600 mt-2">Are you sure you want to reset the timer? This will clear all accumulated time and laps for today. This action cannot be undone.</p>
              </DialogHeader>
              <div className="bg-amber-50 border-2 border-amber-200 rounded-xl p-4 my-4">
                <p className="text-sm text-amber-800 font-semibold">Warning:</p>
                <ul className="text-sm text-amber-700 mt-2 space-y-1 list-disc list-inside">
                  <li>All time will be reset to 0:00:00</li>
                  <li>All laps/intervals will be deleted</li>
                  <li>Location tracking will be cleared</li>
                  <li>You will need to start work again</li>
                </ul>
              </div>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1 border-2 border-gray-300 hover:bg-gray-100 font-semibold"
                  onClick={() => {
                    setShowResetConfirm(false);
                  }}
                  disabled={isResettingTimer}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1 bg-red-600 hover:bg-red-700 font-semibold"
                  onClick={handleResetTimer}
                  disabled={isResettingTimer}
                >
                  {isResettingTimer ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Resetting...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-4 h-4 mr-2" />
                      Reset Timer
                    </>
                  )}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Team Member Sessions Dialog (for normal employees) */}
          <Dialog open={showTeamMemberDialog} onOpenChange={setShowTeamMemberDialog}>
            <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto border-0 shadow-2xl">
              <DialogHeader className="pb-4 border-b bg-white z-10">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <DialogTitle className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                      {selectedTeamMember?.name}'s Work Sessions
                    </DialogTitle>
                    <p className="text-gray-600 mt-2">
                      {selectedTeamMember?.department} • {selectedTeamMemberSessions.length} session{selectedTeamMemberSessions.length !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <Button
                    onClick={async () => {
                      if (!selectedTeamMember) return;

                      try {
                        // Reload sessions for this team member
                        const allSessions = await timeTrackingAPI.getAll();
                        const memberSessions = allSessions.filter(s => s.employeeId === selectedTeamMember.id);
                        setSelectedTeamMemberSessions(memberSessions);
                      } catch (error) {
                        console.error('Error refreshing sessions:', error);
                      }
                    }}
                    variant="outline"
                    size="sm"
                    className="flex items-center gap-2 hover:bg-blue-50 text-blue-600 border-blue-300"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    Refresh
                  </Button>
                </div>
              </DialogHeader>

              {/* Modern warning banner for missing files */}
              {(() => {
                const missingFilesCount = selectedTeamMemberSessions.filter(s => {
                  const hasFiles = s.fileUrl || (s.files && s.files.length > 0);
                  const isAutoSaved = s.summary && (s.summary.toLowerCase().includes('auto-saved') || s.summary.toLowerCase().includes('auto saved'));
                  const isDismissed = s.fileErrorDismissed === true;
                  // Show error ONLY for auto-saved sessions without files (and not dismissed)
                  return s.duration >= 0.5 && !hasFiles && isAutoSaved && !isDismissed;
                }).length;
                const canSeeWarnings = isVahid || selectedTeamMember?.id === user.id;

                return missingFilesCount > 0 && canSeeWarnings ? (
                  <div className="mt-4 relative overflow-hidden rounded-xl bg-gradient-to-br from-amber-50 via-orange-50 to-amber-50 border border-amber-200/60 shadow-sm">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-amber-200/20 to-orange-200/20 rounded-full blur-2xl"></div>
                    <div className="relative p-5">
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0">
                          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg">
                            <Upload className="w-6 h-6 text-white" />
                          </div>
                        </div>
                        <div className="flex-1 pt-1">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2">
                              <h4 className="font-bold text-amber-900 text-base">Action Required</h4>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white/80 rounded-full text-xs font-semibold text-amber-800 shadow-sm">
                                {missingFilesCount} {missingFilesCount !== 1 ? 'sessions' : 'session'}
                              </span>
                            </div>
                            {isVahid && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-xs font-semibold text-green-600 hover:text-white hover:bg-green-500 border border-green-300 rounded-lg px-3 py-1"
                                onClick={async () => {
                                  try {
                                    const sessionsToApprove = selectedTeamMemberSessions.filter(s => {
                                      const hasFiles = s.fileUrl || (s.files && s.files.length > 0);
                                      const isAutoSaved = s.summary && (s.summary.toLowerCase().includes('auto-saved') || s.summary.toLowerCase().includes('auto saved'));
                                      const isDismissed = s.fileErrorDismissed === true;
                                      return s.duration >= 0.5 && !hasFiles && isAutoSaved && !isDismissed;
                                    });

                                    for (const session of sessionsToApprove) {
                                      await timeTrackingAPI.approveAutoSave(session.id);
                                    }

                                    toast({
                                      title: 'All Approved',
                                      description: `Cleared ${sessionsToApprove.length} warning(s)`,
                                    });
                                    loadData(); // Refresh data
                                  } catch (error) {
                                    toast({
                                      title: 'Error',
                                      description: 'Failed to approve all warnings',
                                      variant: 'destructive',
                                    });
                                  }
                                }}
                              >
                                ✓ Clear All Warnings
                              </Button>
                            )}
                          </div>
                          <p className="text-sm text-amber-800/90 leading-relaxed">
                            {missingFilesCount !== 1 ? 'These work sessions need' : 'This work session needs'} file uploads to complete documentation. {isVahid && 'After meeting review, you can approve and clear these warnings.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null;
              })()}

              <div className="space-y-4 mt-4">
                {selectedTeamMemberSessions.length === 0 ? (
                  <div className="text-center py-12 bg-gray-50 rounded-xl">
                    <Clock className="w-16 h-16 mx-auto mb-4 text-gray-400" />
                    <p className="text-gray-600 font-medium">No work sessions found</p>
                    <p className="text-sm text-gray-500 mt-2">This team member hasn't logged any work yet</p>
                  </div>
                ) : (
                  selectedTeamMemberSessions
                    .sort((a, b) => new Date(b.date) - new Date(a.date))
                    .map((session) => {
                      const hasFiles = session.fileUrl || (session.files && session.files.length > 0);

                      // Normalize file structure - handle both old and new formats
                      let files = [];
                      if (session.files && Array.isArray(session.files)) {
                        files = session.files.map(f => ({
                          url: f.url || f.fileUrl || '',
                          name: f.name || f.fileName || 'Work File',
                          uploadedAt: f.uploadedAt || null
                        }));
                      } else if (session.fileUrl) {
                        files = [{
                          url: session.fileUrl,
                          name: session.fileName || 'Work File',
                          uploadedAt: null
                        }];
                      }

                      return (
                        <Card key={session.id} className="border-2 hover:border-blue-300 transition-all">
                          <CardContent className="p-6">
                            {/* Modern Session Header */}
                            <div className="flex items-start justify-between mb-4">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-3">
                                  <h3 className="text-xl font-bold text-gray-900">{session.taskTitle || 'General Work'}</h3>
                                </div>

                                {/* Modern status badges */}
                                <div className="flex flex-wrap gap-2 mb-3">
                                  {session.duration >= 0.5 && !session.summary && (
                                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-red-100 to-rose-100 rounded-lg border border-red-200/50 shadow-sm">
                                      <div className="w-2 h-2 rounded-full bg-red-500"></div>
                                      <span className="text-xs font-semibold text-red-800">Summary needed</span>
                                    </div>
                                  )}
                                  {(() => {
                                    // Show "File required" ONLY for AUTO-SAVED sessions without files
                                    // Manual sessions always have files (user was forced to upload)
                                    const isAutoSaved = session.summary && (session.summary.toLowerCase().includes('auto-saved') || session.summary.toLowerCase().includes('auto saved'));
                                    const isDismissed = session.fileErrorDismissed === true;
                                    const showFileError = session.duration >= 0.5 && !hasFiles && isAutoSaved && !isDismissed;

                                    return showFileError && (
                                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-100 to-orange-100 rounded-lg border border-amber-200/50 shadow-sm">
                                        <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></div>
                                        <span className="text-xs font-semibold text-amber-800">File required</span>
                                        {isVahid && (
                                          <button
                                            onClick={async (e) => {
                                              e.stopPropagation();
                                              if (window.confirm('Dismiss this file requirement error?')) {
                                                try {
                                                  await timeTrackingAPI.updateSession(session.id, {
                                                    fileErrorDismissed: true,
                                                    dismissedBy: user.name,
                                                    dismissedAt: new Date().toISOString()
                                                  });
                                                  // Refresh sessions
                                                  const updatedSessions = selectedTeamMemberSessions.map(s =>
                                                    s.id === session.id ? { ...s, fileErrorDismissed: true } : s
                                                  );
                                                  setSelectedTeamMemberSessions(updatedSessions);
                                                  toast({
                                                    title: 'Error Dismissed',
                                                    description: 'File requirement removed'
                                                  });
                                                } catch (error) {
                                                  toast({
                                                    title: 'Error',
                                                    description: 'Failed to dismiss error',
                                                    variant: 'destructive'
                                                  });
                                                }
                                              }
                                            }}
                                            className="ml-1 text-amber-600 hover:text-amber-800"
                                          >
                                            ✕
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })()}
                                </div>

                                {/* Session details */}
                                <div className="flex flex-wrap gap-3 text-sm text-gray-600">
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-4 h-4" />
                                    {new Date(session.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                                  </span>
                                  <span className="font-semibold">
                                    {(() => {
                                      const times = formatTimeWithTimezone(session);
                                      return `${times.clockIn} - ${times.clockOut}`;
                                    })()}
                                  </span>
                                  {session.timezoneDisplay && (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-blue-700 rounded-md border border-blue-200 text-xs font-medium">
                                      🌍 {session.timezoneDisplay}
                                    </span>
                                  )}
                                  <Badge variant="outline" className="text-sm">
                                    {session.duration ? formatDurationExact(session.duration * 3600) : '-'}
                                  </Badge>
                                </div>
                              </div>
                            </div>

                            {/* Summary */}
                            {session.summary && (
                              <div className="mb-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
                                <p className="text-sm font-semibold text-blue-900 mb-1">Work Summary</p>
                                <p className="text-sm text-gray-700 whitespace-pre-wrap">{session.summary}</p>
                              </div>
                            )}

                            {/* Files Section */}
                            {hasFiles && (
                              <div className="mb-4 p-4 bg-purple-50 rounded-lg border border-purple-200">
                                <p className="text-sm font-semibold text-purple-900 mb-3 flex items-center gap-2">
                                  <Upload className="w-4 h-4" />
                                  Attached Files ({files.length})
                                </p>
                                <div className="space-y-2">
                                  {files.map((file, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between p-3 bg-white rounded-lg border border-purple-200 hover:border-purple-400 transition-all"
                                    >
                                      <div className="flex items-center gap-3 flex-1 min-w-0">
                                        <div className="flex-shrink-0 w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                                          <Upload className="w-5 h-5 text-purple-600" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                          <p className="text-sm font-medium text-gray-900 truncate">
                                            {file.name || `File ${idx + 1}`}
                                          </p>
                                          <p className="text-xs text-gray-500">
                                            {file.uploadedAt ? new Date(file.uploadedAt).toLocaleDateString() : 'Work file'}
                                          </p>
                                        </div>
                                      </div>
                                      <div className="flex gap-2 ml-3">
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="border-purple-300 hover:bg-purple-100 text-purple-700"
                                          onClick={() => window.open(file.url, '_blank')}
                                        >
                                          View
                                        </Button>
                                        <Button
                                          size="sm"
                                          className="bg-purple-600 hover:bg-purple-700 text-white"
                                          onClick={() => {
                                            const link = document.createElement('a');
                                            link.href = file.url;
                                            link.download = file.name || 'download';
                                            document.body.appendChild(link);
                                            link.click();
                                            document.body.removeChild(link);
                                          }}
                                        >
                                          Download
                                        </Button>
                                        {/* Delete button - available for session owner */}
                                        {session.employeeId === user.id && (
                                          <Button
                                            size="sm"
                                            variant="destructive"
                                            className="bg-red-500 hover:bg-red-600 text-white"
                                            onClick={async () => {
                                              if (window.confirm('Are you sure you want to delete this file?')) {
                                                try {
                                                  await timeTrackingAPI.deleteFile(session.id, idx);
                                                  // Update local state by removing file from session
                                                  const updatedSessions = selectedTeamMemberSessions.map(s => {
                                                    if (s.id === session.id) {
                                                      const updatedFiles = s.files ? [...s.files] : [];
                                                      updatedFiles.splice(idx, 1);
                                                      return { ...s, files: updatedFiles };
                                                    }
                                                    return s;
                                                  });
                                                  setSelectedTeamMemberSessions(updatedSessions);
                                                  toast({
                                                    title: '✅ File Deleted',
                                                    description: 'File has been removed from the session'
                                                  });
                                                } catch (error) {
                                                  console.error('Error deleting file:', error);
                                                  toast({
                                                    title: 'Error',
                                                    description: 'Failed to delete file',
                                                    variant: 'destructive'
                                                  });
                                                }
                                              }
                                            }}
                                          >
                                            Delete
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Laps/Intervals Info */}
                            {session.timeIntervals && session.timeIntervals.length > 0 && (
                              <div className="p-4 bg-indigo-50 rounded-lg border border-indigo-200">
                                <p className="text-sm font-semibold text-indigo-900 mb-2 flex items-center gap-2">
                                  <MapPin className="w-4 h-4" />
                                  Work Laps & Breaks ({session.timeIntervals.length} laps)
                                </p>
                                <div className="space-y-2 text-xs text-gray-600">
                                  {(() => {
                                    const combined = [];
                                    session.timeIntervals.forEach((interval, idx) => {
                                      // Add work lap
                                      combined.push({
                                        type: 'work',
                                        index: idx + 1,
                                        interval
                                      });

                                      // Add break if there's a gap to next interval
                                      if (idx < session.timeIntervals.length - 1) {
                                        const nextInterval = session.timeIntervals[idx + 1];
                                        const breakStart = new Date(interval.endTime);
                                        const breakEnd = new Date(nextInterval.startTime);
                                        const breakDuration = Math.floor((breakEnd - breakStart) / 1000);

                                        if (breakDuration > 10) {
                                          combined.push({
                                            type: 'break',
                                            duration: breakDuration,
                                            start: breakStart,
                                            end: breakEnd
                                          });
                                        }
                                      }
                                    });

                                    return combined.slice(0, 8).map((item, idx) => {
                                      if (item.type === 'break') {
                                        return (
                                          <div key={`break-${idx}`} className="flex items-center gap-2 p-2 bg-yellow-50 rounded border border-yellow-200">
                                            <span className="text-yellow-700">☕ Break</span>
                                            <span className="ml-auto font-medium text-yellow-700">{formatDurationExact(item.duration)}</span>
                                          </div>
                                        );
                                      } else {
                                        const lapDuration = Math.floor((new Date(item.interval.endTime) - new Date(item.interval.startTime)) / 1000);
                                        return (
                                          <div key={`lap-${idx}`} className="flex items-center gap-2 p-2 bg-white rounded border border-indigo-100">
                                            <Badge variant="outline" className="text-xs">Lap {item.index}</Badge>
                                            <span>{item.interval.taskTitle || 'Work'}</span>
                                            <span className="ml-auto font-medium text-indigo-600">{formatDurationExact(lapDuration)}</span>
                                          </div>
                                        );
                                      }
                                    });
                                  })()}
                                  {(() => {
                                    const totalItems = session.timeIntervals.length + (session.timeIntervals.length > 1 ? session.timeIntervals.length - 1 : 0);
                                    return totalItems > 8 && (
                                      <div className="text-center text-indigo-600 font-medium">
                                        +{totalItems - 8} more items
                                      </div>
                                    );
                                  })()}
                                </div>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      );
                    })
                )}
              </div>

              <div className="mt-6 pt-4 border-t bg-white">
                <Button
                  onClick={() => setShowTeamMemberDialog(false)}
                  className="w-full bg-gradient-to-r from-gray-600 to-gray-700 hover:from-gray-700 hover:to-gray-800 text-white font-semibold py-3"
                >
                  Close
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Member Detail Dialog - Shows breakdown when clicking on doughnut chart */}
          <Dialog open={showMemberDetailDialog} onOpenChange={setShowMemberDetailDialog}>
            <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="text-3xl font-bold flex items-center gap-3">
                  {selectedMemberDetail && (
                    <>
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-xl shadow-lg border-2 border-white"
                        style={{ backgroundColor: selectedMemberDetail.color }}
                      >
                        {selectedMemberDetail.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
                        {selectedMemberDetail.name}
                      </span>
                    </>
                  )}
                </DialogTitle>
              </DialogHeader>

              {selectedMemberDetail && (
                <div className="space-y-6 mt-4">
                  {/* Stats Cards */}
                  <div className="grid grid-cols-3 gap-4">
                    <div className="p-5 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-xl border border-indigo-100 shadow-lg">
                      <div className="text-sm text-indigo-600 font-semibold mb-1 uppercase tracking-wide">Total Hours</div>
                      <div className="text-3xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
                        {selectedMemberDetail.hours.toFixed(1)}h
                      </div>
                    </div>

                    <div className="p-5 bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl border border-green-100 shadow-lg">
                      <div className="text-sm text-green-600 font-semibold mb-1 uppercase tracking-wide">Contribution</div>
                      <div className="text-3xl font-bold bg-gradient-to-r from-green-600 to-emerald-600 bg-clip-text text-transparent">
                        {selectedMemberDetail.percentage}%
                      </div>
                    </div>

                    <div className="p-5 bg-gradient-to-br from-orange-50 to-amber-50 rounded-xl border border-orange-100 shadow-lg">
                      <div className="text-sm text-orange-600 font-semibold mb-1 uppercase tracking-wide">Sessions</div>
                      <div className="text-3xl font-bold bg-gradient-to-r from-orange-600 to-amber-600 bg-clip-text text-transparent">
                        {selectedMemberDetail.totalSessions}
                      </div>
                    </div>
                  </div>

                  {/* Daily Breakdown */}
                  <div>
                    <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                      <Clock className="w-5 h-5 text-indigo-600" />
                      Daily Breakdown - This Month
                    </h3>

                    {selectedMemberDetail.sessions && selectedMemberDetail.sessions.length > 0 ? (
                      <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
                        {(() => {
                          // Group sessions by date
                          const sessionsByDate = {};
                          selectedMemberDetail.sessions.forEach(session => {
                            if (session.date) {
                              sessionsByDate[session.date] = (sessionsByDate[session.date] || 0) + (session.duration || 0);
                            }
                          });

                          // Sort dates descending (most recent first)
                          const sortedDates = Object.entries(sessionsByDate).sort((a, b) => b[0].localeCompare(a[0]));

                          return sortedDates.map(([date, hours]) => {
                            const dateObj = new Date(date);
                            const formattedDate = dateObj.toLocaleDateString('en-US', {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric'
                            });

                            return (
                              <div
                                key={date}
                                className="flex items-center justify-between p-4 bg-gradient-to-r from-white to-gray-50 rounded-lg border border-gray-200 hover:border-indigo-300 hover:shadow-md transition-all duration-200"
                              >
                                <div className="flex items-center gap-3">
                                  <div
                                    className="w-2 h-10 rounded-full"
                                    style={{ backgroundColor: selectedMemberDetail.color }}
                                  ></div>
                                  <div>
                                    <div className="font-bold text-gray-900">{formattedDate}</div>
                                    <div className="text-xs text-gray-500">{date}</div>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <div className="text-2xl font-bold text-indigo-600">{hours.toFixed(2)}h</div>
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500">
                        No session data for this month
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-6 pt-4 border-t">
                <Button
                  onClick={() => setShowMemberDetailDialog(false)}
                  className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white text-base py-6"
                >
                  Close
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Day Detail Dialog - Shows breakdown when clicking on chart dot */}
          <Dialog open={showDayDetailDialog} onOpenChange={setShowDayDetailDialog}>
            <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="text-2xl font-bold text-indigo-600">
                  {selectedDayData?.label} - Team Activity
                </DialogTitle>
                <div className="text-sm text-gray-500">
                  {selectedDayData?.date}
                </div>
              </DialogHeader>

              <div className="space-y-4">
                {/* Total Hours */}
                <div className="bg-gradient-to-r from-indigo-50 to-purple-50 p-4 rounded-lg">
                  <div className="text-sm text-gray-600 mb-1">Total Team Hours</div>
                  <div className="text-3xl font-bold text-indigo-600">
                    {selectedDayData?.totalHours?.toFixed(2)}h
                  </div>
                </div>

                {/* Employee Breakdown */}
                <div>
                  <h3 className="font-semibold text-lg mb-3">Employee Breakdown</h3>
                  {selectedDayData?.employeeHours && Object.keys(selectedDayData.employeeHours).length > 0 ? (
                    <div className="space-y-2">
                      {Object.entries(selectedDayData.employeeHours)
                        .sort((a, b) => b[1] - a[1]) // Sort by hours descending
                        .map(([empName, hours]) => (
                          <div key={empName} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center">
                                <span className="text-indigo-600 font-semibold">
                                  {empName.charAt(0).toUpperCase()}
                                </span>
                              </div>
                              <span className="font-medium">{empName}</span>
                            </div>
                            <div className="text-right">
                              <div className="font-bold text-indigo-600">{hours.toFixed(2)}h</div>
                              <div className="text-xs text-gray-500">
                                {((hours / (selectedDayData?.totalHours || 1)) * 100).toFixed(0)}%
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      No session data for this day
                    </div>
                  )}
                </div>

                {/* Session Count */}
                {selectedDayData?.sessions && selectedDayData.sessions.length > 0 && (
                  <div className="text-sm text-gray-600 pt-2 border-t">
                    Total Sessions: <span className="font-semibold">{selectedDayData.sessions.length}</span>
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t">
                <Button
                  onClick={() => setShowDayDetailDialog(false)}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  Close
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  );
};

export default TimeTracking;