# Auto-Save Break Test Instructions

## What Was Changed:
1. ✅ Auto-save break limit changed from **3 hours** to **90 minutes**
2. ✅ Test scenario created for Vahid's account

## Test Scenario Setup:
- **User**: Vahid (user-vahid)
- **Work Time**: 20 minutes accumulated
- **Break Time**: 89 minutes elapsed (will trigger auto-save in ~1 minute)
- **Location**: Baku, Azerbaijan (40.409264, 49.867092)

## How to Test:

### Step 1: Login as Vahid
- Go to Time Tracking page
- The test state should load automatically from Firebase

### Step 2: Wait for Auto-Save
- Wait approximately 1 minute
- Auto-save should trigger automatically
- You should see a notification: "⚠️ Session Auto-Saved - Saved 20m 0s of work. Break exceeded 90 minutes."

### Step 3: Verify the Saved Data
- Check that a new work session was created
- **IMPORTANT**: Verify the session shows **20 minutes** of duration
- Check the summary says: "Auto-saved: Break exceeded 90 minutes. Please add detailed summary later."

### Step 4: Cleanup After Testing
Run the cleanup script to remove test data:
```bash
cd /app/backend && python cleanup_test_break.py
```

## Manual Cleanup (if needed):
If the auto-save doesn't trigger or you want to reset manually:
```bash
# Clear Vahid's test state
cd /app/backend && python cleanup_test_break.py

# Vahid should refresh the Time Tracking page after cleanup
```

## What to Look For:
✅ **SUCCESS**: Session saved with 20 minutes duration
❌ **FAILURE**: Session saved with 0 minutes or duration is missing

## Note:
This is a TEMPORARY test setup. After verifying the fix works, run the cleanup script to remove the test data.
