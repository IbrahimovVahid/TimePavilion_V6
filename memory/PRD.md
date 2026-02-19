# TimePavilion V6 - PRD

## Original Problem Statement
User requested to clone their GitHub repo (https://github.com/IbrahimovVahid/TimePavilion_V6.git) and run the existing TimePavilion_V6 app in Emergent preview mode.

## Architecture
- **Frontend**: React.js with Tailwind CSS, shadcn/ui components, craco build system
- **Backend**: FastAPI (Python)
- **Database**: Firebase Firestore (NOT MongoDB)
- **Storage**: Firebase Storage
- **Real-time**: Firebase Realtime Database
- **Auth**: PIN-based authentication via Firebase

## User Personas
- **Admin (Vahid Ibrahimov)**: Full access to all features, team management
- **Employees (Arif, Aydin, Farid, Nigar, Rahman)**: Time tracking, tasks, schedules

## Core Features
- PIN-based login
- Dashboard with team overview stats
- Time Tracking with clock-in/out, breaks, GPS location trails
- Task Management (Kanban-style with workstreams)
- Team Scheduling
- Team Chat/Messaging
- City Editor, Asset Library, Scenario Editor
- Multi-language support (EN, AZ, RU)
- Dark mode support
- Offline detection
- Audit trail system

## What's Been Implemented (Feb 19, 2026)
- [x] Cloned repo to /app
- [x] Created missing `src/lib/utils.js` (shadcn/ui utility)
- [x] Configured backend `.env` with Firebase Admin SDK credentials
- [x] Configured frontend `.env` with Firebase client config + backend URL
- [x] All dependencies installed (pip + yarn)
- [x] Backend running (FastAPI on port 8001, Firebase connected)
- [x] Frontend running (React on port 3000, compiled successfully)
- [x] All 7 users loaded from Firebase
- [x] Login, Dashboard, Navigation all working
- [x] Testing: 100% backend + 100% frontend pass rate

## Prioritized Backlog
- P0: App is running - no blocking issues
- P1: Any improvements user wants to make
- P2: Future feature enhancements

## Next Tasks
- Awaiting user's next instructions for improvements/changes
