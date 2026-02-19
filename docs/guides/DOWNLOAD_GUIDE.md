# How to Download & Access Your Connectteam Clone Project

## 📥 Method 1: Download via Emergent Platform (Recommended)

### Steps:
1. **In the Emergent UI**, look for the **"Download Project"** or **"Export"** button
2. This will package your entire `/app` directory as a ZIP file
3. Extract the ZIP on your local machine
4. You'll have both `frontend` and `backend` folders

---

## 💻 Method 2: Access via VS Code (Web-based)

The link you have is for **web-based VS Code**, which lets you:
- ✅ Browse and review all files
- ✅ Edit code directly in the browser
- ✅ Copy code snippets
- ❌ Cannot download the entire project directly

### To download from VS Code Web:
1. Open the VS Code link
2. Go to **File > Download**
3. Or manually copy folders/files you need

---

## 🖥️ Method 3: Clone via GitHub (If Connected)

If your Emergent project is connected to GitHub:

```bash
git clone <your-repo-url>
cd <project-name>
```

---

## 📦 What's Included in Your Project

```
/app/
├── frontend/              # React application
│   ├── src/
│   │   ├── pages/        # Dashboard, Tasks, Schedule, TimeTracking, etc.
│   │   ├── components/   # UI components (Sidebar, etc.)
│   │   ├── context/      # AuthContext
│   │   ├── mock/         # Mock data (mockData.js)
│   │   └── hooks/        # React hooks
│   ├── package.json      # Frontend dependencies
│   └── .env              # Frontend environment variables
│
├── backend/              # FastAPI application
│   ├── server.py         # Main backend server
│   ├── requirements.txt  # Python dependencies
│   └── .env              # Backend environment variables
│
└── contracts.md          # API contracts & integration plan
```

---

## 🚀 Running Locally After Download

### Prerequisites:
- **Node.js 18+** and **yarn**
- **Python 3.9+**
- **MongoDB** (local or cloud)

### Frontend Setup:
```bash
cd frontend
yarn install
yarn start
# Runs on http://localhost:3000
```

### Backend Setup:
```bash
cd backend
pip install -r requirements.txt
python server.py
# Runs on http://localhost:8001
```

### Environment Variables:
Update these files with your local URLs:

**frontend/.env:**
```
REACT_APP_BACKEND_URL=http://localhost:8001
```

**backend/.env:**
```
MONGO_URL=mongodb://localhost:27017
DB_NAME=connecteam
```

---

## 📊 Current Status

✅ **Fully Functional Features:**
- 4-digit PIN authentication (1111=Admin, 2222=Employee)
- Dashboard with real-time stats
- Tasks management (My Tasks + Team Tasks in one view)
- Schedule management (My Schedule + Team Schedule in one view)
- Time tracking with work sessions
- Team chat & messages
- Settings page

🎨 **Recent Improvements:**
- ✅ All forms redesigned with better UI/UX
- ✅ My/Team views combined in single tables
- ✅ Improved dialogs with better spacing and styling
- ✅ Enhanced visual hierarchy
- ✅ Better color schemes and gradients

📝 **Data Status:**
- Currently using **mock data** (see `/frontend/src/mock/mockData.js`)
- Ready for backend integration (see `/app/contracts.md`)

---

## 🎯 Next Steps (If Needed)

1. **Backend Integration:** Follow `/app/contracts.md` to connect frontend to real APIs
2. **Database Setup:** Configure MongoDB and create collections
3. **Authentication:** Implement JWT and PIN hashing
4. **Testing:** Run automated tests
5. **Deployment:** Deploy to production

---

## 🆘 Need Help?

- Check `/app/contracts.md` for API documentation
- All code is well-commented
- Mock data structure mirrors real data structure for easy migration

---

## 📞 Support

If you need help with:
- Downloading the project
- Setting up locally
- Backend integration
- Deployment

Just ask! 😊
