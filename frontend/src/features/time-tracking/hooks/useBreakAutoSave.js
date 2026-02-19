import { useEffect, useRef } from 'react';

const BREAK_AUTO_SAVE_MINUTES = 180;
const CHECK_INTERVAL_MS = 60000;

export const useBreakAutoSave = ({ isOnBreak, breakStartTime, onThresholdReached }) => {
    const hasTriggeredRef = useRef(false);

    useEffect(() => {
        // Reset the guard whenever break ends.
        if (!isOnBreak || !breakStartTime) {
            hasTriggeredRef.current = false;
            return;
        }

        const checkThreshold = async () => {
            if (hasTriggeredRef.current) return;

            const breakStart = new Date(breakStartTime);
            const now = new Date();
            const breakDurationMins = (now - breakStart) / (1000 * 60);

            if (breakDurationMins >= BREAK_AUTO_SAVE_MINUTES) {
                hasTriggeredRef.current = true;
                try {
                    await onThresholdReached?.();
                } catch (error) {
                    // Allow a retry in case save failed.
                    hasTriggeredRef.current = false;
                    throw error;
                }
            }
        };

        // Immediate check for already-exceeded breaks plus minute polling.
        checkThreshold();
        const interval = setInterval(checkThreshold, CHECK_INTERVAL_MS);

        return () => clearInterval(interval);
    }, [isOnBreak, breakStartTime, onThresholdReached]);
};

