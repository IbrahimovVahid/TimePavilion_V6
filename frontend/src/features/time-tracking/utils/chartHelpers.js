
export const CHART_COLORS = ['#E76F51', '#2A9D8F', '#457B9D', '#F4A261', '#6A4C93', '#E63946', '#43AA8B'];

// Explicit fixed colors for known team members to keep identity consistent.
const FIXED_MEMBER_COLORS = {
    'user-rahman': '#E76F51',
    'rahman': '#E76F51',
    'user-arif': '#2A9D8F',
    'arif mustafazade': '#2A9D8F',
    'user-farid': '#457B9D',
    'farid dunyamaliyev': '#457B9D',
    'user-aydin': '#F4A261',
    'aydin mammadov': '#F4A261',
    'user-nigar': '#6A4C93',
    'nigar': '#6A4C93',
    'user-vahid': '#E63946',
    'vahid ibrahimov': '#E63946'
};

const getSessionDate = (session) => {
    const dateStr = session?.date || (session?.clockInFull ? session.clockInFull.split('T')[0] : null);
    if (!dateStr) return null;
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    return d;
};

const getStableColorIndex = (key, paletteSize) => {
    // Deterministic string hash so each user keeps one consistent color across months.
    let hash = 0;
    const str = String(key || '');
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) - hash) + str.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash) % paletteSize;
};

const getMemberColor = (memberId, memberName) => {
    const idKey = String(memberId || '').toLowerCase().trim();
    const nameKey = String(memberName || '').toLowerCase().trim();
    if (FIXED_MEMBER_COLORS[idKey]) return FIXED_MEMBER_COLORS[idKey];
    if (FIXED_MEMBER_COLORS[nameKey]) return FIXED_MEMBER_COLORS[nameKey];
    return CHART_COLORS[getStableColorIndex(idKey || nameKey, CHART_COLORS.length)];
};

export const getStableMemberColor = (memberId, memberName) => getMemberColor(memberId, memberName);

export const prepareTeamActivityChartData = (allTeamSessions, activeWorkStates) => {
    if (!allTeamSessions || allTeamSessions.length === 0) return null;

    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    // Filter out test/mock data and bad data
    const realSessions = allTeamSessions.filter(session => {
        const employeeName = (session.employeeName || '').toLowerCase();
        const empId = (session.employeeId || '').toLowerCase();
        const taskName = (session.taskName || '').toLowerCase();
        const description = (session.description || '').toLowerCase();

        if (employeeName.includes('test') || empId.includes('test')) return false;
        if (session.employeeName && session.employeeName === session.employeeId) return false;

        return !employeeName.includes('test overnight') &&
            !taskName.includes('test overnight') &&
            !description.includes('test overnight') &&
            !(employeeName.includes('test') && employeeName.includes('overnight')) &&
            !(taskName.includes('test') && taskName.includes('overnight')) &&
            !(description.includes('test') && description.includes('overnight'));
    });

    const sessionsByDate = {};
    realSessions.forEach(session => {
        sessionsByDate[session.date] = (sessionsByDate[session.date] || 0) + (session.duration || 0);
    });

    let startDate;
    if (realSessions.length > 0) {
        const sortedDates = realSessions.map(s => s.date).filter(d => d).sort();
        startDate = sortedDates.length > 0 ? new Date(sortedDates[0]) : today;
    } else {
        startDate = today;
    }

    const numDays = Math.ceil((today - startDate) / (1000 * 60 * 60 * 24)) + 1;
    const labels = [];
    const data = [];
    const dateKeys = [];

    for (let i = 0; i < numDays; i++) {
        const date = new Date(startDate);
        date.setDate(startDate.getDate() + i);
        const dateStr = date.toISOString().split('T')[0];

        if (dateStr > todayStr) break;

        let hours = sessionsByDate[dateStr] || 0;

        // Add live data for today
        if (dateStr === todayStr && activeWorkStates) {
            Object.values(activeWorkStates).forEach(state => {
                if (state?.isWorking && state.currentSessionStart) {
                    const elapsed = Math.floor((Date.now() - new Date(state.currentSessionStart)) / 1000);
                    hours += ((state.accumulatedTime || 0) + elapsed) / 3600;
                } else if (state?.accumulatedTime) {
                    hours += state.accumulatedTime / 3600;
                }
            });
        }

        const displayHours = hours >= 10 ? parseFloat(hours.toFixed(2)) : null;
        const label = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

        labels.push(label);
        data.push(displayHours);
        dateKeys.push(dateStr);
    }

    return {
        labels,
        dateKeys,
        datasets: [{
            label: 'Team Hours',
            data,
            borderColor: 'rgb(180, 69, 78)',
            backgroundColor: 'rgba(180, 69, 78, 0.10)',
            borderWidth: 2.5,
            tension: 0.4,
            fill: true,
            pointRadius: 2,
            pointHoverRadius: 5,
            pointBackgroundColor: 'rgb(180, 69, 78)',
            pointBorderColor: '#fff',
            pointBorderWidth: 1,
            spanGaps: true
        }]
    };
};

