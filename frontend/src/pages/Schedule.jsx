import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSidebar } from '../context/SidebarContext';
import { useTranslation } from 'react-i18next';
import Sidebar from '../components/Sidebar';
import LoadingSpinner from '../components/LoadingSpinner';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Calendar, Plus, Trash2, Clock, User, Users as UsersIcon, MapPin, Briefcase, Loader2, Edit2, CalendarX, AlertCircle } from 'lucide-react';
import { scheduleAPI, userAPI } from '../services/api';
import { useToast } from '../hooks/use-toast';

// Helper function to format date as YYYY-MM-DD in local time (no timezone shift)
const formatDateLocal = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const Schedule = () => {
  const { user } = useAuth();
  const { closeMobileMenu } = useSidebar();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [schedules, setSchedules] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isAdminDialogOpen, setIsAdminDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [selectedSchedule, setSelectedSchedule] = useState(null);
  const [scheduleToDelete, setScheduleToDelete] = useState(null); // For delete modal
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(formatDateLocal(new Date()));
  const [isSaving, setIsSaving] = useState(false); // Prevent duplicate saves
  const [isDeleting, setIsDeleting] = useState(false); // Prevent duplicate deletes

  const [selectedDates, setSelectedDates] = useState([formatDateLocal(new Date())]);
  const [timeIntervals, setTimeIntervals] = useState([{ start: '', end: '' }]);

  const [adminFormData, setAdminFormData] = useState({
    employeeId: '',
    date: formatDateLocal(new Date()),
    startTime: '',
    endTime: '',
    position: '3D Design',
    type: 'office',
    isWholeDay: false,
    isNonAvailable: false
  });

  // Available hours for the time picker (00:00 to 23:00)
  const HOURS = Array.from({ length: 24 }, (_, i) => ({
    value: `${String(i).padStart(2, '0')}:00`,
    label: `${String(i).padStart(2, '0')}:00`
  }));

  const addTimeInterval = () => setTimeIntervals([...timeIntervals, { start: '09:00', end: '17:00' }]);
  const removeTimeInterval = (idx) => setTimeIntervals(timeIntervals.filter((_, i) => i !== idx));
  const updateInterval = (idx, field, value) => setTimeIntervals(timeIntervals.map((iv, i) => i === idx ? { ...iv, [field]: value } : iv));

  useEffect(() => {
    loadData();
  }, []);

  // Auto-scroll to today's date when component mounts or schedules load
  useEffect(() => {
    if (!loading) {
      const scrollContainer = document.querySelector('.overflow-x-auto');
      const todayButton = document.querySelector('[data-is-today="true"]');

      if (scrollContainer && todayButton) {
        // Center today's date in the scroll container
        const containerWidth = scrollContainer.offsetWidth;
        const buttonLeft = todayButton.offsetLeft;
        const buttonWidth = todayButton.offsetWidth;

        scrollContainer.scrollLeft = buttonLeft - (containerWidth / 2) + (buttonWidth / 2);
      }
    }
  }, [loading]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [schedulesData, usersData] = await Promise.all([
        scheduleAPI.getAll(),
        userAPI.getAll()
      ]);
      setSchedules(schedulesData);
      setUsers(usersData);
    } catch (error) {
      console.error('Error loading data:', error);
      toast({
        title: t('common.error'),
        description: t('schedule.failedToCreate'),
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  const getMonthDates = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth();

    // Get first day of current month
    const firstDay = new Date(year, month, 1);

    // Get last day of current month
    const lastDay = new Date(year, month + 1, 0);

    const dates = [];
    for (let day = 1; day <= lastDay.getDate(); day++) {
      dates.push(new Date(year, month, day));
    }
    return dates;
  };

  // Helper to validate intervals and calculate totals
  const calculateIntervalMetrics = (intervals) => {
    // Check for incomplete intervals
    if (intervals.some(i => !i.start || !i.end)) {
      return { hasOverlap: false, totalDuration: 0, isIncomplete: true };
    }

    // Sort logic to check overlaps
    const sorted = [...intervals].sort((a, b) => {
      const startA = parseInt(a.start.split(':')[0]);
      const startB = parseInt(b.start.split(':')[0]);
      return startA - startB;
    });

    let hasOverlap = false;

    // Check strict overlap (end > start of next)
    for (let i = 0; i < sorted.length - 1; i++) {
      const currentEnd = parseInt(sorted[i].end.split(':')[0]);
      const nextStart = parseInt(sorted[i + 1].start.split(':')[0]);
      if (currentEnd > nextStart) {
        hasOverlap = true;
        break;
      }
    }

    // Calculate total duration (naive sum if no overlap, or we could prevent summing if overlap)
    let totalDuration = 0;
    intervals.forEach(interval => {
      const start = parseInt(interval.start.split(':')[0]);
      const end = parseInt(interval.end.split(':')[0]);
      if (end > start) {
        totalDuration += (end - start);
      }
    });

    return { hasOverlap, totalDuration, isIncomplete: false };
  };

  const handleAdminAddSchedule = async () => {
    const employee = users.find(u => u.id === adminFormData.employeeId);
    if (!employee) return;

    if (selectedDates.length === 0) {
      toast({
        title: 'No dates selected',
        description: 'Please select at least one date',
        variant: 'destructive'
      });
      return;
    }

    try {
      const newSchedules = [];

      // Create schedule for each selected date × each time interval

      // Calculate total duration for validation
      const { hasOverlap, totalDuration } = calculateIntervalMetrics(timeIntervals);

      if (hasOverlap) {
        toast({
          title: "Overlapping Intervals Detected",
          description: "Shift intervals cannot overlap. Please adjust the times.",
          variant: "destructive"
        });
        return;
      }

      if (!adminFormData.isNonAvailable && totalDuration < 4) {
        toast({
          title: "Invalid Duration",
          description: `Total shift duration is ${totalDuration} hours. Minimum 4 hours required.`,
          variant: "destructive"
        });
        return;
      }

      for (const date of selectedDates) {
        const intervals = adminFormData.isNonAvailable ? [{ start: 'N/A', end: 'N/A' }] : timeIntervals;
        for (const interval of intervals) {
          const newSchedule = await scheduleAPI.create({
            employeeId: adminFormData.employeeId,
            employeeName: employee.name,
            date: date,
            startTime: interval.start,
            endTime: interval.end,
            position: adminFormData.isNonAvailable ? 'Not Available' : adminFormData.position,
            location: adminFormData.isNonAvailable ? 'Not Available' : (adminFormData.type === 'office' ? 'Office' : 'Online'),
            type: adminFormData.isNonAvailable ? 'unavailable' : adminFormData.type
          });
          newSchedules.push(newSchedule);
        }
      }

      setSchedules([...schedules, ...newSchedules]);
      setIsAdminDialogOpen(false);
      toast({
        title: adminFormData.isNonAvailable ? 'Marked Unavailable' : 'Schedules Added',
        description: adminFormData.isNonAvailable
          ? `${employee.name} marked as unavailable for ${selectedDates.length} day(s)`
          : `${selectedDates.length} shift(s) scheduled for ${employee.name}`
      });
      setAdminFormData({
        employeeId: '',
        date: new Date().toISOString().split('T')[0],
        startTime: '09:00',
        endTime: '17:00',
        position: '3D Design',
        type: 'office'
      });
      setTimeIntervals([{ start: '09:00', end: '17:00' }]);
      setSelectedDates([formatDateLocal(new Date())]);
    } catch (error) {
      console.error('Error creating schedule:', error);
      toast({
        title: 'Error',
        description: 'Failed to create schedule',
        variant: 'destructive'
      });
    }
  };

  const handleDeleteSchedule = async (id) => {
    if (isDeleting) return; // Prevent duplicate deletes

    try {
      setIsDeleting(true);
      await scheduleAPI.delete(id);
      setSchedules(schedules.filter(s => s.id !== id));
      toast({
        title: 'Schedule Deleted',
        description: 'Shift has been removed'
      });
    } catch (error) {
      console.error('Error deleting schedule:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete schedule',
        variant: 'destructive'
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEditSchedule = async (scheduleId, updatedData) => {
    if (isSaving) return; // Prevent duplicate saves

    try {
      setIsSaving(true);
      const updatedSchedule = await scheduleAPI.update(scheduleId, updatedData);
      setSchedules(schedules.map(s => s.id === scheduleId ? updatedSchedule : s));
      setIsEditDialogOpen(false);
      setSelectedSchedule(null);
      toast({
        title: 'Schedule Updated',
        description: 'Shift has been updated successfully'
      });
    } catch (error) {
      console.error('Error updating schedule:', error);
      toast({
        title: 'Error',
        description: 'Failed to update schedule',
        variant: 'destructive'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const mySchedules = schedules.filter(s => s.date === selectedDate && s.employeeId === user.id);
  const teamSchedules = schedules.filter(s => s.date === selectedDate && s.employeeId !== user.id);
  const monthDates = getMonthDates();

  if (loading) {
    return <LoadingSpinner />;
  }

  const ScheduleList = ({ schedules, title, icon: Icon, emptyMessage, accent = 'primary' }) => {
    // Group schedules by employeeId used for rendering AND counting
    const groupedSchedules = schedules.reduce((acc, schedule) => {
      if (!acc[schedule.employeeId]) {
        acc[schedule.employeeId] = {
          employeeId: schedule.employeeId,
          employeeName: schedule.employeeName,
          position: schedule.position,
          location: schedule.location,
          avatar: users.find(u => u.id === schedule.employeeId)?.avatar,
          isOnline: users.find(u => u.id === schedule.employeeId)?.isOnline,
          shifts: []
        };
      }
      acc[schedule.employeeId].shifts.push(schedule);
      return acc;
    }, {});

    const accentStyles = accent === 'primary'
      ? { dot: 'bg-[#481619]', badge: 'bg-[#481619]/5 text-[#481619] border-[#481619]/10', icon: 'text-[#481619]', title: 'text-[#481619]' }
      : { dot: 'bg-[#481619]', badge: 'bg-[#481619]/5 text-[#481619] border-[#481619]/10', icon: 'text-[#481619]', title: 'text-[#481619]' };
    return (
      <div>
        <div className="flex items-center gap-3 mb-5 pb-4 border-b border-[#481619]/20">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${accent === 'primary' ? 'bg-[#481619]/5' : 'bg-[#481619]/5'}`}>
            <Icon className={`w-4 h-4 ${accentStyles.icon}`} />
          </div>
          <h3 className={`text-sm font-bold uppercase tracking-wider ${accentStyles.title}`}>{title}</h3>
          <span className={`ml-auto text-xs font-bold px-2.5 py-1 rounded-full border ${accentStyles.badge}`}>
            {Object.keys(groupedSchedules).length}
          </span>
        </div>

        {Object.keys(groupedSchedules).length > 0 ? (
          <div className="space-y-2.5">
            {Object.values(groupedSchedules).map((group) => {
              const employee = users.find(u => u.id === group.employeeId);
              // Calculate total hours
              let totalDuration = 0;
              group.shifts.forEach(s => {
                if (s.type === 'unavailable') return;
                const start = s.startTime.split(':');
                const end = s.endTime.split(':');
                let hours = parseInt(end[0]) - parseInt(start[0]);
                if (hours < 0) hours += 24;
                totalDuration += hours;
              });

              return (
                <div
                  key={group.employeeId}
                  className={`group relative p-4 rounded-xl transition-all duration-200 cursor-pointer border-l-[3px] ${group.shifts.some(s => s.type === 'unavailable')
                    ? 'bg-red-50/60 border-l-red-400 hover:bg-red-50'
                    : accent === 'primary'
                      ? 'bg-white border-l-[#481619] hover:shadow-md hover:bg-[#481619]/[0.02]'
                      : 'bg-white border-l-[#481619] hover:shadow-md hover:bg-[#481619]/[0.02]'
                    } border border-[#481619]/20 hover:border-[#481619]/20`}
                  onClick={() => {
                    if (user.role === 'admin') {
                      // Edit the first shift for now, or maybe open a modal to see all?
                      // For simplicity, let's just pick the first one to edit, 
                      // OR we should ideally allow editing the whole set. 
                      // Given the complexity of "edit multiple", I will just open the edit dialog for the first shift
                      // BUT the user might want to edit specific intervals.
                      // Let's just open the FIRST shift for editing for now as a quick fix, 
                      // or better: show edit buttons for EACH interval if expanded?
                      // For this card view, let's keep it simple: click opens the first one.
                      setSelectedSchedule(group.shifts[0]);
                      setIsEditDialogOpen(true);
                    }
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="relative shrink-0">
                        {employee && employee.avatar ? (
                          <img src={employee.avatar} alt={group.employeeName} className="w-10 h-10 rounded-full object-cover ring-2 ring-white shadow-sm" />
                        ) : (
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-sm ${group.shifts.some(s => s.type === 'unavailable') ? 'bg-red-400' : accent === 'primary' ? 'bg-[#481619]' : 'bg-[#481619]'}`}>
                            {group.shifts.some(s => s.type === 'unavailable') ? <CalendarX className="w-4 h-4" /> : group.employeeName.split(' ').map(n => n[0]).join('')}
                          </div>
                        )}
                        {employee && (
                          <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${employee.isOnline ? 'bg-[#481619]' : 'bg-[#E0DDD2]'}`} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#481619] truncate">{group.employeeName}</p>
                        <p className="text-xs text-[#481619]/40 truncate">{group.position}{!group.shifts.some(s => s.type === 'unavailable') && group.location ? ` · ${group.location}` : ''}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {/* List all intervals */}
                      {group.shifts.map((schedule, idx) => (
                        <p key={schedule.id} className={`text-sm font-bold tabular-nums ${schedule.type === 'unavailable' ? 'text-red-500' : 'text-[#481619]'}`}>
                          {schedule.startTime} – {schedule.endTime}
                        </p>
                      ))}

                      <p className="text-[11px] text-[#481619]/40 font-medium mt-0.5">
                        {group.shifts.some(s => s.type === 'unavailable')
                          ? 'Time Off'
                          : `${totalDuration}h total`
                        }
                      </p>
                    </div>
                  </div>
                  {(group.employeeId === user.id || user.role === 'admin' || user.id === 'user-vahid') && (
                    <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-all bg-white/80 rounded-lg p-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-[#481619]/40 hover:text-[#481619] hover:bg-[#481619]/5"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSchedule(group.shifts[0]);
                          setIsEditDialogOpen(true);
                        }}>
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-[#481619]/40 hover:text-red-500 hover:bg-red-50"
                        onClick={(e) => {
                          e.stopPropagation();
                          setScheduleToDelete(group); // Set the whole group to delete
                          setIsDeleteDialogOpen(true);
                        }}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 ${accent === 'primary' ? 'bg-[#481619]/5' : 'bg-[#481619]/5'}`}>
              <Icon className={`w-6 h-6 ${accent === 'primary' ? 'text-[#481619]/30' : 'text-[#481619]/30'}`} />
            </div>
            <p className="text-sm text-[#481619]/40 font-medium">{emptyMessage}</p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-[#E0DDD2]/20">
      <Sidebar />
      <div className="flex-1 overflow-auto">
        <div className="px-10 py-8">
          {/* Header */}
          <div className="flex justify-between items-start mb-10">
            <div>
              <h1 className="text-4xl font-extrabold text-[#481619] tracking-tight">
                {t('schedule.title')}
              </h1>
              <p className="text-[#481619]/40 mt-1.5 text-sm font-medium">{t('schedule.subtitle')}</p>
            </div>
            <Button onClick={() => {
              setAdminFormData({
                ...adminFormData,
                date: selectedDate,
                employeeId: user.role === 'admin' ? '' : user.id,
                isNonAvailable: false
              });
              setIsAdminDialogOpen(true);
            }} className="gap-2 bg-[#481619] hover:bg-[#3A1114] text-white border-0 shadow-md hover:shadow-lg rounded-xl h-10 px-5 text-sm font-semibold transition-all">
              <Plus className="w-4 h-4" />
              {t('schedule.addShift')}
            </Button>
          </div>

          {/* Date Selector */}
          <div className="mb-10">
            <h3 className="text-xs font-bold text-[#481619]/40 uppercase tracking-widest mb-4 ml-1">
              {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </h3>
            <div className="flex gap-2.5 overflow-x-auto pb-2 custom-scrollbar">
              {monthDates.map((date, index) => {
                const dateStr = formatDateLocal(date);
                const isSelected = dateStr === selectedDate;
                const isToday = dateStr === formatDateLocal(new Date());
                const daySchedules = schedules.filter(s => s.date === dateStr);
                const isMonday = date.getDay() === 1;
                const showSeparator = isMonday && index > 0;

                return (
                  <React.Fragment key={dateStr}>
                    {showSeparator && (
                      <div className="flex flex-col justify-center px-2">
                        <div className="h-8 w-[1.5px] bg-[#481619]/10 rounded-full"></div>
                      </div>
                    )}
                    <button
                      onClick={() => setSelectedDate(dateStr)}
                      data-is-today={isToday ? "true" : "false"}
                      className={`flex-shrink-0 relative transition-all duration-300 w-[90px] pt-5 pb-4 rounded-2xl flex flex-col items-center gap-2 ${isSelected
                        ? 'bg-[#481619] shadow-lg shadow-[#481619]/20 scale-[1.04]'
                        : isToday
                          ? 'bg-white shadow-md ring-2 ring-[#481619]/30'
                          : 'bg-white/80 hover:bg-white hover:shadow-md'
                        }`}
                    >
                      <span className={`text-[11px] font-bold tracking-widest uppercase ${isSelected ? 'text-white/60' : isToday ? 'text-[#481619]' : 'text-[#481619]/30'}`}>
                        {date.toLocaleDateString('en-US', { weekday: 'short' })}
                      </span>
                      <span className={`text-3xl font-extrabold leading-none ${isSelected ? 'text-white' : isToday ? 'text-[#481619]' : 'text-[#481619]/70'}`}>
                        {date.getDate()}
                      </span>
                      <div className={`w-7 h-1.5 rounded-full mt-0.5 transition-all ${isSelected
                        ? 'bg-[#481619]'
                        : daySchedules.length > 0
                          ? 'bg-[#481619]/40'
                          : 'bg-transparent'
                        }`} />
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Schedule Card */}
          <div className="bg-white rounded-2xl border border-[#481619]/20 shadow-sm overflow-hidden">
            {/* Card Header */}
            <div className="px-7 py-5 border-b border-[#481619]/20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#481619] flex items-center justify-center shadow-sm">
                  <Calendar className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#481619]">
                    {(() => {
                      const [year, month, day] = selectedDate.split('-').map(Number);
                      const date = new Date(year, month - 1, day);
                      return date.toLocaleDateString('en-US', { weekday: 'long' });
                    })()}
                  </h2>
                  <p className="text-xs text-[#481619]/40 font-medium">
                    {(() => {
                      const [year, month, day] = selectedDate.split('-').map(Number);
                      const date = new Date(year, month - 1, day);
                      return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
                    })()}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#481619]/40">
                <div className="w-2 h-2 rounded-full bg-[#481619]"></div>
                {/* Count unique employees for total */}
                {new Set([...mySchedules, ...teamSchedules].map(s => s.employeeId)).size} staff scheduled today
              </div>
            </div>
            {/* Card Body */}
            <div className="p-7">
              <div className="grid lg:grid-cols-2 gap-10">
                <div>
                  <ScheduleList
                    schedules={mySchedules}
                    title="My Schedule"
                    icon={User}
                    emptyMessage="No shifts scheduled for you"
                    accent="primary"
                  />
                </div>
                <div className="lg:border-l lg:border-[#481619]/20 lg:pl-10">
                  <ScheduleList
                    schedules={teamSchedules}
                    title="Team Schedule"
                    icon={UsersIcon}
                    emptyMessage="No team shifts scheduled"
                    accent="primary"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Add Shift Dialog ─── */}
      <Dialog open={isAdminDialogOpen} onOpenChange={setIsAdminDialogOpen}>
        <DialogContent className="max-w-2xl rounded-2xl border border-[#481619]/20 shadow-2xl bg-white p-0 overflow-hidden [&>button]:text-white [&>button]:hover:text-white/80">
          {/* Modal Header */}
          <div className="px-7 pt-7 pb-5 border-b border-[#481619]/20 bg-[#481619]">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-white">New Shift</DialogTitle>
              <DialogDescription className="text-xs text-white/50 mt-0.5">Configure and assign a work shift</DialogDescription>
            </DialogHeader>
          </div>
          {/* Modal Body — scrollable */}
          <div className="px-7 py-6 space-y-5 max-h-[65vh] overflow-y-auto">
            <div className="grid grid-cols-2 gap-4">
              {user.role === 'admin' && (
                <div>
                  <Label className="text-xs font-semibold text-[#481619]/50 uppercase tracking-wider mb-1.5 block">Employee</Label>
                  <Select value={adminFormData.employeeId} onValueChange={(value) => setAdminFormData({ ...adminFormData, employeeId: value })}>
                    <SelectTrigger className="h-10 text-sm border-[#481619]/20 rounded-xl bg-white">
                      <SelectValue placeholder="Select employee" />
                    </SelectTrigger>
                    <SelectContent>
                      {users.map(emp => (
                        <SelectItem key={emp.id} value={emp.id}>{emp.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className={user.role === 'admin' ? '' : 'col-span-2'}>
                <Label className="text-xs font-semibold text-[#481619]/50 uppercase tracking-wider mb-1.5 block">Date</Label>
                <Input
                  type="date"
                  value={adminFormData.date}
                  onChange={(e) => {
                    const newDate = e.target.value;
                    setAdminFormData({ ...adminFormData, date: newDate });
                    if (selectedDates.includes(newDate)) {
                      setSelectedDates(selectedDates.filter(d => d !== newDate));
                    } else {
                      setSelectedDates([...selectedDates, newDate]);
                    }
                  }}
                  className="h-10 text-sm border-[#481619]/20 rounded-xl bg-white"
                />
                {selectedDates.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedDates.map(date => (
                      <div key={date} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#481619]/5 text-[#481619] rounded-lg text-xs font-semibold border border-[#481619]/10">
                        <span>{new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                        <button type="button" onClick={() => setSelectedDates(selectedDates.filter(d => d !== date))} className="text-[#481619]/40 hover:text-[#481619] text-sm leading-none">×</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold text-[#481619]/50 uppercase tracking-wider mb-2.5 block">Shift Type</Label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setAdminFormData({ ...adminFormData, type: 'office', isWholeDay: false, isNonAvailable: false })}
                  className={`p-3 rounded-xl border-2 transition-all duration-200 text-center ${adminFormData.type === 'office' && !adminFormData.isNonAvailable
                    ? 'border-[#481619] bg-[#481619]/5 shadow-sm'
                    : 'border-[#481619]/20 bg-white hover:border-[#481619]/20'
                    }`}
                >
                  <Briefcase className={`w-5 h-5 mx-auto mb-1 ${adminFormData.type === 'office' && !adminFormData.isNonAvailable ? 'text-[#481619]' : 'text-[#481619]/20'}`} />
                  <div className={`font-bold text-xs ${adminFormData.type === 'office' && !adminFormData.isNonAvailable ? 'text-[#481619]' : 'text-[#481619]/60'}`}>Office</div>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminFormData({ ...adminFormData, type: 'online', isNonAvailable: false })}
                  className={`p-3 rounded-xl border-2 transition-all duration-200 text-center ${adminFormData.type === 'online' && !adminFormData.isNonAvailable
                    ? 'border-[#481619] bg-[#481619]/5 shadow-sm'
                    : 'border-[#481619]/20 bg-white hover:border-[#481619]/20'
                    }`}
                >
                  <Clock className={`w-5 h-5 mx-auto mb-1 ${adminFormData.type === 'online' && !adminFormData.isNonAvailable ? 'text-[#481619]' : 'text-[#481619]/20'}`} />
                  <div className={`font-bold text-xs ${adminFormData.type === 'online' && !adminFormData.isNonAvailable ? 'text-[#481619]' : 'text-[#481619]/60'}`}>Online</div>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminFormData({ ...adminFormData, isNonAvailable: true })}
                  className={`p-3 rounded-xl border-2 transition-all duration-200 text-center ${adminFormData.isNonAvailable
                    ? 'border-red-300 bg-red-50/70 shadow-sm'
                    : 'border-[#481619]/20 bg-white hover:border-[#481619]/20'
                    }`}
                >
                  <CalendarX className={`w-5 h-5 mx-auto mb-1 ${adminFormData.isNonAvailable ? 'text-red-400' : 'text-[#481619]/20'}`} />
                  <div className={`font-bold text-xs ${adminFormData.isNonAvailable ? 'text-red-500' : 'text-[#481619]/60'}`}>Time Off</div>
                </button>
              </div>
            </div>

            {!adminFormData.isNonAvailable && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Label className="text-xs font-semibold text-[#481619]/50 uppercase tracking-wider">Time Intervals</Label>
                  <button type="button" onClick={addTimeInterval} className="flex items-center gap-1 text-xs font-bold text-[#481619] hover:text-[#3A1114] transition-colors">
                    <Plus className="w-3.5 h-3.5" /> Add Interval
                  </button>
                </div>
                <div className="space-y-3">
                  {timeIntervals.map((interval, idx) => (
                    <div key={idx} className="bg-[#481619]/5 rounded-xl p-4 border border-[#481619]/20 relative">
                      {timeIntervals.length > 1 && (
                        <button type="button" onClick={() => removeTimeInterval(idx)} className="absolute top-3 right-3 w-6 h-6 rounded-full flex items-center justify-center text-[#481619]/40 hover:text-red-500 hover:bg-red-50 transition-all">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                      <div className="text-[10px] font-bold text-[#481619]/30 uppercase tracking-wider mb-3">Interval {idx + 1}</div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-[10px] font-semibold text-[#481619]/40 mb-1.5 block">START</label>
                          <select
                            value={interval.start}
                            onChange={(e) => updateInterval(idx, 'start', e.target.value)}
                            className="w-full h-10 px-3 text-sm font-semibold text-[#481619] bg-white border border-[#481619]/20 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#481619]/30 focus:border-[#481619] cursor-pointer"
                          >
                            <option value="" disabled>--:--</option>
                            {HOURS.map(h => (
                              <option key={h.value} value={h.value}>{h.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-[#481619]/40 mb-1.5 block">END</label>
                          <select
                            value={interval.end}
                            onChange={(e) => updateInterval(idx, 'end', e.target.value)}
                            className="w-full h-10 px-3 text-sm font-semibold text-[#481619] bg-white border border-[#481619]/20 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#481619]/30 focus:border-[#481619] cursor-pointer"
                          >
                            <option value="" disabled>--:--</option>
                            {HOURS.map(h => (
                              <option key={h.value} value={h.value}>{h.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex justify-end">
                  {(() => {
                    const { hasOverlap, totalDuration, isIncomplete } = calculateIntervalMetrics(timeIntervals);

                    if (isIncomplete) {
                      return (
                        <div className="text-xs font-bold px-3 py-1.5 rounded-lg border bg-gray-50 text-[#481619]/40 border-gray-200 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          Select times...
                        </div>
                      );
                    }

                    if (hasOverlap) {
                      return (
                        <div className="text-xs font-bold px-3 py-1.5 rounded-lg border bg-red-50 text-red-600 border-red-100 flex items-center gap-1.5 animate-pulse">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Overlap Detected
                        </div>
                      );
                    }
                    return (
                      <div className={`text-xs font-bold px-3 py-1.5 rounded-lg border ${totalDuration < 4
                        ? 'bg-red-50 text-red-600 border-red-100'
                        : 'bg-[#481619]/10 text-[#481619] border-[#481619]/20'
                        }`}>
                        Total: {totalDuration} Hours {totalDuration < 4 && '(Min 4h)'}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Position */}
            <div className="mb-6">
              <label className="text-xs font-bold text-[#481619]/40 uppercase tracking-widest mb-2 block ml-1">Position</label>
              <div className="relative">
                <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#481619]/30" />
                <input
                  type="text"
                  placeholder="e.g. Front Desk, Kitchen"
                  value={adminFormData.position}
                  onChange={(e) => setAdminFormData({ ...adminFormData, position: e.target.value })}
                  className="w-full h-12 pl-10 pr-4 bg-[#F8F9FA] border border-[#481619]/20 rounded-xl text-sm font-semibold text-[#481619] placeholder:text-[#481619]/30 focus:outline-none focus:ring-2 focus:ring-[#481619]/20 focus:border-[#481619] transition-all"
                />
              </div>
            </div>

            {
              adminFormData.isNonAvailable && (
                <div className="bg-red-50 rounded-xl p-3.5 border border-red-100">
                  <p className="text-red-500 text-center text-xs font-semibold">This employee will be marked unavailable.</p>
                </div>
              )
            }
          </div>
          {/* Modal Footer */}
          <div className="px-7 pb-7 flex gap-3">
            <Button onClick={() => setIsAdminDialogOpen(false)} variant="outline" className="flex-1 h-11 text-sm border-[#481619]/20 hover:bg-[#481619]/5 text-[#481619]/50 rounded-xl font-bold uppercase tracking-wide">
              Cancel
            </Button>
            <Button
              onClick={handleAdminAddSchedule}
              className={`flex-1 h-11 text-sm font-bold rounded-xl shadow-lg hover:shadow-xl transition-all hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 ${adminFormData.isNonAvailable
                ? 'bg-red-500 hover:bg-red-600 text-white'
                : 'bg-[#481619] hover:bg-[#3A1114] text-white'
                }`}
              disabled={(() => {
                if (adminFormData.isNonAvailable) {
                  return !adminFormData.employeeId || !adminFormData.date;
                }
                const m = calculateIntervalMetrics(timeIntervals);
                return !adminFormData.employeeId || !adminFormData.date || m.hasOverlap || m.isIncomplete;
              })()}
            >
              <Calendar className="w-4 h-4 mr-2" />
              {adminFormData.isNonAvailable ? 'Mark Unavailable' : 'Schedule Shift'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Edit Shift Dialog ─── */}
      {
        selectedSchedule && (selectedSchedule.employeeId === user.id || user.id === 'user-vahid') && (
          <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
            <DialogContent className="max-w-lg rounded-2xl border border-[#481619]/20 shadow-2xl bg-white p-0 overflow-hidden">
              <div className="px-7 pt-7 pb-5 border-b border-[#481619]/20 bg-[#481619]">
                <DialogHeader>
                  <DialogTitle className="text-xl font-bold text-white">Edit Shift</DialogTitle>
                  <p className="text-xs text-white/50 mt-0.5">Update shift for {selectedSchedule.employeeName}</p>
                </DialogHeader>
              </div>
              <div className="px-7 py-6 space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs font-semibold text-[#481619]/50 uppercase tracking-wider mb-1.5 block">Date</Label>
                    <Input type="date" defaultValue={selectedSchedule.date} className="h-10 text-sm border-[#481619]/20 rounded-xl bg-white" onChange={(e) => setSelectedSchedule({ ...selectedSchedule, date: e.target.value })} />
                  </div>
                  <div>
                    <Label className="text-xs font-semibold text-[#481619]/50 uppercase tracking-wider mb-1.5 block">Position</Label>
                    <Input defaultValue={selectedSchedule.position} placeholder="e.g. Server, Manager" className="h-10 text-sm border-[#481619]/20 rounded-xl bg-white" onChange={(e) => setSelectedSchedule({ ...selectedSchedule, position: e.target.value })} />
                  </div>
                </div>

                <div>
                  <Label className="text-xs font-semibold text-[#481619]/50 uppercase tracking-wider mb-2.5 block">Work Type</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setSelectedSchedule({ ...selectedSchedule, type: 'office' })}
                      className={`p-3 rounded-xl border-2 transition-all duration-200 text-center ${selectedSchedule.type === 'office' ? 'border-[#481619] bg-[#481619]/5 shadow-sm' : 'border-[#481619]/20 bg-white hover:border-[#481619]/20'}`}>
                      <Briefcase className={`w-5 h-5 mx-auto mb-1 ${selectedSchedule.type === 'office' ? 'text-[#481619]' : 'text-[#481619]/20'}`} />
                      <div className={`font-bold text-xs ${selectedSchedule.type === 'office' ? 'text-[#481619]' : 'text-[#481619]/60'}`}>Office</div>
                    </button>
                    <button type="button" onClick={() => setSelectedSchedule({ ...selectedSchedule, type: 'online' })}
                      className={`p-3 rounded-xl border-2 transition-all duration-200 text-center ${selectedSchedule.type === 'online' ? 'border-[#481619] bg-[#481619]/5 shadow-sm' : 'border-[#481619]/20 bg-white hover:border-[#481619]/20'}`}>
                      <Clock className={`w-5 h-5 mx-auto mb-1 ${selectedSchedule.type === 'online' ? 'text-[#481619]' : 'text-[#481619]/20'}`} />
                      <div className={`font-bold text-xs ${selectedSchedule.type === 'online' ? 'text-[#481619]' : 'text-[#481619]/60'}`}>Online</div>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs font-semibold text-[#481619]/50 uppercase tracking-wider mb-1.5 block">Start</Label>
                    <Input type="time" defaultValue={selectedSchedule.startTime} className="h-10 text-sm border-[#481619]/20 rounded-xl bg-white" onChange={(e) => setSelectedSchedule({ ...selectedSchedule, startTime: e.target.value })} />
                  </div>
                  <div>
                    <Label className="text-xs font-semibold text-[#481619]/50 uppercase tracking-wider mb-1.5 block">End</Label>
                    <Input type="time" defaultValue={selectedSchedule.endTime} className="h-10 text-sm border-[#481619]/20 rounded-xl bg-white" onChange={(e) => setSelectedSchedule({ ...selectedSchedule, endTime: e.target.value })} />
                  </div>
                </div>
              </div>
              <div className="px-7 pb-7 flex gap-3">
                <Button onClick={() => { setIsEditDialogOpen(false); setSelectedSchedule(null); }} variant="outline" className="flex-1 h-10 text-sm border-[#481619]/20 hover:bg-[#481619]/5 text-[#481619]/50 rounded-xl font-semibold" disabled={isSaving}>
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    handleEditSchedule(selectedSchedule.id, {
                      employeeId: selectedSchedule.employeeId,
                      employeeName: selectedSchedule.employeeName,
                      date: selectedSchedule.date,
                      startTime: selectedSchedule.startTime,
                      endTime: selectedSchedule.endTime,
                      position: selectedSchedule.position,
                      location: selectedSchedule.type === 'office' ? 'Office' : 'Online',
                      type: selectedSchedule.type
                    });
                  }}
                  className="flex-1 h-10 text-sm font-bold rounded-xl bg-[#481619] hover:bg-[#3A1114] text-white shadow-sm hover:shadow-md transition-all"
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Update Shift'
                  )}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )
      }

      {/* ─── Delete Confirmation Dialog ─── */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="max-w-md rounded-2xl border border-red-100 shadow-xl bg-white p-0 overflow-hidden">
          <div className="px-6 pt-6 pb-4">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mb-4 mx-auto">
              <Trash2 className="w-6 h-6 text-red-500" />
            </div>
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-[#481619] text-center">Delete Shift(s)?</DialogTitle>
              <DialogDescription className="text-center text-[#481619]/60 mt-2">
                Are you sure you want to delete <strong>{scheduleToDelete?.shifts.length}</strong> shift(s) for <strong>{scheduleToDelete?.employeeName}</strong>?
                <br />This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="px-6 pb-6 flex gap-3">
            <Button onClick={() => setIsDeleteDialogOpen(false)} variant="outline" className="flex-1 rounded-xl font-bold text-[#481619]/60 border-[#481619]/10">
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (scheduleToDelete) {
                  scheduleToDelete.shifts.forEach(s => handleDeleteSchedule(s.id));
                  setIsDeleteDialogOpen(false);
                  setScheduleToDelete(null);
                }
              }}
              className="flex-1 rounded-xl font-bold bg-red-500 hover:bg-red-600 text-white border-0"
            >
              Delete Schedule
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Schedule;

