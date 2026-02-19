// Restore missing image data from backup JSON into Firestore
import { getFirestore, collection, doc, getDoc, updateDoc } from 'firebase/firestore';
// import app from '../config/firebase'; // Removed to avoid circular dependency

/**
 * Patches missing images into Firestore documents from backup data.
 * Only updates assets where the `images` array is empty or missing.
 *
 * @param {Array} backupData – parsed JSON array of asset objects
 * @param {Function} onProgress – optional callback({ updated, skipped, failed, current, total, name })
 * @returns {Promise<{updated: number, skipped: number, failed: number, errors: string[]}>}
 */
export const restoreAssetImages = async (backupData, onProgress) => {
    const firestore = getFirestore(); // Use default app instance
    const results = { updated: 0, skipped: 0, failed: 0, errors: [] };
    const total = backupData.length;

    for (let i = 0; i < backupData.length; i++) {
        const backupAsset = backupData[i];
        const { firebaseId, images } = backupAsset;

        if (!firebaseId || !images || images.length === 0) {
            results.skipped++;
            onProgress?.({ ...results, current: i + 1, total, name: backupAsset.name || 'Unknown' });
            continue;
        }

        try {
            const docRef = doc(firestore, 'assets', firebaseId);
            const docSnap = await getDoc(docRef);

            if (!docSnap.exists()) {
                results.skipped++;
                onProgress?.({ ...results, current: i + 1, total, name: backupAsset.name });
                continue;
            }

            const currentData = docSnap.data();

            // Only patch if current images are missing or empty
            if (!currentData.images || currentData.images.length === 0) {
                await updateDoc(docRef, { images });
                results.updated++;
                console.log(`✅ Restored images for: ${backupAsset.name} (${images.length} images)`);
            } else {
                results.skipped++;
            }
        } catch (error) {
            results.failed++;
            results.errors.push(`${backupAsset.name}: ${error.message}`);
            console.error(`❌ Failed for ${backupAsset.name}:`, error.message);
        }

        onProgress?.({ ...results, current: i + 1, total, name: backupAsset.name });
    }

    console.log(`\n🎉 Restore complete: ${results.updated} updated, ${results.skipped} skipped, ${results.failed} failed`);
    return results;
};
