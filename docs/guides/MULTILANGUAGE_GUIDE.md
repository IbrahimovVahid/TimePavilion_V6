# Multi-Language Implementation - Complete Guide

## ✅ COMPLETED SETUP

### 1. Infrastructure (DONE)
- i18next libraries installed
- 3 language files created (en.json, ru.json, az.json)
- i18n.js configuration file created
- LanguageSwitcher component created
- Integrated in Login page and Sidebar

### 2. Translations Available
All common UI elements are translated in all 3 files for:
- Login page
- Navigation menu
- Dashboard
- Time Tracking
- Team
- Messages  
- Tasks
- Schedule
- Settings

## 🔧 HOW TO USE IN ANY COMPONENT

### Step 1: Import the hook
```javascript
import { useTranslation } from 'react-i18next';
```

### Step 2: Use in component
```javascript
const MyComponent = () => {
  const { t } = useTranslation();
  
  return (
    <div>
      <h1>{t('dashboard.title')}</h1>
      <p>{t('common.loading')}</p>
    </div>
  );
};
```

### Step 3: Replace ALL hardcoded text
```javascript
// ❌ BEFORE:
<button>Save</button>

// ✅ AFTER:
<button>{t('common.save')}</button>
```

## 📋 PAGES TO UPDATE (To Do List)

Run this search-and-replace in each file:

### Dashboard.jsx - Replace these strings:
- "Project Command Center" → {t('dashboard.projectCommandCenter')}
- "Team Performance Analytics" → {t('dashboard.teamPerformance')}
- "Completion Rate" → {t('dashboard.completionRate')}
- "Today's Shifts" → {t('dashboard.todaysShifts')}  
- "Active Working Now" → {t('dashboard.activeWorkingNow')}
- "No team members are currently working" → {t('dashboard.noTeamWorking')}

### TimeTracking.jsx:
Already has all translations in JSON files. Need to:
1. Import: `const { t } = useTranslation();`
2. Replace all button text like:
   - "Start Work" → {t('timeTracking.startWork')}
   - "Take a Break" → {t('timeTracking.takeBreak')}
   - "Resume Work" → {t('timeTracking.resumeWork')}
   - "I'm Done for Today" → {t('timeTracking.doneForDay')}

### Team.jsx:
1. Import hook
2. Replace:
   - "Team Directory" → {t('team.title')}
   - "Administrator" → {t('team.administrator')}
   - "Team Member" → {t('team.teamMember')}
   - "Online" → {t('team.online')}
   - "Offline" → {t('team.offline')}

### Messages.jsx:
1. Import hook
2. Replace:
   - "Messages" → {t('messages.title')}
   - "Type a message..." → {t('messages.typeMessage')}
   - "New Chat" → {t('messages.newChat')}

### Tasks.jsx:
1. Import hook
2. Replace column names:
   - "To Do" → {t('tasks.toDo')}
   - "In Progress" → {t('tasks.inProgress')}
   - "Done" → {t('tasks.done')}

### Schedule.jsx:
1. Import hook
2. Replace:
   - "Schedule" → {t('schedule.title')}
   - "Add Schedule" → {t('schedule.addSchedule')}

### Settings.jsx:
1. Import hook
2. Replace:
   - "Settings" → {t('settings.title')}
   - "Change PIN" → {t('settings.changePin')}
   - "Language" → {t('settings.language')}

## 🎯 QUICK FIX FOR ALL PAGES

Run this command to see all hardcoded strings that need translation:
```bash
grep -r '"[A-Z]' /app/frontend/src/pages/*.jsx | grep -v "import" | grep -v "//"
```

## ✅ WHAT'S WORKING NOW
- Login page: ✅ Fully translated
- Sidebar navigation: ✅ Fully translated  
- Language switcher: ✅ Working globally
- Language persistence: ✅ Saves to localStorage

## 🚀 TO MAKE IT PERFECT
Each developer working on a page should:
1. Add `const { t } = useTranslation();` at top
2. Replace every `"Hardcoded Text"` with `{t('section.key')}`
3. Keys already exist in all 3 language files!

## 💡 TIP
The translation files (/locales/*.json) already have ALL the keys you need. Just use them!
