import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { getFirestore, collection, onSnapshot } from 'firebase/firestore';
import app from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import Sidebar from '../components/Sidebar';
import { Search, Plus, MoreVertical, Edit, Trash2, Link as LinkIcon, X, Star, ArrowUpDown, Download, Upload, RefreshCw, Loader2, DollarSign, MessageCircle, ThumbsUp, ThumbsDown, Send } from 'lucide-react';
import { restoreSampleData, exportAssetsToJSON, importAssetsFromJSON } from '../utils/recoverAssets';
import { restoreAssetImages } from '../utils/restoreAssetImages';
import { cleanRestoreAssets } from '../utils/cleanRestoreAssets';
import { useToast } from '../hooks/use-toast';
import { assetAPI } from '../services/api';

const AssetLibrary = () => {
  const { user } = useAuth();
  const { toast } = useToast();

  // Check if user is admin or Vahid
  const isAdmin = useMemo(() => {
    return user?.role === 'admin' || user?.name?.toLowerCase().includes('vahid');
  }, [user]);

  const [assets, setAssets] = useState([]);
  const [currentFilter, setCurrentFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [currentDetailImageIndex, setCurrentDetailImageIndex] = useState(0);
  const [currentImageIndices, setCurrentImageIndices] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadingMessage, setLoadingMessage] = useState('Initializing...');
  const [isSaving, setIsSaving] = useState(false);
  const [sortBy, setSortBy] = useState('newest'); // newest, oldest, a-z, z-a, favorites
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [recentDeletions, setRecentDeletions] = useState([]);
  const [pendingOperations, setPendingOperations] = useState([]); // Track pending operations
  const [selectedAssets, setSelectedAssets] = useState([]); // For multi-select
  const [isSelectionMode, setIsSelectionMode] = useState(false); // Toggle selection mode
  const [commentText, setCommentText] = useState(''); // Comment input
  const [showVotingModal, setShowVotingModal] = useState(false); // Voting modal

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    link: '',
    links: [{ url: '', label: 'Main Link' }],
    images: []
  });

  const [editFormData, setEditFormData] = useState({
    firebaseId: '',
    id: '',
    name: '',
    category: '',
    link: '',
    links: [{ url: '', label: 'Main Link' }],
    existingImages: [],
    newImages: []
  });

  // Migrated to Firestore - no longer need database variable

  // Update selectedAsset when assets array changes (real-time sync)
  useEffect(() => {
    if (selectedAsset && showDetailModal) {
      const updatedAsset = assets.find(a => a.firebaseId === selectedAsset.firebaseId);
      if (updatedAsset) {
        setSelectedAsset(updatedAsset);
      }
    }
  }, [assets, showDetailModal]);

  // Debounce search term for better performance
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Check for completed pending operations
  useEffect(() => {
    if (pendingOperations.length === 0) return;

    pendingOperations.forEach(operation => {
      if (operation.type === 'add') {
        // Check if asset with this name appeared
        const found = assets.find(a => a.name === operation.name);
        if (found) {
          // Asset appeared! Show success
          toast({
            title: "✅ Saved!",
            description: `"${operation.name}" has been added`,
            duration: 3000,
          });

          // Remove from pending
          setPendingOperations(prev => prev.filter(op => op.id !== operation.id));
        }
      } else if (operation.type === 'update') {
        // Check if asset was updated (check timestamp or just wait a bit)
        const found = assets.find(a => a.name === operation.name);
        if (found) {
          toast({
            title: "✅ Updated!",
            description: `"${operation.name}" has been updated`,
            duration: 3000,
          });
          setPendingOperations(prev => prev.filter(op => op.id !== operation.id));
        }
      } else if (operation.type === 'delete') {
        // Check if asset disappeared
        const found = assets.find(a => a.firebaseId === operation.firebaseId);
        if (!found) {
          toast({
            title: "✅ Deleted!",
            description: `"${operation.name}" has been removed`,
            duration: 3000,
          });
          setPendingOperations(prev => prev.filter(op => op.id !== operation.id));
        }
      }
    });
  }, [assets, pendingOperations, toast]);

  // Initialize Firestore listener (MIGRATED FROM REALTIME DB)
  useEffect(() => {
    const firestore = getFirestore(app);
    console.log('🚀 AssetLibrary mounted - USING FIRESTORE');

    setLoadingMessage('Connecting to Firestore...');
    setIsLoading(true);

    // Set up Firestore listener (MIGRATED FROM REALTIME DB)
    const assetsRef = collection(firestore, 'assets');

    const unsubscribe = onSnapshot(assetsRef, (snapshot) => {
      const assetsArray = [];

      snapshot.forEach((doc) => {
        assetsArray.push({
          ...doc.data(),
          firebaseId: doc.id  // Use Firestore document ID
        });
      });

      assetsArray.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setAssets(assetsArray);
      setIsLoading(false);
      console.log(`✅ Firestore sync complete: ${assetsArray.length} assets loaded`);
    }, (error) => {
      console.error('❌ Firestore error:', error);
      setIsLoading(false);
      toast({
        title: 'Connection Error',
        description: 'Could not connect to Firestore. Please refresh.',
        variant: 'destructive'
      });
    });

    return () => {
      console.log('🔄 Component unmounting');
      unsubscribe();
    };
  }, []);

  // Preload all asset images as soon as data arrives from Firestore
  useEffect(() => {
    if (assets.length === 0) return;
    const urls = new Set();
    assets.forEach(asset => {
      const imgs = asset.images && asset.images.length > 0
        ? asset.images
        : asset.image ? [asset.image] : asset.imageUrl ? [asset.imageUrl] : [];
      imgs.forEach(url => urls.add(url));
    });
    urls.forEach(url => {
      const img = new Image();
      img.src = url;
    });
    console.log(`🖼️ Preloading ${urls.size} images`);
  }, [assets]);

  // Handle image upload
  const handleImageUpload = useCallback((e, isEdit = false) => {
    const files = Array.from(e.target.files);

    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (isEdit) {
          setEditFormData(prev => ({
            ...prev,
            newImages: [...prev.newImages, event.target.result]
          }));
        } else {
          setFormData(prev => ({
            ...prev,
            images: [...prev.images, event.target.result]
          }));
        }
      };
      reader.readAsDataURL(file);
    });
  }, []);

  // Remove image
  const removeImage = (index, isEdit = false) => {
    if (isEdit) {
      setEditFormData(prev => ({
        ...prev,
        newImages: prev.newImages.filter((_, i) => i !== index)
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        images: prev.images.filter((_, i) => i !== index)
      }));
    }
  };

  const removeExistingImage = (index) => {
    setEditFormData(prev => ({
      ...prev,
      existingImages: prev.existingImages.filter((_, i) => i !== index)
    }));
  };

  // Add link to form
  const addLink = (isEdit = false) => {
    if (isEdit) {
      setEditFormData(prev => ({
        ...prev,
        links: [...prev.links, { url: '', label: '' }]
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        links: [...prev.links, { url: '', label: '' }]
      }));
    }
  };

  // Remove link from form
  const removeLink = (index, isEdit = false) => {
    if (isEdit) {
      setEditFormData(prev => ({
        ...prev,
        links: prev.links.filter((_, i) => i !== index)
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        links: prev.links.filter((_, i) => i !== index)
      }));
    }
  };

  // Update link in form
  const updateLink = (index, field, value, isEdit = false) => {
    if (isEdit) {
      setEditFormData(prev => ({
        ...prev,
        links: prev.links.map((link, i) =>
          i === index ? { ...link, [field]: value } : link
        )
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        links: prev.links.map((link, i) =>
          i === index ? { ...link, [field]: value } : link
        )
      }));
    }
  };

  // Save new asset (via backend API - SECURE)
  const saveAsset = async () => {
    if (isSaving) return; // Prevent double-click

    if (!formData.name || !formData.category) {
      alert('Please fill in name and category');
      return;
    }

    // Check if at least one link has a URL
    const hasValidLink = formData.links.some(link => link.url && link.url.trim() !== '');
    if (!hasValidLink) {
      alert('Please add at least one link URL');
      return;
    }

    if (formData.images.length === 0) {
      alert('Please upload at least one image');
      return;
    }

    setIsSaving(true);

    const maxId = assets.length > 0 ? Math.max(...assets.map(a => a.id)) : 300;

    // Filter out empty links
    const validLinks = formData.links.filter(link => link.url.trim() !== '');

    const newAsset = {
      id: maxId + 1,
      name: formData.name,
      category: formData.category,
      images: formData.images,
      link: validLinks.length > 0 ? validLinks[0].url : formData.link, // Keep first link as main
      links: validLinks,
      timestamp: Date.now(),
      isFavorite: false
    };

    const operationId = `add-${Date.now()}`;
    const assetName = newAsset.name;

    // Close modal immediately
    closeModal();

    // Add to pending operations
    setPendingOperations(prev => [...prev, { id: operationId, type: 'add', name: assetName }]);

    // Show loading toast
    toast({
      title: "💾 Saving asset...",
      description: `"${assetName}" is being added`,
      duration: 20000, // 20 seconds
    });

    // Save via backend API (SECURE)
    try {
      const backendUrl = process.env.REACT_APP_BACKEND_URL || import.meta.env.REACT_APP_BACKEND_URL;
      const response = await fetch(`${backendUrl}/api/assets/add`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(newAsset)
      });

      if (!response.ok) {
        throw new Error('Failed to save asset');
      }

      const result = await response.json();
      console.log('✅ Asset saved via backend:', result);

      // Wait for asset to appear in the list (will be removed by useEffect)
      // The success toast will be shown when asset appears
    } catch (error) {
      console.error('❌ Error saving asset:', error);

      // Remove from pending
      setPendingOperations(prev => prev.filter(op => op.id !== operationId));

      // Show error toast
      toast({
        title: "❌ Error",
        description: `Failed to save "${assetName}". Please try again.`,
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Save edited asset (via backend API - SECURE)
  const saveEditedAsset = async () => {
    if (isSaving) return; // Prevent double-click

    if (!editFormData.name || !editFormData.category) {
      alert('Please fill in name and category');
      return;
    }

    // Check if at least one link has a URL
    const hasValidLink = editFormData.links.some(link => link.url && link.url.trim() !== '');
    if (!hasValidLink) {
      alert('Please add at least one link URL');
      return;
    }

    const allImages = [...editFormData.existingImages, ...editFormData.newImages];

    if (allImages.length === 0) {
      alert('Please have at least one image');
      return;
    }

    setIsSaving(true);

    // Filter out empty links
    const validLinks = editFormData.links.filter(link => link.url.trim() !== '');

    const updatedAsset = {
      id: editFormData.id,
      name: editFormData.name,
      category: editFormData.category,
      images: allImages,
      link: validLinks.length > 0 ? validLinks[0].url : editFormData.link,
      links: validLinks,
      timestamp: Date.now(),
      isFavorite: assets.find(a => a.firebaseId === editFormData.firebaseId)?.isFavorite || false
    };

    const operationId = `update-${Date.now()}`;
    const assetName = updatedAsset.name;

    // Close modal immediately
    closeEditModal();

    // Add to pending operations
    setPendingOperations(prev => [...prev, { id: operationId, type: 'update', name: assetName }]);

    // Show loading toast
    toast({
      title: "💾 Updating asset...",
      description: `"${assetName}" is being updated`,
      duration: 20000,
    });

    // Update via backend API (SECURE)
    try {
      const backendUrl = process.env.REACT_APP_BACKEND_URL || import.meta.env.REACT_APP_BACKEND_URL;
      const response = await fetch(`${backendUrl}/api/assets/update/${editFormData.firebaseId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updatedAsset)
      });

      if (!response.ok) {
        throw new Error('Failed to update asset');
      }

      const result = await response.json();
      console.log('✅ Asset updated via backend:', result);
    } catch (error) {
      console.error('❌ Error updating asset:', error);

      // Remove from pending
      setPendingOperations(prev => prev.filter(op => op.id !== operationId));

      toast({
        title: "❌ Error",
        description: `Failed to update "${assetName}". Please try again.`,
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Delete asset with double confirmation and rate limiting (via backend API - SECURE)
  const deleteAsset = async (asset) => {
    // Rate limiting: Check for rapid deletions
    const now = Date.now();
    const recentDeletes = recentDeletions.filter(time => now - time < 10000); // Last 10 seconds

    if (recentDeletes.length >= 3) {
      alert('⚠️ SAFETY WARNING\n\nYou are deleting too quickly!\n\nMultiple deletions detected in short time.\nPlease wait 10 seconds before deleting more assets.\n\nThis is to prevent accidental mass deletion.');
      return;
    }

    // Double confirmation
    const firstConfirm = confirm(`⚠️ DELETE "${asset.name}"?\n\nThis action CANNOT be undone.\n\n✅ Backups are automatic\n❌ No recovery from Firebase\n\nContinue?`);
    if (!firstConfirm) return;

    const secondConfirm = confirm(`FINAL CONFIRMATION\n\nDelete "${asset.name}"?\n\nClick OK to permanently delete.\nClick Cancel to keep it.`);
    if (secondConfirm) {
      const operationId = `delete-${Date.now()}`;
      const assetName = asset.name;
      const firebaseId = asset.firebaseId;

      // Show deleting toast
      toast({
        title: "🗑️ Deleting asset...",
        description: `"${assetName}" is being removed`,
        duration: 20000,
      });

      // Add to pending operations
      setPendingOperations(prev => [...prev, { id: operationId, type: 'delete', name: assetName, firebaseId }]);

      try {
        const backendUrl = process.env.REACT_APP_BACKEND_URL || import.meta.env.REACT_APP_BACKEND_URL;
        const response = await fetch(`${backendUrl}/api/assets/delete/${asset.firebaseId}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
          }
        });

        if (!response.ok) {
          throw new Error('Failed to delete asset');
        }

        const result = await response.json();

        // Log deletion with timestamp
        const deleteTime = Date.now();
        console.log(`✅ DELETED at ${new Date(deleteTime).toLocaleString()}:`, {
          name: asset.name,
          id: asset.id,
          firebaseId: asset.firebaseId,
          category: asset.category
        });

        // Track deletion for rate limiting
        setRecentDeletions(prev => [...prev, deleteTime]);

      } catch (error) {
        console.error('❌ ERROR DELETING ASSET:', error);

        // Remove from pending
        setPendingOperations(prev => prev.filter(op => op.id !== operationId));

        toast({
          title: "❌ Error",
          description: `Failed to delete "${assetName}". Please try again.`,
          variant: "destructive",
        });
      }
    }
  };

  // Bulk delete function
  const deleteBulkAssets = async () => {
    if (selectedAssets.length === 0) return;

    // Confirmation
    const firstConfirm = confirm(`⚠️ DELETE ${selectedAssets.length} ASSETS?\n\nThis action CANNOT be undone.\n\n✅ Backups are automatic\n❌ No recovery from Firebase\n\nContinue?`);
    if (!firstConfirm) return;

    const secondConfirm = confirm(`FINAL CONFIRMATION\n\nDelete ${selectedAssets.length} assets?\n\nClick OK to permanently delete.\nClick Cancel to keep them.`);
    if (!secondConfirm) return;

    // Show bulk deleting toast
    toast({
      title: "🗑️ Deleting assets...",
      description: `Removing ${selectedAssets.length} assets`,
      duration: 20000,
    });

    const backendUrl = process.env.REACT_APP_BACKEND_URL || import.meta.env.REACT_APP_BACKEND_URL;
    let successCount = 0;
    let failCount = 0;

    // Delete each asset
    for (const assetId of selectedAssets) {
      const asset = assets.find(a => a.firebaseId === assetId);
      if (!asset) continue;

      try {
        const response = await fetch(`${backendUrl}/api/assets/delete/${assetId}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
          }
        });

        if (response.ok) {
          successCount++;
          console.log(`✅ DELETED: ${asset.name}`);
        } else {
          failCount++;
          console.error(`❌ Failed to delete: ${asset.name}`);
        }
      } catch (error) {
        failCount++;
        console.error(`❌ Error deleting ${asset.name}:`, error);
      }
    }

    // Clear selection
    setSelectedAssets([]);
    setIsSelectionMode(false);

    // Show result toast
    toast({
      title: successCount > 0 ? "✅ Deletion Complete" : "❌ Deletion Failed",
      description: `Successfully deleted: ${successCount} | Failed: ${failCount}`,
      duration: 5000,
    });
  };

  // Bulk ask team function
  const bulkAskTeam = async () => {
    if (selectedAssets.length === 0) return;

    toast({
      title: "📢 Asking Team...",
      description: `Processing ${selectedAssets.length} assets`,
      duration: 5000,
    });

    let successCount = 0;
    let failCount = 0;

    for (const assetId of selectedAssets) {
      try {
        await assetAPI.askTeam(assetId);
        successCount++;
      } catch (error) {
        failCount++;
        console.error(`❌ Error asking team for ${assetId}:`, error);
      }
    }

    // Clear selection
    setSelectedAssets([]);
    setIsSelectionMode(false);

    // Show result
    toast({
      title: successCount > 0 ? "✅ Team Asked" : "❌ Failed",
      description: `Success: ${successCount} | Failed: ${failCount}`,
      duration: 3000,
    });
  };

  // Bulk mark as purchased function
  const bulkMarkPurchased = async () => {
    if (selectedAssets.length === 0) return;

    toast({
      title: "💰 Marking as Purchased...",
      description: `Processing ${selectedAssets.length} assets`,
      duration: 5000,
    });

    let successCount = 0;
    let failCount = 0;

    for (const assetId of selectedAssets) {
      try {
        await assetAPI.togglePurchased(assetId, true);
        successCount++;
      } catch (error) {
        failCount++;
        console.error(`❌ Error marking purchased ${assetId}:`, error);
      }
    }

    // Clear selection
    setSelectedAssets([]);
    setIsSelectionMode(false);

    // Show result
    toast({
      title: successCount > 0 ? "✅ Marked as Purchased" : "❌ Failed",
      description: `Success: ${successCount} | Failed: ${failCount}`,
      duration: 3000,
    });
  };

  // Toggle selection mode
  const toggleSelectionMode = () => {
    setIsSelectionMode(!isSelectionMode);
    setSelectedAssets([]);
  };

  // Toggle individual asset selection
  const toggleAssetSelection = (firebaseId, e) => {
    e.stopPropagation();
    setSelectedAssets(prev => {
      if (prev.includes(firebaseId)) {
        return prev.filter(id => id !== firebaseId);
      } else {
        return [...prev, firebaseId];
      }
    });
  };

  // Select all assets
  const selectAllAssets = () => {
    if (selectedAssets.length === filteredAssets.length) {
      setSelectedAssets([]);
    } else {
      setSelectedAssets(filteredAssets.map(a => a.firebaseId));
    }
  };


  // Toggle favorite/star (via backend API - SECURE)
  const toggleFavorite = async (asset, e) => {
    e.stopPropagation();

    try {
      const backendUrl = process.env.REACT_APP_BACKEND_URL || import.meta.env.REACT_APP_BACKEND_URL;
      const response = await fetch(`${backendUrl}/api/assets/favorite/${asset.firebaseId}?is_favorite=${!asset.isFavorite}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (!response.ok) {
        throw new Error('Failed to toggle favorite');
      }

      console.log('✅ Favorite toggled via backend');
    } catch (error) {
      console.error('❌ Error toggling favorite:', error);
    }
  };


  // Toggle purchased status
  const togglePurchased = async (asset, e) => {
    e.stopPropagation();

    try {
      await assetAPI.togglePurchased(asset.firebaseId, !asset.purchased);

      toast({
        title: asset.purchased ? "❌ Marked as Not Purchased" : "✅ Marked as Purchased",
        description: `"${asset.name}" investment status updated`,
        duration: 2000,
      });

      // Modal will update automatically via useEffect when detail modal is open
    } catch (error) {
      console.error('❌ Error toggling purchased:', error);
      toast({
        title: "❌ Error",
        description: "Failed to update status",
        variant: "destructive",
      });
    }
  };

  // Add comment to asset
  const addComment = async (asset) => {
    if (!commentText.trim()) return;

    try {
      await assetAPI.addComment(
        asset.firebaseId,
        commentText,
        user?.name || 'Anonymous',
        user?.id || 'unknown'
      );

      setCommentText('');

      toast({
        title: "✅ Comment Added",
        description: "Your comment has been posted",
        duration: 3000,
      });
    } catch (error) {
      console.error('❌ Error adding comment:', error);
      toast({
        title: "❌ Error",
        description: "Failed to add comment",
        variant: "destructive",
      });
    }
  };

  // React to comment
  const reactToComment = async (asset, commentId, reactionType, e) => {
    e.stopPropagation();

    try {
      await assetAPI.reactToComment(
        asset.firebaseId,
        commentId,
        reactionType,
        user?.id || 'unknown'
      );
    } catch (error) {
      console.error('❌ Error reacting to comment:', error);
    }
  };


  // Recovery functions
  const handleRestoreSampleData = async () => {
    if (!isAdmin) return;
    if (confirm('This will add sample assets to your library. Continue?')) {
      await restoreSampleData();
    }
  };

  const handleExportBackup = () => {
    if (!isAdmin) {
      alert('Only admins can export data.');
      return;
    }
    if (assets.length === 0) {
      alert('No assets to export');
      return;
    }
    exportAssetsToJSON(assets);
  };

  const handleImportBackup = () => {
    if (!isAdmin) {
      alert('Only admins can import data.');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = async (event) => {
          try {
            toast({
              title: 'Importing...',
              description: 'Please wait while we import your assets',
            });

            const result = await importAssetsFromJSON(event.target.result);

            if (result.failed > 0) {
              toast({
                title: '⚠️ Import Completed with Warnings',
                description: `${result.imported} of ${result.total} assets imported. ${result.failed} had errors (check console for details).`,
              });
            } else if (result.imported < result.total) {
              toast({
                title: '⚠️ Import Partial Success',
                description: `${result.imported} of ${result.total} assets imported. Some assets were reduced in size to fit Firestore limits.`,
              });
            } else {
              toast({
                title: '✅ Import Successful',
                description: `All ${result.imported} assets imported successfully!`,
              });
            }
          } catch (error) {
            console.error('Import error:', error);
            toast({
              title: '❌ Import Failed',
              description: error.message || 'Failed to import assets',
              variant: 'destructive'
            });
          }
        };
        reader.readAsText(file);
      }
    };
    input.click();
  };

  const handleRestoreFromLocalStorage = async () => {
    try {
      const backup = localStorage.getItem('assets_backup');
      const timestamp = localStorage.getItem('assets_backup_timestamp');

      if (!backup) {
        alert('No local backup found');
        return;
      }

      const backupDate = new Date(parseInt(timestamp));
      if (confirm(`Restore backup from ${backupDate.toLocaleString()}?`)) {
        await importAssetsFromJSON(backup);
        alert('Backup restored successfully!');
        window.location.reload();
      }
    } catch (error) {
      alert('Error restoring backup: ' + error.message);
    }
  };

  // Restore images from backup JSON (non-destructive, patches only images)
  const handleRestoreImages = () => {
    if (!isAdmin) {
      alert('Only admins can restore images.');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = async (event) => {
          try {
            const backupData = JSON.parse(event.target.result);

            toast({
              title: '🔄 Restoring Images...',
              description: `Patching images for ${backupData.length} assets`,
            });

            const result = await restoreAssetImages(backupData, (progress) => {
              if (progress.current % 5 === 0 || progress.current === progress.total) {
                console.log(`📸 ${progress.current}/${progress.total} - ${progress.name}`);
              }
            });

            toast({
              title: '✅ Images Restored!',
              description: `${result.updated} updated, ${result.skipped} skipped, ${result.failed} failed`,
              duration: 5000,
            });
          } catch (error) {
            console.error('Restore images error:', error);
            toast({
              title: '❌ Restore Failed',
              description: error.message || 'Failed to restore images',
              variant: 'destructive'
            });
          }
        };
        reader.readAsText(file);
      }
    };
    input.click();
  };

  // Clean Restore: delete ALL assets then re-import from backup JSON
  const handleCleanRestore = () => {
    if (!isAdmin) {
      alert('Only admins can perform a clean restore.');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = async (event) => {
          try {
            const backupData = JSON.parse(event.target.result);

            // Confirm destructive action
            const confirmed = confirm(
              `⚠️ CLEAN RESTORE\n\nThis will:\n  1. DELETE all ${assets.length} existing assets\n  2. Import ${backupData.length} assets from backup\n\nThis action CANNOT be undone.\n\nContinue?`
            );
            if (!confirmed) return;

            toast({
              title: '🔄 Clean Restore in progress...',
              description: `Deleting ${assets.length} assets, then importing ${backupData.length}`,
              duration: 30000,
            });

            const result = await cleanRestoreAssets(backupData, (progress) => {
              console.log(`[${progress.phase}] ${progress.current}/${progress.total} — ${progress.name}`);
            });

            toast({
              title: '✅ Clean Restore Complete!',
              description: `Deleted ${result.deleted}, Imported ${result.imported}, Failed ${result.failed}`,
              duration: 5000,
            });
          } catch (error) {
            console.error('Clean restore error:', error);
            toast({
              title: '❌ Clean Restore Failed',
              description: error.message || 'An unexpected error occurred',
              variant: 'destructive',
            });
          }
        };
        reader.readAsText(file);
      }
    };
    input.click();
  };

  // Modal functions
  const openModal = () => {
    setFormData({
      name: '',
      category: '',
      link: '',
      links: [{ url: '', label: 'Main Link' }],
      images: []
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setFormData({
      name: '',
      category: '',
      link: '',
      links: [{ url: '', label: 'Main Link' }],
      images: []
    });
  };

  const openDetailModal = (asset) => {
    setSelectedAsset(asset);
    setCurrentDetailImageIndex(0);
    setShowDetailModal(true);
  };

  const closeDetailModal = () => {
    setShowDetailModal(false);
    setSelectedAsset(null);
  };

  const openEditModal = (asset) => {
    // Use links array if available, otherwise create from single link
    const links = asset.links && asset.links.length > 0
      ? [...asset.links]
      : [{ url: asset.link || '', label: 'Main Link' }];

    setEditFormData({
      firebaseId: asset.firebaseId,
      id: asset.id,
      name: asset.name,
      category: asset.category,
      link: asset.link || '',
      links: links,
      existingImages: asset.images ? [...asset.images] : [],
      newImages: []
    });
    setShowEditModal(true);
  };

  const closeEditModal = () => {
    setShowEditModal(false);
    setEditFormData({
      firebaseId: '',
      id: '',
      name: '',
      category: '',
      link: '',
      links: [{ url: '', label: 'Main Link' }],
      existingImages: [],
      newImages: []
    });
  };

  // Navigate card images
  const navigateCardImage = (assetId, direction) => {
    setCurrentImageIndices(prev => {
      const asset = assets.find(a => a.id === assetId);
      if (!asset || !asset.images) return prev;

      const imageCount = asset.images.length;
      const currentIndex = prev[assetId] || 0;

      const newIndex = direction === 'prev'
        ? (currentIndex - 1 + imageCount) % imageCount
        : (currentIndex + 1) % imageCount;

      return { ...prev, [assetId]: newIndex };
    });
  };

  // Navigate detail modal images
  const navigateDetailImage = (direction) => {
    if (!selectedAsset || !selectedAsset.images) return;

    const imageCount = selectedAsset.images.length;
    setCurrentDetailImageIndex(prev =>
      direction === 'prev'
        ? (prev - 1 + imageCount) % imageCount
        : (prev + 1) % imageCount
    );
  };

  // Memoize filtered and sorted assets for better performance
  const filteredAssets = useMemo(() => {
    return assets
      .filter(asset => {
        // Safety check for undefined/null values - Firestore uses firebaseId
        if (!asset || !asset.name || !asset.firebaseId) {
          return false;
        }

        const matchesCategory = currentFilter === 'all' || asset.category === currentFilter;
        const matchesSearch =
          asset.name.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
          (asset.firebaseId && asset.firebaseId.toString().includes(debouncedSearchTerm));
        return matchesCategory && matchesSearch;
      })
      .sort((a, b) => {
        // Always keep favorites at top if sorting by favorites
        if (sortBy === 'favorites') {
          if (a.isFavorite && !b.isFavorite) return -1;
          if (!a.isFavorite && b.isFavorite) return 1;
          // If both favorite or both not, sort by timestamp
          return (b.timestamp || 0) - (a.timestamp || 0);
        }

        // For other sorts, favorites come first, then apply the sort
        if (a.isFavorite && !b.isFavorite) return -1;
        if (!a.isFavorite && b.isFavorite) return 1;

        // Apply selected sorting
        switch (sortBy) {
          case 'oldest':
            return (a.timestamp || 0) - (b.timestamp || 0);
          case 'a-z':
            return a.name.localeCompare(b.name);
          case 'z-a':
            return b.name.localeCompare(a.name);
          case 'newest':
          default:
            return (b.timestamp || 0) - (a.timestamp || 0);
        }
      });
  }, [assets, currentFilter, debouncedSearchTerm, sortBy]);

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-900">
      <Sidebar />

      <div className="flex-1 overflow-auto relative">
        {/* Loading Progress Bar */}
        {pendingOperations.length > 0 && (
          <div className="absolute top-0 left-0 right-0 z-50">
            <div className="h-1 bg-[#6078EA] animate-pulse">
              <div className="h-full bg-gradient-to-r from-transparent via-white to-transparent animate-shimmer"></div>
            </div>
            <div className="bg-[#E0DDD2]/30 border-b border-[#481619]/10 px-4 py-2 flex items-center gap-2 text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-[#6078EA]" />
              <span className="text-[#481619] font-medium">
                {pendingOperations[0]?.type === 'add' && `Saving "${pendingOperations[0]?.name}"...`}
                {pendingOperations[0]?.type === 'update' && `Updating "${pendingOperations[0]?.name}"...`}
                {pendingOperations[0]?.type === 'delete' && `Deleting "${pendingOperations[0]?.name}"...`}
              </span>
            </div>
          </div>
        )}

        <div className="p-8" style={{ marginTop: pendingOperations.length > 0 ? '48px' : '0' }}>
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 bg-[#481619] rounded-xl flex items-center justify-center text-2xl shadow-lg">
                🏛️
              </div>
              <div>
                <h1 className="text-3xl font-bold text-[#481619]">Asset Library</h1>
                <p className="text-gray-500 dark:text-gray-400 text-sm">VR Museum - 1880s Baku Project</p>
              </div>
            </div>

            {/* Search and Add Button */}
            <div className="flex gap-4 items-center">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#481619]/40" />
                <input
                  type="text"
                  placeholder="Search assets..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#481619]/20 rounded-xl text-[#481619] focus:outline-none focus:ring-2 focus:ring-[#6078EA]"
                />
              </div>
              {/* Utility Buttons - Restricted to Admin/Vahid */}
              <div className="flex gap-2">
                {isAdmin && (
                  <>
                    <button
                      onClick={handleExportBackup}
                      className="bg-white border border-[#481619]/20 text-[#481619] px-4 py-2.5 rounded-xl font-semibold flex items-center gap-2 hover:bg-[#481619]/5 transition-all"
                      title="Export all assets to JSON"
                    >
                      <Download className="w-5 h-5" />
                      <span className="hidden sm:inline">Export</span>
                    </button>
                    <button
                      onClick={handleImportBackup}
                      className="bg-white border border-[#481619]/20 text-[#481619] px-4 py-2.5 rounded-xl font-semibold flex items-center gap-2 hover:bg-[#481619]/5 transition-all"
                      title="Import assets from JSON file"
                    >
                      <Upload className="w-5 h-5" />
                      <span className="hidden sm:inline">Import</span>
                    </button>
                    <button
                      onClick={handleRestoreImages}
                      className="bg-white border border-[#481619]/20 text-[#481619] px-4 py-2.5 rounded-xl font-semibold flex items-center gap-2 hover:bg-[#481619]/5 transition-all"
                      title="Restore missing images from backup JSON"
                    >
                      <RefreshCw className="w-5 h-5" />
                      <span className="hidden sm:inline">Restore Images</span>
                    </button>
                    <button
                      onClick={handleCleanRestore}
                      className="bg-red-600/90 text-white px-4 py-2.5 rounded-xl font-semibold flex items-center gap-2 hover:bg-red-700 transition-all"
                      title="Delete all assets and re-import from backup JSON"
                    >
                      <RefreshCw className="w-5 h-5" />
                      <span className="hidden sm:inline">Clean Restore</span>
                    </button>
                  </>
                )}
                <button
                  onClick={toggleSelectionMode}
                  className={`border px-4 py-2.5 rounded-xl font-semibold flex items-center gap-2 transition-all ${isSelectionMode
                    ? 'bg-[#6078EA] text-white border-[#6078EA]'
                    : 'bg-white border-[#481619]/20 text-[#481619] hover:bg-[#481619]/5'
                    }`}
                  title="Select multiple assets"
                >
                  <input
                    type="checkbox"
                    checked={isSelectionMode}
                    onChange={() => { }}
                    className="w-4 h-4 rounded accent-white"
                  />
                  <span>Select</span>
                </button>
                <button
                  onClick={openModal}
                  className="bg-[#481619] text-white px-6 py-2.5 rounded-xl font-semibold flex items-center gap-2 hover:bg-[#3A1114] shadow-md hover:shadow-lg transition-all hover:-translate-y-0.5"
                >
                  <Plus className="w-5 h-5" />
                  <span>New Asset</span>
                </button>
              </div>
            </div>
          </div>

          {/* Bulk Action Bar */}
          {isSelectionMode && (
            <div className="mb-6 p-4 bg-[#6078EA]/10 border border-[#6078EA]/20 rounded-xl">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedAssets.length === filteredAssets.length && filteredAssets.length > 0}
                      onChange={selectAllAssets}
                      className="w-5 h-5 rounded border-[#481619]/30 text-[#6078EA] focus:ring-[#6078EA]"
                    />
                    <span className="text-sm font-medium text-[#481619]">
                      Select All ({filteredAssets.length} assets)
                    </span>
                  </label>
                  {selectedAssets.length > 0 && (
                    <span className="text-sm text-[#6078EA] font-bold">
                      {selectedAssets.length} selected
                    </span>
                  )}
                </div>
              </div>
              {selectedAssets.length > 0 && (
                <div className="flex items-center gap-3 flex-wrap">
                  <button
                    onClick={bulkAskTeam}
                    className="bg-[#6078EA] hover:bg-[#5068DA] text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all shadow-sm"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Ask Team ({selectedAssets.length})</span>
                  </button>
                  <button
                    onClick={bulkMarkPurchased}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all shadow-sm"
                  >
                    <DollarSign className="w-4 h-4" />
                    <span>Mark Purchased ({selectedAssets.length})</span>
                  </button>
                  <button
                    onClick={deleteBulkAssets}
                    className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all shadow-sm"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete ({selectedAssets.length})</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Filters and Sorting */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex gap-3">
              {['all', 'animation', 'prop', 'environment', 'character'].map(category => (
                <button
                  key={category}
                  onClick={() => setCurrentFilter(category)}
                  className={`px-5 py-2 rounded-xl text-sm font-bold transition-all ${currentFilter === category
                    ? 'bg-[#481619] text-white shadow-md'
                    : 'bg-white border border-[#481619]/20 text-[#481619] hover:bg-[#481619]/5'
                    }`}
                >
                  {category === 'all' ? 'All Assets' : category.charAt(0).toUpperCase() + category.slice(1) + 's'}
                </button>
              ))}
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-[#481619]/60" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-white border border-[#481619]/20 rounded-xl px-4 py-2 text-sm font-medium text-[#481619] focus:outline-none focus:ring-2 focus:ring-[#6078EA] cursor-pointer"
              >
                <option value="favorites">Favorites First</option>
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="a-z">A → Z</option>
                <option value="z-a">Z → A</option>
              </select>
            </div>
          </div>

          {/* Loading State */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center py-20 space-y-6">
              {/* Simple, Clean Firebase Loading Animation */}
              <div className="relative w-24 h-24">
                {/* Single rotating ring */}
                <div className="absolute inset-0 rounded-full border-4 border-[#E0DDD2]"></div>
                <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-[#481619] animate-spin"></div>

                {/* Firebase emoji in center */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-4xl animate-pulse">🔥</div>
                </div>
              </div>

              {/* Loading Text */}
              <div className="text-center space-y-3">
                <p className="text-xl font-bold text-[#481619]">
                  {loadingMessage}
                </p>

                {/* Animated dots */}
                <div className="flex items-center justify-center gap-1.5">
                  <div className="w-2.5 h-2.5 bg-[#481619] rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                  <div className="w-2.5 h-2.5 bg-[#481619] rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                  <div className="w-2.5 h-2.5 bg-[#481619] rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                </div>
              </div>
            </div>
          )}

          {/* Empty State with Recovery Options */}
          {!isLoading && assets.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20">
              {/* Emergency Recovery Panel */}
              <div className="bg-red-50 border-2 border-red-100 rounded-xl p-6 mb-8 max-w-2xl">
                <div className="flex items-start gap-3 mb-4">
                  <div className="text-3xl">⚠️</div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-red-700 mb-2">Data Recovery Options</h3>
                    <p className="text-sm text-red-600 mb-4">
                      No assets found. If you had data before, try these recovery options:
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={handleRestoreFromLocalStorage}
                        className="flex items-center justify-center gap-2 px-4 py-3 bg-white border border-red-200 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50 transition-all"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Restore Local Backup
                      </button>
                      <button
                        onClick={handleImportBackup}
                        className="flex items-center justify-center gap-2 px-4 py-3 bg-white border border-red-200 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50 transition-all"
                      >
                        <Upload className="w-4 h-4" />
                        Import from File
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Regular Empty State */}
              <div className="text-6xl mb-4">🏛️</div>
              <h3 className="text-2xl font-bold mb-2 text-[#481619]">Asset Library</h3>
              <p className="text-[#481619]/60 text-center mb-6 max-w-md">
                Start building your VR Museum collection by adding your first asset.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={openModal}
                  className="bg-[#481619] text-white px-8 py-3 rounded-xl font-semibold flex items-center gap-2 hover:shadow-lg transition-all hover:-translate-y-0.5"
                >
                  <Plus className="w-5 h-5" />
                  <span>Add New Asset</span>
                </button>
                <button
                  onClick={handleRestoreSampleData}
                  className="bg-white border border-[#481619]/20 text-[#481619] px-8 py-3 rounded-xl font-semibold flex items-center gap-2 hover:bg-[#481619]/5 transition-all"
                >
                  <RefreshCw className="w-5 h-5" />
                  <span>Add Sample Data</span>
                </button>
              </div>
            </div>
          )}

          {/* Assets Grid */}
          {!isLoading && assets.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {/* Add Asset Card */}
              <div
                onClick={openModal}
                className="bg-white border-2 border-dashed border-[#481619]/20 rounded-2xl min-h-[280px] flex flex-col items-center justify-center cursor-pointer hover:border-[#6078EA] hover:bg-[#6078EA]/5 transition-all group"
              >
                <div className="w-16 h-16 bg-[#F0F0F0] rounded-full flex items-center justify-center mb-3 group-hover:bg-[#6078EA] transition-all group-hover:rotate-90">
                  <Plus className="w-8 h-8 text-[#481619]/40 group-hover:text-white" />
                </div>
                <div className="text-[#481619]/60 font-bold text-sm">Add Asset</div>
              </div>

              {/* Asset Cards */}
              {filteredAssets.map(asset => {
                // Fallback logic for images
                const images = asset.images && asset.images.length > 0
                  ? asset.images
                  : (asset.image ? [asset.image] : (asset.imageUrl ? [asset.imageUrl] : []));

                const currentIndex = currentImageIndices[asset.id] || 0;
                const hasMultipleImages = images.length > 1;
                const isSelected = selectedAssets.includes(asset.firebaseId);

                return (
                  <div
                    key={asset.id}
                    onClick={() => isSelectionMode ? toggleAssetSelection(asset.firebaseId, { stopPropagation: () => { } }) : openDetailModal(asset)}
                    className={`bg-white border rounded-2xl overflow-hidden cursor-pointer hover:-translate-y-1 hover:shadow-xl transition-all duration-300 ${isSelected ? 'border-[#6078EA] border-2 ring-2 ring-[#6078EA]/30' : 'border-[#481619]/10'
                      }`}
                  >
                    {/* Image Container */}
                    <div className="relative h-44 bg-[#F0F0F0] group/img">
                      {images.length > 0 && images[currentIndex] ? (
                        <img
                          src={images[currentIndex]}
                          alt={asset.name}
                          loading="eager"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#481619] to-[#5a1d21]">
                          <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mb-2">
                            <span className="text-2xl">
                              {asset.category === 'animation' ? '🎬' : asset.category === 'character' ? '🧑' : asset.category === 'prop' ? '🪑' : asset.category === 'environment' ? '🌍' : '📦'}
                            </span>
                          </div>
                          <span className="text-white/70 text-xs font-medium px-4 text-center leading-tight">{asset.name}</span>
                        </div>
                      )}

                      {/* Navigation Buttons */}
                      {hasMultipleImages && (
                        <>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigateCardImage(asset.id, 'prev');
                            }}
                            className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-black/60 rounded-full flex items-center justify-center opacity-0 group-hover/img:opacity-100 hover:bg-[#6078EA] transition-all text-white"
                          >
                            ‹
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigateCardImage(asset.id, 'next');
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-black/60 rounded-full flex items-center justify-center opacity-0 group-hover/img:opacity-100 hover:bg-[#6078EA] transition-all text-white"
                          >
                            ›
                          </button>
                        </>
                      )}

                      {/* Selection Checkbox */}
                      {isSelectionMode && (
                        <div className="absolute top-3 left-3 z-10">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => toggleAssetSelection(asset.firebaseId, e)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-6 h-6 rounded border-2 border-white text-[#6078EA] focus:ring-[#6078EA] cursor-pointer shadow-lg"
                          />
                        </div>
                      )}

                      {/* Category Badge */}
                      <div className={`absolute top-3 px-3 py-1 rounded-lg text-[10px] uppercase font-bold tracking-wider bg-white/95 text-[#481619] shadow-sm ${isSelectionMode ? 'left-12' : 'left-3'
                        }`}>
                        {asset.category}
                      </div>

                      {/* Star/Favorite Button */}
                      <button
                        onClick={(e) => toggleFavorite(asset, e)}
                        className="absolute top-3 right-3 w-8 h-8 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center hover:scale-110 transition-all shadow-md"
                      >
                        <Star
                          className={`w-4 h-4 ${asset.isFavorite
                            ? 'fill-orange-400 text-orange-400'
                            : 'text-[#481619]/20'
                            }`}
                        />
                      </button>

                      {/* Purchase Status or Voting UI */}
                      {asset.purchased ? (
                        <div className="absolute bottom-3 left-3 backdrop-blur-xl bg-white/95 px-3 py-1.5 rounded-full shadow-lg border border-white/50 flex items-center gap-1.5">
                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                          <span className="text-[10px] font-bold text-[#481619] tracking-wide uppercase">Purchased</span>
                        </div>
                      ) : asset.asked ? (
                        <div className="absolute bottom-3 left-3 right-3 backdrop-blur-xl bg-white/95 p-2 rounded-xl shadow-lg border border-white/50">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[10px] font-bold text-[#481619] uppercase tracking-wide ml-1">Buy?</span>
                            <div className="flex gap-2">
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  await assetAPI.voteOnAsset(asset.firebaseId, 'up', user?.id || 'unknown');
                                }}
                                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all hover:scale-105 ${(asset.buyVotes?.up || []).includes(user?.id || 'unknown')
                                  ? 'bg-emerald-500 text-white shadow-md'
                                  : 'bg-[#F0F0F0] text-[#481619]/60'
                                  }`}
                              >
                                <ThumbsUp className="w-3 h-3" />
                                <span className="text-[10px] font-bold">{(asset.buyVotes?.up || []).length}</span>
                              </button>
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  await assetAPI.voteOnAsset(asset.firebaseId, 'down', user?.id || 'unknown');
                                }}
                                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all hover:scale-105 ${(asset.buyVotes?.down || []).includes(user?.id || 'unknown')
                                  ? 'bg-red-500 text-white shadow-md'
                                  : 'bg-[#F0F0F0] text-[#481619]/60'
                                  }`}
                              >
                                <ThumbsDown className="w-3 h-3" />
                                <span className="text-[10px] font-bold">{(asset.buyVotes?.down || []).length}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="absolute bottom-3 left-3 backdrop-blur-xl bg-gradient-to-r from-orange-400/95 to-orange-500/95 px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 border border-white/20">
                          <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse"></div>
                          <span className="text-[10px] font-bold text-white tracking-wide uppercase">Pending</span>
                        </div>
                      )}
                    </div>

                    {/* Asset Info */}
                    <div className="p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <div className="font-bold text-sm text-[#481619] flex-1 truncate">{asset.name}</div>
                        {asset.isFavorite && (
                          <Star className="w-3.5 h-3.5 fill-orange-400 text-orange-400 flex-shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] font-mono text-[#481619]/40 bg-[#481619]/5 px-1.5 py-0.5 rounded">ID: {asset.id}</div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(asset);
                          }}
                          className="text-[#481619]/40 hover:text-[#6078EA] transition-colors p-1"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Add Asset Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[1000] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            {/* Header */}
            <div className="px-6 py-5 border-b border-[#481619]/10 flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#481619]">Add New Asset</h2>
              <button
                onClick={closeModal}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#481619]/5 text-[#481619]/40 hover:text-[#481619] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-bold text-[#481619] mb-2">Asset Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Enter asset name..."
                  className="w-full bg-white border border-[#481619]/20 rounded-xl px-4 py-3 text-sm text-[#481619] focus:outline-none focus:ring-2 focus:ring-[#6078EA] transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-[#481619] mb-2">Category</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData(prev => ({ ...prev, category: e.target.value }))}
                  className="w-full bg-white border border-[#481619]/20 rounded-xl px-4 py-3 text-sm text-[#481619] focus:outline-none focus:ring-2 focus:ring-[#6078EA] transition-colors"
                >
                  <option value="">Select category...</option>
                  <option value="animation">Animation</option>
                  <option value="prop">Prop</option>
                  <option value="environment">Environment</option>
                  <option value="character">Character</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-bold text-[#481619]">Asset Links</label>
                  <button
                    type="button"
                    onClick={() => addLink(false)}
                    className="text-xs px-3 py-1 bg-[#6078EA] text-white rounded-lg hover:bg-[#5068DA] transition-colors flex items-center gap-1 font-semibold"
                  >
                    <Plus className="w-3 h-3" />
                    Add Link
                  </button>
                </div>
                <div className="space-y-3">
                  {formData.links.map((link, index) => (
                    <div key={index} className="flex gap-2 items-start">
                      <div className="flex-1 space-y-2">
                        <input
                          type="text"
                          value={link.label}
                          onChange={(e) => updateLink(index, 'label', e.target.value, false)}
                          placeholder="Label (e.g., Version 2.0, HD Pack)"
                          className="w-full bg-white border border-[#481619]/20 rounded-xl px-3 py-2 text-xs text-[#481619] focus:outline-none focus:ring-2 focus:ring-[#6078EA]"
                        />
                        <input
                          type="url"
                          value={link.url}
                          onChange={(e) => updateLink(index, 'url', e.target.value, false)}
                          placeholder="https://..."
                          className="w-full bg-white border border-[#481619]/20 rounded-xl px-3 py-2 text-sm text-[#481619] focus:outline-none focus:ring-2 focus:ring-[#6078EA]"
                        />
                      </div>
                      {formData.links.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLink(index, false)}
                          className="mt-1 p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <p className="text-xs text-[#481619]/60 mt-2 font-medium">
                  💡 Add multiple links for different versions, packs, or sources
                </p>
              </div>

              <div>
                <label className="block text-sm font-bold text-[#481619] mb-2">Asset Images/GIFs (Multiple)</label>
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => handleImageUpload(e, false)}
                    className="hidden"
                    id="imageInput"
                  />
                  <label
                    htmlFor="imageInput"
                    className="w-full h-48 bg-[#F0F0F0] border-2 border-dashed border-[#481619]/20 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:border-[#6078EA] hover:bg-[#6078EA]/5 transition-all"
                  >
                    <div className="text-4xl mb-3">📷</div>
                    <div className="text-sm text-[#481619]/60 text-center font-medium">
                      Click to upload or drag & drop (PNG, JPG, GIF)
                      <br />
                      <small className="text-xs text-[#481619]/40">Hold Ctrl/Cmd to select multiple files</small>
                    </div>
                  </label>
                </div>

                {formData.images.length > 0 && (
                  <div className="flex gap-2 flex-wrap mt-3">
                    {formData.images.map((img, index) => (
                      <div key={index} className="relative w-20 h-20 rounded-lg overflow-hidden border-2 border-[#481619]/20 group">
                        <img src={img} alt={`Preview ${index + 1}`} className="w-full h-full object-cover" />
                        <button
                          onClick={() => removeImage(index, false)}
                          className="absolute top-1 right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3 text-white" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-5 border-t border-[#481619]/10 flex gap-3 justify-end">
              <button
                onClick={closeModal}
                className="px-6 py-2.5 bg-white border border-[#481619]/20 text-[#481619] rounded-xl hover:bg-[#481619]/5 transition-colors font-bold"
              >
                Cancel
              </button>
              <button
                onClick={saveAsset}
                disabled={isSaving}
                className="px-6 py-2.5 bg-[#481619] text-white rounded-xl hover:bg-[#3A1114] shadow-md hover:shadow-lg transition-all hover:-translate-y-0.5 font-bold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? 'Saving...' : 'Save Asset'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Asset Modal */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[1000] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-5 border-b border-[#481619]/10 flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#481619]">Edit Asset</h2>
              <button onClick={closeEditModal} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#481619]/5 text-[#481619]/40 hover:text-[#481619] transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-bold text-[#481619] mb-2">Asset Name</label>
                <input
                  type="text"
                  value={editFormData.name}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full bg-white border border-[#481619]/20 rounded-xl px-4 py-3 text-sm text-[#481619] focus:outline-none focus:ring-2 focus:ring-[#6078EA] transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-[#481619] mb-2">Category</label>
                <select
                  value={editFormData.category}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, category: e.target.value }))}
                  className="w-full bg-white border border-[#481619]/20 rounded-xl px-4 py-3 text-sm text-[#481619] focus:outline-none focus:ring-2 focus:ring-[#6078EA] transition-colors"
                >
                  <option value="animation">Animation</option>
                  <option value="prop">Prop</option>
                  <option value="environment">Environment</option>
                  <option value="character">Character</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-bold text-[#481619]">Asset Links</label>
                  <button
                    type="button"
                    onClick={() => addLink(true)}
                    className="text-xs px-3 py-1 bg-[#6078EA] text-white rounded-lg hover:bg-[#5068DA] transition-colors flex items-center gap-1 font-semibold"
                  >
                    <Plus className="w-3 h-3" />
                    Add Link
                  </button>
                </div>
                <div className="space-y-3">
                  {editFormData.links.map((link, index) => (
                    <div key={index} className="flex gap-2 items-start">
                      <div className="flex-1 space-y-2">
                        <input
                          type="text"
                          value={link.label}
                          onChange={(e) => updateLink(index, 'label', e.target.value, true)}
                          placeholder="Label (e.g., Version 2.0, HD Pack)"
                          className="w-full bg-white border border-[#481619]/20 rounded-xl px-3 py-2 text-xs text-[#481619] focus:outline-none focus:ring-2 focus:ring-[#6078EA]"
                        />
                        <input
                          type="url"
                          value={link.url}
                          onChange={(e) => updateLink(index, 'url', e.target.value, true)}
                          placeholder="https://..."
                          className="w-full bg-white border border-[#481619]/20 rounded-xl px-3 py-2 text-sm text-[#481619] focus:outline-none focus:ring-2 focus:ring-[#6078EA]"
                        />
                      </div>
                      {editFormData.links.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLink(index, true)}
                          className="mt-1 p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <p className="text-xs text-[#481619]/60 mt-2 font-medium">
                  💡 Add multiple links for different versions, packs, or sources
                </p>
              </div>

              <div>
                <label className="block text-sm font-bold text-[#481619] mb-2">Current Images</label>
                <div className="flex gap-2 flex-wrap p-3 bg-[#F0F0F0] rounded-xl border border-[#481619]/20 min-h-[60px]">
                  {editFormData.existingImages.map((img, index) => (
                    <div key={index} className="relative w-20 h-20 rounded-lg overflow-hidden border-2 border-[#481619]/20 group">
                      <img src={img} alt={`Existing ${index + 1}`} className="w-full h-full object-cover" />
                      <button
                        onClick={() => removeExistingImage(index)}
                        className="absolute top-1 right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3 text-white" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-[#481619] mb-2">Add More Images (Optional)</label>
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => handleImageUpload(e, true)}
                    className="hidden"
                    id="editImageInput"
                  />
                  <label
                    htmlFor="editImageInput"
                    className="w-full h-32 bg-[#F0F0F0] border-2 border-dashed border-[#481619]/20 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:border-[#6078EA] hover:bg-[#6078EA]/5 transition-all"
                  >
                    <div className="text-3xl mb-2">📷</div>
                    <div className="text-xs text-[#481619]/60 text-center font-medium">Click to upload more images</div>
                  </label>
                </div>

                {editFormData.newImages.length > 0 && (
                  <div className="flex gap-2 flex-wrap mt-3">
                    {editFormData.newImages.map((img, index) => (
                      <div key={index} className="relative w-20 h-20 rounded-lg overflow-hidden border-2 border-[#6078EA] group shadow-md">
                        <img src={img} alt={`New ${index + 1}`} className="w-full h-full object-cover" />
                        <div className="absolute top-1 left-1 bg-[#6078EA] text-white text-[9px] px-1.5 py-0.5 rounded font-bold">NEW</div>
                        <button
                          onClick={() => removeImage(index, true)}
                          className="absolute top-1 right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3 text-white" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-5 border-t border-[#481619]/10 flex gap-3 justify-end">
              <button
                onClick={closeEditModal}
                className="px-6 py-2.5 bg-white border border-[#481619]/20 text-[#481619] rounded-xl hover:bg-[#481619]/5 transition-colors font-bold"
              >
                Cancel
              </button>
              <button
                onClick={saveEditedAsset}
                disabled={isSaving}
                className="px-6 py-2.5 bg-[#481619] text-white rounded-xl hover:bg-[#3A1114] shadow-md hover:shadow-lg transition-all hover:-translate-y-0.5 font-bold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Asset Detail Modal */}
      {showDetailModal && selectedAsset && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[1000] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-5 border-b border-[#481619]/10 flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#481619]">Asset Details</h2>
              <button onClick={closeDetailModal} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#481619]/5 text-[#481619]/40 hover:text-[#481619] transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative bg-[#F0F0F0] p-10 flex items-center justify-center min-h-[400px]">
              {selectedAsset.images && selectedAsset.images.length > 1 && (
                <>
                  <button
                    onClick={() => navigateDetailImage('prev')}
                    className="absolute left-5 top-1/2 -translate-y-1/2 w-12 h-12 bg-white/90 rounded-full flex items-center justify-center hover:bg-[#6078EA] hover:text-white transition-all shadow-lg text-[#481619]"
                  >
                    ‹
                  </button>
                  <button
                    onClick={() => navigateDetailImage('next')}
                    className="absolute right-5 top-1/2 -translate-y-1/2 w-12 h-12 bg-white/90 rounded-full flex items-center justify-center hover:bg-[#6078EA] hover:text-white transition-all shadow-lg text-[#481619]"
                  >
                    ›
                  </button>
                </>
              )}
              {(selectedAsset.images?.[currentDetailImageIndex] || selectedAsset.image || selectedAsset.imageUrl) ? (
                <img
                  src={selectedAsset.images?.[currentDetailImageIndex] || selectedAsset.image || selectedAsset.imageUrl || ''}
                  alt={selectedAsset.name}
                  className="max-w-full max-h-[400px] object-contain rounded-lg shadow-sm"
                />
              ) : (
                <div className="flex flex-col items-center justify-center py-10">
                  <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-[#481619] to-[#5a1d21] flex items-center justify-center mb-4 shadow-lg">
                    <span className="text-4xl">
                      {selectedAsset.category === 'animation' ? '🎬' : selectedAsset.category === 'character' ? '🧑' : selectedAsset.category === 'prop' ? '🪑' : selectedAsset.category === 'environment' ? '🌍' : '📦'}
                    </span>
                  </div>
                  <p className="text-[#481619]/40 text-sm font-medium">No image uploaded</p>
                </div>
              )}
            </div>

            <div className="p-8">
              <div className="flex items-center gap-2 mb-4">
                <span className="inline-block px-3 py-1.5 rounded-md text-xs font-bold bg-[#481619]/10 text-[#481619]">
                  {selectedAsset.category}
                </span>
                {selectedAsset.isFavorite && (
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-bold bg-[#E0DDD2] text-[#481619]">
                    <Star className="w-3 h-3 fill-[#481619]" />
                    Favorite
                  </span>
                )}
              </div>
              <h2 className="text-3xl font-bold mb-2 text-[#481619]">{selectedAsset.name}</h2>
              <div className="text-sm text-[#481619]/60 mb-6 font-medium">
                ID: {selectedAsset.id} {selectedAsset.images && selectedAsset.images.length > 1 && `| Image ${currentDetailImageIndex + 1}/${selectedAsset.images.length}`}
              </div>

              {/* Links Section */}
              {((selectedAsset.links && selectedAsset.links.length > 0) || selectedAsset.link) && (
                <div className="mb-6">
                  <h3 className="text-sm font-bold text-[#481619] mb-3">Available Links:</h3>
                  <div className="grid grid-cols-1 gap-2">
                    {selectedAsset.links && selectedAsset.links.length > 0 ? (
                      selectedAsset.links.map((link, index) => (
                        <a
                          key={index}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between px-4 py-3 bg-[#F0F0F0] border border-[#481619]/10 rounded-xl hover:bg-[#E0DDD2] transition-all group"
                        >
                          <div className="flex items-center gap-3">
                            <LinkIcon className="w-4 h-4 text-[#6078EA]" />
                            <div>
                              <div className="text-sm font-bold text-[#481619]">
                                {link.label || `Link ${index + 1}`}
                              </div>
                              <div className="text-xs text-[#481619]/60 truncate max-w-md font-medium">
                                {link.url}
                              </div>
                            </div>
                          </div>
                          <div className="text-[#6078EA] group-hover:translate-x-1 transition-transform">→</div>
                        </a>
                      ))
                    ) : selectedAsset.link ? (
                      <a
                        href={selectedAsset.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between px-4 py-3 bg-[#F0F0F0] border border-[#481619]/10 rounded-xl hover:bg-[#E0DDD2] transition-all group"
                      >
                        <div className="flex items-center gap-3">
                          <LinkIcon className="w-4 h-4 text-[#6078EA]" />
                          <div>
                            <div className="text-sm font-bold text-[#481619]">
                              Main Link
                            </div>
                            <div className="text-xs text-[#481619]/60 truncate max-w-md font-medium">
                              {selectedAsset.link}
                            </div>
                          </div>
                        </div>
                        <div className="text-[#6078EA] group-hover:translate-x-1 transition-transform">→</div>
                      </a>
                    ) : null}
                  </div>
                </div>
              )}

              {/* Apple-Style Purchase Status */}
              <div className="mb-8">
                {selectedAsset.purchased ? (
                  <div className="relative overflow-hidden rounded-3xl bg-[#481619] p-8 shadow-xl">
                    <div className="relative z-10 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-full bg-white/10 backdrop-blur-xl flex items-center justify-center">
                          <svg className="w-9 h-9 text-[#E0DDD2]" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                          </svg>
                        </div>
                        <div>
                          <h3 className="text-2xl font-bold text-white mb-1">Purchased</h3>
                          <p className="text-[#E0DDD2] text-sm font-medium">Added to collection</p>
                        </div>
                      </div>
                      <button
                        onClick={(e) => togglePurchased(selectedAsset, e)}
                        className="px-6 py-3 rounded-2xl bg-white/10 backdrop-blur-xl text-white font-bold hover:bg-white/20 transition-all hover:scale-105"
                      >
                        Undo
                      </button>
                    </div>
                    <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16"></div>
                  </div>
                ) : selectedAsset.asked ? (
                  <div className="relative overflow-hidden rounded-3xl bg-[#6078EA] p-8 shadow-xl">
                    <div className="relative z-10">
                      <div className="text-center mb-6">
                        <h3 className="text-3xl font-bold text-white mb-2">Buy?</h3>
                        <p className="text-white/80 text-sm font-medium">Team voting in progress</p>
                      </div>
                      <div className="flex gap-4 mb-6">
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            try {
                              await assetAPI.voteOnAsset(selectedAsset.firebaseId, 'up', user?.id || 'unknown');
                              toast({
                                title: "✅ Vote Recorded",
                                description: "Your YES vote has been counted",
                                duration: 2000,
                              });
                              // Modal will update automatically via useEffect
                            } catch (error) {
                              console.error('❌ Error voting:', error);
                              toast({
                                title: "❌ Error",
                                description: "Failed to record vote",
                                variant: "destructive",
                              });
                            }
                          }}
                          className={`flex-1 p-6 rounded-2xl transition-all hover:scale-105 ${(selectedAsset.buyVotes?.up || []).includes(user?.id || 'unknown')
                            ? 'bg-[#481619] shadow-2xl scale-105'
                            : 'bg-white/20 backdrop-blur-xl'
                            }`}
                        >
                          <ThumbsUp className="w-10 h-10 text-white mx-auto mb-2" strokeWidth={2.5} />
                          <div className="text-3xl font-bold text-white mb-1">{(selectedAsset.buyVotes?.up || []).length}</div>
                          <div className="text-xs font-bold text-white/90">YES</div>
                        </button>
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            try {
                              await assetAPI.voteOnAsset(selectedAsset.firebaseId, 'down', user?.id || 'unknown');
                              toast({
                                title: "✅ Vote Recorded",
                                description: "Your NO vote has been counted",
                                duration: 2000,
                              });
                              // Modal will update automatically via useEffect
                            } catch (error) {
                              console.error('❌ Error voting:', error);
                              toast({
                                title: "❌ Error",
                                description: "Failed to record vote",
                                variant: "destructive",
                              });
                            }
                          }}
                          className={`flex-1 p-6 rounded-2xl transition-all hover:scale-105 ${(selectedAsset.buyVotes?.down || []).includes(user?.id || 'unknown')
                            ? 'bg-[#481619] shadow-2xl scale-105'
                            : 'bg-white/20 backdrop-blur-xl'
                            }`}
                        >
                          <ThumbsDown className="w-10 h-10 text-white mx-auto mb-2" strokeWidth={2.5} />
                          <div className="text-3xl font-bold text-white mb-1">{(selectedAsset.buyVotes?.down || []).length}</div>
                          <div className="text-xs font-bold text-white/90">NO</div>
                        </button>
                      </div>
                      <button
                        onClick={(e) => togglePurchased(selectedAsset, e)}
                        className="w-full py-3 rounded-2xl bg-white/20 backdrop-blur-xl text-white font-bold hover:bg-white/30 transition-all"
                      >
                        Mark as Purchased
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="relative overflow-hidden rounded-3xl bg-white p-8 shadow-xl border border-[#481619]/10">
                      <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-4">
                          <div className="w-16 h-16 rounded-full bg-[#E0DDD2] flex items-center justify-center animate-pulse">
                            <svg className="w-8 h-8 text-[#481619]" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                            </svg>
                          </div>
                          <div>
                            <h3 className="text-xl font-bold text-[#481619]">Pending Decision</h3>
                            <p className="text-[#481619]/60 text-sm font-medium">Not asked yet</p>
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <button
                          onClick={async () => {
                            try {
                              await assetAPI.askTeam(selectedAsset.firebaseId);
                              toast({
                                title: "✅ Team Asked",
                                description: "Voting is now open for the team",
                                duration: 2000,
                              });
                              // Modal will update automatically via useEffect
                            } catch (error) {
                              console.error('❌ Error asking team:', error);
                              toast({
                                title: "❌ Error",
                                description: "Failed to ask team",
                                variant: "destructive",
                              });
                            }
                          }}
                          className="flex-1 py-4 rounded-2xl bg-[#E0DDD2] text-[#481619] font-bold hover:bg-[#d1cec3] transition-all hover:scale-105 shadow-md"
                        >
                          Ask Team
                        </button>
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            try {
                              await assetAPI.togglePurchased(selectedAsset.firebaseId, true);
                              toast({
                                title: "✅ Marked as Purchased",
                                description: `"${selectedAsset.name}" investment status updated`,
                                duration: 2000,
                              });
                              // Modal will update automatically via useEffect
                            } catch (error) {
                              console.error('❌ Error toggling purchased:', error);
                              toast({
                                title: "❌ Error",
                                description: "Failed to update status",
                                variant: "destructive",
                              });
                            }
                          }}
                          className="px-8 py-4 rounded-2xl bg-[#481619] text-white font-bold hover:bg-[#3A1114] transition-all hover:scale-105 shadow-lg"
                        >
                          Purchase
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3 pt-6 border-t border-[#481619]/10">
                <button
                  onClick={(e) => toggleFavorite(selectedAsset, e)}
                  className={`px-6 py-3 border rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${selectedAsset.isFavorite
                    ? 'bg-[#E0DDD2] border-[#481619]/20 text-[#481619] hover:bg-[#d1cec3]'
                    : 'bg-white border-[#481619]/20 text-[#481619] hover:bg-[#F0F0F0]'
                    }`}
                >
                  <Star className={`w-4 h-4 ${selectedAsset.isFavorite ? 'fill-[#481619]' : ''}`} />
                  {selectedAsset.isFavorite ? 'Starred' : 'Star'}
                </button>
                <button
                  onClick={() => {
                    closeDetailModal();
                    openEditModal(selectedAsset);
                  }}
                  className="px-6 py-3 bg-white border border-[#481619]/20 rounded-xl font-bold text-sm hover:bg-[#F0F0F0] transition-all flex items-center justify-center gap-2 text-[#481619]"
                >
                  <Edit className="w-4 h-4" />
                  Edit
                </button>
                <button
                  onClick={() => {
                    closeDetailModal();
                    deleteAsset(selectedAsset);
                  }}
                  className="px-6 py-3 bg-white border border-[#481619]/20 rounded-xl font-bold text-sm text-red-500 hover:bg-red-50 transition-all flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default AssetLibrary;
