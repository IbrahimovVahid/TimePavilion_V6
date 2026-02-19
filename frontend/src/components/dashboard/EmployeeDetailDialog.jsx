import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { Clock, CheckSquare, Calendar } from 'lucide-react';
import OnlineStatusBadge from '../OnlineStatusBadge';
// Removed unused imports

const EmployeeDetailDialog = ({
    open,
    onClose,
    employee,
    onViewTimeTracking,
    onViewProfile,
    onViewDetailedHours
}) => {
    if (!employee) return null;

    const sessions = employee.sessions || [];
    const today = new Date().toISOString().split('T')[0];

    // Calculate hours
    const todaySessions = sessions.filter(s => s.date === today);
    const todayHours = todaySessions.reduce((sum, s) => sum + (s.duration || 0), 0);

    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekSessions = sessions.filter(s => new Date(s.date) >= weekAgo);
    const weekHours = weekSessions.reduce((sum, s) => sum + (s.duration || 0), 0);

    const monthAgo = new Date();
    monthAgo.setDate(monthAgo.getDate() - 30);
    const monthSessions = sessions.filter(s => new Date(s.date) >= monthAgo);
    const monthHours = monthSessions.reduce((sum, s) => sum + (s.duration || 0), 0);

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader className="border-b pb-4">
                    <div className="flex items-center gap-4">
                        <div className="w-20 h-20 rounded-2xl bg-[#481619] flex items-center justify-center text-white font-bold text-3xl shadow-lg">
                            {employee.name.charAt(0)}
                        </div>
                        <div>
                            <DialogTitle className="text-3xl font-bold text-[#481619]">{employee.name}</DialogTitle>
                            <p className="text-gray-600 mt-1">{employee.department} • {employee.role === 'admin' ? 'Administrator' : 'Team Member'}</p>
                        </div>
                    </div>
                </DialogHeader>

                <div className="mt-6 space-y-6">
                    {/* Contact Info */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                            <div className="text-xs text-[#6078EA] font-semibold mb-1">Email</div>
                            <div className="text-sm font-medium text-gray-900">{employee.email || 'Not provided'}</div>
                        </div>
                        <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                            <div className="text-xs text-green-600 font-semibold mb-1">Phone</div>
                            <div className="text-sm font-medium text-gray-900">{employee.phone || 'Not provided'}</div>
                        </div>
                    </div>

                    {/* Work Hours Overview */}
                    <div>
                        <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                            <Clock className="w-5 h-5 text-[#6078EA]" />
                            Work Hours Overview
                            <span className="text-xs text-gray-500 font-normal ml-2">(Click cards for detailed breakdown)</span>
                        </h3>
                        <div className="grid grid-cols-3 gap-4">
                            <button
                                onClick={() => onViewDetailedHours('today')}
                                className="p-6 bg-gradient-to-br from-[#6078EA] to-blue-600 rounded-xl text-white shadow-lg hover:shadow-2xl hover:scale-105 transition-all cursor-pointer text-left"
                            >
                                <div className="text-4xl font-bold mb-2">{todayHours.toFixed(1)}h</div>
                                <div className="text-blue-100 text-sm font-medium">Today</div>
                                <div className="text-blue-200 text-xs mt-1">{todaySessions.length} session{todaySessions.length !== 1 ? 's' : ''}</div>
                            </button>
                            <button
                                onClick={() => onViewDetailedHours('week')}
                                className="p-6 bg-gradient-to-br from-[#481619] to-[#6078EA] rounded-xl text-white shadow-lg hover:shadow-2xl hover:scale-105 transition-all cursor-pointer text-left"
                            >
                                <div className="text-4xl font-bold mb-2">{weekHours.toFixed(1)}h</div>
                                <div className="text-white/80 text-sm font-medium">This Week</div>
                                <div className="text-white/60 text-xs mt-1">Last 7 days</div>
                            </button>
                            <button
                                onClick={() => onViewDetailedHours('month')}
                                className="p-6 bg-gradient-to-br from-[#6078EA] to-[#481619] rounded-xl text-white shadow-lg hover:shadow-2xl hover:scale-105 transition-all cursor-pointer text-left"
                            >
                                <div className="text-4xl font-bold mb-2">{monthHours.toFixed(1)}h</div>
                                <div className="text-white/80 text-sm font-medium">This Month</div>
                                <div className="text-white/60 text-xs mt-1">Last 30 days</div>
                            </button>
                        </div>
                    </div>

                    {/* Updated Colors for Tasks and Recent Sessions to match Burgundy/Sandstone */}
                    <div>
                        <h3 className="text-lg font-bold text-[#481619] mb-4 flex items-center gap-2">
                            <CheckSquare className="w-5 h-5 text-[#6078EA]" />
                            Task Performance
                        </h3>
                        <div className="grid grid-cols-4 gap-4">
                            <div className="p-4 bg-[#E0DDD2]/20 rounded-lg border border-[#E0DDD2] text-center">
                                <div className="text-3xl font-bold text-[#481619]">{employee.totalTasks}</div>
                                <div className="text-xs text-[#481619]/60 mt-1 font-medium">Total Tasks</div>
                            </div>
                            <div className="p-4 bg-[#481619]/10 rounded-lg border border-[#481619]/20 text-center">
                                <div className="text-3xl font-bold text-[#481619]">{employee.completedTasks}</div>
                                <div className="text-xs text-[#481619]/80 mt-1 font-medium">Completed</div>
                            </div>
                            <div className="p-4 bg-[#6078EA]/10 rounded-lg border border-[#6078EA]/20 text-center">
                                <div className="text-3xl font-bold text-[#6078EA]">{employee.activeTasks}</div>
                                <div className="text-xs text-[#6078EA]/80 mt-1 font-medium">In Progress</div>
                            </div>
                            <div className="p-4 bg-[#E0DDD2]/40 rounded-lg border border-[#E0DDD2] text-center">
                                <div className="text-3xl font-bold text-[#6078EA]">{employee.completionRate}%</div>
                                <div className="text-xs text-[#6078EA]/80 mt-1 font-medium">Success Rate</div>
                            </div>
                        </div>
                    </div>

                    {/* Recent Work Sessions */}
                    <div>
                        <h3 className="text-lg font-bold text-[#481619] mb-4 flex items-center gap-2">
                            <Calendar className="w-5 h-5 text-[#6078EA]" />
                            Recent Work Sessions
                        </h3>
                        {sessions.length > 0 ? (
                            <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar">
                                {sessions.slice(0, 10).map((session) => (
                                    <div key={session.id} className="p-4 bg-white rounded-lg border border-[#E0DDD2] hover:border-[#481619] transition-all">
                                        <div className="flex items-center justify-between">
                                            <div className="flex-1">
                                                <div className="font-semibold text-[#481619]">{session.taskTitle || 'General Work'}</div>
                                                <div className="text-xs text-gray-500 mt-1">
                                                    {session.date} • {session.clockIn} - {session.clockOut || 'In progress'}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-lg font-bold text-[#6078EA]">{session.duration ? `${session.duration.toFixed(1)}h` : '-'}</div>
                                                {session.summary && (
                                                    <div className="text-xs text-gray-500 mt-1">Has notes</div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-8 text-gray-400">
                                <Clock className="w-12 h-12 mx-auto mb-2 opacity-50" />
                                <p className="text-sm">No work sessions recorded</p>
                            </div>
                        )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-3 pt-4 border-t">
                        <Button onClick={onViewTimeTracking} className="flex-1" variant="outline">
                            View Time Tracking
                        </Button>
                        <Button onClick={onViewProfile} className="flex-1 bg-[#481619] hover:bg-[#3A1114] text-white">
                            View Full Profile
                        </Button>
                        <Button onClick={onClose} variant="outline">
                            Close
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default EmployeeDetailDialog;