export const prepareMemberDistributionChartData = (allTeamSessions, allUsers, selectedMonth, activeWorkStates) => {
    if (!allUsers || allUsers.length === 0 || !allTeamSessions) return null;

    const memberHoursById = {};
    const memberLabelById = {};
    const monthStart = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1);
    const monthEnd = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0);
    monthStart.setHours(0, 0, 0, 0);
    monthEnd.setHours(23, 59, 59, 999);

    const thisMonthSessions = allTeamSessions.filter(session => {
        const sessionDate = getSessionDate(session);
        if (!sessionDate || sessionDate < monthStart || sessionDate > monthEnd) return false;

        const empName = (session.employeeName || '').toLowerCase();
        const empId = (session.employeeId || '').toLowerCase();
        const taskName = (session.taskName || '').toLowerCase();
        const description = (session.description || '').toLowerCase();

        if (empName.includes('test') || empId.includes('test')) return false;
        if (session.employeeName && session.employeeName === session.employeeId) return false;

        return !taskName.includes('test overnight') &&
            !description.includes('test overnight') &&
            !(taskName.includes('test') && taskName.includes('overnight')) &&
            !(description.includes('test') && description.includes('overnight'));
    });

    thisMonthSessions.forEach(session => {
        const actualUser = allUsers.find(u => u.id === session.employeeId);
        const memberId = actualUser?.id || session.employeeId || (session.employeeName || 'Unknown');
        const empName = actualUser ? actualUser.name : (session.employeeName || 'Unknown');
        const sessionHours = typeof session.durationSeconds === 'number'
            ? session.durationSeconds / 3600
            : (session.duration || 0);
        memberHoursById[memberId] = (memberHoursById[memberId] || 0) + sessionHours;
        memberLabelById[memberId] = empName;
    });

    // Add live data if exists
    // Note: Live data is accumulated in seconds, convert to hours
    allUsers.forEach(member => {
        const liveWorkState = activeWorkStates[member.id];
        if (liveWorkState && (liveWorkState.isWorking || liveWorkState.isOnBreak)) {
            const accumulatedHours = (liveWorkState.accumulatedTime || 0) / 3600;
            memberLabelById[member.id] = member.name;
            if (liveWorkState.isWorking && liveWorkState.currentSessionStart) {
                // This assumes "current lap" calculation is correct context in helper
                // Generally helper should receive pure data. 
                // For simplicity, we assume liveWorkState here has pre-calculated elapsed OR we calculate it.
                // Since date.now is side-effecty, ideally we pass 'now' timestamp.
                // But let's trust the logic from original file which calls Date.now()
                const sessionStart = new Date(liveWorkState.currentSessionStart);
                const currentLapSeconds = Math.floor((Date.now() - sessionStart.getTime()) / 1000);
                // Add current lap time if date is today and today is in selected month (usually true for default view)
                const today = new Date();
                if (today >= monthStart && today <= monthEnd) {
                    // actually logic was:
                    // memberHours[member.name] = (memberHours[member.name] || 0) + accumulatedHours + (currentLapSeconds / 3600);
                    // But logic inside helper function should be pure if possible.
                    // Let's stick to the logic.
                    // The risk is React rendering loop if Date.now changes? No, this is called during render/memo.
                    memberHoursById[member.id] = (memberHoursById[member.id] || 0) + accumulatedHours + (currentLapSeconds / 3600);
                }
            } else {
                memberHoursById[member.id] = (memberHoursById[member.id] || 0) + accumulatedHours;
            }
        }
    });

    const sortedMembers = Object.entries(memberHoursById)
        .filter(([_, hours]) => hours > 0)
        .sort((a, b) => b[1] - a[1]);

    const labels = sortedMembers.map(([memberId]) => memberLabelById[memberId] || memberId);
    const data = sortedMembers.map(([_, hours]) => hours);
    const backgroundColor = sortedMembers.map(([memberId]) =>
        getMemberColor(memberId, memberLabelById[memberId])
    );

    return {
        labels,
        memberIds: sortedMembers.map(([memberId]) => memberId),
        datasets: [{
            data,
            backgroundColor,
            borderWidth: 0,
            hoverOffset: 10
        }]
    };
};

