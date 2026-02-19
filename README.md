# Time Pavilion - Team Management System

A comprehensive team management application for tracking time, tasks, schedules, and team communication.

## 🚀 Tech Stack

- **Frontend:** React.js with Tailwind CSS
- **Backend:** FastAPI (Python)
- **Database:** Firebase Firestore
- **Storage:** Firebase Storage
- **Real-time:** Firebase Real-time Sync

## 📁 Project Structure

```
/app/
├── backend/              # FastAPI server
│   ├── server.py        # Main application
│   └── scripts/         # Utility scripts
├── frontend/            # React application
│   ├── src/
│   │   ├── pages/      # Page components
│   │   ├── components/ # Reusable components
│   │   └── services/   # API services
│   └── public/
├── docs/                # Documentation
│   ├── fixes/          # Bug fix documentation
│   ├── deployment/     # Deployment guides
│   └── guides/         # Setup guides
└── tests/              # Test files
```

## 🏃 Quick Start

### Backend
```bash
cd /app/backend
python server.py
```

### Frontend
```bash
cd /app/frontend
yarn start
```

## 📖 Documentation

All documentation is organized in the `/docs` folder:
- **Bug Fixes:** `/docs/fixes/`
- **Deployment:** `/docs/deployment/`
- **Setup Guides:** `/docs/guides/`

## ✨ Features

- ⏱️ Time Tracking with multi-task support
- 📋 Task Management (Kanban board)
- 📅 Team Scheduling
- 💬 Team Chat
- 📊 Work Analytics
- 🌍 Multi-language Support
- 📱 Mobile Responsive

## 🔧 Development

- Backend runs on port 8001
- Frontend runs on port 3000
- API prefix: `/api`

See `/docs/` for detailed documentation.
