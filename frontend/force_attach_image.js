
const { initializeApp } = require('firebase/app');
const { getFirestore, doc, updateDoc, arrayUnion, getDocs, collection } = require('firebase/firestore');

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

async function forceAttach() {
    console.log("Searching for 'Model' task...");
    const tasksRef = collection(db, 'taskv2_tasks');
    const snapshot = await getDocs(tasksRef);
    const task = snapshot.docs.find(d => d.data().title?.includes('Model'));

    if (!task) {
        console.error("Task not found!");
        return;
    }

    console.log(`Found task: ${task.id} (${task.data().title})`);

    const dummyImage = "https://via.placeholder.com/150";

    const newAttachment = {
        url: dummyImage,
        name: "FORCE_TEST_IMAGE.png",
        uploadedBy: "Debug Script",
        uploadedAt: new Date().toISOString()
    };

    console.log("Writing attachment to Firestore...");
    await updateDoc(doc(db, 'taskv2_tasks', task.id), {
        attachments: arrayUnion(newAttachment),
        updatedAt: new Date().toISOString()
    });

    console.log("SUCCESS: Written 'FORCE_TEST_IMAGE.png' to task.");
    console.log("Please check the UI now.");
}

forceAttach().catch(console.error);