export const getTeamActivityChartOptions = (chartData, allTeamSessions, onPointClick) => {
    if (!chartData) return null;

    return {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: { padding: 0 },
        interaction: { mode: 'index', intersect: false },
        onClick: (event, elements) => {
            if (elements && elements.length > 0) {
                const element = elements[0];
                const dataIndex = element.index;
                const label = chartData.labels[dataIndex];
                const value = chartData.datasets[0].data[dataIndex];
                const dateStr = chartData.dateKeys?.[dataIndex];

                if (!value || !dateStr) return;

                const daySessions = allTeamSessions.filter(s => {
                    if (s.date !== dateStr) return false;
                    // Exclude test... logic again? Best if we filter beforehand or reuse filter function.
                    // Copying logic for now.
                    const taskName = (s.taskName || '').toLowerCase();
                    const description = (s.description || '').toLowerCase();
                    return !taskName.includes('test overnight') &&
                        !description.includes('test overnight') &&
                        !(taskName.includes('test') && taskName.includes('overnight')) &&
                        !(description.includes('test') && description.includes('overnight'));
                });

                const employeeHours = {};
                daySessions.forEach(session => {
                    const empName = session.employeeName || 'Unknown';
                    employeeHours[empName] = (employeeHours[empName] || 0) + (session.duration || 0);
                });

                const employeeColorMap = {};
                daySessions.forEach(session => {
                    const empName = session.employeeName || 'Unknown';
                    if (!employeeColorMap[empName]) {
                        employeeColorMap[empName] = getMemberColor(session.employeeId, empName);
                    }
                });

                onPointClick({
                    date: dateStr,
                    label,
                    totalHours: value,
                    sessions: daySessions,
                    employeeHours,
                    employeeColorMap
                });
            }
        },
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: 'rgba(255, 255, 255, 0.98)',
                titleColor: '#B4454E',
                bodyColor: '#475569',
                borderColor: '#E0DDD2',
                borderWidth: 1,
                padding: 12,
                cornerRadius: 12,
                displayColors: false,
                callbacks: { label: (context) => `${context.parsed.y}h` }
            },
            zoom: {
                pan: { enabled: true, mode: 'x', threshold: 5 },
                zoom: {
                    wheel: { enabled: true, speed: 0.1 },
                    pinch: { enabled: true },
                    mode: 'x'
                },
                limits: { x: { min: 'original', max: 'original', minRange: 7 } }
            }
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: { color: '#7B879D', maxRotation: 45, autoSkip: true, autoSkipPadding: 10 }
            },
            y: {
                beginAtZero: true,
                min: 0,
                suggestedMax: 40,
                grid: { color: 'rgba(224, 221, 210, 0.65)' },
                ticks: { color: '#7B879D', callback: (value) => value + 'h' }
            }
        }
    };
};
