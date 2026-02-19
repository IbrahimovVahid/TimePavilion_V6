// Clean Restore: Delete all assets from Firestore, then re-import from backup JSON
import { getFirestore, collection, getDocs, writeBatch, doc, setDoc } from 'firebase/firestore';
// import app from '../config/firebase'; // Removed to avoid circular dependency

/**
 * Deletes ALL documents from the 'assets' collection, then imports
 * every asset from backupData using the original firebaseId as the doc ID.
 *
 * @param {Array} backupData – parsed JSON array of asset objects (each must have firebaseId)
 * @param {Function} onProgress – optional callback({ phase, current, total, name })
 * @returns {Promise<{deleted: number, imported: number, failed: number, errors: string[]}>}
 */
export const cleanRestoreAssets = async (backupData, onProgress) => {
    const firestore = getFirestore(); // Use default app instance
    const assetsCol = collection(firestore, 'assets');
    const results = { deleted: 0, imported: 0, failed: 0, errors: [] };

    // ── Phase 1: Delete all existing assets ──────────────────────────
    onProgress?.({ phase: 'delete', current: 0, total: 0, name: 'Counting existing assets…' });

    const snapshot = await getDocs(assetsCol);
    const totalToDelete = snapshot.size;

    if (totalToDelete > 0) {
        // Firestore batches support max 500 operations
        const BATCH_SIZE = 500;
        let deleted = 0;
        let batch = writeBatch(firestore);
        let opsInBatch = 0;

        for (const docSnap of snapshot.docs) {
            batch.delete(docSnap.ref);
            opsInBatch++;
            deleted++;

            if (opsInBatch >= BATCH_SIZE) {
                await batch.commit();
                batch = writeBatch(firestore);
                opsInBatch = 0;
            }

            if (deleted % 10 === 0 || deleted === totalToDelete) {
                onProgress?.({ phase: 'delete', current: deleted, total: totalToDelete, name: `Deleted ${deleted}/${totalToDelete}` });
            }
        }

        // Commit remaining
        if (opsInBatch > 0) {
            await batch.commit();
        }

        results.deleted = deleted;
        console.log(`🗑️  Deleted ${deleted} existing assets`);
    } else {
        console.log('🗑️  No existing assets to delete');
    }

    // ── Phase 2: Import from backup ──────────────────────────────────
    const totalToImport = backupData.length;

    for (let i = 0; i < totalToImport; i++) {
        const asset = backupData[i];
        const { firebaseId, ...data } = asset;

        if (!firebaseId) {
            results.failed++;
            results.errors.push(`Asset index ${i} (${asset.name || 'Unnamed'}): missing firebaseId`);
            continue;
        }

        try {
            // Write with original firebaseId as Firestore doc ID
            const docRef = doc(firestore, 'assets', firebaseId);
            await setDoc(docRef, data);
            results.imported++;

            if ((i + 1) % 5 === 0 || i + 1 === totalToImport) {
                onProgress?.({ phase: 'import', current: i + 1, total: totalToImport, name: asset.name || 'Unnamed' });
            }
        } catch (error) {
            results.failed++;
            results.errors.push(`${asset.name || 'Unnamed'}: ${error.message}`);
            console.error(`❌ Failed: ${asset.name}`, error.message);
        }
    }

    console.log(`\n🎉 Clean restore complete: ${results.deleted} deleted, ${results.imported} imported, ${results.failed} failed`);
    return results;
};
