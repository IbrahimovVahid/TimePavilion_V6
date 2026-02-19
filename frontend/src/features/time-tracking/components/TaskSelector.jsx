import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Badge } from '../../../components/ui/badge';
import { Checkbox } from '../../../components/ui/checkbox';
import { ScrollArea } from '../../../components/ui/scroll-area';
import { Search, ChevronDown, ChevronRight, Briefcase } from 'lucide-react';
import CreateTaskDialog from '../../../components/tasks/modals/CreateTaskDialog';
import { taskV2API } from '../../../services/taskV2Firebase';
import { generateWeeks } from '../../../utils/taskWeeks';

const NestedTask = ({ task, level = 0, selectedTaskIds, onToggleTask, searchQuery }) => {
    const [isExpanded, setIsExpanded] = useState(searchQuery?.length > 0);
    const isSelected = selectedTaskIds.includes(task.id);
    const subtasks = task.subtasks || [];
    const hasSubtasks = subtasks.length > 0;

    // If search is active, only show if title matches OR children match
    const matchesSearch = !searchQuery ||
        task.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (task.text && task.text.toLowerCase().includes(searchQuery.toLowerCase()));

    // Filter children for search
    const visibleSubtasks = subtasks.filter(st => {
        if (!searchQuery) return true;
        const matchesSelf = st.text?.toLowerCase().includes(searchQuery.toLowerCase()) || st.title?.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesChildren = st.subtasks?.some(child =>
            child.text?.toLowerCase().includes(searchQuery.toLowerCase()) || child.title?.toLowerCase().includes(searchQuery.toLowerCase())
        );
        return matchesSelf || matchesChildren;
    });

    if (searchQuery && !matchesSearch && visibleSubtasks.length === 0) return null;

    return (
        <div className="flex flex-col">
            <div
                className={`group flex items-start gap-3 p-2.5 rounded-lg cursor-pointer transition-all ${isSelected
                    ? 'bg-[#481619]/5 border border-[#481619]/10'
                    : 'hover:bg-slate-50 border border-transparent'
                    }`}
                style={{ marginLeft: `${level * 20}px` }}
                onClick={(e) => {
                    e.stopPropagation();
                    onToggleTask(task.id);
                }}
            >
                <div
                    className="flex items-center justify-center w-5 h-7"
                    onClick={(e) => {
                        if (hasSubtasks) {
                            e.stopPropagation();
                            setIsExpanded(!isExpanded);
                        }
                    }}
                >
                    {hasSubtasks && (
                        isExpanded ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                    )}
                </div>

                <Checkbox
                    checked={isSelected}
                    className={`mt-1.5 border-slate-300 ${isSelected ? 'bg-[#481619] border-[#481619]' : ''}`}
                    onCheckedChange={() => onToggleTask(task.id)}
                    onClick={(e) => e.stopPropagation()}
                />

                <div className="flex-1 min-w-0 py-0.5">
                    <div className={`text-sm font-bold leading-tight truncate ${isSelected ? 'text-[#481619]' : 'text-slate-800'}`}>
                        {task.title || task.text}
                    </div>
                    {(task.status || task.description) && level === 0 && (
                        <div className="flex items-center gap-2 mt-0.5">
                            {task.status && (
                                <Badge variant="ghost" className="p-0 text-[10px] uppercase text-slate-400 font-bold">
                                    {task.status}
                                </Badge>
                            )}
                            {task.description && (
                                <span className="text-[10px] text-slate-400 line-clamp-1 italic truncate">
                                    • {task.description}
                                </span>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {(isExpanded || (searchQuery && visibleSubtasks.length > 0)) && visibleSubtasks.length > 0 && (
                <div className="flex flex-col">
                    {visibleSubtasks.map(subtask => (
                        <NestedTask
                            key={subtask.id}
                            task={subtask}
                            level={level + 1}
                            selectedTaskIds={selectedTaskIds}
                            onToggleTask={onToggleTask}
                            searchQuery={searchQuery}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};

const TaskSelector = ({ statuses = [], tasks = [], streams = [], selectedTaskIds = [], onToggleTask }) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedBuckets, setExpandedBuckets] = useState({ current: true, other: false });
    const [expandedStreams, setExpandedStreams] = useState({});

    // Create Task State
    const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
    const [selectedStreamForNewTask, setSelectedStreamForNewTask] = useState(null);

    const phases = ['Phase A', 'Phase B', 'Phase C', 'Phase D'];
    const normalizePhase = (phaseValue) => String(phaseValue || '').toLowerCase().replace('phase', '').trim();

    const currentPhaseName = useMemo(() => {
        const phaseFromCalendar = phases.find((phaseName) =>
            generateWeeks(phaseName).some((week) => week.isCurrent)
        );
        if (phaseFromCalendar) return phaseFromCalendar;

        const firstPhaseWithStreams = phases.find((phaseName) =>
            streams.some((stream) => normalizePhase(stream.phase) === normalizePhase(phaseName))
        );
        return firstPhaseWithStreams || 'Phase B';
    }, [streams]);

    const currentWeekTokens = useMemo(() => {
        const tokens = new Set();

        const currentWeek = generateWeeks(currentPhaseName).find((w) => w.isCurrent);
        if (currentWeek) {
            if (currentWeek.id) tokens.add(String(currentWeek.id).toLowerCase());
            if (currentWeek.label) tokens.add(String(currentWeek.label).toLowerCase());
            if (currentWeek.number !== undefined && currentWeek.number !== null) {
                const num = String(currentWeek.number).toLowerCase();
                tokens.add(`week ${num}`);
                tokens.add(`week-${num}`);
            }
        }

        // Legacy support for old week ids like week-<n>-2025
        const now = new Date();
        const phaseBStart = new Date(2025, 11, 1);
        const dayMs = 24 * 60 * 60 * 1000;
        const normalizedNow = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const normalizedStart = new Date(phaseBStart.getFullYear(), phaseBStart.getMonth(), phaseBStart.getDate());
        const daysSinceStart = Math.floor((normalizedNow - normalizedStart) / dayMs);
        if (daysSinceStart >= 0) {
            const currentWeekNum = Math.floor(daysSinceStart / 7) + 1;
            tokens.add(`week-${currentWeekNum}-2025`);
            tokens.add(`week ${currentWeekNum}`);
            tokens.add(`week-${currentWeekNum}`);
        }

        return Array.from(tokens);
    }, [currentPhaseName]);

    const isCurrentWeekTask = (task) => {
        const rawWeeks = [task.week, ...(Array.isArray(task.weeks) ? task.weeks : [])]
            .filter(Boolean)
            .map((w) => String(w).toLowerCase().trim());

        // If task has no week metadata, keep it in Current Week bucket for quick access.
        if (rawWeeks.length === 0) return true;

        return rawWeeks.some((weekValue) =>
            currentWeekTokens.some((token) =>
                weekValue === token || weekValue.includes(token) || token.includes(weekValue)
            )
        );
    };

    const handleCreateTask = async (taskData) => {
        try {
            const taskId = await taskV2API.addTask({
                ...taskData,
                createdAt: new Date().toISOString(),
                subtasks: []
            });
            // Automatically select the new task
            if (taskId) {
                onToggleTask(taskId);
            }
        } catch (error) {
            console.error("Failed to create task from selector:", error);
        }
    };

    // Grouping logic:
    // - Current Week Tasks: only active phase + current-week tasks
    // - Others: only tasks from other phases (not different weeks of the active phase)
    const groupedByBucket = useMemo(() => {
        const phaseStreams = streams.filter(
            (stream) => normalizePhase(stream.phase) === normalizePhase(currentPhaseName)
        );
        const otherPhaseStreams = streams.filter(
            (stream) => normalizePhase(stream.phase) && normalizePhase(stream.phase) !== normalizePhase(currentPhaseName)
        );
        const activePhaseStreamIds = new Set(phaseStreams.map((stream) => String(stream.id)));
        const otherPhaseStreamIds = new Set(otherPhaseStreams.map((stream) => String(stream.id)));

        const buildActivePhaseCurrentWeek = () => {
            const streamGroups = phaseStreams
                .map((stream) => {
                    const streamTasks = tasks.filter((task) => {
                        const inActivePhase = activePhaseStreamIds.has(String(task.streamId));
                        return inActivePhase && isCurrentWeekTask(task);
                    });
                    return { ...stream, tasks: streamTasks };
                })
                .filter((stream) => stream.tasks.length > 0 || !searchQuery);

            const generalTasks = tasks.filter((task) => !task.streamId && isCurrentWeekTask(task));
            if (generalTasks.length > 0) {
                streamGroups.push({
                    id: 'general-stream',
                    title: 'General Tasks',
                    tasks: generalTasks,
                });
            }
            return streamGroups;
        };

        const buildOtherPhases = () => {
            return otherPhaseStreams
                .map((stream) => {
                    const streamTasks = tasks.filter((task) => otherPhaseStreamIds.has(String(task.streamId)));
                    return { ...stream, tasks: streamTasks };
                })
                .filter((stream) => stream.tasks.length > 0 || !searchQuery);
        };

        return {
            current: buildActivePhaseCurrentWeek(),
            other: buildOtherPhases(),
        };
    }, [streams, tasks, searchQuery, currentPhaseName, currentWeekTokens]);

    const toggleBucket = (bucketKey) => {
        setExpandedBuckets((prev) => ({ ...prev, [bucketKey]: !prev[bucketKey] }));
    };

    const toggleStream = (streamKey) => {
        setExpandedStreams((prev) => ({ ...prev, [streamKey]: !prev[streamKey] }));
    };

    const hasAnyResults = Object.values(groupedByBucket).some((bucketStreams) =>
        bucketStreams.some((stream) => stream.tasks.length > 0)
    );

    return (
        <Card className="flex flex-col bg-white border-slate-200 shadow-sm rounded-2xl overflow-hidden">
            <CardHeader className="pb-3 bg-slate-50/50">
                <CardTitle className="text-lg flex items-center justify-between font-bold text-slate-800">
                    <div className="flex items-center gap-2">
                        <Briefcase className="w-5 h-5 text-[#481619]" />
                        <span>Work Selection</span>
                        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
                            {currentPhaseName}
                        </span>
                    </div>
                    <Badge className="bg-[#481619] text-[#E0DDD2] border-0 font-bold px-3">
                        {selectedTaskIds.length} Active
                    </Badge>
                </CardTitle>
                <div className="flex flex-col gap-2 mt-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                            placeholder="Search your tasks, subtasks or streams..."
                            className="pl-10 h-10 bg-white border-slate-200 rounded-xl focus:ring-[#481619]"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                </div>
            </CardHeader>
            <CardContent className="flex-1 overflow-hidden p-0">
                <ScrollArea className="h-[420px] md:h-[500px]">
                    <div className="space-y-1 pb-8">
                        {[
                            { key: 'current', label: 'Current Week Tasks', data: groupedByBucket.current },
                            { key: 'other', label: 'Other', data: groupedByBucket.other },
                        ].map((bucket) => {
                            const taskCount = bucket.data.reduce((sum, stream) => sum + stream.tasks.length, 0);

                            const isBucketExpanded = searchQuery.length > 0 ? true : (expandedBuckets[bucket.key] ?? false);

                            if (taskCount === 0 && searchQuery.length === 0) return null;

                            return (
                                <div key={bucket.key} className="flex flex-col border-b border-slate-100">
                                    <div
                                        className="bg-[#F5F4F0] px-4 py-2.5 flex items-center justify-between cursor-pointer sticky top-0 z-20 hover:bg-[#EBE7DD] transition-colors"
                                        onClick={() => toggleBucket(bucket.key)}
                                    >
                                        <div className="flex items-center gap-2">
                                            {isBucketExpanded ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronRight className="h-4 w-4 text-slate-500" />}
                                            <span className="text-xs font-black uppercase tracking-widest text-slate-700">{bucket.label}</span>
                                        </div>
                                        <Badge variant="outline" className="text-[10px] bg-white text-slate-500 border-slate-200">{taskCount}</Badge>
                                    </div>

                                    {isBucketExpanded && bucket.data.map((phase) => {
                                        const stream = phase;
                                        const streamKey = `${bucket.key}:${stream.id}`;
                                        const isStreamExpanded = expandedStreams[streamKey] ?? (bucket.key === 'current' || searchQuery.length > 0);
                                        if (stream.tasks.length === 0 && searchQuery) return null;

                                        return (
                                            <div key={streamKey} className="flex flex-col border-b border-slate-50">
                                                <div
                                                    className="px-6 py-3 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors group"
                                                    onClick={() => toggleStream(streamKey)}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-1.5 h-1.5 rounded-full bg-[#481619]/40" />
                                                        {isStreamExpanded ? <ChevronDown className="h-4 w-4 text-[#481619]/60" /> : <ChevronRight className="h-4 w-4 text-[#481619]/60" />}
                                                        <span className="text-sm font-bold text-slate-700">{stream.title}</span>
                                                    </div>
                                                    <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-400 border-slate-100">
                                                        {stream.tasks.length}
                                                    </Badge>
                                                </div>

                                                {isStreamExpanded && (
                                                    <div className="px-4 pb-2 space-y-0.5">
                                                        {stream.tasks.map((task) => (
                                                            <NestedTask
                                                                key={task.id}
                                                                task={task}
                                                                selectedTaskIds={selectedTaskIds}
                                                                onToggleTask={onToggleTask}
                                                                searchQuery={searchQuery}
                                                            />
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            );
                        })}

                        {!hasAnyResults && searchQuery && (
                            <div className="text-center py-12 text-slate-400">
                                <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <Search className="w-8 h-8 opacity-20" />
                                </div>
                                <p className="font-medium">No results for "{searchQuery}"</p>
                            </div>
                        )}
                    </div>
                </ScrollArea>
                <CreateTaskDialog
                    open={isCreateTaskOpen}
                    onClose={() => setIsCreateTaskOpen(false)}
                    onCreate={handleCreateTask}
                    streamId={selectedStreamForNewTask}
                />
            </CardContent>
        </Card>
    );
};

export default TaskSelector;
