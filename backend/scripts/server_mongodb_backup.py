from fastapi import FastAPI, APIRouter, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, date, time


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Security
security = HTTPBearer()

# Helper functions for MongoDB serialization
def prepare_for_mongo(data: dict) -> dict:
    """Convert datetime/date/time objects to ISO strings before storing in MongoDB"""
    if isinstance(data.get('date'), date):
        data['date'] = data['date'].isoformat()
    if isinstance(data.get('time'), time):
        data['time'] = data['time'].strftime('%H:%M:%S')
    if isinstance(data.get('clockIn'), time):
        data['clockIn'] = data['clockIn'].strftime('%H:%M')
    if isinstance(data.get('clockOut'), time) and data['clockOut']:
        data['clockOut'] = data['clockOut'].strftime('%H:%M')
    if isinstance(data.get('startTime'), time):
        data['startTime'] = data['startTime'].strftime('%H:%M')
    if isinstance(data.get('endTime'), time):
        data['endTime'] = data['endTime'].strftime('%H:%M')
    return data

# ===== MODELS =====

# User Models
class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    role: str  # 'admin' or 'employee'
    pin: str  # 4-digit PIN
    avatar: str = "https://api.dicebear.com/7.x/avataaars/svg?seed=default"
    department: str = ""
    phone: str = ""
    status: str = "active"
    isActive: bool = True
    createdAt: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserCreate(BaseModel):
    name: str
    role: str
    pin: str
    department: str = ""
    phone: str = ""

class UserLogin(BaseModel):
    pin: str

class UserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    name: str
    role: str
    pin: str
    avatar: str
    department: str
    phone: str
    status: str
    isActive: bool

class PasswordChange(BaseModel):
    userId: str
    oldPin: str
    newPin: str

