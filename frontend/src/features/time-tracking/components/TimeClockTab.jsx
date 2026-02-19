import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Play, Coffee, CheckCircle2, Clock, RotateCcw, Upload, Check, Plus } from 'lucide-react';
import TaskSelector from './TaskSelector';
import StatsCards from './StatsCards';
import RecentActivity from './RecentActivity';
import SessionHistoryTable from './SessionHistoryTable';
import DoneModal from './modals/DoneModal';
import CompleteSessionView from './CompleteSessionView';
import SessionDetailModal from './modals/SessionDetailModal';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import { useToast } from '../../../hooks/use-toast';
import { useSessionHistory } from '../hooks/useSessionHistory';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Textarea } from '../../../components/ui/textarea';
import { timeTrackingAPI } from '../../../services/api';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "../../../components/ui/alert-dialog";

export default function TimeClockTab({ user, timer, session, taskSelection, myTimeData, onFinalizeModeChange }) {
    const { toast } = useToast();
    const history = useSessionHistory(user);
    const canManageSessions = user?.id === 'user-vahid' ||
        user?.email === 'vahid.ibrahimov@gmail.com' ||
        user?.role === 'admin' ||
        user?.isAdmin;
    const [selectedSession, setSelectedSession] = useState(null);
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [isResuming, setIsResuming] = useState(false);
    const [isCompleting, setIsCompleting] = useState(false);
    const [showSelectorInIdle, setShowSelectorInIdle] = useState(false);
    const [showManageTasksDialog, setShowManageTasksDialog] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editSessionData, setEditSessionData] = useState(null);

    useEffect(() => {
        onFinalizeModeChange?.(isCompleting);
        return () => onFinalizeModeChange?.(false);
    }, [isCompleting, onFinalizeModeChange]);

    // Brand Palette
    const COLORS = {
        BURGUNDY: '#481619',
        SANDSTONE: '#E0DDD2',
        BLUE_VELVET: '#6078EA',
    };

    // Helpers
    const formatTimer = (totalSeconds) => {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    };

    const formatDuration = (totalSeconds) => {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        return `${hours}h ${minutes}m`;
    };

    // Derived State - robustly handle subtasks by using titles from timer state
    const activeTasks = (timer.currentTaskIds || []).map((id, index) => ({
        id: id,
        title: (timer.currentTaskTitles && timer.currentTaskTitles[index]) || 'Untitled Task',
        // Try to find status from selection if available (optional enhancement)
        status: 'in-progress'
    }));

    const [frozenTime, setFrozenTime] = useState(null);

    // --- Handlers ---
    const handleStartClick = () => {
        // Always start with a clean selection state.
        taskSelection.clearSelection();
        setShowSelectorInIdle(true);
    };

    const handleConfirmStart = async () => {
        if (taskSelection.selectedTaskIds.length === 0) {
            toast({ title: "Select Tasks", description: "Please select at least one task to start.", variant: "destructive" });
            return;
        }
        await session.handleStartWork(taskSelection.getSelectedTasks());
        setShowSelectorInIdle(false);
    };

    const handleConfirmResume = async () => {
        if (taskSelection.selectedTaskIds.length === 0) {
            toast({ title: "Select Tasks", description: "Please confirm tasks to resume.", variant: "destructive" });
            return;
        }
        await session.handleResumeWork(taskSelection.getSelectedTasks());
        setIsResuming(false);
    };

    const handleDoneClick = () => {
        // Freeze the time immediately to avoid "miscalculation" while filling notes
        setFrozenTime(timer.getDisplayTime());
        setIsCompleting(true);
    };

    const handleCancelCompletion = () => {
        setFrozenTime(null);
        setIsCompleting(false);
    };

    const handleDiscardSession = async () => {
        if (window.confirm("Are you sure you want to discard this session? All untracked progress will be lost.")) {
            await session.handleResetWork();
            taskSelection.clearSelection(); // NEW: Reset selection on discard
            setIsCompleting(false);
            setFrozenTime(null);
        }
    };

    const handleSessionSave = async (data) => {
        // Use frozenTime if available to ensure total accuracy
        const finalData = {
            ...data,
            customDuration: frozenTime // We'll need to update saveSession to accept this if it doesn't already
        };
        const savedSession = await session.saveSession(finalData);
        if (savedSession) {
            history.insertSession(savedSession);
        }

        // Reset state for new session
        taskSelection.clearSelection(); // NEW: Reset selection for fresh start

        if (myTimeData && myTimeData.refreshMyData) {
            myTimeData.refreshMyData();
        }
        history.refreshSessions();
        setIsCompleting(false);
        setFrozenTime(null);
    };

    const handleSessionClick = (sessionData) => {
        setSelectedSession(sessionData);
        setShowDetailModal(true);
    };

    const handleSessionEdit = (sessionData) => {
        if (!canManageSessions) {
            toast({ title: "Access Denied", description: "Only admin can edit sessions.", variant: "destructive" });
            return;
        }
        // Prepare data for editing, calculating H/M from total duration
        const totalSeconds = sessionData.durationSeconds || Math.round((sessionData.duration || 0) * 3600);
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);

        setEditSessionData({
            ...sessionData,
            durationHours: h,
            durationMinutes: m
        });
        setIsEditing(true);
    };

    const handleSessionDelete = async (sessionId) => {
        if (!canManageSessions) {
            toast({ title: "Access Denied", description: "Only admin can delete sessions.", variant: "destructive" });
            return;
        }
        await history.deleteSession(sessionId);
        if (myTimeData && myTimeData.refreshMyData) {
            myTimeData.refreshMyData();
        }
    };

    const handleApproveAutoSave = async (sessionId) => {
        if (!canManageSessions) return;
        try {
            await timeTrackingAPI.approveAutoSave(sessionId);
            toast({ title: "Approved", description: "Auto-save warning has been cleared." });
            history.refreshSessions();
        } catch (error) {
            console.error("Error approving auto-save warning:", error);
            toast({ title: "Error", description: "Failed to clear auto-save warning.", variant: "destructive" });
        }
    };

    const handleSessionUpdated = (updatedSession) => {
        if (!updatedSession?.id) return;
        setSelectedSession(updatedSession);
        history.refreshSessions();
    };

    const handleSaveEdit = async () => {
        if (!editSessionData) return;
        try {
            // Recalculate duration from edited hours/minutes
            const newDurationSeconds = (parseInt(editSessionData.durationHours) || 0) * 3600 +
                (parseInt(editSessionData.durationMinutes) || 0) * 60;

            const updatePayload = {
                summary: editSessionData.summary,
                clockIn: editSessionData.clockIn,
                clockOut: editSessionData.clockOut,
                durationSeconds: newDurationSeconds,
                duration: parseFloat((newDurationSeconds / 3600).toFixed(4)),
                // date: editSessionData.date, // If we allow editing date
            };

            await timeTrackingAPI.updateSession(editSessionData.id, updatePayload);
            toast({ title: "Session Updated", description: "The work record has been updated successfully." });
            setIsEditing(false);
            setEditSessionData(null);
            history.refreshSessions();
        } catch (error) {
            console.error("Error updating session:", error);
            toast({ title: "Update Failed", description: "Failed to save session changes.", variant: "destructive" });
        }
    };

    // --- Views ---
    if (isCompleting) {
        return (
            <CompleteSessionView
                tasks={taskSelection.getSelectedTasks()}
                timer={timer}
                frozenTime={frozenTime}
                onSave={handleSessionSave}
                onCancel={handleCancelCompletion}
                onDiscard={handleDiscardSession}
            />
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {!timer.isWorking ? (
                /* 1. Idle View (Not Working) */
                <>
                    {/* Main Action Area */}
                    <Card className="border-0 shadow-lg bg-white/80 backdrop-blur-sm">
                        <CardContent className="p-12 text-center">
                            <div className="text-center space-y-6">
                                <div className="inline-block p-8 rounded-3xl" style={{ backgroundColor: '#F5F4F0' }}>
                                    <Clock className="w-20 h-20" style={{ color: COLORS.BURGUNDY }} />
                                </div>
                                <h2 className="text-3xl font-bold text-gray-900">Ready to Work?</h2>
                                <p className="text-gray-500 text-lg">Start tracking your time and boost productivity</p>

                                {!showSelectorInIdle ? (
                                    <Button
                                        onClick={handleStartClick}
                                        size="lg"
                                        className="gap-3 h-16 px-12 text-lg shadow-xl"
                                        style={{ backgroundColor: COLORS.BURGUNDY, color: COLORS.SANDSTONE }}
                                    >
                                        <Play className="w-6 h-6 fill-current" />
                                        Start Work
                                    </Button>
                                ) : (
                                    <div className="w-full max-w-2xl mx-auto animate-in slide-in-from-bottom-4 duration-300">
                                        <div className="mb-6 text-left">
                                            <h3 className="text-lg font-semibold mb-2">What are you working on?</h3>
                                            <TaskSelector
                                                statuses={taskSelection.statuses}
                                                tasks={taskSelection.tasks}
                                                streams={taskSelection.streams}
                                                selectedTaskIds={taskSelection.selectedTaskIds}
                                                onToggleTask={taskSelection.toggleTaskSelection}
                                            />
                                        </div>
                                        <div className="flex gap-4 justify-center">
                                            <Button variant="outline" size="lg" onClick={() => {
                                                taskSelection.clearSelection();
                                                setShowSelectorInIdle(false);
                                            }}>Cancel</Button>
                                            <Button size="lg" className="bg-green-600 hover:bg-green-700 min-w-[200px]" onClick={handleConfirmStart}>
                                                Confirm & Start
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Stats Row */}
                    <StatsCards stats={myTimeData.stats} />

                    {/* History (Time Laps) */}
                    <RecentActivity
                        timeIntervals={timer.timeIntervals}
                        isWorking={false}
                        isOnBreak={timer.isOnBreak}
                        breakStartTime={timer.breakStartTime}
                    />

                    {/* Session History Table */}
                    <SessionHistoryTable
                        sessions={history.sessions}
                        loading={history.loading}
                        hasMore={history.hasMore}
                        onLoadMore={history.loadMore}
                        onSessionClick={handleSessionClick}
                        onEdit={handleSessionEdit}
                        onDelete={handleSessionDelete}
                        onApproveAutoSave={handleApproveAutoSave}
                        isAdmin={canManageSessions}
                    />
                </>
            ) : (
                /* 2. Active View (Working) */
                <>
                    <Card className="mb-8 border-0 shadow-xl bg-white">
                        <CardContent className="p-8">
                            <div className="space-y-8">
                                {/* Hero Timer Container */}
                                <div className="relative py-10 px-6 rounded-3xl overflow-hidden transition-all duration-500 shadow-inner"
                                    style={{
                                        backgroundColor: !timer.isOnBreak ? COLORS.BURGUNDY : COLORS.SANDSTONE,
                                        boxShadow: !timer.isOnBreak ? 'inset 0 0 40px rgba(0,0,0,0.2)' : 'none'
                                    }}>

                                    {/* Status Pill - Top Center */}
                                    <div className="flex justify-center mb-8">
                                        <div className="inline-flex items-center gap-3 px-5 py-2.5 rounded-full shadow-md transition-colors duration-300"
                                            style={{
                                                backgroundColor: !timer.isOnBreak ? COLORS.SANDSTONE : COLORS.BURGUNDY,
                                                color: !timer.isOnBreak ? COLORS.BURGUNDY : '#ffffff'
                                            }}>
                                            <div className="relative flex h-3 w-3">
                                                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${!timer.isOnBreak ? 'bg-[#481619]' : 'bg-white'}`}></span>
                                                <span className={`relative inline-flex rounded-full h-3 w-3 ${!timer.isOnBreak ? 'bg-[#481619]' : 'bg-white'}`}></span>
                                            </div>
                                            <span className="font-bold tracking-wide text-sm uppercase">
                                                {!timer.isOnBreak ? 'Working' : 'Break Time'}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Main Timer Display */}
                                    <div className="relative z-10 flex justify-center items-baseline">
                                        <div className="text-[6rem] leading-none font-bold tabular-nums tracking-tight transition-all duration-300 select-none"
                                            style={{ color: !timer.isOnBreak ? COLORS.SANDSTONE : COLORS.BURGUNDY }}>
                                            {formatTimer(timer.isOnBreak ? timer.breakElapsedTime : timer.getDisplayTime())}
                                        </div>
                                    </div>

                                    {/* Secondary Stats - Below Timer */}
                                    {/* Secondary Stats - Below Timer */}
                                    <div className="flex justify-center gap-8 mt-6 font-medium"
                                        style={{ color: !timer.isOnBreak ? COLORS.SANDSTONE : COLORS.BURGUNDY, opacity: 0.9 }}>
                                        <div className="flex flex-col items-center">
                                            <span className="text-xs uppercase tracking-wider opacity-70">Total Today</span>
                                            <span className="text-xl tabular-nums">{formatDuration(timer.getDisplayTime())}</span>
                                        </div>
                                        <div className="w-px bg-current opacity-20"></div>
                                        <div className="flex flex-col items-center">
                                            <span className="text-xs uppercase tracking-wider opacity-70">Intervals</span>
                                            <span className="text-xl tabular-nums">{(timer.timeIntervals?.length || 0) + (!timer.isOnBreak ? 1 : 0)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Show tasks during work or break - Premium Design */}
                                {activeTasks.length > 0 && (
                                    <div className="max-w-2xl mx-auto mb-4">
                                        <div className="flex items-center justify-between mb-3">
                                            <h3 className="text-sm font-semibold text-slate-600">
                                                {timer.isOnBreak ? 'Tasks on Break' : 'Working On'}
                                            </h3>
                                            {!timer.isOnBreak && (
                                                <Button
                                                    onClick={() => setShowManageTasksDialog(!showManageTasksDialog)}
                                                    size="sm"
                                                    variant="outline"
                                                    className="gap-2 text-xs border-slate-300 hover:bg-slate-50"
                                                >
                                                    <Plus className="w-3 h-3" />
                                                    Manage
                                                </Button>
                                            )}
                                        </div>

                                        {/* Manage Tasks Expansion */}
                                        {showManageTasksDialog && !timer.isOnBreak && (
                                            <div className="mb-4 text-left border rounded-lg p-4 bg-slate-50">
                                                <h4 className="text-sm font-semibold mb-2">Update Tasks</h4>
                                                <TaskSelector
                                                    statuses={taskSelection.statuses}
                                                    tasks={taskSelection.tasks}
                                                    streams={taskSelection.streams}
                                                    selectedTaskIds={taskSelection.selectedTaskIds}
                                                    onToggleTask={taskSelection.toggleTaskSelection}
                                                />
                                                <div className="mt-2 text-right">
                                                    <Button size="sm" onClick={async () => {
                                                        // Just saving the selection as new active tasks
                                                        // Logic to update active tasks in backend might be needed here if specific endpoint exists
                                                        // For now, we assume `taskSelection` updates trigger necessary state changes or we use `resumeWork` style update
                                                        await session.handleResumeWork(taskSelection.getSelectedTasks()); // Re-confirms task selection
                                                        setShowManageTasksDialog(false);
                                                    }}>Done</Button>
                                                </div>
                                            </div>
                                        )}

                                        <div className="rounded-2xl p-4 border border-slate-100 bg-slate-50">
                                            <div className="space-y-3">
                                                {activeTasks.map((task) => (
                                                    <div key={task.id} className={`rounded-xl p-3 ${timer.isOnBreak
                                                        ? 'bg-white/80 border border-orange-100'
                                                        : 'bg-white border border-slate-100 shadow-sm'
                                                        }`}>
                                                        {/* Task Header */}
                                                        <div className="flex items-center justify-between">
                                                            <div className="flex items-center gap-3">
                                                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center`}
                                                                    style={{
                                                                        backgroundColor: COLORS.BURGUNDY,
                                                                        color: COLORS.SANDSTONE
                                                                    }}>
                                                                    <Play className="w-3.5 h-3.5 fill-current" />
                                                                </div>
                                                                <div className="flex-1 min-w-0">
                                                                    <span className="font-semibold text-sm text-slate-800 break-words">
                                                                        {task.title}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <button
                                                                className={`p-2 rounded-lg transition-all hover:bg-slate-200`}
                                                                style={{ color: COLORS.BURGUNDY }}
                                                                title="Upload Files"
                                                            >
                                                                <Upload className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="flex gap-4 justify-center pt-4">
                                    {/* Pause/Resume/Stop Buttons */}
                                    {!timer.isOnBreak ? (
                                        <Button
                                            onClick={session.handlePauseWork}
                                            size="lg"
                                            className="gap-3 h-16 px-10 text-lg shadow-lg hover:-translate-y-0.5 transition-all duration-300 font-bold"
                                            style={{ backgroundColor: COLORS.SANDSTONE, color: COLORS.BURGUNDY }}
                                        >
                                            <Coffee className="w-6 h-6" />
                                            Take Break
                                        </Button>
                                    ) : (
                                        <Button
                                            onClick={async () => {
                                                // Always open task selector on resume to confirm tasks
                                                setIsResuming(true);
                                            }}
                                            size="lg"
                                            className="gap-3 h-16 px-10 text-lg shadow-lg hover:-translate-y-0.5 transition-all duration-300 font-bold"
                                            style={{ backgroundColor: COLORS.BURGUNDY, color: COLORS.SANDSTONE }}
                                        >
                                            <Play className="w-6 h-6" />
                                            Resume Work
                                        </Button>
                                    )}

                                    <Button
                                        onClick={handleDoneClick}
                                        size="lg"
                                        variant="outline"
                                        className="gap-3 h-16 px-10 text-lg border-2 shadow-sm transition-all duration-300 font-bold hover:text-white"
                                        style={{
                                            backgroundColor: '#F5F4F0', // Light Sandstone default
                                            color: COLORS.BURGUNDY,
                                            borderColor: COLORS.BURGUNDY,
                                        }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.backgroundColor = COLORS.BURGUNDY;
                                            e.currentTarget.style.color = 'white';
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.backgroundColor = '#F5F4F0';
                                            e.currentTarget.style.color = COLORS.BURGUNDY;
                                        }}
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
                                        className="gap-2 text-xs opacity-60 hover:opacity-100 hover:bg-red-50"
                                        style={{ color: COLORS.BURGUNDY }}
                                    >
                                        <RotateCcw className="w-4 h-4" />
                                        Reset Timer
                                    </Button>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Stats Row at bottom */}
                    <StatsCards stats={myTimeData.stats} />

                    {/* History (Time Laps) */}
                    <RecentActivity
                        timeIntervals={timer.timeIntervals}
                        isWorking={true}
                        isOnBreak={timer.isOnBreak}
                        breakStartTime={timer.breakStartTime}
                    />

                    {/* Session History Table */}
                    <SessionHistoryTable
                        sessions={history.sessions}
                        loading={history.loading}
                        hasMore={history.hasMore}
                        onLoadMore={history.loadMore}
                        onSessionClick={handleSessionClick}
                        onEdit={handleSessionEdit}
                        onDelete={handleSessionDelete}
                        onApproveAutoSave={handleApproveAutoSave}
                        isAdmin={canManageSessions}
                    />
                </>
            )}

            {/* Modals - Outside conditional content to ensure they stay mounted */}
            <DoneModal
                open={session.showDoneDialog}
                onOpenChange={session.setShowDoneDialog}
                tasks={taskSelection.getSelectedTasks()}
                onSave={handleSessionSave}
            />

            <SessionDetailModal
                open={showDetailModal}
                onOpenChange={setShowDetailModal}
                session={selectedSession}
                onEdit={handleSessionEdit}
                canEdit={canManageSessions}
                currentUser={user}
                onSessionUpdated={handleSessionUpdated}
            />

            <Dialog open={isResuming} onOpenChange={setIsResuming}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Resume Work</DialogTitle>
                    </DialogHeader>
                    <TaskSelector
                        statuses={taskSelection.statuses}
                        tasks={taskSelection.tasks}
                        streams={taskSelection.streams}
                        selectedTaskIds={taskSelection.selectedTaskIds}
                        onToggleTask={taskSelection.toggleTaskSelection}
                    />
                    <div className="flex justify-end gap-2 mt-4">
                        <Button variant="outline" onClick={() => setIsResuming(false)}>Cancel</Button>
                        <Button onClick={handleConfirmResume}>Resume</Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Custom Reset Confirmation Dialog */}
            <AlertDialog open={showResetConfirm} onOpenChange={setShowResetConfirm}>
                <AlertDialogContent className="border-l-4 border-red-500 max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-red-600 flex items-center gap-2 text-xl">
                            ⚠️ Confirm Session Reset
                        </AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-3 pt-2 text-slate-700">
                                <p className="font-medium text-base">Are you sure you want to completely discard your current session?</p>
                                <div className="bg-red-50 p-4 rounded-lg border border-red-100">
                                    <p className="text-red-900 font-bold mb-2 uppercase text-xs tracking-wider">Warning: Permanent Data Loss</p>
                                    <ul className="list-disc pl-5 space-y-1 text-sm text-red-800">
                                        <li>All work intervals and active timers</li>
                                        <li>All recorded break times</li>
                                        <li>Today's accumulated progress</li>
                                    </ul>
                                </div>
                                <p className="font-semibold text-gray-900">This action cannot be undone.</p>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-4">
                        <AlertDialogCancel className="border-slate-300 hover:bg-slate-50">Keep Session</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-red-600 hover:bg-red-700 text-white font-bold shadow-md px-6"
                            onClick={async () => {
                                await session.handleResetWork();
                                setShowResetConfirm(false);
                            }}
                        >
                            Yes, Discard Everything
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Edit Session Dialog */}
            <Dialog open={isEditing} onOpenChange={setIsEditing}>
                <DialogContent className="max-w-xl rounded-[2.5rem] border-0 shadow-3xl p-8">
                    <DialogHeader>
                        <DialogTitle className="text-3xl font-black text-slate-900 tracking-tight">Edit Session Record</DialogTitle>
                    </DialogHeader>
                    {editSessionData && (
                        <div className="space-y-6 pt-6">
                            <div className="space-y-3">
                                <Label className="text-xs font-black text-slate-400 uppercase tracking-widest pl-1">Session Description</Label>
                                <Textarea
                                    value={editSessionData.summary || ''}
                                    onChange={(e) => setEditSessionData({ ...editSessionData, summary: e.target.value })}
                                    placeholder="Briefly describe what was accomplished..."
                                    className="rounded-2xl border-slate-100 bg-slate-50 min-h-[120px] focus:ring-burgundy/10 text-slate-700 font-medium leading-relaxed"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-3">
                                    <Label className="text-xs font-black text-slate-400 uppercase tracking-widest pl-1">Clock In Time</Label>
                                    <Input
                                        type="time"
                                        value={editSessionData.clockIn || ''}
                                        onChange={(e) => setEditSessionData({ ...editSessionData, clockIn: e.target.value })}
                                        className="rounded-xl border-slate-100 bg-slate-50 h-12 font-bold focus:border-burgundy/20"
                                    />
                                </div>
                                <div className="space-y-3">
                                    <Label className="text-xs font-black text-slate-400 uppercase tracking-widest pl-1">Clock Out Time</Label>
                                    <Input
                                        type="time"
                                        value={editSessionData.clockOut || ''}
                                        onChange={(e) => setEditSessionData({ ...editSessionData, clockOut: e.target.value })}
                                        className="rounded-xl border-slate-100 bg-slate-50 h-12 font-bold focus:border-burgundy/20"
                                    />
                                </div>
                            </div>

                            <div className="bg-slate-50/50 p-6 rounded-[2rem] border border-slate-100/50">
                                <Label className="text-xs font-black text-slate-400 uppercase tracking-widest pl-1 mb-4 block">Session Duration</Label>
                                <div className="grid grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <div className="relative">
                                            <Input
                                                type="number"
                                                min="0"
                                                value={editSessionData.durationHours}
                                                onChange={(e) => setEditSessionData({ ...editSessionData, durationHours: e.target.value })}
                                                className="rounded-xl border-slate-100 bg-white h-12 font-bold pr-10"
                                            />
                                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-300 uppercase">hrs</span>
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <div className="relative">
                                            <Input
                                                type="number"
                                                min="0"
                                                max="59"
                                                value={editSessionData.durationMinutes}
                                                onChange={(e) => setEditSessionData({ ...editSessionData, durationMinutes: e.target.value })}
                                                className="rounded-xl border-slate-100 bg-white h-12 font-bold pr-10"
                                            />
                                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-300 uppercase">min</span>
                                        </div>
                                    </div>
                                </div>
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-4 text-center opacity-60">
                                    Manual adjustment overrides calculated time
                                </p>
                            </div>

                            <div className="flex justify-end gap-3 pt-4">
                                <Button
                                    variant="outline"
                                    onClick={() => setIsEditing(false)}
                                    className="rounded-2xl border-slate-100 font-bold uppercase text-[10px] tracking-widest h-12 px-6"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    onClick={handleSaveEdit}
                                    className="rounded-2xl bg-[#481619] hover:bg-[#3d1215] text-white font-bold uppercase text-[10px] tracking-widest h-12 px-10 shadow-lg shadow-burgundy/10"
                                >
                                    Save Record
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
