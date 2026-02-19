import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../components/ui/table';
import { Badge } from '../../../components/ui/badge';
import {
    ChevronDown,
    Clock,
    FileText,
    Paperclip,
    Trash2,
    Pencil,
    MoreHorizontal,
    AlertTriangle
} from 'lucide-react';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "../../../components/ui/alert-dialog";

const SessionHistoryTable = ({ sessions, loading, hasMore, onLoadMore, onSessionClick, onDelete, onEdit, onApproveAutoSave, isAdmin }) => {
    const [sessionToDelete, setSessionToDelete] = useState(null);

    const formatDateShort = (dateString) => {
        if (!dateString) return 'N/A';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-CA'); // YYYY-MM-DD format
    };

    const formatTime = (dateString) => {
        if (!dateString) return '--:--';
        return new Date(dateString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const formatDuration = (hours, durationSeconds) => {
        if (typeof durationSeconds === 'number') {
            const h = Math.floor(durationSeconds / 3600);
            const m = Math.floor((durationSeconds % 3600) / 60);
            const s = Math.round(durationSeconds % 60);
            if (h > 0) return `${h}h ${m}m ${s}s`;
            if (m > 0) return `${m}m ${s}s`;
            return `${s}s`;
        }
        if (!hours && hours !== 0) return '0h 0m 0s';
        const totalSeconds = Math.round(hours * 3600);
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);
        const s = totalSeconds % 60;
        if (h > 0) return `${h}h ${m}m ${s}s`;
        return `${m}m ${s}s`;
    };

    const handleDeleteConfirm = () => {
        if (sessionToDelete) {
            onDelete && onDelete(sessionToDelete.id);
            setSessionToDelete(null);
        }
    };

    const isAutoSavedSession = (session) =>
        Boolean(session?.summary) && /auto-saved|auto saved/i.test(session.summary);

    const hasSessionFiles = (session) =>
        Boolean(session?.fileUrl) || (Array.isArray(session?.files) && session.files.length > 0);

    return (
        <Card className="border-0 shadow-2xl mt-8 bg-white overflow-hidden rounded-2xl">
            <CardHeader className="bg-[#481619] py-6">
                <CardTitle className="text-xl font-bold text-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Clock className="w-6 h-6" />
                        All Work Sessions
                    </div>
                </CardTitle>
                <p className="text-[#E0DDD2]/80 text-sm">Complete history of your time tracking</p>
            </CardHeader>
            <CardContent className="p-0">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader className="bg-slate-50">
                            <TableRow className="hover:bg-transparent border-b">
                                <TableHead className="py-4 font-bold text-slate-500 uppercase text-[10px] tracking-widest pl-6">Date</TableHead>
                                <TableHead className="py-4 font-bold text-slate-500 uppercase text-[10px] tracking-widest">Task</TableHead>
                                <TableHead className="py-4 font-bold text-slate-500 uppercase text-[10px] tracking-widest text-center">Clock In</TableHead>
                                <TableHead className="py-4 font-bold text-slate-500 uppercase text-[10px] tracking-widest text-center">Clock Out</TableHead>
                                <TableHead className="py-4 font-bold text-slate-500 uppercase text-[10px] tracking-widest">Duration</TableHead>
                                <TableHead className="py-4 font-bold text-slate-500 uppercase text-[10px] tracking-widest text-center">Laps</TableHead>
                                <TableHead className="py-4 font-bold text-slate-500 uppercase text-[10px] tracking-widest text-center">Files</TableHead>
                                <TableHead className="py-4 font-bold text-slate-500 uppercase text-[10px] tracking-widest pl-12">Summary</TableHead>
                                <TableHead className="py-4 font-bold text-slate-500 uppercase text-[10px] tracking-widest text-right pr-6">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sessions.length === 0 && !loading ? (
                                <TableRow>
                                    <TableCell colSpan={9} className="h-40 text-center text-gray-500">
                                        <div className="flex flex-col items-center justify-center space-y-2">
                                            <FileText className="w-8 h-8 opacity-20" />
                                            <p>No sessions found.</p>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                sessions.map((session) => {
                                    const lapsCount = (session.timeIntervals || []).filter(i => i.type === 'work').length;
                                    const fileCount = (session.files || []).length;
                                    const isAutoSaved = isAutoSavedSession(session);
                                    const hasFiles = hasSessionFiles(session);
                                    const isDismissed = session.fileErrorDismissed === true;
                                    const showMissingFileWarning = (session.duration || 0) >= 0.5 && !hasFiles && isAutoSaved && !isDismissed;

                                    return (
                                        <TableRow
                                            key={session.id}
                                            className="hover:bg-[#481619]/5 transition-all cursor-pointer border-b border-slate-100 group"
                                            onClick={(e) => {
                                                if (e.target.closest('button')) return;
                                                onSessionClick && onSessionClick(session);
                                            }}
                                        >
                                            <TableCell className="pl-6 font-bold text-slate-700 py-6">
                                                {formatDateShort(session.date || session.clockInFull)}
                                            </TableCell>
                                            <TableCell>
                                                <span className="text-gray-400 font-bold">-</span>
                                            </TableCell>
                                            <TableCell className="text-center font-medium text-slate-500">
                                                {session.clockIn || formatTime(session.clockInFull)}
                                            </TableCell>
                                            <TableCell className="text-center font-medium text-slate-500">
                                                {session.clockOut || formatTime(session.clockOutFull)}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="secondary" className="bg-slate-100 text-[#481619] border-0 font-bold px-3 py-1 text-[11px] tabular-nums">
                                                    {formatDuration(session.duration, session.durationSeconds)}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-center">
                                                <div className="px-3 py-1 bg-[#F5F4F0] text-[#481619] rounded-lg text-[10px] font-black border border-[#E0DDD2] inline-block shadow-sm">
                                                    {lapsCount} LP
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-center">
                                                {fileCount > 0 ? (
                                                    <Badge variant="outline" className="bg-[#F5F4F0] text-[#481619] border-[#E0DDD2] gap-1 px-2 py-0.5 font-bold text-[9px]">
                                                        <Paperclip className="w-2.5 h-2.5" /> {fileCount}
                                                    </Badge>
                                                ) : showMissingFileWarning ? (
                                                    <div className="flex items-center justify-center gap-1.5">
                                                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 gap-1 px-2 py-0.5 font-bold text-[9px]">
                                                            <AlertTriangle className="w-2.5 h-2.5" /> Missing
                                                        </Badge>
                                                        {isAdmin && (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="h-6 px-2 text-[9px] font-bold text-green-700 border border-green-200 hover:bg-green-50"
                                                                onClick={async (e) => {
                                                                    e.stopPropagation();
                                                                    onApproveAutoSave && onApproveAutoSave(session.id);
                                                                }}
                                                            >
                                                                Approve
                                                            </Button>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-300">-</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="max-w-[200px] pl-12">
                                                <div className="flex items-center gap-2">
                                                    <p className="text-[11px] text-slate-500 truncate italic" title={session.summary || session.notes}>
                                                        {session.summary || session.notes || 'No summary'}
                                                    </p>
                                                    {isAutoSaved && (
                                                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 px-2 py-0.5 font-bold text-[9px] whitespace-nowrap">
                                                            Auto-Saved
                                                        </Badge>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right pr-6">
                                                <div className="flex items-center justify-end gap-1">
                                                    {isAdmin && (
                                                        <>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 text-slate-400 hover:text-[#481619] hover:bg-[#481619]/5 rounded-lg"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    onEdit && onEdit(session);
                                                                }}
                                                            >
                                                                <Pencil className="w-4 h-4" />
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setSessionToDelete(session);
                                                                }}
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </Button>
                                                        </>
                                                    )}
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 text-slate-400 hover:text-[#481619] hover:bg-[#481619]/5 rounded-lg"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onSessionClick && onSessionClick(session);
                                                        }}
                                                    >
                                                        <MoreHorizontal className="w-4 h-4" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </div>

                {hasMore && (
                    <div className="p-4 border-t bg-slate-50/30 flex justify-center">
                        <Button
                            variant="outline"
                            onClick={onLoadMore}
                            disabled={loading}
                            className="gap-2 bg-white transition-all border-slate-200 font-bold"
                            style={{ color: '#481619' }}
                        >
                            {loading ? 'Loading...' : (
                                <>
                                    <ChevronDown className="w-4 h-4" />
                                    Load More Sessions
                                </>
                            )}
                        </Button>
                    </div>
                )}
            </CardContent>

            {/* Local Warning Dialog (AlertDialog) */}
            <AlertDialog open={!!sessionToDelete} onOpenChange={(open) => !open && setSessionToDelete(null)}>
                <AlertDialogContent className="rounded-[2rem] border-0 shadow-3xl">
                    <AlertDialogHeader>
                        <div className="w-12 h-12 rounded-2xl bg-red-50 flex items-center justify-center text-red-600 mb-4">
                            <AlertTriangle className="w-6 h-6" />
                        </div>
                        <AlertDialogTitle className="text-2xl font-black text-slate-900 tracking-tight">Delete Session?</AlertDialogTitle>
                        <AlertDialogDescription className="text-slate-500 font-medium leading-relaxed">
                            This action cannot be undone. This work session and all associated visual evidence will be permanently removed from the Pavillion records.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-3 mt-6">
                        <AlertDialogCancel className="rounded-2xl border-slate-200 font-bold uppercase text-[10px] tracking-widest h-12 px-6">
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDeleteConfirm}
                            className="rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold uppercase text-[10px] tracking-widest h-12 px-8 border-0"
                        >
                            Delete Permanently
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
};

export default SessionHistoryTable;
