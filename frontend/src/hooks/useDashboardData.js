import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import {
    announcementAPI,
    taskAPI,
    scheduleAPI,
    userAPI,
    chatAPI,
    timeTrackingAPI
} from '../services/api';

export const useDashboardData = () => {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [currentTime, setCurrentTime] = useState(new Date());

    // Data States
    const [announcements, setAnnouncements] = useState([]);
    const [todaySchedule, setTodaySchedule] = useState([]);
    const [activeTasks, setActiveTasks] = useState([]);
    const [conversations, setConversations] = useState([]);
    const [teamMembers, setTeamMembers] = useState([]);
    const [activeWorkStates, setActiveWorkStates] = useState({});

    // Admin/PM Specific Data
    const [allTasks, setAllTasks] = useState([]);
    const [allSchedules, setAllSchedules] = useState([]);
    const [allWorkSessions, setAllWorkSessions] = useState([]);

    // Time ticker
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const fetchActiveWorkStates = useCallback(async (members) => {
        if (!members || members.length === 0) return;

        const states = {};
        await Promise.all(
            members.map(async (member) => {
                try {
                    const response = await userAPI.getActiveWorkState(member.id);
                    // Check if user is actually working or on break
                    if (response && (response.isWorking === true || response.isOnBreak === true)) {
                        states[member.id] = response;
                    }
                } catch (error) {
                    // Ignore 404s (no active session)
                }
            })
        );
        setActiveWorkStates(states);
    }, []);

    const loadDashboardData = useCallback(async () => {
        try {
            setLoading(true);
            const today = new Date().toISOString().split('T')[0];

            // 1. Critical Data (Announcements, Schedule, Tasks)
            const [announcementsData, schedulesData, tasksData] = await Promise.all([
                announcementAPI.getAll().catch(err => []),
                scheduleAPI.getAll(null, today).catch(err => []),
                taskAPI.getAll().catch(err => [])
            ]);

            setAnnouncements(announcementsData || []);
            setTodaySchedule(schedulesData || []);

            const userActiveTasks = (tasksData || []).filter(t =>
                (t.status !== 'completed' && t.status !== 'Completed') &&
                (t.assignedTo === user.id)
            );
            setActiveTasks(userActiveTasks);
            setLoading(false); // Stop loading UI here

            // 2. Background Data (Conversations, Users)
            try {
                const [conversationsData, usersData] = await Promise.all([
                    chatAPI.getConversations(user.id).catch(err => []),
                    userAPI.getAll(true).catch(err => [])
                ]);

                setConversations(conversationsData || []);
                const activeUsers = (usersData || []).filter(u => u.status === 'active' || u.status === 'Active');
                setTeamMembers(activeUsers);

                // Fetch work states for these users immediately (no delayed sync)
                fetchActiveWorkStates(activeUsers);

                // 3. PM/Admin Data
                if (user.role === 'admin' || user.id === 'user-vahid') {
                    const [allSchedulesData, workSessionsData] = await Promise.all([
                        scheduleAPI.getAll().catch(err => []),
                        timeTrackingAPI.getAll(null, null, 7, false).catch(err => [])
                    ]);
                    setAllTasks(tasksData || []);
                    setAllSchedules(allSchedulesData || []);
                    setAllWorkSessions(workSessionsData || []);
                }
            } catch (bgError) {
                console.error('Background data load error:', bgError);
            }

        } catch (error) {
            console.error('Dashboard data load error:', error);
            setLoading(false);
        }
    }, [user.id, user.role, fetchActiveWorkStates]);

    const refreshData = useCallback(async () => {
        try {
            const today = new Date().toISOString().split('T')[0];

            const [announcementsData, schedulesData, tasksData, usersData] = await Promise.all([
                announcementAPI.getAll().catch(err => []),
                scheduleAPI.getAll(null, today).catch(err => []),
                taskAPI.getAll().catch(err => []),
                userAPI.getAll(true).catch(err => [])
            ]);

            setAnnouncements(announcementsData || []);
            setTodaySchedule(schedulesData || []);

            const userActiveTasks = (tasksData || []).filter(t =>
                (t.status !== 'completed' && t.status !== 'Completed') &&
                (t.assignedTo === user.id)
            );
            setActiveTasks(userActiveTasks);

            const activeUsers = (usersData || []).filter(u => u.status === 'active' || u.status === 'Active');
            setTeamMembers(activeUsers);
            fetchActiveWorkStates(activeUsers);

            if (user.role === 'admin' || user.id === 'user-vahid') {
                const workSessionsData = await timeTrackingAPI.getAll(null, null, 7, false).catch(err => []);
                setAllWorkSessions(workSessionsData || []);
                setAllTasks(tasksData || []);
            }
        } catch (error) {
            console.error('Refresh error:', error);
        }
    }, [user.id, user.role, fetchActiveWorkStates]);

    // Periodic Refresh
    useEffect(() => {
        loadDashboardData();
        const interval = setInterval(refreshData, 15000); // 15s for faster dashboard sync
        return () => clearInterval(interval);
    }, [loadDashboardData, refreshData]);

    // Periodic Work State Refresh
    useEffect(() => {
        if (teamMembers.length > 0) {
            const interval = setInterval(() => fetchActiveWorkStates(teamMembers), 10000);
            return () => clearInterval(interval);
        }
    }, [teamMembers, fetchActiveWorkStates]);

    return {
        loading,
        currentTime,
        announcements,
        todaySchedule,
        activeTasks,
        conversations,
        teamMembers,
        activeWorkStates,
        allTasks,
        allSchedules,
        allWorkSessions,
        refreshData
    };
};
