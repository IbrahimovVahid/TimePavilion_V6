import { useState, useEffect, useCallback, useRef } from 'react';
import { timeTrackingAPI } from '../../../services/api';
import { useToast } from '../../../hooks/use-toast';

export const useSessionHistory = (user) => {
    const { toast } = useToast();
    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const lastDocRef = useRef(null);
    const PAGE_SIZE = 25;

    const fetchSessions = useCallback(async (isLoadMore = false, forceRefresh = false) => {
        console.log("🔥 fetchSessions called, user.id:", user?.id, "isLoadMore:", isLoadMore);
        if (!user?.id || (!forceRefresh && loading) || (!forceRefresh && !isLoadMore && sessions.length > 0)) {
            console.log("🚫 fetchSessions skipped: ", { userId: user?.id, loading, sessLen: sessions.length });
            return;
        }
        if (isLoadMore && !hasMore) return;

        setLoading(true);
        try {
            console.log("📡 Querying API /api/work-sessions ...");
            const sessionsFromApi = await timeTrackingAPI.getAll(user.id, null, 365, false, forceRefresh);

            const filteredSessions = (sessionsFromApi || [])
                .sort((a, b) => {
                    const timeA = new Date(a.clockInFull || a.createdAt || 0).getTime();
                    const timeB = new Date(b.clockInFull || b.createdAt || 0).getTime();
                    return timeB - timeA;
                });

            console.log("✅ Filtered sessions from work_sessions for user:", filteredSessions.length);

            if (isLoadMore) {
                setSessions(prev => [...prev, ...filteredSessions]);
            } else {
                setSessions(filteredSessions);
            }

            // API currently returns a full filtered list; keep pagination disabled in this hook.
            lastDocRef.current = null;
            setHasMore(false);
        } catch (error) {
            console.error("Error fetching sessions:", error);
        } finally {
            setLoading(false);
        }
    }, [user?.id, hasMore, loading, sessions.length]);

    const refreshSessions = useCallback(() => {
        lastDocRef.current = null;
        setHasMore(true);
        setSessions([]);
        // The cleanup in setSessions and the dependency on sessions.length in fetchSessions
        // might cause issues if not careful. Triggering fetch directly after reset.
        fetchSessions(false, true);
    }, [fetchSessions]);

    useEffect(() => {
        if (user?.id && sessions.length === 0) {
            fetchSessions(false);
        }
    }, [user?.id, fetchSessions, sessions.length]);

    useEffect(() => {
        const handleAutoSaveComplete = () => {
            refreshSessions();
        };

        window.addEventListener('time-tracking:autosave-complete', handleAutoSaveComplete);
        return () => window.removeEventListener('time-tracking:autosave-complete', handleAutoSaveComplete);
    }, [refreshSessions]);

    const deleteSession = useCallback(async (sessionId) => {
        try {
            await timeTrackingAPI.delete(sessionId);
            setSessions(prev => prev.filter(s => s.id !== sessionId));
            toast({ title: "Session Deleted", description: "The work session has been removed permanently." });
        } catch (error) {
            console.error("Error deleting session:", error);
            toast({ title: "Error", description: "Failed to delete session.", variant: "destructive" });
        }
    }, [toast]);

    const insertSession = useCallback((newSession) => {
        if (!newSession?.id) return;
        setSessions(prev => {
            const deduped = prev.filter(s => s.id !== newSession.id);
            return [newSession, ...deduped].sort((a, b) => {
                const timeA = new Date(a.clockInFull || a.createdAt || 0).getTime();
                const timeB = new Date(b.clockInFull || b.createdAt || 0).getTime();
                return timeB - timeA;
            });
        });
    }, []);

    return {
        sessions,
        loading,
        hasMore,
        loadMore: () => fetchSessions(true),
        refreshSessions,
        deleteSession,
        insertSession
    };
};
