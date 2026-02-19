import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../../../../components/ui/dialog';
import { Button } from '../../../../components/ui/button';
import { Textarea } from '../../../../components/ui/textarea';
import { Label } from '../../../../components/ui/label';
import { Input } from '../../../../components/ui/input';
import { ScrollArea } from '../../../../components/ui/scroll-area';
import { Upload, X } from 'lucide-react';

const DoneModal = ({ open, onOpenChange, tasks, onSave }) => {
    const [taskDetails, setTaskDetails] = useState({});
    const [globalNotes, setGlobalNotes] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    // Initialize form state when tasks change
    useEffect(() => {
        if (open && tasks) {
            const initialDetails = {};
            tasks.forEach(task => {
                initialDetails[task.fullId || task.id] = {
                    description: '',
                    images: []
                };
            });
            setTaskDetails(initialDetails);
            setGlobalNotes('');
        }
    }, [open, tasks]);

    const handleDescriptionChange = (taskId, value) => {
        setTaskDetails(prev => ({
            ...prev,
            [taskId]: {
                ...prev[taskId],
                description: value
            }
        }));
    };

    const handleImageUpload = (taskId, e) => {
        const files = Array.from(e.target.files);
        const MAX_SIZE = 1024 * 1024 * 1024; // 1GB

        const validFiles = files.filter(file => {
            if (file.size > MAX_SIZE) {
                alert(`File ${file.name} is too large. Maximum size is 1GB.`);
                return false;
            }
            return true;
        });

        if (validFiles.length === 0) return;

        setTaskDetails(prev => ({
            ...prev,
            [taskId]: {
                ...prev[taskId],
                images: [...(prev[taskId]?.images || []), ...validFiles]
            }
        }));
    };

    const removeImage = (taskId, index) => {
        setTaskDetails(prev => {
            const newImages = [...prev[taskId].images];
            newImages.splice(index, 1);
            return {
                ...prev,
                [taskId]: { ...prev[taskId], images: newImages }
            };
        });
    };

    const handleSave = async () => {
        setIsSaving(true);
        // Format data for parent
        const formattedTasks = tasks.map(task => ({
            taskId: task.fullId || task.id,
            taskTitle: task.title,
            description: taskDetails[task.fullId || task.id]?.description || '',
            images: taskDetails[task.fullId || task.id]?.images || []
        }));

        await onSave({
            tasksData: formattedTasks,
            sessionNotes: globalNotes,
            // Images handling - potentially upload here if needed
        });
        setIsSaving(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle>Complete Session</DialogTitle>
                </DialogHeader>

                <ScrollArea className="flex-1 pr-4">
                    <div className="space-y-6 py-4">
                        <div className="space-y-2">
                            <Label>Session Overview</Label>
                            <Textarea
                                placeholder="General notes for this session..."
                                value={globalNotes}
                                onChange={(e) => setGlobalNotes(e.target.value)}
                            />
                        </div>

                        <div className="space-y-4">
                            <h3 className="font-semibold text-lg">Task Details</h3>
                            {tasks.map(task => (
                                <div key={task.fullId || task.id} className="p-4 border rounded-lg bg-slate-50 dark:bg-slate-900/50">
                                    <div className="font-medium mb-2">{task.title}</div>
                                    <div className="space-y-3">
                                        <div>
                                            <Label className="text-xs text-muted-foreground">Description</Label>
                                            <Textarea
                                                placeholder="What did you do?"
                                                className="h-20"
                                                value={taskDetails[task.fullId || task.id]?.description || ''}
                                                onChange={(e) => handleDescriptionChange(task.fullId || task.id, e.target.value)}
                                            />
                                        </div>

                                        <div>
                                            <Label className="text-xs text-muted-foreground mb-1 block">Attachments (Images/Video)</Label>
                                            <div className="flex flex-wrap gap-2 mb-2">
                                                {taskDetails[task.fullId || task.id]?.images?.map((file, idx) => (
                                                    <div key={idx} className="relative group">
                                                        <div className="w-16 h-16 bg-slate-200 rounded overflow-hidden flex items-center justify-center text-xs">
                                                            img
                                                        </div>
                                                        <button
                                                            onClick={() => removeImage(task.fullId || task.id, idx)}
                                                            className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                ))}
                                                <label className="w-16 h-16 border-2 border-dashed border-slate-300 rounded flex flex-col items-center justify-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors">
                                                    <Upload className="w-4 h-4 text-muted-foreground" />
                                                    <span className="text-[10px] text-muted-foreground mt-1">Add</span>
                                                    <input
                                                        type="file"
                                                        className="hidden"
                                                        multiple
                                                        accept="image/*,video/*"
                                                        onChange={(e) => handleImageUpload(task.fullId || task.id, e)}
                                                    />
                                                </label>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </ScrollArea>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={handleSave} disabled={isSaving}>
                        {isSaving ? 'Saving...' : 'Save Session'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default DoneModal;
