# Connecteam Clone - API Contracts & Integration Plan

## Overview
This document outlines the API contracts and integration plan for converting the frontend-only Connecteam clone into a full-stack application.

## Current State
- **Frontend**: Fully functional with mock data in `/frontend/src/mock/mockData.js`
- **Authentication**: 4-digit PIN-based login (1111=admin, 2222=user)
- **Features**: Dashboard, Schedule, Time Tracking, Tasks, Messages, Team

## API Contracts

### 1. Authentication APIs

#### POST /api/auth/login
**Request:**
```json
{
  "pin": "1111"
}
```
**Response:**
```json
{
  "success": true,
  "user": {
    "id": "admin-1",
    "name": "Admin User",
    "role": "admin",
    "email": "admin@company.com",
    "avatar": "url",
    "department": "Management"
  },
  "token": "jwt_token"
}
```

#### POST /api/auth/logout
**Request:** Bearer token in header
**Response:** `{ "success": true }`

### 2. Employee APIs

#### GET /api/employees
**Response:**
```json
[
  {
    "id": "emp-1",
    "name": "John Smith",
    "role": "employee",
    "email": "john@company.com",
    "avatar": "url",
    "department": "Operations",
    "phone": "+1 234-567-8901",
    "status": "active"
  }
]
```

#### GET /api/employees/:id
**Response:** Single employee object

### 3. Schedule APIs

#### GET /api/schedules?date=YYYY-MM-DD
**Response:**
```json
[
  {
    "id": "sched-1",
    "employeeId": "emp-1",
    "employeeName": "John Smith",
    "date": "2025-10-18",
    "startTime": "09:00",
    "endTime": "17:00",
    "position": "Floor Manager",
    "location": "Main Store"
  }
]
```

#### POST /api/schedules
**Request:**
```json
{
  "employeeId": "emp-1",
  "date": "2025-10-18",
  "startTime": "09:00",
  "endTime": "17:00",
  "position": "Floor Manager",
  "location": "Main Store"
}
```

#### DELETE /api/schedules/:id
**Response:** `{ "success": true }`

### 4. Time Tracking APIs

#### GET /api/time-entries
**Response:**
```json
[
  {
    "id": "time-1",
    "employeeId": "emp-1",
    "employeeName": "John Smith",
    "date": "2025-10-18",
    "clockIn": "09:05",
    "clockOut": "17:10",
    "totalHours": 8.08,
    "status": "completed"
  }
]
```

#### POST /api/time-entries/clock-in
**Request:**
```json
{
  "employeeId": "emp-1"
}
```

#### POST /api/time-entries/clock-out
**Request:**
```json
{
  "employeeId": "emp-1"
}
```

### 5. Task APIs

#### GET /api/tasks
**Response:**
```json
[
  {
    "id": "task-1",
    "title": "Complete inventory check",
    "description": "Review and update inventory levels",
    "assignedTo": "emp-1",
    "assignedToName": "John Smith",
    "dueDate": "2025-10-19",
    "priority": "high",
    "status": "in-progress",
    "createdBy": "Admin User",
    "createdAt": "2025-10-18T10:00:00Z"
  }
]
```

#### POST /api/tasks
**Request:**
```json
{
  "title": "Task title",
  "description": "Task description",
  "assignedTo": "emp-1",
  "dueDate": "2025-10-19",
  "priority": "high"
}
```

#### PUT /api/tasks/:id
**Request:**
```json
{
  "status": "completed"
}
```

### 6. Message APIs

#### GET /api/messages
**Response:**
```json
[
  {
    "id": "msg-1",
    "senderId": "admin-1",
    "senderName": "Admin User",
    "senderAvatar": "url",
    "message": "Team meeting at 2 PM",
    "timestamp": "2025-10-18T10:00:00Z",
    "type": "announcement"
  }
]
```

#### POST /api/messages
**Request:**
```json
{
  "message": "Hello team",
  "type": "message"
}
```

#### GET /api/announcements
**Response:**
```json
[
  {
    "id": "ann-1",
    "title": "New Company Policy",
    "content": "Please review the updated handbook",
    "author": "Admin User",
    "date": "2025-10-17",
    "important": true
  }
]
```

## MongoDB Collections

### users
```javascript
{
  _id: ObjectId,
  pin: String (hashed),
  name: String,
  role: String,
  email: String,
  avatar: String,
  department: String,
  phone: String,
  status: String,
  createdAt: Date
}
```

### schedules
```javascript
{
  _id: ObjectId,
  employeeId: String,
  employeeName: String,
  date: Date,
  startTime: String,
  endTime: String,
  position: String,
  location: String,
  createdAt: Date
}
```

### timeEntries
```javascript
{
  _id: ObjectId,
  employeeId: String,
  employeeName: String,
  date: Date,
  clockIn: String,
  clockOut: String,
  totalHours: Number,
  status: String,
  createdAt: Date
}
```

### tasks
```javascript
{
  _id: ObjectId,
  title: String,
  description: String,
  assignedTo: String,
  assignedToName: String,
  dueDate: Date,
  priority: String,
  status: String,
  createdBy: String,
  createdAt: Date,
  updatedAt: Date
}
```

### messages
```javascript
{
  _id: ObjectId,
  senderId: String,
  senderName: String,
  senderAvatar: String,
  message: String,
  timestamp: Date,
  type: String
}
```

### announcements
```javascript
{
  _id: ObjectId,
  title: String,
  content: String,
  author: String,
  date: Date,
  important: Boolean,
  createdAt: Date
}
```

## Frontend Integration Plan

### Files to Update

1. **Remove mock data imports** from all pages:
   - `/pages/Dashboard.jsx`
   - `/pages/Schedule.jsx`
   - `/pages/TimeTracking.jsx`
   - `/pages/Tasks.jsx`
   - `/pages/Messages.jsx`
   - `/pages/Team.jsx`

2. **Create API service layer**:
   - `/services/api.js` - Axios instance with auth headers
   - `/services/authService.js`
   - `/services/employeeService.js`
   - `/services/scheduleService.js`
   - `/services/timeService.js`
   - `/services/taskService.js`
   - `/services/messageService.js`

3. **Update AuthContext**:
   - Replace mock login with API call
   - Store JWT token in localStorage
   - Add token refresh logic

4. **Add React Query or SWR** for data fetching:
   - Real-time updates
   - Automatic refetching
   - Optimistic updates

## Backend Implementation Steps

1. **Setup Authentication**:
   - Implement PIN hashing (bcrypt)
   - JWT token generation
   - Auth middleware

2. **Create MongoDB Models**:
   - User model
   - Schedule model
   - TimeEntry model
   - Task model
   - Message model
   - Announcement model

3. **Implement API Routes**:
   - Auth routes
   - Employee routes (admin only)
   - Schedule routes
   - Time tracking routes
   - Task routes
   - Message routes

4. **Add Authorization Middleware**:
   - Role-based access control
   - Employee can only access their own data
   - Admin can access all data

5. **Data Validation**:
   - Pydantic models for request validation
   - Input sanitization

## Testing Checklist

- [ ] Login with admin PIN
- [ ] Login with employee PIN
- [ ] Create schedule (admin)
- [ ] View schedule (employee)
- [ ] Clock in/out
- [ ] Create task (admin)
- [ ] Update task status (employee)
- [ ] Send message
- [ ] View announcements
- [ ] View team directory (admin only)
- [ ] Role-based access control

## Notes

- All data is currently mocked in `/frontend/src/mock/mockData.js`
- PIN codes: 1111 (admin), 2222 (employee)
- Frontend uses localStorage for session persistence
- Backend will need to seed initial users with PINs
