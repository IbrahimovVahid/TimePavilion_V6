import { db } from '../config/firebase';
import {
    collection,
    doc,
    setDoc,
    getDoc,
    getDocs,
    addDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    query,
    orderBy
} from 'firebase/firestore';

/**
 * Scenario Service
 * Handles all interactions with Firestore for the Scenario Editor.
 * 
 * Data Structure:
 * scenarios (collection)
 *   -> main (doc)
 *      -> phases (collection)
 *         -> {phaseId} (doc)
 *            - name, rangeLabel, etc.
 *            - characters (array of objects) - simplified for now as per current structure
 *            - environment (array of objects)
 */

const SCENARIO_ID = 'main';

// Helper to remove undefined values (Firestore doesn't like them)
const removeUndefined = (obj) => {
    if (Array.isArray(obj)) {
        return obj.map(v => removeUndefined(v));
    } else if (obj !== null && typeof obj === 'object') {
        return Object.entries(obj).reduce((acc, [k, v]) => {
            if (v !== undefined) {
                acc[k] = removeUndefined(v);
            }
            return acc;
        }, {});
    }
    return obj;
};

// Initial Seed Data (Only "At the Gate")
const AT_THE_GATE_DATA = {
    id: 1,
    name: "At the Gate",
    rangeLabel: "Position 01",
    description: "Phaeton standing at stone gate entrance. Early morning, oil field atmosphere.",
    characters: [
        {
            id: "c1",
            name: "İsrafil",
            role: "Driver",
            placement: "Driver seat",
            status: "done",
            assignee: "Anar",
            link: "https://drive.google.com/file/123",
            repeatsFrom: null,
            notes: "",
            animations: [
                { id: "a1", name: "Idle sitting", loop: true, status: "done", duration: 10, type: 'self' },
                { id: "a2", name: "Check reins", loop: false, status: "done", duration: 3, type: 'self' },
                { id: "a3", name: "Look around", loop: false, status: "done", duration: 5, type: 'self' },
            ],
            cues: [],
        },
        {
            id: "c2",
            name: "At_01",
            role: "Left Horse",
            placement: "Front left of phaeton",
            status: "in-progress",
            assignee: "Rufat",
            link: "",
            repeatsFrom: null,
            notes: "",
            animations: [
                { id: "a4", name: "Idle standing", loop: true, status: "done", duration: 10, type: 'self' },
                { id: "a5", name: "Move head side to side", loop: false, status: "in-progress", duration: 4, type: 'self' },
                { id: "a6", name: "Ear twitch", loop: true, status: "todo", type: 'self' },
                { id: "a7", name: "Tail swish", loop: true, status: "todo", type: 'self' },
            ],
            cues: [
                {
                    id: "q1",
                    type: "environment",
                    refId: "e1",
                    label: "React to oil-well ambience",
                    when: "during",
                    status: "todo",
                },
            ],
        },
        {
            id: "c3",
            name: "At_02",
            role: "Right Horse",
            placement: "Front right of phaeton",
            status: "in-progress",
            assignee: "Rufat",
            link: "",
            repeatsFrom: null,
            notes: "",
            animations: [
                { id: "a9", name: "Idle standing", loop: true, status: "done", duration: 10, type: 'self' },
                { id: "a10", name: "Paw ground", loop: false, status: "in-progress", duration: 2, type: 'self' },
                { id: "a11", name: "Shake head", loop: false, status: "todo", type: 'self' },
            ],
            cues: [],
        },
        {
            id: "c4",
            name: "İşçi_01",
            role: "Worker",
            placement: "20–30m left, near oil well",
            status: "todo",
            assignee: "",
            link: "",
            repeatsFrom: null,
            notes: "",
            animations: [
                { id: "a12", name: "Crouch near toolbox", loop: false, status: "todo", type: 'self' },
                { id: "a13", name: "Pick up tool", loop: false, status: "todo", type: 'self' },
                { id: "a14", name: "Work on equipment", loop: true, status: "todo", type: 'self' },
            ],
            cues: [],
        },
    ],
    environment: [
        {
            id: "e1",
            name: "Oil wells ambient",
            type: "sound",
            description: "Continuous creaking sounds",
            status: "todo",
        },
        {
            id: "e2",
            name: "Morning atmosphere",
            type: "lighting",
            description: "Cold blue morning light",
            status: "todo",
        },
        {
            id: "e3",
            name: "Distant smoke",
            type: "particles",
            description: "Smoke from oil wells",
            status: "todo",
            link: "",
        },
    ],
    positions: [],
    dialogue: [],
};