# Schedule Models
class Schedule(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    employeeId: str
    employeeName: str
    date: str  # ISO date string YYYY-MM-DD
    startTime: str  # HH:MM format
    endTime: str  # HH:MM format
    position: str = ""
    location: str = ""
    type: str = "office"  # 'office' or 'online'
    createdAt: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ScheduleCreate(BaseModel):
    employeeId: str
    employeeName: str
    date: str
    startTime: str
    endTime: str
    position: str = ""
    location: str = ""
    type: str = "office"

# Task Models
class Task(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    description: str = ""
    assignedTo: str
    assignedToName: str
    dueDate: str  # ISO date string
    priority: str = "medium"  # 'low', 'medium', 'high'
    status: str = "pending"  # 'pending', 'in-progress', 'completed'
    createdBy: str
    createdAt: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class TaskCreate(BaseModel):
    title: str
    description: str = ""
    assignedTo: str
    assignedToName: str
    dueDate: str
    priority: str = "medium"
    createdBy: str

class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    assignedTo: Optional[str] = None
    assignedToName: Optional[str] = None
    dueDate: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None

# Time Tracking Models
class WorkSession(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    employeeId: str
    employeeName: str
    taskId: Optional[str] = None
    taskTitle: str = "General Work"
    notes: str = ""
    clockIn: str  # HH:MM format
    clockOut: Optional[str] = None  # HH:MM format
    duration: float = 0.0  # hours
    date: str  # ISO date string
    summary: str = ""  # End of day summary
    additionalTasks: List[Dict[str, str]] = []  # List of {taskId, taskTitle}
    createdAt: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class WorkSessionCreate(BaseModel):
    employeeId: str
    employeeName: str
    taskId: Optional[str] = None
    taskTitle: str = "General Work"
    notes: str = ""
    clockIn: str
    date: str

class WorkSessionClockOut(BaseModel):
    clockOut: str
    duration: float

class WorkSessionDayEnd(BaseModel):
    summary: str
    additionalTasks: List[Dict[str, str]] = []

# Message/Chat Models
class ChatConversation(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str  # Conversation name
    type: str  # 'direct' or 'group'
    participants: List[str]  # List of user IDs
    createdBy: str
    createdAt: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ChatConversationCreate(BaseModel):
    name: str
    type: str
    participants: List[str]
    createdBy: str

class Message(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    conversationId: str
    senderId: str
    senderName: str
    senderAvatar: str
    message: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class MessageCreate(BaseModel):
    conversationId: str
    senderId: str
    senderName: str
    senderAvatar: str
    message: str

# Announcement Models
class Announcement(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    content: str
    author: str
    date: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    important: bool = False

class AnnouncementCreate(BaseModel):
    title: str
    content: str
    author: str
    important: bool = False

# StatusCheck Models (legacy)
class StatusCheck(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class StatusCheckCreate(BaseModel):
    client_name: str

# ===== ROUTES =====

@api_router.get("/")
async def root():
    return {"message": "Connectteam API v1.0"}

# ===== AUTH ROUTES =====

@api_router.post("/auth/register", response_model=UserResponse)
async def register_user(input: UserCreate):
    """Register a new user"""
    # Check if PIN already exists
    existing = await db.users.find_one({"pin": input.pin}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="User with this PIN already exists")
    
    # Create user
    user_dict = input.model_dump()
    user_dict['avatar'] = f"https://api.dicebear.com/7.x/avataaars/svg?seed={input.name.replace(' ', '')}"
    
    user = User(**user_dict)
    doc = user.model_dump()
    doc['createdAt'] = doc['createdAt'].isoformat()
    
    await db.users.insert_one(doc)
    
    return UserResponse(**user.model_dump())

@api_router.post("/auth/login", response_model=UserResponse)
async def login_user(input: UserLogin):
    """Login user with PIN"""
    user = await db.users.find_one({"pin": input.pin}, {"_id": 0})
    
    if not user:
        raise HTTPException(status_code=401, detail="Invalid PIN")
    
    return UserResponse(**user)

@api_router.post("/auth/change-pin")
async def change_pin(input: PasswordChange):
    """Change user PIN"""
    user = await db.users.find_one({"id": input.userId}, {"_id": 0})
    
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Verify old PIN
    if user['pin'] != input.oldPin:
        raise HTTPException(status_code=401, detail="Invalid old PIN")
    
    # Check if new PIN is already used
    existing = await db.users.find_one({"pin": input.newPin, "id": {"$ne": input.userId}}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="This PIN is already in use")
    
    # Update PIN
    await db.users.update_one(
        {"id": input.userId},
        {"$set": {"pin": input.newPin}}
    )
    
    return {"message": "PIN changed successfully"}

# ===== USER ROUTES =====

@api_router.get("/users", response_model=List[UserResponse])
async def get_users():
    """Get all users"""
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return users

@api_router.get("/users/{user_id}", response_model=UserResponse)
async def get_user(user_id: str):
    """Get user by ID"""
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

@api_router.patch("/users/{user_id}/status")
async def update_user_status(user_id: str, isActive: bool):
    """Update user active status"""
    result = await db.users.update_one(
        {"id": user_id},
        {"$set": {"isActive": isActive}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "Status updated"}

# ===== SCHEDULE ROUTES =====

@api_router.post("/schedules", response_model=Schedule)
async def create_schedule(input: ScheduleCreate):
    """Create a new schedule entry"""
    schedule = Schedule(**input.model_dump())
    doc = schedule.model_dump()
    doc['createdAt'] = doc['createdAt'].isoformat()
    
    await db.schedules.insert_one(doc)
    return schedule

@api_router.get("/schedules", response_model=List[Schedule])
async def get_schedules(employeeId: Optional[str] = None, date: Optional[str] = None):
    """Get schedules with optional filters"""
    query = {}
    if employeeId:
        query['employeeId'] = employeeId
    if date:
        query['date'] = date
    
    schedules = await db.schedules.find(query, {"_id": 0}).to_list(1000)
    return schedules

@api_router.delete("/schedules/{schedule_id}")
async def delete_schedule(schedule_id: str):
    """Delete a schedule entry"""
    result = await db.schedules.delete_one({"id": schedule_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Schedule not found")
    return {"message": "Schedule deleted"}

# ===== TASK ROUTES =====

@api_router.post("/tasks", response_model=Task)
async def create_task(input: TaskCreate):
    """Create a new task (admin only in frontend)"""
    task = Task(**input.model_dump())
    doc = task.model_dump()
    doc['createdAt'] = doc['createdAt'].isoformat()
    
    await db.tasks.insert_one(doc)
    return task

@api_router.get("/tasks", response_model=List[Task])
async def get_tasks(assignedTo: Optional[str] = None):
    """Get all tasks or filter by assignee"""
    query = {}
    if assignedTo:
        query['assignedTo'] = assignedTo
    
    tasks = await db.tasks.find(query, {"_id": 0}).to_list(1000)
    return tasks

@api_router.get("/tasks/{task_id}", response_model=Task)
async def get_task(task_id: str):
    """Get task by ID"""
    task = await db.tasks.find_one({"id": task_id}, {"_id": 0})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task

@api_router.patch("/tasks/{task_id}", response_model=Task)
async def update_task(task_id: str, input: TaskUpdate):
    """Update task fields"""
    update_data = {k: v for k, v in input.model_dump().items() if v is not None}
    
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields to update")
    
    result = await db.tasks.update_one(
        {"id": task_id},
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task = await db.tasks.find_one({"id": task_id}, {"_id": 0})
    return task

@api_router.delete("/tasks/{task_id}")
async def delete_task(task_id: str):
    """Delete a task"""
    result = await db.tasks.delete_one({"id": task_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"message": "Task deleted"}

# ===== TIME TRACKING ROUTES =====

@api_router.post("/work-sessions", response_model=WorkSession)
async def create_work_session(input: WorkSessionCreate):
    """Clock in - create a new work session"""
    session = WorkSession(**input.model_dump())
    doc = session.model_dump()
    doc['createdAt'] = doc['createdAt'].isoformat()
    
    await db.work_sessions.insert_one(doc)
    return session

@api_router.get("/work-sessions", response_model=List[WorkSession])
async def get_work_sessions(employeeId: Optional[str] = None, date: Optional[str] = None):
    """Get work sessions with optional filters"""
    query = {}
    if employeeId:
        query['employeeId'] = employeeId
    if date:
        query['date'] = date
    
    sessions = await db.work_sessions.find(query, {"_id": 0}).to_list(1000)
    return sessions

@api_router.patch("/work-sessions/{session_id}/clock-out", response_model=WorkSession)
async def clock_out(session_id: str, input: WorkSessionClockOut):
    """Clock out - update work session with end time"""
    result = await db.work_sessions.update_one(
        {"id": session_id},
        {"$set": {
            "clockOut": input.clockOut,
            "duration": input.duration
        }}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Work session not found")
    
    session = await db.work_sessions.find_one({"id": session_id}, {"_id": 0})
    return session

@api_router.patch("/work-sessions/{session_id}/day-end", response_model=WorkSession)
async def update_day_end_summary(session_id: str, input: WorkSessionDayEnd):
    """Update end of day summary and additional tasks"""
    result = await db.work_sessions.update_one(
        {"id": session_id},
        {"$set": {
            "summary": input.summary,
            "additionalTasks": input.additionalTasks
        }}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Work session not found")
    
    session = await db.work_sessions.find_one({"id": session_id}, {"_id": 0})
    return session

@api_router.get("/work-sessions/stats/{employee_id}")
async def get_work_stats(employee_id: str):
    """Get weekly and monthly hour statistics"""
    from datetime import timedelta
    
    today = datetime.now(timezone.utc)
    week_ago = today - timedelta(days=7)
    month_ago = today - timedelta(days=30)
    
    # Get all sessions for this employee
    sessions = await db.work_sessions.find(
        {"employeeId": employee_id},
        {"_id": 0}
    ).to_list(1000)
    
    weekly_hours = sum(s.get('duration', 0) for s in sessions 
                       if 'createdAt' in s and datetime.fromisoformat(s['createdAt']) >= week_ago)
    monthly_hours = sum(s.get('duration', 0) for s in sessions 
                        if 'createdAt' in s and datetime.fromisoformat(s['createdAt']) >= month_ago)
    
    return {
        "weeklyHours": round(weekly_hours, 2),
        "monthlyHours": round(monthly_hours, 2)
    }

# ===== CHAT ROUTES =====

@api_router.post("/conversations", response_model=ChatConversation)
async def create_conversation(input: ChatConversationCreate):
    """Create a new chat conversation"""
    conversation = ChatConversation(**input.model_dump())
    doc = conversation.model_dump()
    doc['createdAt'] = doc['createdAt'].isoformat()
    
    await db.conversations.insert_one(doc)
    return conversation

@api_router.get("/conversations", response_model=List[ChatConversation])
async def get_conversations(userId: Optional[str] = None):
    """Get all conversations or filter by user participation"""
    query = {}
    if userId:
        query['participants'] = userId
    
    conversations = await db.conversations.find(query, {"_id": 0}).to_list(1000)
    return conversations

@api_router.get("/conversations/{conversation_id}", response_model=ChatConversation)
async def get_conversation(conversation_id: str):
    """Get conversation by ID"""
    conversation = await db.conversations.find_one({"id": conversation_id}, {"_id": 0})
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conversation

@api_router.post("/messages", response_model=Message)
async def create_message(input: MessageCreate):
    """Send a new message in a conversation"""
    message = Message(**input.model_dump())
    doc = message.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    
    await db.messages.insert_one(doc)
    return message

@api_router.get("/messages")
async def get_messages(conversationId: str):
    """Get all messages in a conversation"""
    messages = await db.messages.find(
        {"conversationId": conversationId},
        {"_id": 0}
    ).sort("timestamp", 1).to_list(1000)
    return messages

# ===== ANNOUNCEMENT ROUTES =====

@api_router.post("/announcements", response_model=Announcement)
async def create_announcement(input: AnnouncementCreate):
    """Create a new announcement (admin only in frontend)"""
    announcement = Announcement(**input.model_dump())
    doc = announcement.model_dump()
    doc['date'] = doc['date'].isoformat()
    
    await db.announcements.insert_one(doc)
    return announcement

@api_router.get("/announcements", response_model=List[Announcement])
async def get_announcements():
    """Get all announcements"""
    announcements = await db.announcements.find({}, {"_id": 0}).sort("date", -1).to_list(1000)
    return announcements

@api_router.delete("/announcements/{announcement_id}")
async def delete_announcement(announcement_id: str):
    """Delete an announcement"""
    result = await db.announcements.delete_one({"id": announcement_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Announcement not found")
    return {"message": "Announcement deleted"}

# ===== LEGACY STATUS CHECK ROUTES =====

@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(input: StatusCheckCreate):
    status_dict = input.model_dump()
    status_obj = StatusCheck(**status_dict)
    
    doc = status_obj.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    
    await db.status_checks.insert_one(doc)
    return status_obj

@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks():
    status_checks = await db.status_checks.find({}, {"_id": 0}).to_list(1000)
    
    for check in status_checks:
        if isinstance(check['timestamp'], str):
            check['timestamp'] = datetime.fromisoformat(check['timestamp'])
    
    return status_checks

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()