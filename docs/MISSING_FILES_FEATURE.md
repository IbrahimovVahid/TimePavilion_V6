# Missing Files Detection Feature

## Date: November 2025

## Overview
Added automatic detection and warning system for work sessions that are missing uploaded files. This helps managers identify when employees forget to upload files during auto-saved sessions.

## Feature Details

### Detection Logic
**Sessions flagged as "Missing Files":**
- Duration ≥ 30 minutes (0.5 hours)
- No files uploaded (`files` array empty AND no `fileUrl`)
- Within last 30 days

**Why 30 minutes threshold?**
- Short sessions (<30 min) may not require file uploads
- Longer sessions typically involve work that should have deliverables/files

### Backend Implementation

**Endpoint**: `GET /api/work-sessions/team-overview-stats`

**New Field Added**: `sessionsMissingFiles` (integer)

**Calculation** (`/app/backend/server.py`):
```python
# Check if session is missing files
files = session.get('files', [])
has_files = (files and len(files) > 0) or session.get('fileUrl')

# Flag if: duration >= 0.5 hours AND no files
if duration >= 0.5 and not has_files:
    employee_stats[employee_id]['sessionsMissingFiles'] += 1
```

### Frontend Display

#### 1. Team Work Overview Table
**Warning Badge in Employee Name Column:**
- Shows red badge: "🔴 X Missing Files"
- Only appears if employee has sessions missing files
- Badge is visible immediately in the table

**Implementation** (`/app/frontend/src/pages/TimeTracking.jsx`):
```jsx
{memberStats.sessionsMissingFiles > 0 && (
  <Badge variant="destructive" className="text-xs">
    <AlertCircle className="w-3 h-3 mr-1" />
    {memberStats.sessionsMissingFiles} Missing Files
  </Badge>
)}
```

#### 2. Team Member Sessions Dialog
**Orange Badge on Individual Sessions:**
- Shows "🟠 Missing File" badge on each problematic session
- Appears next to "No Summary" badge (if applicable)
- Clear visual indicator which specific sessions need files

**Implementation**:
```jsx
{session.duration >= 0.5 && !hasFiles && (
  <Badge variant="destructive" className="text-xs bg-orange-500">
    <Upload className="w-3 h-3 mr-1" />
    Missing File
  </Badge>
)}
```

## User Experience

### Workflow
1. **Manager views Team Work Overview table**
2. **Sees red badge** on employee name: "2 Missing Files"
3. **Clicks on employee row** to view sessions
4. **Dialog opens** showing all sessions
5. **Orange "Missing File" badges** highlight which specific sessions need files
6. **Manager can follow up** with employee about those specific sessions

### Visual Indicators
- **Red Badge (Table)**: Quick overview, shows total count
- **Orange Badge (Dialog)**: Specific sessions that need attention
- **Alert Icon**: Universal symbol for required action

## Example Scenarios

### Scenario 1: Auto-Saved Session
- Employee working 2 hours
- Session auto-saves every 90 minutes
- Employee forgets to upload file
- **System flags**: "Missing File" badge appears
- **Manager action**: Follows up with employee

### Scenario 2: Short Meeting
- Employee logs 15-minute meeting
- No file uploaded
- **System action**: No flag (below 30-min threshold)
- **Reason**: Short sessions may not need files

### Scenario 3: All Files Uploaded
- Employee works 3 hours
- Uploads file before "Done for Today"
- **System action**: No badge shown
- **Status**: ✅ Compliant

## Technical Details

### Data Flow
1. **Backend**: Scans all sessions in last 30 days
2. **Backend**: Counts sessions (>30 min) without files per employee
3. **API**: Returns count in `sessionsMissingFiles` field
4. **Frontend**: Displays badges based on count
5. **Dialog**: Checks individual session criteria for highlighting

### Performance
- **Calculation**: Server-side (efficient)
- **Single API call**: `/api/work-sessions/team-overview-stats`
- **No extra requests**: Reuses existing session data
- **Cached**: Updates every page load or refresh

## Testing

### Test Cases
1. ✅ Session >30 min, no file → Shows badge
2. ✅ Session >30 min, has file → No badge
3. ✅ Session <30 min, no file → No badge
4. ✅ Multiple sessions missing files → Shows correct count
5. ✅ Badge appears in table and dialog
6. ✅ Click employee → Dialog highlights specific sessions

### Test Data (From Backend)
- Samira: 2 sessions missing files
- Rahman: 11 sessions missing files
- Farid: 4 sessions missing files

## Benefits

### For Managers
- ✅ Quick visual identification of incomplete work
- ✅ Easy to follow up with specific employees
- ✅ Ensures work deliverables are documented
- ✅ Prevents lost work or missing documentation

### For Employees
- ✅ Clear indication of what needs to be uploaded
- ✅ Prevents forgetting to upload files
- ✅ Maintains work quality standards
- ✅ Easy to see which sessions need attention

## Future Enhancements

### Possible Improvements
1. **Email Notifications**: Auto-email employees about missing files
2. **Upload Prompt**: Show upload dialog when opening flagged session
3. **Threshold Configuration**: Allow admin to set 30-min threshold
4. **Grace Period**: Don't flag sessions from today (give time to upload)
5. **File Type Rules**: Flag missing specific file types (e.g., must upload .pdf for reports)
6. **Deadline Reminders**: Remind employees X days after session

## Configuration

### Current Settings
- **Minimum Duration**: 0.5 hours (30 minutes)
- **Look-back Period**: 30 days
- **Badge Color**: Red (table), Orange (dialog)
- **Icon**: AlertCircle (table), Upload (dialog)

### To Change Threshold
Edit backend `/app/backend/server.py` line ~1320:
```python
if duration >= 0.5 and not has_files:  # Change 0.5 to desired hours
```

## Files Modified

### Backend
- `/app/backend/server.py`
  - Added `sessionsMissingFiles` calculation
  - Added file detection logic

### Frontend
- `/app/frontend/src/pages/TimeTracking.jsx`
  - Added `sessionsMissingFiles` to state
  - Added table badge display
  - Added dialog badge highlighting

## Summary

This feature provides automatic quality control for work sessions by flagging when files are missing from substantial work periods. It gives managers visibility into compliance and helps employees remember to upload required documentation.

**Key Metrics:**
- Detection: Automatic
- Visibility: Immediate
- Actionable: Specific sessions highlighted
- Non-intrusive: Only appears when needed
