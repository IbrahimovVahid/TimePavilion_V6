import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import Sidebar from '../components/Sidebar';
import LoadingSpinner from '../components/LoadingSpinner';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import {
  CheckSquare, Plus, Clock, User, Loader2, X, Check,
  ListTodo, Calendar, Trash2, AlertCircle, FileText, Download
} from 'lucide-react';
import { DndContext, closestCorners, PointerSensor, useSensor, useSensors, DragOverlay, useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { taskAPI, userAPI } from '../services/api';
import { useToast } from '../hooks/use-toast';

// Droppable Column Component with improved scrolling and design
const DroppableColumn = ({ id, children }) => {
  const { setNodeRef, isOver } = useDroppable({
    id: id,
  });

  return (
    <div
      ref={setNodeRef}
      className={`custom-scrollbar p-4 rounded-xl max-h-[calc(100vh-320px)] overflow-y-auto transition-all duration-300 ${isOver
          ? 'bg-blue-100 dark:bg-blue-900/30 ring-4 ring-blue-400 dark:ring-blue-600 shadow-xl'
          : 'bg-gray-50 dark:bg-gray-800/50'
        }`}
      style={{ minHeight: '500px' }}
    >
      {children}
    </div>
  );
};

// Status configuration with Trello-like colors and dark mode support
const STATUS_CONFIG = {
  pending: {
    label: 'To Do',
    color: 'bg-slate-100 dark:bg-slate-800',
    borderColor: 'border-l-slate-500 dark:border-l-slate-400',
    textColor: 'text-slate-700 dark:text-slate-300',
    badgeColor: 'bg-slate-500 dark:bg-slate-600'
  },
  'in-progress': {
    label: 'In Progress',
    color: 'bg-blue-50 dark:bg-blue-900/30',
    borderColor: 'border-l-blue-500 dark:border-l-blue-400',
    textColor: 'text-blue-700 dark:text-blue-300',
    badgeColor: 'bg-blue-500 dark:bg-blue-600'
  },
  completed: {
    label: 'Done',
    color: 'bg-green-50 dark:bg-green-900/30',
    borderColor: 'border-l-green-600 dark:border-l-green-400',
    textColor: 'text-green-700 dark:text-green-300',
    badgeColor: 'bg-green-600 dark:bg-green-700'
  }
};

// Sortable Task Card Component - Professional Modern Design
const SortableTaskCard = ({ task, users, statuses, onOpenDetail }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const assignedUser = users.find(u => u.id === task.assignedTo);

  // Calculate subtask progress
  const subtasks = task.subtasks || [];
  const completedSubtasks = subtasks.filter(st => st.completed).length;
  const hasSubtasks = subtasks.length > 0;
  const subtaskProgress = hasSubtasks ? (completedSubtasks / subtasks.length) * 100 : 0;

  // Check if task is overdue
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'completed';
  const isDueSoon = task.dueDate && new Date(task.dueDate) < new Date(Date.now() + 2 * 24 * 60 * 60 * 1000) && !isOverdue;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onOpenDetail(task)}
      className={`group relative bg-white dark:bg-gray-800 rounded-xl p-4 cursor-pointer transition-all duration-200 mb-3 border-2 border-transparent hover:border-blue-400 hover:shadow-xl ${isDragging ? 'opacity-50 scale-105 shadow-2xl ring-4 ring-blue-300' : 'shadow-md hover:-translate-y-1'
        }`}
    >
      {/* Priority/Status Indicator - Top Corner Dot */}
      <div className="absolute -top-1 -right-1 w-3 h-3 bg-blue-500 rounded-full border-2 border-white dark:border-gray-800 shadow-sm" />

      {/* Task Title */}
      <h4 className="font-bold text-gray-900 dark:text-white text-sm mb-2 leading-snug pr-4">
        {task.title}
      </h4>

      {/* Task Description */}
      {task.description && (
        <p className="text-xs text-gray-600 dark:text-gray-400 mb-3 line-clamp-2 leading-relaxed">
          {task.description}
        </p>
      )}

      {/* Subtask Progress Bar */}
      {hasSubtasks && (
        <div className="mb-3 bg-gray-50 dark:bg-gray-900 rounded-lg p-2">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="flex items-center gap-1 text-gray-700 dark:text-gray-300 font-medium">
              <CheckSquare className="w-3.5 h-3.5 text-blue-500" />
              {completedSubtasks}/{subtasks.length} Subtasks
            </span>
            <span className={`font-bold ${subtaskProgress === 100 ? 'text-green-600' : 'text-blue-600'}`}>
              {Math.round(subtaskProgress)}%
            </span>
          </div>
          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${subtaskProgress === 100
                  ? 'bg-gradient-to-r from-green-400 to-green-600'
                  : 'bg-gradient-to-r from-blue-400 to-blue-600'
                }`}
              style={{ width: `${subtaskProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Footer Section */}
      <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-gray-700">
        {/* Assigned User with Avatar */}
        <div className="flex items-center gap-2">
          {assignedUser ? (
            <>
              {assignedUser.avatar ? (
                <img
                  src={assignedUser.avatar}
                  alt={assignedUser.name}
                  className="w-7 h-7 rounded-full object-cover border-2 border-gray-200 dark:border-gray-600 shadow-sm"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold shadow-md border-2 border-white dark:border-gray-800">
                  {assignedUser.name.charAt(0).toUpperCase()}
                </div>
              )}
              <span className="text-xs text-gray-700 dark:text-gray-300 font-semibold">
                {assignedUser.name.split(' ')[0]}
              </span>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
                <User className="w-4 h-4 text-gray-400" />
              </div>
              <span className="text-xs text-gray-400">Unassigned</span>
            </div>
          )}
        </div>

        {/* Due Date Badge */}
        {task.dueDate && (
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${isOverdue
              ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
              : isDueSoon
                ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'
                : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
            }`}>
            <Clock className="w-3 h-3" />
            <span>{new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
          </div>
        )}
      </div>

      {/* Overdue Warning Badge */}
      {isOverdue && (
        <div className="absolute top-2 right-2">
          <AlertCircle className="w-4 h-4 text-red-500" />
        </div>
      )}
    </div>
  );
};

const Tasks = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();

  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [showCompleteConfirm, setShowCompleteConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showAddStatusDialog, setShowAddStatusDialog] = useState(false);
  const [showFileVersions, setShowFileVersions] = useState(false);
  const [newStatusLabel, setNewStatusLabel] = useState('');
  const [newStatusColor, setNewStatusColor] = useState('purple');
  const [activeId, setActiveId] = useState(null);
  // 🚨 NEW: Filter state for "My Tasks" toggle
  const [showOnlyMyTasks, setShowOnlyMyTasks] = useState(false);

  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    assignedTo: '',
    dueDate: '',
    links: [] // Array of link objects: [{url: string, label: string}]
  });
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkLabel, setNewLinkLabel] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [tasksData, usersData, statusesData] = await Promise.all([
        taskAPI.getAll(),
        userAPI.getAll(),
        taskAPI.getStatuses()
      ]);
      setTasks(tasksData);
      setUsers(usersData);
      setStatuses(statusesData);
    } catch (error) {
      console.error('Error loading data:', error);
      toast({
        title: 'Error',
        description: 'Failed to load tasks',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTask = async () => {
    if (!newTask.title || !newTask.assignedTo) {
      toast({
        title: 'Missing Fields',
        description: 'Please fill in title and assign to someone',
        variant: 'destructive'
      });
      return;
    }

    try {
      const assignedUser = users.find(u => u.id === newTask.assignedTo);
      await taskAPI.create({
        ...newTask,
        assignedToName: assignedUser?.name || '',
        createdBy: user.id,
        createdAt: new Date().toISOString(), // 🚨 NEW: Track creation timestamp
      });

      toast({
        title: 'Task Created',
        description: 'New task has been added successfully'
      });

      setShowCreateDialog(false);
      setNewTask({ title: '', description: '', assignedTo: '', dueDate: '', links: [] });
      setNewLinkUrl('');
      setNewLinkLabel('');
      loadData();
    } catch (error) {
      console.error('Error creating task:', error);
      toast({
        title: 'Error',
        description: 'Failed to create task',
        variant: 'destructive'
      });
    }
  };

  const handleDragStart = (event) => {
    setActiveId(event.active.id);
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;

    setActiveId(null);

    // If dropped outside any element, task stays in original position
    if (!over) {
      return;
    }

    const activeTask = tasks.find(t => t.id === active.id);
    if (!activeTask) return;

    let newStatus = null;

    // Check if dropped on a column (contains '-column')
    if (String(over.id).includes('-column')) {
      // Dropped on column background
      newStatus = String(over.id).replace('-column', '');
    } else {
      // Dropped on another task - find which column that task belongs to
      const targetTask = tasks.find(t => t.id === over.id);
      if (targetTask) {
        newStatus = targetTask.status;
      } else {
        // Not a valid drop target
        return;
      }
    }

    // Check if status actually changed
    if (!newStatus || activeTask.status === newStatus) {
      return;
    }

    // Verify the new status exists in our statuses list
    const statusObj = statuses.find(s => s.id === newStatus);
    if (!statusObj) {
      return;
    }

    try {
      await taskAPI.update(activeTask.id, { status: newStatus });
      await loadData();

      toast({
        title: 'Task Updated',
        description: `Moved to ${statusObj.label}`
      });
    } catch (error) {
      console.error('Error updating task:', error);
      await loadData();
      toast({
        title: 'Error',
        description: 'Failed to update task',
        variant: 'destructive'
      });
    }
  };

  const handleDragCancel = () => {
    setActiveId(null);
  };

  // Subtask functions
  const handleAddSubtask = async () => {
    if (!newSubtaskTitle.trim() || !selectedTask) return;

    try {
      const updatedTask = await taskAPI.addSubtask(selectedTask.id, { title: newSubtaskTitle });
      setSelectedTask(updatedTask);
      setNewSubtaskTitle('');
      loadData();

      toast({
        title: 'Subtask Added',
        description: 'New subtask created successfully'
      });
    } catch (error) {
      console.error('Error adding subtask:', error);
      toast({
        title: 'Error',
        description: 'Failed to add subtask',
        variant: 'destructive'
      });
    }
  };

  const handleToggleSubtask = async (subtaskId, completed) => {
    if (!selectedTask) return;

    try {
      const updatedTask = await taskAPI.toggleSubtask(selectedTask.id, subtaskId, !completed);
      setSelectedTask(updatedTask);
      loadData();

      // Check if this was the last uncompleted subtask
      const subtasks = updatedTask.subtasks || [];
      const allCompleted = subtasks.every(st => st.completed);
      const wasLastOne = !completed && allCompleted && subtasks.length > 0;

      if (wasLastOne && updatedTask.status !== 'completed') {
        setShowCompleteConfirm(true);
      }
    } catch (error) {
      console.error('Error toggling subtask:', error);
      toast({
        title: 'Error',
        description: 'Failed to update subtask',
        variant: 'destructive'
      });
    }
  };

  const handleDeleteSubtask = async (subtaskId) => {
    if (!selectedTask) return;

    try {
      const updatedTask = await taskAPI.deleteSubtask(selectedTask.id, subtaskId);
      setSelectedTask(updatedTask);
      loadData();

      toast({
        title: 'Subtask Deleted',
        description: 'Subtask removed successfully'
      });
    } catch (error) {
      console.error('Error deleting subtask:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete subtask',
        variant: 'destructive'
      });
    }
  };

  const handleCompleteTask = async (markComplete) => {
    if (!selectedTask) return;

    try {
      if (markComplete) {
        await taskAPI.update(selectedTask.id, { status: 'completed' });
        toast({
          title: 'Task Completed',
          description: 'Great work! Task marked as done.'
        });
      }
      setShowCompleteConfirm(false);
      setShowDetailDialog(false);
      loadData();
    } catch (error) {
      console.error('Error completing task:', error);
      toast({
        title: 'Error',
        description: 'Failed to update task',
        variant: 'destructive'
      });
    }
  };

  const handleDeleteTask = async () => {
    if (!selectedTask) return;

    try {
      await taskAPI.delete(selectedTask.id);
      toast({
        title: 'Task Deleted',
        description: 'Task removed successfully'
      });
      setShowDeleteConfirm(false);
      setSelectedTask(null);
      loadData();
    } catch (error) {
      console.error('Error deleting task:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete task',
        variant: 'destructive'
      });
    }
  };

  const handleAddStatus = async () => {
    if (!newStatusLabel.trim()) {
      toast({
        title: 'Missing Label',
        description: 'Please enter a status label',
        variant: 'destructive'
      });
      return;
    }

    try {
      await taskAPI.createStatus({ label: newStatusLabel, color: newStatusColor });
      toast({
        title: 'Status Created',
        description: 'New status column added successfully'
      });
      setShowAddStatusDialog(false);
      setNewStatusLabel('');
      setNewStatusColor('purple');
      loadData();
    } catch (error) {
      console.error('Error creating status:', error);
      toast({
        title: 'Error',
        description: 'Failed to create status',
        variant: 'destructive'
      });
    }
  };

  // 🚨 NEW: Filter tasks based on "My Tasks" toggle
  const filteredTasks = showOnlyMyTasks
    ? tasks.filter(t => t.assignedTo === user.id)
    : tasks;

  // Count my tasks
  const myTasksCount = tasks.filter(t => t.assignedTo === user.id).length;

  // Group tasks by status and sort by assignee name alphabetically
  const tasksByStatus = {};
  statuses.forEach(status => {
    const statusTasks = filteredTasks.filter(t => t.status === status.id);
    // Sort tasks by assignee name alphabetically
    statusTasks.sort((a, b) => {
      const userA = users.find(u => u.id === a.assignedTo);
      const userB = users.find(u => u.id === b.assignedTo);
      const nameA = userA?.name || '';
      const nameB = userB?.name || '';
      return nameA.localeCompare(nameB);
    });
    tasksByStatus[status.id] = statusTasks;
  });

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-900">
      <Sidebar />

      <div className="flex-1 overflow-auto">
        <div className="p-8">
          {/* Header - Modern Design */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-2">
                  Tasks
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                  Manage your team's tasks and projects
                </p>
              </div>
              <div className="flex gap-3">
                <Button
                  onClick={() => setShowAddStatusDialog(true)}
                  variant="outline"
                  className="gap-2 h-12 px-6 border-2 hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <Plus className="w-5 h-5" />
                  Add Status
                </Button>
                <Button
                  onClick={() => setShowCreateDialog(true)}
                  className="gap-2 h-12 px-6 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 shadow-lg"
                >
                  <Plus className="w-5 h-5" />
                  New Task
                </Button>
              </div>
            </div>

            {/* 🚨 NEW: Filter Bar with Stats */}
            <div className="flex items-center justify-between p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm">
              <div className="flex items-center gap-6">
                {/* Total Tasks */}
                <div className="flex items-center gap-2">
                  <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
                    <ListTodo className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Total Tasks</p>
                    <p className="text-lg font-bold text-gray-900 dark:text-white">{tasks.length}</p>
                  </div>
                </div>

                {/* My Tasks Count */}
                <div className="flex items-center gap-2">
                  <div className="bg-purple-100 dark:bg-purple-900/30 p-2 rounded-lg">
                    <User className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">My Tasks</p>
                    <p className="text-lg font-bold text-gray-900 dark:text-white">{myTasksCount}</p>
                  </div>
                </div>
              </div>

              {/* My Tasks Toggle Button */}
              <Button
                onClick={() => setShowOnlyMyTasks(!showOnlyMyTasks)}
                variant={showOnlyMyTasks ? "default" : "outline"}
                className={`gap-2 h-11 px-6 transition-all ${showOnlyMyTasks
                    ? 'bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white shadow-lg'
                    : 'border-2 hover:bg-purple-50 dark:hover:bg-purple-900/20'
                  }`}
              >
                <User className="w-5 h-5" />
                {showOnlyMyTasks ? 'Showing My Tasks' : 'Show Only My Tasks'}
                {showOnlyMyTasks && (
                  <span className="bg-white/20 px-2 py-0.5 rounded-full text-xs font-bold">
                    {myTasksCount}
                  </span>
                )}
              </Button>
            </div>
          </div>

          {/* Kanban Board */}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <div className="grid grid-cols-1 gap-6" style={{ gridTemplateColumns: `repeat(${statuses.length}, minmax(280px, 1fr))` }}>
              {statuses.map(status => {
                const colorClasses = {
                  slate: { bg: 'bg-gradient-to-br from-slate-50 to-slate-100', text: 'text-slate-800', badge: 'bg-slate-600', dot: 'bg-slate-500', border: 'border-slate-200' },
                  blue: { bg: 'bg-gradient-to-br from-blue-50 to-blue-100', text: 'text-blue-800', badge: 'bg-blue-600', dot: 'bg-blue-500', border: 'border-blue-200' },
                  green: { bg: 'bg-gradient-to-br from-green-50 to-green-100', text: 'text-green-800', badge: 'bg-green-600', dot: 'bg-green-600', border: 'border-green-200' },
                  purple: { bg: 'bg-gradient-to-br from-purple-50 to-purple-100', text: 'text-purple-800', badge: 'bg-purple-600', dot: 'bg-purple-500', border: 'border-purple-200' },
                  orange: { bg: 'bg-gradient-to-br from-orange-50 to-orange-100', text: 'text-orange-800', badge: 'bg-orange-600', dot: 'bg-orange-500', border: 'border-orange-200' },
                  red: { bg: 'bg-gradient-to-br from-red-50 to-red-100', text: 'text-red-800', badge: 'bg-red-600', dot: 'bg-red-500', border: 'border-red-200' },
                  yellow: { bg: 'bg-gradient-to-br from-yellow-50 to-yellow-100', text: 'text-yellow-800', badge: 'bg-yellow-600', dot: 'bg-yellow-500', border: 'border-yellow-200' },
                  pink: { bg: 'bg-gradient-to-br from-pink-50 to-pink-100', text: 'text-pink-800', badge: 'bg-pink-600', dot: 'bg-pink-500', border: 'border-pink-200' },
                };
                const colors = colorClasses[status.color] || colorClasses.slate;
                const statusTasks = tasksByStatus[status.id] || [];

                return (
                  <div key={status.id} className="flex flex-col">
                    {/* Column Header - Modern Design */}
                    <div className={`${colors.bg} rounded-xl p-4 mb-3 border-2 ${colors.border} shadow-sm`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-3 h-3 rounded-full ${colors.dot} shadow-sm`}></div>
                          <h3 className={`font-bold text-base ${colors.text}`}>
                            {status.label}
                          </h3>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`${colors.badge} text-white text-xs font-bold px-3 py-1 rounded-full shadow-sm`}>
                            {statusTasks.length}
                          </span>
                          {!status.isDefault && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={async (e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                console.log('Delete button clicked for status:', status);
                                if (window.confirm(`Delete "${status.label}" status? All tasks in this column will be moved to "To Do".`)) {
                                  try {
                                    console.log('Deleting status:', status.id);
                                    await taskAPI.deleteStatus(status.id);
                                    toast({
                                      title: 'Status Deleted',
                                      description: `${status.label} column removed`
                                    });
                                    await loadData();
                                  } catch (error) {
                                    console.error('Error deleting status:', error);
                                    toast({
                                      title: 'Error',
                                      description: error.message || 'Failed to delete status',
                                      variant: 'destructive'
                                    });
                                  }
                                }
                              }}
                              className="h-6 w-6 p-0 hover:bg-red-100 text-red-600 hover:text-red-700 rounded-lg"
                              title="Delete this status column"
                            >
                              <X className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                    <DroppableColumn id={`${status.id}-column`}>
                      <SortableContext items={statusTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                        {statusTasks.map(task => (
                          <SortableTaskCard
                            key={task.id}
                            task={task}
                            users={users}
                            statuses={statuses}
                            onOpenDetail={setSelectedTask}
                          />
                        ))}
                      </SortableContext>
                      {statusTasks.length === 0 && (
                        <div className="text-center py-8 text-gray-400">
                          <ListTodo className="w-12 h-12 mx-auto mb-2 opacity-50" />
                          <p className="text-sm">No tasks</p>
                        </div>
                      )}
                    </DroppableColumn>
                  </div>
                );
              })}
            </div>

            {/* Drag Overlay - shows the dragging task */}
            <DragOverlay>
              {activeId ? (() => {
                const draggedTask = tasks.find(t => t.id === activeId);
                if (!draggedTask) return null;

                const assignedUser = users.find(u => u.id === draggedTask.assignedTo);

                // Get status styling from statuses array
                const taskStatus = statuses.find(s => s.id === draggedTask.status);
                const colorClasses = {
                  slate: { bg: 'bg-slate-100', border: 'border-l-slate-500' },
                  blue: { bg: 'bg-blue-50', border: 'border-l-blue-500' },
                  green: { bg: 'bg-green-50', border: 'border-l-green-600' },
                  purple: { bg: 'bg-purple-100', border: 'border-l-purple-500' },
                  orange: { bg: 'bg-orange-100', border: 'border-l-orange-500' },
                  red: { bg: 'bg-red-100', border: 'border-l-red-500' },
                  yellow: { bg: 'bg-yellow-100', border: 'border-l-yellow-500' },
                  pink: { bg: 'bg-pink-100', border: 'border-l-pink-500' },
                };
                const colors = taskStatus ? (colorClasses[taskStatus.color] || colorClasses.slate) : colorClasses.slate;

                const subtasks = draggedTask.subtasks || [];
                const completedSubtasks = subtasks.filter(st => st.completed).length;
                const hasSubtasks = subtasks.length > 0;
                const subtaskProgress = hasSubtasks ? (completedSubtasks / subtasks.length) * 100 : 0;

                return (
                  <div className={`${colors.bg} ${colors.border} rounded-lg shadow-2xl border-l-4 p-4 cursor-grabbing opacity-90 rotate-3 scale-105`}>
                    <h4 className="font-semibold text-gray-900 text-sm mb-2 line-clamp-2">{draggedTask.title}</h4>

                    {draggedTask.description && (
                      <p className="text-xs text-gray-600 mb-3 line-clamp-2">{draggedTask.description}</p>
                    )}

                    {hasSubtasks && (
                      <div className="mb-3">
                        <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                          <span className="flex items-center gap-1">
                            <CheckSquare className="w-3 h-3" />
                            {completedSubtasks}/{subtasks.length}
                          </span>
                          <span>{Math.round(subtaskProgress)}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-1.5">
                          <div
                            className={`h-1.5 rounded-full transition-all duration-300 ${subtaskProgress === 100 ? 'bg-green-500' : 'bg-blue-500'
                              }`}
                            style={{ width: `${subtaskProgress}%` }}
                          ></div>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-200">
                      <div className="flex items-center gap-2">
                        {assignedUser && (
                          <div className="flex items-center gap-2">
                            {assignedUser.avatar ? (
                              <img
                                src={assignedUser.avatar}
                                alt={assignedUser.name}
                                className="w-6 h-6 rounded-full object-cover border border-gray-200"
                              />
                            ) : (
                              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white text-xs font-semibold">
                                {assignedUser.name.charAt(0)}
                              </div>
                            )}
                            <span className="text-xs text-gray-600 font-medium">
                              {assignedUser.name.split(' ')[0]}
                            </span>
                          </div>
                        )}
                      </div>

                      {draggedTask.dueDate && (
                        <div className="flex items-center gap-1 text-xs text-gray-500">
                          <Clock className="w-3 h-3" />
                          <span>{new Date(draggedTask.dueDate).toLocaleDateString()}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })() : null}
            </DragOverlay>
          </DndContext>
        </div>
      </div>

      {/* Create Task Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create New Task</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <Label>Task Title *</Label>
              <Input
                value={newTask.title}
                onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                placeholder="Enter task title"
                className="mt-1"
              />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea
                value={newTask.description}
                onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                placeholder="Add task description"
                rows={3}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Assign To *</Label>
              <Select value={newTask.assignedTo} onValueChange={(value) => setNewTask({ ...newTask, assignedTo: value })}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select team member" />
                </SelectTrigger>
                <SelectContent>
                  {users.map(user => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Deadline (Optional)</Label>
              <Input
                type="date"
                value={newTask.dueDate}
                onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Links (Optional)</Label>
              <div className="space-y-2 mt-1">
                {/* Display existing links */}
                {newTask.links && newTask.links.length > 0 && (
                  <div className="space-y-1">
                    {newTask.links.map((link, idx) => (
                      <div key={idx} className="flex items-center gap-2 p-2 bg-gray-50 rounded border">
                        <a href={link.url} target="_blank" rel="noopener noreferrer" className="flex-1 text-sm text-blue-600 hover:underline truncate">
                          {link.label || link.url}
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            const updatedLinks = newTask.links.filter((_, i) => i !== idx);
                            setNewTask({ ...newTask, links: updatedLinks });
                          }}
                          className="text-red-500 hover:text-red-700"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add new link */}
                <div className="flex gap-2">
                  <Input
                    type="text"
                    value={newLinkLabel}
                    onChange={(e) => setNewLinkLabel(e.target.value)}
                    placeholder="Label (e.g., Figma)"
                    className="w-1/3"
                  />
                  <Input
                    type="url"
                    value={newLinkUrl}
                    onChange={(e) => setNewLinkUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    onClick={() => {
                      if (newLinkUrl.trim()) {
                        setNewTask({
                          ...newTask,
                          links: [...(newTask.links || []), { url: newLinkUrl, label: newLinkLabel }]
                        });
                        setNewLinkUrl('');
                        setNewLinkLabel('');
                      }
                    }}
                    size="sm"
                    variant="outline"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-1">Add reference links (Figma, docs, etc.)</p>
            </div>
            <div className="flex gap-3 pt-4">
              <Button onClick={() => setShowCreateDialog(false)} variant="outline" className="flex-1">
                Cancel
              </Button>
              <Button onClick={handleCreateTask} className="flex-1 bg-blue-600 hover:bg-blue-700">
                Create Task
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Task Detail Dialog with Subtasks */}
      <Dialog open={selectedTask !== null && !showCompleteConfirm} onOpenChange={(open) => !open && setSelectedTask(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selectedTask && (
            <>
              <DialogHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <DialogTitle className="text-2xl mb-2">{selectedTask.title}</DialogTitle>
                    <div className="flex items-center gap-2">
                      {(() => {
                        const taskStatus = statuses.find(s => s.id === selectedTask.status);
                        const colorMap = {
                          slate: 'bg-slate-500',
                          blue: 'bg-blue-500',
                          green: 'bg-green-600',
                          purple: 'bg-purple-500',
                          orange: 'bg-orange-500',
                          red: 'bg-red-500',
                          yellow: 'bg-yellow-500',
                          pink: 'bg-pink-500'
                        };
                        const badgeColor = taskStatus ? colorMap[taskStatus.color] || 'bg-slate-500' : 'bg-slate-500';
                        const statusLabel = taskStatus ? taskStatus.label : 'Unknown';

                        return (
                          <span className={`${badgeColor} text-white text-xs px-2 py-1 rounded-full`}>
                            {statusLabel}
                          </span>
                        );
                      })()}
                      {selectedTask.dueDate && (
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(selectedTask.dueDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-6 pt-4">
                {/* Description */}
                {selectedTask.description && (
                  <div>
                    <h4 className="font-semibold text-gray-900 mb-2">Description</h4>
                    <p className="text-gray-700 text-sm">{selectedTask.description}</p>
                  </div>
                )}

                {/* Links */}
                {((selectedTask.links && selectedTask.links.length > 0) || selectedTask.link) && (
                  <div>
                    <h4 className="font-semibold text-gray-900 mb-2">Links</h4>
                    <div className="space-y-2">
                      {/* Handle old single link format */}
                      {selectedTask.link && !selectedTask.links && (
                        <a
                          href={selectedTask.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-blue-600 hover:text-blue-800 underline flex items-center gap-1"
                        >
                          {selectedTask.link}
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                          </svg>
                        </a>
                      )}
                      {/* Handle new multiple links format */}
                      {selectedTask.links && selectedTask.links.map((link, idx) => (
                        <a
                          key={idx}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-sm text-blue-600 hover:text-blue-800 underline flex items-center gap-1"
                        >
                          {link.label ? `${link.label} - ${link.url}` : link.url}
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                          </svg>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Assigned User */}
                <div>
                  <h4 className="font-semibold text-gray-900 dark:text-white mb-2">Assigned To</h4>
                  <div className="flex items-center gap-2">
                    {users.find(u => u.id === selectedTask.assignedTo)?.avatar ? (
                      <img
                        src={users.find(u => u.id === selectedTask.assignedTo)?.avatar}
                        alt={selectedTask.assignedToName}
                        className="w-8 h-8 rounded-full object-cover border-2 border-gray-200 dark:border-gray-600"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white text-sm font-semibold">
                        {selectedTask.assignedToName?.charAt(0)}
                      </div>
                    )}
                    <span className="text-sm text-gray-700 dark:text-gray-300">{selectedTask.assignedToName}</span>
                  </div>
                </div>

                {/* 🚨 NEW: Dates Section - Created At & Due Date */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Created Date */}
                  <div>
                    <h4 className="font-semibold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-gray-500" />
                      Created
                    </h4>
                    <div className="text-sm text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-800 p-3 rounded-lg">
                      {selectedTask.createdAt
                        ? new Date(selectedTask.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                        : 'Not available'}
                    </div>
                  </div>

                  {/* Due Date - Editable for Vahid */}
                  <div>
                    <h4 className="font-semibold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-orange-500" />
                      Due Date
                      {user.id === 'user-vahid' && (
                        <span className="text-xs text-gray-500 font-normal">(editable)</span>
                      )}
                    </h4>
                    {user.id === 'user-vahid' ? (
                      <Input
                        type="date"
                        value={selectedTask.dueDate ? new Date(selectedTask.dueDate).toISOString().split('T')[0] : ''}
                        onChange={async (e) => {
                          const newDueDate = e.target.value;
                          try {
                            // Update task with new due date
                            await taskAPI.update(selectedTask.id, {
                              ...selectedTask,
                              dueDate: newDueDate
                            });

                            // Update local state
                            setSelectedTask({
                              ...selectedTask,
                              dueDate: newDueDate
                            });

                            // Refresh tasks list
                            loadData();

                            toast({
                              title: 'Due Date Updated',
                              description: `New deadline: ${new Date(newDueDate).toLocaleDateString()}`
                            });
                          } catch (error) {
                            toast({
                              title: 'Error',
                              description: 'Failed to update due date',
                              variant: 'destructive'
                            });
                          }
                        }}
                        className="text-sm"
                      />
                    ) : (
                      <div className="text-sm text-gray-700 dark:text-gray-300 bg-orange-50 dark:bg-orange-900/20 p-3 rounded-lg flex items-center gap-2">
                        {selectedTask.dueDate
                          ? new Date(selectedTask.dueDate).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric'
                          })
                          : 'No deadline set'}
                      </div>
                    )}
                  </div>
                </div>

                {/* File Versions Section */}
                {selectedTask.attachments && selectedTask.attachments.length > 0 && (
                  <div className="border-t pt-6">
                    <button
                      onClick={() => setShowFileVersions(!showFileVersions)}
                      className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors mb-3"
                    >
                      <div className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                        <h4 className="font-semibold text-gray-900 dark:text-white">
                          File Versions ({selectedTask.attachments.length})
                        </h4>
                      </div>
                      <div className={`transform transition-transform ${showFileVersions ? 'rotate-180' : ''}`}>
                        ▼
                      </div>
                    </button>

                    {showFileVersions && (
                      <div className="space-y-3">
                        {selectedTask.attachments.map((file, idx) => (
                          <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors">
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                              <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{file.fileName}</p>
                                <div className="flex items-center gap-3 mt-1">
                                  <span className="text-xs text-gray-500 dark:text-gray-400">
                                    v{selectedTask.attachments.length - idx}
                                  </span>
                                  <span className="text-xs text-gray-500 dark:text-gray-400">
                                    {new Date(file.uploadedAt).toLocaleString()}
                                  </span>
                                  {file.uploadedByName && (
                                    <span className="text-xs text-gray-500 dark:text-gray-400">
                                      by {file.uploadedByName}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 ml-3">
                              <a
                                href={file.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-2 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded transition-colors"
                                title="View"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                </svg>
                              </a>
                              <a
                                href={file.fileUrl}
                                download
                                className="p-2 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/30 rounded transition-colors"
                                title="Download"
                              >
                                <Download className="w-4 h-4" />
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Subtasks Section */}
                <div className="border-t pt-6">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                      <CheckSquare className="w-5 h-5" />
                      Subtasks
                    </h4>
                    {selectedTask.subtasks && selectedTask.subtasks.length > 0 && (
                      <span className="text-sm text-gray-500">
                        {selectedTask.subtasks.filter(st => st.completed).length}/{selectedTask.subtasks.length} completed
                      </span>
                    )}
                  </div>

                  {/* Add Subtask */}
                  <div className="flex gap-2 mb-4">
                    <Input
                      value={newSubtaskTitle}
                      onChange={(e) => setNewSubtaskTitle(e.target.value)}
                      placeholder="Add a subtask..."
                      onKeyPress={(e) => e.key === 'Enter' && handleAddSubtask()}
                      className="flex-1"
                    />
                    <Button onClick={handleAddSubtask} size="sm" className="bg-blue-600 hover:bg-blue-700">
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>

                  {/* Subtasks List */}
                  <div className="space-y-2">
                    {selectedTask.subtasks && selectedTask.subtasks.length > 0 ? (
                      selectedTask.subtasks.map((subtask) => (
                        <div
                          key={subtask.id}
                          className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors group"
                        >
                          <button
                            onClick={() => handleToggleSubtask(subtask.id, subtask.completed)}
                            className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-all ${subtask.completed
                                ? 'bg-green-500 border-green-500'
                                : 'border-gray-300 hover:border-green-500'
                              }`}
                          >
                            {subtask.completed && <Check className="w-3 h-3 text-white" />}
                          </button>
                          <span className={`flex-1 text-sm ${subtask.completed ? 'line-through text-gray-400' : 'text-gray-700'
                            }`}>
                            {subtask.title}
                          </span>
                          <button
                            onClick={() => handleDeleteSubtask(subtask.id)}
                            className="opacity-0 group-hover:opacity-100 text-red-500 hover:text-red-700 transition-opacity"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-gray-400 text-center py-4">No subtasks yet. Add one above!</p>
                    )}
                  </div>
                </div>

                {/* Delete Task Button - At bottom, separate from close */}
                <div className="border-t pt-6 mt-6">
                  <Button
                    variant="outline"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="w-full border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700 hover:border-red-400"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete Task
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Complete Task Confirmation Dialog */}
      <Dialog open={showCompleteConfirm} onOpenChange={setShowCompleteConfirm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-green-600">
              <CheckSquare className="w-6 h-6" />
              All Subtasks Complete!
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <p className="text-gray-700">
              You've completed all subtasks for this task. Would you like to mark the entire task as complete?
            </p>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-sm text-blue-700">
                💡 You can always add more subtasks if needed, or mark the task as complete now.
              </p>
            </div>
            <div className="flex gap-3 pt-4">
              <Button
                onClick={() => handleCompleteTask(false)}
                variant="outline"
                className="flex-1"
              >
                Add More Subtasks
              </Button>
              <Button
                onClick={() => handleCompleteTask(true)}
                className="flex-1 bg-green-600 hover:bg-green-700"
              >
                <Check className="w-4 h-4 mr-2" />
                Mark Complete
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Task Confirmation Dialog */}
      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertCircle className="w-6 h-6" />
              Delete Task?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <p className="text-gray-700">
              Are you sure you want to delete "<strong>{selectedTask?.title}</strong>"? This action cannot be undone.
            </p>
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-sm text-red-700">
                ⚠️ All subtasks, attachments, and work history will be permanently deleted.
              </p>
            </div>
            <div className="flex gap-3 pt-4">
              <Button
                onClick={() => setShowDeleteConfirm(false)}
                variant="outline"
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={handleDeleteTask}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Delete Task
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Status Dialog */}
      <Dialog open={showAddStatusDialog} onOpenChange={setShowAddStatusDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add New Status Column</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <Label>Status Label *</Label>
              <Input
                value={newStatusLabel}
                onChange={(e) => setNewStatusLabel(e.target.value)}
                placeholder="e.g. In Review, Testing"
                className="mt-1"
              />
            </div>
            <div>
              <Label>Color</Label>
              <Select value={newStatusColor} onValueChange={setNewStatusColor}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="purple">Purple</SelectItem>
                  <SelectItem value="orange">Orange</SelectItem>
                  <SelectItem value="red">Red</SelectItem>
                  <SelectItem value="yellow">Yellow</SelectItem>
                  <SelectItem value="pink">Pink</SelectItem>
                  <SelectItem value="blue">Blue</SelectItem>
                  <SelectItem value="green">Green</SelectItem>
                  <SelectItem value="slate">Slate</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-sm text-blue-700">
                💡 New status will be added before the "Done" column
              </p>
            </div>
            <div className="flex gap-3 pt-4">
              <Button onClick={() => setShowAddStatusDialog(false)} variant="outline" className="flex-1">
                Cancel
              </Button>
              <Button onClick={handleAddStatus} className="flex-1 bg-blue-600 hover:bg-blue-700">
                Add Status
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Tasks;
