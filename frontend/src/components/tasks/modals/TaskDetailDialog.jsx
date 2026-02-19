import React, { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { Calendar as CalendarIcon, Clock, CheckCircle2, Circle, AlertCircle, Layout, Tag, AlignLeft, Trash2, Upload, ChevronLeft, ChevronRight, X, Image as ImageIcon, Download, Video } from 'lucide-react';
import SubtaskList from '../SubtaskList';
import { taskAPI } from '@/services/api';

const TaskDetailDialog = ({ open, onClose, task, onUpdate, onDelete, users = [], currentUser, searchQuery }) => {
    const [title, setTitle] = useState('');
    const [status, setStatus] = useState('todo');
    const [priority, setPriority] = useState('medium');
    const [dueDate, setDueDate] = useState('');
    const [description, setDescription] = useState('');
    const [assignedTo, setAssignedTo] = useState(null);
    const [attachments, setAttachments] = useState([]);
    const [currentImageIndex, setCurrentImageIndex] = useState(0);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef(null);
    const [attachmentToDelete, setAttachmentToDelete] = useState(null);

    useEffect(() => {
        if (task) {
            setTitle(task.title || '');
            setStatus(task.status || 'todo');
            setPriority(task.priority || 'medium');
            setDueDate(task.dueDate ? format(new Date(task.dueDate), 'yyyy-MM-dd') : '');
            setDescription(task.description || '');
            setAssignedTo(task.assignedTo || null);
            setAttachments(task.attachments || []);
            setCurrentImageIndex(0); // Reset to first image on open
        }
    }, [task]);

    if (!task) return null;

    const handleSave = async () => {
        setIsSubmitting(true);
        try {
            // Find assigned user name
            let assignedToName = null;
            if (assignedTo) {
                const user = users.find(u => u.id === assignedTo);
                if (user) {
                    assignedToName = user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : user.name;
                }
            }

            await onUpdate(task.id, null, {
                title,
                status,
                priority,
                dueDate: dueDate || null,
                description,
                assignedTo,
                assignedToName,
                attachments // Ensure attachments are saved if modified locally but not yet via direct upload (though upload saves immediately)
            });
            onClose();
        } catch (error) {
            console.error(error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = () => {
        onDelete(task.id);
        // Don't close immediately, let the parent handle the flow via the confirmation dialog
    };

    // Handler for subtask updates within the modal
    const handleSubtaskUpdate = (path, changes) => {
        onUpdate(task.id, path, changes);
    };



    // --- Attachment Handlers ---
    const handleFileUpload = async (e) => {
        const files = Array.from(e.target.files);
        if (!files.length) return;

        // Check file sizes
        const invalidFiles = files.filter(file => file.size > 5 * 1024 * 1024);
        if (invalidFiles.length > 0) {
            alert(`Some files are too large (${invalidFiles.length} files > 5MB). Please upload images smaller than 5MB.`);
            return;
        }

        setIsUploading(true);

        try {
            const uploadedAttachments = [];
            for (const file of files) {
                const uploadResult = await taskAPI.uploadFile(file);
                uploadedAttachments.push({
                    id: Date.now() + Math.random(),
                    url: uploadResult.fileUrl,
                    name: file.name,
                    type: file.type || (file.name?.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'image/png'),
                    uploadedAt: new Date().toISOString(),
                    uploaderId: currentUser?.id || 'unknown',
                    uploaderName: currentUser?.name || currentUser?.firstName || 'Unknown User'
                });
            }

            const updatedAttachments = [...attachments, ...uploadedAttachments];
            setAttachments(updatedAttachments); // Update local state
            onUpdate(task.id, null, { attachments: updatedAttachments }); // Persist immediately to Firestore
            setCurrentImageIndex(updatedAttachments.length - 1); // Show last new image immediately

        } catch (error) {
            console.error('Error uploading files:', error);
            alert('Failed to upload some files. Please try again.');
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleDeleteAttachment = (index) => {
        setAttachmentToDelete(index);
    };

    const confirmDeleteAttachment = async () => {
        if (attachmentToDelete === null) return;

        const updatedAttachments = attachments.filter((_, index) => index !== attachmentToDelete);
        setAttachments(updatedAttachments);

        // Adjust index if needed
        if (currentImageIndex >= updatedAttachments.length) {
            setCurrentImageIndex(Math.max(0, updatedAttachments.length - 1));
        }

        // Persist immediately
        await onUpdate(task.id, null, { attachments: updatedAttachments });

        setAttachmentToDelete(null);
    };

    const nextImage = () => {
        if (currentImageIndex < attachments.length - 1) {
            setCurrentImageIndex(prev => prev + 1);
        }
    };

    const prevImage = () => {
        if (currentImageIndex > 0) {
            setCurrentImageIndex(prev => prev - 1);
        }
    };

    const handleDownload = async (attachment) => {
        try {
            // Use backend proxy to bypass CORS and force download with name
            const baseUrl = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8001';
            const downloadUrl = `${baseUrl}/api/download-file?url=${encodeURIComponent(attachment.url)}&filename=${encodeURIComponent(attachment.name || 'attachment')}`;

            // Open in new tab which will trigger the 'Content-Disposition: attachment' header
            window.open(downloadUrl, '_blank');
        } catch (error) {
            console.error('Download failed:', error);
            // Fallback to opening content directly if proxy fails
            window.open(attachment.url, '_blank');
        }
    };

    // Group attachments by session
    const groupAttachments = () => {
        const groups = {};
        attachments.forEach((att, idx) => {
            const gid = att.sessionGroupId || 'manual';
            if (!groups[gid]) groups[gid] = { id: gid, items: [], label: att.sessionGroupId || 'Manual Uploads' };
            groups[gid].items.push({ ...att, originalIndex: idx });
        });
        return Object.values(groups);
    };

    const attachmentGroups = groupAttachments();

    return (
        <>
            <Dialog open={open} onOpenChange={onClose}>
                <DialogContent className="sm:max-w-[900px] h-[90vh] flex flex-col p-0 overflow-hidden bg-white">
                    <DialogTitle className="sr-only">Task Details</DialogTitle>
                    <DialogDescription className="sr-only">View and edit task details</DialogDescription>

                    {/* Header */}
                    <div className="flex items-start justify-between p-6 border-b border-gray-100 bg-gray-50/50">
                        <div className="w-full mr-8 space-y-2">
                            <Input
                                id="edit-title"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                className="text-2xl font-bold bg-transparent border-none px-0 h-auto focus-visible:-0 placeholder:text-gray-300 text-gray-900"
                                placeholder="Task Title"
                            />
                            <div className="flex items-center gap-3 text-xs text-gray-500">
                                <span className="flex items-center gap-1 bg-white px-2 py-1 rounded border border-gray-200 shadow-sm">
                                    Found in: <span className="font-semibold text-gray-700">Phase C</span>
                                </span>
                                <span className="flex items-center gap-1 px-2 py-1">
                                    Created {task.createdAt ? format(new Date(task.createdAt), 'MMM d, yyyy') : 'Unknown'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-1 overflow-hidden">
                        {/* Left Column: Gallery, Description & Subtasks */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-8">

                            {/* Image Gallery Section - At the Top */}
                            <div className="w-full space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                                        <ImageIcon className="w-4 h-4 text-gray-400" />
                                        Attachments
                                    </div>
                                    <div className="flex gap-2">
                                        <input
                                            type="file"
                                            ref={fileInputRef}
                                            className="hidden"
                                            accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx"
                                            multiple
                                            onChange={handleFileUpload}
                                        />
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-7 text-xs gap-1"
                                            onClick={() => fileInputRef.current?.click()}
                                            disabled={isUploading}
                                        >
                                            <Upload className="w-3 h-3" />
                                            {isUploading ? 'Uploading...' : 'Add Image(s)'}
                                        </Button>
                                    </div>
                                </div>

                                {attachments.length > 0 ? (
                                    <div className="space-y-4">
                                        <div className="relative group w-full bg-black/5 rounded-xl border border-gray-100 overflow-hidden aspect-video flex items-center justify-center">
                                            {/* Main Image or Video */}
                                            {(attachments[currentImageIndex].type?.startsWith('video/') || attachments[currentImageIndex].url?.toLowerCase().endsWith('.mp4') || attachments[currentImageIndex].url?.toLowerCase().endsWith('.mov')) ? (
                                                <video
                                                    src={attachments[currentImageIndex].url}
                                                    controls
                                                    className="max-h-full max-w-full object-contain"
                                                />
                                            ) : (
                                                <img
                                                    src={attachments[currentImageIndex].url}
                                                    alt={attachments[currentImageIndex].name}
                                                    className="max-h-full max-w-full object-contain"
                                                />
                                            )}
                                            {/* Session Header Overlay */}
                                            <div className="absolute top-2 left-2 flex gap-2">
                                                <div className="bg-black/60 text-white text-[10px] px-2 py-1 rounded-full backdrop-blur-sm font-medium">
                                                    {attachments[currentImageIndex].sessionGroupId || 'Manual Upload'}
                                                </div>
                                            </div>

                                            {/* Navigation Overlay */}
                                            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-between px-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                                                <Button
                                                    variant="secondary"
                                                    size="icon"
                                                    className="h-8 w-8 rounded-full shadow-md pointer-events-auto"
                                                    onClick={prevImage}
                                                    disabled={currentImageIndex === 0}
                                                >
                                                    <ChevronLeft className="w-4 h-4" />
                                                </Button>
                                                <Button
                                                    variant="secondary"
                                                    size="icon"
                                                    className="h-8 w-8 rounded-full shadow-md pointer-events-auto"
                                                    onClick={nextImage}
                                                    disabled={currentImageIndex === attachments.length - 1}
                                                >
                                                    <ChevronRight className="w-4 h-4" />
                                                </Button>
                                            </div>

                                            {/* Action Buttons (Top Right) */}
                                            <div className="absolute top-2 right-2 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-auto">
                                                <Button
                                                    variant="secondary"
                                                    size="icon"
                                                    className="h-7 w-7 rounded-full shadow-md"
                                                    onClick={() => handleDownload(attachments[currentImageIndex])}
                                                    title="Download Image"
                                                >
                                                    <Download className="w-3.5 h-3.5" />
                                                </Button>

                                                {(currentUser?.name?.toLowerCase()?.includes('vahid') ||
                                                    currentUser?.firstName?.toLowerCase()?.includes('vahid') ||
                                                    currentUser?.role === 'admin' ||
                                                    (attachments[currentImageIndex].uploaderId && attachments[currentImageIndex].uploaderId === currentUser?.id)) && (
                                                        <Button
                                                            variant="destructive"
                                                            size="icon"
                                                            className="h-7 w-7 rounded-full"
                                                            onClick={() => handleDeleteAttachment(currentImageIndex)}
                                                            title="Delete Image"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </Button>
                                                    )}
                                            </div>

                                            {/* Counter (Bottom Right) */}
                                            <div className="absolute bottom-2 right-2 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full backdrop-blur-sm">
                                                {currentImageIndex + 1} / {attachments.length}
                                            </div>
                                        </div>

                                        {/* Session Groups / Thumbnails */}
                                        <div className="flex flex-wrap gap-4 pt-2 overflow-x-auto pb-2">
                                            {attachmentGroups.map((group) => (
                                                <div key={group.id} className="space-y-1.5 min-w-[120px]">
                                                    <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-1 flex items-center gap-1.5">
                                                        <Clock className="w-2.5 h-2.5" />
                                                        {group.label}
                                                    </div>
                                                    <div className="flex gap-1.5">
                                                        {group.items.map((item) => (
                                                            <button
                                                                key={item.id}
                                                                onClick={() => setCurrentImageIndex(item.originalIndex)}
                                                                className={`relative w-12 h-12 rounded-md overflow-hidden border-2 transition-all hover:opacity-80 ${currentImageIndex === item.originalIndex ? 'border-blue-500 shadow-sm' : 'border-transparent opacity-60'
                                                                    }`}
                                                            >
                                                                {(item.type?.startsWith('video/') || item.url?.toLowerCase().endsWith('.mp4') || item.url?.toLowerCase().endsWith('.mov')) ? (
                                                                    <div className="w-full h-full bg-slate-800 flex items-center justify-center">
                                                                        <Video className="w-5 h-5 text-white/70" />
                                                                        <div className="absolute inset-x-0 bottom-0 h-1 bg-blue-500/50" />
                                                                    </div>
                                                                ) : (
                                                                    <img src={item.url} alt="" className="w-full h-full object-cover" />
                                                                )}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div
                                        className="w-full aspect-[3/1] bg-gray-50 border-2 border-dashed border-gray-200 rounded-xl flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-gray-100/50 hover:border-gray-300 transition-all"
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
                                            <Upload className="w-5 h-5 text-gray-400" />
                                        </div>
                                        <div className="text-center">
                                            <p className="text-sm font-medium text-gray-600">Click to upload image</p>
                                            <p className="text-xs text-gray-400">PNG, JPG up to 5MB</p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Description */}
                            <div className="space-y-3">
                                <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                                    <AlignLeft className="w-4 h-4 text-gray-400" />
                                    Description
                                </div>
                                <textarea
                                    className="w-full min-h-[120px] p-3 text-sm text-gray-700 bg-gray-50 rounded-lg border border-transparent focus:bg-white focus:border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#481619]/10 transition-all resize-none placeholder:text-gray-400"
                                    placeholder="Add a more detailed description..."
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                />
                            </div>

                            {/* Subtasks */}
                            <div className="space-y-3">
                                <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                                    <CheckCircle2 className="w-4 h-4 text-gray-400" />
                                    Subtasks
                                </div>
                                <div className="pl-1">
                                    <SubtaskList
                                        subtasks={task.subtasks}
                                        onUpdate={handleSubtaskUpdate}
                                        searchQuery={searchQuery}
                                    />
                                </div>
                            </div>

                        </div>

                        {/* Right Column: Meta & Actions (Sidebar) */}
                        <div className="w-72 bg-gray-50/30 border-l border-gray-100 p-6 space-y-6 overflow-y-auto">

                            {/* Status */}
                            <div className="space-y-2">
                                <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</Label>
                                <Select value={status} onValueChange={setStatus}>
                                    <SelectTrigger className="w-full bg-white border-gray-200">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="todo">To Do</SelectItem>
                                        <SelectItem value="progress">In Progress</SelectItem>
                                        <SelectItem value="done">Done</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Assignee */}
                            <div className="space-y-2">
                                <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Assignee</Label>
                                <Select
                                    value={assignedTo || "unassigned"}
                                    onValueChange={(value) => setAssignedTo(value === "unassigned" ? null : value)}
                                >
                                    <SelectTrigger className="w-full bg-white border-gray-200">
                                        <SelectValue placeholder="Unassigned" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="unassigned">Unassigned</SelectItem>
                                        {users
                                            .filter(u => {
                                                const name = (u.name || "").toLowerCase();
                                                const fname = (u.firstName || "").toLowerCase();
                                                // Exclude "TEST" user
                                                return name !== "test" && fname !== "test";
                                            })
                                            .map(user => (
                                                <SelectItem key={user.id} value={user.id}>
                                                    {user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : user.name}
                                                </SelectItem>
                                            ))
                                        }
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Priority */}
                            <div className="space-y-2">
                                <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Priority</Label>
                                <Select value={priority} onValueChange={setPriority}>
                                    <SelectTrigger className="w-full bg-white border-gray-200">
                                        <SelectValue />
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
                                <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Due Date</Label>
                                <Input
                                    type="date"
                                    value={dueDate}
                                    onChange={(e) => setDueDate(e.target.value)}
                                    className="bg-white border-gray-200"
                                />
                            </div>

                            {/* Actions */}
                            <div className="pt-6 mt-auto border-t border-gray-200">
                                <Button
                                    variant="ghost"
                                    onClick={handleDelete}
                                    className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50 px-2"
                                >
                                    <Trash2 className="w-4 h-4 mr-2" />
                                    Delete Task
                                </Button>
                            </div>

                        </div>
                    </div>

                    {/* Footer buttons (Save/Cancel) usually redundant with auto-save or good UI, but we keep for specific 'Save' action on fields */}
                    <div className="p-4 border-t border-gray-100 flex justify-end gap-2 bg-gray-50/50">
                        {/* We can make fields auto-save, but explicit save is safer for now */}
                        <Button variant="outline" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button onClick={handleSave} disabled={!title.trim() || isSubmitting} className="bg-[#481619] text-white hover:bg-[#3A1114]">
                            Save Changes
                        </Button>
                    </div>

                </DialogContent>
            </Dialog>

            <AlertDialog open={attachmentToDelete !== null} onOpenChange={(open) => !open && setAttachmentToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Image</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete this image? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={confirmDeleteAttachment} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
};

export default TaskDetailDialog;
