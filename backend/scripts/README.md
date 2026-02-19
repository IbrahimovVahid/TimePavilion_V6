# Backend Scripts

This folder contains utility scripts, migrations, and setup files that are not part of the main application runtime.

## 📁 Folder Structure

### `/migrations/`
One-time migration and cleanup scripts that were used to fix or migrate data:
- `clean_all_location_trails.py` - Cleanup script for location trail data
- `clean_default_sf_locations.py` - Removed default San Francisco coordinates from database
- `fix_old_sessions_duration.py` - Fixed negative duration values in old work sessions
- `migrate_files_to_correct_location.py` - Migrated files to correct Firebase Storage location
- `migrate_location_trails.py` - Migrated location trail data structure
- `migrate_task_dates.py` - Migrated task date formats
- `restore_original_azerbaijan_times.py` - Restored correct timezone data

### `/setup/`
Initial database setup and configuration scripts:
- `init_db.py` - Initialize database with default users and data
- `init_firestore.py` - Setup Firestore collections and indexes
- `init_task_statuses.py` - Initialize task status types
- `init_team_chat.py` - Setup default team chat

### `/tests/`
Test utility scripts:
- `setup_test_user_break.py` - Create test user with active break state

### `/`
- `server_mongodb_backup.py` - Backup version of server (MongoDB implementation)

## ⚠️ Important Notes

- These scripts are **NOT** required for the application to run
- Migration scripts should only be run once and are kept for reference
- Setup scripts can be run to reset/initialize the database
- The main application only needs `/app/backend/server.py`

## 🚀 Running Scripts

To run any script:
```bash
cd /app/backend/scripts
python migrations/script_name.py
# or
python setup/script_name.py
```
