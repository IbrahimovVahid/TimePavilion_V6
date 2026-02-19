import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Bell, Plus } from 'lucide-react';

import { useTranslation } from 'react-i18next';

const ActivityFeed = ({ announcements, user, onAddAnnouncement }) => {
    const { t, i18n } = useTranslation();
    return (
        <Card className="border-0 shadow-xl hover:shadow-2xl transition-shadow duration-300 overflow-hidden mb-8">
            <CardHeader className="border-b-0 bg-[#481619] p-8">
                <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-4 text-white">
                        <div className="bg-white/20 backdrop-blur-sm p-3 rounded-2xl">
                            <Bell className="w-6 h-6 text-white" />
                        </div>
                        <div>
                            <span className="font-bold text-2xl">{t('dashboard.announcements')}</span>
                            <p className="text-white/80 text-sm font-normal mt-1">{t('dashboard.announcementsSub')}</p>
                        </div>
                    </CardTitle>
                    {user.role === 'admin' && (
                        <Button
                            onClick={onAddAnnouncement}
                            className="gap-2 bg-white/20 hover:bg-white/30 text-white border-0 backdrop-blur-sm h-12 px-6"
                            size="sm"
                        >
                            <Plus className="w-4 h-4" />
                            {t('dashboard.addAnnouncement')}
                        </Button>
                    )}
                </div>
            </CardHeader>
            <CardContent className="p-8 bg-gradient-to-br from-[#E0DDD2]/20 to-white">
                {announcements.length > 0 ? (
                    <div className="space-y-4">
                        {announcements.map((announcement, index) => (
                            <div
                                key={announcement.id}
                                className={`group relative p-6 rounded-2xl border transition-all duration-300 cursor-pointer transform hover:-translate-y-1 hover:shadow-xl ${announcement.important
                                    ? 'bg-gradient-to-br from-[#481619]/5 to-[#481619]/10 border-[#481619]/20 hover:border-[#481619]/40'
                                    : 'bg-white border-[#E0DDD2] hover:border-[#6078EA]/40'
                                    }`}
                                style={{
                                    animation: `fadeInUp 0.6s ease-out ${index * 0.15}s both`
                                }}
                            >
                                {/* Decorative corner accent */}
                                <div className={`absolute top-0 right-0 w-24 h-24 opacity-5 ${announcement.important ? 'bg-[#481619]' : 'bg-[#6078EA]'
                                    } rounded-bl-full`} />

                                {/* Color accent bar */}
                                <div className={`absolute left-0 top-0 bottom-0 w-1.5 rounded-l-2xl transition-all duration-300 group-hover:w-2 ${announcement.important
                                    ? 'bg-[#481619]'
                                    : 'bg-[#6078EA]'
                                    }`} />

                                <div className="relative pl-4 flex items-start gap-4">
                                    {announcement.important && (
                                        <div className="flex-shrink-0 bg-[#481619] p-3 rounded-xl shadow-lg">
                                            <Bell className="w-5 h-5 text-white" />
                                        </div>
                                    )}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-3 mb-3">
                                            {announcement.important && (
                                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#481619]/10 text-[#481619] text-xs font-bold rounded-full uppercase tracking-wide">
                                                    <Bell className="w-3.5 h-3.5" />
                                                    {t('dashboard.important')}
                                                </span>
                                            )}
                                            {!announcement.important && (
                                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#6078EA]/10 text-[#6078EA] text-xs font-semibold rounded-full">
                                                    <Bell className="w-3.5 h-3.5" />
                                                    {t('dashboard.update')}
                                                </span>
                                            )}
                                        </div>

                                        <h3 className="font-bold text-xl text-[#481619] mb-3 group-hover:text-[#6078EA] transition-colors">
                                            {announcement.title}
                                        </h3>

                                        <div
                                            className="text-gray-700 leading-relaxed mb-4 prose prose-sm max-w-none"
                                            dangerouslySetInnerHTML={{ __html: announcement.content }}
                                        />

                                        <div className="flex items-center gap-3 pt-3 border-t border-[#E0DDD2]">
                                            <div className="flex items-center gap-2">
                                                <div className="w-8 h-8 bg-[#6078EA] rounded-full flex items-center justify-center text-white text-xs font-bold">
                                                    {announcement.author.charAt(0)}
                                                </div>
                                                <span className="text-sm font-semibold text-[#481619]">{announcement.author}</span>
                                            </div>
                                            <span className="w-1.5 h-1.5 bg-gray-300 rounded-full" />
                                            <span className="text-sm text-gray-500">
                                                {new Date(announcement.date).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' })}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-16">
                        <div className="w-20 h-20 bg-[#E0DDD2]/30 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-lg">
                            <Bell className="w-10 h-10 text-[#481619]/40" />
                        </div>
                        <p className="text-lg font-semibold text-[#481619] mb-2">{t('dashboard.noAnnouncements')}</p>
                        <p className="text-sm text-gray-500">{t('dashboard.checkBackLater')}</p>
                    </div>
                )}
            </CardContent>
        </Card >
    );
};

export default ActivityFeed;
