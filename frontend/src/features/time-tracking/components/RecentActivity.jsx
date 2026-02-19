import React from 'react';
import { Card } from '../../../components/ui/card';

// Brand Palette
const COLORS = {
    BURGUNDY: '#481619',
    SANDSTONE: '#E0DDD2',
};

// Helper for Python ISO dates (e.g. 2023-01-01T12:00:00.000000+00:00)
// Helper for Python ISO dates (e.g. 2023-01-01T12:00:00.000000+00:00)
const parseBackendDate = (dateStr) => {
    if (!dateStr) return null;

    // 0. Handle Date Object
    if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr;

    // 1. Handle Firestore Timestamp (has .toDate() or .seconds)
    if (typeof dateStr === 'object') {
        if (typeof dateStr.toDate === 'function') {
            return dateStr.toDate();
        }
        if (dateStr.seconds !== undefined) {
            return new Date(dateStr.seconds * 1000);
        }
        // If it's just a generic object that casts to [object Object], we can't parse it
        // But maybe it's a custom object? Let's check string fallback later.
    }

    try {
        const str = String(dateStr);
        // 2. Basic Normalization: +00:00 -> Z, space -> T
        let normalized = str.replace('+00:00', 'Z').replace(' ', 'T');

        // Attempt 1: Standard Construction (Optimistic)
        let date = new Date(normalized);
        if (!isNaN(date.getTime())) return date;

        // Attempt 2: Truncate microseconds (6 digits) to milliseconds (3 digits)
        // Regex: Replace .123456... with .123
        // Also handles potential Z at the end
        let clean = normalized.replace(/(\.\d{3})\d+(Z?)$/, '$1$2');
        date = new Date(clean);
        if (!isNaN(date.getTime())) return date;

        // Attempt 3: The "Nuclear Option" - Substring to seconds precision
        // Safely extract YYYY-MM-DDTHH:mm:ss (19 chars) and force UTC
        if (normalized.length >= 19) {
            const truncated = normalized.substring(0, 19);
            date = new Date(truncated + 'Z');
            if (!isNaN(date.getTime())) return date;
        }

        return null;
    } catch (e) {
        console.error('Date Parsing Fatal Error:', e);
        return null;
    }
};

