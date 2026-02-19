import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getDatabase, ref, set, push, remove, onValue, update } from 'firebase/database';
import app from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import Sidebar from '../components/Sidebar';
import { Search, Plus, Grid, List, MoreVertical, Edit, Trash2, Link as LinkIcon, X } from 'lucide-react';

const AssetLibrary = () => {
  const { user } = useAuth();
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
  const [loadError, setLoadError] = useState(null);
  
  // Form state
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    link: '',
    images: []
  });
  
  const [editFormData, setEditFormData] = useState({
    firebaseId: '',
    id: '',
    name: '',
    category: '',
    link: '',
    existingImages: [],
    newImages: []
  });

  const database = getDatabase(app);
  
  // Initialize Firebase listener with timeout and error handling
  useEffect(() => {
    let mounted = true;
    const loadTimeout = setTimeout(() => {
      if (mounted && isLoading) {
        console.log('⏱️ Loading timeout reached, using empty state');
        setIsLoading(false);
        setAssets([]);
      }
    }, 5000); // 5 second timeout

    try {
      const assetsRef = ref(database, 'baku_city_data/assets');
      
      const unsubscribe = onValue(assetsRef, 
        (snapshot) => {
          if (!mounted) return;
          
          clearTimeout(loadTimeout);
          const data = snapshot.val();
          const assetsArray = [];
          
          if (data) {
            Object.keys(data).forEach(key => {
              assetsArray.push({
                firebaseId: key,
                ...data[key]
              });
            });
          }
          
          // Sort by ID descending (newest first)
          assetsArray.sort((a, b) => b.id - a.id);
          setAssets(assetsArray);
          setIsLoading(false);
          console.log('✅ Assets loaded:', assetsArray.length);
        },
        (error) => {
          if (!mounted) return;
          
          clearTimeout(loadTimeout);
          console.error('❌ Firebase error:', error);
          setLoadError(error.message);
          setIsLoading(false);
        }
      );

      return () => {
        mounted = false;
        clearTimeout(loadTimeout);
        unsubscribe();
      };
    } catch (error) {
      clearTimeout(loadTimeout);
      console.error('❌ Firebase initialization error:', error);
      setLoadError(error.message);
      setIsLoading(false);
    }
  }, [database]);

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

  // Remove existing image in edit mode
  const removeExistingImage = (index) => {
    setEditFormData(prev => ({
      ...prev,
      existingImages: prev.existingImages.filter((_, i) => i !== index)
    }));
  };

  // Save new asset
  const saveAsset = async () => {
    if (!formData.name || !formData.category || !formData.link) {
      alert('Please fill in all fields');
      return;
    }

    if (formData.images.length === 0) {
      alert('Please upload at least one image');
      return;
    }

    const maxId = assets.length > 0 ? Math.max(...assets.map(a => a.id)) : 300;

    const newAsset = {
      id: maxId + 1,
      name: formData.name,
      category: formData.category,
      images: formData.images,
      link: formData.link,
      timestamp: Date.now()
    };

    const assetsRef = ref(database, 'baku_city_data/assets');
    const newAssetRef = push(assetsRef);
    await set(newAssetRef, newAsset);

    closeModal();
  };

  // Save edited asset
  const saveEditedAsset = async () => {
    if (!editFormData.name || !editFormData.category || !editFormData.link) {
      alert('Please fill in all fields');
      return;
    }

    const allImages = [...editFormData.existingImages, ...editFormData.newImages];

    if (allImages.length === 0) {
      alert('Please have at least one image');
      return;
    }

    const updatedAsset = {
      id: editFormData.id,
      name: editFormData.name,
      category: editFormData.category,
      images: allImages,
      link: editFormData.link,
      timestamp: Date.now()
    };

    const assetRef = ref(database, `baku_city_data/assets/${editFormData.firebaseId}`);
    await update(assetRef, updatedAsset);

    closeEditModal();
  };

  // Delete asset
  const deleteAsset = async (asset) => {
    if (confirm(`Delete "${asset.name}"?`)) {
      const assetRef = ref(database, `baku_city_data/assets/${asset.firebaseId}`);
      await remove(assetRef);
    }
  };

  // Modal functions
  const openModal = () => {
    setFormData({ name: '', category: '', link: '', images: [] });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setFormData({ name: '', category: '', link: '', images: [] });
  };

  const openDetailModal = (asset) => {
    setSelectedAsset(asset);
    setCurrentDetailImageIndex(0);
    setShowDetailModal(true);
  };

  const closeDetailModal = () => {
    setShowDetailModal(false);
    setSelectedAsset(null);
    setCurrentDetailImageIndex(0);
  };

  const openEditModal = (asset) => {
    setEditFormData({
      firebaseId: asset.firebaseId,
      id: asset.id,
      name: asset.name,
      category: asset.category,
      link: asset.link,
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

  // Filter assets
  const filteredAssets = assets.filter(asset => {
    const matchesCategory = currentFilter === 'all' || asset.category === currentFilter;
    const matchesSearch = 
      asset.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      asset.id.toString().includes(searchTerm);
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="flex h-screen bg-[#0a0e14] text-white">
      <Sidebar />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#0f1419] border-b border-[#1a1f26] px-8 py-5">
          <div className="flex items-center gap-8">
            {/* Brand Section */}
            <div className="flex items-center gap-3 pr-8 border-r border-[#1a1f26]">
              <div className="w-11 h-11 bg-gradient-to-br from-[#00d4ff] to-[#0099cc] rounded-lg flex items-center justify-center text-2xl">
                🏛️
              </div>
              <div>
                <div className="text-lg font-bold">VR Museum</div>
                <div className="text-[11px] text-gray-500">1880s Baku Project</div>
              </div>
            </div>

            {/* Title */}
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold">Asset Library</h1>
              <span className="bg-[#1a2332] text-[#00d4ff] px-3 py-1 rounded-md text-[11px] font-semibold border border-[#1e3a5c]">
                FULL ACCESS
              </span>
            </div>

            {/* Search and Add Button */}
            <div className="flex items-center gap-4 ml-auto max-w-2xl flex-1">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  type="text"
                  placeholder="Search assets..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-[#1a1f26] border border-[#2a2f36] rounded-lg pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-[#00d4ff] transition-colors"
                />
              </div>
              <button
                onClick={openModal}
                className="bg-gradient-to-r from-[#00d4ff] to-[#0099cc] text-white px-5 py-2.5 rounded-lg font-semibold text-sm flex items-center gap-2 hover:shadow-lg hover:shadow-cyan-500/30 transition-all hover:-translate-y-0.5"
              >
                <Plus className="w-4 h-4" />
                <span>New Entry</span>
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8">
          {/* Filters */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex gap-3">
              {['all', 'animation', 'prop', 'environment', 'character'].map(category => (
                <button
                  key={category}
                  onClick={() => setCurrentFilter(category)}
                  className={`px-5 py-2.5 rounded-full text-sm font-medium transition-all ${
                    currentFilter === category
                      ? 'bg-gradient-to-r from-[#00d4ff] to-[#0099cc] text-white shadow-lg shadow-cyan-500/30'
                      : 'bg-[#1a1f26] border border-[#2a2f36] text-gray-400 hover:bg-[#2a2f36] hover:text-white'
                  }`}
                >
                  {category === 'all' ? 'All Assets' : category.charAt(0).toUpperCase() + category.slice(1) + 's'}
                </button>
              ))}
            </div>
          </div>

          {/* Assets Grid */}
          {isLoading ? (
            <div className="flex flex-col items-center justify-center h-64 gap-4">
              <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#00d4ff]"></div>
              <p className="text-gray-400 text-sm">Loading assets...</p>
            </div>
          ) : loadError ? (
            <div className="flex flex-col items-center justify-center h-64 gap-4">
              <div className="text-red-400 text-4xl">⚠️</div>
              <p className="text-red-400 text-sm">Error loading assets: {loadError}</p>
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-[#1a1f26] border border-[#2a2f36] rounded-lg text-sm hover:bg-[#2a2f36] transition-colors"
              >
                Retry
              </button>
            </div>
          ) : assets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-4">
                <div className="text-6xl mb-4">🏛️</div>
                <h3 className="text-2xl font-bold mb-2">Welcome to Asset Library</h3>
                <p className="text-gray-400 text-center mb-6 max-w-md">
                  Start building your VR Museum collection by adding your first asset. 
                  Click the button below to get started.
                </p>
                <button
                  onClick={openModal}
                  className="bg-gradient-to-r from-[#00d4ff] to-[#0099cc] text-white px-8 py-3 rounded-lg font-semibold flex items-center gap-2 hover:shadow-lg hover:shadow-cyan-500/30 transition-all hover:-translate-y-0.5"
                >
                  <Plus className="w-5 h-5" />
                  <span>Add Your First Asset</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {/* Add Asset Card */}
                <div
                  onClick={openModal}
                  className="bg-transparent border-2 border-dashed border-[#2a2f36] rounded-xl min-h-[280px] flex flex-col items-center justify-center cursor-pointer hover:border-[#00d4ff] hover:bg-[rgba(0,212,255,0.05)] transition-all group"
                >
                  <div className="w-15 h-15 bg-[#1a1f26] rounded-full flex items-center justify-center mb-3 group-hover:bg-[#00d4ff] transition-all group-hover:rotate-90">
                    <Plus className="w-8 h-8 text-gray-500 group-hover:text-white" />
                  </div>
                  <div className="text-gray-500 text-sm font-medium">Add Asset</div>
                </div>

                {/* Asset Cards */}
                {filteredAssets.map(asset => {
                const images = asset.images || [];
                const currentIndex = currentImageIndices[asset.id] || 0;
                const hasMultipleImages = images.length > 1;

                return (
                  <div
                    key={asset.id}
                    onClick={() => openDetailModal(asset)}
                    className="bg-[#0f1419] border border-[#1a1f26] rounded-xl overflow-hidden cursor-pointer hover:-translate-y-2 hover:border-[#2a2f36] hover:shadow-2xl transition-all duration-300"
                  >
                    {/* Image Container */}
                    <div className="relative h-44 bg-[#1a1f26] group/img">
                      <img
                        src={images[currentIndex] || ''}
                        alt={asset.name}
                        className="w-full h-full object-cover group-hover/img:scale-105 transition-transform duration-300"
                      />
                      
                      {/* Navigation Buttons */}
                      {hasMultipleImages && (
                        <>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigateCardImage(asset.id, 'prev');
                            }}
                            className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 bg-black/80 backdrop-blur-sm border border-white/20 rounded-full flex items-center justify-center opacity-0 group-hover/img:opacity-100 hover:bg-cyan-500/90 hover:border-cyan-500 hover:scale-110 transition-all z-10"
                          >
                            ‹
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigateCardImage(asset.id, 'next');
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 bg-black/80 backdrop-blur-sm border border-white/20 rounded-full flex items-center justify-center opacity-0 group-hover/img:opacity-100 hover:bg-cyan-500/90 hover:border-cyan-500 hover:scale-110 transition-all z-10"
                          >
                            ›
                          </button>
                        </>
                      )}

                      {/* Image Indicators */}
                      {hasMultipleImages && (
                        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5 z-5">
                          {images.map((_, i) => (
                            <div
                              key={i}
                              className={`h-2 rounded transition-all ${
                                i === currentIndex
                                  ? 'w-6 bg-[#00d4ff]'
                                  : 'w-2 bg-white/50'
                              }`}
                            />
                          ))}
                        </div>
                      )}

                      {/* Category Badge */}
                      <div
                        className={`absolute top-3 left-3 px-3 py-1.5 rounded-md text-[11px] font-semibold backdrop-blur-sm border ${
                          asset.category === 'animation'
                            ? 'bg-cyan-500/20 border-cyan-500/50 text-[#00d4ff]'
                            : 'bg-black/70 border-white/10'
                        }`}
                      >
                        {asset.category}
                      </div>

                      {/* Link Icon */}
                      <a
                        href={asset.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-3 right-3 w-8 h-8 bg-cyan-500/90 backdrop-blur-sm rounded-full flex items-center justify-center opacity-0 group-hover/img:opacity-100 hover:bg-cyan-400 transition-all border border-white/20"
                      >
                        🔗
                      </a>
                    </div>

                    {/* Asset Info */}
                    <div className="p-4">
                      <div className="font-semibold text-base mb-2">{asset.name}</div>
                      <div className="flex items-center justify-between">
                        <div className="text-xs text-gray-500">ID:{asset.id}</div>
                        <div className="relative group/menu">
                          <button
                            onClick={(e) => e.stopPropagation()}
                            className="w-6 h-6 flex items-center justify-center text-gray-500 hover:bg-[#1a1f26] hover:text-white rounded transition-colors"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                          <div className="absolute right-0 top-full mt-1 bg-[#0f1419] border border-[#2a2f36] rounded-lg py-2 min-w-[120px] opacity-0 invisible group-hover/menu:opacity-100 group-hover/menu:visible transition-all z-50 shadow-xl">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(asset);
                              }}
                              className="w-full px-4 py-2 text-left text-sm hover:bg-[#1a1f26] flex items-center gap-2"
                            >
                              <Edit className="w-4 h-4" />
                              Edit
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteAsset(asset);
                              }}
                              className="w-full px-4 py-2 text-left text-sm text-red-400 hover:bg-red-500/10 flex items-center gap-2"
                            >
                              <Trash2 className="w-4 h-4" />
                              Delete
                            </button>
                          </div>
                        </div>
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
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[1000] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#0f1419] border border-[#2a2f36] rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-in slide-in-from-bottom">
            {/* Header */}
            <div className="px-6 py-5 border-b border-[#1a1f26] flex items-center justify-between">
              <h2 className="text-xl font-bold">Add New Asset</h2>
              <button
                onClick={closeModal}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#1a1f26] text-gray-500 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-semibold text-gray-400 mb-2">Asset Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Enter asset name..."
                  className="w-full bg-[#1a1f26] border border-[#2a2f36] rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-[#00d4ff] transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-400 mb-2">Category</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData(prev => ({ ...prev, category: e.target.value }))}
                  className="w-full bg-[#1a1f26] border border-[#2a2f36] rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-[#00d4ff] transition-colors"
                >
                  <option value="">Select category...</option>
                  <option value="animation">Animation</option>
                  <option value="prop">Prop</option>
                  <option value="environment">Environment</option>
                  <option value="character">Character</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-400 mb-2">Asset Link</label>
                <input
                  type="url"
                  value={formData.link}
                  onChange={(e) => setFormData(prev => ({ ...prev, link: e.target.value }))}
                  placeholder="https://..."
                  className="w-full bg-[#1a1f26] border border-[#2a2f36] rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-[#00d4ff] transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-400 mb-2">Asset Images/GIFs (Multiple)</label>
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
                    className="w-full h-48 bg-[#1a1f26] border-2 border-dashed border-[#2a2f36] rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-[#00d4ff] hover:bg-[rgba(0,212,255,0.05)] transition-all"
                  >
                    <div className="text-4xl mb-3 text-gray-500">📷</div>
                    <div className="text-sm text-gray-400 text-center">
                      Click to upload or drag & drop (PNG, JPG, GIF)
                      <br />
                      <small className="text-xs text-gray-600">Hold Ctrl/Cmd to select multiple files</small>
                    </div>
                  </label>
                </div>
                
                {formData.images.length > 0 && (
                  <div className="flex gap-2 flex-wrap mt-3">
                    {formData.images.map((img, index) => (
                      <div key={index} className="relative w-20 h-20 rounded-lg overflow-hidden border-2 border-[#2a2f36] group">
                        <img src={img} alt={`Preview ${index + 1}`} className="w-full h-full object-cover" />
                        <button
                          onClick={() => removeImage(index, false)}
                          className="absolute top-1 right-1 w-5 h-5 bg-red-500/90 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-5 border-t border-[#1a1f26] flex gap-3 justify-end">
              <button
                onClick={closeModal}
                className="px-6 py-2.5 bg-[#1a1f26] text-gray-400 rounded-lg hover:bg-[#2a2f36] hover:text-white transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={saveAsset}
                className="px-6 py-2.5 bg-gradient-to-r from-[#00d4ff] to-[#0099cc] text-white rounded-lg hover:shadow-lg hover:shadow-cyan-500/40 transition-all hover:-translate-y-0.5 font-medium"
              >
                Save Asset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Asset Modal */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[1000] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#0f1419] border border-[#2a2f36] rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-5 border-b border-[#1a1f26] flex items-center justify-between">
              <h2 className="text-xl font-bold">Edit Asset</h2>
              <button onClick={closeEditModal} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#1a1f26] text-gray-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-semibold text-gray-400 mb-2">Asset Name</label>
                <input
                  type="text"
                  value={editFormData.name}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full bg-[#1a1f26] border border-[#2a2f36] rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-[#00d4ff]"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-400 mb-2">Category</label>
                <select
                  value={editFormData.category}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, category: e.target.value }))}
                  className="w-full bg-[#1a1f26] border border-[#2a2f36] rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-[#00d4ff]"
                >
                  <option value="animation">Animation</option>
                  <option value="prop">Prop</option>
                  <option value="environment">Environment</option>
                  <option value="character">Character</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-400 mb-2">Asset Link</label>
                <input
                  type="url"
                  value={editFormData.link}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, link: e.target.value }))}
                  className="w-full bg-[#1a1f26] border border-[#2a2f36] rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-[#00d4ff]"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-400 mb-2">Current Images</label>
                <div className="flex gap-2 flex-wrap p-3 bg-[#1a1f26] rounded-lg border border-[#2a2f36] min-h-[60px]">
                  {editFormData.existingImages.map((img, index) => (
                    <div key={index} className="relative w-20 h-20 rounded-lg overflow-hidden border-2 border-[#2a2f36] group">
                      <img src={img} alt={`Existing ${index + 1}`} className="w-full h-full object-cover" />
                      <button
                        onClick={() => removeExistingImage(index)}
                        className="absolute top-1 right-1 w-5 h-5 bg-red-500/90 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-400 mb-2">Add More Images (Optional)</label>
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
                    className="w-full h-32 bg-[#1a1f26] border-2 border-dashed border-[#2a2f36] rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-[#00d4ff] hover:bg-[rgba(0,212,255,0.05)] transition-all"
                  >
                    <div className="text-3xl mb-2 text-gray-500">📷</div>
                    <div className="text-xs text-gray-400 text-center">Click to upload more images</div>
                  </label>
                </div>
                
                {editFormData.newImages.length > 0 && (
                  <div className="flex gap-2 flex-wrap mt-3">
                    {editFormData.newImages.map((img, index) => (
                      <div key={index} className="relative w-20 h-20 rounded-lg overflow-hidden border-2 border-cyan-500 group shadow-cyan-500/20">
                        <img src={img} alt={`New ${index + 1}`} className="w-full h-full object-cover" />
                        <div className="absolute top-1 left-1 bg-cyan-500/90 text-white text-[9px] px-1.5 py-0.5 rounded font-semibold">NEW</div>
                        <button
                          onClick={() => removeImage(index, true)}
                          className="absolute top-1 right-1 w-5 h-5 bg-red-500/90 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-5 border-t border-[#1a1f26] flex gap-3 justify-end">
              <button
                onClick={closeEditModal}
                className="px-6 py-2.5 bg-[#1a1f26] text-gray-400 rounded-lg hover:bg-[#2a2f36] hover:text-white transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={saveEditedAsset}
                className="px-6 py-2.5 bg-gradient-to-r from-[#00d4ff] to-[#0099cc] text-white rounded-lg hover:shadow-lg hover:shadow-cyan-500/40 transition-all hover:-translate-y-0.5 font-medium"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Asset Detail Modal */}
      {showDetailModal && selectedAsset && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[1000] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#0f1419] border border-[#2a2f36] rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-5 border-b border-[#1a1f26] flex items-center justify-between">
              <h2 className="text-xl font-bold">Asset Details</h2>
              <button onClick={closeDetailModal} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#1a1f26] text-gray-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative bg-[#1a1f26] p-10 flex items-center justify-center min-h-[400px]">
              {selectedAsset.images && selectedAsset.images.length > 1 && (
                <>
                  <button
                    onClick={() => navigateDetailImage('prev')}
                    className="absolute left-5 top-1/2 -translate-y-1/2 w-12 h-12 bg-black/70 backdrop-blur-sm border border-white/10 rounded-full flex items-center justify-center hover:bg-cyan-500/80 hover:border-cyan-500 hover:scale-110 transition-all"
                  >
                    ‹
                  </button>
                  <button
                    onClick={() => navigateDetailImage('next')}
                    className="absolute right-5 top-1/2 -translate-y-1/2 w-12 h-12 bg-black/70 backdrop-blur-sm border border-white/10 rounded-full flex items-center justify-center hover:bg-cyan-500/80 hover:border-cyan-500 hover:scale-110 transition-all"
                  >
                    ›
                  </button>
                </>
              )}
              <img
                src={selectedAsset.images?.[currentDetailImageIndex] || ''}
                alt={selectedAsset.name}
                className="max-w-full max-h-[400px] object-contain rounded-lg"
              />
            </div>

            <div className="p-8">
              <span className={`inline-block px-3 py-1.5 rounded-md text-xs font-semibold mb-4 ${
                selectedAsset.category === 'animation'
                  ? 'bg-cyan-500/20 border border-cyan-500/50 text-[#00d4ff]'
                  : 'bg-black/50 border border-white/10'
              }`}>
                {selectedAsset.category}
              </span>
              <h2 className="text-3xl font-bold mb-2">{selectedAsset.name}</h2>
              <div className="text-sm text-gray-500 mb-6">
                ID: {selectedAsset.id} | Image {currentDetailImageIndex + 1}/{selectedAsset.images?.length || 1}
              </div>
              
              <div className="grid grid-cols-3 gap-3 pt-6 border-t border-[#1a1f26]">
                <button
                  onClick={() => {
                    closeDetailModal();
                    openEditModal(selectedAsset);
                  }}
                  className="px-6 py-3 bg-[#1a1f26] border border-[#2a2f36] rounded-lg font-semibold text-sm hover:bg-[#2a2f36] hover:border-[#00d4ff] hover:text-[#00d4ff] hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2"
                >
                  <Edit className="w-4 h-4" />
                  Edit
                </button>
                <a
                  href={selectedAsset.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3 bg-gradient-to-r from-[#00d4ff] to-[#0099cc] rounded-lg font-semibold text-sm hover:shadow-lg hover:shadow-cyan-500/40 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2"
                >
                  <LinkIcon className="w-4 h-4" />
                  Open Link
                </a>
                <button
                  onClick={() => {
                    closeDetailModal();
                    deleteAsset(selectedAsset);
                  }}
                  className="px-6 py-3 bg-[#1a1f26] border border-[#2a2f36] rounded-lg font-semibold text-sm text-red-400 hover:bg-red-500/10 hover:border-red-500 transition-all flex items-center justify-center gap-2"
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
