
const { initializeApp } = require('firebase/app');
const { getFirestore, collection, getDocs } = require('firebase/firestore');

// Use the config we verified
const firebaseConfig = {
    apiKey: "AIzaSyArb5Bmm46rIwmtcCZ1_lJ0IoK34G8Ic_Y",
    projectId: "timepavilion-1ee14",
    authDomain: "timepavilion-1ee14.firebaseapp.com",
    databaseURL: "https://timepavilion-1ee14-default-rtdb.europe-west1.firebasedatabase.app",
    storageBucket: "timepavilion-1ee14.firebasestorage.app",
    messagingSenderId: "672742471053",
    appId: "1:672742471053:web:0c3fbec022d27e1f0bb9c4"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function inspectTask() {
    console.log("Fetching tasks...");
    const tasksRef = collection(db, 'taskv2_tasks');
    const snapshot = await getDocs(tasksRef);

    if (snapshot.empty) {
        console.log("No tasks found.");
        return;
    }

    // Find the "Model" task
    const task = snapshot.docs.find(d => d.data().title?.includes('Model'));
    if (!task) {
        console.log("Could not find 'Model' task.");
        return;
    }

    const data = task.data();
    console.log("--- Task Data: " + task.id + " (" + data.title + ") ---");
    console.log("Attachments:", JSON.stringify(data.attachments, null, 2));
    console.log("Subtasks:", JSON.stringify(data.subtasks, null, 2));

    // Check if there are any other fields that might look like attachments
    const keys = Object.keys(data);
    const potentialFiles = keys.filter(k => k.toLowerCase().includes('file') || k.toLowerCase().includes('image') || k.toLowerCase().includes('attach'));
    console.log("Potential File Fields:", potentialFiles);
}

inspectTask().catch(console.error);