const RecentActivity = ({ timeIntervals = [], isWorking = false, isOnBreak = false, breakStartTime = null }) => {
    // Helper to format time (e.g. 10:30)
    const formatLapTime = (dateString) => {
        if (!dateString) return '';
        // Use robust parser
        const date = parseBackendDate(dateString);
        return date
            ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '--:--';
    };

    // Helper for duration display
    const formatDurationExact = (seconds) => {
        if (!seconds && seconds !== 0) return '0h 0m 0s';
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h}h ${m}m ${s}s`;
    };

    return (
        <Card className="border-0 shadow-sm mb-8 overflow-hidden bg-white">
            <div className="p-6" style={{ backgroundColor: 'white' }}>
                <div className="mb-4 flex items-center justify-between">
                    <div>
                        <h4 className="text-lg font-bold mb-1" style={{ color: COLORS.BURGUNDY }}>Time Laps - Today's Activity</h4>
                        <p className="text-sm opacity-70" style={{ color: COLORS.BURGUNDY }}>
                            Total intervals: {timeIntervals.length + (isWorking ? 1 : 0)}
                        </p>
                    </div>
                </div>

                <div className="space-y-3">
                    {(() => {
                        // Create a combined list of work intervals and calculated breaks
                        const combined = [];
                        timeIntervals.forEach((interval, idx) => {
                            // Add work interval
                            combined.push({
                                ...interval,
                                displayType: 'work',
                                displayIndex: idx + 1
                            });

                            // Calculate break between this and next interval
                            if (idx < timeIntervals.length - 1) {
                                const nextInterval = timeIntervals[idx + 1];
                                // Use robust parser!
                                const breakStart = parseBackendDate(interval.endTime) || new Date();
                                const breakEnd = parseBackendDate(nextInterval.startTime) || new Date();
                                const breakDuration = Math.floor((breakEnd - breakStart) / 1000);

                                // User wants to see ALL breaks (even short ones)
                                if (breakDuration > 0) {
                                    combined.push({
                                        id: `break-${interval.id}-${nextInterval.id}`,
                                        startTime: interval.endTime, // Pass raw, let display parser handle it
                                        endTime: nextInterval.startTime,
                                        type: 'break',
                                        displayType: 'break',
                                        duration: breakDuration
                                    });
                                }
                            }
                        });

                        // Logic for Live Break
                        if (isOnBreak && breakStartTime) {
                            const breakStart = new Date(breakStartTime);
                            const now = new Date();
                            const diff = Math.floor((now - breakStart) / 1000);

                            combined.push({
                                id: 'live-break',
                                startTime: breakStartTime,
                                endTime: null,
                                type: 'break',
                                displayType: 'break',
                                duration: diff,
                                isLive: true
                            });
                        }

                        if (combined.length === 0 && !isWorking) {
                            return (
                                <div className="text-center py-12 text-slate-400">
                                    <p>No activity yet today</p>
                                </div>
                            );
                        }

                        return combined.map((item, idx) => {
                            // Use robust parser for backend dates
                            let startTime = parseBackendDate(item.startTime);
                            let endTime = item.endTime ? parseBackendDate(item.endTime) : (item.isLive ? new Date() : null);

                            // Robust fallback for invalid dates
                            // Fallback if parsing fails
                            if (!startTime) {
                                startTime = new Date();
                            }
                            if (!endTime) endTime = new Date();

                            let duration = item.displayType === 'break'
                                ? item.duration
                                : Math.floor((endTime - startTime) / 1000);

                            // Prevent negative durations
                            if (duration < 0) duration = 0;

                            if (item.displayType === 'break') {
                                // Break display
                                return (
                                    <div
                                        key={item.id}
                                        className={`p-4 rounded-xl border-2 shadow-sm transition-all ${item.isLive ? 'animate-pulse' : ''}`}
                                        style={{
                                            backgroundColor: item.isLive ? COLORS.BURGUNDY : '#EAE8E2', // Sandstone-ish
                                            borderColor: item.isLive ? COLORS.BURGUNDY : '#D6D3C8',
                                            color: item.isLive ? 'white' : '#5C5C5C'
                                        }}
                                    >
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center`}
                                                    style={{ backgroundColor: item.isLive ? 'rgba(255,255,255,0.2)' : '#D6D3C8', color: item.isLive ? 'white' : '#5C5C5C' }}>
                                                    ☕
                                                </div>
                                                <div>
                                                    <p className="font-semibold text-sm">
                                                        {formatLapTime(item.startTime)}
                                                        {' → '}
                                                        {item.endTime ? formatLapTime(item.endTime) : 'Now'}
                                                    </p>
                                                    <p className="text-xs opacity-80">
                                                        {item.isLive ? 'Active Break' : 'Break Period'}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-lg font-bold tabular-nums">
                                                    {formatDurationExact(item.duration)}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            } else {
                                // Work Interval display
                                return (
                                    <div
                                        key={item.id}
                                        className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all group"
                                    >
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                {/* Visual Fix: Light Sandstone bg with Burgundy text to reduce heaviness */}
                                                <div className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm transition-colors"
                                                    style={{ backgroundColor: '#F5F4F0', color: COLORS.BURGUNDY }}>
                                                    {item.displayIndex}
                                                </div>
                                                <div>
                                                    <p className="font-semibold text-slate-800 text-sm">
                                                        {item.taskTitles && item.taskTitles.length > 0 ? item.taskTitles.join(', ') : 'General Work'}
                                                    </p>
                                                    <p className="text-xs text-slate-400">
                                                        {formatLapTime(item.startTime)}
                                                        {' → '}
                                                        {item.endTime ? formatLapTime(item.endTime) : 'Now'}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                {/* Visual Fix: Use heavy slate/burgundy for contrast but not "too colourful" */}
                                                <p className="text-lg font-bold text-slate-700">
                                                    {formatDurationExact(duration)}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            }
                        });
                    })()}
                </div>
            </div>
        </Card>
    );
};

export default RecentActivity;
