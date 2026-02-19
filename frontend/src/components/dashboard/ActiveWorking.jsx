import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Activity, Briefcase, Clock, Coffee, AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const ActiveWorking = ({ activeWorkStates, teamMembers }) => {
    const { t } = useTranslation();

    const activeWorkers = teamMembers.filter((member) => {
        const workState = activeWorkStates[member.id];
        if (workState) {
            return workState.isWorking === true || workState.isOnBreak === true;
        }
        return false;
    });

    const onBreakCount = activeWorkers.filter((worker) => activeWorkStates?.[worker.id]?.isOnBreak).length;
    const workingCount = activeWorkers.length - onBreakCount;

    const resolveTaskLabel = (workState) => {
        if (!workState) return '';
        if (typeof workState.currentTaskTitle === 'string' && workState.currentTaskTitle.trim()) {
            return workState.currentTaskTitle.trim();
        }
        if (typeof workState.taskTitle === 'string' && workState.taskTitle.trim()) {
            return workState.taskTitle.trim();
        }
        if (Array.isArray(workState.currentTaskTitles)) {
            const titles = workState.currentTaskTitles
                .filter((title) => typeof title === 'string' && title.trim())
                .map((title) => title.trim());
            if (titles.length > 0) return titles.join(', ');
        }
        if (typeof workState.currentTaskTitles === 'string' && workState.currentTaskTitles.trim()) {
            return workState.currentTaskTitles.trim();
        }
        return '';
    };

    if (activeWorkers.length === 0) {
        return (
            <Card className="mb-8 overflow-hidden border border-[#E7DFD8] bg-gradient-to-br from-[#F9F7F2] via-white to-[#F7F5F0] shadow-sm">
                <CardHeader className="border-b border-[#E7DFD8] bg-white/80">
                    <CardTitle className="flex items-center gap-2 text-xl font-semibold text-[#481619]">
                        <Activity className="h-5 w-5 text-[#6C2B30]" />
                        {t('dashboard.activeWorkingNow')}
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-8">
                    <div className="rounded-2xl border border-dashed border-[#CDBAB0] bg-white/70 py-10 text-center">
                        <Clock className="mx-auto mb-3 h-12 w-12 text-[#B59888]" />
                        <p className="text-sm font-semibold tracking-wide text-[#6E4A4D]">{t('dashboard.noTeamWorking')}</p>
                    </div>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="mb-8 overflow-hidden border border-[#E3DAD2] bg-white shadow-sm">
            <CardHeader className="border-b border-[#ECE2DA] bg-[#FCFAF8]">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <CardTitle className="flex items-center gap-3 text-xl font-semibold text-[#481619]">
                        <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#7C2E35]" />
                        {t('dashboard.activeWorkingNow')}
                    </CardTitle>
                    <div className="flex flex-wrap gap-2">
                        <div className="inline-flex items-center gap-2 rounded-full border border-[#E9D7CC] bg-white px-3 py-1.5">
                            <Activity className="h-3.5 w-3.5 text-[#7C2E35]" />
                            <span className="text-xs font-semibold uppercase tracking-wide text-[#7C2E35]">
                                {workingCount} {t('timeTracking.working')}
                            </span>
                        </div>
                        {onBreakCount > 0 && (
                            <div className="inline-flex items-center gap-2 rounded-full border border-[#F2D3AD] bg-[#FFF6E9] px-3 py-1.5">
                                <Coffee className="h-3.5 w-3.5 text-[#A15C0E]" />
                                <span className="text-xs font-semibold uppercase tracking-wide text-[#A15C0E]">
                                    {onBreakCount} {t('timeTracking.onBreak')}
                                </span>
                            </div>
                        )}
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-4 md:p-5">
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                    {activeWorkers.map((worker) => {
                        const workState = activeWorkStates[worker.id] || {};
                        const isOnBreak = workState.isOnBreak === true;
                        const startTime = workState.currentSessionStart ? new Date(workState.currentSessionStart) : null;
                        const breakStart = workState.breakStartTime ? new Date(workState.breakStartTime) : null;
                        const accumulatedTime = workState.accumulatedTime || 0;

                        let totalMinutes = Math.floor(accumulatedTime / 60);
                        if (startTime && !isOnBreak) {
                            totalMinutes += Math.floor((Date.now() - startTime.getTime()) / 1000 / 60);
                        }

                        let breakMinutes = 0;
                        if (isOnBreak && breakStart) {
                            breakMinutes = Math.floor((Date.now() - breakStart.getTime()) / 1000 / 60);
                        }

                        const primaryTimeText = isOnBreak
                            ? `${t('common.break')}: ${breakMinutes} ${t('common.min')}`
                            : `${totalMinutes} ${t('common.min')}`;
                        const activeTaskLabel = resolveTaskLabel(workState);

                        return (
                            <div
                                key={worker.id}
                                className={`group relative overflow-hidden rounded-xl border bg-white px-3.5 py-3 shadow-[0_3px_10px_rgba(72,22,25,0.06)] transition-all duration-200 hover:shadow-[0_8px_18px_rgba(72,22,25,0.09)] ${isOnBreak ? 'border-[#F0D5B5]' : 'border-[#E6D8CE]'
                                    }`}
                            >
                                <div className={`absolute left-0 top-0 h-full w-1 ${isOnBreak ? 'bg-[#D8892D]' : 'bg-[#7C2E35]'}`} />
                                <div className="ml-2 flex items-start gap-3">
                                    <img
                                        src={worker.avatar}
                                        alt={worker.name}
                                        className={`h-10 w-10 rounded-full border object-cover ${isOnBreak ? 'border-[#F0D5B5]' : 'border-[#E7D8CC]'}`}
                                    />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <h4 className="truncate text-sm font-semibold text-[#461A1F]">{worker.name}</h4>
                                                    {worker.redFlag && (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                                                            <AlertTriangle className="h-3 w-3" />
                                                            Red Flag
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="truncate text-[11px] text-[#7D6264]">{worker.department}</p>
                                            </div>
                                            <span className="text-sm font-semibold tabular-nums text-[#5A2126]">{primaryTimeText}</span>
                                        </div>

                                        <div className="mt-1.5 flex items-center gap-2">
                                            <span className={`inline-flex h-2 w-2 rounded-full ${isOnBreak ? 'bg-[#D8892D]' : 'bg-[#7C2E35]'}`} />
                                            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#7D6264]">
                                                {isOnBreak ? t('timeTracking.onBreak') : t('timeTracking.working')}
                                            </span>
                                        </div>

                                        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#5F4550]">
                                            <Briefcase className="h-3.5 w-3.5 shrink-0 text-[#7C2E35]" />
                                            <span className="min-w-0 truncate">
                                                {activeTaskLabel || 'Task syncing...'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </CardContent>
        </Card>
    );
};

export default ActiveWorking;
