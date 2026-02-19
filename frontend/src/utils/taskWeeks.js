import { startOfWeek, addWeeks, format, isSameDay } from 'date-fns';

export const generateWeeks = (currentPhase) => {
    const weeks = [];
    const today = new Date();

    const formatDate = (date) => format(date, 'MMM d');

    if (currentPhase === 'Phase A') {
        // FAZA A: Planning phase - before December 2025
        const projectStart = new Date(2025, 9, 1); // October 1, 2025

        // Weeks for planning phase
        for (let weekNum = 1; weekNum <= 8; weekNum++) {
            const weekStart = new Date(projectStart);
            weekStart.setDate(projectStart.getDate() + ((weekNum - 1) * 7));

            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);

            const isCurrent = today >= weekStart && today <= weekEnd;

            weeks.push({
                id: `week-a${weekNum}-2025`,
                number: `A${weekNum}`,
                start: weekStart,
                end: weekEnd,
                isCurrent,
                isTestWeek: false,
                dateRange: `${formatDate(weekStart)} - ${formatDate(weekEnd)}`,
                label: `Week A${weekNum}`
            });
        }
    } else if (currentPhase === 'Phase B') {
        // PHASE B: Dec 1, 2025 - Feb 22, 2026
        const projectStart = new Date(2025, 11, 1); // Dec 1, 2025

        // 12 Weeks total
        for (let weekNum = 1; weekNum <= 12; weekNum++) {
            const weekStart = new Date(projectStart);
            weekStart.setDate(projectStart.getDate() + ((weekNum - 1) * 7));

            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);

            // Check if today falls in this week
            let isCurrent = today >= weekStart && today <= weekEnd;

            // Legacy/Debug support for 2024 (matching days)
            if (!isCurrent && today.getFullYear() === 2024 && today.getMonth() === 11) {
                const todayDay = today.getDate();
                const weekStartDay = weekStart.getDate();
                const weekEndDay = weekEnd.getDate();
                isCurrent = todayDay >= weekStartDay && todayDay <= weekEndDay;
            }

            // Determine Label
            let label = `Week ${weekNum}`;
            let isTestWeek = false;

            // Weeks 10, 11, 12 -> Test Weeks 1, 2, 3
            if (weekNum >= 10) {
                label = `Test Week ${weekNum - 9}`;
                isTestWeek = true;
            }

            weeks.push({
                id: `week-b${weekNum}-2026`,
                number: weekNum,
                start: weekStart,
                end: weekEnd,
                isCurrent,
                isTestWeek,
                dateRange: `${formatDate(weekStart)} - ${formatDate(weekEnd)}`,
                label: label
            });
        }

    } else if (currentPhase === 'Phase C') {
        // PHASE C: Feb 23, 2026 - May 31, 2026
        const projectStart = new Date(2026, 1, 23); // Feb 23, 2026

        // Approx 14 weeks
        // Standard Weeks: 1-10 (Feb 23 - May 3)
        // Final Test: May 4 - May 31 (Weeks 11-14)

        for (let weekNum = 1; weekNum <= 14; weekNum++) {
            const weekStart = new Date(projectStart);
            weekStart.setDate(projectStart.getDate() + ((weekNum - 1) * 7));

            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);

            const isCurrent = today >= weekStart && today <= weekEnd;

            let label = `Week ${weekNum}`;
            let isTestWeek = false;

            // Final Test Logic (May 4 onwards)
            if (weekStart.getMonth() === 4 && weekStart.getDate() >= 4 || weekStart.getMonth() > 4) {
                // Check purely by week number for simplicity based on start date
                if (weekNum >= 11) {
                    label = `Final Test ${weekNum - 10}`;
                    isTestWeek = true;
                }
            }

            weeks.push({
                id: `week-c${weekNum}-2026`,
                number: weekNum,
                start: weekStart,
                end: weekEnd,
                isCurrent,
                isTestWeek,
                dateRange: `${formatDate(weekStart)} - ${formatDate(weekEnd)}`,
                label: label
            });
        }
    } else if (currentPhase === 'Phase D') {
        // PHASE D: June 1, 2026 - June 30, 2026
        const projectStart = new Date(2026, 5, 1); // June 1, 2026

        // 5 Weeks to cover June
        for (let weekNum = 1; weekNum <= 5; weekNum++) {
            const weekStart = new Date(projectStart);
            weekStart.setDate(projectStart.getDate() + ((weekNum - 1) * 7));

            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);

            const isCurrent = today >= weekStart && today <= weekEnd;

            weeks.push({
                id: `week-d${weekNum}-2026`,
                number: weekNum,
                start: weekStart,
                end: weekEnd,
                isCurrent,
                isTestWeek: false,
                dateRange: `${formatDate(weekStart)} - ${formatDate(weekEnd)}`,
                label: `Week ${weekNum}`
            });
        }
    }

    return weeks;
};
