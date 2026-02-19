from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse
import requests
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict, Any
import firebase_admin
from firebase_admin import credentials, firestore, storage, db as rtdb
from datetime import datetime, timezone, timedelta
import uuid
import time
import traceback
import json
import mimetypes

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Initialize Firebase
if not firebase_admin._apps:
    # Try to load credentials from environment variables first (for secure deployment)
    firebase_private_key = os.environ.get('FIREBASE_PRIVATE_KEY')
    
    if firebase_private_key:
        # Use credentials from environment variables (secure deployment)
        cred_dict = {
            "type": os.environ.get('FIREBASE_TYPE', 'service_account'),
            "project_id": os.environ.get('FIREBASE_PROJECT_ID'),
            "private_key_id": os.environ.get('FIREBASE_PRIVATE_KEY_ID'),
            "private_key": firebase_private_key.replace('\\n', '\n'),  # Handle escaped newlines
            "client_email": os.environ.get('FIREBASE_CLIENT_EMAIL'),
            "client_id": os.environ.get('FIREBASE_CLIENT_ID'),
            "auth_uri": os.environ.get('FIREBASE_AUTH_URI', 'https://accounts.google.com/o/oauth2/auth'),
            "token_uri": os.environ.get('FIREBASE_TOKEN_URI', 'https://oauth2.googleapis.com/token'),
            "auth_provider_x509_cert_url": os.environ.get('FIREBASE_AUTH_PROVIDER_CERT_URL', 'https://www.googleapis.com/oauth2/v1/certs'),
            "client_x509_cert_url": os.environ.get('FIREBASE_CLIENT_CERT_URL'),
            "universe_domain": "googleapis.com"
        }
        cred = credentials.Certificate(cred_dict)
        print("✅ Firebase initialized with environment variables (secure mode)")
    else:
        # Fallback to JSON file (for local development)
        creds_path = os.environ.get('GOOGLE_APPLICATION_CREDENTIALS', 'firebase-key.json')
        if not os.path.isabs(creds_path):
            creds_path = os.path.join(ROOT_DIR, creds_path)
        cred = credentials.Certificate(creds_path)
        print("⚠️ Firebase initialized with JSON file (development mode)")
    
    project_id = os.environ.get('FIREBASE_PROJECT_ID')
    database_url = os.environ.get('FIREBASE_DATABASE_URL', f'https://{project_id}-default-rtdb.europe-west1.firebasedatabase.app')
    firebase_admin.initialize_app(cred, {
        'storageBucket': f'{project_id}.firebasestorage.app',
        'databaseURL': database_url
    })

db = firestore.client()
bucket = storage.bucket()
realtime_db = rtdb.reference()  # Realtime Database reference

# ===== AUDIT TRAIL SYSTEM =====
# Logs all important API actions to Firebase for debugging and accountability

def log_audit(
    action: str,
    user_id: str = None,
    target_type: str = None,
    target_id: str = None,
    old_data: dict = None,
    new_data: dict = None,
    metadata: dict = None,
    status: str = "success",
    error: str = None
):
    """
    Log an action to the audit trail collection in Firebase.
    
    Args:
        action: Type of action (e.g., "SAVE_WORK_STATE", "DELETE_SESSION", "CLOCK_OUT")
        user_id: ID of the user performing or affected by the action
        target_type: Type of resource (e.g., "work_session", "active_work_state")
        target_id: ID of the target resource
        old_data: Previous state of the data (for updates/deletes)
        new_data: New state of the data (for creates/updates)
        metadata: Additional context (IP, user agent, etc.)
        status: "success", "failed", or "warning"
        error: Error message if action failed
    """
    try:
        audit_entry = {
            "id": str(uuid.uuid4()),
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "action": action,
            "userId": user_id,
            "targetType": target_type,
            "targetId": target_id,
            "status": status,
            "error": error,
            "metadata": metadata or {}
        }
        
        # Only include data if provided (to avoid bloating the audit log)
        if old_data is not None:
            # Truncate large data to prevent storage issues
            audit_entry["oldData"] = _truncate_data(old_data)
        if new_data is not None:
            audit_entry["newData"] = _truncate_data(new_data)
        
        # Save to Firebase audit_logs collection
        db.collection('audit_logs').document(audit_entry["id"]).set(audit_entry)
        
        # Also log to console for immediate visibility
        log_msg = f"📝 AUDIT: {action} | User: {user_id} | Target: {target_type}/{target_id} | Status: {status}"
        if error:
            log_msg += f" | Error: {error}"
        logging.info(log_msg)
        
    except Exception as e:
        # Don't let audit logging break the main functionality
        logging.error(f"❌ Failed to write audit log: {e}")

def _truncate_data(data: dict, max_size: int = 5000) -> dict:
    """Truncate large data to prevent storage issues."""
    try:
        json_str = json.dumps(data, default=str)
        if len(json_str) > max_size:
            return {
                "_truncated": True,
                "_originalSize": len(json_str),
                "summary": json_str[:max_size] + "..."
            }
        return data
    except:
        return {"_error": "Could not serialize data"}

# Create the main app
app = FastAPI()

