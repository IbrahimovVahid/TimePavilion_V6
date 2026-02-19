import { useState, useEffect, useCallback } from 'react';
import { userAPI, timeTrackingAPI } from '../../../services/api';

export const useTeamData = (user) => {
    const [allUsers, setAllUsers] = useState([]);
    const [teamOverviewStats, setTeamOverviewStats] = useState([]);
    const [activeWorkStates, setActiveWorkStates] = useState({});
    const [allTeamSessions, setAllTeamSessions] = useState([]);
    const [loading, setLoading] = useState(true);

    const loadTeamData = useCallback(async () => {
        if (!user) return;

        try {
            // 1. Fetch Users
            console.log("Fetching all users...");
            const usersData = await userAPI.getAll(true);
            console.log("Fetched users:", usersData?.length);
            if (usersData && Array.isArray(usersData)) {
                setAllUsers(usersData.sort((a, b) => (a.displayOrder || 999) - (b.displayOrder || 999)));
            } else {
                console.error("Fetched users data is invalid:", usersData);
            }

            // 2. Fetch Stats and Sessions
            const [teamStats, allSessions] = await Promise.all([
                timeTrackingAPI.getTeamOverviewStats(),
                // Fetch all sessions for the last 365 days
                timeTrackingAPI.getAll(null, null, 365, false)
            ]);

            setTeamOverviewStats(teamStats);
            setAllTeamSessions(allSessions);
            setLoading(false);

        } catch (error) {
            console.error("Error loading team data:", error);
            setLoading(false);
        }
    }, [user]);

    // Initial Load
    useEffect(() => {
        loadTeamData();
    }, [loadTeamData]);

    // Keep team users and flags in sync across accounts
    useEffect(() => {
        if (!user) return;
        const interval = setInterval(() => {
            loadTeamData();
        }, 15000);
        return () => clearInterval(interval);
    }, [user, loadTeamData]);

    // 3. Poll Active Work States (Live Status)
    useEffect(() => {
        if (!allUsers.length) return;

        const fetchActiveWorkStates = async () => {
            const states = {};
            try {
                // Batch-like fetch (users parallel)
                await Promise.all(
                    allUsers.map(async (member) => {
                        try {
                            const workState = await userAPI.getActiveWorkState(member.id);
                            if (workState && (workState.isWorking || workState.isOnBreak)) {
                                states[member.id] = workState;
                            }
                        } catch (e) {
                            // Ignore specific user fail
                        }
                    })
                );
                setActiveWorkStates(states);
            } catch (error) {
                console.error("Error fetching active work states:", error);
            }
        };

        fetchActiveWorkStates();
        const interval = setInterval(fetchActiveWorkStates, 30000); // 30s poll
        return () => clearInterval(interval);

    }, [allUsers]);

    return {
        allUsers,
        teamOverviewStats,
        activeWorkStates,
        allTeamSessions,
        loading,
        refreshTeamData: loadTeamData
    };
};
