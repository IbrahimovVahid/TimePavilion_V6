import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Calendar, Clock, CheckSquare, MessageSquare, Users, AlertTriangle } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import LoadingSpinner from '../components/LoadingSpinner';
import { useDashboardData } from '../hooks/useDashboardData';
import { userAPI } from '../services/api';
import { useToast } from '../hooks/use-toast';

// Components
import StatCard from '../components/dashboard/StatCard';
import ActiveWorking from '../components/dashboard/ActiveWorking';
import TeamPerformance from '../components/dashboard/TeamPerformance';
import QuickActions from '../components/dashboard/QuickActions';
import ActivityFeed from '../components/dashboard/ActivityFeed';
import UpcomingShifts from '../components/dashboard/UpcomingShifts';
import EmployeeDetailDialog from '../components/dashboard/EmployeeDetailDialog';
import DetailedHoursDialog from '../components/dashboard/DetailedHoursDialog';
import AnnouncementDialog from '../components/dashboard/AnnouncementDialog';

const Dashboard = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { t } = useTranslation();

  // Data Hook
  const {
    loading,
    currentTime,
    announcements,
    todaySchedule,
    activeTasks,
    conversations,
    teamMembers,
    activeWorkStates,
    allTasks,
    allSchedules,
    allWorkSessions,
    refreshData
  } = useDashboardData();

  // Dialog States
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [showEmployeeDialog, setShowEmployeeDialog] = useState(false);
  const [showDetailedHoursDialog, setShowDetailedHoursDialog] = useState(false);
  const [detailedHoursPeriod, setDetailedHoursPeriod] = useState('today');

  const isVahid = user.id === 'user-vahid' || user.role === 'admin';

  if (loading) {
    return <LoadingSpinner />;
  }

  // Calculate Metrics for Stat Cards
  const stats = [
    {
      id: 'schedule',
      title: t('dashboard.todaysSchedule'),
      value: todaySchedule.length,
      icon: Calendar,
      color: 'bg-[#481619]',
      description: t('dashboard.shiftsScheduled')
    },
    {
      id: 'active-tasks',
      title: t('dashboard.activeTasks'),
      value: activeTasks.length,
      icon: CheckSquare,
      color: 'bg-[#6078EA]',
      description: t('dashboard.tasksPending')
    },
    {
      id: 'messages',
      title: t('dashboard.newMessages'),
      value: conversations.reduce((total, conv) => total + (conv.unreadCount?.[user.id] || 0), 0),
      icon: MessageSquare,
      color: 'bg-[#481619]',
      description: t('dashboard.unreadMessages')
    },
    {
      id: 'team-active',
      title: user.role === 'admin' ? t('dashboard.teamMembers') : t('dashboard.activeTasks'),
      value: user.role === 'admin' ? teamMembers.length : activeTasks.length,
      icon: user.role === 'admin' ? Users : CheckSquare,
      color: 'bg-[#6078EA]',
      description: user.role === 'admin' ? t('dashboard.activeEmployees') : t('dashboard.assignedToMe')
    }
  ];

  // Calculate Team Metrics (Admin/PM Only)
  const teamMetrics = isVahid ? teamMembers.map(member => {
    try {
      const memberTasks = (allTasks || []).filter(t => t.assignedTo === member.id);
      const completedTasks = memberTasks.filter(t => t.status === 'completed' || t.status === 'Completed');
      const activeTasks = memberTasks.filter(t => t.status !== 'completed' && t.status !== 'Completed');
      const memberSchedules = (allSchedules || []).filter(s => s.employeeId === member.id);

      return {
        ...member,
        totalTasks: memberTasks.length,
        completedTasks: completedTasks.length,
        activeTasks: activeTasks.length,
        completionRate: memberTasks.length > 0 ? Math.round((completedTasks.length / memberTasks.length) * 100) : 0,
        schedulesCount: memberSchedules.length
      };
    } catch (error) {
      console.error(`Error calculating metrics for ${member.name}:`, error);
      return { ...member, totalTasks: 0, completedTasks: 0, activeTasks: 0, completionRate: 0, schedulesCount: 0 };
    }
  }) : [];

  const flaggedMembers = (teamMembers || []).filter((member) => member.redFlag);

  const handleResolveRedFlag = async (member) => {
    try {
      await userAPI.update(member.id, {
        redFlag: false,
        redFlagNote: '',
        redFlagRaisedAt: null
      });
      await refreshData();
      toast({
        title: 'Red Flag Resolved',
        description: `${member.name} is marked as solved.`
      });
    } catch (error) {
      console.error('Failed to resolve red flag:', error);
      toast({
        title: 'Error',
        description: 'Failed to resolve red flag',
        variant: 'destructive'
      });
    }
  };

  return (
    <div className="flex h-screen bg-[#E0DDD2]/20">
      <Sidebar />
      <div className="flex-1 overflow-auto">
        <div className="p-8">
          {/* Header */}
          <div className="mb-8">
            <div className="flex justify-between items-center mb-8">
              <div>
                <h1 className="text-3xl font-bold text-[#481619] tracking-tight">{t('dashboard.welcomeBack')}, {user?.name}!</h1>
                <p className="text-[#481619]/60 mt-1 font-medium">{t('dashboard.overview')}</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="bg-white px-4 py-2 rounded-xl shadow-sm border border-[#E0DDD2] flex items-center gap-2">
                  <Clock className="w-5 h-5 text-[#6078EA]" />
                  <div className="text-xl font-bold text-[#481619] tabular-nums">
                    {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          {flaggedMembers.length > 0 && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-red-700">
                    Team Red Flag Alert ({flaggedMembers.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {flaggedMembers.map((m) => (
                      <div key={m.id} className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-2.5 py-1.5">
                        <span className="text-xs font-semibold text-red-700">{m.name}</span>
                        {isVahid && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 border-red-300 text-red-700 hover:bg-red-100"
                            onClick={() => handleResolveRedFlag(m)}
                          >
                            Mark Solved
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            {stats.filter(stat => stat.id !== 'messages').map((stat, index) => (
              <StatCard
                key={index}
                {...stat}
                // trend removed as per user request
                onClick={() => {
                  if (stat.id === 'schedule') navigate('/schedule');
                  if (stat.id === 'active-tasks' || stat.id === 'team-active') navigate('/task-v2');
                  if (stat.title.includes('Team')) navigate('/team'); // Id check is better but title works for now
                }}
              />
            ))}
          </div>

          {/* Active Working Section */}
          <ActiveWorking
            activeWorkStates={activeWorkStates}
            teamMembers={teamMembers}
          />

          {/* PM / Admin View: Team Performance & Full Dashboard */}
          {isVahid && (
            <>
              <TeamPerformance
                teamMetrics={teamMetrics}
                allWorkSessions={allWorkSessions}
                onSelectEmployee={(employee) => {
                  setSelectedEmployee(employee);
                  setShowEmployeeDialog(true);
                }}
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ActivityFeed
                  announcements={announcements}
                  user={user}
                  onAddAnnouncement={() => setIsAnnouncementOpen(true)}
                />
                <QuickActions
                  activeTasksCount={activeTasks.length}
                  todayScheduleCount={todaySchedule.length}
                  teamMembersCount={teamMembers.length}
                />
              </div>
            </>
          )}

          {/* Regular User View */}
          {!isVahid && (
            <>
              <ActivityFeed
                announcements={announcements}
                user={user}
                onAddAnnouncement={() => setIsAnnouncementOpen(true)}
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <UpcomingShifts todaySchedule={todaySchedule} user={user} />

                {/* Active Tasks Logic for Non-Admins */}
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center gap-3 mb-4">
                      <CheckSquare className="w-5 h-5 text-[#6078EA]" />
                      <h3 className="font-bold text-[#481619]">{t('dashboard.activeTasks')}</h3>
                    </div>
                    {activeTasks.length > 0 ? (
                      <div className="space-y-3">
                        {activeTasks.slice(0, 3).map((task) => (
                          <div
                            key={task.id}
                            onClick={() => navigate('/task-v2')}
                            className="flex items-start gap-3 p-4 bg-[#E0DDD2]/20 rounded-lg hover:bg-[#6078EA]/5 transition-colors cursor-pointer border border-transparent hover:border-[#6078EA]/20"
                          >
                            <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${task.priority === 'high' ? 'bg-[#481619]' : task.priority === 'medium' ? 'bg-[#6078EA]' : 'bg-[#E0DDD2]'
                              }`} />
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold truncate text-[#481619]">{task.title}</p>
                              <p className="text-sm text-gray-500">Due: {new Date(task.dueDate).toLocaleDateString()}</p>
                            </div>
                          </div>
                        ))}
                        <button className="w-full text-center text-sm text-[#6078EA] font-medium mt-2" onClick={() => navigate('/task-v2')}>
                          {t('dashboard.viewAllTasks')} ({activeTasks.length})
                        </button>
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-400">
                        <CheckSquare className="w-12 h-12 mx-auto mb-2 opacity-50" />
                        <p>{t('dashboard.noActiveTasks')}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}

        </div>
      </div>

      {/* Dialogs */}
      <EmployeeDetailDialog
        open={showEmployeeDialog}
        onClose={() => setShowEmployeeDialog(false)}
        employee={selectedEmployee}
        onViewTimeTracking={() => { setShowEmployeeDialog(false); navigate('/time-tracking'); }}
        onViewProfile={() => { setShowEmployeeDialog(false); navigate('/team'); }}
        onViewDetailedHours={(period) => {
          setDetailedHoursPeriod(period);
          setShowDetailedHoursDialog(true);
        }}
      />

      <DetailedHoursDialog
        open={showDetailedHoursDialog}
        onClose={() => setShowDetailedHoursDialog(false)}
        employee={selectedEmployee}
        period={detailedHoursPeriod}
      />

      <AnnouncementDialog
        open={isAnnouncementOpen}
        onClose={() => setIsAnnouncementOpen(false)}
        user={user}
        onSuccess={refreshData}
      />
    </div>
  );
};

export default Dashboard;
