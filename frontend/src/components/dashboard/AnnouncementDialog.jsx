import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Bell } from 'lucide-react';
import RichTextEditor from '../RichTextEditor';
import { announcementAPI } from '../../services/api';
import { useToast } from '../../hooks/use-toast';

const AnnouncementDialog = ({ open, onClose, onSuccess, user }) => {
    const { toast } = useToast();
    const [formData, setFormData] = useState({
        title: '',
        content: '',
        importance: 'normal'
    });

    const handleSubmit = async () => {
        if (!formData.title || !formData.content) {
            toast({
                title: 'Error',
                description: 'Please fill in all fields',
                variant: 'destructive'
            });
            return;
        }

        try {
            await announcementAPI.create({
                title: formData.title,
                content: formData.content,
                author: user.name,
                important: formData.importance === 'high',
                date: new Date().toISOString()
            });

            onSuccess();
            onClose();
            setFormData({ title: '', content: '', importance: 'normal' });

            toast({
                title: 'Success',
                description: 'Announcement created successfully'
            });
        } catch (error) {
            toast({
                title: 'Error',
                description: 'Failed to create announcement',
                variant: 'destructive'
            });
        }
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle className="text-2xl flex items-center gap-2">
                        <Bell className="w-6 h-6 text-[#481619]" />
                        Create Announcement
                    </DialogTitle>
                </DialogHeader>
                <div className="space-y-6 pt-4">
                    <div>
                        <Label className="text-base font-semibold mb-2 block">Title / Heading *</Label>
                        <Input
                            placeholder="e.g., Team Meeting Tomorrow"
                            value={formData.title}
                            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                            className="h-12 text-base"
                        />
                    </div>

                    <div>
                        <Label className="text-base font-semibold mb-2 block">Message / Content *</Label>
                        <RichTextEditor
                            value={formData.content}
                            onChange={(value) => setFormData({ ...formData, content: value })}
                            placeholder="Write your announcement message here... Use the toolbar to format your text."
                        />
                        <p className="text-sm text-gray-500 mt-2">
                            Use the toolbar to format your text with bold, lists, colors, and more
                        </p>
                    </div>

                    <div>
                        <Label className="text-base font-semibold mb-2 block">Importance Level</Label>
                        <Select
                            value={formData.importance}
                            onValueChange={(value) => setFormData({ ...formData, importance: value })}
                        >
                            <SelectTrigger className="h-12 text-base">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="normal">
                                    <div className="flex items-center gap-2">
                                        <div className="w-3 h-3 rounded-full bg-gray-400"></div>
                                        Normal
                                    </div>
                                </SelectItem>
                                <SelectItem value="high">
                                    <div className="flex items-center gap-2">
                                        <div className="w-3 h-3 rounded-full bg-orange-500"></div>
                                        Important
                                    </div>
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="flex gap-2 justify-end pt-4 border-t">
                        <Button variant="outline" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button onClick={handleSubmit} className="bg-[#481619] text-white hover:bg-[#3A1114]">
                            Post Announcement
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default AnnouncementDialog;
