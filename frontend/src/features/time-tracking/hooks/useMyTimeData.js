import { useState, useEffect, useCallback } from 'react';
import { timeTrackingAPI } from '../../../services/api';

export const useMyTimeData = (user) => {
    const [stats, setStats] = useState({
        today: 0,
        week: 0,
        month: 0,
        year: 0
    });
    const [mySessions, setMySessions] = useState([]);
    const [loading, setLoading] = useState(true);

    const loadMyData = useCallback(async () => {
        if (!user) return;

        try {
            setLoading(true);
            const [statsData, sessionsData] = await Promise.all([
                timeTrackingAPI.getStats(user.id),
                timeTrackingAPI.getAll(user.id, null, 30, false) // Fetch last 30 days for laps
            ]);

            // Calculate today's hours from sessions if API doesn't provide it
            const todayStr = new Date().toISOString().split('T')[0];
            const todaySeconds = (sessionsData || [])
                .filter(s => s.date === todayStr)
                .reduce((sum, s) => sum + (s.duration || 0), 0);

            setStats({
                today: todaySeconds / 3600,
                week: statsData?.weeklyHours || 0,
                month: statsData?.monthlyHours || 0,
                year: statsData?.yearlyHours || 0
            });

            setMySessions(sessionsData || []);
        } catch (error) {
            console.error("Error loading my time data:", error);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        loadMyData();
    }, [loadMyData]);

    return {
        stats,
        mySessions,
        loading,
        refreshMyData: loadMyData
    };
};
