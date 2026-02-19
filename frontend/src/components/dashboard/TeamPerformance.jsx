import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { TrendingUp, AlertTriangle } from 'lucide-react';
import OnlineStatusBadge, { RoleInfoButton } from '../OnlineStatusBadge';

import { useTranslation } from 'react-i18next';

const TeamPerformance = ({ teamMetrics, onSelectEmployee, allWorkSessions }) => {
    const { t } = useTranslation();
    const [rolePopover, setRolePopover] = useState(null);

    if (!teamMetrics || teamMetrics.length === 0) return null;

    return (
        <Card className="mb-8 border border-[#E0DDD2] shadow-sm dark:bg-gray-800">
            <CardHeader className="bg-[#E0DDD2]/20 dark:bg-gray-800 border-b border-[#E0DDD2]/60 dark:border-gray-700">
                <CardTitle className="text-xl font-semibold text-[#481619] dark:text-white flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-[#481619]/60 dark:text-slate-400" />
                    {t('dashboard.teamPerformance')}
                </CardTitle>
            </CardHeader>
            <CardContent className="p-8 bg-white dark:bg-gray-800">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {teamMetrics.map((member) => {
                        // Calculate work hours with safety checks
                        const memberSessions = (allWorkSessions || []).filter(s => s.employeeId === member.id);
                        const today = new Date().toISOString().split('T')[0];
                        const todaySessions = memberSessions.filter(s => s.date === today);
                        const todayHours = todaySessions.reduce((sum, s) => sum + (s.duration || 0), 0);

                        return (
                            <div
                                key={member.id}
                                onClick={() => onSelectEmployee({ ...member, sessions: memberSessions })}
                                className="group relative bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-md hover:shadow-2xl transition-all duration-300 cursor-pointer border border-gray-200 dark:border-gray-700 hover:border-[#6078EA] dark:hover:border-blue-600 hover:-translate-y-1"
                            >
                                {/* Header */}
                                <div className="flex items-start justify-between mb-6">
                                    <div className="flex items-center gap-4">
                                        <div className="relative">
                                            <img
                                                src={member.avatar}
                                                alt={member.name}
                                                className="w-16 h-16 rounded-xl object-cover shadow-sm"
                                            />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h3 className="font-bold text-lg text-[#481619] dark:text-white group-hover:text-[#6078EA] transition-colors">{member.name}</h3>
                                                {member.redFlag && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                                                        <AlertTriangle className="w-3 h-3" />
                                                        RED FLAG
                                                    </span>
                                                )}
                                                <div className="relative">
                                                    <RoleInfoButton
                                                        role={member.role}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setRolePopover(rolePopover === member.id ? null : member.id);
                                                        }}
                                                    />
                                                    {rolePopover === member.id && (
                                                        <div className="absolute top-full mt-2 left-1/2 transform -translate-x-1/2 z-50">
                                                            <div className="bg-[#481619] text-white text-xs px-3 py-2 rounded-lg shadow-lg whitespace-nowrap">
                                                                {member.role === 'admin' ? t('team.administrator') : t('team.teamMember')}
                                                                <div className="absolute -top-1 left-1/2 transform -translate-x-1/2 w-2 h-2 bg-[#481619] rotate-45"></div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <p className="text-sm text-[#481619]/60 dark:text-slate-400">{member.department}</p>
                                        </div>
                                    </div>
                                </div>

                                {/* Work Hours Today */}
                                <div className="mb-4 p-3 bg-[#E0DDD2]/20 dark:bg-gray-700 rounded-lg border border-[#E0DDD2]/60 dark:border-gray-600">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-[#481619]/60 dark:text-slate-300">{t('dashboard.todaysHours')}</span>
                                        <span className="text-lg font-bold text-[#481619] dark:text-white">{todayHours.toFixed(1)}h</span>
                                    </div>
                                </div>

                                {/* Performance Metrics */}
                                <div className="space-y-3">
                                    {/* Progress Bar */}
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">{t('dashboard.taskCompletion')}</span>
                                            <span className="text-sm font-bold text-[#481619]">{member.completionRate}%</span>
                                        </div>
                                        <div className="relative w-full bg-[#E0DDD2]/40 rounded-full h-3 overflow-hidden">
                                            <div
                                                className="absolute top-0 left-0 h-full bg-[#481619] rounded-full transition-all duration-1000 ease-out"
                                                style={{ width: `${member.completionRate}%` }}
                                            ></div>
                                        </div>
                                    </div>

                                    {/* Task Stats Grid */}
                                    <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#E0DDD2]/60">
                                        <div className="text-center p-2 bg-[#E0DDD2]/10 rounded-lg border border-[#E0DDD2]/40">
                                            <div className="text-2xl font-bold text-[#481619]">{member.totalTasks}</div>
                                            <div className="text-xs text-[#481619]/60 font-medium">{t('common.all')}</div>
                                        </div>
                                        <div className="text-center p-2 bg-[#481619]/5 rounded-lg border border-[#481619]/10">
                                            <div className="text-2xl font-bold text-[#481619]">{member.completedTasks}</div>
                                            <div className="text-xs text-[#481619]/60 font-medium">{t('tasks.done')}</div>
                                        </div>
                                        <div className="text-center p-2 bg-[#6078EA]/5 rounded-lg border border-[#6078EA]/10">
                                            <div className="text-2xl font-bold text-[#6078EA]">{member.activeTasks}</div>
                                            <div className="text-xs text-[#6078EA]/80 font-medium">{t('timeTracking.active')}</div>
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

export default TeamPerformance;
