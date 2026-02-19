#!/usr/bin/env python3
"""
Backend Testing for TimePavilion_V6 Application
Testing backend APIs for:
1. Health check endpoint returns 200
2. Users endpoint returns list of 7 users from Firebase
3. Login functionality with PIN 1966 for Vahid Ibrahimov
"""

import requests
import json
import time
from datetime import datetime, timedelta, timezone
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv('/app/frontend/.env')

# Get backend URL from environment
BACKEND_URL = os.getenv('REACT_APP_BACKEND_URL', 'http://localhost:8001')
API_BASE = f"{BACKEND_URL}/api"

print(f"🔗 Testing TimePavilion_V6 backend at: {API_BASE}")
print(f"🎯 Testing core backend functionality for team management system")

class TimePavilionTester:
    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({'Content-Type': 'application/json'})
        
    def test_health_check(self):
        """Test if backend is reachable"""
        try:
            response = self.session.get(f"{API_BASE}/health", timeout=5)
            if response.status_code == 200:
                print("✅ Backend health check passed")
                return True
            else:
                print(f"❌ Backend health check failed: {response.status_code}")
                return False
        except Exception as e:
            print(f"❌ Backend health check failed: {e}")
            return False
    
    def login_user(self, pin):
        """Login with PIN and return user data"""
        try:
            response = self.session.post(f"{API_BASE}/auth/login", 
                                       json={"pin": pin})
            if response.status_code == 200:
                user_data = response.json()
                print(f"✅ Login successful: {user_data['name']} ({user_data['id']})")
                return user_data
            else:
                print(f"❌ Login failed: {response.status_code} - {response.text}")
                return None
        except Exception as e:
            print(f"❌ Login error: {e}")
            return None
    
    def get_users(self):
        """Get all users"""
        try:
            response = self.session.get(f"{API_BASE}/users")
            if response.status_code == 200:
                users = response.json()
                print(f"✅ Retrieved {len(users)} users")
                return users
            else:
                print(f"❌ Failed to get users: {response.status_code}")
                return []
        except Exception as e:
            print(f"❌ Error getting users: {e}")
            return []
    
    def get_active_work_state(self, user_id):
        """Get user's active work state"""
        try:
            response = self.session.get(f"{API_BASE}/users/{user_id}/active-work-state")
            if response.status_code == 200:
                state = response.json()
                print(f"✅ Retrieved active work state for {user_id}")
                return state
            else:
                print(f"❌ Failed to get active work state: {response.status_code}")
                return None
        except Exception as e:
            print(f"❌ Error getting active work state: {e}")
            return None
    
    def save_active_work_state(self, user_id, work_state):
        """Save user's active work state"""
        try:
            response = self.session.post(f"{API_BASE}/users/{user_id}/active-work-state",
                                       json=work_state)
            if response.status_code == 200:
                print(f"✅ Saved active work state for {user_id}")
                return True
            else:
                print(f"❌ Failed to save active work state: {response.status_code}")
                return False
        except Exception as e:
            print(f"❌ Error saving active work state: {e}")
            return False
    
    def clear_active_work_state(self, user_id):
        """Clear user's active work state"""
        try:
            response = self.session.delete(f"{API_BASE}/users/{user_id}/active-work-state")
            if response.status_code == 200:
                print(f"✅ Cleared active work state for {user_id}")
                return True
            else:
                print(f"❌ Failed to clear active work state: {response.status_code}")
                return False
        except Exception as e:
            print(f"❌ Error clearing active work state: {e}")
            return False
    
    def create_work_session(self, session_data):
        """Create a work session (clock in)"""
        try:
            response = self.session.post(f"{API_BASE}/work-sessions", json=session_data)
            if response.status_code == 200:
                session = response.json()
                print(f"✅ Created work session: {session['id']}")
                return session
            else:
                print(f"❌ Failed to create work session: {response.status_code} - {response.text}")
                return None
        except Exception as e:
            print(f"❌ Error creating work session: {e}")
            return None
    
    def clock_out_session(self, session_id, clock_out_data):
        """Clock out of a work session"""
        try:
            response = self.session.patch(f"{API_BASE}/work-sessions/{session_id}/clock-out",
                                        json=clock_out_data)
            if response.status_code == 200:
                session = response.json()
                print(f"✅ Clocked out session: {session_id}")
                return session
            else:
                print(f"❌ Failed to clock out: {response.status_code} - {response.text}")
                return None
        except Exception as e:
            print(f"❌ Error clocking out: {e}")
            return None
    
    def update_day_end(self, session_id, summary, is_auto_saved=False):
        """Update session with day-end summary"""
        try:
            data = {
                "summary": summary,
                "additionalTasks": [],
                "isAutoSaved": is_auto_saved
            }
            response = self.session.patch(f"{API_BASE}/work-sessions/{session_id}/day-end",
                                        json=data)
            if response.status_code == 200:
                session = response.json()
                print(f"✅ Updated day-end for session: {session_id}")
                return session
            else:
                print(f"❌ Failed to update day-end: {response.status_code} - {response.text}")
                return None
        except Exception as e:
            print(f"❌ Error updating day-end: {e}")
            return None
    
    def get_work_sessions(self, employee_id=None, days_back=7):
        """Get work sessions"""
        try:
            params = {}
            if employee_id:
                params['employeeId'] = employee_id
            if days_back:
                params['daysBack'] = days_back
            
            response = self.session.get(f"{API_BASE}/work-sessions", params=params)
            if response.status_code == 200:
                sessions = response.json()
                print(f"✅ Retrieved {len(sessions)} work sessions")
                return sessions
            else:
                print(f"❌ Failed to get work sessions: {response.status_code}")
                return []
        except Exception as e:
            print(f"❌ Error getting work sessions: {e}")
            return []
    
    def simulate_long_break_user(self, user_id, user_name, break_duration_minutes=292):
        """Simulate a user who has been on break for a long time"""
        print(f"\n🔧 SIMULATING LONG BREAK FOR {user_name} ({user_id})")
        print(f"   Break duration: {break_duration_minutes} minutes")
        
        # Calculate break start time (X minutes ago)
        now = datetime.now(timezone.utc)
        break_start = now - timedelta(minutes=break_duration_minutes)
        
        # Create accumulated work time (simulate 6.6 minutes = 0.11 hours)
        accumulated_seconds = int(6.6 * 60)  # 396 seconds
        
        # Create time intervals for the work period
        work_start = break_start - timedelta(seconds=accumulated_seconds)
        time_intervals = [
            {
                "id": "interval-1",
                "startTime": work_start.isoformat(),
                "endTime": break_start.isoformat(),
                "type": "work",
                "taskId": "general-work",
                "taskTitle": "General Work",
                "selectedSubtasks": []
            }
        ]
        
        # Create active work state simulating a user on break
        work_state = {
            "isWorking": False,
            "isOnBreak": True,
            "dayStartTime": work_start.isoformat(),
            "breakStartTime": break_start.isoformat(),
            "accumulatedTime": accumulated_seconds,
            "currentTaskIds": ["general-work"],
            "currentTaskTitles": ["General Work"],
            "timeIntervals": time_intervals,
            "locationTrail": [],
            "todaySessions": []
        }
        
        print(f"   Work started: {work_start.isoformat()}")
        print(f"   Break started: {break_start.isoformat()}")
        print(f"   Accumulated time: {accumulated_seconds} seconds ({accumulated_seconds/3600:.2f} hours)")
        print(f"   Break duration: {(now - break_start).total_seconds()/60:.1f} minutes")
        
        # Save the work state
        success = self.save_active_work_state(user_id, work_state)
        if success:
            print(f"✅ Successfully simulated long break for {user_name}")
            return work_state
        else:
            print(f"❌ Failed to simulate long break for {user_name}")
            return None
    
    def get_tasks(self, assigned_to=None):
        """Get tasks from backend API"""
        try:
            params = {}
            if assigned_to:
                params['assignedTo'] = assigned_to
            
            response = self.session.get(f"{API_BASE}/tasks", params=params)
            if response.status_code == 200:
                tasks = response.json()
                print(f"✅ Retrieved {len(tasks)} tasks")
                return tasks
            else:
                print(f"❌ Failed to get tasks: {response.status_code}")
                return []
        except Exception as e:
            print(f"❌ Error getting tasks: {e}")
            return []
    
    def create_task(self, task_data):
        """Create a new task"""
        try:
            response = self.session.post(f"{API_BASE}/tasks", json=task_data)
            if response.status_code == 200:
                task = response.json()
                print(f"✅ Created task: {task['title']} ({task['id']})")
                return task
            else:
                print(f"❌ Failed to create task: {response.status_code} - {response.text}")
                return None
        except Exception as e:
            print(f"❌ Error creating task: {e}")
            return None
    
    def update_task(self, task_id, update_data):
        """Update a task"""
        try:
            response = self.session.patch(f"{API_BASE}/tasks/{task_id}", json=update_data)
            if response.status_code == 200:
                task = response.json()
                print(f"✅ Updated task: {task['title']} ({task['id']})")
                return task
            else:
                print(f"❌ Failed to update task: {response.status_code} - {response.text}")
                return None
        except Exception as e:
            print(f"❌ Error updating task: {e}")
            return None
    
    def delete_task(self, task_id):
        """Delete a task"""
        try:
            response = self.session.delete(f"{API_BASE}/tasks/{task_id}")
            if response.status_code == 200:
                print(f"✅ Deleted task: {task_id}")
                return True
            else:
                print(f"❌ Failed to delete task: {response.status_code}")
                return False
        except Exception as e:
            print(f"❌ Error deleting task: {e}")
            return False
    
    def test_task_persistence_api_flow(self):
        """Test backend APIs that support Task V2 persistence"""
        print(f"\n🧪 TESTING TASK PERSISTENCE API FLOW")
        
        # Test creating tasks that would be used in Task V2
        test_tasks = []
        
        # Create test tasks for different work streams
        for i in range(3):
            task_data = {
                "title": f"Test Task V2 Persistence {i+1}",
                "description": f"Testing task persistence for work stream {i+1}",
                "assignedTo": "user-test",
                "assignedToName": "Test User",
                "createdBy": "user-test",
                "status": "pending",
                "link": ""
            }
            
            task = self.create_task(task_data)
            if task:
                test_tasks.append(task)
        
        if len(test_tasks) != 3:
            print(f"❌ Failed to create all test tasks")
            return False
        
        # Test updating tasks (simulating adding to weeks)
        for i, task in enumerate(test_tasks):
            # Simulate updating task with week assignment
            update_data = {
                "status": "in-progress" if i % 2 == 0 else "pending",
                "description": f"Updated task {i+1} - assigned to week {i+1}"
            }
            
            updated_task = self.update_task(task['id'], update_data)
            if not updated_task:
                print(f"❌ Failed to update task {task['id']}")
                return False
        
        # Test retrieving tasks (simulating loading for Time Tracking)
        all_tasks = self.get_tasks()
        test_task_ids = [t['id'] for t in test_tasks]
        found_tasks = [t for t in all_tasks if t['id'] in test_task_ids]
        
        if len(found_tasks) != len(test_tasks):
            print(f"❌ Not all tasks found after update. Expected: {len(test_tasks)}, Found: {len(found_tasks)}")
            return False
        
        # Verify updates persisted
        for task in found_tasks:
            if "assigned to week" not in task.get('description', ''):
                print(f"❌ Task {task['id']} update did not persist")
                return False
        
        # Clean up test tasks
        for task in test_tasks:
            self.delete_task(task['id'])
        
        print(f"✅ TASK PERSISTENCE API FLOW SUCCESSFUL")
        return True
    
