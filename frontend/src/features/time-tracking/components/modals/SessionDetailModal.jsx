import React, { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from '../../../../components/ui/dialog';
import { Button } from '../../../../components/ui/button';
import { useToast } from '../../../../hooks/use-toast';
import { taskAPI, timeTrackingAPI } from '../../../../services/api';
import {
    Clock,
    Coffee,
    FileText,
    Download,
    ExternalLink,
    ShieldCheck,
    Image as ImageIcon,
    PlayCircle,
    ArrowRight,
    Circle,
    Calendar,
    ChevronLeft,
    ChevronRight,
    Search,
    Info,
    Layout,
    AlertCircle,
    Pencil,
    Trash2,
    Upload
} from 'lucide-react';

const COLORS = {
    BURGUNDY: '#481619',
    SANDSTONE: '#F5F4F0',
    SLATE: '#64748B',
    PURE: '#FFFFFF'
};

const SessionDetailModal = ({ open, onOpenChange, session, onEdit, canEdit = false, currentUser = null, onSessionUpdated = null }) => {
    const { toast } = useToast();
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef(null);
    if (!session) return null;
    const isAutoSaved = Boolean(session?.summary) && /auto-saved|auto saved/i.test(session.summary);

    const getFileUrl = (file) => {
        if (!file) return '';
        if (typeof file === 'string') return file;
        return file.fileUrl || '';
    };

    const getFileName = (file) => {
        if (!file) return 'Attachment';
        if (typeof file === 'string') return file.split('/').pop().split('?')[0];
        return file.fileName || 'Attachment';
    };

    const isVideo = (file) => {
        const url = getFileUrl(file);
        return /\.(mp4|webm|ogg|mov)$/i.test(url.split('?')[0]) || url.startsWith('data:video');
    };

    const formatDurationExact = (hours, durationSeconds) => {
        if (typeof durationSeconds === 'number') {
            const h = Math.floor(durationSeconds / 3600);
            const m = Math.floor((durationSeconds % 3600) / 60);
            const s = Math.round(durationSeconds % 60);
            if (h > 0) return `${h}h ${m}m ${s}s`;
            if (m > 0) return `${m}m ${s}s`;
            return `${s}s`;
        }
        const totalSeconds = Math.round(hours * 3600);
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);
        const s = totalSeconds % 60;
        if (h > 0) return `${h}h ${m}m ${s}s`;
        return `${m}m ${s}s`;
    };

    const formatDurationSeconds = (totalSeconds = 0) => {
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);
        if (h > 0) return `${h}h ${m}m`;
        return `${m}m`;
    };

    const sessionTasks = session.additionalTasks || session.tasks || [];
    const hasFiles = Boolean(session?.fileUrl) || (Array.isArray(session?.files) && session.files.length > 0);
    const mediaItems = [];
    const seenMediaUrls = new Set();

    const addUniqueMedia = (rawFile, label) => {
        const url = getFileUrl(rawFile);
        if (!url) return;

        const isRenderableMedia = /\.(jpg|jpeg|png|webp|gif|svg|mp4|webm|ogg|mov)$/i.test(url.split('?')[0]) || url.startsWith('data:');
        if (!isRenderableMedia) return;

        // Normalize to avoid duplicate cards for the same file with different query strings.
        const dedupeKey = url.startsWith('data:') ? url : url.split('?')[0];
        if (seenMediaUrls.has(dedupeKey)) return;
        seenMediaUrls.add(dedupeKey);

        mediaItems.push({
            url,
            type: isVideo(rawFile) ? 'video' : 'image',
            label
        });
    };

    sessionTasks.forEach(t => {
        const label = t.taskTitle || t.title || 'Task Activity';
        if (t.image) addUniqueMedia(t.image, label);
        if (t.images) t.images.forEach(img => addUniqueMedia(img, label));
    });

    (session.files || []).forEach(f => {
        addUniqueMedia(f, 'Session Attachment');
    });

    const handleUploadFiles = async (event) => {
        const files = Array.from(event.target.files || []);
        if (files.length === 0 || isUploading) return;

        try {
            setIsUploading(true);
            let latestSession = session;
            const uploadedBy = currentUser?.name || currentUser?.displayName || 'User';

            for (const file of files) {
                const uploadResult = await taskAPI.uploadFile(file);
                latestSession = await timeTrackingAPI.addFile(
                    session.id,
                    uploadResult.fileUrl,
                    file.name,
                    uploadedBy
                );
            }

            onSessionUpdated && onSessionUpdated(latestSession);
            toast({
                title: "Files Uploaded",
                description: `${files.length} file${files.length > 1 ? 's' : ''} added to session.`
            });
        } catch (error) {
            console.error("Error uploading session files:", error);
            toast({
                title: "Upload Failed",
                description: "Could not upload file(s) to this session.",
                variant: "destructive"
            });
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-6xl w-[95vw] h-[90vh] bg-white p-0 border-0 shadow-3xl rounded-[2.5rem] overflow-hidden flex flex-col">

                {/* --- HEADER --- */}
                <div className="p-8 pb-8 border-b border-slate-50 relative shrink-0">
                    <div className="flex justify-between items-end">
                        <div className="space-y-4">
                            <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#F5F4F0] rounded-full text-[10px] font-black uppercase tracking-[0.2em] text-[#481619]">
                                <ShieldCheck className="w-3 h-3" />
                                <span>Verified Work Record</span>
                            </div>
                            <DialogTitle className="text-4xl font-[900] tracking-tight text-slate-900">
                                {session.employeeName || 'User Activity'}
                            </DialogTitle>
                            <div className="flex items-center gap-6 text-slate-400">
                                <div className="flex items-center gap-2">
                                    <Calendar className="w-4 h-4 text-[#481619]/30" />
                                    <span className="text-xs font-bold">{new Date(session.clockInFull).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-[#481619]/30" />
                                    <span className="text-xs font-bold uppercase tracking-tight">{session.clockIn || '00:00'} — {session.clockOut || '00:00'}</span>
                                </div>
                            </div>
                        </div>

                        {/* PROMINENT TIME SPENT BLOCK - REDESIGNED */}
                        <div className="flex flex-col items-end gap-3">
                            {canEdit && (
                                <div className="flex items-center gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="rounded-xl border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-[10px] uppercase tracking-widest gap-2 h-10 px-4"
                                        onClick={() => {
                                            onOpenChange(false);
                                            onEdit && onEdit(session);
                                        }}
                                    >
                                        <Pencil className="w-3.5 h-3.5" />
                                        Edit Record
                                    </Button>
                                </div>
                            )}
                            <div className="bg-[#481619] rounded-2xl px-8 py-6 flex flex-col items-end shadow-xl shadow-burgundy/10">
                                <p className="text-[9px] font-black text-white/40 uppercase tracking-[0.4em] mb-1">Time Spent</p>
                                <p className="text-4xl font-black text-white tabular-nums tracking-tighter">
                                    {formatDurationExact(session.duration, session.durationSeconds)}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* --- SCROLLABLE CONTENT --- */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-10 space-y-12">
                    {isAutoSaved && (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                            <div className="flex items-start gap-2 text-amber-700">
                                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                                <p className="text-sm">
                                    This session was automatically saved because break time exceeded 180 minutes. The work time before the break has been preserved.
                                </p>
                            </div>
                        </div>
                    )}

                    {isAutoSaved && !hasFiles && (
                        <div className="rounded-2xl border border-amber-200 bg-white p-4">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-sm font-semibold text-amber-700">Image/File Required</p>
                                    <p className="text-xs text-slate-500">Upload at least one file to clear the auto-save warning.</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        multiple
                                        className="hidden"
                                        onChange={handleUploadFiles}
                                    />
                                    <Button
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={isUploading}
                                        className="gap-2 bg-[#481619] hover:bg-[#3a1113] text-white"
                                    >
                                        <Upload className="w-4 h-4" />
                                        {isUploading ? 'Uploading...' : 'Upload File'}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {session.timeIntervals && session.timeIntervals.length > 0 && (
                        (() => {
                            const breakIntervals = session.timeIntervals.filter(interval => interval.type === 'pause' || interval.type === 'break');
                            if (breakIntervals.length === 0) return null;
                            const totalBreakSeconds = breakIntervals.reduce((total, interval) => {
                                const start = new Date(interval.startTime);
                                const end = new Date(interval.endTime);
                                return total + Math.floor((end - start) / 1000);
                            }, 0);

                            return (
                                <div className={`${isAutoSaved ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-100'} border rounded-2xl p-5`}>
                                    <div className="flex items-center justify-between mb-3">
                                        <div className="flex items-center gap-2">
                                            <Coffee className={`w-4 h-4 ${isAutoSaved ? 'text-amber-600' : 'text-slate-500'}`} />
                                            <p className="text-xs font-black uppercase tracking-wider text-slate-500">Break Time Information</p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className={`${isAutoSaved ? 'bg-amber-100' : 'bg-white'} rounded-xl p-3`}>
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Total Break Time</p>
                                            <p className={`text-lg font-bold ${isAutoSaved ? 'text-amber-700' : 'text-slate-800'}`}>{formatDurationSeconds(totalBreakSeconds)}</p>
                                        </div>
                                        <div className={`${isAutoSaved ? 'bg-amber-100' : 'bg-white'} rounded-xl p-3`}>
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Number of Breaks</p>
                                            <p className={`text-lg font-bold ${isAutoSaved ? 'text-amber-700' : 'text-slate-800'}`}>{breakIntervals.length}</p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()
                    )}

                    {/* Visual Evidence - TOP AND BIGGER */}
                    {mediaItems.length > 0 && (
                        <div className="space-y-6">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-[#481619]/5 flex items-center justify-center text-[#481619]">
                                        <ImageIcon className="w-4 h-4" />
                                    </div>
                                    <h3 className="text-xs font-black text-[#481619] uppercase tracking-[0.3em]">Visual Evidence</h3>
                                </div>
                                <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">{mediaItems.length} items recorded</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {mediaItems.map((item, i) => (
                                    <div key={i} className={`group relative rounded-[2.5rem] overflow-hidden border border-slate-100 shadow-sm cursor-zoom-in bg-slate-50 ${i === 0 ? 'md:col-span-2 aspect-[21/9]' : 'aspect-video'}`} onClick={() => window.open(item.url, '_blank')}>
                                        {item.type === 'video' ? (
                                            <>
                                                <video src={item.url} className="w-full h-full object-cover" />
                                                <div className="absolute inset-0 flex items-center justify-center bg-black/10 group-hover:bg-black/5 transition-all">
                                                    <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center group-hover:scale-110 transition-transform">
                                                        <PlayCircle className="w-8 h-8 text-white fill-current" />
                                                    </div>
                                                </div>
                                            </>
                                        ) : (
                                            <img src={item.url} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-1000" alt="" />
                                        )}
                                        <div className="absolute bottom-6 left-6 right-6 p-4 bg-white/90 backdrop-blur-md rounded-2xl opacity-0 group-hover:opacity-100 transition-all translate-y-2 group-hover:translate-y-0">
                                            <div className="flex items-center justify-between">
                                                <p className="text-[10px] font-black text-[#481619] uppercase tracking-widest truncate">{item.label}</p>
                                                <div className="px-2 py-0.5 bg-[#481619] rounded text-[8px] font-black text-white uppercase tracking-tighter">
                                                    {item.type}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Description Section - BELOW MEDIA AND SMALLER */}
                    <div className="space-y-4 max-w-4xl">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-300">
                                <FileText className="w-4 h-4" />
                            </div>
                            <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.3em]">Description</h3>
                        </div>
                        <div className="p-8 bg-white border border-slate-100 rounded-[2rem] shadow-sm relative overflow-hidden">
                            <div className="absolute left-0 top-0 w-1.5 h-full bg-[#481619]/10"></div>
                            <p className="text-lg font-medium text-slate-600 leading-relaxed italic">
                                "{session.summary || session.notes || "No descriptive summary provided for this work period."}"
                            </p>
                        </div>
                    </div>

                    {/* Task Breakdown */}
                    <div className="space-y-6">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-300">
                                <Layout className="w-4 h-4" />
                            </div>
                            <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.3em]">Tasks Performed</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {sessionTasks.length > 0 ? (
                                sessionTasks.map((task, idx) => (
                                    <div key={idx} className="flex items-start gap-4 p-5 bg-white border border-slate-100 rounded-3xl hover:border-[#481619]/20 transition-all hover:bg-slate-50/50 group">
                                        <div className="w-9 h-9 rounded-xl bg-[#F5F4F0] flex items-center justify-center text-[#481619] text-xs font-black shrink-0 group-hover:bg-white transition-colors">
                                            {idx + 1}
                                        </div>
                                        <div className="space-y-1">
                                            <h4 className="text-sm font-black text-slate-800">{task.taskTitle || task.taskId || task.title}</h4>
                                            <p className="text-[10px] text-slate-400 font-medium leading-relaxed line-clamp-2">
                                                {task.description || "Operational task verified during this activity window."}
                                            </p>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest px-4">No task record identified.</p>
                            )}
                        </div>
                    </div>

                    {/* Documentation List */}
                    {session.files && session.files.length > 0 && (
                        <div className="space-y-4">
                            <div className="flex items-center gap-3">
                                <h3 className="text-[10px] font-black text-slate-300 uppercase tracking-[0.4em]">Documentation Repository</h3>
                                <div className="h-px flex-1 bg-slate-50"></div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                {session.files.map((f, i) => (
                                    <div key={i} className="flex items-center justify-between p-4 bg-white border border-slate-100 rounded-2xl hover:bg-slate-50 transition-all cursor-pointer group space-x-4" onClick={() => window.open(getFileUrl(f), '_blank')}>
                                        <div className="flex items-center gap-3 truncate font-black text-slate-900 text-[10px] uppercase tracking-tighter">
                                            <div className="p-2 bg-slate-50 rounded-lg group-hover:bg-white transition-colors">
                                                <Download className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#481619]" />
                                            </div>
                                            <span className="truncate">{getFileName(f)}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* --- FOOTER --- */}
                <div className="p-8 pt-0 flex justify-between items-center shrink-0">
                    <div className="bg-[#F5F4F0] px-6 py-3 rounded-full flex items-center gap-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">
                        <span>Laps: {(session.timeIntervals || []).filter(i => i.type === 'work').length}</span>
                        <div className="w-1 h-1 rounded-full bg-slate-200"></div>
                        <span>Resting: {(session.timeIntervals || []).filter(i => i.type === 'break').length} cycles</span>
                        <div className="w-1 h-1 rounded-full bg-slate-200"></div>
                        <span>ID: {session.id?.slice(-8).toUpperCase() || 'SESSION'}</span>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default SessionDetailModal;
