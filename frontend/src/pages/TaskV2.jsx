import React, { useState, useEffect, Suspense } from 'react';
import { useAuth } from '../context/AuthContext';
import Sidebar from '../components/Sidebar';
import LoadingSpinner from '../components/LoadingSpinner';
import TaskHeader from '../components/tasks/TaskHeader';
import ProjectTimeline from '../components/tasks/ProjectTimeline';
import WorkStreamList from '../components/tasks/WorkStreamList';
import CreateStreamDialog from '../components/tasks/modals/CreateStreamDialog';
import CreateTaskDialog from '../components/tasks/modals/CreateTaskDialog';
import EditStreamDialog from '../components/tasks/modals/EditStreamDialog';
import { taskV2API } from '../services/taskV2Firebase';
import { userAPI } from '../services/api';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// DnD Kit Imports
import {
  DndContext,
  DragOverlay,
  useSensor,
  useSensors,
  PointerSensor,
  defaultDropAnimationSideEffects,
} from '@dnd-kit/core';
import TaskDetailDialog from '../components/tasks/modals/TaskDetailDialog';
import TaskCardPreview from '../components/tasks/TaskCardPreview';

const TaskV2 = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);

  // UI State
  // Determine initial phase based on date
  const getInitialPhase = () => {
    const today = new Date();
    // Phase A: Before Dec 1, 2025
    if (today < new Date(2025, 11, 1)) return 'Phase A';
    // Phase B: Dec 1, 2025 - Feb 22, 2026
    if (today <= new Date(2026, 1, 22)) return 'Phase B';
    // Phase C: Feb 23, 2026 - May 31, 2026
    if (today <= new Date(2026, 4, 31)) return 'Phase C';
    // Phase D: June 1, 2026 onwards
    return 'Phase D';
  };

  // UI State
  const [activePhase, setActivePhase] = useState(getInitialPhase());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWeekId, setSelectedWeekId] = useState(null);
  const [selectedUserId, setSelectedUserId] = useState('all'); // Filter state
  const [expandAllTrigger, setExpandAllTrigger] = useState(0); // Trigger for expand all
  const [collapseAllTrigger, setCollapseAllTrigger] = useState(0); // Trigger for collapse all

  // Dialog State
  const [isCreateStreamOpen, setIsCreateStreamOpen] = useState(false);
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [isEditStreamOpen, setIsEditStreamOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState({ isOpen: false, type: null, id: null, title: '' });

  const [selectedStreamId, setSelectedStreamId] = useState(null);
  const [streamToEdit, setStreamToEdit] = useState(null);

  // Task Detail Dialog
  const [isTaskDetailOpen, setIsTaskDetailOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);

  // DnD State
  const [activeDragItem, setActiveDragItem] = useState(null);

  // Data State
  const [streams, setStreams] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);

  useEffect(() => {
    // Fetch users for assignment
    const fetchUsers = async () => {
      try {
        const data = await userAPI.getAll();
        setUsers(data);
      } catch (error) {
        console.error("Failed to fetch users:", error);
      }
    };
    fetchUsers();
  }, []);

  // Sensors for DnD (improve touch/click detection)
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5, // minimum distance to trigger drag
      },
    })
  );

  const streamsLoadedRef = React.useRef(false);
  const tasksLoadedRef = React.useRef(false);

  useEffect(() => {
    // Subscribe to real-time updates
    const unsubscribeStreams = taskV2API.subscribeToWorkstreams((data) => {
      console.log("Loaded streams:", data.length);
      setStreams(data);
      streamsLoadedRef.current = true;
      if (tasksLoadedRef.current) setLoading(false);
    });

    const unsubscribeTasks = taskV2API.subscribeToTasks((data) => {
      console.log("Loaded tasks:", data.length);
      setTasks(data);
      tasksLoadedRef.current = true;
      if (streamsLoadedRef.current) setLoading(false);
    });

    return () => {
      unsubscribeStreams();
      unsubscribeTasks();
    };
  }, []);

  // --- Helper: Recursive Search ---
  const doesTaskMatch = (task, query) => {
    if (!query) return true;
    const lowerQuery = query.toLowerCase();

    // 1. Check Title
    if (task.title?.toLowerCase().includes(lowerQuery)) return true;

    // 2. Check Description
    if (task.description?.toLowerCase().includes(lowerQuery)) return true;

    // 3. Check Subtasks (Recursive)
    if (task.subtasks && task.subtasks.length > 0) {
      return task.subtasks.some(sub => doesSubtaskMatch(sub, lowerQuery));
    }

    return false;
  };

  const doesSubtaskMatch = (subtask, query) => {
    if (subtask.text?.toLowerCase().includes(query)) return true;
    if (subtask.subtasks && subtask.subtasks.length > 0) {
      return subtask.subtasks.some(child => doesSubtaskMatch(child, query));
    }
    return false;
  };


  // --- Helper: Robust Phase Matching ---
  const getPhaseLetter = (phaseStr) => {
    if (!phaseStr) return '';
    const normalized = phaseStr.toLowerCase().trim();
    // Handles "Phase A", "Phase-A", "PhaseA", or just "A"
    const match = normalized.match(/phase[\s-]*([a-d])/) || normalized.match(/([a-d])$/);
    return match ? match[1] : normalized.split(/[\s-]+/).pop();
  };

  const activePhaseLetter = getPhaseLetter(activePhase);

  // 1. Filter Tasks first
  const filteredTasks = tasks.filter(task => {
    // Basic Search Query
    if (searchQuery && !doesTaskMatch(task, searchQuery)) return false;

    // Phase & Stream Filtering
    if (task.streamId) {
      const stream = streams.find(s => String(s.id).trim() === String(task.streamId).trim());
      if (stream) {
        const streamPhaseLetter = getPhaseLetter(stream.phase);
        // Only hide if it explicitly belongs to a different phase
        if (activePhaseLetter && streamPhaseLetter && activePhaseLetter.toLowerCase() !== streamPhaseLetter.toLowerCase()) {
          return false;
        }
      }
    }

    // Week Filtering (The most likely culprit for hidden tasks)
    if (selectedWeekId) {
      const taskWeek = String(task.week || '').trim();
      const taskWeeks = Array.isArray(task.weeks) ? task.weeks.map(w => String(w).trim()) : [];
      const selWeek = String(selectedWeekId).trim();

      // Debugging weak matching
      const taskWeekLower = taskWeek ? taskWeek.toLowerCase() : '';
      const selWeekLower = selWeek.toLowerCase();
      const taskWeeksLower = taskWeeks.map(w => w.toLowerCase());

      // Check if it's "unscheduled"
      const isUnscheduled = !taskWeek || taskWeek === 'none' || taskWeek === 'undefined' || (taskWeeks.length === 0 && !taskWeek);

      const matchesMainWeek = taskWeekLower && (
        taskWeekLower === selWeekLower ||
        selWeekLower.includes(taskWeekLower) ||
        taskWeekLower.includes(selWeekLower)
      );

      const matchesWeeksArray = taskWeeksLower.some(w =>
        w === selWeekLower ||
        selWeekLower.includes(w) ||
        w.includes(selWeekLower)
      );

      // Inclusive Rule: Show if it matches OR if it has NO schedule
      // USER REQUEST: "Make sure the week of the task doesnt play any role."
      // Disabling week filtering to show ALL tasks in this phase/stream.
      /*
      if (!isUnscheduled && !matchesMainWeek && !matchesWeeksArray) {
        // console.log(`[Filter Debug] Hiding Task: ${task.title} | TaskWeek: ${taskWeek} | SelWeek: ${selWeek}`);
        return false;
      }
      */
    }

    // User Filter
    if (selectedUserId && selectedUserId !== 'all') {
      if (String(task.assignedTo) !== String(selectedUserId)) return false;
    }

    return true;
  });

  // Debugging logs for the user's console
  useEffect(() => {
    if (tasks.length > 0) {
      console.log(`🔍 Visibility Check: Total=${tasks.length}, Filtered=${filteredTasks.length}, ActivePhase=${activePhase}, Week=${selectedWeekId}`);
      const modelTasks = tasks.filter(t => t.title?.toLowerCase().includes('model'));
      if (modelTasks.length > 0) {
        console.log("🛠️ Model Tasks Data:", modelTasks.map(t => ({ id: t.id, stream: t.streamId, week: t.week, weeks: t.weeks })));
      }
    }
  }, [tasks.length, filteredTasks.length, activePhase, selectedWeekId]);

  // 2. Filter Streams
  const filteredStreams = streams.filter(stream => {
    // Phase Check
    const streamPhaseLetter = getPhaseLetter(stream.phase);
    // Robust Phase Check: Case-insensitive
    if (activePhaseLetter && streamPhaseLetter && activePhaseLetter.toLowerCase() !== streamPhaseLetter.toLowerCase()) {
      return false;
    }

    // Search Query (Special Case: Show stream if title matches OR has matching tasks)
    if (searchQuery) {
      const streamMatches = stream.title?.toLowerCase().includes(searchQuery.toLowerCase());
      const hasVisibleTasks = filteredTasks.some(t => t.streamId === stream.id);
      return streamMatches || hasVisibleTasks;
    }

    // NEW: If no search is active, show ALL streams in this phase
    // This ensures newly created/empty streams are visible even when a week/user filter is active
    return true;
  });


  // Handlers
  const handleAddStreamClick = () => {
    setIsCreateStreamOpen(true);
  };

  const handleCreateStream = async (streamData) => {
    await taskV2API.addWorkstream({
      ...streamData,
      order: streams.length,
      createdAt: new Date().toISOString()
    });
  };

  const handleEditStreamClick = (stream) => {
    setStreamToEdit(stream);
    setIsEditStreamOpen(true);
  };

  const confirmDelete = async () => {
    const { type, id } = deleteConfirmation;
    if (!type || !id) return;

    try {
      if (type === 'stream') {
        await taskV2API.deleteWorkstream(id);
        // Optimistic update
        setStreams(prev => prev.filter(s => s.id !== id));
      } else if (type === 'task') {
        await taskV2API.deleteTask(id);
        // Optimistic update
        setTasks(prev => prev.filter(t => t.id !== id));
        if (selectedTask && selectedTask.id === id) {
          setIsTaskDetailOpen(false);
          setSelectedTask(null);
        }
      }
    } catch (error) {
      console.error(`Failed to delete ${type}:`, error);
    } finally {
      setDeleteConfirmation({ isOpen: false, type: null, id: null, title: '' });
    }
  };

  const handleUpdateStream = async (id, data) => {
    await taskV2API.updateWorkstream(id, data);
  };

  const handleDeleteStream = (streamId) => {
    const stream = streams.find(s => s.id === streamId);
    setDeleteConfirmation({
      isOpen: true,
      type: 'stream',
      id: streamId,
      title: stream ? stream.title : 'this stream'
    });
  };

  const handleAddTaskClick = (streamId) => {
    setSelectedStreamId(streamId);
    setIsCreateTaskOpen(true);
  };

  const handleCreateTask = async (taskData) => {
    await taskV2API.addTask({
      ...taskData,
      createdAt: new Date().toISOString(),
      week: selectedWeekId,
      weeks: [selectedWeekId],
      subtasks: []
    });
  };

  const handleUpdateTask = async (taskId, pathOrData, updateData) => {
    // If path is provided, it's a subtask update. 
    // Usage: handleUpdateTask(taskId, "0.1", { completed: true })
    // Usage: handleUpdateTask(taskId, null, { addSubtask: {...} }) -- ATOMIC ADD
    // Usage: handleUpdateTask(taskId, null, { title: "New Title" }) -- direct task update

    // Find current task
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    let updatedTask = { ...task };

    if (!pathOrData || (typeof pathOrData === 'object' && pathOrData !== null)) {
      // Direct update or Root-level command
      // If pathOrData IS an object (and not null), it IS the data.
      // If pathOrData is null (or undefined/empty string), then the data is in updateData.
      const data = (typeof pathOrData === 'object' && pathOrData !== null) ? pathOrData : updateData;

      if (data && data.addSubtask) {
        // Atomic Add at Root Level
        if (!updatedTask.subtasks) updatedTask.subtasks = [];
        // Clone to avoid mutation of state directly before send (though we spread updatedTask)
        updatedTask.subtasks = [...updatedTask.subtasks, data.addSubtask];
      } else {
        // Standard property update
        updatedTask = { ...updatedTask, ...data, updatedAt: new Date().toISOString() };
      }
    } else {
      // Subtask update (Nested)
      const path = pathOrData;
      const changes = updateData;

      // Clone subtasks deeply to avoid mutation issues
      updatedTask.subtasks = JSON.parse(JSON.stringify(updatedTask.subtasks || []));

      const indices = path.split('.').map(Number);
      let current = updatedTask.subtasks;
      let target = null;
      let parent = null;
      let targetIndex = -1;

      for (let i = 0; i < indices.length; i++) {
        targetIndex = indices[i];
        parent = current;
        target = current[targetIndex];

        if (!target) break; // Should not happen if path is valid

        if (i < indices.length - 1) {
          if (!target.subtasks) target.subtasks = [];
          current = target.subtasks;
        }
      }

      if (target) {
        if (changes.delete) {
          // Delete this subtask from parent
          if (parent) {
            parent.splice(targetIndex, 1);
          }
        } else if (changes.addSubtask) {
          if (!target.subtasks) target.subtasks = [];
          target.subtasks.push(changes.addSubtask);
        } else {
          // Update properties
          Object.assign(target, changes);

          // If completion changed, maybe toggle children?
          if (changes.hasOwnProperty('completed')) {
            const toggleChildren = (subs, status) => {
              subs.forEach(s => {
                s.completed = status;
                if (s.subtasks) toggleChildren(s.subtasks, status);
              });
            };
            if (target.subtasks) toggleChildren(target.subtasks, changes.completed);
          }
        }
      }
    }

    await taskV2API.updateTask(taskId, updatedTask);
  };

  const handleTaskClick = (task) => {
    setSelectedTask(task);
    setIsTaskDetailOpen(true);
  };

  const handleDeleteTask = (taskId) => {
    const task = tasks.find(t => t.id === taskId);
    setDeleteConfirmation({
      isOpen: true,
      type: 'task',
      id: taskId,
      title: task ? task.title : 'this task'
    });
  };

  // Drag and Drop Handlers
  const handleDragStart = (event) => {
    const { active } = event;
    const task = tasks.find(t => t.id === active.id);
    setActiveDragItem(task);
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    setActiveDragItem(null);

    if (!over) return;

    const taskId = active.id;
    // over.id format: "streamId-status" (e.g., "streamA-todo")
    const overId = over.id;

    // Check if dropped on a column
    // The format is enforced in WorkStream.jsx: `${stream.id}-${status}`
    // But stream ID can contain dashes. So we should probably split by last dash?
    // Statuses are fixed: todo, progress, done.

    let newStatus = '';
    let newStreamId = '';

    if (overId.endsWith('-todo')) {
      newStatus = 'todo';
      newStreamId = overId.slice(0, -'-todo'.length);
    } else if (overId.endsWith('-progress')) {
      newStatus = 'progress';
      newStreamId = overId.slice(0, -'-progress'.length);
    } else if (overId.endsWith('-in-progress')) {
      // Handle legacy or alternative status name if needed, though WorkStream uses -progress
      newStatus = 'progress';
      newStreamId = overId.slice(0, -'-in-progress'.length);
    } else if (overId.endsWith('-done')) {
      newStatus = 'done';
      newStreamId = overId.slice(0, -'-done'.length);
    } else {
      // Dropped somewhere else or not on a valid column
      return;
    }

    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    // Only update if changed
    if (task.status !== newStatus || task.streamId !== newStreamId) {
      // Optimistic update (optional, but UI will update via snapshot anyway)
      await taskV2API.updateTask(taskId, {
        status: newStatus,
        streamId: newStreamId,
        updatedAt: new Date().toISOString()
      });
    }
  };

  const dropAnimation = {
    sideEffects: defaultDropAnimationSideEffects({
      styles: {
        active: {
          opacity: '0.5',
        },
      },
    }),
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex h-screen bg-[#E0DDD2]/20">
      <Sidebar />
      <div className="flex-1 overflow-auto">
        <div className="p-8 max-w-[1600px] mx-auto">
          <TaskHeader
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            activePhase={activePhase}
            onPhaseChange={(newPhase) => {
              setActivePhase(newPhase);
              setSelectedWeekId(null);
            }}
            onAddStream={handleAddStreamClick}
            onExpandAll={() => setExpandAllTrigger(prev => prev + 1)}
            onCollapseAll={() => setCollapseAllTrigger(prev => prev + 1)}
            users={users}
            selectedUserId={selectedUserId}
            onUserFilterChange={setSelectedUserId}
          />

          <ProjectTimeline
            activePhase={activePhase}
            selectedWeekId={selectedWeekId}
            onWeekSelect={setSelectedWeekId}
            tasks={filteredTasks}
          />

          <DndContext
            sensors={sensors}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <WorkStreamList
              streams={filteredStreams}
              tasks={filteredTasks}
              onAddTask={handleAddTaskClick}
              onEditStream={handleEditStreamClick}
              onDeleteStream={handleDeleteStream}
              onTaskClick={handleTaskClick}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              expandAllTrigger={expandAllTrigger}
              collapseAllTrigger={collapseAllTrigger}
              searchQuery={searchQuery}
            />

            <DragOverlay dropAnimation={dropAnimation}>
              {activeDragItem ? (
                <div className="opacity-90 rotate-2 cursor-grabbing">
                  <Suspense fallback={<div className="bg-white p-4 rounded shadow">Loading...</div>}>
                    <TaskCardPreview task={activeDragItem} />
                  </Suspense>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      </div>

      {/* Dialogs */}
      <CreateStreamDialog
        open={isCreateStreamOpen}
        onClose={() => setIsCreateStreamOpen(false)}
        onCreate={handleCreateStream}
        currentPhase={activePhase}
      />

      <CreateTaskDialog
        open={isCreateTaskOpen}
        onClose={() => setIsCreateTaskOpen(false)}
        onCreate={handleCreateTask}
        streamId={selectedStreamId}
      />

      <EditStreamDialog
        open={isEditStreamOpen}
        onClose={() => {
          setIsEditStreamOpen(false);
          setStreamToEdit(null);
        }}
        onEdit={handleUpdateStream}
        stream={streamToEdit}
      />

      <TaskDetailDialog
        open={isTaskDetailOpen}
        onClose={() => {
          setIsTaskDetailOpen(false);
          setSelectedTask(null);
        }}
        task={selectedTask}
        onUpdate={handleUpdateTask}
        onDelete={handleDeleteTask}
        users={users}
        currentUser={user}
        searchQuery={searchQuery}
      />

      <AlertDialog open={deleteConfirmation.isOpen} onOpenChange={(open) => !open && setDeleteConfirmation(prev => ({ ...prev, isOpen: false }))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              {deleteConfirmation.type === 'stream' ? ' work stream and all tasks within it' : ' task'}
              {deleteConfirmation.title ? ` "${deleteConfirmation.title}"` : ''}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-red-600 hover:bg-red-700 text-white">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default TaskV2;
