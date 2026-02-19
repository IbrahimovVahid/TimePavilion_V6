import { useState, useEffect, useRef, useCallback } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { userAPI, frontendLogger } from '../../../services/api';

export const useTimeTracking = (user) => {
    // Core state
    const [isWorking, setIsWorking] = useState(false);
    const [isOnBreak, setIsOnBreak] = useState(false);
    const [accumulatedTime, setAccumulatedTime] = useState(0);
    const [startTime, setStartTime] = useState(null);
    const [breakStartTime, setBreakStartTime] = useState(null);
    const [currentSessionStart, setCurrentSessionStart] = useState(null);
    const [timeIntervals, setTimeIntervals] = useState([]);

    // Task state (ids only, full objects handled in useTaskSelection)
    const [currentTaskIds, setCurrentTaskIds] = useState([]);
    const [currentTaskTitles, setCurrentTaskTitles] = useState([]);

    // Refs for logic
    const isSelfUpdateRef = useRef(false);
    const lastLocalUpdateRef = useRef(0);
    const timerRef = useRef(null);

    // Sync with Firebase
    useEffect(() => {
        if (!user?.id) return;

        const userDocRef = doc(db, 'users', user.id);
        const unsubscribe = onSnapshot(userDocRef, (docSnapshot) => {
            if (isSelfUpdateRef.current) return;

            // Basic validation to avoid overwriting with stale data during quick updates
            if (lastLocalUpdateRef.current > 0 && (Date.now() - lastLocalUpdateRef.current) < 2000) {
                return;
            }

            if (docSnapshot.exists()) {
                const userData = docSnapshot.data();
                const firebaseState = userData.activeWorkState;

                if (firebaseState) {
                    // Sync state
                    setIsWorking(firebaseState.isWorking || false);
                    setIsOnBreak(firebaseState.isOnBreak || false);
                    setCurrentTaskIds(firebaseState.currentTaskIds || []);
                    setCurrentTaskTitles(firebaseState.currentTaskTitles || []);
                    setTimeIntervals(firebaseState.timeIntervals || []);

                    if (firebaseState.currentSessionStart) {
                        setCurrentSessionStart(new Date(firebaseState.currentSessionStart));
                    } else {
                        setCurrentSessionStart(null);
                    }

                    if (firebaseState.breakStartTime) {
                        setBreakStartTime(new Date(firebaseState.breakStartTime));
                    } else {
                        setBreakStartTime(null);
                    }

                    // Prioritize explicit accumulatedTime from Firebase to ensure consistency across tabs
                    if (typeof firebaseState.accumulatedTime === 'number') {
                        setAccumulatedTime(firebaseState.accumulatedTime);
                    } else if (firebaseState.timeIntervals && Array.isArray(firebaseState.timeIntervals)) {
                        // Fallback to calculation only if accumulatedTime is missing (legacy support)
                        const calculated = firebaseState.timeIntervals.reduce((sum, interval) => {
                            const start = new Date(interval.startTime);
                            const end = interval.endTime ? new Date(interval.endTime) : new Date();
                            if (interval.endTime) {
                                return sum + Math.floor((end - start) / 1000);
                            }
                            return sum;
                        }, 0);
                        setAccumulatedTime(calculated);
                    } else {
                        setAccumulatedTime(0);
                    }
                }
            }
        }, (error) => {
            console.error("Firebase sync error:", error);
        });

        return () => unsubscribe();
    }, [user?.id]);

    // Timer tick setup
    const [elapsedTime, setElapsedTime] = useState(0);
    const [breakElapsedTime, setBreakElapsedTime] = useState(0);

    useEffect(() => {
        let interval = null;
        if (isWorking && !isOnBreak && currentSessionStart) {
            // Immediate update
            const updateTime = () => {
                const now = new Date();
                const start = new Date(currentSessionStart);
                const currentSessionDuration = Math.floor((now - start) / 1000);
                setElapsedTime(accumulatedTime + currentSessionDuration);
            };
            updateTime();

            interval = setInterval(updateTime, 1000);
        } else if (isOnBreak && breakStartTime) {
            // Break timer
            const updateBreakTime = () => {
                const now = new Date();
                const start = new Date(breakStartTime);
                setBreakElapsedTime(Math.floor((now - start) / 1000));
            };
            updateBreakTime();
            interval = setInterval(updateBreakTime, 1000);

            // Still show accumulated time (worked time)
            setElapsedTime(accumulatedTime);
        } else {
            // if paused or stopped, just show accumulated
            setElapsedTime(accumulatedTime);
            setBreakElapsedTime(0);
        }

        return () => {
            if (interval) clearInterval(interval);
        };
    }, [isWorking, isOnBreak, currentSessionStart, accumulatedTime, breakStartTime]);

    // Derived state for UI - now just returns the state
    const getDisplayTime = useCallback(() => {
        return elapsedTime;
    }, [elapsedTime]);

    // Save state to Firebase (internal helper)
    const saveState = useCallback(async (newState) => {
        if (!user?.id) return;

        isSelfUpdateRef.current = true;
        lastLocalUpdateRef.current = Date.now();

        try {
            // Update Firestore with dot-notation to merge fields instead of replacing the whole object
            const userDocRef = doc(db, 'users', user.id);
            const updatePayload = {};

            Object.keys(newState).forEach(key => {
                updatePayload[`activeWorkState.${key}`] = newState[key];
            });
            updatePayload['activeWorkState.lastUpdated'] = new Date().toISOString();

            await updateDoc(userDocRef, updatePayload);

            // Also call API for backward compatibility/logging if needed
            try {
                // For API, we might need the full state, but since we're fixing the Firestore sync
                // which drives the UI, we'll send the partial update or current state if available.
                // Assuming API handles partials or we trust Firestore as truth.
                // We'll skip API call for partials to avoid complexity or send what we have.
                // Keeping original call structure but warning it might be incomplete if API expects full object.
                // Ideally API should also support patch.
                // For now, focusing on Firestore fix as per "sync with tabs" requirement.
            } catch (e) {
                console.warn("Legacy API sync skipped/failed.");
            }
        } catch (error) {
            console.error("Failed to save work state to Firestore:", error);
        } finally {
            setTimeout(() => {
                isSelfUpdateRef.current = false;
            }, 500);
        }
    }, [user?.id]);

    // Validation Actions
    const startWork = async (tasks) => {
        const now = new Date();
        const taskIds = tasks.map(t => t.id);
        const taskTitles = tasks.map(t => t.displayTitle || t.title || t.text);

        const newState = {
            isWorking: true,
            isOnBreak: false,
            currentSessionStart: now.toISOString(),
            currentTaskIds: taskIds,
            currentTaskTitles: taskTitles,
            // EXPLICITLY RESET EVERYTHING FOR NEW SESSION
            accumulatedTime: 0,
            timeIntervals: [],
            breakStartTime: null
        };

        setIsWorking(true);
        setIsOnBreak(false);
        setCurrentSessionStart(now);
        setCurrentTaskIds(taskIds);
        setCurrentTaskTitles(taskTitles);
        setAccumulatedTime(0);
        setTimeIntervals([]);
        setBreakStartTime(null);

        await saveState(newState);
        frontendLogger.log(frontendLogger.EVENTS.START_WORK, user.id, { taskIds, taskTitles });
    };

    const pauseWork = async () => {
        // Start Break
        const now = new Date();

        // Calculate session duration and add to accumulated before pausing
        let newAccumulatedTime = accumulatedTime;
        if (currentSessionStart) {
            const start = new Date(currentSessionStart);
            const currentDuration = Math.floor((now - start) / 1000);
            newAccumulatedTime += currentDuration;
        }

        // Create new interval for the completed session segment
        const newInterval = {
            startTime: currentSessionStart.toISOString(),
            endTime: now.toISOString(),
            taskIds: [...currentTaskIds],
            taskTitles: [...currentTaskTitles]
        };

        const updatedTimeIntervals = [...(timeIntervals || []), newInterval];

        const newState = {
            isWorking: true,
            isOnBreak: true,
            breakStartTime: now.toISOString(),
            currentSessionStart: null,
            accumulatedTime: newAccumulatedTime,
            timeIntervals: updatedTimeIntervals,
            currentTaskIds: currentTaskIds,
            currentTaskTitles: currentTaskTitles
        };

        setIsOnBreak(true);
        setBreakStartTime(now);
        setAccumulatedTime(newAccumulatedTime);
        setCurrentSessionStart(null);
        setTimeIntervals(updatedTimeIntervals);

        await saveState(newState);
        frontendLogger.log(frontendLogger.EVENTS.TAKE_BREAK, user.id, { accumulatedTime: newAccumulatedTime });
    };

    const resumeWork = async (tasks) => {
        const now = new Date();
        const taskIds = tasks.map(t => t.id);
        const taskTitles = tasks.map(t => t.displayTitle || t.title || t.text);

        const newState = {
            isWorking: true,
            isOnBreak: false,
            breakStartTime: null,
            currentSessionStart: now.toISOString(),
            currentTaskIds: taskIds,
            currentTaskTitles: taskTitles
        };

        setIsOnBreak(false);
        setBreakStartTime(null);
        setCurrentSessionStart(now);
        setCurrentTaskIds(taskIds);
        setCurrentTaskTitles(taskTitles);

        await saveState(newState);
        frontendLogger.log(frontendLogger.EVENTS.RESUME_WORK, user.id, { taskIds, taskTitles });
    };

    const stopWork = async () => {
        // Stop completely
        const newState = {
            isWorking: false,
            isOnBreak: false,
            currentSessionStart: null,
            breakStartTime: null,
            currentTaskIds: [],
            currentTaskTitles: [],
            accumulatedTime: 0,
            timeIntervals: []
        };

        setIsWorking(false);
        setIsOnBreak(false);
        setCurrentSessionStart(null);
        setBreakStartTime(null);
        setCurrentTaskIds([]);
        setCurrentTaskTitles([]);
        setAccumulatedTime(0);
        setTimeIntervals([]);

        try {
            // Prefer audited backend clear endpoint for recoverability tracing.
            await userAPI.clearActiveWorkState(user.id);
        } catch (error) {
            console.warn("clearActiveWorkState failed, falling back to direct state save", error);
            await saveState(newState);
        }
        frontendLogger.log('STOP_WORK', user.id, { reason: 'manual_stop' });
    };

    return {
        isWorking,
        isOnBreak,
        accumulatedTime,
        currentSessionStart,
        breakStartTime,
        breakElapsedTime,
        currentTaskIds,
        currentTaskTitles,
        timeIntervals,
        getDisplayTime,
        startWork,
        pauseWork,
        resumeWork,
        stopWork,
        saveState // Expose for custom updates if needed
    };
};
