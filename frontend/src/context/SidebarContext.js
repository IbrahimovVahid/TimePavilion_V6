import React, { createContext, useContext, useState } from 'react';

const SidebarContext = createContext();

export const SidebarProvider = ({ children }) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  const closeMobileMenu = () => {
    console.log('🚫 Closing mobile sidebar (modal opened)');
    setIsMobileMenuOpen(false);
  };
  
  const openMobileMenu = () => {
    console.log('📱 Opening mobile sidebar');
    setIsMobileMenuOpen(true);
  };
  
  const toggleMobileMenu = () => {
    console.log('🔄 Toggling mobile sidebar');
    setIsMobileMenuOpen(prev => !prev);
  };

  return (
    <SidebarContext.Provider value={{
      isMobileMenuOpen,
      closeMobileMenu,
      openMobileMenu,
      toggleMobileMenu,
      setIsMobileMenuOpen // Keep for backward compatibility
    }}>
      {children}
    </SidebarContext.Provider>
  );
};

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider');
  }
  return context;
};