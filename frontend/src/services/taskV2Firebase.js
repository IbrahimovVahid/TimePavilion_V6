import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, orderBy, onSnapshot, getFirestore } from "firebase/firestore";
import app from "../config/firebase";

// Helper to get DB instance lazily to avoid initialization errors
const getDb = () => getFirestore(app);

// Collection Names
export const COLLECTIONS = {
    WORKSTREAMS: 'taskv2_workstreams',
    TASKS: 'taskv2_tasks',
    METADATA: 'taskv2_metadata'
};

// API Methods
export const taskV2API = {
    // Workstreams
    subscribeToWorkstreams: (callback) => {
        const q = query(collection(getDb(), COLLECTIONS.WORKSTREAMS), orderBy('order', 'asc'));
        return onSnapshot(q, (snapshot) => {
            const streams = [];
            snapshot.forEach((doc) => {
                streams.push({ id: doc.id, ...doc.data() });
            });
            callback(streams);
        });
    },

    addWorkstream: async (streamData) => {
        return await addDoc(collection(getDb(), COLLECTIONS.WORKSTREAMS), streamData);
    },

    updateWorkstream: async (id, data) => {
        const ref = doc(getDb(), COLLECTIONS.WORKSTREAMS, id);
        await updateDoc(ref, data);
    },

    deleteWorkstream: async (id) => {
        await deleteDoc(doc(getDb(), COLLECTIONS.WORKSTREAMS, id));
    },

    cleanupInvalidStreams: async () => {
        const q = query(collection(getDb(), COLLECTIONS.WORKSTREAMS));
        const snapshot = await getDocs(q);
        const deletePromises = [];

        snapshot.forEach((doc) => {
            const data = doc.data();
            // Delete if title is missing, empty, or just whitespace
            if (!data.title || !data.title.trim()) {
                console.log(`🗑️ Deleting invalid stream: ${doc.id}`);
                deletePromises.push(deleteDoc(doc.ref));
            }
        });

        if (deletePromises.length > 0) {
            await Promise.all(deletePromises);
            console.log(`✅ Cleaned up ${deletePromises.length} invalid streams`);
        }
    },

    // Tasks
    subscribeToTasks: (callback) => {
        const q = query(collection(getDb(), COLLECTIONS.TASKS));
        return onSnapshot(q, (snapshot) => {
            const tasks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            callback(tasks);
        });
    },

    getAllTasks: async () => {
        const q = query(collection(getDb(), COLLECTIONS.TASKS));
        const snapshot = await getDocs(q);
        const tasks = [];
        snapshot.forEach((doc) => {
            tasks.push({ id: doc.id, ...doc.data() });
        });
        return tasks;
    },

    getAllWorkstreams: async () => {
        const q = query(collection(getDb(), COLLECTIONS.WORKSTREAMS), orderBy('order', 'asc'));
        const snapshot = await getDocs(q);
        const streams = [];
        snapshot.forEach((doc) => {
            streams.push({ id: doc.id, ...doc.data() });
        });
        return streams;
    },

    addTask: async (taskData) => {
        return await addDoc(collection(getDb(), COLLECTIONS.TASKS), taskData);
    },

    updateTask: async (id, data) => {
        const ref = doc(getDb(), COLLECTIONS.TASKS, id);
        await updateDoc(ref, data);
    },

    deleteTask: async (id) => {
        await deleteDoc(doc(getDb(), COLLECTIONS.TASKS, id));
    }
};

export default taskV2API;
