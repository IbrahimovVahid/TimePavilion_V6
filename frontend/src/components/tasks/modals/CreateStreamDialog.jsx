import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../../ui/dialog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';

const CreateStreamDialog = ({ open, onClose, onCreate, currentPhase }) => {
    const [title, setTitle] = useState('');
    const [phase, setPhase] = useState(currentPhase || 'Phase A');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Sync phase with currentPhase when dialog opens
    useEffect(() => {
        if (open && currentPhase) {
            setPhase(currentPhase);
        }
    }, [open, currentPhase]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!title.trim()) return;

        setIsSubmitting(true);
        try {
            await onCreate({ title, phase });
            setTitle('');
            onClose();
        } catch (error) {
            console.error(error);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Add New Work Stream</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="stream-title">Stream Title</Label>
                        <Input
                            id="stream-title"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="e.g., 3D Asset Creation"
                            autoFocus
                        />
                    </div>

                    <div className="space-y-2">
                        <Label>Target Phase</Label>
                        <Select value={phase} onValueChange={setPhase}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select phase" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Phase A">Phase A</SelectItem>
                                <SelectItem value="Phase B">Phase B</SelectItem>
                                <SelectItem value="Phase C">Phase C</SelectItem>
                                <SelectItem value="Phase D">Phase D</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </form>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
                        Cancel
                    </Button>
                    <Button onClick={handleSubmit} disabled={!title.trim() || isSubmitting} className="bg-[#481619] text-white hover:bg-[#3A1114]">
                        {isSubmitting ? 'Creating...' : 'Create Stream'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default CreateStreamDialog;