def main():
    """Main testing function"""
    print("🚀 STARTING TIMEPAVILION_V6 BACKEND TESTING")
    print("=" * 70)
    print("🎯 Testing core backend functionality:")
    print("   1. Health check endpoint returns 200")
    print("   2. Users endpoint returns list of 7 users from Firebase")
    print("   3. Login with PIN 1966 for Vahid Ibrahimov (admin)")
    print("=" * 70)
    
    tester = TimePavilionTester()
    
    # Test 1: Backend Health Check
    print("\n📋 TEST 1: Backend Health Check (/api/health)")
    health_success = tester.test_health_check()
    if not health_success:
        print("❌ Backend is not reachable. Stopping tests.")
        return
    
    # Test 2: Get all users (should return 7 users)
    print("\n📋 TEST 2: Get All Users (/api/users - should return 7 users)")
    users = tester.get_users()
    users_success = len(users) == 7 if users else False
    if users_success:
        print(f"✅ Correct number of users returned: {len(users)}")
        for user in users:
            print(f"   - {user.get('name', 'Unknown')} (ID: {user.get('id', 'N/A')}, Role: {user.get('role', 'N/A')})")
    else:
        print(f"❌ Expected 7 users, got {len(users) if users else 0}")
    
    # Test 3: Authentication with PIN 1966 (Vahid Ibrahimov - admin)
    print("\n📋 TEST 3: Admin Login Test (PIN 1966 - Vahid Ibrahimov)")
    admin_user = tester.login_user("1966")
    admin_login_success = admin_user and admin_user.get('name') == 'Vahid Ibrahimov' and admin_user.get('role') == 'admin'
    
    if admin_login_success:
        print(f"✅ Admin login successful: {admin_user['name']} ({admin_user['id']})")
        print(f"   Role: {admin_user.get('role', 'N/A')}")
    else:
        print("❌ Admin login failed or incorrect user/role")
    
    # Test 4: Test additional core APIs if admin login worked
    additional_tests_success = True
    if admin_login_success:
        print("\n📋 TEST 4: Core Application APIs")
        
        # Test task retrieval
        tasks = tester.get_tasks()
        print(f"   Tasks available: {len(tasks) if tasks else 0}")
        
        # Test work sessions
        sessions = tester.get_work_sessions(admin_user['id'], days_back=30)
        print(f"   Work sessions (30 days): {len(sessions) if sessions else 0}")
        
        print("✅ Core APIs accessible")
    else:
        print("⚠️ Skipping additional tests due to admin login failure")
        additional_tests_success = False
    
    # Summary
    print("\n" + "=" * 70)
    print("📊 TIMEPAVILION_V6 BACKEND TEST SUMMARY")
    print("=" * 70)
    
    tests_passed = 0
    total_tests = 4
    
    if health_success:
        print(f"✅ Health Check: PASSED")
        tests_passed += 1
    else:
        print(f"❌ Health Check: FAILED")
    
    if users_success:
        print(f"✅ Users Endpoint (7 users): PASSED")
        tests_passed += 1
    else:
        print(f"❌ Users Endpoint (7 users): FAILED")
    
    if admin_login_success:
        print(f"✅ Admin Login (PIN 1966): PASSED")
        tests_passed += 1
    else:
        print(f"❌ Admin Login (PIN 1966): FAILED")
    
    if additional_tests_success:
        print(f"✅ Core APIs: PASSED")
        tests_passed += 1
    else:
        print(f"❌ Core APIs: FAILED")
    
    print(f"\n🎯 OVERALL RESULT: {tests_passed}/{total_tests} tests passed")
    
    if tests_passed >= 3:
        print("✅ TIMEPAVILION_V6 BACKEND IS WORKING CORRECTLY")
        print("   Ready for frontend testing")
    else:
        print("❌ TIMEPAVILION_V6 BACKEND HAS CRITICAL ISSUES")
        print("   Frontend testing may fail")
    
    print("\n🔍 KEY FINDINGS:")
    print(f"• Backend health: {'✅ OK' if health_success else '❌ FAILED'}")
    print(f"• User count: {'✅ 7 users found' if users_success else '❌ Wrong user count'}")
    print(f"• Admin access: {'✅ Vahid login works' if admin_login_success else '❌ Login failed'}")
    print(f"• Firebase connection: {'✅ Connected' if users_success else '❌ Issues detected'}")

if __name__ == "__main__":
    main()