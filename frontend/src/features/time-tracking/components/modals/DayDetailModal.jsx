import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Button } from '../../../../components/ui/button';

const DayDetailModal = ({ open, onOpenChange, data }) => {
    if (!data) return null;

    const BRAND = {
        primary: '#5B1A1D',
        softBg: '#F8F7F4',
        border: '#E6E1D8'
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto border" style={{ borderColor: BRAND.border }}>
                <DialogHeader>
                    <DialogTitle className="text-2xl font-bold" style={{ color: BRAND.primary }}>
                        {data.label} - Team Activity
                    </DialogTitle>
                    <div className="text-sm text-gray-500">
                        {data.date}
                    </div>
                </DialogHeader>

                <div className="space-y-4">
                    {/* Total Hours */}
                    <div className="p-4 rounded-lg border" style={{ backgroundColor: BRAND.softBg, borderColor: BRAND.border }}>
                        <div className="text-sm text-gray-600 mb-1">Total Team Hours</div>
                        <div className="text-3xl font-bold" style={{ color: BRAND.primary }}>
                            {data.totalHours?.toFixed(2)}h
                        </div>
                    </div>

                    {/* Employee Breakdown */}
                    <div>
                        <h3 className="font-semibold text-lg mb-3">Employee Breakdown</h3>
                        {data.employeeHours && Object.keys(data.employeeHours).length > 0 ? (
                            <div className="space-y-2">
                                {Object.entries(data.employeeHours)
                                    .sort((a, b) => b[1] - a[1]) // Sort by hours descending
                                    .map(([empName, hours]) => (
                                        <div key={empName} className="flex items-center justify-between p-3 bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC]">
                                            <div className="flex items-center gap-3">
                                                <div
                                                    className="w-10 h-10 rounded-full flex items-center justify-center border border-white shadow-sm"
                                                    style={{ backgroundColor: data.employeeColorMap?.[empName] || '#CBD5E1' }}
                                                >
                                                    <span className="text-white font-semibold">
                                                        {empName.charAt(0).toUpperCase()}
                                                    </span>
                                                </div>
                                                <span className="font-medium">{empName}</span>
                                            </div>
                                            <div className="text-right">
                                                <div className="font-bold" style={{ color: BRAND.primary }}>{hours.toFixed(2)}h</div>
                                                <div className="text-xs text-gray-500">
                                                    {((hours / (data.totalHours || 1)) * 100).toFixed(0)}%
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                            </div>
                        ) : (
                            <div className="text-center py-8 text-gray-500">
                                No session data for this day
                            </div>
                        )}
                    </div>

                    {/* Session Count */}
                    {data.sessions && data.sessions.length > 0 && (
                        <div className="text-sm text-gray-600 pt-2 border-t">
                            Total Sessions: <span className="font-semibold">{data.sessions.length}</span>
                        </div>
                    )}
                </div>

                <div className="mt-6 pt-4 border-t">
                    <Button
                        onClick={() => onOpenChange(false)}
                        className="w-full text-white"
                        style={{ backgroundColor: BRAND.primary }}
                    >
                        Close
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default DayDetailModal;
