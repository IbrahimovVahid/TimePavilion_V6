import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Button } from '../../../../components/ui/button';
import { Clock } from 'lucide-react';

const MemberDetailModal = ({ open, onOpenChange, data }) => {
    if (!data) return null;

    const getSessionHours = (session) => {
        if (typeof session.durationSeconds === 'number') return session.durationSeconds / 3600;
        return session.duration || 0;
    };

    const BRAND = {
        primary: '#5B1A1D',
        softBg: '#F8F7F4',
        border: '#E6E1D8'
    };

    const getFileUrl = (file) => {
        if (!file) return '';
        if (typeof file === 'string') return file;
        return file.fileUrl || file.url || '';
    };

    const getFileName = (file) => {
        if (!file) return 'Attachment';
        if (typeof file === 'string') {
            const base = file.split('?')[0].split('/').pop();
            return base || 'Attachment';
        }
        return file.fileName || file.name || 'Attachment';
    };

    const isImageUrl = (url) => /\.(jpg|jpeg|png|webp|gif|svg)$/i.test((url || '').split('?')[0]);

    const getSessionImages = (session) => {
        const images = [];

        // Legacy/new session-level files
        (session.files || []).forEach((f) => {
            const url = getFileUrl(f);
            if (url && isImageUrl(url)) {
                images.push({ url, name: getFileName(f) });
            }
        });

        // Task-level images inside additionalTasks
        (session.additionalTasks || []).forEach((task) => {
            if (task?.image && isImageUrl(task.image)) {
                images.push({ url: task.image, name: task.taskTitle || 'Task Image' });
            }
            (task?.images || []).forEach((img) => {
                const url = getFileUrl(img);
                if (url && isImageUrl(url)) {
                    images.push({ url, name: task.taskTitle || getFileName(img) });
                }
            });
        });

        // Deduplicate by URL
        const seen = new Set();
        return images.filter((img) => {
            const key = img.url.split('?')[0];
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto border border-[#E6E1D8] bg-white">
                <DialogHeader>
                    <DialogTitle className="text-3xl font-bold flex items-center gap-3">
                        {data && (
                            <>
                                <div
                                    className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-xl shadow-lg border-2 border-white"
                                    style={{ backgroundColor: data.color }}
                                >
                                    {data.name.charAt(0).toUpperCase()}
                                </div>
                                <span style={{ color: BRAND.primary }}>{data.name}</span>
                            </>
                        )}
                    </DialogTitle>
                </DialogHeader>

                {data && (
                    <div className="space-y-6 mt-4">
                        {/* Stats Cards */}
                        <div className="grid grid-cols-3 gap-4">
                            <div className="p-5 rounded-xl border shadow-sm" style={{ backgroundColor: BRAND.softBg, borderColor: BRAND.border }}>
                                <div className="text-sm font-semibold mb-1 uppercase tracking-wide text-slate-600">Total Hours</div>
                                <div className="text-3xl font-bold" style={{ color: BRAND.primary }}>
                                    {data.hours.toFixed(1)}h
                                </div>
                            </div>

                            <div className="p-5 rounded-xl border border-emerald-100 shadow-sm bg-emerald-50/60">
                                <div className="text-sm text-green-600 font-semibold mb-1 uppercase tracking-wide">Contribution</div>
                                <div className="text-3xl font-bold text-emerald-700">
                                    {data.percentage}%
                                </div>
                            </div>

                            <div className="p-5 rounded-xl border border-amber-100 shadow-sm bg-amber-50/60">
                                <div className="text-sm text-orange-600 font-semibold mb-1 uppercase tracking-wide">Sessions</div>
                                <div className="text-3xl font-bold text-amber-700">
                                    {data.totalSessions}
                                </div>
                            </div>
                        </div>

                        {/* Daily Breakdown */}
                        <div>
                            <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                                <Clock className="w-5 h-5" style={{ color: BRAND.primary }} />
                                Daily Breakdown - This Month
                            </h3>

                            {data.sessions && data.sessions.length > 0 ? (
                                <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
                                    {(() => {
                                        // Group sessions by date and keep session details
                                        const sessionsByDate = {};
                                        data.sessions.forEach(session => {
                                            const sessionDate = session.date || (session.clockInFull ? session.clockInFull.split('T')[0] : null);
                                            if (!sessionDate) return;
                                            if (!sessionsByDate[sessionDate]) {
                                                sessionsByDate[sessionDate] = { hours: 0, sessions: [] };
                                            }
                                            sessionsByDate[sessionDate].hours += getSessionHours(session);
                                            sessionsByDate[sessionDate].sessions.push(session);
                                        });

                                        // Sort dates descending (most recent first)
                                        const sortedDates = Object.entries(sessionsByDate).sort((a, b) => b[0].localeCompare(a[0]));

                                        return sortedDates.map(([date, dayData]) => {
                                            const dateObj = new Date(date);
                                            const formattedDate = dateObj.toLocaleDateString('en-US', {
                                                weekday: 'short',
                                                month: 'short',
                                                day: 'numeric'
                                            });

                                            return (
                                                <div key={date} className="p-4 bg-gradient-to-r from-white to-gray-50 rounded-lg border border-gray-200 transition-all duration-200">
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-3">
                                                            <div
                                                                className="w-2 h-10 rounded-full"
                                                                style={{ backgroundColor: data.color }}
                                                            ></div>
                                                            <div>
                                                                <div className="font-bold text-gray-900">{formattedDate}</div>
                                                                <div className="text-xs text-gray-500">{date}</div>
                                                            </div>
                                                        </div>
                                                        <div className="text-right">
                                                            <div className="text-2xl font-bold" style={{ color: BRAND.primary }}>{dayData.hours.toFixed(2)}h</div>
                                                        </div>
                                                    </div>

                                                    <div className="mt-3 space-y-2 pl-5">
                                                        {dayData.sessions
                                                            .sort((a, b) => {
                                                                const ta = new Date(a.clockInFull || a.createdAt || 0).getTime();
                                                                const tb = new Date(b.clockInFull || b.createdAt || 0).getTime();
                                                                return ta - tb;
                                                            })
                                                            .map((session, idx) => {
                                                                const summary = session.summary || session.notes || session.taskTitle || 'Work session';
                                                                const start = session.clockIn || '00:00';
                                                                const end = session.clockOut || '--:--';
                                                                const sessionImages = getSessionImages(session);
                                                                return (
                                                                    <div key={`${session.id || date}-${idx}`} className="text-sm bg-white rounded-md border border-gray-200 p-2.5">
                                                                        <div className="font-medium text-gray-800">{summary}</div>
                                                                        <div className="text-xs text-gray-500 mt-1">
                                                                            {start} - {end} • {getSessionHours(session).toFixed(2)}h
                                                                        </div>
                                                                        {sessionImages.length > 0 && (
                                                                            <div className="mt-2">
                                                                                <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Attachments</div>
                                                                                <div className="overflow-x-auto pb-1">
                                                                                    <div className="flex gap-2 min-w-max">
                                                                                        {sessionImages.map((img, i) => (
                                                                                            <button
                                                                                                key={`${img.url}-${i}`}
                                                                                                type="button"
                                                                                                onClick={() => window.open(img.url, '_blank', 'noopener,noreferrer')}
                                                                                                className="w-20 h-20 rounded-md overflow-hidden border border-gray-200 bg-gray-50 hover:opacity-90 transition-opacity"
                                                                                                title={img.name}
                                                                                            >
                                                                                                <img
                                                                                                    src={img.url}
                                                                                                    alt={img.name}
                                                                                                    className="w-full h-full object-cover"
                                                                                                />
                                                                                            </button>
                                                                                        ))}
                                                                                    </div>
                                                                                </div>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                    </div>
                                                </div>
                                            );
                                        });
                                    })()}
                                </div>
                            ) : (
                                <div className="text-center py-8 text-gray-500">
                                    No session data for this month
                                </div>
                            )}
                        </div>
                    </div>
                )}

                <div className="mt-6 pt-4 border-t">
                    <Button
                        onClick={() => onOpenChange(false)}
                        className="w-full text-white text-base py-6"
                        style={{ backgroundColor: BRAND.primary }}
                    >
                        Close
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default MemberDetailModal;
