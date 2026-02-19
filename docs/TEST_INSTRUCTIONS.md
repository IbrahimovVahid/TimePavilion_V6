# Auto-Save Test Instructions - FRESH TEST

## ✅ Test Setup Complete

**Current Configuration:**
- ⏱️ Auto-save break limit: **90 minutes**
- 👤 Test User: **Vahid** (user-vahid)
- ⏰ Check interval: **Every 10 seconds** (for quick testing)

## 📊 Test Data Created:

**Work Session:**
- **Started**: 20:02:18 (109 minutes ago)
- **Worked**: 20 minutes
- **Break Started**: 20:22:18 (89 minutes ago)
- **Current Time**: 21:51:18

**Expected Behavior:**
- Auto-save will trigger in approximately **1 minute** (at 90 minutes)
- Work time of **20 minutes** should be preserved
- Session should be saved with "Auto-saved" message

## 🧪 How to Test:

### Step 1: Login & Refresh
1. Login as **Vahid**
2. Go to **Time Tracking** page
3. **Hard refresh** the page (Ctrl+Shift+R or Cmd+Shift+R)
4. Open browser console (F12) to see logs

### Step 2: Verify State Loaded
You should see:
- ☕ Break timer showing ~89 minutes
- 💼 20 minutes of accumulated work time
- Console logs showing "Break duration check" every 10 seconds

### Step 3: Wait for Auto-Save (~1 minute)
- Watch the console logs
- Every 10 seconds you'll see: "Break duration check: XXXX seconds (XX minutes)"
- When it reaches 90 minutes, you'll see:
  - 🚨 "Auto-save triggered! Break exceeded 90 minutes"
  - Toast notification: "⚠️ Session Auto-Saved - Saved 20m 0s of work"

### Step 4: Verify Saved Session
1. Scroll down to the work sessions table
2. You should see a new session with:
   - ✅ **Duration**: 20 minutes (NOT 0!)
   - ✅ **Summary**: "Auto-saved: Break exceeded 90 minutes..."
   - ✅ **Title**: "Auto-Saved Work Session (1 lap)"

3. **Click on the session** to open details dialog
4. You should see the new **Break Time Information** section with:
   - 🟡 **Amber/yellow background** (indicates auto-saved)
   - ☕ Total Break Time: ~89-90 minutes
   - 🔢 Number of Breaks: 1
   - 🏷️ "Auto-Saved" badge
   - ℹ️ Explanatory message about why it was auto-saved

## ✅ Success Criteria:

- [ ] Session saved with **20 minutes** duration (not 0)
- [ ] Toast notification shows "Saved 20m 0s of work"
- [ ] Session details show break information
- [ ] Auto-saved sessions have amber highlighting
- [ ] Break time is displayed correctly

## ❌ Failure Indicators:

- Duration is 0 or missing
- No session created
- No break information in dialog
- No auto-save notification

## 🧹 Cleanup After Testing:

```bash
cd /app/backend && python cleanup_test_break.py
```

Then refresh the Time Tracking page.

## 📝 Notes:

- Console logs every 10 seconds help you track progress
- The exact minute it triggers might vary by a few seconds
- If it doesn't trigger, check the console for errors
- Make sure you hard-refreshed the page to load the test state

---

**Current Status**: ⏳ Test data loaded, waiting for auto-save trigger (~1 minute)