const scenarioService = {
    /**
     * Initializes the DB with the seed data if it doesn't exist.
     * This ensures we start with a clean state based on "At the Gate".
     */
    async initialize() {
        try {
            const scenarioRef = doc(db, 'scenarios', SCENARIO_ID);
            const scenarioSnap = await getDoc(scenarioRef);

            if (!scenarioSnap.exists()) {
                console.log("🌱 Seeding initial scenario data...");
                // Create the main document
                await setDoc(scenarioRef, {
                    name: "Main Scenario",
                    createdAt: new Date().toISOString()
                });

                // Create the first phase
                const phaseRef = doc(collection(scenarioRef, 'phases')); // Auto ID
                // We use setDoc with a specific ID if we wanted, but auto-ID is fine for new items.
                // However, to keep it simple and consistent, we'll try to use 'phase_1' for the first one.
                const firstPhaseRef = doc(db, 'scenarios', SCENARIO_ID, 'phases', '1');

                const cleanData = removeUndefined(AT_THE_GATE_DATA);
                await setDoc(firstPhaseRef, cleanData);
                console.log("✅ Seed complete: 'At the Gate' phase created.");
            } else {
                console.log("ℹ️ Scenario already exists, skipping seed.");
            }
        } catch (error) {
            console.error("❌ Error initializing scenario data:", error);
        }
    },

    /**
     * Subscribes to the list of phases.
     * @param {function} callback - Function to call with array of phases
     */
    subscribeToPhases(callback) {
        const phasesRef = collection(db, 'scenarios', SCENARIO_ID, 'phases');
        // Order by ID for now since we used numeric IDs in seed, 
        // but typically we'd use a 'order' field.
        // For string IDs, this might sort alphabetically.
        const q = query(phasesRef);

        return onSnapshot(q, (snapshot) => {
            const phases = [];
            snapshot.forEach((doc) => {
                phases.push({ id: doc.id, ...doc.data() });
            });
            // Sort by 'order' field if available, fallback to ID or creation
            phases.sort((a, b) => (a.order || 0) - (b.order || 0));
            // Fallback: If orders are equal (e.g. 0), sort by ID
            if (phases.length > 1 && phases[0].order === phases[1].order) {
                phases.sort((a, b) => String(a.id).localeCompare(String(b.id)));
            }
            callback(phases);
        }, (error) => {
            console.error("Error fetching phases:", error);
        });
    },

    /**
     * Updates a specific phase (e.g., adding/modifying characters).
     * Note: Since we store characters as an array inside the phase doc,
     * we update the entire phase or specific fields.
     */
    async updatePhase(phaseId, data) {
        const phaseRef = doc(db, 'scenarios', SCENARIO_ID, 'phases', String(phaseId));
        const cleanData = removeUndefined(data);
        await updateDoc(phaseRef, cleanData);
    },

    /**
     * Batch update phase orders
     * @param {Array} phases - Array of phase objects with updated 'order' property
     */
    async updatePhaseOrder(phases) {
        // We use a batch write for atomicity
        // Actually, db is the Firestore instance. 'writeBatch' is the function.
        // We need to import writeBatch if we want to use it, or just use Promise.all.
        // Let's use Promise.all for simplicity unless we import writeBatch from firebase/firestore.
        // The file already imports many things, let's assume we can just do parallel updates.

        const updates = phases.map(p => {
            const phaseRef = doc(db, 'scenarios', SCENARIO_ID, 'phases', String(p.id));
            return updateDoc(phaseRef, { order: p.order });
        });

        await Promise.all(updates);
    },

    /**
     * Adds a new phase.
     */
    async addPhase(phaseData) {
        const phasesRef = collection(db, 'scenarios', SCENARIO_ID, 'phases');

        // Ensure numeric ID for sorting
        const snapshot = await getDocs(phasesRef);
        const count = snapshot.size;

        // Calculate new order
        let maxOrder = 0;
        snapshot.forEach(doc => {
            const d = doc.data();
            if (d.order && d.order > maxOrder) maxOrder = d.order;
        });

        const newId = String(count + 1 + Date.now()); // safe unique string id

        const docRef = doc(phasesRef, newId);
        // Sanitize data
        const cleanData = removeUndefined(phaseData);

        // Assign order
        await setDoc(docRef, { ...cleanData, id: newId, order: maxOrder + 1 });
        return newId;
    },

    /**
     * Delete a phase
     */
    async deletePhase(phaseId) {
        const phaseRef = doc(db, 'scenarios', SCENARIO_ID, 'phases', String(phaseId));
        await deleteDoc(phaseRef);
    }
};

export default scenarioService;
