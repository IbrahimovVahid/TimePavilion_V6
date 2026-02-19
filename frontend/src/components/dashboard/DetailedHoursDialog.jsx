import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { Clock } from 'lucide-react';

const DetailedHoursDialog = ({ open, onClose, employee, period }) => {
    if (!employee) return null;

    const sessions = employee.sessions || [];
    const today = new Date().toISOString().split('T')[0];

    let filteredSessions = [];
    let periodTitle = '';
    let periodDescription = '';

    if (period === 'today') {
        filteredSessions = sessions.filter(s => s.date === today);
        periodTitle = 'Today\'s Work Hours';
        periodDescription = today;
    } else if (period === 'week') {
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        filteredSessions = sessions.filter(s => new Date(s.date) >= weekAgo);
        periodTitle = 'This Week\'s Work Hours';
        periodDescription = 'Last 7 days';
    } else {
        const monthAgo = new Date();
        monthAgo.setDate(monthAgo.getDate() - 30);
        filteredSessions = sessions.filter(s => new Date(s.date) >= monthAgo);
        periodTitle = 'This Month\'s Work Hours';
        periodDescription = 'Last 30 days';
    }

    const totalHours = filteredSessions.reduce((sum, s) => sum + (s.duration || 0), 0);
    const avgHoursPerDay = filteredSessions.length > 0 ? totalHours / new Set(filteredSessions.map(s => s.date)).size : 0;

    // Group sessions by date
    const sessionsByDate = {};
    filteredSessions.forEach(session => {
        if (!sessionsByDate[session.date]) {
            sessionsByDate[session.date] = [];
        }
        sessionsByDate[session.date].push(session);
    });

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
                <DialogHeader className="border-b pb-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <DialogTitle className="text-2xl font-bold text-[#481619]">{periodTitle}</DialogTitle>
                            <p className="text-gray-600 mt-1">{employee.name} • {periodDescription}</p>
                        </div>
                        <div className="text-right">
                            <div className="text-4xl font-bold text-[#6078EA]">{totalHours.toFixed(1)}h</div>
                            <div className="text-sm text-gray-500">Total Hours</div>
                        </div>
                    </div>
                </DialogHeader>

                <div className="mt-6 space-y-6">
                    {/* Summary Stats */}
                    <div className="grid grid-cols-4 gap-4">
                        <div className="p-4 bg-[#6078EA]/10 rounded-xl border-2 border-[#6078EA]/20">
                            <div className="text-3xl font-bold text-[#6078EA]">{filteredSessions.length}</div>
                            <div className="text-xs text-[#6078EA] font-medium mt-1">Total Sessions</div>
                        </div>
                        <div className="p-4 bg-[#481619]/10 rounded-xl border-2 border-[#481619]/20">
                            <div className="text-3xl font-bold text-[#481619]">{totalHours.toFixed(1)}h</div>
                            <div className="text-xs text-[#481619] font-medium mt-1">Total Hours</div>
                        </div>
                        <div className="p-4 bg-[#E0DDD2]/30 rounded-xl border-2 border-[#E0DDD2]">
                            <div className="text-3xl font-bold text-[#481619]/80">{avgHoursPerDay.toFixed(1)}h</div>
                            <div className="text-xs text-[#481619]/60 font-medium mt-1">Avg Per Day</div>
                        </div>
                        <div className="p-4 bg-[#E0DDD2]/10 rounded-xl border-2 border-[#E0DDD2]/60">
                            <div className="text-3xl font-bold text-[#6078EA]/80">{Object.keys(sessionsByDate).length}</div>
                            <div className="text-xs text-[#6078EA]/60 font-medium mt-1">Days Worked</div>
                        </div>
                    </div>

                    {/* Sessions by Date */}
                    <div>
                        <h3 className="text-lg font-bold text-[#481619] mb-4">Detailed Breakdown</h3>
                        {Object.keys(sessionsByDate).length > 0 ? (
                            <div className="space-y-4">
                                {Object.entries(sessionsByDate)
                                    .sort(([dateA], [dateB]) => new Date(dateB) - new Date(dateA))
                                    .map(([date, dateSessions]) => {
                                        const dayTotal = dateSessions.reduce((sum, s) => sum + (s.duration || 0), 0);
                                        return (
                                            <div key={date} className="border-2 border-[#E0DDD2] rounded-xl overflow-hidden">
                                                {/* Date Header */}
                                                <div className="bg-[#481619] text-white p-4 flex items-center justify-between">
                                                    <div>
                                                        <div className="font-bold text-lg">{new Date(date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</div>
                                                        <div className="text-white/70 text-sm">{dateSessions.length} session{dateSessions.length !== 1 ? 's' : ''}</div>
                                                    </div>
                                                    <div className="text-right">
                                                        <div className="text-3xl font-bold">{dayTotal.toFixed(1)}h</div>
                                                    </div>
                                                </div>

                                                {/* Sessions List */}
                                                <div className="p-4 bg-white space-y-3">
                                                    {dateSessions.map((session) => (
                                                        <div key={session.id} className="p-4 bg-[#E0DDD2]/10 rounded-lg border border-[#E0DDD2] hover:border-[#6078EA] transition-all">
                                                            <div className="flex items-start justify-between">
                                                                <div className="flex-1">
                                                                    <div className="font-semibold text-[#481619] mb-1">{session.taskTitle || 'General Work'}</div>
                                                                    <div className="text-sm text-gray-600 space-y-1">
                                                                        <div className="flex items-center gap-2">
                                                                            <Clock className="w-4 h-4 text-gray-400" />
                                                                            <span>{session.clockIn} - {session.clockOut || 'In progress'}</span>
                                                                        </div>
                                                                        {session.summary && (
                                                                            <div className="text-xs text-gray-500 mt-2 line-clamp-2">{session.summary}</div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <div className="text-right ml-4">
                                                                    <div className="text-2xl font-bold text-[#6078EA]">{session.duration ? `${session.duration.toFixed(1)}h` : '-'}</div>
                                                                    {session.timeIntervals && session.timeIntervals.length > 0 && (
                                                                        <div className="text-xs text-gray-500 mt-1">{session.timeIntervals.length} laps</div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })}
                            </div>
                        ) : (
                            <div className="text-center py-12 text-gray-400">
                                <Clock className="w-16 h-16 mx-auto mb-4 opacity-50" />
                                <p className="text-lg font-medium">No work sessions in this period</p>
                            </div>
                        )}
                    </div>

                    {/* Close Button */}
                    <div className="flex justify-end pt-4 border-t">
                        <Button onClick={onClose} variant="outline">
                            Close
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default DetailedHoursDialog;
