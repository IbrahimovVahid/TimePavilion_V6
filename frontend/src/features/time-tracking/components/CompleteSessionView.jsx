import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Textarea } from '../../../components/ui/textarea';
import { Label } from '../../../components/ui/label';
import { Clock, CheckCircle2, ChevronLeft, Trash2, Upload, X, ArrowRight, ShieldCheck, FileText, Image, Check } from 'lucide-react';

const COLORS = {
    BURGUNDY: '#481619',
    SANDSTONE: '#F5F4F0',
    SLATE: {
        50: '#F8FAFC',
        100: '#F1F5F9',
        200: '#E2E8F0',
        300: '#CBD5E1',
        400: '#94A3B8',
        500: '#64748B',
        600: '#475569',
        700: '#334155',
        800: '#1E293B',
        900: '#0F172A',
    }
};

const CompleteSessionView = ({ tasks, timer, frozenTime, onSave, onCancel, onDiscard }) => {
    const [taskDetails, setTaskDetails] = useState({});
    const [isSaving, setIsSaving] = useState(false);
    const [selectedImage, setSelectedImage] = useState(null);

    // Initialize/Sync Task Details
    useEffect(() => {
        if (tasks && tasks.length > 0) {
            const initialDetails = { ...taskDetails };
            tasks.forEach(task => {
                const taskId = task.id || task.fullId;
                if (!initialDetails[taskId]) {
                    initialDetails[taskId] = {
                        description: '',
                        images: []
                    };
                }
            });
            setTaskDetails(initialDetails);
        }
    }, [tasks]);

    // Cleanup object URLs
    useEffect(() => {
        return () => {
            Object.values(taskDetails).forEach(details => {
                details.images?.forEach(img => {
                    if (img.preview) URL.revokeObjectURL(img.preview);
                });
            });
        };
    }, []);

    const handleDescriptionChange = (taskId, value) => {
        setTaskDetails(prev => ({
            ...prev,
            [taskId]: { ...prev[taskId], description: value }
        }));
    };

    const handleImageUpload = (taskId, e) => {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;

        const filesWithPreviews = files.map(file => ({
            file,
            preview: URL.createObjectURL(file)
        }));

        setTaskDetails(prev => ({
            ...prev,
            [taskId]: {
                ...prev[taskId],
                images: [...(prev[taskId]?.images || []), ...filesWithPreviews]
            }
        }));
    };

    const removeImage = (taskId, index) => {
        setTaskDetails(prev => {
            const details = prev[taskId];
            const imageToRemove = details.images[index];
            if (imageToRemove.preview) {
                URL.revokeObjectURL(imageToRemove.preview);
            }

            const newImages = [...(details.images || [])];
            newImages.splice(index, 1);
            return {
                ...prev,
                [taskId]: { ...details, images: newImages }
            };
        });
    };

    const handleSave = async () => {
        if (isSaveDisabled) return;
        setIsSaving(true);
        const formattedTasks = tasks.map(task => {
            const taskId = task.id || task.fullId;
            return {
                taskId: taskId,
                taskTitle: task.displayTitle || task.title,
                description: taskDetails[taskId]?.description || '',
                images: taskDetails[taskId]?.images?.map(img => img.file) || [],
                rootTaskId: task.rootTaskId,
                isSubtask: task.isSubtask
            };
        });

        await onSave({
            tasksData: formattedTasks,
            sessionNotes: '', // Global notes removed per user request
        });
        setIsSaving(false);
    };

    const isSaveDisabled = isSaving || tasks.some(task => {
        const taskId = task.id || task.fullId;
        const details = taskDetails[taskId];
        return !details?.description?.trim() || !details?.images?.length;
    });

    const formatTimer = (seconds) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h}h ${m}m ${s}s`;
    };

    const displayTime = frozenTime ?? timer.getDisplayTime();

    return (
        <div className="max-w-4xl mx-auto space-y-8 py-6 animate-in fade-in slide-in-from-bottom-6 duration-700">
            {/* --- Branded Hero Header --- */}
            <div className="relative overflow-hidden rounded-[3rem] p-10 shadow-2xl bg-white border border-slate-100">
                <div className="absolute top-0 right-0 w-64 h-64 bg-slate-50 rounded-full -mr-20 -mt-20 blur-3xl opacity-60"></div>

                <div className="relative flex flex-col md:flex-row justify-between items-center gap-8">
                    <div className="space-y-4 text-center md:text-left">
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                            <ShieldCheck className="w-4 h-4 text-emerald-500" />
                            <span className="text-[10px] font-extrabold uppercase tracking-[0.2em]">Session Recorded Successfully</span>
                        </div>
                        <h1 className="text-5xl font-[900] tracking-tighter text-slate-900 leading-none">
                            Finalize Your <span style={{ color: COLORS.BURGUNDY }}>Hours</span>
                        </h1>
                        <p className="text-slate-500 text-lg max-w-md font-medium leading-relaxed">
                            Your work session is complete. Review your tracked duration and add any necessary attachments or notes.
                        </p>
                    </div>

                    <div className="flex flex-col items-center justify-center p-8 rounded-[2rem] shadow-xl border border-slate-50 min-w-[280px]" style={{ backgroundColor: COLORS.SANDSTONE }}>
                        <Clock className="w-10 h-10 mb-4" style={{ color: COLORS.BURGUNDY }} />
                        <div className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-500 mb-1">Total Work Duration</div>
                        <div className="text-4xl font-black tabular-nums tracking-tighter" style={{ color: COLORS.BURGUNDY }}>
                            {formatTimer(displayTime)}
                        </div>
                        <div className="mt-4 px-3 py-1 bg-white/50 rounded-lg text-[9px] font-bold text-slate-400 uppercase tracking-widest border border-white/20">
                            Verified Time
                        </div>
                    </div>
                </div>
            </div>


            {/* --- Task Breakdown --- */}
            <div className="pt-6 space-y-6">
                <div className="flex items-center gap-4 px-4">
                    <div className="h-px flex-1 bg-slate-100"></div>
                    <h2 className="text-[11px] font-black text-slate-400 uppercase tracking-[0.5em] whitespace-nowrap">Work Breakdown</h2>
                    <div className="h-px w-12 bg-slate-100"></div>
                </div>

                <div className="grid grid-cols-1 gap-5">
                    {tasks.map((task, index) => {
                        const taskId = task.id || task.fullId;
                        const isTaskComplete = !!taskDetails[taskId]?.description?.trim() && (taskDetails[taskId]?.images?.length > 0);

                        return (
                            <Card key={taskId} className="border border-[#E0DDD2] shadow-md bg-white overflow-hidden rounded-[2rem] transition-all duration-300">
                                <CardContent className="p-6 md:p-7 space-y-5">
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="space-y-2">
                                            <div className="flex items-center gap-3">
                                                <span className="text-lg font-black text-[#94A3B8]">{String(index + 1).padStart(2, '0')}</span>
                                                <h3 className="text-3xl font-[900] tracking-tight text-slate-900">
                                                    {task.displayTitle || task.title}
                                                </h3>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <span className="px-3 py-1 bg-[#F5F4F0] text-[10px] font-black text-[#481619] rounded-full uppercase tracking-widest">
                                                    {task.status || 'Active'}
                                                </span>
                                                <span className="w-1 h-1 bg-slate-300 rounded-full"></span>
                                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{task.tag || 'Project Task'}</span>
                                            </div>
                                        </div>
                                        <div className={`h-10 min-w-10 rounded-full flex items-center justify-center border-2 ${isTaskComplete ? 'bg-emerald-500 border-emerald-500' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
                                            {isTaskComplete ? (
                                                <Check className="w-5 h-5 text-white" />
                                            ) : (
                                                <div className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]"></div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                                        <div className="space-y-3">
                                            <Label className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500">
                                                Session Media <span className="text-red-500">*</span>
                                            </Label>
                                            <div className="flex flex-wrap gap-2.5">
                                                    {taskDetails[taskId]?.images?.map((item, idx) => (
                                                        <div key={idx} className="relative w-16 h-16 group rounded-2xl overflow-hidden border-2 border-slate-50 shadow-sm bg-slate-100 cursor-pointer hover:scale-105 transition-transform duration-300">
                                                            <div
                                                                className="w-full h-full"
                                                                onClick={() => setSelectedImage(item)}
                                                            >
                                                                {item.preview ? (
                                                                    item.file?.type?.startsWith('video/') ? (
                                                                        <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-white">
                                                                            <div className="relative">
                                                                                <video
                                                                                    src={item.preview}
                                                                                    className="w-full h-full object-cover opacity-60"
                                                                                />
                                                                                <div className="absolute inset-0 flex items-center justify-center">
                                                                                    <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-sm">
                                                                                        <Clock className="w-3 h-3 text-white fill-white" />
                                                                                    </div>
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    ) : (
                                                                        <img
                                                                            src={item.preview}
                                                                            alt="Preview"
                                                                            className="w-full h-full object-cover"
                                                                        />
                                                                    )
                                                                ) : (
                                                                    <div className="flex flex-col items-center justify-center w-full h-full">
                                                                        <Image className="w-4 h-4 text-slate-300" />
                                                                        <span className="text-[8px] font-black text-slate-400 uppercase mt-1 tracking-tighter">
                                                                            {item.file?.name?.split('.')?.pop() || 'File'}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    removeImage(taskId, idx);
                                                                }}
                                                                className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-red-600 transition-all shadow-lg z-10"
                                                            >
                                                                <X className="w-3 h-3 font-bold" />
                                                            </button>
                                                        </div>
                                                    ))}

                                                    <label className="w-16 h-16 border-2 border-dashed border-slate-100 rounded-2xl flex flex-col items-center justify-center cursor-pointer hover:border-slate-300 hover:bg-slate-50 transition-all group shadow-sm bg-white/50">
                                                        <Upload className="w-4 h-4 text-slate-300 group-hover:text-slate-400 transition-colors" />
                                                        <span className="text-[8px] font-black text-slate-400 uppercase mt-1 tracking-tighter flex items-center gap-0.5">
                                                            Add <span className="text-red-500">*</span>
                                                        </span>
                                                        <input
                                                            type="file"
                                                            className="hidden"
                                                            multiple
                                                            accept="image/*,video/*"
                                                            onChange={(e) => handleImageUpload(taskId, e)}
                                                        />
                                                    </label>
                                                </div>
                                            </div>

                                        <div className="space-y-2">
                                            <Label className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500">
                                                Notes <span className="text-red-500">*</span>
                                            </Label>
                                            <Textarea
                                                placeholder="What did you achieve?..."
                                                className="w-full min-h-[148px] p-5 text-sm rounded-3xl border border-[#E2E8F0] bg-[#FAFAFA] focus:bg-white focus:border-[#481619]/30 transition-all resize-none font-medium text-slate-700 placeholder:text-slate-300"
                                                value={taskDetails[taskId]?.description || ''}
                                                onChange={(e) => handleDescriptionChange(taskId, e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            </div>

            <div
                className="sticky bottom-8 z-50 p-6 md:p-7 rounded-[2.25rem] shadow-[0_24px_48px_-18px_rgba(72,22,25,0.35)] flex flex-wrap justify-between items-center gap-4 border animate-in slide-in-from-bottom-8 duration-700"
                style={{ backgroundColor: COLORS.SANDSTONE, borderColor: '#E0DDD2' }}
            >
                <div className="flex items-center gap-6">
                    <Button
                        variant="ghost"
                        onClick={onCancel}
                        className="h-12 px-6 rounded-2xl gap-2.5 font-bold uppercase tracking-widest text-[10px] text-[#481619] hover:bg-[#481619]/10"
                    >
                        <ChevronLeft className="w-4 h-4" />
                        Back to Edit
                    </Button>
                </div>

                <Button
                    size="lg"
                    onClick={handleSave}
                    disabled={isSaveDisabled}
                    className="min-w-[280px] h-14 rounded-2xl gap-3 group transition-all duration-300 border-0 disabled:opacity-50 disabled:cursor-not-allowed bg-[#481619] hover:bg-[#3b1114] text-[#F5F4F0]"
                >
                    {isSaving ? (
                        <div className="flex items-center gap-3">
                            <div className="w-5 h-5 border-4 border-[#E0DDD2]/30 border-t-[#E0DDD2] rounded-full animate-spin"></div>
                            <span className="font-bold uppercase tracking-widest text-[11px]">Synchronizing...</span>
                        </div>
                    ) : (
                        <div className="flex items-center gap-3">
                            <span className="font-black uppercase tracking-[0.2em] text-[11px]">Confirm & Close Session</span>
                            <ArrowRight className="w-5 h-5 group-hover:translate-x-1.5 transition-transform duration-300" />
                        </div>
                    )}
                </Button>
            </div>

            {/* --- Branded Lightbox Modal --- */}
            {selectedImage && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/95 backdrop-blur-md p-10 animate-in fade-in duration-300"
                    onClick={() => setSelectedImage(null)}
                >
                    <button
                        className="absolute top-10 right-10 w-12 h-12 bg-white/10 hover:bg-white/20 text-white rounded-full flex items-center justify-center transition-all group"
                        onClick={() => setSelectedImage(null)}
                    >
                        <X className="w-6 h-6 group-hover:scale-110 transition-transform" />
                    </button>

                    <div
                        className="relative max-w-5xl max-h-full rounded-[3rem] overflow-hidden shadow-2xl border border-white/10 bg-black animate-in zoom-in-95 duration-500"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {selectedImage.file?.type?.startsWith('video/') ? (
                            <video
                                src={selectedImage.preview}
                                controls
                                autoPlay
                                className="w-full h-auto max-h-[85vh] object-contain"
                            />
                        ) : (
                            <img
                                src={selectedImage.preview}
                                alt="Full Screen Preview"
                                className="w-full h-auto max-h-[85vh] object-contain"
                            />
                        )}
                    </div>

                    <div className="absolute bottom-10 left-1/2 -translate-x-1/2 px-6 py-3 bg-white/10 backdrop-blur-xl rounded-full border border-white/10">
                        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-white/60">Tap anywhere to close</span>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CompleteSessionView;