# Add custom validation error handler for better debugging
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Log detailed validation errors for debugging 422 errors"""
    logging.error(f"❌ VALIDATION ERROR for {request.method} {request.url.path}")
    logging.error(f"   Request body: {await request.body()}")
    for error in exc.errors():
        logging.error(f"   Field: {error.get('loc')}, Error: {error.get('msg')}, Type: {error.get('type')}")
    return JSONResponse(
        status_code=422,
        content={"detail": exc.errors(), "body": str(await request.body())}
    )

# Create API router
api_router = APIRouter(prefix="/api")

# Health check endpoint (for offline detection)
@api_router.get("/health")
async def health_check():
    """
    Simple health check endpoint for offline detection
    Returns 200 OK if backend is reachable
    """
    return {"status": "ok", "message": "Backend is reachable"}

# ===== AUDIT TRAIL ENDPOINTS =====

@api_router.get("/audit-logs")
async def get_audit_logs(
    user_id: str = None,
    action: str = None,
    target_type: str = None,
    hours_back: int = 24,
    limit: int = 100
):
    """
    Get audit logs with optional filters.
    Use this to investigate what happened to a user's data.
    
    Examples:
    - /api/audit-logs?user_id=user-rahman&hours_back=24
    - /api/audit-logs?action=SAVE_WORK_STATE&limit=50
    - /api/audit-logs?target_type=active_work_state
    """
    try:
        # Calculate cutoff time
        cutoff = datetime.now(timezone.utc) - timedelta(hours=hours_back)
        cutoff_str = cutoff.isoformat()
        
        # Build query
        query = db.collection('audit_logs').where('timestamp', '>=', cutoff_str)
        
        # Apply additional filters if provided
        if user_id:
            query = query.where('userId', '==', user_id)
        if action:
            query = query.where('action', '==', action)
        if target_type:
            query = query.where('targetType', '==', target_type)
        
        # Order by timestamp descending and limit
        query = query.order_by('timestamp', direction=firestore.Query.DESCENDING).limit(limit)
        
        # Execute query
        docs = query.stream()
        logs = []
        for doc in docs:
            log_data = doc.to_dict()
            log_data['_id'] = doc.id
            logs.append(log_data)
        
        return {
            "count": len(logs),
            "filters": {
                "user_id": user_id,
                "action": action,
                "target_type": target_type,
                "hours_back": hours_back
            },
            "logs": logs
        }
    except Exception as e:
        logging.error(f"Error fetching audit logs: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/audit-logs/user/{user_id}/timeline")
async def get_user_audit_timeline(user_id: str, hours_back: int = 48):
    """
    Get a timeline of all actions for a specific user.
    Great for debugging what happened to a user's work session.
    """
    try:
        cutoff = datetime.now(timezone.utc) - timedelta(hours=hours_back)
        cutoff_str = cutoff.isoformat()
        
        query = db.collection('audit_logs')\
            .where('userId', '==', user_id)\
            .where('timestamp', '>=', cutoff_str)\
            .order_by('timestamp', direction=firestore.Query.DESCENDING)\
            .limit(200)
        
        docs = query.stream()
        
        timeline = []
        for doc in docs:
            log_data = doc.to_dict()
            timeline.append({
                "timestamp": log_data.get("timestamp"),
                "action": log_data.get("action"),
                "status": log_data.get("status"),
                "targetType": log_data.get("targetType"),
                "targetId": log_data.get("targetId"),
                "error": log_data.get("error"),
                "metadata": log_data.get("metadata", {})
            })
        
        return {
            "userId": user_id,
            "hoursBack": hours_back,
            "count": len(timeline),
            "timeline": timeline
        }
    except Exception as e:
        logging.error(f"Error fetching user timeline: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/audit-logs/actions")
async def get_available_actions():
    """List all unique action types in the audit log."""
    return {
        "actions": [
            "START_WORK",
            "TAKE_BREAK",
            "RESUME_WORK",
            "END_DAY",
            "SAVE_WORK_STATE",
            "CLEAR_WORK_STATE",
            "CREATE_SESSION",
            "UPDATE_SESSION",
            "DELETE_SESSION",
            "AUTO_SAVE",
            "CLOCK_IN",
            "CLOCK_OUT"
        ]
    }

# ===== FRONTEND LOGS ENDPOINT =====
@api_router.post("/frontend-logs")
async def receive_frontend_logs(data: dict):
    """
    Receive logs from frontend for debugging.
    These capture client-side events like timer updates, state changes, etc.
    """
    try:
        logs = data.get('logs', [])
        
        for log in logs:
            # Save each log to Firebase frontend_logs collection
            log_id = str(uuid.uuid4())
            log_entry = {
                "id": log_id,
                "source": "frontend",
                "receivedAt": datetime.now(timezone.utc).isoformat(),
                "timestamp": log.get("timestamp"),
                "event": log.get("event"),
                "userId": log.get("userId"),
                "data": log.get("data", {}),
                "userAgent": log.get("userAgent"),
                "url": log.get("url")
            }
            
            db.collection('frontend_logs').document(log_id).set(log_entry)
            
            # Also log important events to console
            event = log.get("event", "UNKNOWN")
            user_id = log.get("userId", "unknown")
            logging.info(f"📱 FRONTEND: {event} | User: {user_id} | Data: {log.get('data', {})}")
        
        return {"success": True, "count": len(logs)}
    except Exception as e:
        logging.error(f"Error saving frontend logs: {e}")
        return {"success": False, "error": str(e)}

@api_router.get("/frontend-logs")
async def get_frontend_logs(
    user_id: str = None,
    event: str = None,
    hours_back: int = 24,
    limit: int = 200
):
    """
    Get frontend logs for debugging.
    Shows what was happening in the user's browser.
    """
    try:
        cutoff = datetime.now(timezone.utc) - timedelta(hours=hours_back)
        cutoff_str = cutoff.isoformat()
        
        query = db.collection('frontend_logs').where('timestamp', '>=', cutoff_str)
        
        if user_id:
            query = query.where('userId', '==', user_id)
        if event:
            query = query.where('event', '==', event)
        
        query = query.order_by('timestamp', direction=firestore.Query.DESCENDING).limit(limit)
        
        docs = query.stream()
        logs = []
        for doc in docs:
            log_data = doc.to_dict()
            logs.append(log_data)
        
        return {
            "count": len(logs),
            "filters": {"user_id": user_id, "event": event, "hours_back": hours_back},
            "logs": logs
        }
    except Exception as e:
        logging.error(f"Error fetching frontend logs: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ===== MODELS =====

# User Models
class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    name: str
    role: str
    pin: str
    avatar: str = "https://api.dicebear.com/7.x/avataaars/svg?seed=default"
    department: str = ""
    email: str = ""
    phone: str = ""
    status: str = "active"
    isActive: bool = True
    redFlag: Optional[bool] = False
    redFlagNote: Optional[str] = ""
    redFlagRaisedAt: Optional[str] = None
    createdAt: str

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
    email: str = ""
    phone: str
    status: str
    isActive: bool
    isOnline: Optional[bool] = False
    displayOrder: Optional[int] = 999
    redFlag: Optional[bool] = False
    redFlagNote: Optional[str] = ""
    redFlagRaisedAt: Optional[str] = None

class PinChange(BaseModel):
    userId: str
    oldPin: str
    newPin: str

# Schedule Models
class Schedule(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    employeeId: str
    employeeName: str
    date: str
    startTime: str
    endTime: str
    position: str = ""
    location: str = ""
    type: str = "office"
    createdAt: str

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
    
    id: str
    title: str
    description: str = ""
    assignedTo: Optional[str] = None
    assignedToName: Optional[str] = None
    dueDate: Optional[str] = None
    status: str = "pending"
    createdBy: Optional[str] = None
    createdAt: Optional[str] = None
    streamId: Optional[Any] = None  # NEW: Support workstreams
    week: Optional[str] = None      # NEW: Support week targeting
    weeks: List[str] = []           # NEW: Support multiple weeks
    link: str = ""
    comments: List[Dict[str, str]] = []
    attachments: List[Dict[str, str]] = []
    hasBeenWorkedOn: bool = False
    subtasks: List[Dict[str, Any]] = []

class TaskStatus(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    label: str
    color: str
    order: int
    isDefault: bool = False

class TaskStatusCreate(BaseModel):
    label: str
    color: str

class TaskCreate(BaseModel):
    title: str
    description: str = ""
    assignedTo: str
    assignedToName: str
    dueDate: Optional[str] = None  # 🚨 FIXED: Made optional
    createdBy: str
    createdAt: Optional[str] = None  # 🚨 NEW: Support createdAt on task creation
    link: str = ""

class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    assignedTo: Optional[str] = None
    assignedToName: Optional[str] = None
    dueDate: Optional[str] = None
    status: Optional[str] = None
    link: Optional[str] = None
    subtasks: Optional[List[Dict[str, Any]]] = None

# WorkStream Models
class WorkStream(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    title: str
    phase: str = "Phase A"
    order: int = 0
    createdAt: Optional[str] = None
    updatedAt: Optional[str] = None

class WorkStreamCreate(BaseModel):
    title: str
    phase: str = "Phase A"

class WorkStreamUpdate(BaseModel):
    title: Optional[str] = None
    phase: Optional[str] = None
    order: Optional[int] = None
    description: Optional[str] = None
    assignedTo: Optional[str] = None
    assignedToName: Optional[str] = None
    dueDate: Optional[str] = None
    status: Optional[str] = None
    link: Optional[str] = None
    attachments: Optional[List[Dict[str, str]]] = None

# Work Session Models
class WorkSession(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    employeeId: str
    employeeName: str
    taskId: Optional[str] = None
    taskTitle: str = "General Work"
    notes: str = ""
    clockIn: str  # Legacy HH:MM format for backward compatibility
    clockOut: Optional[str] = None
    clockOutDate: Optional[str] = None  # Date of clock out for overnight sessions
    clockInFull: Optional[str] = None  # 🌍 NEW: Full ISO datetime with timezone (e.g., "2025-01-09T11:54:00+01:00")
    clockOutFull: Optional[str] = None  # 🌍 NEW: Full ISO datetime with timezone
    timezone: Optional[str] = None  # 🌍 NEW: IANA timezone name (e.g., "Europe/Berlin", "Asia/Dubai")
    timezoneOffset: Optional[int] = None  # 🌍 NEW: UTC offset in minutes (e.g., 60 for UTC+1, -300 for UTC-5)
    timezoneDisplay: Optional[str] = None  # 🌍 NEW: Human-readable timezone (e.g., "Germany (UTC+1)")
    duration: float = 0.0
    durationSeconds: Optional[int] = None
    date: str  # Date of clock in
    summary: str = ""
    additionalTasks: List[Dict[str, Any]] = []  # Allow any values (str, array, etc)
    # Some legacy sessions store file URLs as strings, newer ones store file objects.
    files: List[Any] = []
    fileErrorDismissed: Optional[bool] = None  # 🚫 NEW: Vahid can dismiss file requirement errors
    dismissedBy: Optional[str] = None  # Who dismissed the error
    dismissedAt: Optional[str] = None  # When error was dismissed
    locationTrail: List[Dict[str, Any]] = []  # GPS tracking trail
    timeIntervals: List[Dict[str, Any]] = []  # Work/pause laps with locations
    isAutoSaved: Optional[bool] = False  # Flag for auto-saved sessions
    createdAt: str

class WorkSessionCreate(BaseModel):
    employeeId: str
    employeeName: str
    taskId: Optional[str] = None
    taskTitle: str = "General Work"
    notes: str = ""
    clockIn: str  # Legacy HH:MM format
    clockInFull: Optional[str] = None  # 🌍 NEW: Full ISO datetime with timezone
    timezone: Optional[str] = None  # 🌍 NEW: IANA timezone name
    timezoneOffset: Optional[int] = None  # 🌍 NEW: UTC offset in minutes
    timezoneDisplay: Optional[str] = None  # 🌍 NEW: Human-readable timezone
    date: str
    locationTrail: Optional[List[Dict[str, Any]]] = []
    timeIntervals: Optional[List[Dict[str, Any]]] = []

class WorkSessionClockOut(BaseModel):
    clockOut: str  # Legacy HH:MM format
    clockOutDate: Optional[str] = None  # Date of clock out for overnight sessions
    clockOutFull: Optional[str] = None  # 🌍 NEW: Full ISO datetime with timezone
    duration: float
    locationTrail: Optional[List[Dict[str, Any]]] = []
    timeIntervals: Optional[List[Dict[str, Any]]] = []

class WorkSessionDayEnd(BaseModel):
    summary: str
    additionalTasks: List[Dict[str, Any]] = []  # Now stores general work files (allow any values)
    fileUrl: Optional[str] = None  # Keep for backward compatibility
    fileName: Optional[str] = None  # Keep for backward compatibility
    locationTrail: Optional[List[Dict[str, Any]]] = []
    timeIntervals: Optional[List[Dict[str, Any]]] = []
    isAutoSaved: bool = False  # Flag for auto-saved sessions (required field)

class WorkSessionUpdate(BaseModel):
    summary: Optional[str] = None
    additionalTasks: Optional[List[Dict[str, Any]]] = None
    files: Optional[List[Any]] = None
    date: Optional[str] = None
    clockIn: Optional[str] = None
    clockOut: Optional[str] = None
    clockOutDate: Optional[str] = None  # Date of clock out for overnight sessions
    clockInFull: Optional[str] = None  # 🌍 NEW: Full ISO datetime with timezone
    clockOutFull: Optional[str] = None  # 🌍 NEW: Full ISO datetime with timezone
    timezone: Optional[str] = None  # 🌍 NEW: IANA timezone name
    timezoneOffset: Optional[int] = None  # 🌍 NEW: UTC offset in minutes
    timezoneDisplay: Optional[str] = None  # 🌍 NEW: Human-readable timezone
    duration: Optional[float] = None
    durationSeconds: Optional[int] = None
    fileErrorDismissed: Optional[bool] = None  # 🚫 NEW: Vahid can dismiss file requirement errors
    dismissedBy: Optional[str] = None  # Who dismissed the error
    dismissedAt: Optional[str] = None  # When error was dismissed
    editedBy: Optional[str] = None  # Track who made the edit
    originalSessionId: Optional[str] = None  # Reference to original

# Message Models
class Message(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    conversationId: str
    senderId: str
    senderName: str
    content: str
    timestamp: str
    read: bool = False
    readBy: List[str] = []
    mentions: List[str] = []  # User IDs mentioned with @
    type: str = "text"  # "text", "system"

class MessageCreate(BaseModel):
    conversationId: str
    senderId: str
    senderName: str
    content: str
    mentions: List[str] = []
    fileUrl: Optional[str] = None
    fileName: Optional[str] = None

class Conversation(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    name: Optional[str] = None  # For group chats
    type: str  # "direct" or "group"
    participants: List[str]  # User IDs
    participantNames: Dict[str, str]  # {userId: userName}
    lastMessage: str = ""
    lastMessageTime: str
    unreadCount: Dict[str, int] = {}  # {userId: count}
    createdAt: str
    createdBy: str

class ConversationCreate(BaseModel):
    name: Optional[str] = None
    type: str  # "direct" or "group"
    participants: List[str]
    participantNames: Dict[str, str]
    createdBy: str


class FileUpload(BaseModel):
    fileUrl: str
    fileName: str
    uploadedBy: str

# Announcement Models
class Announcement(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    title: str
    content: str
    author: str
    date: str
    important: bool = False

class AnnouncementCreate(BaseModel):
    title: str
    content: str
    author: str
    important: bool = False

# ===== AUTH ROUTES =====

@api_router.post("/auth/login", response_model=UserResponse)
async def login_user(input: UserLogin):
    """Login user with PIN"""
    users_ref = db.collection('users')
    query = users_ref.where('pin', '==', input.pin).limit(1)
    docs = query.stream()
    
    user_doc = None
    for doc in docs:
        user_doc = doc.to_dict()
        break
    
    if not user_doc:
        raise HTTPException(status_code=401, detail="Invalid PIN")
    
    return UserResponse(**user_doc)

@api_router.post("/auth/change-pin")
async def change_pin(input: PinChange):
    """Change user PIN"""
    user_ref = db.collection('users').document(input.userId)
    user_doc = user_ref.get()
    
    if not user_doc.exists:
        raise HTTPException(status_code=404, detail="User not found")
    
    user_data = user_doc.to_dict()
    
    if user_data['pin'] != input.oldPin:
        raise HTTPException(status_code=401, detail="Invalid old PIN")
    
    # Check if new PIN is already used
    users_ref = db.collection('users')
    query = users_ref.where('pin', '==', input.newPin).limit(1)
    docs = query.stream()
    
    for doc in docs:
        if doc.id != input.userId:
            raise HTTPException(status_code=400, detail="This PIN is already in use")
    
    user_ref.update({'pin': input.newPin})
    
    return {"message": "PIN changed successfully"}

# ===== USER ROUTES =====

@api_router.get("/users", response_model=List[UserResponse])
async def get_users():
    """Get all users"""
    users_ref = db.collection('users')
    docs = users_ref.stream()
    users = [doc.to_dict() for doc in docs]
    return users

@api_router.get("/users/{user_id}", response_model=UserResponse)
async def get_user(user_id: str):
    """Get user by ID"""
    user_ref = db.collection('users').document(user_id)
    user_doc = user_ref.get()
    
    if not user_doc.exists:
        raise HTTPException(status_code=404, detail="User not found")
    
    return user_doc.to_dict()

@api_router.patch("/users/{user_id}/status")
async def update_user_status(user_id: str, isActive: bool):
    """Update user active status"""
    user_ref = db.collection('users').document(user_id)
    user_ref.update({'isActive': isActive})
    return {"message": "Status updated"}

@api_router.post("/users/{user_id}/online")
@api_router.patch("/users/{user_id}/online")
async def update_user_online_status(user_id: str, isOnline: bool = None, request: Request = None):
    """Update user online status - supports both POST and PATCH, query param and body"""
    try:
        # Try to get isOnline from query param first, then from body
        if isOnline is None and request:
            body = await request.json()
            isOnline = body.get('isOnline', False)
        
        user_ref = db.collection('users').document(user_id)
        user_ref.update({'isOnline': isOnline})
        return {"message": "Online status updated"}
    except Exception as e:
        print(f"Error updating online status: {e}")
        return {"message": "Online status update failed", "error": str(e)}

@api_router.patch("/users/{user_id}")
async def update_user(user_id: str, update_data: dict):
    """Update user information (avatar, email, phone, role, department, etc.)"""
    user_ref = db.collection('users').document(user_id)
    user_doc = user_ref.get()
    
    if not user_doc.exists:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Only update fields that are provided
    allowed_fields = [
        'avatar', 'email', 'phone', 'department', 'name', 'role',
        'redFlag', 'redFlagNote', 'redFlagRaisedAt'
    ]
    update_dict = {k: v for k, v in update_data.items() if k in allowed_fields}
    
    if update_dict:
        user_ref.update(update_dict)
    
    # Return updated user data
    updated_user = user_ref.get().to_dict()
    return updated_user

# ===== SCHEDULE ROUTES =====

@api_router.post("/schedules", response_model=Schedule)
async def create_schedule(input: ScheduleCreate):
    """Create a new schedule"""
    schedule_ref = db.collection('schedules').document()
    schedule_data = input.model_dump()
    schedule_data['id'] = schedule_ref.id
    schedule_data['createdAt'] = datetime.now(timezone.utc).isoformat()
    
    schedule_ref.set(schedule_data)
    return Schedule(**schedule_data)

@api_router.get("/schedules", response_model=List[Schedule])
async def get_schedules(employeeId: Optional[str] = None, date: Optional[str] = None):
    """Get schedules with optional filters"""
    schedules_ref = db.collection('schedules')
    
    if employeeId:
        schedules_ref = schedules_ref.where('employeeId', '==', employeeId)
    if date:
        schedules_ref = schedules_ref.where('date', '==', date)
    
    docs = schedules_ref.stream()
    schedules = [doc.to_dict() for doc in docs]
    return schedules

@api_router.delete("/schedules/{schedule_id}")
async def delete_schedule(schedule_id: str):
    """Delete a schedule"""
    db.collection('schedules').document(schedule_id).delete()
    return {"message": "Schedule deleted"}

@api_router.patch("/schedules/{schedule_id}", response_model=Schedule)
async def update_schedule(schedule_id: str, input: ScheduleCreate):
    """Update a schedule"""
    update_data = input.model_dump()
    
    schedule_ref = db.collection('schedules').document(schedule_id)
    schedule_ref.update(update_data)
    
    schedule_doc = schedule_ref.get()
    return schedule_doc.to_dict()

# ===== TASK ROUTES =====

# Status Mapping between Frontend and Backend
# Backend (taskv2_tasks): todo, progress, done
# Frontend: pending, in-progress, completed
STATUS_MAP_TO_FRONTEND = {
    'todo': 'pending',
    'progress': 'in-progress',
    'done': 'completed'
}

STATUS_MAP_TO_BACKEND = {
    'pending': 'todo',
    'in-progress': 'progress',
    'completed': 'done'
}

@api_router.post("/tasks", response_model=Task)
async def create_task(input: TaskCreate):
    """Create a new task in taskv2_tasks collection"""
    task_ref = db.collection('taskv2_tasks').document()
    task_data = input.model_dump()
    
    # Map frontend status to backend status if provided
    frontend_status = task_data.get('status', 'pending')
    task_data['status'] = STATUS_MAP_TO_BACKEND.get(frontend_status, 'todo')
    
    task_data['id'] = task_ref.id
    task_data['createdAt'] = datetime.now(timezone.utc).isoformat()
    task_data['updatedAt'] = task_data['createdAt']
    
    task_ref.set(task_data)
    
    # Map back for response
    task_data['status'] = STATUS_MAP_TO_FRONTEND.get(task_data.get('status', 'todo'), 'pending')
    return Task(**task_data)

# --- WorkStream Endpoints ---

@api_router.get("/workstreams", response_model=List[WorkStream])
async def get_workstreams():
    """Get all workstreams from taskv2_workstreams collection"""
    streams_ref = db.collection('taskv2_workstreams')
    docs = streams_ref.stream()
    streams = []
    for doc in docs:
        s = doc.to_dict()
        s['id'] = doc.id
        streams.append(s)
    
    # Sort by order or title
    streams.sort(key=lambda x: (x.get('order', 0), x.get('title', '')))
    return [WorkStream(**s) for s in streams]

@api_router.get("/tasks", response_model=List[Task])
async def get_tasks(assignedTo: Optional[str] = None):
    """Get all tasks from taskv2_tasks or filter by assignee"""
    tasks_ref = db.collection('taskv2_tasks')
    
    if assignedTo:
        tasks_ref = tasks_ref.where('assignedTo', '==', assignedTo)
    
    docs = tasks_ref.stream()
    tasks = []
    for doc in docs:
        t = doc.to_dict()
        try:
            # Map status to frontend values
            backend_status = t.get('status', 'todo')
            t['status'] = STATUS_MAP_TO_FRONTEND.get(backend_status, 'pending')
            
            # Ensure ID is present and is a STRING
            if 'id' in t:
                t['id'] = str(t['id'])
            else:
                t['id'] = doc.id
            
            # Ensure streamId is a STRING if it exists
            if 'streamId' in t and t['streamId'] is not None:
                t['streamId'] = str(t['streamId'])
            
            tasks.append(Task(**t))
        except Exception as e:
            print(f"❌ Error validating task {doc.id}: {e}")
            # Optionally skip or include raw data for debugging
            # tasks.append(t) 
    return tasks

@api_router.get("/tasks/{task_id}", response_model=Task)
async def get_task(task_id: str):
    """Get task by ID from taskv2_tasks"""
    task_ref = db.collection('taskv2_tasks').document(task_id)
    task_doc = task_ref.get()
    
    if not task_doc.exists:
        # Fallback to Task V2 logic if ID is different (managed in add_attachment_to_task style)
        raise HTTPException(status_code=404, detail="Task not found")
    
    task_data = task_doc.to_dict()
    # Map status
    backend_status = task_data.get('status', 'todo')
    task_data['status'] = STATUS_MAP_TO_FRONTEND.get(backend_status, 'pending')
    
    return task_data

@api_router.patch("/tasks/{task_id}", response_model=Task)
async def update_task(task_id: str, input: TaskUpdate):
    """Update task in taskv2_tasks"""
    update_data = {k: v for k, v in input.model_dump().items() if v is not None}
    
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields to update")
    
    # Map incoming status to backend value
    if 'status' in update_data:
        update_data['status'] = STATUS_MAP_TO_BACKEND.get(update_data['status'], update_data['status'])
    
    update_data['updatedAt'] = datetime.now(timezone.utc).isoformat()
    
    task_ref = db.collection('taskv2_tasks').document(task_id)
    task_ref.update(update_data)
    
    task_doc = task_ref.get()
    task_data = task_doc.to_dict()
    # Map status back to frontend
    backend_status = task_data.get('status', 'todo')
    task_data['status'] = STATUS_MAP_TO_FRONTEND.get(backend_status, 'pending')
    
    return task_data

@api_router.delete("/tasks/{task_id}")
async def delete_task(task_id: str):
    """Delete a task from taskv2_tasks"""
    db.collection('taskv2_tasks').document(task_id).delete()
    return {"message": "Task deleted"}

@api_router.post("/tasks/{task_id}/comments")
async def add_comment_to_task(task_id: str, comment: Dict[str, str]):
    """Add a comment to a task"""
    task_ref = db.collection('tasks').document(task_id)
    task_doc = task_ref.get()
    
    if not task_doc.exists:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task_data = task_doc.to_dict()
    comments = task_data.get('comments', [])
    
    # Add timestamp to comment
    new_comment = {
        **comment,
        'createdAt': datetime.now(timezone.utc).isoformat()
    }
    comments.append(new_comment)
    
    task_ref.update({'comments': comments})
    
    # Return updated task
    updated_doc = task_ref.get()
    return updated_doc.to_dict()

@api_router.post("/tasks/{task_id}/attachments")
async def add_attachment_to_task(task_id: str, attachment: Dict[str, str]):
    """Add an attachment to a task - supports both old tasks and Task V2 tasks"""
    
    # Check if this is a Task V2 task (format: taskv2_workstreamId_taskId)
    if task_id.startswith('taskv2_'):
        # Parse Task V2 ID: taskv2_workstreamId_originalTaskId
        parts = task_id.split('_')
        if len(parts) >= 3:
            workstream_id = parts[1]
            original_task_id = '_'.join(parts[2:])  # Handle IDs that might have underscores
            
            # Task V2 tasks are stored with doc ID format: task_workstreamId_originalTaskId
            doc_id = f"task_{workstream_id}_{original_task_id}"
            task_ref = db.collection('taskv2_tasks').document(doc_id)
            task_doc = task_ref.get()
            
            if not task_doc.exists:
                # Also try just the original task ID as doc ID
                task_ref = db.collection('taskv2_tasks').document(original_task_id)
                task_doc = task_ref.get()
            
            if not task_doc.exists:
                print(f"⚠️ Task V2 not found: tried {doc_id} and {original_task_id}")
                raise HTTPException(status_code=404, detail=f"Task V2 not found: {task_id}")
        else:
            raise HTTPException(status_code=400, detail="Invalid Task V2 ID format")
    else:
        # Legacy task from 'tasks' collection
        task_ref = db.collection('tasks').document(task_id)
        task_doc = task_ref.get()
        
        if not task_doc.exists:
            raise HTTPException(status_code=404, detail="Task not found")
    
    task_data = task_doc.to_dict()
    attachments = task_data.get('attachments', [])
    
    # Add timestamp to attachment
    new_attachment = {
        **attachment,
        'uploadedAt': datetime.now(timezone.utc).isoformat()
    }
    
    attachments.append(new_attachment)
    
    # Mark task as has been worked on
    task_ref.update({
        'attachments': attachments,
        'hasBeenWorkedOn': True
    })
    
    print(f"✅ Added attachment to task {task_id}: {attachment.get('fileName', 'unknown')}")
    
    # Return updated task
    updated_doc = task_ref.get()
    return updated_doc.to_dict()


@api_router.post("/tasks/{task_id}/subtasks/{subtask_path}/attachments")
async def add_attachment_to_subtask(task_id: str, subtask_path: str, attachment: Dict[str, str]):
    """Add an attachment to a specific subtask within a Task V2 task
    
    subtask_path is the path to the subtask within the task's subtasks array
    Format: "0" for first subtask, "0.1" for second sub-subtask of first subtask, etc.
    """
    
    # Only support Task V2 tasks for subtask attachments
    if not task_id.startswith('taskv2_'):
        raise HTTPException(status_code=400, detail="Subtask attachments only supported for Task V2 tasks")
    
    # Parse Task V2 ID
    parts = task_id.split('_')
    if len(parts) < 3:
        raise HTTPException(status_code=400, detail="Invalid Task V2 ID format")
    
    workstream_id = parts[1]
    original_task_id = '_'.join(parts[2:])
    
    # Get task from Firebase
    doc_id = f"task_{workstream_id}_{original_task_id}"
    task_ref = db.collection('taskv2_tasks').document(doc_id)
    task_doc = task_ref.get()
    
    if not task_doc.exists:
        raise HTTPException(status_code=404, detail=f"Task V2 not found: {task_id}")
    
    task_data = task_doc.to_dict()
    subtasks = task_data.get('subtasks', [])
    
    if not subtasks:
        raise HTTPException(status_code=404, detail="Task has no subtasks")
    
    # Navigate to the correct subtask using the path
    try:
        indices = [int(i) for i in subtask_path.split('.')]
        current = subtasks
        target_subtask = None
        
        for i, idx in enumerate(indices):
            if idx >= len(current):
                raise HTTPException(status_code=404, detail=f"Subtask index {idx} out of range")
            
            if i == len(indices) - 1:
                # This is the target subtask
                target_subtask = current[idx]
            else:
                # Navigate deeper
                current = current[idx].get('subtasks', [])
        
        if target_subtask is None:
            raise HTTPException(status_code=404, detail="Subtask not found")
        
        # Initialize attachments array if not present
        if 'attachments' not in target_subtask:
            target_subtask['attachments'] = []
        
        # Add the attachment
        new_attachment = {
            **attachment,
            'uploadedAt': datetime.now(timezone.utc).isoformat()
        }
        target_subtask['attachments'].append(new_attachment)
        
        # Update the task in Firebase
        task_ref.update({'subtasks': subtasks})
        
        subtask_text = target_subtask.get('text', 'Unknown')
        print(f"✅ Added attachment to subtask '{subtask_text}' in task {task_id}: {attachment.get('fileName', 'unknown')}")
        
        return {"message": "Attachment added to subtask", "subtask": target_subtask}
        
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid subtask path format")

@api_router.post("/tasks/{task_id}/subtasks")
async def add_subtask_to_task(task_id: str, subtask: Dict[str, str]):
    """Add a subtask to a task"""
    task_ref = db.collection('tasks').document(task_id)
    task_doc = task_ref.get()
    
    if not task_doc.exists:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task_data = task_doc.to_dict()
    subtasks = task_data.get('subtasks', [])
    
    # Create new subtask
    import uuid
    new_subtask = {
        'id': str(uuid.uuid4()),
        'title': subtask.get('title', ''),
        'completed': False,
        'createdAt': datetime.now(timezone.utc).isoformat()
    }
    
    subtasks.append(new_subtask)
    
    task_ref.update({'subtasks': subtasks})
    
    # Return updated task
    updated_doc = task_ref.get()
    return updated_doc.to_dict()

@api_router.patch("/tasks/{task_id}/subtasks/{subtask_id}")
async def toggle_subtask(task_id: str, subtask_id: str, data: Dict[str, bool]):
    """Toggle subtask completion status"""
    task_ref = db.collection('tasks').document(task_id)
    task_doc = task_ref.get()
    
    if not task_doc.exists:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task_data = task_doc.to_dict()
    subtasks = task_data.get('subtasks', [])
    
    # Find and update subtask
    for subtask in subtasks:
        if subtask.get('id') == subtask_id:
            subtask['completed'] = data.get('completed', False)
            break
    
    task_ref.update({'subtasks': subtasks})
    
    # Return updated task
    updated_doc = task_ref.get()
    return updated_doc.to_dict()

@api_router.delete("/tasks/{task_id}/subtasks/{subtask_id}")
async def delete_subtask(task_id: str, subtask_id: str):
    """Delete a subtask"""
    task_ref = db.collection('tasks').document(task_id)
    task_doc = task_ref.get()
    
    if not task_doc.exists:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task_data = task_doc.to_dict()
    subtasks = task_data.get('subtasks', [])
    
    # Remove subtask
    subtasks = [s for s in subtasks if s.get('id') != subtask_id]
    
    task_ref.update({'subtasks': subtasks})
    
    # Return updated task
    updated_doc = task_ref.get()
    return updated_doc.to_dict()

@api_router.get("/task-statuses")
async def get_task_statuses():
    """Get all task statuses"""
    statuses_ref = db.collection('taskStatuses')
    statuses = statuses_ref.order_by('order').stream()
    
    status_list = [status.to_dict() for status in statuses]
    
    return status_list

@api_router.post("/task-statuses")
async def create_task_status(input: TaskStatusCreate):
    """Create a new task status - always inserts before Done"""
    import uuid
    
    # Get current statuses to determine order
    statuses_ref = db.collection('taskStatuses')
    statuses = list(statuses_ref.order_by('order').stream())
    
    # Find the "Done" status (completed)
    done_status = None
    for status in statuses:
        status_data = status.to_dict()
        if status_data.get('id') == 'completed':
            done_status = status_data
            break
    
    if not done_status:
        # Fallback: find highest order
        max_order = 0
        for status in statuses:
            status_data = status.to_dict()
            max_order = max(max_order, status_data.get('order', 0))
        new_order = max_order + 1
    else:
        # Insert before Done - use Done's current order for new status
        new_order = done_status['order']
        
        # Update Done to be one position later
        db.collection('taskStatuses').document('completed').update({'order': new_order + 1})
    
    # Create new status
    status_id = str(uuid.uuid4())
    new_status = {
        'id': status_id,
        'label': input.label,
        'color': input.color,
        'order': new_order,
        'isDefault': False
    }
    
    db.collection('taskStatuses').document(status_id).set(new_status)
    
    return new_status

@api_router.delete("/task-statuses/{status_id}")
async def delete_task_status(status_id: str):
    """Delete a task status (only if not default)"""
    status_ref = db.collection('taskStatuses').document(status_id)
    status_doc = status_ref.get()
    
    if not status_doc.exists:
        raise HTTPException(status_code=404, detail="Status not found")
    
    status_data = status_doc.to_dict()
    
    if status_data.get('isDefault'):
        raise HTTPException(status_code=400, detail="Cannot delete default statuses")
    
    # Move all tasks with this status to pending
    tasks_ref = db.collection('tasks').where('status', '==', status_id)
    tasks = tasks_ref.stream()
    
    for task in tasks:
        db.collection('tasks').document(task.id).update({'status': 'pending'})
    
    status_ref.delete()
    
    return {"message": "Status deleted"}


# ===== TIME TRACKING ROUTES =====

@api_router.post("/work-sessions", response_model=WorkSession)
async def create_work_session(input: WorkSessionCreate):
    """Clock in"""
    logging.info(f"🔵 Clock-in called: employee={input.employeeId}, date={input.date}, time={input.clockIn}")
    logging.info(f"   📋 Full input data: employeeId={input.employeeId}, employeeName={input.employeeName}, clockIn={input.clockIn}, date={input.date}, taskTitle={input.taskTitle}")
    logging.info(f"   📋 TimeIntervals count: {len(input.timeIntervals) if input.timeIntervals else 0}")
    logging.info(f"   📋 LocationTrail count: {len(input.locationTrail) if input.locationTrail else 0}")
    
    # Check for duplicate session (same employee, date, and similar clockIn time within 5 minutes)
    existing_sessions = db.collection('work_sessions')\
        .where('employeeId', '==', input.employeeId)\
        .where('date', '==', input.date)\
        .stream()
    
    for session in existing_sessions:
        session_data = session.to_dict()
        # Only dedupe against still-open/incomplete sessions.
        # Completed sessions (clocked out / duration > 0) must not be reused,
        # otherwise new autosaves can appear as "not saved" in UI.
        is_completed = bool(session_data.get('clockOut')) or float(session_data.get('duration') or 0) > 0
        if is_completed:
            continue

        # Check if clockIn time is within 5 minutes
        try:
            existing_clockin = session_data.get('clockIn', '')
            new_clockin = input.clockIn
            
            # Parse times (format: HH:MM)
            if existing_clockin and new_clockin:
                existing_parts = existing_clockin.split(':')
                new_parts = new_clockin.split(':')
                
                if len(existing_parts) == 2 and len(new_parts) == 2:
                    existing_minutes = int(existing_parts[0]) * 60 + int(existing_parts[1])
                    new_minutes = int(new_parts[0]) * 60 + int(new_parts[1])
                    
                    # If within 5 minutes, consider it a duplicate
                    if abs(existing_minutes - new_minutes) <= 5:
                        logging.warning(f"Duplicate session detected for {input.employeeId} on {input.date}")
                        # Return existing session instead of creating duplicate
                        return WorkSession(**session_data)
        except:
            pass
    
    session_ref = db.collection('work_sessions').document()
    session_data = input.model_dump()
    session_data['id'] = session_ref.id
    session_data['clockOut'] = None
    session_data['duration'] = 0.0
    session_data['summary'] = ""
    session_data['additionalTasks'] = []
    session_data['files'] = []
    session_data['createdAt'] = datetime.now(timezone.utc).isoformat()
    
    # Store location trail in separate sub-collection for performance
    location_trail = input.locationTrail or []
    time_intervals = input.timeIntervals or []
    
    # Store only start/end locations in main document
    session_data['startLocation'] = location_trail[0] if location_trail else None
    session_data['endLocation'] = location_trail[-1] if location_trail else None
    session_data['locationTrailCount'] = len(location_trail)
    
    # Store only interval metadata in main document (without full trails)
    intervals_metadata = []
    for interval in time_intervals:
        intervals_metadata.append({
            'id': interval.get('id'),
            'startTime': interval.get('startTime'),
            'endTime': interval.get('endTime'),
            'type': interval.get('type'),
            'taskId': interval.get('taskId'),
            'taskTitle': interval.get('taskTitle'),
            'startLocation': interval.get('startLocation'),
            'endLocation': interval.get('endLocation'),
            'selectedSubtasks': interval.get('selectedSubtasks', [])
        })
    session_data['timeIntervals'] = intervals_metadata
    
    # Save main session document (without full location trail)
    session_ref.set(session_data)
    
    # Save full location trail to sub-collection
    if location_trail:
        location_ref = session_ref.collection('locationData').document('trail')
        location_ref.set({
            'trail': location_trail,
            'savedAt': datetime.now(timezone.utc).isoformat()
        })
    
    # 📝 AUDIT LOG - Track session creation
    log_audit(
        action="CREATE_SESSION",
        user_id=input.employeeId,
        target_type="work_session",
        target_id=session_ref.id,
        old_data=None,
        new_data={
            "date": input.date,
            "clockIn": input.clockIn,
            "taskTitle": input.taskTitle,
            "intervalsCount": len(intervals_metadata)
        },
        metadata={"employeeName": input.employeeName}
    )
    
    # Return session with location trail for immediate use
    return_data = session_data.copy()
    return_data['locationTrail'] = location_trail
    return WorkSession(**return_data)

@api_router.patch("/work-sessions/{session_id}", response_model=WorkSession)
async def update_work_session(session_id: str, input: WorkSessionUpdate):
    """Update work session details (summary, times, duration)"""
    session_ref = db.collection('work_sessions').document(session_id)
    
    # Check if session exists
    doc = session_ref.get()
    if not doc.exists:
        raise HTTPException(status_code=404, detail="Session not found")
        
    old_data = doc.to_dict()
    
    # Filter out None values from update data
    update_data = {k: v for k, v in input.model_dump().items() if v is not None}
    
    if not update_data:
        return WorkSession(**old_data)
        
    # Validation: Ensure clockOut is after clockIn if both present
    if 'clockIn' in update_data and 'clockOut' in update_data:
        # Simple check, could be enhanced
        pass
        
    session_ref.update(update_data)
    
    # Get updated document
    new_doc = session_ref.get()
    new_data = new_doc.to_dict()
    
    # Ensure ID is present
    if 'id' not in new_data:
        new_data['id'] = session_id
        
    # 📝 AUDIT LOG - Track session update
    log_audit(
        action="UPDATE_SESSION",
        user_id=old_data.get('employeeId'),
        target_type="work_session",
        target_id=session_id,
        old_data=old_data,
        new_data=update_data,
        metadata={"updatedFields": list(update_data.keys())}
    )
    
    return WorkSession(**new_data)

@api_router.get("/work-sessions", response_model=List[WorkSession])
async def get_work_sessions(
    employeeId: Optional[str] = None, 
    date: Optional[str] = None,
    daysBack: Optional[int] = 30,  # Default: last 30 days
    includeLocationTrail: bool = False  # Don't include trail by default
):
    """Get work sessions with pagination support"""
    from datetime import timedelta
    
    sessions_ref = db.collection('work_sessions')
    
    # Simple queries to avoid index requirements
    if employeeId:
        sessions_ref = sessions_ref.where('employeeId', '==', employeeId)
    elif date:
        sessions_ref = sessions_ref.where('date', '==', date)
    
    docs = sessions_ref.stream()
    sessions = []
    
    # Calculate cutoff date for pagination
    cutoff_date = None
    if daysBack and not date:
        cutoff_date = (datetime.now(timezone.utc) - timedelta(days=daysBack)).date().isoformat()
    
    for doc in docs:
        session_data = doc.to_dict()
        
        # 🚨 CRITICAL FIX: Ensure ID is present for response_model validation
        if 'id' not in session_data:
            session_data['id'] = doc.id
        
        # Ensure other required fields are present to prevent 500 errors
        if 'createdAt' not in session_data:
            session_data['createdAt'] = session_data.get('date', datetime.now(timezone.utc).isoformat())
        if 'employeeName' not in session_data:
            session_data['employeeName'] = "Unknown User"
        if 'clockIn' not in session_data:
            session_data['clockIn'] = "00:00"
        if 'date' not in session_data:
            session_data['date'] = datetime.now(timezone.utc).date().isoformat()

        # Apply daysBack filter (when no exact date is requested)
        if cutoff_date and session_data.get('date') and session_data['date'] < cutoff_date:
            continue

        sessions.append(session_data)
    
    # Sort in Python instead of Firestore to avoid index requirement
    sessions.sort(key=lambda x: x.get('createdAt', ''), reverse=True)
    
    # Limit to reasonable number for performance (but allow more for historical data)
    if daysBack and not date:
        # If requesting long historical data (365+ days for charts), allow more results
        if daysBack >= 365:
            sessions = sessions[:1000]  # Allow up to 1000 sessions for historical chart data
        else:
            sessions = sessions[:100]  # Max 100 sessions for normal requests
    
    return sessions

@api_router.patch("/work-sessions/{session_id}/clock-out", response_model=WorkSession)
async def clock_out(session_id: str, input: WorkSessionClockOut):
    """Clock out"""
    session_ref = db.collection('work_sessions').document(session_id)
    
    # 📝 AUDIT: Get old state
    old_doc = session_ref.get()
    old_data = old_doc.to_dict() if old_doc.exists else {}
    
    update_data = {
        'clockOut': input.clockOut,
        'clockOutDate': input.clockOutDate,  # Store clock out date for overnight sessions
        'clockOutFull': input.clockOutFull,  # 🌍 NEW: Full ISO datetime with timezone
        'duration': input.duration
    }
    
    # Handle location trail - save to sub-collection
    if input.locationTrail is not None:
        location_trail = input.locationTrail
        # Update start/end locations in main document
        update_data['startLocation'] = location_trail[0] if location_trail else None
        update_data['endLocation'] = location_trail[-1] if location_trail else None
        update_data['locationTrailCount'] = len(location_trail)
        
        # Save full trail to sub-collection
        if location_trail:
            location_ref = session_ref.collection('locationData').document('trail')
            location_ref.set({
                'trail': location_trail,
                'savedAt': datetime.now(timezone.utc).isoformat()
            })
    
    # Handle time intervals - save metadata only
    if input.timeIntervals is not None:
        time_intervals = input.timeIntervals
        intervals_metadata = []
        for interval in time_intervals:
            intervals_metadata.append({
                'id': interval.get('id'),
                'startTime': interval.get('startTime'),
                'endTime': interval.get('endTime'),
                'type': interval.get('type'),
                'taskId': interval.get('taskId'),
                'taskTitle': interval.get('taskTitle'),
                'startLocation': interval.get('startLocation'),
                'endLocation': interval.get('endLocation'),
                'selectedSubtasks': interval.get('selectedSubtasks', [])
            })
        update_data['timeIntervals'] = intervals_metadata
    
    session_ref.update(update_data)
    
    # 📝 AUDIT LOG - Track clock out
    log_audit(
        action="CLOCK_OUT",
        user_id=old_data.get("employeeId"),
        target_type="work_session",
        target_id=session_id,
        old_data={
            "clockOut": old_data.get("clockOut"),
            "duration": old_data.get("duration")
        },
        new_data={
            "clockOut": input.clockOut,
            "duration": input.duration,
            "intervalsCount": len(input.timeIntervals) if input.timeIntervals else 0
        },
        metadata={
            "date": old_data.get("date"),
            "clockIn": old_data.get("clockIn")
        }
    )
    
    session_doc = session_ref.get()
    return session_doc.to_dict()

@api_router.patch("/work-sessions/{session_id}/day-end", response_model=WorkSession)
async def update_day_end_summary(session_id: str, input: WorkSessionDayEnd):
    """Update end of day summary and files"""
    logging.info(f"🔍 day-end called for session {session_id}, isAutoSaved={input.isAutoSaved}")
    session_ref = db.collection('work_sessions').document(session_id)
    session_doc = session_ref.get()
    
    if not session_doc.exists:
        raise HTTPException(status_code=404, detail="Session not found")
    
    session_data = session_doc.to_dict()
    
    update_data = {
        'summary': input.summary,
        'additionalTasks': input.additionalTasks,
        'isAutoSaved': input.isAutoSaved
    }
    logging.info(f"✅ Updating session with isAutoSaved={update_data['isAutoSaved']}, type={type(update_data['isAutoSaved'])}")
    
    # Handle location trail - save to sub-collection
    if input.locationTrail is not None:
        location_trail = input.locationTrail
        # Update start/end locations in main document
        update_data['startLocation'] = location_trail[0] if location_trail else None
        update_data['endLocation'] = location_trail[-1] if location_trail else None
        update_data['locationTrailCount'] = len(location_trail)
        
        # Save full trail to sub-collection
        if location_trail:
            location_ref = session_ref.collection('locationData').document('trail')
            location_ref.set({
                'trail': location_trail,
                'savedAt': datetime.now(timezone.utc).isoformat()
            })
    
    # Handle time intervals - save metadata only
    if input.timeIntervals is not None:
        time_intervals = input.timeIntervals
        intervals_metadata = []
        for interval in time_intervals:
            intervals_metadata.append({
                'id': interval.get('id'),
                'startTime': interval.get('startTime'),
                'endTime': interval.get('endTime'),
                'type': interval.get('type'),
                'taskId': interval.get('taskId'),
                'taskTitle': interval.get('taskTitle'),
                'startLocation': interval.get('startLocation'),
                'endLocation': interval.get('endLocation'),
                'selectedSubtasks': interval.get('selectedSubtasks', [])
            })
        update_data['timeIntervals'] = intervals_metadata
    
    # Save general work files to session's files array
    if input.additionalTasks and len(input.additionalTasks) > 0:
        existing_files = session_data.get('files', [])
        # additionalTasks now contains the general work files
        for file_data in input.additionalTasks:
            if isinstance(file_data, dict) and 'fileUrl' in file_data:
                existing_files.append({
                    'fileUrl': file_data['fileUrl'],
                    'fileName': file_data['fileName'],
                    'uploadedBy': session_data.get('employeeName', 'Unknown'),
                    'uploadedAt': file_data.get('uploadedAt', datetime.now(timezone.utc).isoformat())
                })
        update_data['files'] = existing_files
    
    # Handle backward compatibility - convert single file to files array
    if input.fileUrl and input.fileName:
        existing_files = session_data.get('files', [])
        
        # Add new file to array
        new_file = {
            'fileUrl': input.fileUrl,
            'fileName': input.fileName,
            'uploadedBy': session_data.get('employeeName', 'Unknown'),
            'uploadedAt': datetime.now(timezone.utc).isoformat()
        }
        existing_files.append(new_file)
        update_data['files'] = existing_files
    
    session_ref.update(update_data)
    
    # 📝 AUDIT LOG - Track day end
    log_audit(
        action="END_DAY" if not input.isAutoSaved else "AUTO_SAVE",
        user_id=session_data.get("employeeId"),
        target_type="work_session",
        target_id=session_id,
        old_data={
            "summary": session_data.get("summary"),
            "isAutoSaved": session_data.get("isAutoSaved")
        },
        new_data={
            "summary": input.summary[:100] if input.summary else None,  # Truncate summary
            "isAutoSaved": input.isAutoSaved,
            "filesCount": len(update_data.get('files', []))
        },
        metadata={
            "date": session_data.get("date"),
            "duration": session_data.get("duration")
        }
    )
    
    session_doc = session_ref.get()
    return session_doc.to_dict()

@api_router.get("/work-sessions/{session_id}/location-trail")
async def get_session_location_trail(session_id: str):
    """Get full location trail for a specific session (loaded on-demand)"""
    try:
        trail_ref = db.collection('work_sessions').document(session_id).collection('locationData').document('trail')
        trail_doc = trail_ref.get()
        
        if trail_doc.exists:
            data = trail_doc.to_dict()
            return {
                'trail': data.get('trail', []),
                'savedAt': data.get('savedAt')
            }
        else:
            # Fallback to main document for backward compatibility
            session_ref = db.collection('work_sessions').document(session_id)
            session_doc = session_ref.get()
            if session_doc.exists:
                session_data = session_doc.to_dict()
                return {
                    'trail': session_data.get('locationTrail', []),
                    'savedAt': session_data.get('createdAt')
                }
            
        return {'trail': [], 'savedAt': None}
    except Exception as e:
        logging.error(f"Error fetching location trail: {str(e)}")
        return {'trail': [], 'savedAt': None}

@api_router.post("/work-sessions/{session_id}/files", response_model=WorkSession)
async def add_file_to_session(session_id: str, file_data: FileUpload):
    """Add a file to an existing work session (for employees)"""
    session_ref = db.collection('work_sessions').document(session_id)
    session_doc = session_ref.get()
    
    if not session_doc.exists:
        raise HTTPException(status_code=404, detail="Work session not found")
    
    session_data = session_doc.to_dict()
    
    # Get existing files or create new array
    existing_files = session_data.get('files', [])
    
    # Add new file to array
    new_file = {
        'fileUrl': file_data.fileUrl,
        'fileName': file_data.fileName,
        'uploadedBy': file_data.uploadedBy,
        'uploadedAt': datetime.now(timezone.utc).isoformat()
    }
    existing_files.append(new_file)
    
    # Update session
    session_ref.update({'files': existing_files})
    
    # Return updated session
    updated_doc = session_ref.get()
    return updated_doc.to_dict()

@api_router.delete("/work-sessions/{session_id}")
async def delete_work_session(session_id: str):
    """Delete a work session"""
    session_ref = db.collection('work_sessions').document(session_id)
    session_doc = session_ref.get()
    
    if not session_doc.exists:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # 📝 AUDIT: Save session data before deletion for recovery
    session_data = session_doc.to_dict()
    
    # Delete the session
    session_ref.delete()
    
    # 📝 AUDIT LOG - CRITICAL for deleted sessions
    log_audit(
        action="DELETE_SESSION",
        user_id=session_data.get("employeeId"),
        target_type="work_session",
        target_id=session_id,
        old_data={
            "date": session_data.get("date"),
            "clockIn": session_data.get("clockIn"),
            "clockOut": session_data.get("clockOut"),
            "duration": session_data.get("duration"),
            "summary": session_data.get("summary"),
            "isAutoSaved": session_data.get("isAutoSaved"),
            "timeIntervals": session_data.get("timeIntervals", [])
        },
        new_data=None,
        metadata={"employeeName": session_data.get("employeeName")}
    )
    
    return {"message": "Session deleted successfully", "id": session_id}

@api_router.delete("/work-sessions/{session_id}/files/{file_index}")
async def delete_work_session_file(session_id: str, file_index: int):
    """Delete a specific file from a work session by index"""
    session_ref = db.collection('work_sessions').document(session_id)
    session_doc = session_ref.get()
    
    if not session_doc.exists:
        raise HTTPException(status_code=404, detail="Work session not found")
    
    session_data = session_doc.to_dict()
    
    # Get existing files
    existing_files = session_data.get('files', [])
    
    # Check if index is valid
    if file_index < 0 or file_index >= len(existing_files):
        raise HTTPException(status_code=404, detail="File not found at specified index")
    
    # Remove file at index
    existing_files.pop(file_index)
    
    # Update session with modified files array
    session_ref.update({'files': existing_files})
    
    # Return updated session
    updated_doc = session_ref.get()
    return updated_doc.to_dict()

@api_router.patch("/work-sessions/{session_id}/approve-autosave")
async def approve_autosave_session(session_id: str):
    """Approve/dismiss auto-save warning for a session (Vahid admin only)"""
    session_ref = db.collection('work_sessions').document(session_id)
    session_doc = session_ref.get()
    
    if not session_doc.exists:
        raise HTTPException(status_code=404, detail="Work session not found")
    
    # Mark warning as dismissed/approved
    session_ref.update({
        'fileErrorDismissed': True,
        'approvedBy': 'Vahid',
        'approvedAt': datetime.now(timezone.utc).isoformat()
    })
    
    logging.info(f"✅ Auto-save warning approved for session {session_id}")
    
    # Return updated session
    updated_doc = session_ref.get()
    return updated_doc.to_dict()

@api_router.post("/users/{user_id}/active-work-state")
async def save_active_work_state(user_id: str, work_state: dict):
    """Save active work state to Firebase for persistence across sessions with validation"""
    
    # 📝 AUDIT: Get old state for comparison
    user_ref = db.collection('users').document(user_id)
    old_doc = user_ref.get()
    old_state = old_doc.to_dict().get('activeWorkState', {}) if old_doc.exists else {}
    
    # 🚨 NEW: Validate work_state to prevent data corruption
    if work_state:
        intervals = work_state.get('timeIntervals', [])
        
        # Validate each interval
        valid_intervals = []
        for interval in intervals:
            start_time = interval.get('startTime')
            end_time = interval.get('endTime')
            interval_type = interval.get('type', 'unknown')
            
            # Skip invalid intervals
            if not start_time or not end_time:
                continue
            
            try:
                start_dt = datetime.fromisoformat(start_time.replace('Z', '+00:00'))
                end_dt = datetime.fromisoformat(end_time.replace('Z', '+00:00'))
                duration = (end_dt - start_dt).total_seconds()
                
                # Reject intervals longer than 24 hours (likely corrupted)
                if duration > 24 * 3600:
                    print(f"⚠️  Rejecting corrupted {interval_type} interval for {user_id}: {duration/3600:.1f} hours")
                    continue
                
                # Reject negative durations
                if duration < 0:
                    print(f"⚠️  Rejecting negative duration interval for {user_id}")
                    continue
                
                # Reject intervals in the future
                now = datetime.now(timezone.utc)
                if start_dt > now or end_dt > now:
                    print(f"⚠️  Rejecting future interval for {user_id}")
                    continue
                
                valid_intervals.append(interval)
            except Exception as e:
                print(f"⚠️  Skipping invalid interval for {user_id}: {e}")
                continue
        
        # Update with validated intervals
        work_state['timeIntervals'] = valid_intervals
        
        # Limit total number of intervals to prevent memory issues
        if len(valid_intervals) > 100:
            print(f"⚠️  Too many intervals for {user_id}, keeping last 100")
            work_state['timeIntervals'] = valid_intervals[-100:]
    
    # Determine action type for audit
    action = "SAVE_WORK_STATE"
    if work_state.get('isWorking') and not old_state.get('isWorking'):
        action = "START_WORK" if not old_state.get('isOnBreak') else "RESUME_WORK"
    elif work_state.get('isOnBreak') and old_state.get('isWorking'):
        action = "TAKE_BREAK"
    
    user_ref.update({'activeWorkState': work_state})
    
    # 📝 AUDIT LOG
    log_audit(
        action=action,
        user_id=user_id,
        target_type="active_work_state",
        target_id=user_id,
        old_data={
            "accumulatedTime": old_state.get("accumulatedTime"),
            "isWorking": old_state.get("isWorking"),
            "isOnBreak": old_state.get("isOnBreak"),
            "intervalsCount": len(old_state.get("timeIntervals", []))
        },
        new_data={
            "accumulatedTime": work_state.get("accumulatedTime"),
            "isWorking": work_state.get("isWorking"),
            "isOnBreak": work_state.get("isOnBreak"),
            "intervalsCount": len(work_state.get("timeIntervals", []))
        },
        metadata={
            "dayStartTime": work_state.get("dayStartTime"),
            "lastUpdated": work_state.get("lastUpdated")
        }
    )
    
    return {"message": "Active work state saved"}

@api_router.get("/users/{user_id}/active-work-state")
async def get_active_work_state(user_id: str):
    """Get active work state from Firebase"""
    user_ref = db.collection('users').document(user_id)
    user_doc = user_ref.get()
    
    if not user_doc.exists:
        raise HTTPException(status_code=404, detail="User not found")
    
    user_data = user_doc.to_dict()
    return user_data.get('activeWorkState', None)

@api_router.delete("/users/{user_id}/active-work-state")
async def clear_active_work_state(user_id: str):
    """Clear active work state from Firebase - completely remove the field and reset break flags"""
    from google.cloud.firestore import DELETE_FIELD
    user_ref = db.collection('users').document(user_id)
    
    # 📝 AUDIT: Get old state before clearing
    old_doc = user_ref.get()
    old_state = old_doc.to_dict().get('activeWorkState', {}) if old_doc.exists else {}
    
    # 🚨 CRITICAL FIX: Clear BOTH activeWorkState AND top-level break flags
    # This prevents users from showing as "on break" indefinitely after auto-save
    user_ref.update({
        'activeWorkState': DELETE_FIELD,  # Remove the entire activeWorkState object
        'isOnBreak': False,  # Reset top-level break flag
        'isActive': False    # User is no longer actively working
    })
    
    # 📝 AUDIT LOG - This is CRITICAL to track as it removes work data
    log_audit(
        action="CLEAR_WORK_STATE",
        user_id=user_id,
        target_type="active_work_state",
        target_id=user_id,
        old_data={
            "accumulatedTime": old_state.get("accumulatedTime"),
            "isWorking": old_state.get("isWorking"),
            "isOnBreak": old_state.get("isOnBreak"),
            "intervalsCount": len(old_state.get("timeIntervals", [])),
            "dayStartTime": old_state.get("dayStartTime"),
            "timeIntervals": old_state.get("timeIntervals", [])  # Save full intervals for recovery
        },
        new_data=None,
        metadata={"reason": "User/system cleared work state"}
    )
    
    print(f"✅ Cleared active work state for user {user_id} - reset isOnBreak and isActive flags")
    return {"message": "Active work state cleared"}

@api_router.get("/work-sessions/stats/{employee_id}")
async def get_work_stats(employee_id: str):
    """Get work statistics: weekly (Mon-Sat), monthly (1st-last day), yearly, and previous months"""
    from datetime import timedelta
    
    # Get current date in UTC
    today = datetime.now(timezone.utc)
    
    # Calculate Monday of current week (week starts Monday)
    days_since_monday = (today.weekday()) % 7  # Monday = 0
    monday_this_week = (today - timedelta(days=days_since_monday)).replace(hour=0, minute=0, second=0, microsecond=0)
    
    # Calculate first day of current month
    first_day_of_month = today.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    
    # Calculate first day of current year
    first_day_of_year = today.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    
    # Calculate first day of previous months (last 12 months)
    previous_months = []
    for i in range(1, 13):  # Last 12 months including current
        # Calculate first day of month i months ago
        year = today.year
        month = today.month - i + 1
        while month <= 0:
            month += 12
            year -= 1
        
        first_day = datetime(year, month, 1, 0, 0, 0, tzinfo=timezone.utc)
        
        # Calculate last day of that month
        if month == 12:
            last_day = datetime(year + 1, 1, 1, 0, 0, 0, tzinfo=timezone.utc) - timedelta(seconds=1)
        else:
            last_day = datetime(year, month + 1, 1, 0, 0, 0, tzinfo=timezone.utc) - timedelta(seconds=1)
        
        previous_months.append({
            'month': month,
            'year': year,
            'name': first_day.strftime('%B %Y'),  # e.g., "January 2025"
            'start': first_day.isoformat(),
            'end': last_day.isoformat(),
            'hours': 0.0
        })
    
    sessions_ref = db.collection('work_sessions')
    sessions = sessions_ref.where('employeeId', '==', employee_id).stream()
    
    weekly_hours = 0.0
    monthly_hours = 0.0
    yearly_hours = 0.0
    
    for doc in sessions:
        session = doc.to_dict()
        date_str = session.get('date', '')  # 🚨 FIX: Use 'date' field, not 'createdAt'
        duration = session.get('duration', 0.0)
        
        if not date_str:
            continue
        
        try:
            # 🚨 FIX: Parse the date field (YYYY-MM-DD) which is the actual work date
            # This is stored in worker's local timezone and represents when work happened
            session_date = datetime.strptime(date_str, '%Y-%m-%d').date()
            
            # Weekly hours (Monday to Saturday of current week)
            # Convert UTC datetime boundaries to dates for comparison
            monday_date = monday_this_week.date()
            today_date = today.date()
            if monday_date <= session_date <= today_date and session_date.weekday() < 6:  # Monday=0, Saturday=5
                weekly_hours += duration
            
            # Monthly hours (1st to last day of current month)
            first_day_date = first_day_of_month.date()
            if session_date >= first_day_date and session_date.month == today.month and session_date.year == today.year:
                monthly_hours += duration
            
            # Yearly hours (Jan 1st to Dec 31st of current year)
            if session_date.year == today.year:
                yearly_hours += duration
            
            # Previous months hours
            for month_data in previous_months:
                # Check if session date matches this month/year
                if session_date.year == month_data['year'] and session_date.month == month_data['month']:
                    month_data['hours'] += duration
        except Exception as e:
            print(f"Error parsing session date {date_str}: {e}")
            continue
    
    return {
        "weeklyHours": round(weekly_hours, 2),
        "monthlyHours": round(monthly_hours, 2),
        "yearlyHours": round(yearly_hours, 2),
        "previousMonths": [
            {
                "month": m['name'],
                "hours": round(m['hours'], 2)
            }
            for m in previous_months if m['hours'] > 0  # Only return months with work
        ]
    }

@api_router.get("/work-sessions/team-overview-stats")
async def get_team_overview_stats():
    """Get team overview stats: today, last 7 days, last 30 days for all employees"""
    from datetime import timedelta, date
    
    # 🚨 FIX: Use date objects (not datetime) since sessions store dates in local timezone
    # We can't use UTC datetime comparisons because session dates are in worker's local timezone
    today = date.today()
    seven_days_ago = today - timedelta(days=7)
    thirty_days_ago = today - timedelta(days=30)
    
    print(f"📅 Calculating stats for today={today}, last7days>={seven_days_ago}, last30days>={thirty_days_ago}")
    
    # Get all work sessions
    sessions_ref = db.collection('work_sessions')
    all_sessions = sessions_ref.stream()
    
    # Dictionary to store stats per employee
    employee_stats = {}
    
    for doc in all_sessions:
        session = doc.to_dict()
        employee_id = session.get('employeeId')
        date_str = session.get('date', '')
        duration = session.get('duration', 0.0)
        
        if not employee_id or not date_str:
            continue
        
        # Initialize employee stats if not exists
        if employee_id not in employee_stats:
            employee_stats[employee_id] = {
                'employeeId': employee_id,
                'todayHours': 0.0,
                'last7DaysHours': 0.0,
                'last30DaysHours': 0.0,
                'yearlyHours': 0.0,  # 🚨 ADD: This year's total hours
                'totalSessions': 0,
                'sessionsMissingFiles': 0
            }
        
        try:
            # 🚨 FIX: Parse as date object (not datetime with timezone)
            # Session date is stored in worker's local timezone, so we compare dates directly
            session_date = datetime.strptime(date_str, '%Y-%m-%d').date()
            
            # Check if session is missing files
            files = session.get('files', [])
            has_files = (files and len(files) > 0) or session.get('fileUrl')
            is_auto_saved = session.get('isAutoSaved', False)
            if not is_auto_saved:
                summary = session.get('summary', '')
                is_auto_saved = 'auto-saved' in summary.lower() or 'auto saved' in summary.lower()
            is_dismissed = session.get('fileErrorDismissed', False)
            
            # 🚨 FIX: Use simple date comparisons (no timezone conversions)
            # Last 30 days: includes today
            if thirty_days_ago <= session_date <= today:
                if duration >= 0.5 and not has_files and is_auto_saved and not is_dismissed:
                    employee_stats[employee_id]['sessionsMissingFiles'] += 1
                
                employee_stats[employee_id]['totalSessions'] += 1
                employee_stats[employee_id]['last30DaysHours'] += duration
            
            # Today's hours: exact match
            if session_date == today:
                employee_stats[employee_id]['todayHours'] += duration
            
            # Last 7 days: includes today
            if seven_days_ago <= session_date <= today:
                employee_stats[employee_id]['last7DaysHours'] += duration
            
            # 🚨 ADD: Yearly hours (this year)
            if session_date.year == today.year:
                employee_stats[employee_id]['yearlyHours'] += duration
            
        except Exception as e:
            print(f"Error parsing session date {date_str}: {e}")
            continue
    
    # Round all values
    for emp_id in employee_stats:
        employee_stats[emp_id]['todayHours'] = round(employee_stats[emp_id]['todayHours'], 2)
        employee_stats[emp_id]['last7DaysHours'] = round(employee_stats[emp_id]['last7DaysHours'], 2)
        employee_stats[emp_id]['last30DaysHours'] = round(employee_stats[emp_id]['last30DaysHours'], 2)
        employee_stats[emp_id]['yearlyHours'] = round(employee_stats[emp_id]['yearlyHours'], 2)
    
    print(f"✅ Calculated stats for {len(employee_stats)} employees")
    return list(employee_stats.values())

# ===== FILE UPLOAD ROUTES =====

@api_router.post("/upload-file")
async def upload_file(file: UploadFile = File(...)):
    """Upload file to Firebase Storage"""
    try:
        # Generate unique filename
        file_ext = file.filename.split('.')[-1] if '.' in file.filename else ''
        unique_filename = f"{uuid.uuid4()}.{file_ext}"
        
        # Upload to Firebase Storage
        blob = bucket.blob(f'work-files/{unique_filename}')
        
        # Read file content
        contents = await file.read()
        
        # Upload with content type
        blob.upload_from_string(
            contents,
            content_type=file.content_type
        )
        
        # Make the file publicly accessible
        blob.make_public()
        
        return {
            "fileUrl": blob.public_url,
            "fileName": file.filename
        }
    except Exception as e:
        logging.error(f"Error uploading file: {str(e)}")
        raise HTTPException(status_code=500, detail=f"File upload failed: {str(e)}")

@api_router.get("/download-file")
async def download_file(url: str, filename: str = "download"):
    """Proxy file download to handle CORS and force attachment"""
    try:
        # Use requests to stream the file from the remote source
        # Note: requests is blocking, but FastAPI runs sync routes in a threadpool
        response = requests.get(url, stream=True, timeout=30)
        response.raise_for_status()

        # Extract content type
        content_type = response.headers.get("Content-Type", "application/octet-stream")

        # Stream the response back to caller
        def generate():
            for chunk in response.iter_content(chunk_size=8192):
                yield chunk

        # Determine extension if filename doesn't have one
        if "." not in filename:
            # Try to get extension from content_type
            ext = mimetypes.guess_extension(content_type)
            if not ext:
                # Fallback: try to get from URL
                url_path = url.split("?")[0]
                if "." in url_path.split("/")[-1]:
                    ext = "." + url_path.split("/")[-1].split(".")[-1]
            
            if ext:
                filename = f"{filename}{ext}"

        # Sanitize filename (remove spaces and special chars for header safety)
        import re
        filename = re.sub(r'[^a-zA-Z0-9\.\-\_\(\)]', '_', filename)

        return StreamingResponse(
            generate(),
            media_type=content_type,
            headers={
                "Content-Disposition": f"attachment; filename=\"{filename}\"",
                "Access-Control-Expose-Headers": "Content-Disposition"
            }
        )
    except Exception as e:
        logging.error(f"Error downloading file {url}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"File download failed: {str(e)}")

# ===== ANNOUNCEMENT ROUTES =====

@api_router.post("/announcements", response_model=Announcement)
async def create_announcement(input: AnnouncementCreate):
    """Create announcement"""
    announcement_ref = db.collection('announcements').document()
    announcement_data = input.model_dump()
    announcement_data['id'] = announcement_ref.id
    announcement_data['date'] = datetime.now(timezone.utc).isoformat()
    
    announcement_ref.set(announcement_data)
    return Announcement(**announcement_data)

@api_router.get("/announcements", response_model=List[Announcement])
async def get_announcements():
    """Get all announcements"""
    announcements_ref = db.collection('announcements')
    docs = announcements_ref.stream()
    announcements = [doc.to_dict() for doc in docs]
    # Sort in Python
    announcements.sort(key=lambda x: x.get('date', ''), reverse=True)
    return announcements

@api_router.delete("/announcements/{announcement_id}")
async def delete_announcement(announcement_id: str):
    """Delete announcement"""
    db.collection('announcements').document(announcement_id).delete()
    return {"message": "Announcement deleted"}


# ===== MESSAGE ENDPOINTS =====

@api_router.get("/conversations")
async def get_conversations(userId: str):
    """Get all conversations for a user"""
    conversations_ref = db.collection('conversations')
    docs = conversations_ref.where('participants', 'array_contains', userId).stream()
    
    conversations = []
    for doc in docs:
        conv_data = doc.to_dict()
        conversations.append(conv_data)
    
    # Sort by last message time
    conversations.sort(key=lambda x: x.get('lastMessageTime', ''), reverse=True)
    return conversations

@api_router.post("/conversations", response_model=Conversation)
async def create_conversation(input: ConversationCreate):
    """Create a new conversation"""
    conv_ref = db.collection('conversations').document()
    
    conv_data = input.model_dump()
    conv_data['id'] = conv_ref.id
    conv_data['lastMessage'] = ""
    conv_data['lastMessageTime'] = datetime.now(timezone.utc).isoformat()
    conv_data['createdAt'] = datetime.now(timezone.utc).isoformat()
    conv_data['unreadCount'] = {uid: 0 for uid in input.participants}
    
    conv_ref.set(conv_data)
    return Conversation(**conv_data)

@api_router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str):
    """Delete a conversation and all its messages"""
    # Delete the conversation
    conv_ref = db.collection('conversations').document(conversation_id)
    conv_ref.delete()
    
    # Delete all messages in the conversation
    messages_ref = db.collection('messages')
    messages_query = messages_ref.where('conversationId', '==', conversation_id).stream()
    
    for msg_doc in messages_query:
        msg_doc.reference.delete()
    
    return {"message": "Conversation deleted successfully"}

@api_router.get("/conversations/{conversation_id}/messages")
async def get_messages(conversation_id: str):
    """Get all messages in a conversation"""
    messages_ref = db.collection('messages')
    docs = messages_ref.where('conversationId', '==', conversation_id).order_by('timestamp').stream()
    
    messages = []
    for doc in docs:
        msg_data = doc.to_dict()
        messages.append(msg_data)
    
    return messages

@api_router.post("/messages", response_model=Message)
async def send_message(input: MessageCreate):
    """Send a new message"""
    msg_ref = db.collection('messages').document()
    
    msg_data = input.model_dump()
    msg_data['id'] = msg_ref.id
    msg_data['timestamp'] = datetime.now(timezone.utc).isoformat()
    msg_data['read'] = False
    msg_data['readBy'] = [input.senderId]  # Sender has read it
    msg_data['type'] = 'text'
    
    msg_ref.set(msg_data)
    
    # Update conversation last message
    conv_ref = db.collection('conversations').document(input.conversationId)
    conv_doc = conv_ref.get()
    
    if conv_doc.exists:
        conv_data = conv_doc.to_dict()
        unread_count = conv_data.get('unreadCount', {})
        
        # Increment unread for all participants except sender
        for participant in conv_data.get('participants', []):
            if participant != input.senderId:
                unread_count[participant] = unread_count.get(participant, 0) + 1
        
        conv_ref.update({
            'lastMessage': input.content[:100],  # First 100 chars
            'lastMessageTime': msg_data['timestamp'],
            'unreadCount': unread_count
        })
    
    return Message(**msg_data)

@api_router.patch("/conversations/{conversation_id}/mark-read")
async def mark_conversation_read(conversation_id: str, userId: str):
    """Mark all messages in conversation as read for a user"""
    # Update conversation unread count
    conv_ref = db.collection('conversations').document(conversation_id)
    conv_doc = conv_ref.get()
    
    if conv_doc.exists:
        conv_data = conv_doc.to_dict()
        unread_count = conv_data.get('unreadCount', {})
        unread_count[userId] = 0
        conv_ref.update({'unreadCount': unread_count})
    
    # Update all unread messages
    messages_ref = db.collection('messages')
    docs = messages_ref.where('conversationId', '==', conversation_id).stream()
    
    for doc in docs:
        msg_data = doc.to_dict()
        read_by = msg_data.get('readBy', [])
        if userId not in read_by:
            read_by.append(userId)
            doc.reference.update({
                'readBy': read_by,
                'read': len(read_by) >= len(conv_data.get('participants', []))
            })
    
    return {"success": True}


# ===== ASSET LIBRARY ROUTES (SECURE PROXY) =====

class AssetLink(BaseModel):
    url: str
    label: Optional[str] = "Main Link"

class Asset(BaseModel):
    id: Optional[int] = None  # Optional because Firebase generates IDs
    name: str
    category: str
    link: str = ""  # Keep for backward compatibility
    links: Optional[List[AssetLink]] = []  # New: multiple links support
    images: List[str]
    timestamp: Optional[int] = None
    isFavorite: Optional[bool] = False
    purchased: Optional[bool] = False  # Investment status
    asked: Optional[bool] = False  # Team voting requested
    buyVotes: Optional[dict] = {"up": [], "down": []}  # Voting data
    comments: Optional[List[dict]] = []  # Comments with reactions

@api_router.post("/assets/add")
async def add_asset(asset: Asset, request: Request):
    """Add new asset - USES FIREBASE STORAGE FOR IMAGES (like TimeTracking)"""
    try:
        import base64
        import re
        
        # Get asset data
        asset_data = asset.model_dump()
        
        # Generate timestamp if not provided
        if not asset_data.get('timestamp'):
            asset_data['timestamp'] = int(time.time() * 1000)
        
        # Remove None id if present
        if asset_data.get('id') is None:
            asset_data.pop('id', None)
        
        # Process images: Upload base64 to Firebase Storage, keep URLs as-is
        images = asset_data.get('images', [])
        processed_images = []
        
        if images:
            logger.info(f"📸 Processing {len(images)} images for asset '{asset.name}'")
            
            for idx, img in enumerate(images):
                if isinstance(img, str):
                    # Check if it's a base64 image
                    if img.startswith('data:image'):
                        try:
                            # Extract base64 data
                            match = re.match(r'data:image/(\w+);base64,(.+)', img)
                            if match:
                                image_format = match.group(1)
                                base64_data = match.group(2)
                                
                                # Decode base64
                                image_bytes = base64.b64decode(base64_data)
                                
                                # Generate unique filename
                                unique_filename = f"assets/{uuid.uuid4()}.{image_format}"
                                
                                # Upload to Firebase Storage
                                blob = bucket.blob(unique_filename)
                                blob.upload_from_string(
                                    image_bytes,
                                    content_type=f'image/{image_format}'
                                )
                                
                                # Make publicly accessible
                                blob.make_public()
                                
                                # Store the public URL
                                processed_images.append(blob.public_url)
                                logger.info(f"  ✅ Uploaded image {idx+1}/{len(images)} to Storage")
                            else:
                                # Malformed base64, skip
                                logger.warning(f"  ⚠️ Skipping malformed base64 image {idx+1}")
                        except Exception as img_error:
                            logger.error(f"  ❌ Failed to upload image {idx+1}: {img_error}")
                            # Skip failed image
                    else:
                        # Already a URL, keep it
                        processed_images.append(img)
                        
            # Replace images with processed URLs
            asset_data['images'] = processed_images
            logger.info(f"✅ Processed images: {len(processed_images)} URLs ready")
        
        # Now save to Firestore (will be small since only URLs)
        doc_ref = db.collection('assets').add(asset_data)
        doc_id = doc_ref[1].id
        logger.info(f"✅ Asset added to Firestore: {asset.name} (Doc ID: {doc_id})")
        
        return {
            "success": True,
            "firebaseId": doc_id,
            "asset": asset_data
        }
    except Exception as e:
        logger.error(f"❌ Error adding asset: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.put("/assets/update/{firebase_id}")
async def update_asset(firebase_id: str, asset: Asset, request: Request):
    """Update existing asset through backend (secure) - MIGRATED TO FIRESTORE"""
    try:
        asset_data = asset.model_dump()
        
        # Remove None id if present
        if asset_data.get('id') is None:
            asset_data.pop('id', None)
        
        # Update in Firestore
        db.collection('assets').document(firebase_id).update(asset_data)
        
        logger.info(f"✅ Asset updated in Firestore: {asset.name} (Doc ID: {firebase_id})")
        
        return {
            "success": True,
            "firebaseId": firebase_id,
            "asset": asset_data
        }
    except Exception as e:
        logger.error(f"❌ Error updating asset: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.delete("/assets/delete/{firebase_id}")
async def delete_asset(firebase_id: str, request: Request):
    """Delete asset through backend (secure) - MIGRATED TO FIRESTORE"""
    try:
        # Get asset info before deletion for logging
        doc_ref = db.collection('assets').document(firebase_id)
        asset_data = doc_ref.get().to_dict()
        
        # Delete from Firestore
        doc_ref.delete()
        
        asset_name = asset_data.get('name', 'Unknown') if asset_data else 'Unknown'
        logger.info(f"✅ Asset deleted from Firestore: {asset_name} (Doc ID: {firebase_id})")
        
        return {
            "success": True,
            "message": f"Asset '{asset_name}' deleted successfully"
        }
    except Exception as e:
        logger.error(f"❌ Error deleting asset: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.patch("/assets/favorite/{firebase_id}")
async def toggle_favorite(firebase_id: str, is_favorite: bool, request: Request):
    """Toggle asset favorite status through backend (secure) - MIGRATED TO FIRESTORE"""
    try:
        db.collection('assets').document(firebase_id).update({'isFavorite': is_favorite})
        
        logger.info(f"✅ Asset favorite toggled in Firestore: {firebase_id} -> {is_favorite}")
        
        return {
            "success": True,
            "firebaseId": firebase_id,
            "isFavorite": is_favorite
        }
    except Exception as e:
        logger.error(f"❌ Error toggling favorite: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@api_router.patch("/assets/purchased/{firebase_id}")
async def toggle_purchased(firebase_id: str, is_purchased: bool, request: Request):
    """Toggle asset purchased status (investment tracking) - MIGRATED TO FIRESTORE"""
    try:
        # If marking as purchased, clear asked status
        if is_purchased:
            db.collection('assets').document(firebase_id).update({'purchased': is_purchased, 'asked': False})
        else:
            db.collection('assets').document(firebase_id).update({'purchased': is_purchased})
        
        logger.info(f"✅ Asset purchased status: {firebase_id} -> {is_purchased}")
        
        return {
            "success": True,
            "firebaseId": firebase_id,
            "purchased": is_purchased
        }
    except Exception as e:
        logger.error(f"❌ Error toggling purchased: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.patch("/assets/ask/{firebase_id}")
async def ask_team(firebase_id: str, request: Request):
    """Mark asset as asked for team voting - MIGRATED TO FIRESTORE"""
    try:
        # Clear purchased status when asking team
        db.collection('assets').document(firebase_id).update({'asked': True, 'purchased': False})
        
        logger.info(f"✅ Asset marked as asked in Firestore: {firebase_id}")
        
        return {
            "success": True,
            "firebaseId": firebase_id,
            "asked": True
        }
    except Exception as e:
        logger.error(f"❌ Error marking as asked: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.patch("/assets/vote/{firebase_id}")
async def vote_on_asset(firebase_id: str, request: Request):
    """Vote on asset purchase - MIGRATED TO FIRESTORE"""
    try:
        data = await request.json()
        vote_type = data.get('type')  # 'up' or 'down'
        user_id = data.get('userId', 'unknown')
        
        doc_ref = db.collection('assets').document(firebase_id)
        asset_doc = doc_ref.get()
        
        if not asset_doc.exists:
            raise HTTPException(status_code=404, detail="Asset not found")
        
        asset_data = asset_doc.to_dict()
        votes = asset_data.get('buyVotes', {'up': [], 'down': []})
        
        # Remove from opposite vote
        opposite = 'down' if vote_type == 'up' else 'up'
        if user_id in votes.get(opposite, []):
            votes[opposite] = [uid for uid in votes[opposite] if uid != user_id]
        
        # Toggle current vote
        if user_id in votes.get(vote_type, []):
            votes[vote_type] = [uid for uid in votes[vote_type] if uid != user_id]
        else:
            votes[vote_type] = votes.get(vote_type, []) + [user_id]
        
        doc_ref.update({'buyVotes': votes})
        
        logger.info(f"✅ Vote {vote_type} by {user_id} on asset {firebase_id}")
        
        return {
            "success": True,
            "buyVotes": votes
        }
    except Exception as e:
        logger.error(f"❌ Error voting: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.post("/assets/comment/{firebase_id}")
async def add_comment(firebase_id: str, request: Request):
    """Add comment to asset (placeholder)"""
    return {"message": "Not implemented"}

@api_router.post("/assets/migrate-from-rtdb")
async def migrate_assets_from_rtdb(request: Request):
    """ONE-TIME MIGRATION: Copy assets from Realtime DB to Firestore"""
    try:
        # Get all assets from Realtime Database
        rtdb_assets_ref = realtime_db.child('baku_city_data').child('assets')
        rtdb_data = rtdb_assets_ref.get()
        
        if not rtdb_data:
            return {
                "success": True,
                "message": "No assets found in Realtime Database",
                "migrated": 0
            }
        
        migrated_count = 0
        errors = []
        
        # Copy each asset to Firestore
        for rtdb_key, asset_data in rtdb_data.items():
            try:
                # Remove internal Firebase keys if present
                asset_data.pop('_secret', None)
                asset_data.pop('firebaseId', None)
                
                # Add to Firestore with the same data
                doc_ref = db.collection('assets').add(asset_data)
                migrated_count += 1
                logger.info(f"✅ Migrated asset: {asset_data.get('name', 'Unknown')} (RTDB: {rtdb_key} -> Firestore: {doc_ref[1].id})")
            except Exception as e:
                error_msg = f"Failed to migrate {rtdb_key}: {str(e)}"
                errors.append(error_msg)
                logger.error(f"❌ {error_msg}")
        
        result = {
            "success": True,
            "message": f"Migration complete: {migrated_count} assets migrated",
            "migrated": migrated_count,
            "errors": errors
        }
        
        logger.info(f"🎉 MIGRATION COMPLETE: {migrated_count} assets moved from Realtime DB to Firestore")
        
        return result
        
    except Exception as e:
        logger.error(f"❌ Migration failed: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Migration failed: {str(e)}")

# ===== BACKEND AUTOSAVE =====
@api_router.post("/autosave/check")
async def trigger_autosave_check():
    """
    Backend autosave endpoint - checks all active work states and auto-saves sessions
    with breaks exceeding 210 minutes. This runs server-side, independent of frontend.
    """
    try:
        MAX_BREAK_DURATION = 12600  # 210 minutes in seconds
        
        logging.info("🚀 Backend autosave check triggered via API")
        
        # Get all active work states from Firestore (not Realtime DB!)
        users_ref = db.collection('users')
        all_users = users_ref.stream()
        
        all_states = {}
        for user_doc in all_users:
            user_data = user_doc.to_dict()
            active_state = user_data.get('activeWorkState')
            if active_state:
                all_states[user_doc.id] = active_state
        
        if not all_states or len(all_states) == 0:
            return {
                "success": True,
                "message": "No active work states found",
                "checked": 0,
                "autosaved": 0
            }
        
        now = datetime.now(timezone.utc)
        autosaved_sessions = []
        skipped_users = []
        
        for user_id, state in all_states.items():
            if not isinstance(state, dict):
                continue
            
            is_on_break = state.get('isOnBreak', False)
            break_start_str = state.get('breakStartTime')
            
            if not is_on_break or not break_start_str:
                skipped_users.append({
                    "userId": user_id,
                    "reason": "Not on break"
                })
                continue
            
            try:
                break_start = datetime.fromisoformat(break_start_str.replace('Z', '+00:00'))
                break_duration = (now - break_start).total_seconds()
                break_minutes = break_duration / 60
                
                if break_duration >= MAX_BREAK_DURATION:
                    # User needs autosave
                    accumulated_time = state.get('accumulatedTime', 0)
                    
                    if accumulated_time < 600:  # Minimum 10 minutes
                        skipped_users.append({
                            "userId": user_id,
                            "reason": f"Not enough work time ({accumulated_time/60:.1f} min)",
                            "breakMinutes": round(break_minutes, 1)
                        })
                        continue
                    
                    # Perform autosave
                    user_name = state.get('employeeName', user_id)
                    time_intervals = state.get('timeIntervals', [])
                    
                    # Get day start time
                    day_start_str = state.get('dayStartTime')
                    if not day_start_str and time_intervals:
                        day_start_str = time_intervals[0].get('startTime')
                    if not day_start_str:
                        day_start_str = now.isoformat()
                    
                    day_start = datetime.fromisoformat(day_start_str.replace('Z', '+00:00'))
                    timezone_offset = state.get('timezoneOffset', 0)
                    local_start = datetime.fromtimestamp(day_start.timestamp() + (timezone_offset * 60), tz=timezone.utc)
                    
                    date_str = local_start.strftime('%Y-%m-%d')
                    time_str = local_start.strftime('%H:%M')
                    hours = accumulated_time / 3600
                    
                    # Create session
                    session_title = f"Auto-Saved Work Session ({len(time_intervals)} lap{'s' if len(time_intervals) != 1 else ''})" if time_intervals else 'Auto-Saved Work Session'
                    
                    session_ref = db.collection('work_sessions').document()
                    session_data = {
                        'id': session_ref.id,
                        'employeeId': user_id,
                        'employeeName': user_name,
                        'taskTitle': session_title,
                        'clockIn': time_str,
                        'clockOut': now.strftime('%H:%M'),
                        'date': date_str,
                        'clockOutDate': date_str,
                        'duration': round(hours, 2),
                        'locationTrail': [],
                        'timeIntervals': time_intervals,
                        'timezone': state.get('timezone', 'UTC'),
                        'timezoneOffset': timezone_offset,
                        'timezoneDisplay': state.get('timezoneDisplay', 'UTC'),
                        'summary': 'Auto-saved: Break exceeded 210 minutes. Please add detailed summary later.',
                        'isAutoSaved': True,
                        'createdAt': now.isoformat(),
                        'updatedAt': now.isoformat()
                    }
                    
                    session_ref.set(session_data)
                    
                    # Clear active work state from Firestore
                    user_ref = db.collection('users').document(user_id)
                    user_ref.update({'activeWorkState': None})
                    
                    autosaved_sessions.append({
                        "userId": user_id,
                        "userName": user_name,
                        "sessionId": session_ref.id,
                        "hours": round(hours, 2),
                        "breakMinutes": round(break_minutes, 1),
                        "intervals": len(time_intervals)
                    })
                    
                    logging.info(f"✅ Auto-saved session for {user_name}: {hours:.2f} hours after {break_minutes:.1f} min break")
                else:
                    skipped_users.append({
                        "userId": user_id,
                        "reason": "Break not long enough",
                        "breakMinutes": round(break_minutes, 1),
                        "remaining": round((MAX_BREAK_DURATION - break_duration) / 60, 1)
                    })
            
            except Exception as e:
                logging.error(f"❌ Error processing {user_id}: {e}")
                skipped_users.append({
                    "userId": user_id,
                    "reason": f"Error: {str(e)}"
                })
        
        return {
            "success": True,
            "message": f"Autosave check completed",
            "checked": len(all_states),
            "autosaved": len(autosaved_sessions),
            "sessions": autosaved_sessions,
            "skipped": skipped_users
        }
    
    except Exception as e:
        logging.error(f"❌ Autosave check failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/autosave/status")
async def get_autosave_status():
    """Get status of all users on break"""
    try:
        # Get all active work states from Firestore
        users_ref = db.collection('users')
        all_users = users_ref.stream()
        
        all_states = {}
        for user_doc in all_users:
            user_data = user_doc.to_dict()
            active_state = user_data.get('activeWorkState')
            if active_state:
                all_states[user_doc.id] = active_state
        
        if not all_states or len(all_states) == 0:
            return {
                "activeUsers": 0,
                "onBreak": [],
                "longBreaks": []
            }
        
        now = datetime.now(timezone.utc)
        on_break = []
        long_breaks = []
        
        for user_id, state in all_states.items():
            if not isinstance(state, dict):
                continue
            
            is_on_break = state.get('isOnBreak', False)
            break_start_str = state.get('breakStartTime')
            
            if is_on_break and break_start_str:
                try:
                    break_start = datetime.fromisoformat(break_start_str.replace('Z', '+00:00'))
                    break_duration = (now - break_start).total_seconds()
                    break_minutes = break_duration / 60
                    
                    user_info = {
                        "userId": user_id,
                        "userName": state.get('employeeName', user_id),
                        "breakMinutes": round(break_minutes, 1),
                        "breakHours": round(break_minutes / 60, 2),
                        "accumulatedTime": state.get('accumulatedTime', 0),
                        "accumulatedHours": round(state.get('accumulatedTime', 0) / 3600, 2)
                    }
                    
                    on_break.append(user_info)
                    
                    if break_minutes >= 210:
                        long_breaks.append(user_info)
                
                except Exception as e:
                    logging.error(f"Error parsing break for {user_id}: {e}")
        
        return {
            "activeUsers": len(all_states),
            "onBreak": on_break,
            "longBreaks": long_breaks,
            "longBreaksCount": len(long_breaks)
        }
    
    except Exception as e:
        logging.error(f"❌ Error getting autosave status: {e}")
        raise HTTPException(status_code=500, detail=str(e))

    """Add comment to asset"""
    try:
        data = await request.json()
        comment_text = data.get('text')
        user_name = data.get('userName', 'Anonymous')
        user_id = data.get('userId', 'unknown')
        
        # Get current asset
        asset_ref = realtime_db.child('baku_city_data').child('assets').child(firebase_id)
        asset_data = asset_ref.get()
        
        if not asset_data:
            raise HTTPException(status_code=404, detail="Asset not found")
        
        # Get existing comments or initialize
        comments = asset_data.get('comments', [])
        
        # Create new comment
        import time
        new_comment = {
            'id': f"comment_{int(time.time() * 1000)}",
            'text': comment_text,
            'userId': user_id,
            'userName': user_name,
            'timestamp': int(time.time() * 1000),
            'reactions': {
                'thumbsUp': [],
                'thumbsDown': []
            }
        }
        
        comments.append(new_comment)
        
        # Update asset with new comment
        asset_ref.update({'comments': comments})
        
        logger.info(f"✅ Comment added to asset {firebase_id} by {user_name}")
        
        return {
            "success": True,
            "comment": new_comment
        }
    except Exception as e:
        logger.error(f"❌ Error adding comment: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.patch("/assets/comment/{firebase_id}/{comment_id}/react")
async def react_to_comment(firebase_id: str, comment_id: str, request: Request):
    """Add thumbs up/down reaction to comment"""
    try:
        data = await request.json()
        reaction_type = data.get('type')  # 'thumbsUp' or 'thumbsDown'
        user_id = data.get('userId', 'unknown')
        
        if reaction_type not in ['thumbsUp', 'thumbsDown']:
            raise HTTPException(status_code=400, detail="Invalid reaction type")
        
        # Get current asset
        asset_ref = realtime_db.child('baku_city_data').child('assets').child(firebase_id)
        asset_data = asset_ref.get()
        
        if not asset_data:
            raise HTTPException(status_code=404, detail="Asset not found")
        
        comments = asset_data.get('comments', [])
        
        # Find and update the comment
        for comment in comments:
            if comment['id'] == comment_id:
                # Remove user from opposite reaction if exists
                opposite = 'thumbsDown' if reaction_type == 'thumbsUp' else 'thumbsUp'
                if user_id in comment['reactions'][opposite]:
                    comment['reactions'][opposite].remove(user_id)
                
                # Toggle current reaction
                if user_id in comment['reactions'][reaction_type]:
                    comment['reactions'][reaction_type].remove(user_id)
                else:
                    comment['reactions'][reaction_type].append(user_id)
                break
        
        # Update asset
        asset_ref.update({'comments': comments})
        
        logger.info(f"✅ Reaction {reaction_type} by {user_id} on comment {comment_id}")
        
        return {
            "success": True,
            "comments": comments
        }
    except Exception as e:
        logger.error(f"❌ Error reacting to comment: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


# ===== ROOT ROUTE =====

@api_router.get("/")
async def root():
    return {"message": "Connectteam API v2.0 with Firebase"}

# Mount the router
app.include_router(api_router)

# CORS middleware - allow all origins for deployment flexibility
ALLOWED_ORIGINS = [
    "https://app.timepavilion.com",
    "https://timepavilion.com",
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
    "http://127.0.0.1:3000",
]

# Also allow the Emergent host dynamically
react_app_backend = os.environ.get('REACT_APP_BACKEND_URL', '')
if react_app_backend and react_app_backend not in ALLOWED_ORIGINS:
    # Extract origin from backend URL
    from urllib.parse import urlparse
    parsed = urlparse(react_app_backend)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    if origin not in ALLOWED_ORIGINS:
        ALLOWED_ORIGINS.append(origin)

# Also allow the APP_URL (Emergent deployment URL)
app_url = os.environ.get('APP_URL', '')
if app_url and app_url not in ALLOWED_ORIGINS:
    ALLOWED_ORIGINS.append(app_url)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
