import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../../ui/dialog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { useAuth } from '../../../context/AuthContext';
import { Calendar, Tag, AlignLeft } from 'lucide-react';

const CreateTaskDialog = ({ open, onClose, onCreate, streamId }) => {
    const { user } = useAuth();
    const [title, setTitle] = useState('');
    const [priority, setPriority] = useState('medium');
    const [dueDate, setDueDate] = useState('');
    const [description, setDescription] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!title.trim()) return;

        setIsSubmitting(true);
        try {
            await onCreate({
                title,
                priority,
                dueDate: dueDate || null,
                streamId,
                description,
                assignedTo: user.id,
                assignedToName: user.name,
                status: 'todo' // Default status
            });
            // Reset form
            setTitle('');
            setPriority('medium');
            setDueDate('');
            setDescription('');
            onClose();
        } catch (error) {
            console.error(error);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[600px] p-0 overflow-hidden bg-white gap-0">
                <DialogHeader className="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
                    <DialogTitle className="text-lg font-bold text-gray-800">New Task</DialogTitle>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="p-6 space-y-6">
                    {/* Title Input */}
                    <div className="space-y-2">
                        <Label htmlFor="task-title" className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Title</Label>
                        <Input
                            id="task-title"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="What needs to be done?"
                            className="text-lg font-medium border-gray-200 focus:border-[#481619] py-6 px-4"
                            autoFocus
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                        {/* Priority */}
                        <div className="space-y-2">
                            <Label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                <Tag className="w-3.5 h-3.5" /> Priority
                            </Label>
                            <Select value={priority} onValueChange={setPriority}>
                                <SelectTrigger className="w-full border-gray-200">
                                    <SelectValue placeholder="Select priority" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="low">Low</SelectItem>
                                    <SelectItem value="medium">Medium</SelectItem>
                                    <SelectItem value="high">High</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Due Date */}
                        <div className="space-y-2">
                            <Label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                <Calendar className="w-3.5 h-3.5" /> Due Date
                            </Label>
                            <Input
                                id="task-due-date"
                                type="date"
                                value={dueDate}
                                onChange={(e) => setDueDate(e.target.value)}
                                className="border-gray-200"
                            />
                        </div>
                    </div>

                    {/* Description */}
                    <div className="space-y-2">
                        <Label className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                            <AlignLeft className="w-3.5 h-3.5" /> Description
                        </Label>
                        <textarea
                            className="w-full min-h-[100px] p-3 text-sm text-gray-700 bg-white rounded-md border border-gray-200 focus:border-[#481619] focus:outline-none focus:ring-1 focus:ring-[#481619] transition-all resize-none placeholder:text-gray-400"
                            placeholder="Add details..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />
                    </div>
                </form>

                <DialogFooter className="px-6 py-4 bg-gray-50/50 border-t border-gray-100 flex justify-end gap-3">
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting} className="hover:bg-white">
                        Cancel
                    </Button>
                    <Button onClick={handleSubmit} disabled={!title.trim() || isSubmitting} className="bg-[#481619] text-white hover:bg-[#3A1114] px-6">
                        {isSubmitting ? 'Creating...' : 'Create Task'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default CreateTaskDialog;
