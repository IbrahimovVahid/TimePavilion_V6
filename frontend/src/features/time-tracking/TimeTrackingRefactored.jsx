import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTimeTracking } from './hooks/useTimeTracking';
import { useTaskSelection } from './hooks/useTaskSelection';
import { useSession } from './hooks/useSession';
import { useTeamData } from './hooks/useTeamData';
import { useMyTimeData } from './hooks/useMyTimeData';

// Components
import Sidebar from '../../components/Sidebar';
// Lazy load components with standard default export
const TimeClockTab = lazy(() => import('./components/TimeClockTab'));
const TeamOverviewTab = lazy(() => import('./components/TeamOverviewTab'));

// UI
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { useToast } from '../../hooks/use-toast';
import { Clock, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';

// Chart Registration (Still needed at root level for global registration just in case, or move to TeamOverview)
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, ArcElement, Title, Tooltip as ChartTooltip, Legend as ChartLegend, Filler } from 'chart.js';
import zoomPlugin from 'chartjs-plugin-zoom';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, ArcElement, Title, ChartTooltip, ChartLegend, Filler, zoomPlugin);

const TimeTrackingRefactored = () => {
    const { user } = useAuth();
    const { toast } = useToast();
    const { t } = useTranslation();

    // Admin/Owner check
    const isVahid = user?.email === 'vahid.ibrahimov@gmail.com' || user?.role === 'admin';

    // Custom Hooks
    const timer = useTimeTracking(user);
    const taskSelection = useTaskSelection();
    const session = useSession(user, timer, taskSelection);

    // Data Hooks
    const teamData = useTeamData(user);
    const myTimeData = useMyTimeData(user);

    // Local UI state
    const [activeTab, setActiveTab] = useState('time-clock');
    const [isFinalizeMode, setIsFinalizeMode] = useState(false);
    const [now, setNow] = useState(new Date());

    useEffect(() => {
        const intervalId = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(intervalId);
    }, []);

    // Sync selected tasks from timer only while user is actively in a session.
    // When idle, keep selection clean for a fresh Start flow.
    useEffect(() => {
        if (taskSelection.loading) return;

        if (timer.isWorking || timer.isOnBreak) {
            taskSelection.selectTasks(timer.currentTaskIds || []);
        } else {
            taskSelection.clearSelection();
        }
    }, [timer.currentTaskIds, timer.isWorking, timer.isOnBreak, taskSelection.loading]);

    if (!user) return <div className="flex items-center justify-center h-screen">Loading user...</div>;

    return (
        <div className="flex h-screen bg-[#E0DDD2]/20">
            <Sidebar />
            <div className="flex-1 overflow-auto p-4 md:p-8">
                <div className="max-w-7xl mx-auto">
                    {/* Header */}
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
                        <div>
                            <h1 className="text-3xl font-bold text-[#2C3E50] tracking-tight">Time Tracking</h1>
                            <p className="text-slate-500 mt-1">Track your work hours beautifully</p>
                        </div>

                        <div className="flex items-center gap-4">
                            <div className="bg-white px-4 py-2 rounded-xl shadow-sm border border-slate-200">
                                <div className="text-xs text-slate-400 font-semibold uppercase">Current Time</div>
                                <div className="text-xl font-bold text-slate-700 font-mono">
                                    {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
                                </div>
                            </div>
                        </div>
                    </div>

                    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                        {/* Enhanced Tab Navigation */}
                        {!isFinalizeMode && (
                            <div className="flex justify-center mb-8">
                                <div className="inline-flex gap-2 p-1.5 bg-[#F5F4F0] rounded-full shadow-inner border border-stone-200/50">
                                    <button
                                        onClick={() => setActiveTab('time-clock')}
                                        onMouseDown={(e) => e.preventDefault()}
                                        className={`
                                        relative px-6 py-2.5 rounded-full font-semibold text-sm transition-all duration-300 flex items-center gap-2
                                        outline-none focus:outline-none focus-visible:outline-none ring-0 focus:ring-0 focus-visible:ring-0
                                        ${activeTab === 'time-clock'
                                                ? 'bg-[#481619] text-[#E0DDD2] shadow-md transform scale-105'
                                                : 'text-[#481619]/60 hover:text-[#481619] hover:bg-[#481619]/5'
                                            }
                                        `}
                                    >
                                        <Clock className="w-4 h-4" />
                                        <span>My Time</span>
                                    </button>

                                    <button
                                        onClick={() => setActiveTab('team-overview')}
                                        onMouseDown={(e) => e.preventDefault()}
                                        className={`
                                        relative px-6 py-2.5 rounded-full font-semibold text-sm transition-all duration-300 flex items-center gap-2
                                        outline-none focus:outline-none focus-visible:outline-none ring-0 focus:ring-0 focus-visible:ring-0
                                        ${activeTab === 'team-overview'
                                                ? 'bg-[#481619] text-[#E0DDD2] shadow-md transform scale-105'
                                                : 'text-[#481619]/60 hover:text-[#481619] hover:bg-[#481619]/5'
                                            }
                                        `}
                                    >
                                        <Users className="w-4 h-4" />
                                        <span>Team Overview</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Hidden default list to make Tabs work */}
                        <TabsList className="hidden">
                            <TabsTrigger value="time-clock">Time Clock</TabsTrigger>
                            <TabsTrigger value="team-overview">Team Overview</TabsTrigger>
                        </TabsList>

                        {/* Content */}
                        {/* Content */}
                        <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading tab...</div>}>
                            <TabsContent value="time-clock">
                                <TimeClockTab
                                    user={user}
                                    timer={timer}
                                    session={session}
                                    taskSelection={taskSelection}
                                    myTimeData={myTimeData}
                                    onFinalizeModeChange={setIsFinalizeMode}
                                />
                            </TabsContent>

                            <TabsContent value="team-overview">
                                <TeamOverviewTab
                                    teamData={teamData}
                                    currentUser={user}
                                    isVahid={isVahid}
                                />
                            </TabsContent>
                        </Suspense>
                    </Tabs>
                </div>
            </div>
        </div>
    );
};

export default TimeTrackingRefactored;
