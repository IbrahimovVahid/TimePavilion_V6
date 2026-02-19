import { useState, useCallback } from 'react';
import { doc, updateDoc, getDoc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useToast } from '../../../hooks/use-toast';
import { taskAPI, timeTrackingAPI } from '../../../services/api';
import { useBreakAutoSave } from './useBreakAutoSave';

export const useSession = (user, timer, taskSelection) => {
    const { toast } = useToast();

    // Dialog visibility states
    const [showStartDialog, setShowStartDialog] = useState(false);
    const [showResumeDialog, setShowResumeDialog] = useState(false);
    const [showBreakDialog, setShowBreakDialog] = useState(false);
    const [showDoneDialog, setShowDoneDialog] = useState(false);

    const handleStartWork = async (taskIds) => {
        if (!taskIds || taskIds.length === 0) {
            toast({ title: "Error", description: "Please select at least one task.", variant: "destructive" });
            return;
        }
        await timer.startWork(taskIds);
        setShowStartDialog(false);
    };

    const handlePauseWork = async () => {
        await timer.pauseWork();
        setShowBreakDialog(true); // Or just show break state
    };

    const handleResumeWork = async (taskIds) => {
        // Logic: "It needs to ask again what tasks are you doing, if hes still doing same tasks"
        // This is handled by the UI calling this with selected tasks
        await timer.resumeWork(taskIds);
        setShowResumeDialog(false);
    };

    const handleDoneWork = () => {
        // Open Done Modal
        setShowDoneDialog(true);
    };

    const handleResetWork = async () => {
        // Stops work immediately without saving
        await timer.stopWork();
        setShowDoneDialog(false); // Ensure dialog is closed if open
        toast({ title: "Timer Reset", description: "Session data has been discarded." });
    };

    const saveSession = async ({ tasksData, sessionNotes, customDuration }) => {
        try {
            const now = new Date();
            const start = timer.currentSessionStart ? new Date(timer.currentSessionStart) : now;
            const uploadedSessionFiles = [];

            // Handle file conversions and associations
            const updatedTasksData = await Promise.all(tasksData.map(async (task) => {
                const imageUrls = [];
                const newAttachments = [];

                // Use session START time for ID stability across retries, not 'now'
                // This prevents new IDs being generated if save is retried
                const sessionTimeLabel = start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }).replace(':', '');
                const sessionDateLabel = start.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit' }).replace('/', '');
                const sessionGroupId = `SSN-${sessionTimeLabel}-${sessionDateLabel}`; // e.g. SSN-0900-1902

                if (task.images && task.images.length > 0) {
                    for (let i = 0; i < task.images.length; i++) {
                        const file = task.images[i];
                        try {
                            // Use backend API to upload (bypasses 403 client error and 1MB Firestore limit)
                            const uploadResult = await taskAPI.uploadFile(file);
                            const fileUrl = uploadResult.fileUrl;

                            imageUrls.push(fileUrl);
                            uploadedSessionFiles.push({
                                fileUrl,
                                fileName: file.name || `Session File ${i + 1}`
                            });

                            // Deterministic naming: SSN-HHMM-DDMM (1/3)
                            // This allows us to detect duplicates
                            const fileName = `${sessionGroupId} (${i + 1}/${task.images.length})`;

                            newAttachments.push({
                                id: Date.now() + Math.random(), // Unique ID for React keys
                                url: fileUrl,
                                name: fileName, // Logical ID for deduplication
                                sessionGroupId: sessionGroupId,
                                uploadedBy: user.name || user.displayName || 'User',
                                uploadedAt: now.toISOString(),
                                type: file.type || (file.name?.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'image/png'),
                                context: task.rootTaskId ? `Subtask: ${task.taskTitle}` : 'Main Task'
                            });
                        } catch (uploadError) {
                            console.error("Error processing file:", file.name, uploadError);
                        }
                    }
                }

                // --- Task V2 Synchronization ---
                const targetTaskId = task.rootTaskId || task.taskId;

                console.log(`[SessionSave] Processing Task:`, {
                    originalId: task.taskId,
                    targetId: targetTaskId,
                    imagesCount: imageUrls.length
                });

                if (targetTaskId && !targetTaskId.toString().includes('temp')) {
                    try {
                        const taskRef = doc(db, 'taskv2_tasks', targetTaskId);

                        // 1. Fetch current document to enable prepending (arrayUnion only appends)
                        const taskDoc = await getDoc(taskRef);

                        if (taskDoc.exists() && newAttachments.length > 0) {
                            const currentAttachments = taskDoc.data().attachments || [];

                            // 2. Filter out duplicates based on our deterministic naming strategy
                            // If an attachment with this sessionGroupId and name exists, skip it
                            const uniqueNewAttachments = newAttachments.filter(newAtt =>
                                !currentAttachments.some(curr => curr.name === newAtt.name)
                            );

                            if (uniqueNewAttachments.length > 0) {
                                // 3. Prepend ONLY unique new attachments (newest first)
                                const updatedAttachments = [...uniqueNewAttachments, ...currentAttachments];

                                await updateDoc(taskRef, {
                                    attachments: updatedAttachments,
                                    updatedAt: now.toISOString()
                                });
                                console.log(`[SessionSave] SUCCESSFULLY synced and PREPENDED ${uniqueNewAttachments.length} unique attachments to task ${targetTaskId}`);
                            } else {
                                console.log(`[SessionSave] All attachments already synced for task ${targetTaskId} (Session: ${sessionGroupId})`);
                            }
                        } else {
                            // No doc or no attachments? Just log
                            if (!taskDoc.exists()) console.warn(`[SessionSave] Task doc ${targetTaskId} not found`);
                        }
                    } catch (syncError) {
                        console.error(`[SessionSave] FAILED to sync task data to global board:`, syncError);
                    }
                } else {
                    console.warn(`[SessionSave] SKIPPING sync: Task ID missing or temp. ID: ${task.taskId}`);
                }

                // Return updated task data for the session record
                return {
                    ...task,
                    image: imageUrls[0] || null,
                    images: imageUrls,
                };
            }));

            // Flatten all images into a session-level files array
            const allFiles = updatedTasksData.reduce((acc, task) => [...acc, ...(task.images || [])], []);

            // Calculation fix
            let totalSeconds;
            if (typeof customDuration === 'number') {
                totalSeconds = customDuration;
            } else {
                const currentDuration = timer.currentSessionStart ? (now - start) / 1000 : 0;
                totalSeconds = timer.accumulatedTime + currentDuration;
            }

            const employeeId = user.id || user.uid;
            const employeeName = user.name || user.displayName || 'User';
            const clockIn = start.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
            const clockOut = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
            const date = start.toISOString().split('T')[0];
            const hoursWorked = parseFloat((totalSeconds / 3600).toFixed(4));
            const sessionTitle = updatedTasksData.length === 1
                ? (updatedTasksData[0]?.taskTitle || updatedTasksData[0]?.title || 'General Work')
                : `Work Session (${updatedTasksData.length} tasks)`;
            const intervals = timer.timeIntervals || [];

            // Use audited backend flow instead of direct Firestore write.
            const createdSession = await timeTrackingAPI.clockIn({
                employeeId,
                employeeName,
                clockIn,
                clockInFull: start.toISOString(),
                date,
                taskTitle: sessionTitle,
                locationTrail: [],
                timeIntervals: intervals
            });

            await timeTrackingAPI.clockOut(
                createdSession.id,
                clockOut,
                now.toISOString().split('T')[0],
                hoursWorked,
                now.toISOString(),
                [],
                intervals
            );

            let savedSession = await timeTrackingAPI.updateDayEnd(
                createdSession.id,
                sessionNotes || '',
                [],
                null,
                null,
                [],
                intervals,
                false
            );

            // Preserve session-level files in the same audited session record.
            for (const file of uploadedSessionFiles) {
                savedSession = await timeTrackingAPI.addFile(
                    createdSession.id,
                    file.fileUrl,
                    file.fileName,
                    employeeName
                );
            }

            // Keep durationSeconds for UI precision while still using audited backend flow.
            savedSession = await timeTrackingAPI.updateSession(createdSession.id, {
                durationSeconds: totalSeconds,
                additionalTasks: updatedTasksData,
                files: savedSession?.files || allFiles
            });

            await timer.stopWork();

            setShowDoneDialog(false);
            toast({ title: "Success", description: "Session saved and synced successfully." });
            return savedSession;

        } catch (error) {
            console.error("Error saving session:", error);
            toast({ title: "Error", description: "Failed to save session.", variant: "destructive" });
            return null;
        }
    };

    const handleAutoSaveSession = useCallback(async () => {
        console.log("Auto-saving session due to long break...");
        try {
            const totalSeconds = timer.accumulatedTime || 0;
            const hours = totalSeconds / 3600;
            if (hours < 0.167) {
                toast({
                    title: "Break Time Exceeded",
                    description: "Break exceeded 180 minutes but not enough work time to save (minimum 10 minutes required)"
                });
                await timer.stopWork();
                return;
            }

            const now = new Date();
            const clockOutStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
            const clockOutDateStr = now.toISOString().split('T')[0];

            // Last completed interval start is the best source while on break.
            const firstIntervalStart = timer.timeIntervals?.[0]?.startTime ? new Date(timer.timeIntervals[0].startTime) : null;
            const start = firstIntervalStart || new Date();
            const clockInStr = start.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
            const dateStr = start.toISOString().split('T')[0];
            const intervals = timer.timeIntervals || [];
            const lapsCount = intervals.length;
            const sessionTitle = lapsCount > 0
                ? `Auto-Saved Work Session (${lapsCount} lap${lapsCount !== 1 ? 's' : ''})`
                : 'Auto-Saved Work Session';

            const newSession = await timeTrackingAPI.clockIn({
                employeeId: user.id,
                employeeName: user.name || user.displayName || 'User',
                clockIn: clockInStr,
                date: dateStr,
                taskTitle: sessionTitle,
                locationTrail: [],
                timeIntervals: intervals
            });

            await timeTrackingAPI.clockOut(
                newSession.id,
                clockOutStr,
                clockOutDateStr,
                parseFloat(hours.toFixed(4)),
                now.toISOString(),
                [],
                intervals
            );

            await timeTrackingAPI.updateDayEnd(
                newSession.id,
                'Auto-saved: Break exceeded 180 minutes. Please add detailed summary later.',
                [],
                null,
                null,
                [],
                intervals,
                true
            );

            // Remove duplicate autosaves from the same date if any.
            try {
                const existingSessions = await timeTrackingAPI.getAll(user.id, dateStr, 7, false);
                const sessionsToDelete = (existingSessions || []).filter(s => {
                    if (s.id === newSession.id || s.date !== dateStr || !s.summary) return false;
                    return (
                        s.summary.includes('Auto-saved: Break exceeded 90 minutes') ||
                        s.summary.includes('Auto-saved: Break exceeded 180 minutes') ||
                        s.summary.includes('Auto-saved: Break exceeded 210 minutes')
                    );
                });

                for (const sessionToDelete of sessionsToDelete) {
                    await timeTrackingAPI.delete(sessionToDelete.id);
                }
            } catch (cleanupError) {
                console.warn('Auto-save cleanup skipped:', cleanupError);
            }

            await timer.stopWork();
            window.dispatchEvent(new CustomEvent('time-tracking:autosave-complete'));

            toast({
                title: "Session Auto-Saved",
                description: `Saved ${Math.floor(totalSeconds / 3600)}h ${Math.floor((totalSeconds % 3600) / 60)}m of work. Break exceeded 180 minutes.`,
                variant: "destructive"
            });
        } catch (error) {
            console.error("Auto-save failed", error);
            toast({ title: "Error", description: "Failed to auto-save session.", variant: "destructive" });
        }
    }, [timer, user.id, user.name, user.displayName, toast]);

    useBreakAutoSave({
        isOnBreak: timer.isOnBreak,
        breakStartTime: timer.breakStartTime,
        onThresholdReached: handleAutoSaveSession
    });

    return {
        showStartDialog, setShowStartDialog,
        showResumeDialog, setShowResumeDialog,
        showBreakDialog, setShowBreakDialog,
        showDoneDialog, setShowDoneDialog,
        handleStartWork,
        handlePauseWork,
        handleResumeWork,
        handleDoneWork,
        handleResetWork,
        saveSession
    };
};
