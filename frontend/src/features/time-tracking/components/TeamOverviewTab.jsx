import React, { useRef, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Users, TrendingUp, PieChart as PieChartIcon, AlertTriangle } from 'lucide-react';
import { Line as LineChart, Doughnut as DoughnutChart } from 'react-chartjs-2';
import { prepareTeamActivityChartData, prepareMemberDistributionChartData, getTeamActivityChartOptions, CHART_COLORS } from '../utils/chartHelpers';
import DayDetailModal from './modals/DayDetailModal';
import MemberDetailModal from './modals/MemberDetailModal';
// import { useToast } from '../../../hooks/use-toast'; // If needed for row clicks

export const TeamOverviewTab = ({ teamData, currentUser, viewingUserId, setViewingUserId, setViewingUserName, setViewingSessionLaps, isVahid }) => {
    const chartRef = useRef(null);
    // Local state for charts
    const [selectedMonth, setSelectedMonth] = useState(new Date());
    const [showDayDetailDialog, setShowDayDetailDialog] = useState(false);
    const [selectedDayData, setSelectedDayData] = useState(null);
    const [showMemberDetailDialog, setShowMemberDetailDialog] = useState(false);
    const [selectedMemberDetail, setSelectedMemberDetail] = useState(null);

    // Props destructuring for easier access
    const { allUsers, teamOverviewStats, activeWorkStates, allTeamSessions } = teamData;
    const UI = {
        burgundy: '#481619',
        burgundyDark: '#2f0f12',
        sandstone: '#F5F4F0',
        slate: '#334155'
    };

    const monthInputValue = `${selectedMonth.getFullYear()}-${String(selectedMonth.getMonth() + 1).padStart(2, '0')}`;
    const flaggedMembers = (allUsers || []).filter((member) => member.redFlag);

    // --- Chart Data Preparation ---
    const prepareTeamActivityData = useMemo(() => {
        return prepareTeamActivityChartData(allTeamSessions, activeWorkStates);
    }, [allTeamSessions, activeWorkStates]);

    const prepareMemberDistributionData = useMemo(() => {
        return prepareMemberDistributionChartData(allTeamSessions, allUsers, selectedMonth, activeWorkStates);
    }, [allTeamSessions, allUsers, selectedMonth, activeWorkStates]);

    const chartOptions = useMemo(() => {
        return getTeamActivityChartOptions(prepareTeamActivityData, allTeamSessions, (data) => {
            setSelectedDayData(data);
            setShowDayDetailDialog(true);
        });
    }, [prepareTeamActivityData, allTeamSessions]);

    const getSessionDateString = (session) => {
        return session?.date || (session?.clockInFull ? session.clockInFull.split('T')[0] : null);
    };

    const openMemberDetailForMonth = (memberId, chartColor) => {
        const member = allUsers.find(u => u.id === memberId);
        if (!member) return;

        const monthStart = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1);
        const monthEnd = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0);
        monthStart.setHours(0, 0, 0, 0);
        monthEnd.setHours(23, 59, 59, 999);

        const memberSessions = allTeamSessions.filter((s) => {
            if (s.employeeId !== memberId) return false;
            const ds = getSessionDateString(s);
            if (!ds) return false;
            const d = new Date(`${ds}T00:00:00`);
            if (Number.isNaN(d.getTime())) return false;
            return d >= monthStart && d <= monthEnd;
        });

        const totalHours = memberSessions.reduce((sum, s) => {
            if (typeof s.durationSeconds === 'number') return sum + (s.durationSeconds / 3600);
            return sum + (s.duration || 0);
        }, 0);

        const totalMonth = (prepareMemberDistributionData?.datasets?.[0]?.data || []).reduce((a, b) => a + b, 0);
        const pct = totalMonth > 0 ? Math.round((totalHours / totalMonth) * 100) : 0;

        setSelectedMemberDetail({
            name: member.name,
            hours: totalHours || 0,
            percentage: pct,
            totalSessions: memberSessions.length,
            sessions: memberSessions,
            color: chartColor
        });
        setShowMemberDetailDialog(true);
    };

    // Handle Row Click
    const handleRowClick = (member) => {
        // Logic from original:
        // If Vahid: Change viewing context
        // If others: Show dialog (but we need the dialog state lifted or passed down? 
        // For now, let's implement the chart-click detail view logic as a fallback or just specific member detail

        const memberStats = teamOverviewStats.find(s => s.employeeId === member.id);
        const memberSessions = allTeamSessions.filter(s => s.employeeId === member.id);

        // Calculate totals manually if needed or use stats
        const totalHours = memberSessions.reduce((sum, s) => sum + (s.duration || 0), 0);

        const colorIndex = allUsers.findIndex(u => u.id === member.id) % CHART_COLORS.length;

        setSelectedMemberDetail({
            name: member.name,
            hours: memberStats?.totalHours || totalHours || 0,
            percentage: 0, // Recalc if needed
            totalSessions: memberSessions.length,
            sessions: memberSessions,
            color: CHART_COLORS[colorIndex]
        });
        setShowMemberDetailDialog(true);
    };

    return (
        <div className="space-y-8">
            {flaggedMembers.length > 0 && (
                <Card className="border border-red-200 bg-red-50 shadow-sm">
                    <CardContent className="px-5 py-4">
                        <div className="flex items-start gap-3">
                            <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5" />
                            <div>
                                <p className="text-sm font-semibold text-red-700">
                                    Team Red Flag Alert ({flaggedMembers.length})
                                </p>
                                <p className="text-sm text-red-700/90">
                                    {flaggedMembers.map((m) => m.name).join(', ')}
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Team Activity Chart */}
                <Card className="shadow-lg border border-[#E0DDD2] overflow-hidden bg-white hover:shadow-xl transition-all duration-300 rounded-2xl">
                    <CardHeader className="border-b bg-[#F5F4F0]/60 border-[#E0DDD2]">
                        <CardTitle className="flex items-center gap-2 text-gray-800">
                            <TrendingUp className="w-5 h-5" style={{ color: UI.burgundy }} />
                            Team Activity
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 h-[400px]">
                        {prepareTeamActivityData ? (
                            <div className="h-full w-full relative">
                                <LineChart ref={chartRef} data={prepareTeamActivityData} options={chartOptions} />
                            </div>
                        ) : (
                            <div className="flex items-center justify-center h-full text-gray-500">Loading chart data...</div>
                        )}
                    </CardContent>
                </Card>

                {/* Member Distribution Chart */}
                <Card className="shadow-lg border border-[#E0DDD2] overflow-hidden bg-white hover:shadow-xl transition-all duration-300 rounded-2xl">
                    <CardHeader className="border-b bg-[#F5F4F0]/60 border-[#E0DDD2]">
                        <div className="flex items-center justify-between gap-3">
                            <CardTitle className="flex items-center gap-2 text-gray-800">
                                <PieChartIcon className="w-5 h-5" style={{ color: UI.burgundy }} />
                                Member Distribution
                            </CardTitle>
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Month</span>
                                <input
                                    type="month"
                                    value={monthInputValue}
                                    onChange={(e) => {
                                        const [year, month] = e.target.value.split('-').map(Number);
                                        if (!year || !month) return;
                                        setSelectedMonth(new Date(year, month - 1, 1));
                                    }}
                                    className="h-9 rounded-lg border border-[#D8DDE5] bg-white px-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#B4454E]/20"
                                />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-8 bg-white h-[400px] overflow-y-auto">
                        {prepareMemberDistributionData ? (
                            <div className="flex flex-col md:flex-row items-center gap-8 h-full">
                                <div className="relative w-64 h-64 flex-shrink-0">
                                    <DoughnutChart data={prepareMemberDistributionData} options={{
                                        responsive: true,
                                        maintainAspectRatio: false,
                                        plugins: { legend: { display: false } },
                                        cutout: '70%',
                                        onClick: (_, elements) => {
                                            if (!elements?.length) return;
                                            const index = elements[0].index;
                                            const memberId = prepareMemberDistributionData.memberIds?.[index];
                                            const color = prepareMemberDistributionData.datasets?.[0]?.backgroundColor?.[index];
                                            if (memberId) openMemberDetailForMonth(memberId, color);
                                        }
                                    }} />
                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                        <div className="text-sm text-slate-500 font-semibold uppercase tracking-wide">Total</div>
                                        <div className="text-2xl font-bold" style={{ color: UI.burgundy }}>
                                            {prepareMemberDistributionData.datasets[0].data.reduce((a, b) => a + b, 0).toFixed(0)}h
                                        </div>
                                    </div>
                                </div>
                                <div className="flex-1 space-y-2 w-full">
                                    {prepareMemberDistributionData.labels.map((name, index) => {
                                        const hours = prepareMemberDistributionData.datasets[0].data[index];
                                        const color = prepareMemberDistributionData.datasets?.[0]?.backgroundColor?.[index];
                                        const memberId = prepareMemberDistributionData.memberIds?.[index];
                                        return (
                                            <button
                                                key={`${name}-${index}`}
                                                type="button"
                                                onClick={() => memberId && openMemberDetailForMonth(memberId, color)}
                                                className="w-full flex items-center justify-between text-sm p-2 rounded-lg hover:bg-[#F5F4F0] transition-colors text-left"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }}></div>
                                                    <span className="text-slate-700">{name}</span>
                                                </div>
                                                <span className="font-bold text-slate-800">{hours.toFixed(1)}h</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-center justify-center h-full text-gray-500">Loading chart data...</div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Team Work Overview Table */}
            <Card className="mb-8 border border-[#E0DDD2] shadow-xl overflow-hidden rounded-2xl">
                <div className="p-8 border-b border-[#EADFD5]" style={{ background: 'linear-gradient(125deg, #FFF9F5 0%, #F8EFE7 100%)' }}>
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-3xl font-bold text-[#5B1A1D] flex items-center gap-3">
                                <Users className="w-8 h-8 text-[#B4454E]" />
                                Team Work Overview
                            </h3>
                            <p className="text-[#7A5A4D] mt-2 text-lg">Real-time tracking of team performance</p>
                        </div>
                        <div className="bg-white rounded-2xl p-4 border border-[#E7D7C8] shadow-sm">
                            <div className="text-center">
                                <p className="text-[#8A6A5A] text-sm">Team Members</p>
                                <p className="text-[#5B1A1D] text-3xl font-bold">{allUsers.length}</p>
                            </div>
                        </div>
                    </div>
                </div>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-[#F5F4F0] border-y border-[#E0DDD2]">
                                <tr>
                                    <th className="px-6 py-4 text-left text-xs font-black text-[#481619] uppercase tracking-wider">Employee</th>
                                    <th className="px-6 py-4 text-left text-xs font-black text-[#481619] uppercase tracking-wider">Today's Hours</th>
                                    <th className="px-6 py-4 text-left text-xs font-black text-[#481619] uppercase tracking-wider">This Week</th>
                                    <th className="px-6 py-4 text-left text-xs font-black text-[#481619] uppercase tracking-wider">This Month</th>
                                    <th className="px-6 py-4 text-left text-xs font-black text-[#481619] uppercase tracking-wider">Total Hours</th>
                                    <th className="px-6 py-4 text-left text-xs font-black text-[#481619] uppercase tracking-wider">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9]">
                                {allUsers.length === 0 && (
                                    <tr>
                                        <td colSpan="6" className="px-6 py-8 text-center text-gray-500">
                                            No team members found.
                                        </td>
                                    </tr>
                                )}
                                {allUsers.map((member) => {
                                    // Get backend-calculated stats for this member
                                    const memberStats = teamOverviewStats.find(s => s.employeeId === member.id) || {
                                        todayHours: 0,
                                        last7DaysHours: 0,
                                        last30DaysHours: 0,
                                        totalSessions: 0,
                                        totalHours: 0,
                                        sessionsMissingFiles: 0,
                                        yearlyHours: 0
                                    };

                                    // Check if user is currently working (live state)
                                    const liveWorkState = activeWorkStates[member.id];
                                    const isCurrentlyWorking = liveWorkState?.isWorking === true;
                                    const isOnBreak = liveWorkState?.isOnBreak === true;

                                    // Calculate ENTIRE current session time (all laps + current lap)
                                    let currentSessionMinutes = 0;
                                    if (isCurrentlyWorking && liveWorkState) {
                                        // Include accumulated time from all previous laps in this session
                                        const accumulatedTime = liveWorkState.accumulatedTime || 0;
                                        currentSessionMinutes = Math.floor(accumulatedTime / 60);

                                        // Add time from current active lap (since last resume)
                                        if (liveWorkState.currentSessionStart) {
                                            const sessionStart = new Date(liveWorkState.currentSessionStart);
                                            const currentLapMinutes = Math.floor((Date.now() - sessionStart.getTime()) / 1000 / 60);
                                            // Handle potential negative if clock askew, though rare in this client-side calc
                                            if (currentLapMinutes > 0) currentSessionMinutes += currentLapMinutes;
                                        }
                                    }

                                    // For on break: show accumulated time from all laps (unsaved work)
                                    let unsavedWorkMinutes = 0;
                                    if (isOnBreak && liveWorkState) {
                                        const accumulatedTime = liveWorkState.accumulatedTime || 0;
                                        unsavedWorkMinutes = Math.floor(accumulatedTime / 60);
                                    }

                                    // Total today = saved sessions + current entire session (all laps)
                                    // memberStats.todayHours is presumably from saved sessions
                                    const totalTodayHours = (memberStats.todayHours || 0) + (unsavedWorkMinutes / 60) + (currentSessionMinutes / 60);

                                    const isActiveToday = totalTodayHours > 0 || isCurrentlyWorking || isOnBreak;

                                    return (
                                        <tr
                                            key={member.id}
                                            onClick={() => handleRowClick(member)}
                                            className={`
                                                hover:bg-[#F5F4F0]/70
                                                transition-all duration-200 cursor-pointer
                                                border-b border-gray-100
                                                ${viewingUserId === member.id ? 'bg-[#F5F4F0] border-l-4 shadow-sm' : ''}
                                            `}
                                            style={viewingUserId === member.id ? { borderLeftColor: UI.burgundy } : undefined}
                                        >
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="relative">
                                                        {member.avatar ? (
                                                            <img
                                                                src={member.avatar}
                                                                alt={member.name}
                                                                className={`w-10 h-10 rounded-full object-cover border-2 ${isCurrentlyWorking ? 'border-green-500' :
                                                                    isActiveToday ? 'border-[#481619]' :
                                                                        'border-gray-400'
                                                                    }`}
                                                            />
                                                        ) : (
                                                            <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 bg-slate-100 text-slate-500 font-bold ${isCurrentlyWorking ? 'border-green-500' : 'border-gray-400'
                                                                }`}>
                                                                {member.name.charAt(0)}
                                                            </div>
                                                        )}
                                                        {isCurrentlyWorking && (
                                                            <div className="absolute -top-1 -right-1 w-4 h-4 bg-green-400 rounded-full animate-pulse border-2 border-white"></div>
                                                        )}
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <p className="font-bold text-gray-900">{member.name}</p>
                                                            {member.redFlag && (
                                                                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                                                                    <AlertTriangle className="w-3 h-3" />
                                                                    RED FLAG
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <p className="text-xs text-gray-500">{member.department || 'Employee'}</p>
                                                            {/* Warning pill */}
                                                            {memberStats.sessionsMissingFiles > 0 && (isVahid || member.id === currentUser?.id) && (
                                                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FFF4E5] rounded-full border border-amber-200/50 shadow-sm">
                                                                    <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></div>
                                                                    <span className="text-xs font-medium text-amber-800">
                                                                        {memberStats.sessionsMissingFiles} file{memberStats.sessionsMissingFiles !== 1 ? 's' : ''}
                                                                    </span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex flex-col gap-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className={`text-lg font-bold ${isCurrentlyWorking ? 'text-green-600' : isActiveToday ? 'text-[#481619]' : 'text-gray-400'}`}>
                                                            {totalTodayHours > 0 ? (
                                                                <>
                                                                    {Math.floor(totalTodayHours)}h {Math.round((totalTodayHours % 1) * 60)}m
                                                                </>
                                                            ) : '-'}
                                                        </span>
                                                        {isCurrentlyWorking && (
                                                            <Badge className="bg-green-500 text-white text-xs animate-pulse">LIVE</Badge>
                                                        )}
                                                    </div>
                                                    {isCurrentlyWorking && currentSessionMinutes > 0 && (
                                                        <span className="text-xs text-green-600">
                                                            Current: {Math.floor(currentSessionMinutes / 60)}h {currentSessionMinutes % 60}m
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className="text-base font-semibold text-gray-700">
                                                    {memberStats.last7DaysHours > 0 ? `${Math.floor(memberStats.last7DaysHours)}h ${Math.round((memberStats.last7DaysHours % 1) * 60)}m` : '-'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className="text-base font-semibold text-gray-700">
                                                    {memberStats.last30DaysHours > 0 ? `${Math.floor(memberStats.last30DaysHours)}h ${Math.round((memberStats.last30DaysHours % 1) * 60)}m` : '-'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex flex-col">
                                                    <span className="text-base font-semibold text-[#481619]">
                                                        {memberStats.yearlyHours > 0 ?
                                                            `${Math.floor(memberStats.yearlyHours)}h ${Math.round((memberStats.yearlyHours % 1) * 60)}m`
                                                            : '-'}
                                                    </span>
                                                    <span className="text-xs text-gray-500">
                                                        {memberStats.totalSessions} sessions
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                {isCurrentlyWorking ? (
                                                    <Badge className={`${isOnBreak ? 'bg-[#A16207]' : 'bg-[#166534]'} text-white border-0`}>
                                                        {isOnBreak ? 'On Break' : 'Working'}
                                                    </Badge>
                                                ) : member.redFlag ? (
                                                    <Badge className="bg-red-600 text-white border-0">
                                                        Red Flag
                                                    </Badge>
                                                ) : isOnBreak ? (
                                                    <Badge className="bg-[#A16207] text-white border-0">
                                                        In Break
                                                    </Badge>
                                                ) : isActiveToday ? (
                                                    <Badge className="text-white border-0" style={{ backgroundColor: UI.burgundy }}>
                                                        Active Today
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="outline" className="text-gray-500 border-gray-300 bg-white">
                                                        Inactive
                                                    </Badge>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>

            <DayDetailModal
                open={showDayDetailDialog}
                onOpenChange={setShowDayDetailDialog}
                data={selectedDayData}
            />
            <MemberDetailModal
                open={showMemberDetailDialog}
                onOpenChange={setShowMemberDetailDialog}
                data={selectedMemberDetail}
            />
        </div>
    );
};

export default TeamOverviewTab;
