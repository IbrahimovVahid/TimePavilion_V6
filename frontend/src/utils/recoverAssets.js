// Emergency data recovery utility - MIGRATED TO FIRESTORE
import { getFirestore, collection, addDoc } from 'firebase/firestore';
// import app from '../config/firebase'; // Removed to avoid circular dependency

// Sample assets to restore in case of data loss
const sampleAssets = [
  {
    name: "Historical Building Animation",
    category: "animation",
    link: "https://example.com/building-animation",
    links: [],
    images: ["https://via.placeholder.com/400x300/3498db/ffffff?text=Building+Animation"],
    timestamp: Date.now(),
    isFavorite: false,
    purchased: false,
    asked: false,
    buyVotes: { up: [], down: [] },
    comments: []
  },
  {
    name: "Street Lamp Prop",
    category: "prop",
    link: "https://example.com/street-lamp",
    links: [],
    images: ["https://via.placeholder.com/400x300/2ecc71/ffffff?text=Street+Lamp"],
    timestamp: Date.now(),
    isFavorite: false,
    purchased: false,
    asked: false,
    buyVotes: { up: [], down: [] },
    comments: []
  },
  {
    name: "Baku Street Environment",
    category: "environment",
    link: "https://example.com/baku-street",
    links: [],
    images: ["https://via.placeholder.com/400x300/e74c3c/ffffff?text=Street+Environment"],
    timestamp: Date.now(),
    isFavorite: false,
    purchased: false,
    asked: false,
    buyVotes: { up: [], down: [] },
    comments: []
  },
  {
    name: "Historical Character",
    category: "character",
    link: "https://example.com/character",
    links: [],
    images: ["https://via.placeholder.com/400x300/f39c12/ffffff?text=Character"],
    timestamp: Date.now(),
    isFavorite: false,
    purchased: false,
    asked: false,
    buyVotes: { up: [], down: [] },
    comments: []
  }
];

export const restoreSampleData = async () => {
  try {
    const firestore = getFirestore(); // Use default app instance
    const assetsRef = collection(firestore, 'assets');

    console.log('🔄 Restoring sample assets to Firestore...');

    for (const asset of sampleAssets) {
      const docRef = await addDoc(assetsRef, asset);
      console.log(`✅ Restored: ${asset.name} (ID: ${docRef.id})`);
    }

    console.log('✅ Sample data restored successfully to Firestore!');
    return true;
  } catch (error) {
    console.error('❌ Error restoring data:', error);
    return false;
  }
};

// Export assets data for backup
export const exportAssetsToJSON = (assets) => {
  const dataStr = JSON.stringify(assets, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `assets-backup-${Date.now()}.json`;
  link.click();
  URL.revokeObjectURL(url);
};

// Import assets from JSON backup - USE BACKEND API (handles ALL sizes)
export const importAssetsFromJSON = async (jsonData) => {
  try {
    const assets = JSON.parse(jsonData);

    console.log(`🔄 Importing ${assets.length} assets via backend API...`);

    let imported = 0;
    let failed = 0;
    const errors = [];

    // Get backend URL from environment
    const backendUrl = process.env.REACT_APP_BACKEND_URL || import.meta.env.REACT_APP_BACKEND_URL;

    for (let i = 0; i < assets.length; i++) {
      const asset = assets[i];

      try {
        // Remove firebaseId if present (backend will generate new ID)
        const { firebaseId, ...assetData } = asset;

        // Ensure required fields exist
        if (!assetData.timestamp) assetData.timestamp = Date.now();
        if (!assetData.links) assetData.links = [];
        if (!assetData.buyVotes) assetData.buyVotes = { up: [], down: [] };
        if (!assetData.comments) assetData.comments = [];

        // Use backend API to save (backend handles large data)
        const response = await fetch(`${backendUrl}/api/assets/add`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(assetData)
        });

        if (!response.ok) {
          let errorMsg = `HTTP ${response.status}`;
          try {
            const errorData = await response.json();
            errorMsg = errorData.detail || errorMsg;
          } catch (e) {
            // If we can't parse JSON, use status code
          }
          throw new Error(errorMsg);
        }

        const result = await response.json();
        imported++;
        console.log(`✅ Imported: ${assetData.name || 'Unnamed'} (${imported}/${assets.length})`);

      } catch (error) {
        failed++;
        const errorMsg = error.message || String(error);
        console.error(`❌ Failed to import asset ${i + 1} (${asset.name || 'Unnamed'}):`, errorMsg);
        errors.push(`${asset.name || `Asset ${i + 1}`}: ${errorMsg}`);
      }
    }

    console.log(`✅ Import complete: ${imported}/${assets.length} imported, ${failed} failed`);

    if (failed > 0) {
      console.warn(`⚠️ Failed assets:`, errors);
    }

    return {
      success: true,
      imported,
      total: assets.length,
      failed,
      errors,
      message: `Imported ${imported} of ${assets.length} assets${failed > 0 ? ` (${failed} failed)` : ''}`
    };
  } catch (error) {
    console.error('❌ Error importing data:', error);
    throw error;
  }
};
