/* -------------------------------------------------------------
 * Omni Main Application Controller & Visual Renderer
 * Core Router, DOM Component Builder, and Custom Fluid Pipeline
 * Spring Physics Canvas & Animation Core.
 * ------------------------------------------------------------- */

import './style.css';
import { AppState } from './state.js';
import { SVG } from './assets.js';
import { App as CapacitorApp } from '@capacitor/app';

let html5QrcodeScanner = null;
let longPressedChatId = null;
let blockReportTargetId = null;
let chatHeaderMenuOpen = false;
let chatThemeModalOpen = false;

// Onboarding step tracking ('login' | 'otp' | 'profile')
let onboardingStep = 'login';
let enteredPhone = '';
let selectedCountryCode = '+971';

// Search terms
let spacesSearchQuery = '';
let chatsSearchQuery = '';
let discoverUserSearchQuery = '';
let activeSpaceDetailId = null;

// Share Bottom Sheet State
let activeSharePostId = null;
let selectedShareChatId = null;

// FAB Modal State
let fabModalMode = 'none'; // 'none' | 'new-chat' | 'create-group' | 'create-space' | 'edit-space' | 'new-space-post'
let newChatName = '';
let newChatPhone = '';
let newSpaceName = '';
let newSpaceTagline = '';
let editSpaceId = null;
let editSpaceName = '';
let editSpaceTagline = '';
let newSpacePostTitle = '';
let newSpacePostContent = '';
let newSpacePostImageBlob = null;
let newSpacePostSpaceId = null;
let activeSpacePostDetailId = null;
let spacePostCommentText = '';
let newChatColor = '#1E40AF';
let groupChatName = '';
let groupChatIcon = '💬';
let groupChatMembers = new Set(); // set of chat IDs

// Status viewer & composer local state
let statusViewerSlideIndex = 0;  // which slide within the active contact's status
let statusTextInput = '';         // text being typed in composer
let statusTextBg = 'linear-gradient(135deg, #1E40AF, #3B82F6)'; // chosen bg
let statusViewerTimer = null;     // auto-advance interval handle
let statusSelectedFile = null;    // file chosen for image status upload
let statusImagePreviewUrl = '';  // temporary object URL for image preview
let statusImageCaption = '';      // caption for image status
let statusTextCaption = '';       // caption for text status
let statusVoiceRecordingState = 'idle'; // 'idle' | 'recording' | 'finished'
let statusVoiceAudioUrl = '';
let statusVoiceAudioBlob = null;
let statusVoiceCaption = '';
let statusVoiceChunks = [];
let statusVoiceRecorder = null;
let statusCameraStream = null;


// Startup Splash Screen Flag
let showSplash = true;

// Initialize Mount on DOM Load
window.addEventListener('DOMContentLoaded', () => {
  // Mount target element
  const appContainer = document.getElementById('app');
  
  // Register state subscriber for dynamic reactive re-renders
  AppState.subscribe((state) => {
    renderApp(appContainer, state);
  });
  
  // First Render
  renderApp(appContainer, AppState.state);

  // Hardware Back Button Handler
  CapacitorApp.addListener('backButton', ({ canGoBack }) => {
    const s = AppState.state;
    if (s.settings && s.settings.showProfileHub) {
      AppState.updateSettings({ showProfileHub: false });
      return;
    }
    if (s.myBag && s.myBag.showMyBag) {
      AppState.toggleMyBag();
      return;
    }
    if (fabModalMode !== 'none') {
      fabModalMode = 'none';
      AppState.notify();
      return;
    }
    if (onboardingStep === 'otp' || onboardingStep === 'profile') {
      onboardingStep = 'login';
      AppState.notify();
      return;
    }
    if (activeSpaceDetailId) {
      activeSpaceDetailId = null;
      AppState.notify();
      return;
    }
    if (s.activeChatId) {
      AppState.setActiveChat(null);
      return;
    }
    
    // Default exit behavior
    if (canGoBack) {
      window.history.back();
    } else {
      CapacitorApp.exitApp();
    }
  });
});

/* -------------------------------------------------------------
 * Main Application Dispatch Router
 * ------------------------------------------------------------- */
function renderApp(container, state) {
  // Apply Dark Mode Class
  if (state.theme === 'dark') {
    document.body.classList.add('theme-dark');
  } else {
    document.body.classList.remove('theme-dark');
  }

  // 1. Initial Launch Dynamic Splash Screen Loader
  if (showSplash) {
    container.innerHTML = `
      <div class="splash-screen-container" id="splash-container">
        <div class="splash-content">
          <div class="splash-logo-wrapper">
            <img src="/Omnilogo.png.png" width="110" height="110" alt="Omni" style="display:block; object-fit:contain;" />
          </div>
          <div class="splash-wordmark">
            <img src="/omni-wordmark.png" height="38" alt="Omni" style="display:block; object-fit:contain;" />
          </div>
          <div class="splash-subtitle">One Platform. Three Spaces.</div>
          
          <div class="splash-loader-bar">
            <div class="splash-loader-progress"></div>
          </div>
        </div>
      </div>
    `;
    
    // Smooth fade-out delay
    setTimeout(() => {
      const splash = document.getElementById('splash-container');
      if (splash) {
        splash.classList.add('fade-out');
        setTimeout(() => {
          showSplash = false;
          AppState.notify(); // reactive re-render
        }, 500);
      }
    }, 2200);
    return;
  }

  // If user is not onboarded, display onboarding flow
  if (!state.user.onboarded) {
    container.innerHTML = renderOnboarding(state.user);
    bindOnboardingEvents();
    return;
  }

  // If showing Profile & Settings Hub overlay
  if (state.settings.showProfileHub) {
    container.innerHTML = renderProfileHub(state);
    bindProfileHubEvents(state);
    return;
  }
  
  // If showing My Bag overlay
  if (state.myBag && state.myBag.showMyBag) {
    container.innerHTML = renderMyBag(state);
    bindMyBagEvents(state);
    return;
  }
  
  // Dynamic Tab Header based on Chats tab vs Others
  const headerHTML = `
    <header class="app-header header-chats-tab">
      <div class="logo-group" style="margin-left: 0;">
        <span class="logo-text">Omni</span>
      </div>
      <div class="header-actions" style="margin-left: auto; display: flex; gap: 8px; align-items: center;">
        <button id="theme-toggle-btn" class="icon-btn" title="Toggle Theme" style="color: var(--text-main);">
          ${state.theme === 'dark' 
            ? `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path></svg>`
            : `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`
          }
        </button>
        <button id="profile-header-shortcut" class="icon-btn header-profile-btn" title="View Profile & Settings">
          <div class="setup-avatar-preview" style="width: 32px; height: 32px; font-size: 0.8rem;">
            <img src="${state.user.privateProfile.avatar}" alt="Avatar">
          </div>
        </button>
      </div>
    </header>
  `;

  // Main Application Frame HTML structure
  container.innerHTML = `
    <!-- Top Glassmorphic Navigation Bar -->
    ${headerHTML}
    
    <!-- Global Audio Micro-Player -->
    <div class="floating-micro-player ${state.globalAudio?.playing && !state.activeChatId ? 'active' : ''}">
      <button class="voice-play-btn" id="global-audio-toggle">
        ${state.globalAudio?.playing ? `
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
        ` : `
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
        `}
      </button>
      <div class="micro-player-info">
        <div class="micro-player-name">Voice note • ${state.globalAudio?.chatName || 'Unknown'}</div>
        <div class="micro-player-status">Playing in background</div>
      </div>
      <div class="micro-player-controls">
        <div class="voice-speed-pill" id="global-audio-speed">${state.globalAudio?.speed || 1}x</div>
        <button class="icon-btn" id="global-audio-close" style="padding: 4px;">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
    </div>

    <!-- Core Dynamic App Screen Contents -->
    <main class="app-view-container" id="view-content">
      ${renderActiveView(state)}
    </main>

    <!-- Bottom Navigation Bar with Active Indicators -->
    <nav class="app-navigation">
      <button class="nav-tab ${state.activeTab === 'chats' ? 'active' : ''}" data-tab="chats" id="tab-btn-chats">
        ${SVG.ChatTab(state.activeTab === 'chats' ? '#1E40AF' : '#64748B')}
        <span>CHATS</span>
        ${getUnreadCountHTML(state, 'chats')}
      </button>
      <button class="nav-tab ${state.activeTab === 'spaces' ? 'active' : ''}" data-tab="spaces" id="tab-btn-spaces">
        ${SVG.SpacesTab(state.activeTab === 'spaces' ? '#1E40AF' : '#64748B')}
        <span>SPACES</span>
      </button>
      <button class="nav-tab ${state.activeTab === 'discover' ? 'active' : ''}" data-tab="discover" id="tab-btn-discover">
        ${SVG.DiscoverTab(state.activeTab === 'discover' ? '#1E40AF' : '#64748B')}
        <span>DISCOVER</span>
      </button>
    </nav>
    
    <!-- Global FAB Modals -->
    ${renderQrScannerSheet(state)}
    ${renderFabModal(state)}
    
    <!-- Long Press Action Sheet -->
    ${renderLongPressSheet(state)}
    
    <!-- Block & Report Modal -->
    ${renderBlockReportModal(state)}
    
    <!-- Export Preview Modal -->
    ${renderExportPreviewModal(state)}

    <!-- Active Audio Call Overlay -->
    ${renderAudioCallOverlay(state)}
    
    <!-- Theme Selection Modal -->
    ${chatThemeModalOpen ? `
      <div class="fab-modal-overlay active" style="z-index: 10000; align-items: center; justify-content: center;">
        <div class="fab-modal-content" style="width: 90%; max-width: 400px; border-radius: 20px; background: white; padding: 24px;">
          <div class="fab-modal-header" style="margin-bottom: 20px;">
            <h3>Choose Theme</h3>
            <button class="icon-btn" id="close-theme-picker-btn">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F172A" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;">
            <div class="theme-picker-card" data-theme-id="default" style="padding: 16px; background: #F1F5F9; border-radius: 12px; cursor: pointer; text-align: center;">Default</div>
            <div class="theme-picker-card" data-theme-id="ocean" style="padding: 16px; background: #E0F2FE; border-radius: 12px; cursor: pointer; text-align: center;">Ocean</div>
            <div class="theme-picker-card" data-theme-id="sunset" style="padding: 16px; background: #FFEDD5; border-radius: 12px; cursor: pointer; text-align: center;">Sunset</div>
          </div>
        </div>
      </div>
    ` : ''}
  `;
  
  // Bind standard app event handlers
  bindAppEvents(state);
}

// Unread count HTML badge helper
function getUnreadCountHTML(state, tab) {
  if (tab === 'chats') {
    const totalUnread = state.chats.reduce((sum, chat) => sum + chat.unreadCount, 0);
    if (totalUnread > 0) {
      return `<span class="tab-badge" id="chats-badge">${totalUnread}</span>`;
    }
  }
  return '';
}

// Highlight query matches inside text with a <mark> tag
function highlightMatch(text, query) {
  if (!query || !query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`(${escaped})`, 'gi'), '<mark class="search-highlight">$1</mark>');
}

/* -------------------------------------------------------------
 * Audio Call Overlay Renderer
 * ------------------------------------------------------------- */
function renderAudioCallOverlay(state) {
  if (!state.activeCall) return '';
  const chat = state.chats.find(c => c.id === state.activeCall.chatId);
  if (!chat) return '';
  
  const isRinging = state.activeCall.status === 'ringing';
  
  return `
    <div class="audio-call-overlay" style="position:fixed; top:0; left:0; width:100%; height:100%; z-index:9999; display:flex; flex-direction:column; align-items:center; justify-content:space-between; padding: 60px 20px 40px; background: rgba(15, 23, 42, 0.95); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); color: white;">
      
      <div style="display:flex; flex-direction:column; align-items:center; gap: 24px; margin-top: 40px;">
        <div class="call-avatar-wrapper" style="position:relative;">
          <div class="${isRinging ? 'pulse-ring' : ''}" style="position:absolute; top:-20px; left:-20px; right:-20px; bottom:-20px; border-radius:50%; background:rgba(255,255,255,0.1); z-index:-1;"></div>
          <img src="${chat.avatar}" style="width: 140px; height: 140px; border-radius: 50%; object-fit: cover; box-shadow: 0 8px 32px rgba(0,0,0,0.4); border: 4px solid rgba(255,255,255,0.1);">
        </div>
        <div style="text-align:center;">
          <h2 style="font-size: 1.8rem; font-weight: 600; margin: 0 0 8px;">${chat.name}</h2>
          <p id="call-status-text" style="font-size: 1.1rem; color: rgba(255,255,255,0.7); margin: 0;">${isRinging ? 'Calling...' : '00:00'}</p>
        </div>
      </div>
      
      <div class="call-controls" style="display:flex; align-items:center; justify-content:center; gap: 32px; margin-bottom: 20px;">
        ${!isRinging ? `
          <button class="call-control-btn icon-btn" id="call-mute-btn" style="width: 56px; height: 56px; border-radius: 50%; background: rgba(255,255,255,0.15); color: white; display:flex; align-items:center; justify-content:center; border:none; cursor:pointer;">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="22"></line></svg>
          </button>
        ` : ''}
        
        <button class="call-control-btn icon-btn" id="call-end-btn" style="width: 72px; height: 72px; border-radius: 50%; background: #EF4444; color: white; display:flex; align-items:center; justify-content:center; box-shadow: 0 8px 24px rgba(239, 68, 68, 0.4); border:none; cursor:pointer; transition: transform 0.2s;">
          <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"></path><line x1="23" y1="1" x2="1" y2="23"></line></svg>
        </button>

        ${!isRinging ? `
          <button class="call-control-btn icon-btn" id="call-speaker-btn" style="width: 56px; height: 56px; border-radius: 50%; background: rgba(255,255,255,0.15); color: white; display:flex; align-items:center; justify-content:center; border:none; cursor:pointer;">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>
          </button>
        ` : ''}
      </div>
    </div>
  `;
}

/* -------------------------------------------------------------
 * Long Press Action Sheet
 * ------------------------------------------------------------- */
function renderLongPressSheet(state) {
  if (!longPressedChatId) return '';
  const chat = state.chats.find(c => c.id === longPressedChatId);
  if (!chat) return '';
  const isPinned = chat.isChatPinned;
  return `
    <div class="fab-modal-overlay active" id="long-press-overlay" style="z-index: 9999;">
      <div class="fab-modal-content" style="bottom: 0; position: absolute; width: 100%; border-radius: 20px 20px 0 0; background: white;">
        <div class="fab-modal-header">
          <h3>Chat Options</h3>
          <button class="icon-btn" id="close-long-press-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F172A" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div class="fab-modal-body" style="padding: 16px 24px 32px; display: flex; flex-direction: column; gap: 16px;">
          <div style="display:flex; align-items:center; gap: 12px; margin-bottom: 12px;">
             <img src="${chat.avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;">
             <div style="font-weight: 600;">${chat.name}</div>
          </div>
          <button class="btn-primary" id="pin-chat-btn" style="background: var(--bg-app); color: var(--text-main); justify-content: flex-start;">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="${isPinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" style="margin-right: 8px;"><path d="M16 11V6.5a4 4 0 0 0-8 0V11l-2 3v2h5.5v5l1.5 2 1.5-2v-5H20v-2l-2-3z"></path></svg>
            ${isPinned ? 'Unpin Chat' : 'Pin Chat'}
          </button>
          <button class="btn-primary" id="delete-chat-btn" style="background: #FEF2F2; color: #DC2626; justify-content: flex-start;">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: 8px;"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>
            Delete Chat
          </button>
        </div>
      </div>
    </div>
  `;
}

/* -------------------------------------------------------------
 * Block & Report Modal
 * ------------------------------------------------------------- */
function renderBlockReportModal(state) {
  if (!blockReportTargetId) return '';
  const chat = state.chats.find(c => c.id === blockReportTargetId);
  if (!chat) return '';
  
  return `
    <div class="fab-modal-overlay active" id="block-report-overlay" style="z-index: 10000;">
      <div class="fab-modal-content" style="bottom: 0; position: absolute; width: 100%; border-radius: 20px 20px 0 0; background: white;">
        <div class="fab-modal-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: 12px; margin-bottom: 16px;">
          <h3 style="color: #DC2626; display: flex; align-items: center; gap: 8px;">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
            Block & Report
          </h3>
          <button class="icon-btn" id="close-block-modal-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F172A" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div class="fab-modal-body" style="padding: 0 24px 32px; display: flex; flex-direction: column; gap: 16px;">
          <div style="font-size: 0.95rem; color: var(--text-dark);">
            You are about to block <strong>${chat.name}</strong>. They will no longer be able to message you.
          </div>
          <div style="margin-top: 8px;">
            <label style="font-size: 0.85rem; font-weight: 600; color: var(--text-muted); display: block; margin-bottom: 8px;">Reason for reporting (Optional)</label>
            <select id="report-reason-select" style="width: 100%; padding: 12px; border-radius: 8px; border: 1px solid var(--border-color); background: var(--bg-main); font-family: inherit; font-size: 0.95rem;">
              <option value="none">Just Block (No Report)</option>
              <option value="spam">Spam or Unwanted Content</option>
              <option value="harassment">Harassment or Bullying</option>
              <option value="scam">Scam or Fraud</option>
              <option value="inappropriate">Inappropriate Content</option>
            </select>
          </div>
          <button class="btn-primary" id="confirm-block-btn" style="background: #DC2626; color: white; margin-top: 16px; padding: 14px;">
            Confirm Block
          </button>
        </div>
      </div>
    </div>
  `;
}

/* -------------------------------------------------------------
 * Export Preview Modal & HTML Generator
 * ------------------------------------------------------------- */
function generateModernChatExport(chat, state) {
  const me = state.user.privateProfile.name || 'Me';
  const myAvatar = state.user.privateProfile.avatar;
  const dateStr = new Date().toLocaleDateString();

  let messagesHtml = chat.messages.map(m => {
    const isMe = m.sender === 'outgoing';
    const align = isMe ? 'flex-end' : 'flex-start';
    const bg = isMe ? '#10B981' : '#F1F5F9';
    const color = isMe ? '#FFFFFF' : '#0F172A';
    const borderRadius = isMe ? '18px 18px 4px 18px' : '18px 18px 18px 4px';
    const text = m.text || `[${m.type ? m.type.toUpperCase() : 'MEDIA'}]`;

    return `
      <div style="display: flex; flex-direction: column; align-items: ${align}; margin-bottom: 12px; width: 100%;">
        <div style="max-width: 75%; background: ${bg}; color: ${color}; padding: 12px 16px; border-radius: ${borderRadius}; font-size: 15px; line-height: 1.4; box-shadow: 0 1px 2px rgba(0,0,0,0.05);">
          ${text}
        </div>
        <div style="font-size: 11px; color: #94A3B8; margin-top: 4px; padding: 0 4px;">
          ${m.time}
        </div>
      </div>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Chat Export: ${chat.name}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background-color: #F8FAFC; margin: 0; padding: 0; display: flex; justify-content: center; }
    .export-container { width: 100%; max-width: 600px; background: white; min-height: 100vh; box-shadow: 0 0 20px rgba(0,0,0,0.05); }
    .header { background: rgba(255, 255, 255, 0.9); backdrop-filter: blur(10px); position: sticky; top: 0; padding: 20px; border-bottom: 1px solid #E2E8F0; display: flex; align-items: center; gap: 16px; z-index: 10; }
    .header img { width: 50px; height: 50px; border-radius: 50%; object-fit: cover; }
    .header-info { flex: 1; }
    .header-info h2 { margin: 0 0 4px; font-size: 1.2rem; color: #0F172A; }
    .header-info p { margin: 0; font-size: 0.85rem; color: #64748B; }
    .chat-body { padding: 20px; display: flex; flex-direction: column; }
    .footer { padding: 20px; text-align: center; color: #94A3B8; font-size: 0.8rem; border-top: 1px solid #F1F5F9; }
  </style>
</head>
<body>
  <div class="export-container">
    <div class="header">
      <img src="${chat.avatar}" alt="Avatar">
      <div class="header-info">
        <h2>${chat.name}</h2>
        <p>Chat Export • Generated on ${dateStr}</p>
      </div>
    </div>
    <div class="chat-body">
      ${messagesHtml}
    </div>
    <div class="footer">
      Exported securely from Omni
    </div>
  </div>
</body>
</html>`;
}

function renderExportPreviewModal(state) {
  if (!state.activeExportPreviewId) return '';
  const chat = state.chats.find(c => c.id === state.activeExportPreviewId);
  if (!chat) return '';

  return `
    <div class="fab-modal-overlay active" id="export-preview-overlay" style="z-index: 10000; display: flex; flex-direction: column;">
      <div style="background: white; width: 100%; height: 100%; display: flex; flex-direction: column; position: relative;">
        <!-- Modal Header -->
        <div style="padding: 16px 20px; border-bottom: 1px solid var(--border-light); display: flex; justify-content: space-between; align-items: center; background: var(--bg-card); z-index: 10;">
          <h2 style="margin: 0; font-size: 1.1rem; font-weight: 600; color: var(--text-main);">Export Preview</h2>
          <button class="icon-btn" id="close-export-preview-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <!-- Preview Area -->
        <div style="flex: 1; overflow: auto; background: #F8FAFC; padding: 20px; display: flex; justify-content: center;">
          <div style="width: 100%; max-width: 400px; background: white; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.08); overflow: hidden; display: flex; flex-direction: column;">
            
            <div style="padding: 16px; border-bottom: 1px solid #E2E8F0; display: flex; align-items: center; gap: 12px; background: #ffffff;">
              <img src="${chat.avatar}" style="width: 40px; height: 40px; border-radius: 50%; object-fit: cover;">
              <div>
                <div style="font-weight: 600; color: #0F172A;">${chat.name}</div>
                <div style="font-size: 0.75rem; color: #64748B;">HTML Document Format</div>
              </div>
            </div>
            
            <div style="padding: 16px; flex: 1; overflow-y: auto; background: #ffffff; display: flex; flex-direction: column; gap: 12px; max-height: 50vh;">
              ${chat.messages.slice(0, 5).map(m => {
                const isMe = m.sender === 'outgoing';
                const bg = isMe ? '#10B981' : '#F1F5F9';
                const color = isMe ? '#FFFFFF' : '#0F172A';
                return `
                  <div style="align-self: ${isMe ? 'flex-end' : 'flex-start'}; max-width: 80%; background: ${bg}; color: ${color}; padding: 8px 12px; border-radius: 12px; font-size: 0.85rem;">
                    ${m.text || '[Media]'}
                  </div>
                `;
              }).join('')}
              ${chat.messages.length > 5 ? `<div style="text-align: center; color: #94A3B8; font-size: 0.75rem; margin-top: 8px;">+ ${chat.messages.length - 5} more messages...</div>` : ''}
            </div>
          </div>
        </div>

        <!-- Footer Actions -->
        <div style="padding: 20px; background: var(--bg-card); border-top: 1px solid var(--border-light); display: flex; gap: 12px;">
          <button id="cancel-export-btn" style="flex: 1; padding: 14px; border-radius: 12px; border: 1px solid var(--border-color); background: transparent; color: var(--text-main); font-weight: 600; cursor: pointer;">Cancel</button>
          <button id="confirm-download-export-btn" style="flex: 2; padding: 14px; border-radius: 12px; border: none; background: var(--primary); color: white; font-weight: 600; cursor: pointer; display: flex; justify-content: center; align-items: center; gap: 8px;">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            Download .HTML
          </button>
        </div>
      </div>
    </div>
  `;
}

let activeCallTimer = null;
let activeCallSeconds = 0;

function bindAudioCallEvents(state) {
  // Call initialization from Chat Details
  const audioCallBtn = document.getElementById('audio-call-btn');
  if (audioCallBtn) {
    audioCallBtn.addEventListener('click', () => {
      chatHeaderMenuOpen = false; // Close menu on click
      state.activeCall = {
        chatId: state.activeChatId,
        status: 'ringing'
      };
      AppState.notify();
      
      // Simulate answer after 3 seconds
      setTimeout(() => {
        if (state.activeCall && state.activeCall.status === 'ringing') {
          state.activeCall.status = 'active';
          state.activeCall.startTime = Date.now();
          AppState.notify();
        }
      }, 3000);
    });
  }

  // Chat Block/Report Button
  const blockReportBtn = document.getElementById('block-report-btn');
  if (blockReportBtn) {
    blockReportBtn.addEventListener('click', () => {
      chatHeaderMenuOpen = false; // Close menu on click
      blockReportTargetId = state.activeChatId;
      AppState.notify();
    });
  }

  // Header Menu Toggle
  const chatHeaderMenuBtn = document.getElementById('chat-header-menu-btn');
  if (chatHeaderMenuBtn) {
    chatHeaderMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      chatHeaderMenuOpen = !chatHeaderMenuOpen;
      AppState.notify();
    });
  }

  // Auto-close menu on outside click
  const closeMenuOnClickOutside = () => {
    if (chatHeaderMenuOpen) {
      chatHeaderMenuOpen = false;
      AppState.notify();
    }
  };
  document.body.removeEventListener('click', closeMenuOnClickOutside);
  document.body.addEventListener('click', closeMenuOnClickOutside);

  // Block Modal Events
  const closeBlockBtn = document.getElementById('close-block-modal-btn');
  if (closeBlockBtn) {
    closeBlockBtn.addEventListener('click', () => {
      blockReportTargetId = null;
      AppState.notify();
    });
  }

  const confirmBlockBtn = document.getElementById('confirm-block-btn');
  if (confirmBlockBtn) {
    confirmBlockBtn.addEventListener('click', () => {
      const select = document.getElementById('report-reason-select');
      const reason = select ? select.value : 'none';
      AppState.blockAndReportContact(blockReportTargetId, reason);
      blockReportTargetId = null;
    });
  }

  // Export Chat Event
  const exportChatBtn = document.getElementById('export-chat-btn');
  if (exportChatBtn) {
    exportChatBtn.addEventListener('click', () => {
      chatHeaderMenuOpen = false;
      AppState.openExportPreview(state.activeChatId);
    });
  }

  // Export Preview Modal Events
  const closeExportBtn = document.getElementById('close-export-preview-btn');
  const cancelExportBtn = document.getElementById('cancel-export-btn');
  const handleCloseExport = () => { AppState.closeExportPreview(); };
  if (closeExportBtn) closeExportBtn.addEventListener('click', handleCloseExport);
  if (cancelExportBtn) cancelExportBtn.addEventListener('click', handleCloseExport);

  const confirmDownloadBtn = document.getElementById('confirm-download-export-btn');
  if (confirmDownloadBtn) {
    confirmDownloadBtn.addEventListener('click', () => {
      const chat = state.chats.find(c => c.id === state.activeExportPreviewId);
      if (chat) {
        const htmlContent = generateModernChatExport(chat, state);
        const blob = new Blob([htmlContent], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Omni_Chat_Export_${chat.name.replace(/\\s+/g, '_')}.html`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
      AppState.closeExportPreview();
    });
  }

  // Clear Chat Event
  const clearChatBtn = document.getElementById('clear-chat-btn');
  if (clearChatBtn) {
    clearChatBtn.addEventListener('click', () => {
      chatHeaderMenuOpen = false;
      const confirmClear = confirm('Are you sure you want to clear this chat history?');
      if (confirmClear) {
        AppState.clearChatHistory(state.activeChatId);
      } else {
        AppState.notify();
      }
    });
  }

  // Disappearing Messages Event
  const disappearMsgBtn = document.getElementById('disappear-msg-btn');
  if (disappearMsgBtn) {
    disappearMsgBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      chatHeaderMenuOpen = false;
      AppState.openDisappearingMessages(state.activeChatId);
    });
  }

  // Change Theme Event
  const changeThemeBtn = document.getElementById('change-theme-btn');
  if (changeThemeBtn) {
    changeThemeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      chatHeaderMenuOpen = false;
      chatThemeModalOpen = true;
      AppState.notify();
    });
  }

  // Close Theme Picker
  const closeThemePickerBtn = document.getElementById('close-theme-picker-btn');
  if (closeThemePickerBtn) {
    closeThemePickerBtn.addEventListener('click', () => {
      chatThemeModalOpen = false;
      AppState.notify();
    });
  }

  // Select Theme
  const themeCards = document.querySelectorAll('.theme-picker-card');
  themeCards.forEach(card => {
    card.addEventListener('click', (e) => {
      const themeId = e.currentTarget.getAttribute('data-theme-id');
      AppState.setChatTheme(state.activeChatId, themeId);
      chatThemeModalOpen = false; // close automatically on selection
    });
  });

  // Disappear Modal Events
  const closeDisappearModalBtn = document.getElementById('close-disappear-modal-btn');
  if (closeDisappearModalBtn) {
    closeDisappearModalBtn.addEventListener('click', () => {
      AppState.closeDisappearingMessages();
    });
  }
  
  const disappearModalOverlay = document.getElementById('disappear-modal-overlay');
  if (disappearModalOverlay) {
    disappearModalOverlay.addEventListener('click', () => {
      AppState.closeDisappearingMessages();
    });
  }

  // Update styling dynamically when user clicks a radio option
  const disappearRadios = document.querySelectorAll('input[name="disappear-timer"]');
  disappearRadios.forEach(radio => {
    radio.addEventListener('change', (e) => {
      document.querySelectorAll('input[name="disappear-timer"]').forEach(r => {
        const label = r.closest('label');
        if (r.checked) {
          label.style.background = 'rgba(30, 64, 175, 0.1)';
          label.style.borderColor = 'var(--primary)';
          label.querySelector('div').style.color = 'var(--primary)';
        } else {
          label.style.background = 'var(--bg-main)';
          label.style.borderColor = 'var(--border-light)';
          label.querySelector('div').style.color = 'var(--text-main)';
        }
      });
    });
  });

  const saveDisappearTimerBtn = document.getElementById('save-disappear-timer-btn');
  if (saveDisappearTimerBtn) {
    saveDisappearTimerBtn.addEventListener('click', () => {
      const selectedRadio = document.querySelector('input[name="disappear-timer"]:checked');
      if (selectedRadio) {
        AppState.setDisappearingTimer(state.activeChatId, selectedRadio.value);
        
        // Show success toast
        const toast = document.createElement('div');
        toast.className = 'status-feedback-toast show';
        const labels = {
          'off': 'Disappearing messages turned off',
          '24h': 'Messages will disappear after 24 hours',
          '7d': 'Messages will disappear after 7 days',
          '90d': 'Messages will disappear after 90 days'
        };
        toast.textContent = labels[selectedRadio.value];
        toast.style.position = 'fixed';
        toast.style.zIndex = '10000';
        document.body.appendChild(toast);
        
        setTimeout(() => {
          toast.classList.remove('show');
          setTimeout(() => toast.remove(), 300);
        }, 3000);
      }
    });
  }

  // Inside Call Overlay
  if (state.activeCall) {
    const endCallBtn = document.getElementById('call-end-btn');
    if (endCallBtn) {
      endCallBtn.addEventListener('click', () => {
        state.activeCall = null;
        if (activeCallTimer) {
          clearInterval(activeCallTimer);
          activeCallTimer = null;
        }
        AppState.notify();
      });
    }
    
    // Timer Logic for Active Calls
    const statusText = document.getElementById('call-status-text');
    if (state.activeCall.status === 'active' && statusText) {
      if (!activeCallTimer) {
        activeCallSeconds = 0;
        activeCallTimer = setInterval(() => {
          if (!state.activeCall) {
            clearInterval(activeCallTimer);
            activeCallTimer = null;
            return;
          }
          activeCallSeconds++;
          const m = String(Math.floor(activeCallSeconds / 60)).padStart(2, '0');
          const s = String(activeCallSeconds % 60).padStart(2, '0');
          const statusTextEl = document.getElementById('call-status-text');
          if (statusTextEl) {
            statusTextEl.textContent = `${m}:${s}`;
          }
        }, 1000);
      }
    }
    
    // Toggle Mute / Speaker Visuals
    const muteBtn = document.getElementById('call-mute-btn');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        muteBtn.style.background = muteBtn.style.background.includes('255, 255, 255, 0.4') 
          ? 'rgba(255,255,255,0.15)' 
          : 'rgba(255,255,255,0.4)';
      });
    }
    
    const speakerBtn = document.getElementById('call-speaker-btn');
    if (speakerBtn) {
      speakerBtn.addEventListener('click', () => {
        speakerBtn.style.background = speakerBtn.style.background.includes('255, 255, 255, 0.4') 
          ? 'rgba(255,255,255,0.15)' 
          : 'rgba(255,255,255,0.4)';
      });
    }
  }
}


/* -------------------------------------------------------------
 * Onboarding Views Renderers
 * ------------------------------------------------------------- */
function renderOnboarding(userState) {
  if (onboardingStep === 'login') {
    return `
      <div class="onboarding-screen">
        <div class="onboarding-body">
          <div class="onboarding-logo">
            <img src="/Omnilogo.png.png" width="90" height="90" alt="Omni" style="display:block; object-fit:contain; margin: 0 auto;" />
          </div>
          <div style="display:flex; justify-content:center; margin-bottom:4px;">
            <img src="/omni-wordmark.png" height="36" alt="Omni" style="display:block; object-fit:contain;" />
          </div>
          <p class="onboarding-subtitle">One seamless platform. Three private, community, and public spaces.</p>
          
          <div class="phone-input-group">
            <select class="country-select" id="country-select">
              <option value="+213" ${selectedCountryCode === '+213' ? 'selected' : ''}>+213 🇩🇿</option>
              <option value="+244" ${selectedCountryCode === '+244' ? 'selected' : ''}>+244 🇦🇴</option>
              <option value="+229" ${selectedCountryCode === '+229' ? 'selected' : ''}>+229 🇧🇯</option>
              <option value="+267" ${selectedCountryCode === '+267' ? 'selected' : ''}>+267 🇧🇼</option>
              <option value="+226" ${selectedCountryCode === '+226' ? 'selected' : ''}>+226 🇧🇫</option>
              <option value="+257" ${selectedCountryCode === '+257' ? 'selected' : ''}>+257 🇧🇮</option>
              <option value="+238" ${selectedCountryCode === '+238' ? 'selected' : ''}>+238 🇨🇻</option>
              <option value="+237" ${selectedCountryCode === '+237' ? 'selected' : ''}>+237 🇨🇲</option>
              <option value="+236" ${selectedCountryCode === '+236' ? 'selected' : ''}>+236 🇨🇫</option>
              <option value="+235" ${selectedCountryCode === '+235' ? 'selected' : ''}>+235 🇹🇩</option>
              <option value="+269" ${selectedCountryCode === '+269' ? 'selected' : ''}>+269 🇰🇲</option>
              <option value="+242" ${selectedCountryCode === '+242' ? 'selected' : ''}>+242 🇨🇬</option>
              <option value="+243" ${selectedCountryCode === '+243' ? 'selected' : ''}>+243 🇨🇩</option>
              <option value="+225" ${selectedCountryCode === '+225' ? 'selected' : ''}>+225 🇨🇮</option>
              <option value="+253" ${selectedCountryCode === '+253' ? 'selected' : ''}>+253 🇩🇯</option>
              <option value="+20" ${selectedCountryCode === '+20' ? 'selected' : ''}>+20 🇪🇬</option>
              <option value="+240" ${selectedCountryCode === '+240' ? 'selected' : ''}>+240 🇬🇶</option>
              <option value="+291" ${selectedCountryCode === '+291' ? 'selected' : ''}>+291 🇪🇷</option>
              <option value="+268" ${selectedCountryCode === '+268' ? 'selected' : ''}>+268 🇸🇿</option>
              <option value="+251" ${selectedCountryCode === '+251' ? 'selected' : ''}>+251 🇪🇹</option>
              <option value="+241" ${selectedCountryCode === '+241' ? 'selected' : ''}>+241 🇬🇦</option>
              <option value="+220" ${selectedCountryCode === '+220' ? 'selected' : ''}>+220 🇬🇲</option>
              <option value="+233" ${selectedCountryCode === '+233' ? 'selected' : ''}>+233 🇬🇭</option>
              <option value="+224" ${selectedCountryCode === '+224' ? 'selected' : ''}>+224 🇬🇳</option>
              <option value="+245" ${selectedCountryCode === '+245' ? 'selected' : ''}>+245 🇬🇼</option>
              <option value="+254" ${selectedCountryCode === '+254' ? 'selected' : ''}>+254 🇰🇪</option>
              <option value="+266" ${selectedCountryCode === '+266' ? 'selected' : ''}>+266 🇱🇸</option>
              <option value="+231" ${selectedCountryCode === '+231' ? 'selected' : ''}>+231 🇱🇷</option>
              <option value="+218" ${selectedCountryCode === '+218' ? 'selected' : ''}>+218 🇱🇾</option>
              <option value="+261" ${selectedCountryCode === '+261' ? 'selected' : ''}>+261 🇲🇬</option>
              <option value="+265" ${selectedCountryCode === '+265' ? 'selected' : ''}>+265 🇲🇼</option>
              <option value="+223" ${selectedCountryCode === '+223' ? 'selected' : ''}>+223 🇲🇱</option>
              <option value="+222" ${selectedCountryCode === '+222' ? 'selected' : ''}>+222 🇲🇷</option>
              <option value="+230" ${selectedCountryCode === '+230' ? 'selected' : ''}>+230 🇲🇺</option>
              <option value="+212" ${selectedCountryCode === '+212' ? 'selected' : ''}>+212 🇲🇦</option>
              <option value="+258" ${selectedCountryCode === '+258' ? 'selected' : ''}>+258 🇲🇿</option>
              <option value="+264" ${selectedCountryCode === '+264' ? 'selected' : ''}>+264 🇳🇦</option>
              <option value="+227" ${selectedCountryCode === '+227' ? 'selected' : ''}>+227 🇳🇪</option>
              <option value="+234" ${selectedCountryCode === '+234' ? 'selected' : ''}>+234 🇳🇬</option>
              <option value="+250" ${selectedCountryCode === '+250' ? 'selected' : ''}>+250 🇷🇼</option>
              <option value="+239" ${selectedCountryCode === '+239' ? 'selected' : ''}>+239 🇸🇹</option>
              <option value="+221" ${selectedCountryCode === '+221' ? 'selected' : ''}>+221 🇸🇳</option>
              <option value="+248" ${selectedCountryCode === '+248' ? 'selected' : ''}>+248 🇸🇨</option>
              <option value="+232" ${selectedCountryCode === '+232' ? 'selected' : ''}>+232 🇸🇱</option>
              <option value="+252" ${selectedCountryCode === '+252' ? 'selected' : ''}>+252 🇸🇴</option>
              <option value="+27" ${selectedCountryCode === '+27' ? 'selected' : ''}>+27 🇿🇦</option>
              <option value="+211" ${selectedCountryCode === '+211' ? 'selected' : ''}>+211 🇸🇸</option>
              <option value="+249" ${selectedCountryCode === '+249' ? 'selected' : ''}>+249 🇸🇩</option>
              <option value="+255" ${selectedCountryCode === '+255' ? 'selected' : ''}>+255 🇹🇿</option>
              <option value="+228" ${selectedCountryCode === '+228' ? 'selected' : ''}>+228 🇹🇬</option>
              <option value="+216" ${selectedCountryCode === '+216' ? 'selected' : ''}>+216 🇹🇳</option>
              <option value="+256" ${selectedCountryCode === '+256' ? 'selected' : ''}>+256 🇺🇬</option>
              <option value="+260" ${selectedCountryCode === '+260' ? 'selected' : ''}>+260 🇿🇲</option>
              <option value="+263" ${selectedCountryCode === '+263' ? 'selected' : ''}>+263 🇿🇼</option>
              <option value="+971" ${selectedCountryCode === '+971' ? 'selected' : ''}>+971 🇦🇪</option>
              <option value="+1" ${selectedCountryCode === '+1' ? 'selected' : ''}>+1 🇺🇸</option>
              <option value="+44" ${selectedCountryCode === '+44' ? 'selected' : ''}>+44 🇬🇧</option>
            </select>
            <input type="tel" class="phone-input" id="phone-input" placeholder="Phone number" value="${enteredPhone}">
          </div>
          
          <button class="btn-primary" id="get-otp-btn">
            Get Verification Code
          </button>
          
          <button class="onboarding-whatsapp-option" id="whatsapp-login-btn">
            ${SVG.WhatsApp('#15803D')}
            Receive via WhatsApp instead
          </button>
        </div>
        <div class="desktop-footer" style="text-align: center;">
          <p>Develop By: Mokars Tech</p>
        </div>
      </div>
    `;
  }
  
  if (onboardingStep === 'otp') {
    return `
      <div class="onboarding-screen">
        <div class="onboarding-body">
          <button class="icon-btn" id="otp-back-btn" style="align-self: flex-start; margin-bottom: 20px;">
            ${SVG.Back('#0F172A')}
          </button>
          
          <h2 class="onboarding-title" style="font-size: 1.8rem; margin-top: 10px;">Enter Code</h2>
          <p class="onboarding-subtitle" style="margin-bottom: 20px;">
            We sent a verification code to <strong>${selectedCountryCode} ${enteredPhone}</strong>
          </p>
          
          <div class="otp-input-container" style="max-width: 340px; justify-content: center; gap: 8px;">
            <input type="text" maxlength="1" class="otp-box" data-idx="1" style="width: 40px; height: 48px; font-size: 1.25rem;">
            <input type="text" maxlength="1" class="otp-box" data-idx="2" style="width: 40px; height: 48px; font-size: 1.25rem;">
            <input type="text" maxlength="1" class="otp-box" data-idx="3" style="width: 40px; height: 48px; font-size: 1.25rem;">
            <input type="text" maxlength="1" class="otp-box" data-idx="4" style="width: 40px; height: 48px; font-size: 1.25rem;">
            <input type="text" maxlength="1" class="otp-box" data-idx="5" style="width: 40px; height: 48px; font-size: 1.25rem;">
            <input type="text" maxlength="1" class="otp-box" data-idx="6" style="width: 40px; height: 48px; font-size: 1.25rem;">
          </div>
          
          <button class="btn-primary" id="verify-otp-btn" style="margin-top: 20px;">
            Verify & Create Account
          </button>
          
          <p class="onboarding-subtitle" style="margin-top: 24px; font-size: 0.85rem;">
            Didn't receive code? <span style="color: #1E40AF; font-weight:600; cursor:pointer;" id="resend-otp-btn">Resend Code</span>
          </p>
        </div>
      </div>
    `;
  }
  
  if (onboardingStep === 'profile') {
    return `
      <div class="onboarding-screen" style="padding-top: 40px;">
        <div class="onboarding-body" style="margin-top: 10px;">
          <h2 class="onboarding-title" style="font-size: 1.8rem; margin-bottom: 4px;">Choose Identity</h2>
          <p class="onboarding-subtitle" style="margin-bottom: 24px;">Omni uses a dual profile to keep your public handles separate from personal chats.</p>
          
          <div class="profile-setup-container">
            <!-- Private Profile Setup Card -->
            <div class="profile-card-setup private">
              <h4>🔒 Private Chats Persona (Friends)</h4>
              <div class="profile-input-row">
                <div class="setup-avatar-preview">KS</div>
                <input type="text" class="setup-field" id="private-name-input" placeholder="Real Name (e.g. Kofi Silva)" value="${userState.privateProfile.name}">
              </div>
              <p style="font-size: 0.72rem; color: var(--text-muted); margin-left: 60px; text-align: left;">
                Only close friends who have your phone number will see this name.
              </p>
            </div>
            
            <!-- Public Persona Card -->
            <div class="profile-card-setup public">
              <h4>📣 Public & Spaces Handle (Global)</h4>
              <div class="profile-input-row">
                <div class="setup-avatar-preview" style="background: #FEF3C7; color: #D97706;">@</div>
                <input type="text" class="setup-field" id="public-handle-input" placeholder="Username (e.g. @kofi_tech)" value="@kofi_silva">
              </div>
              <p style="font-size: 0.72rem; color: var(--text-muted); margin-left: 60px; text-align: left;">
                This handle represents you on the public Discover feed and community Spaces.
              </p>
            </div>
          </div>
          
          <button class="btn-primary" id="complete-onboarding-btn" style="margin-top: 32px;">
            Enter Omni Space
          </button>
        </div>
    `;
  }

  if (onboardingStep === 'restore') {
    return `
      <div class="onboarding-screen" style="padding-top: 40px;">
        <div class="onboarding-body" style="margin-top: 10px;">
          <h2 class="onboarding-title" style="font-size: 1.8rem; margin-bottom: 4px;">Restore Backup</h2>
          <p class="onboarding-subtitle" style="margin-bottom: 24px;">Do you have a previous chat backup saved to Google Drive? Connect your account to check.</p>
          
          <div style="background: var(--bg-card); padding: 20px; border-radius: 12px; margin-bottom: 24px; text-align: center;">
            <div style="margin: 0 auto 16px; width: 64px; height: 64px; border-radius: 50%; background: rgba(59, 130, 246, 0.1); display: flex; align-items: center; justify-content: center; color: var(--primary);">
              ${SVG.Phone('#3B82F6')}
            </div>
            
            ${state.drive && state.drive.connected ? `
              <div style="color: var(--text-main); margin-bottom: 8px;">Connected as: <b>${state.drive.email}</b></div>
              ${state.drive.backups && state.drive.backups.length > 0 ? `
                <div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 16px;">
                  Found backup from ${new Date(state.drive.lastBackupTime).toLocaleString()} (${state.drive.lastBackupSize})
                </div>
                <button class="btn-primary" id="onboard-restore-btn" data-id="${state.drive.backups[0].id}">Restore Now</button>
              ` : `
                <div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 16px;">No backups found on this account.</div>
              `}
            ` : `
              <button class="btn-primary" id="onboard-connect-drive-btn" style="width: 100%; margin-bottom: 12px;">Connect Google Drive</button>
            `}
          </div>
          
          <button style="width: 100%; padding: 14px; border-radius: 12px; border: none; background: transparent; color: var(--text-muted); font-weight: 600; cursor: pointer;" id="skip-restore-btn">
            Skip for now
          </button>
        </div>
      </div>
    `;
  }
}

function bindOnboardingEvents() {
  const getOtpBtn = document.getElementById('get-otp-btn');
  const verifyOtpBtn = document.getElementById('verify-otp-btn');
  const completeOnboardingBtn = document.getElementById('complete-onboarding-btn');
  const whatsappLoginBtn = document.getElementById('whatsapp-login-btn');
  const otpBackBtn = document.getElementById('otp-back-btn');
  
  const onboardConnectDriveBtn = document.getElementById('onboard-connect-drive-btn');
  if (onboardConnectDriveBtn) {
    onboardConnectDriveBtn.addEventListener('click', () => {
      AppState.connectDrive();
    });
  }

  const onboardRestoreBtn = document.getElementById('onboard-restore-btn');
  if (onboardRestoreBtn) {
    onboardRestoreBtn.addEventListener('click', async () => {
      onboardRestoreBtn.innerText = 'Restoring...';
      const fileId = onboardRestoreBtn.getAttribute('data-id');
      const success = await AppState.restoreFromDrive(fileId);
      if (success) {
        AppState.setActiveTab('chats');
      } else {
        onboardRestoreBtn.innerText = 'Restore Failed';
      }
    });
  }

  const skipRestoreBtn = document.getElementById('skip-restore-btn');
  if (skipRestoreBtn) {
    skipRestoreBtn.addEventListener('click', () => {
      onboardingStep = 'profile';
      AppState.notify();
    });
  }
  
  if (getOtpBtn) {
    getOtpBtn.addEventListener('click', async () => {
      const phoneVal = document.getElementById('phone-input').value.trim();
      const countryCode = document.getElementById('country-select').value;
      if (phoneVal) {
        getOtpBtn.disabled = true;
        getOtpBtn.textContent = 'Sending code...';
        
        enteredPhone = phoneVal;
        selectedCountryCode = countryCode;
        
        const success = await AppState.sendOtp(phoneVal, countryCode);
        if (success) {
          onboardingStep = 'otp';
          AppState.notify();
        } else {
          getOtpBtn.disabled = false;
          getOtpBtn.textContent = 'Get Verification Code';
        }
      } else {
        alert("Please enter your phone number to continue.");
      }
    });
  }
  
  if (whatsappLoginBtn) {
    whatsappLoginBtn.addEventListener('click', () => {
      // Simulate WhatsApp click by pre-filling the developer test number
      enteredPhone = '8000000000'; // test number configured in Supabase Auth console
      selectedCountryCode = '+971';
      const phoneInput = document.getElementById('phone-input');
      const countrySelect = document.getElementById('country-select');
      if (phoneInput) phoneInput.value = enteredPhone;
      if (countrySelect) countrySelect.value = selectedCountryCode;
      if (getOtpBtn) getOtpBtn.click();
    });
  }

  if (otpBackBtn) {
    otpBackBtn.addEventListener('click', () => {
      onboardingStep = 'login';
      AppState.notify();
    });
  }
  
  if (verifyOtpBtn) {
    verifyOtpBtn.addEventListener('click', async () => {
      const boxes = document.querySelectorAll('.otp-box');
      let otpCode = '';
      boxes.forEach(box => { otpCode += box.value; });

      if (otpCode.length === 6) {
        verifyOtpBtn.disabled = true;
        verifyOtpBtn.textContent = 'Verifying...';
        
        const success = await AppState.verifyOtp(otpCode);
        if (success) {
          if (AppState.state.user.onboarded) {
            AppState.setActiveTab('chats');
          } else {
            onboardingStep = 'restore';
            AppState.notify();
          }
        } else {
          verifyOtpBtn.disabled = false;
          verifyOtpBtn.textContent = 'Verify & Create Account';
        }
      } else {
        alert("Please enter a valid 6-digit OTP code.");
      }
    });
    
    // Auto focus jump inside OTP boxes
    const boxes = document.querySelectorAll('.otp-box');
    boxes.forEach(box => {
      box.addEventListener('input', (e) => {
        const val = e.target.value;
        const nextIdx = parseInt(e.target.dataset.idx) + 1;
        const nextBox = document.querySelector(`.otp-box[data-idx="${nextIdx}"]`);
        if (val && nextBox) {
          nextBox.focus();
        }
      });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !e.target.value) {
          const prevIdx = parseInt(e.target.dataset.idx) - 1;
          const prevBox = document.querySelector(`.otp-box[data-idx="${prevIdx}"]`);
          if (prevBox) prevBox.focus();
        }
      });
    });
  }
  
  if (completeOnboardingBtn) {
    completeOnboardingBtn.addEventListener('click', () => {
      const privateName = document.getElementById('private-name-input').value.trim();
      const publicHandle = document.getElementById('public-handle-input').value.trim();
      
      if (privateName && publicHandle) {
        AppState.onboard(enteredPhone, selectedCountryCode, privateName, publicHandle);
      } else {
        alert("Please complete both profile handles.");
      }
    });
  }
}

/* -------------------------------------------------------------
 * Dynamic Active Space Router
 * ------------------------------------------------------------- */
function renderActiveView(state) {
  switch (state.activeTab) {
    case 'chats':
      return renderChatsTab(state);
    case 'spaces':
      return renderSpacesTab(state);
    case 'discover':
      return renderDiscoverTab(state);
    default:
      return '';
  }
}

/* -------------------------------------------------------------
 * Chat List Items Renderer (extracted for parser compatibility)
 * ------------------------------------------------------------- */
function renderChatListItems(state) {
  const query = chatsSearchQuery.toLowerCase().trim();
  let filtered = query
    ? state.chats.filter(c => !c.isGroup && (
        c.name.toLowerCase().includes(query) ||
        (c.lastMessage || '').toLowerCase().includes(query)
      ))
    : state.chats.filter(c => !c.isGroup);

  filtered.sort((a, b) => {
    if (a.isChatPinned && !b.isChatPinned) return -1;
    if (!a.isChatPinned && b.isChatPinned) return 1;
    return 0;
  });

  if (filtered.length === 0) {
    return query
      ? `<div class="chats-empty-state" style="opacity: 0.5; margin-top: 40px;">
           <p class="chats-empty-title" style="font-size: 0.95rem;">No results for "<strong>${chatsSearchQuery}</strong>"</p>
         </div>`
      : ''; // Removed the default "No conversations yet" placeholder per user request
  }

  return filtered.map(chat => {
    const statusEntry = state.statuses.find(s => s.id === chat.id);
    const hasUnviewedStatus = statusEntry && statusEntry.items.some(i => !i.viewed);

    return `
      <div class="chat-item" data-id="${chat.id}">
        <div class="avatar-wrapper">
          ${hasUnviewedStatus ? `
            <div class="chat-avatar-status-ring" data-status-id="${chat.id}" style="width: 52px; height: 52px; display: flex; align-items: center; justify-content: center;">
              <img src="${chat.avatar}" alt="${chat.name}" class="user-avatar" style="width: 44px; height: 44px; padding: 0;">
            </div>
          ` : `
            <img src="${chat.avatar}" alt="${chat.name}" class="user-avatar">
          `}
        </div>
        <div class="chat-info">
          <div class="chat-row">
            <span class="chat-name">${highlightMatch(chat.name, chatsSearchQuery)}${chat.isChatPinned ? ' <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="var(--text-muted)" stroke="none" style="margin-left:4px; vertical-align:middle;"><path d="M16 11V6.5a4 4 0 0 0-8 0V11l-2 3v2h5.5v5l1.5 2 1.5-2v-5H20v-2l-2-3z"></path></svg>' : ''}</span>
            <span class="chat-time">${chat.time}</span>
          </div>
          <div class="chat-message-row">
            ${chat.lastMessage && chat.lastMessage.startsWith('\u{1F4F7}') ? `
              <div class="chat-preview chat-preview-media">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
                <span>Photo</span>
              </div>
            ` : `
              <span class="chat-preview">${highlightMatch(chat.lastMessage || 'No messages yet', chatsSearchQuery)}</span>
            `}
            ${chat.unreadCount > 0 ? `<span class="chat-badge-count">${chat.unreadCount}</span>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

/* -------------------------------------------------------------
 * 1. Chats Tab View (WhatsApp Space)
 * ------------------------------------------------------------- */
function renderChatsTab(state) {
  // If viewing specific chat thread details
  if (state.activeChatId) {
    const chat = state.chats.find(c => c.id === state.activeChatId);
    if (!chat) return '';
    
    return `
      <div class="chat-detail-overlay ${chat.theme ? 'theme-' + chat.theme : ''}">
        <!-- Glass chat header -->
        <header class="chat-detail-header">
          <button class="icon-btn" id="chat-back-btn">
            ${SVG.Back('#0F172A')}
          </button>
          <img src="${chat.avatar}" alt="${chat.name}" class="chat-header-avatar">
          <div class="chat-header-info">
            <div class="chat-header-name">${chat.name}</div>
            <div class="chat-header-status">${chat.isGroup ? (chat.members?.length || 0) + ' members' : 'Online'}</div>
          </div>
          ${chat.isGroup ? `
            <button class="icon-btn" id="group-add-member-btn" title="Add Member">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="20" y1="8" x2="20" y2="14"></line><line x1="23" y1="11" x2="17" y2="11"></line></svg>
            </button>
          ` : `
            <div style="position: relative;">
              <button class="icon-btn" id="chat-header-menu-btn" title="More Options">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>
              </button>
              ${chatHeaderMenuOpen ? `
                <div id="chat-header-dropdown" style="position: absolute; top: 100%; right: 0; background: var(--bg-card); border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.1); padding: 8px; width: 220px; z-index: 100; border: 1px solid var(--border-light); margin-top: 8px;">
                  <div class="dropdown-item" id="audio-call-btn" style="display: flex; align-items: center; gap: 8px; padding: 12px; border-radius: 8px; cursor: pointer; color: var(--text-main); font-size: 0.9rem; font-weight: 500;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                    Audio Call
                  </div>
                  <div class="dropdown-item" id="export-chat-btn" style="display: flex; align-items: center; gap: 8px; padding: 12px; border-radius: 8px; cursor: pointer; color: var(--text-main); font-size: 0.9rem; font-weight: 500; margin-top: 4px;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                    Export Chat
                  </div>
                  <div class="dropdown-item" id="clear-chat-btn" style="display: flex; align-items: center; gap: 8px; padding: 12px; border-radius: 8px; cursor: pointer; color: var(--text-main); font-size: 0.9rem; font-weight: 500; margin-top: 4px;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                    Clear Chat
                  </div>
                  <div class="dropdown-item" id="change-theme-btn" style="display: flex; align-items: center; gap: 8px; padding: 12px; border-radius: 8px; cursor: pointer; color: var(--primary); font-size: 0.9rem; font-weight: 500; margin-top: 4px;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"></path></svg>
                    Change Theme
                  </div>
                  <div class="dropdown-item" id="disappear-msg-btn" style="display: flex; align-items: center; gap: 8px; padding: 12px; border-radius: 8px; cursor: pointer; color: var(--text-main); font-size: 0.9rem; font-weight: 500; margin-top: 4px;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                    Disappearing Messages
                  </div>
                  <div class="dropdown-item" id="block-report-btn" style="display: flex; align-items: center; gap: 8px; padding: 12px; border-radius: 8px; cursor: pointer; color: #DC2626; font-size: 0.9rem; font-weight: 500; margin-top: 4px;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
                    Block & Report
                  </div>
                </div>
              ` : ''}
            </div>
          `}
        </header>
        
        <!-- Messages bubble timeline body -->
        <div class="messages-body" id="chat-messages-body">
          <div class="e2e-encryption-banner">
            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
            Messages and calls are end-to-end encrypted. No one outside of this chat can read or listen to them.
          </div>
          
          ${chat.messages.filter(m => m.isPinned).length > 0 ? `
            <div class="pinned-messages-banner" style="position: sticky; top: 0; background: rgba(255, 255, 255, 0.95); backdrop-filter: blur(4px); padding: 12px; margin: 0 -20px 16px -20px; border-bottom: 1px solid var(--border-light); z-index: 10;">
              <div style="font-size: 0.75rem; font-weight: 700; color: var(--primary); margin-bottom: 4px; display: flex; align-items: center; gap: 4px;">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M16 11V6.5a4 4 0 0 0-8 0V11l-2 3v2h5.5v5l1.5 2 1.5-2v-5H20v-2l-2-3z"></path></svg>
                Pinned Messages (${chat.messages.filter(m => m.isPinned).length})
              </div>
              ${chat.messages.filter(m => m.isPinned).map(pm => `
                <div style="font-size: 0.85rem; color: var(--text-main); margin-bottom: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-left: 2px solid var(--primary); padding-left: 8px;">
                  ${pm.text || 'Attached Media'}
                </div>
              `).join('')}
            </div>
          ` : ''}

          ${chat.messages.map(msg => `
            ${msg.sender === 'system' ? `
              <div style="text-align: center; margin: 10px 0;">
                <span style="background: rgba(0,0,0,0.05); color: var(--text-muted); font-size: 0.75rem; padding: 4px 12px; border-radius: 12px;">${msg.text}</span>
              </div>
            ` : `
            <div class="message-bubble ${msg.sender} ${msg.isPinned ? 'pinned-bubble' : ''}" data-msg-id="${msg.id}" style="${msg.isPinned ? 'border: 1px solid var(--primary);' : ''}">
              ${msg.isPinned ? `
                <div style="position: absolute; top: -8px; right: -8px; color: var(--primary); background: white; border-radius: 50%; padding: 2px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M16 11V6.5a4 4 0 0 0-8 0V11l-2 3v2h5.5v5l1.5 2 1.5-2v-5H20v-2l-2-3z"></path></svg>
                </div>
              ` : ''}

              <!-- Replied Message Snippet -->
              ${msg.replyTo ? `
                <div style="background: rgba(0,0,0,0.05); border-left: 3px solid var(--primary); padding: 8px; border-radius: 4px; margin-bottom: 8px; font-size: 0.85rem; opacity: 0.9;">
                  <div style="font-weight: bold; color: var(--primary); margin-bottom: 2px;">Replied Message</div>
                  <div style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text-main);">
                    ${msg.replyTo.text || 'Media Attachment'}
                  </div>
                </div>
              ` : ''}
              
              <!-- Render nested shared post layout if sharing occurred -->
              ${msg.sharedCard ? `
                <div class="shared-post-bubble-card">
                  <div class="shared-bubble-header">
                    ${SVG.DiscoverTab('#1E40AF')}
                    <span>Shared Discover Post</span>
                  </div>
                  <div class="shared-bubble-text">
                    <strong>${msg.sharedCard.author}</strong> ${msg.sharedCard.text}
                  </div>
                  ${msg.sharedCard.image ? `<img src="${msg.sharedCard.image}" class="shared-bubble-img">` : ''}
                  <button class="save-to-bag-btn" data-type="image" data-url="${msg.sharedCard.image || ''}" data-name="${msg.sharedCard.text}" style="background: rgba(0,0,0,0.05); border: none; border-radius: 6px; padding: 4px 8px; font-size: 0.7rem; color: var(--primary); font-weight: 700; margin-top: 8px; cursor: pointer; display: flex; align-items: center; gap: 4px;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
                    Save to Bag
                  </button>
                </div>
              ` : ''}
              
              ${msg.mediaItems ? `
                <div class="post-media-grid" style="grid-template-columns: ${msg.mediaItems.length > 1 ? '1fr 1fr' : '1fr'}; gap: 8px; margin-bottom: 8px;">
                  ${msg.mediaItems.map(img => {
                    if (img.startsWith('[VIDEO]')) {
                      return `<video src="${img.replace('[VIDEO]', '')}" class="post-media-video discover-media-item" controls style="width:100%; border-radius:12px; background:#000;"></video>`;
                    }
                    if (img.startsWith('[MUSIC]')) {
                      return `<div style="background:rgba(0,0,0,0.05); padding:12px; border-radius:12px; border:1px solid rgba(0,0,0,0.1); display:flex; align-items:center; gap:12px;">
                        <div style="background:#FEF3C7; color:#D97706; padding:8px; border-radius:50%;"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></div>
                        <audio src="${img.replace('[MUSIC]', '')}" controls style="width:100%; height:32px;"></audio>
                      </div>`;
                    }
                    if (img.startsWith('[DOC]')) {
                      return `<div class="discover-doc-card" style="background:rgba(0,0,0,0.05); padding:12px; border-radius:12px; border:1px solid rgba(0,0,0,0.1); display:flex; align-items:center; gap:12px;">
                        <div style="background:#E0E7FF; color:#4F46E5; padding:8px; border-radius:8px;"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg></div>
                        <div style="flex:1; overflow:hidden;">
                          <div style="font-weight:600; font-size:0.9rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Document Attached</div>
                          <a href="${img.replace('[DOC]', '')}" target="_blank" style="font-size:0.8rem; text-decoration:none; color:inherit;">View</a>
                        </div>
                      </div>`;
                    }
                    return `<img src="${img}" class="post-media-img discover-media-item" data-src="${img}" data-type="image" alt="Attachment" style="cursor:pointer; max-width: 200px;">`;
                  }).join('')}
                </div>
              ` : ''}

              ${msg.type === 'voice' ? `
                <div class="voice-message-bubble">
                  <button class="voice-play-btn ${msg.sender}" data-voice-id="${msg.id}">
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                  </button>
                  <div class="voice-waveform-container">
                    <svg class="voice-waveform-svg" viewBox="0 0 100 20" preserveAspectRatio="none">
                      <path d="M0 10 Q5 0 10 10 T20 10 T30 10 Q35 20 40 10 T50 10 T60 10 Q65 0 70 10 T80 10 T90 10 Q95 20 100 10" fill="none" stroke="${msg.sender === 'incoming' ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.4)'}" stroke-width="2" stroke-linecap="round"></path>
                    </svg>
                  </div>
                  <div class="voice-speed-pill" data-speed="1">1x</div>
                </div>
              ` : msg.text ? `
                <div class="bubble-text">${msg.text}</div>
              ` : ''}
              
              <div class="message-time">
                ${msg.isEdited ? '<span style="font-style: italic; opacity: 0.8; margin-right: 4px;">Edited</span>' : ''}
                ${msg.time} 
                ${msg.sender === 'outgoing' ? SVG.DoubleCheck('#93C5FD') : ''}
              </div>
            </div>
            `}
          `).join('')}
        </div>
        
        <!-- Chat Attachment Menu (Hidden by default) -->
        <div id="chat-attachment-menu" style="display: none; position: absolute; bottom: 80px; left: 16px; background: var(--bg-card); border-radius: 16px; padding: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.15); border: 1px solid var(--border-light); z-index: 100; flex-direction: column; gap: 8px;">
          <button class="chat-attachment-option-btn" data-type="image" style="display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: none; border: none; width: 100%; text-align: left; font-size: 0.95rem; font-weight: 600; color: var(--text-main); cursor: pointer; border-radius: 8px; transition: background 0.2s;">
            <div style="background: #E0E7FF; color: #4F46E5; padding: 8px; border-radius: 50%;"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg></div>
            Photo / Video
          </button>
          <button class="chat-attachment-option-btn" data-type="music" style="display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: none; border: none; width: 100%; text-align: left; font-size: 0.95rem; font-weight: 600; color: var(--text-main); cursor: pointer; border-radius: 8px; transition: background 0.2s;">
            <div style="background: #FEF3C7; color: #D97706; padding: 8px; border-radius: 50%;"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></div>
            Audio / Music
          </button>
          <button class="chat-attachment-option-btn" data-type="doc" style="display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: none; border: none; width: 100%; text-align: left; font-size: 0.95rem; font-weight: 600; color: var(--text-main); cursor: pointer; border-radius: 8px; transition: background 0.2s;">
            <div style="background: #D1FAE5; color: #059669; padding: 8px; border-radius: 50%;"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg></div>
            Document
          </button>
        </div>

        ${state.chatAttachment ? `
          <div class="chat-attachment-preview" style="position: absolute; bottom: 80px; left: 16px; right: 16px; background: var(--bg-card); border-radius: 12px; padding: 12px; display: flex; align-items: center; gap: 12px; border: 1px solid var(--border-light); box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
            <div style="flex: 1; font-size: 0.85rem; color: var(--text-main); font-weight: 600;">
              Attachment: ${state.chatAttachment.type.toUpperCase()}
            </div>
            <button class="icon-btn" id="clear-chat-attachment-btn" style="color: #EF4444; padding: 4px;">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
        ` : ''}

        ${state.chatReplyMessage ? `
          <div class="chat-reply-preview" style="position: absolute; bottom: 80px; left: 16px; right: 16px; background: var(--bg-card); border-radius: 12px; padding: 12px; display: flex; align-items: center; gap: 12px; border: 1px solid var(--border-light); border-left: 4px solid var(--primary); box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
            <div style="flex: 1; font-size: 0.85rem; color: var(--text-main); overflow: hidden;">
              <div style="font-weight: 700; color: var(--primary); margin-bottom: 2px;">Replying to</div>
              <div style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                ${state.chatReplyMessage.text || 'Media Attachment'}
              </div>
            </div>
            <button class="icon-btn" id="clear-chat-reply-btn" style="color: #64748B; padding: 4px;">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
        ` : ''}

        <!-- Message write entry box bar -->
        <div class="chat-input-bar">
          <button class="icon-btn" id="chat-attachment-toggle-btn" title="Attach Media or Files">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
          
          <div class="recording-ui" id="mock-recording-ui" style="display: none;">
            <div class="recording-dot"></div>
            <span>0:00</span>
          </div>
          
          <input type="text" class="chat-field" id="chat-message-input" placeholder="Message">
          
          <button class="icon-btn" id="mic-or-send-btn" style="background: var(--primary); color: white; padding: 10px; flex-shrink: 0;">
            <svg id="mic-icon" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
            <span id="send-icon" style="display: none;">${SVG.Send('white')}</span>
          </button>
        </div>

        <!-- Chat Message Action Bottom Sheet -->
        <div id="chat-message-action-overlay" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:9998; backdrop-filter:blur(2px); transition: opacity 0.3s;"></div>
        <div id="chat-message-action-sheet" style="position:fixed; bottom:0; left:0; width:100%; background:var(--bg-card); border-radius:20px 20px 0 0; padding-bottom:env(safe-area-inset-bottom); transform:translateY(100%); transition:transform 0.3s cubic-bezier(0.4, 0, 0.2, 1); z-index:9999; display:flex; flex-direction:column; box-shadow: 0 -4px 20px rgba(0,0,0,0.1);">
          <div style="padding:16px; text-align:center; border-bottom:1px solid var(--border-light);">
            <div style="width:40px; height:4px; background:var(--border-light); border-radius:2px; margin:0 auto 12px auto;"></div>
            <h3 style="margin:0; font-family:var(--font-brand); font-size:1.1rem; color:var(--text-main);">Message Options</h3>
          </div>
          <div style="display:flex; flex-direction:column; padding:8px 16px;">
            <button id="msg-action-reply-btn" style="display:flex; align-items:center; gap:12px; padding:16px; background:none; border:none; width:100%; text-align:left; font-size:1rem; color:var(--text-main); font-weight: 500; cursor: pointer;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"></polyline><path d="M20 18v-2a4 4 0 0 0-4-4H4"></path></svg>
              <span>Reply</span>
            </button>
            <button id="msg-action-forward-btn" style="display:flex; align-items:center; gap:12px; padding:16px; background:none; border:none; width:100%; text-align:left; font-size:1rem; color:var(--text-main); font-weight: 500; cursor: pointer;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 17 20 12 15 7"></polyline><path d="M4 18v-2a4 4 0 0 1 4-4h12"></path></svg>
              <span>Forward Message</span>
            </button>
            <button id="msg-action-edit-btn" style="display:flex; align-items:center; gap:12px; padding:16px; background:none; border:none; width:100%; text-align:left; font-size:1rem; color:var(--text-main); font-weight: 500; cursor: pointer;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
              <span>Edit Message</span>
            </button>
            <button id="msg-action-pin-btn" style="display:flex; align-items:center; gap:12px; padding:16px; background:none; border:none; width:100%; text-align:left; font-size:1rem; color:var(--text-main); font-weight: 500; cursor: pointer;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M16 11V6.5a4 4 0 0 0-8 0V11l-2 3v2h5.5v5l1.5 2 1.5-2v-5H20v-2l-2-3z"></path></svg>
              <span>Pin / Unpin Message</span>
            </button>
            <button id="msg-action-delete-btn" style="display:flex; align-items:center; gap:12px; padding:16px; background:none; border:none; width:100%; text-align:left; font-size:1rem; color:#EF4444; font-weight: 500; cursor: pointer;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2 2v2"></path></svg>
              <span style="color:#EF4444;">Delete Message</span>
            </button>
            <button id="msg-action-cancel-btn" style="margin-top:8px; margin-bottom:16px; padding:16px; background:var(--bg-main); border:none; border-radius:12px; font-size:1rem; font-weight:600; color:var(--text-main); cursor: pointer; width: 100%;">Cancel</button>
          </div>
        </div>

        <!-- Forward Contact Selection Modal -->
        ${state.showForwardModal ? `
          <div id="forward-modal-overlay" style="position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:10000; backdrop-filter:blur(2px);"></div>
          <div id="forward-modal" style="position:fixed; bottom:0; left:0; width:100%; height:75vh; background:var(--bg-card); border-radius:20px 20px 0 0; z-index:10001; display:flex; flex-direction:column; box-shadow: 0 -4px 20px rgba(0,0,0,0.1);">
            <div style="padding:16px; display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid var(--border-light);">
              <h3 style="margin:0; font-family:var(--font-brand); font-size:1.1rem; color:var(--text-main);">Forward to...</h3>
              <button id="forward-modal-close" class="icon-btn">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            <div style="flex:1; overflow-y:auto; padding:16px;">
              ${state.chats.filter(c => c.id !== state.activeChatId).map(c => `
                <div class="forward-contact-item" data-chat-id="${c.id}" style="display:flex; align-items:center; gap:16px; padding:12px; border-bottom:1px solid var(--border-light); cursor:pointer;">
                  <img src="${c.avatar}" style="width:48px; height:48px; border-radius:50%; object-fit:cover;">
                  <div style="flex:1;">
                    <div style="font-weight:700; color:var(--text-main); font-size:1rem;">${c.name}</div>
                  </div>
                  <button style="background:var(--primary); color:white; border:none; padding:8px 16px; border-radius:20px; font-weight:600; font-size:0.85rem;">Send</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Disappearing Messages Modal -->
        ${state.activeDisappearingMessagesChatId === state.activeChatId ? `
          <div id="disappear-modal-overlay" style="position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:10000; backdrop-filter:blur(2px);"></div>
          <div id="disappear-modal" style="position:fixed; bottom:0; left:0; width:100%; background:var(--bg-card); border-radius:20px 20px 0 0; z-index:10001; display:flex; flex-direction:column; box-shadow: 0 -4px 20px rgba(0,0,0,0.1); padding: 24px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 20px;">
              <h3 style="margin:0; font-family:var(--font-brand); font-size:1.2rem; color:var(--text-main);">Disappearing Messages</h3>
              <button id="close-disappear-modal-btn" class="icon-btn">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            
            <p style="color: var(--text-muted); font-size: 0.95rem; margin-top: 0; margin-bottom: 24px; line-height: 1.5;">
              Make messages in this chat disappear after the selected time. Anyone in the chat can change this setting.
            </p>

            <div style="display: flex; flex-direction: column; gap: 12px;">
              ${['off', '24h', '7d', '90d'].map(option => {
                const labels = {
                  'off': 'Off',
                  '24h': '24 hours',
                  '7d': '7 days',
                  '90d': '90 days'
                };
                const currentTimer = chat.disappearingTimer || 'off';
                const isSelected = currentTimer === option;
                
                return `
                  <label style="display: flex; align-items: center; justify-content: space-between; padding: 16px; background: ${isSelected ? 'rgba(30, 64, 175, 0.1)' : 'var(--bg-main)'}; border: 1px solid ${isSelected ? 'var(--primary)' : 'var(--border-light)'}; border-radius: 12px; cursor: pointer; transition: all 0.2s;">
                    <div style="font-weight: 600; color: ${isSelected ? 'var(--primary)' : 'var(--text-main)'}; font-size: 1.05rem;">${labels[option]}</div>
                    <input type="radio" name="disappear-timer" value="${option}" ${isSelected ? 'checked' : ''} style="width: 20px; height: 20px; accent-color: var(--primary);">
                  </label>
                `;
              }).join('')}
            </div>
            
            <button id="save-disappear-timer-btn" class="btn-primary" style="margin-top: 24px; width: 100%; padding: 16px; font-size: 1.05rem; border-radius: 14px;">
              Save
            </button>
          </div>
        ` : ''}

      </div>
    `;
  }
  
  // If viewing pipeline requests
  if (state.showPipelineRequests) {
    return `
      <div class="chat-detail-overlay" style="z-index: 1000; background: var(--bg-main);">
        <header class="chat-detail-header" style="justify-content: flex-start; gap: 12px;">
          <button class="icon-btn" id="pipeline-back-btn">
            ${SVG.Back('#0F172A')}
          </button>
          <div class="chat-header-info">
            <div class="chat-header-name">Pipeline Requests</div>
          </div>
        </header>
        <div class="messages-body" style="background: var(--bg-main); padding: 20px;">
          ${state.pipelineRequests.filter(r => r.status === 'pending').map(req => `
            <div class="pipeline-req-card" style="display: flex; align-items: center; gap: 12px; padding: 16px; background: white; border-radius: 16px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); margin-bottom: 12px;">
              <img src="${req.fromAvatar}" style="width: 48px; height: 48px; border-radius: 50%; object-fit: cover;">
              <div style="flex: 1;">
                <div style="font-weight: 700; color: var(--text-main); font-size: 1.05rem;">${req.fromName}</div>
                <div style="color: var(--primary); font-size: 0.85rem; font-weight: 500;">${req.fromHandle}</div>
              </div>
              <div style="display: flex; gap: 8px;">
                <button class="icon-btn decline-pipe-btn" data-req-id="${req.id}" style="background: rgba(239,68,68,0.1); color: #EF4444; width: 36px; height: 36px;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
                <button class="icon-btn approve-pipe-btn" data-req-id="${req.id}" style="background: rgba(16,185,129,0.1); color: #10B981; width: 36px; height: 36px;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                </button>
              </div>
            </div>
          `).join('')}
          ${state.pipelineRequests.filter(r => r.status === 'pending').length === 0 ? `
            <div style="text-align: center; color: var(--text-muted); margin-top: 40px;">No pending requests.</div>
          ` : ''}
        </div>
      </div>
    `;
  }

  // Default Chat Thread Inbox preview list
  const pendingPipeCount = state.pipelineRequests.filter(r => r.status === 'pending').length;

  return `
    <div class="chats-view">

      <!-- ═══════════════════════════════════════════
           PRIVATE CIRCLE — Status Bubble Row
      ═══════════════════════════════════════════ -->
      ${renderStatusRow(state)}

      ${pendingPipeCount > 0 ? `
        <div class="pipeline-requests-banner" id="pipeline-requests-btn" style="display: flex; align-items: center; justify-content: space-between; margin: 0 16px 16px; padding: 12px 16px; background: linear-gradient(135deg, var(--primary) 0%, #2563EB 100%); border-radius: 16px; color: white; cursor: pointer; box-shadow: 0 4px 15px rgba(59,130,246,0.3);">
          <div style="display: flex; align-items: center; gap: 12px;">
            <div style="background: rgba(255,255,255,0.2); padding: 8px; border-radius: 12px;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="20" y1="8" x2="20" y2="14"></line><line x1="23" y1="11" x2="17" y2="11"></line></svg>
            </div>
            <div>
              <div style="font-weight: 700; font-size: 0.95rem;">Connection Requests</div>
              <div style="font-size: 0.8rem; opacity: 0.9;">You have ${pendingPipeCount} pending</div>
            </div>
          </div>
          <div style="background: white; color: var(--primary); font-weight: 700; font-size: 0.85rem; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; border-radius: 50%;">${pendingPipeCount}</div>
        </div>
      ` : ''}

      <!-- ═══════════════════════════════════════════
           CHATS SEARCH BAR
      ═══════════════════════════════════════════ -->
      <div class="chats-search-bar-wrapper" id="chats-search-wrapper">
        <div class="chats-search-inner">
          <svg class="chats-search-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input
            type="text"
            class="chats-search-field"
            id="chats-search-field"
            placeholder="Search conversations..."
            value="${chatsSearchQuery}"
            autocomplete="off"
          >
          ${chatsSearchQuery ? `
            <button class="chats-search-clear-btn" id="chats-search-clear-btn" aria-label="Clear search">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          ` : ''}
        </div>
      </div>

      <!-- Chat List -->
      <div class="chat-list" id="chat-list-container">
        ${renderChatListItems(state)}
      </div>

      
      <!-- Speed Dial Menu Overlay -->
      ${state.chatsSpeedDialOpen ? `
        <div class="speed-dial-backdrop" id="speed-dial-backdrop">
          <div class="speed-dial-menu" id="speed-dial-menu">
            
            <!-- 1. Start New Chat -->
            <div class="speed-dial-item animate-up" style="animation-delay: 0.05s;" data-action="new-chat">
              <span class="speed-dial-label">Start New Chat</span>
              <button class="speed-dial-icon-btn chat-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
              </button>
            </div>

            <!-- 1.5 New Public Post -->
            <div class="speed-dial-item animate-up" style="animation-delay: 0.08s;" data-action="new-post">
              <span class="speed-dial-label">New Public Post</span>
              <button class="speed-dial-icon-btn" style="background: #E11D48;">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
              </button>
            </div>

            <!-- 2. New Call -->
            <div class="speed-dial-item animate-up" style="animation-delay: 0.1s;" data-action="new-call">
              <span class="speed-dial-label">New Voice / Video Call</span>
              <button class="speed-dial-icon-btn call-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
              </button>
            </div>

            <!-- 3. Create Group Chat -->
            <div class="speed-dial-item animate-up" style="animation-delay: 0.15s;" data-action="create-group">
              <span class="speed-dial-label">Create Group Chat</span>
              <button class="speed-dial-icon-btn group-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
              </button>
            </div>

            <!-- 4. Scan Omni QR -->
            <div class="speed-dial-item animate-up" style="animation-delay: 0.2s;" data-action="scan-qr">
              <span class="speed-dial-label">Scan Omni QR / Add Number</span>
              <button class="speed-dial-icon-btn qr-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
              </button>
            </div>

            <!-- 5. Open My Bag -->
            <div class="speed-dial-item animate-up" style="animation-delay: 0.25s;" data-action="open-my-bag">
              <span class="speed-dial-label">Open My Bag</span>
              <button class="speed-dial-icon-btn bag-icon" style="background: #10B981;">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
              </button>
            </div>

          </div>
        </div>
      ` : ''}

      <!-- Blue FAB (Plus Button) -->
      <button class="fab ${state.chatsSpeedDialOpen ? 'speed-dial-active' : ''}" id="fab-create-chat" title="Start New Chat">
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
      </button>

      <!-- Full-screen Status Viewer Overlay -->
      ${renderStatusViewer(state)}

      <!-- Status Composer Bottom Sheet -->
      ${renderStatusComposer(state)}

      <!-- Theme Picker Modal -->
      ${renderThemePickerModal(state)}
    </div>
  `;
}

function renderThemePickerModal(state) {
  if (!chatThemeModalOpen) return '';
  const chat = state.chats.find(c => c.id === state.activeChatId);
  const activeTheme = chat ? chat.theme : '';

  const themes = [
    { id: '', name: 'Classic Omni', colors: ['#F8FAFC', '#1E40AF'] },
    { id: 'midnight', name: 'Midnight Blue', colors: ['#0F172A', '#3B82F6'] },
    { id: 'sunset', name: 'Sunset Glow', colors: ['#FFF1F2', '#E11D48'] },
    { id: 'forest', name: 'Forest Glass', colors: ['#F0FDF4', '#10B981'] },
    { id: 'cyberpunk', name: 'Cyberpunk Neon', colors: ['#171717', '#D946EF'] }
  ];

  return `
    <div class="theme-picker-overlay" id="theme-picker-overlay">
      <div class="theme-picker-sheet">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <h3 style="font-family: var(--font-brand); font-size: 1.2rem; color: var(--text-main);">Select Theme</h3>
          <button class="icon-btn" id="close-theme-picker-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div class="theme-picker-grid">
          ${themes.map(t => `
            <div class="theme-picker-card ${activeTheme === t.id || (!activeTheme && !t.id) ? 'active' : ''}" data-theme-id="${t.id}">
              <div class="theme-preview-colors">
                <span style="background: ${t.colors[0]}"></span>
                <span style="background: ${t.colors[1]}"></span>
              </div>
              <span style="font-size: 0.85rem; font-weight: 600; color: var(--text-main); text-align: center;">${t.name}</span>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

/* -------------------------------------------------------------
 * QR Scanner Sheet
 * ------------------------------------------------------------- */
function renderQrScannerSheet(state) {
  if (!state.qrOverlay.isOpen) return '';
  const tab = state.qrOverlay.activeTab;
  const userHandle = state.user.publicProfile.handle;
  const userName = state.user.publicProfile.name || state.user.privateProfile.name;
  const qrDataUri = `omni:user:${userHandle}|${userName}`;
  // Using a more reliable, non-deprecated API to ensure it always renders on the page
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrDataUri)}&color=0F172A&bgcolor=F8FAFC`;
  
  return `
    <div class="share-bottom-sheet-overlay" id="qr-scanner-overlay" style="z-index:10001; background:rgba(0,0,0,0.85);">
      <div class="share-bottom-sheet" style="height: 80vh; display:flex; flex-direction:column;">
        <div class="sheet-header">
          <span class="sheet-title">Omni QR</span>
          <button class="icon-btn" id="close-qr-scanner-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        
        <!-- Tabs -->
        <div style="display:flex; border-bottom:1px solid var(--border-light);">
          <div class="qr-tab ${tab === 'my_code' ? 'active' : ''}" data-tab="my_code" style="flex:1; text-align:center; padding:12px; font-weight:600; color:${tab === 'my_code' ? 'var(--primary)' : 'var(--text-muted)'}; border-bottom:${tab === 'my_code' ? '2px solid var(--primary)' : 'none'}; cursor:pointer;">My Code</div>
          <div class="qr-tab ${tab === 'scan' ? 'active' : ''}" data-tab="scan" style="flex:1; text-align:center; padding:12px; font-weight:600; color:${tab === 'scan' ? 'var(--primary)' : 'var(--text-muted)'}; border-bottom:${tab === 'scan' ? '2px solid var(--primary)' : 'none'}; cursor:pointer;">Scan Code</div>
        </div>
        
        <div style="flex:1; overflow-y:auto; padding:24px; display:flex; flex-direction:column; align-items:center;">
          ${tab === 'my_code' ? `
            <div style="background:white; padding:16px; border-radius:24px; box-shadow:0 10px 25px rgba(0,0,0,0.1); display:flex; flex-direction:column; align-items:center; width: 100%; max-width: 300px; margin: 0 auto;">
              <img src="${state.user.publicProfile.avatar || state.user.privateProfile.avatar}" style="width:64px; height:64px; border-radius:50%; margin-bottom:12px; object-fit:cover; border:3px solid white; box-shadow:0 4px 10px rgba(0,0,0,0.1);">
              <h3 style="margin:0 0 4px 0; color:#0F172A; font-family:var(--font-heading);">${state.user.publicProfile.name || state.user.privateProfile.name}</h3>
              <p style="margin:0 0 16px 0; color:#64748B; font-size:0.9rem;">${userHandle}</p>
              
              <div style="background:#F8FAFC; border-radius:16px; padding:12px; margin-bottom:16px;">
                <img src="${qrImageUrl}" style="width:200px; height:200px; display:block; mix-blend-mode:multiply;">
              </div>
              
              <div style="display:flex; gap:12px; width:100%;">
                <a href="${qrImageUrl}" download="Omni_QR_${userHandle.replace('@', '')}.png" target="_blank" style="flex:1; text-align:center; background:#F1F5F9; border:1px solid #E2E8F0; color:#0F172A; padding:10px; border-radius:12px; text-decoration:none; font-weight:600; font-size:0.9rem; display:flex; align-items:center; justify-content:center; gap:6px;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg> Save
                </a>
                <button class="icon-btn share-qr-btn" data-url="${qrImageUrl}" style="background:var(--primary); color:white; padding:10px; border-radius:12px; flex:1; font-weight:600; font-size:0.9rem; display:flex; align-items:center; justify-content:center; gap:6px;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg> Share
                </button>
              </div>
            </div>
          ` : `
            <div style="width:100%; max-width:350px; text-align:center;">
              <p style="color:var(--text-muted); margin-bottom:16px;">Scan an Omni QR code to instantly connect and chat.</p>
              <div id="qr-reader" style="width:100%; border-radius:24px; overflow:hidden; border:2px solid var(--border-light); background:black; min-height:250px;"></div>
            </div>
          `}
        </div>
      </div>
    </div>
  `;
}

/* -------------------------------------------------------------
 * FAB Modal Sheets — New Chat & Create Group
 * ------------------------------------------------------------- */
function renderFabModal(state) {
  if (fabModalMode === 'none') return '';

  // Create Stage Sheet
  if (fabModalMode === 'create-stage') {
    return `
      <div class="fab-modal-overlay" id="fab-modal-overlay">
        <div class="fab-modal-sheet" id="fab-modal-sheet">
          <div class="fab-modal-header">
            <h3>Start Live Audio Stage</h3>
            <button class="icon-btn" id="fab-modal-close" style="background: rgba(0,0,0,0.05); padding: 6px; border-radius: 50%;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--text-main)" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
          <div class="fab-modal-body">
            <div style="margin-bottom: 24px; text-align: center;">
              <div style="width: 80px; height: 80px; background: linear-gradient(135deg, #1E3A8A, #3B82F6); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 16px;">
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="22"></line></svg>
              </div>
              <p style="color: var(--text-muted); font-size: 0.9rem;">Host a live audio room for your community. Listeners can tune in and request to speak.</p>
            </div>
            
            <div class="input-group">
              <label>Stage Title</label>
              <input type="text" id="create-stage-title" class="omni-input" placeholder="e.g., Weekly Tech Roundup" value="${window.newStageTitle || ''}">
            </div>
            
            <button id="submit-create-stage" class="btn-primary" style="margin-top: 24px; background: linear-gradient(135deg, #EF4444 0%, #B91C1C 100%);">
              Go Live 🎙️
            </button>
          </div>
        </div>
      </div>
    `;
  }
  // ── New Call Sheet ────────────────────────────────────────────
  if (fabModalMode === 'new-call') {
    return `
      <div class="fab-modal-overlay" id="fab-modal-overlay">
        <div class="fab-modal-sheet" id="fab-modal-sheet">
          <div class="fab-modal-handle"></div>
          <div class="fab-modal-header">
            <div class="fab-modal-title-row">
              <div class="fab-modal-icon-wrap" style="background: #EFF6FF;">
                <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1E40AF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
              </div>
              <div>
                <div class="fab-modal-title">New Audio Call</div>
                <div class="fab-modal-subtitle">Select a contact to call securely</div>
              </div>
            </div>
            <button class="fab-modal-close-btn" id="fab-modal-close">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
          <div class="fab-modal-body" style="padding: 10px 20px 20px; max-height: 400px; overflow-y: auto;">
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${state.chats.filter(c => !c.isGroup).length === 0 ? `
                <div style="font-size: 0.9rem; color: var(--text-muted); text-align: center; padding: 20px 0;">No contacts available.</div>
              ` : state.chats.filter(c => !c.isGroup).map(c => `
                <div class="call-contact-item" data-chat-id="${c.id}" style="display:flex; align-items:center; justify-content:space-between; background:var(--bg-main); padding: 12px; border-radius: 12px; cursor:pointer; transition: background 0.2s;">
                  <div style="display:flex; align-items:center; gap:12px; flex:1; min-width:0;">
                    <img src="${c.avatar}" style="width: 44px; height: 44px; border-radius: 50%; object-fit: cover; flex-shrink:0;">
                    <div style="display:flex; flex-direction:column;">
                      <span style="font-size: 0.95rem; font-weight: 600; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${c.name}</span>
                      <span style="font-size: 0.8rem; color: var(--text-muted);">${c.phone}</span>
                    </div>
                  </div>
                  <button class="icon-btn" style="color: #10B981; background: rgba(16, 185, 129, 0.1); padding: 8px; border-radius: 50%; pointer-events: none;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                  </button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ── New Chat Sheet ────────────────────────────────────────────
  if (fabModalMode === 'new-chat') {
    const avatarColors = [
      { id: 'blue',   hex: '#1E40AF' },
      { id: 'violet', hex: '#7C3AED' },
      { id: 'emerald',hex: '#059669' },
      { id: 'rose',   hex: '#E11D48' },
      { id: 'amber',  hex: '#D97706' },
      { id: 'slate',  hex: '#475569' },
    ];
    const initials = newChatName.trim()
      ? newChatName.trim().split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
      : '?';

    return `
      <div class="fab-modal-overlay" id="fab-modal-overlay">
        <div class="fab-modal-sheet" id="fab-modal-sheet">

          <!-- Drag handle -->
          <div class="fab-modal-handle"></div>

          <!-- Header -->
          <div class="fab-modal-header">
            <div class="fab-modal-title-row">
              <div class="fab-modal-icon-wrap" style="background: #EFF6FF;">
                <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1E40AF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
              </div>
              <div>
                <div class="fab-modal-title">New Private Chat</div>
                <div class="fab-modal-subtitle">Connect with a friend securely</div>
              </div>
            </div>
            <button class="fab-modal-close-btn" id="fab-modal-close">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>

          <!-- Avatar Preview -->
          <div class="fab-modal-avatar-preview">
            <div class="fab-modal-avatar-circle" id="fab-avatar-preview" style="background: ${newChatColor};">
              <span>${initials}</span>
            </div>
            <!-- Colour swatches -->
            <div class="fab-modal-color-swatches">
              ${avatarColors.map(c => `
                <button class="fab-color-swatch ${newChatColor === c.hex ? 'active' : ''}"
                        data-color="${c.hex}"
                        style="background: ${c.hex};"
                        title="${c.id}">
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Form -->
          <div class="fab-modal-form">
            <div class="fab-modal-field-group">
              <label class="fab-modal-label">Full Name *</label>
              <div class="fab-modal-input-wrap">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                <input type="text" class="fab-modal-input" id="new-chat-name-input"
                       placeholder="e.g. Alex Johnson"
                       value="${newChatName}"
                       maxlength="40"
                       autocomplete="off">
              </div>
            </div>

            <div class="fab-modal-field-group">
              <label class="fab-modal-label">Phone Number <span class="fab-modal-label-opt">(optional)</span></label>
              <div class="fab-modal-input-wrap">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                <input type="tel" class="fab-modal-input" id="new-chat-phone-input"
                       placeholder="e.g. +234 812 345 6789"
                       value="${newChatPhone}"
                       autocomplete="off">
              </div>
            </div>
          </div>

          <!-- CTA -->
          <div class="fab-modal-footer">
            <button class="fab-modal-cancel-btn" id="fab-modal-cancel">Cancel</button>
            <button class="btn-primary fab-modal-submit-btn" id="fab-new-chat-submit"
                    ${!newChatName.trim() ? 'disabled' : ''}>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
              Start Chat
            </button>
          </div>

        </div>
      </div>
    `;
  }

  // ── Create Group Sheet ────────────────────────────────────────
  if (fabModalMode === 'create-group') {
    const groupIcons = ['💬','🚀','🎯','📚','💼','🏆','🎮','🌍','❤️','🔥','🎵','🏠'];
    const groupInitials = groupChatName.trim()
      ? groupChatName.trim().split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
      : groupChatIcon;

    return `
      <div class="fab-modal-overlay" id="fab-modal-overlay">
        <div class="fab-modal-sheet fab-modal-sheet-tall" id="fab-modal-sheet">

          <!-- Drag handle -->
          <div class="fab-modal-handle"></div>

          <!-- Header -->
          <div class="fab-modal-header">
            <div class="fab-modal-title-row">
              <div class="fab-modal-icon-wrap" style="background: #F5F3FF;">
                <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#7C3AED" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
              </div>
              <div>
                <div class="fab-modal-title">Create Group Chat</div>
                <div class="fab-modal-subtitle">Private, end-to-end encrypted</div>
              </div>
            </div>
            <button class="fab-modal-close-btn" id="fab-modal-close">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>

          <!-- Group avatar preview + icon picker -->
          <div class="fab-modal-avatar-preview">
            <div class="fab-modal-avatar-circle" id="fab-group-preview" style="background: linear-gradient(135deg, #7C3AED, #A78BFA); font-size: 1.5rem;">
              <span>${groupInitials}</span>
            </div>
            <div class="group-icon-picker" id="group-icon-picker">
              ${groupIcons.map(icon => `
                <button class="group-icon-btn ${groupChatIcon === icon ? 'active' : ''}" data-icon="${icon}">${icon}</button>
              `).join('')}
            </div>
          </div>

          <!-- Group Name -->
          <div class="fab-modal-form">
            <div class="fab-modal-field-group">
              <label class="fab-modal-label">Group Name *</label>
              <div class="fab-modal-input-wrap">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg>
                <input type="text" class="fab-modal-input" id="group-name-input"
                       placeholder="e.g. Family Group, Project Alpha..."
                       value="${groupChatName}"
                       maxlength="40"
                       autocomplete="off">
              </div>
            </div>

            <!-- Add Members -->
            <div class="fab-modal-field-group">
              <label class="fab-modal-label">
                Add Members
                ${groupChatMembers.size > 0 ? `<span class="fab-member-count-badge">${groupChatMembers.size} selected</span>` : ''}
              </label>
              <div class="fab-member-list" id="fab-member-list">
                ${state.chats.length === 0
                  ? `<p style="font-size:0.82rem; color:#94A3B8; text-align:center; padding: 12px 0;">No contacts yet — start a one-on-one chat first.</p>`
                  : state.chats.map(chat => `
                    <div class="fab-member-item ${groupChatMembers.has(chat.id) ? 'selected' : ''}" data-member-id="${chat.id}">
                      <img src="${chat.avatar}" alt="${chat.name}" class="fab-member-avatar">
                      <div class="fab-member-info">
                        <span class="fab-member-name">${chat.name}</span>
                        <span class="fab-member-sub">${chat.lastMessage ? chat.lastMessage.substring(0, 28) + '…' : 'No messages yet'}</span>
                      </div>
                      <div class="fab-member-checkbox ${groupChatMembers.has(chat.id) ? 'checked' : ''}">
                        ${groupChatMembers.has(chat.id) ? `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>` : ''}
                      </div>
                    </div>
                  `).join('')}
              </div>
            </div>
          </div>

          <!-- CTA -->
          <div class="fab-modal-footer">
            <button class="fab-modal-cancel-btn" id="fab-modal-cancel">Cancel</button>
            <button class="btn-primary fab-modal-submit-btn" id="fab-create-group-submit"
                    style="background: linear-gradient(135deg, #7C3AED, #A78BFA) !important; box-shadow: 0 4px 14px rgba(124,58,237,0.35) !important;"
                    ${!groupChatName.trim() ? 'disabled' : ''}>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg>
              Create Group
            </button>
          </div>

        </div>
      </div>
    `;
  }

  // Manage Space Members Modal
  if (fabModalMode === 'manage-members') {
    const space = state.spaces.find(s => s.id === activeSpaceDetailId);
    if (!space) return '';
    return `
      <div class="fab-modal-overlay" id="fab-modal-overlay">
        <div class="fab-modal-sheet" id="fab-modal-sheet">
          <div class="fab-modal-header">
            <h3 class="fab-modal-title">Manage Members</h3>
            <button class="icon-btn" id="fab-modal-close">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
          
          <div class="fab-modal-body" style="padding: 10px 20px 20px; max-height: 400px; overflow-y: auto;">
            <!-- Pending Requests -->
            <h4 style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 8px;">Pending Requests</h4>
            <div style="display:flex; flex-direction:column; gap:8px; margin-bottom: 24px;">
              ${space.memberList.filter(m => m.status === 'pending').length === 0 ? `
                <div style="font-size: 0.8rem; color: var(--text-muted);">No pending requests.</div>
              ` : space.memberList.filter(m => m.status === 'pending').map(m => `
                <div style="display:flex; align-items:center; justify-content:space-between; background:var(--bg-main); padding: 8px 12px; border-radius: 8px;">
                  <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:0; padding-right:12px;">
                    <img src="${m.avatar || DEFAULT_AVATAR}" style="width: 32px; height: 32px; border-radius: 50%; object-fit: cover; flex-shrink:0;">
                    <span style="font-size: 0.9rem; font-weight: 600; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${m.name}</span>
                  </div>
                  <button class="btn-primary space-member-approve-btn" data-space-id="${space.id}" data-user-id="${m.userId}" style="padding: 4px 12px; font-size: 0.8rem; flex-shrink:0;">Approve</button>
                </div>
              `).join('')}
            </div>

            <!-- Approved Members -->
            <h4 style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 8px;">Approved Members</h4>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${space.memberList.filter(m => m.status === 'approved' || m.status === 'admin').map(m => `
                <div style="display:flex; align-items:center; justify-content:space-between; background:var(--bg-main); padding: 8px 12px; border-radius: 8px;">
                  <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:0; padding-right:12px;">
                    <img src="${m.avatar || DEFAULT_AVATAR}" style="width: 32px; height: 32px; border-radius: 50%; object-fit: cover; flex-shrink:0;">
                    <span style="font-size: 0.9rem; font-weight: 600; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${m.name} ${m.status === 'admin' ? '<span style="font-size:0.75rem; color:var(--text-muted); font-weight:500;">(Admin)</span>' : ''}</span>
                  </div>
                  ${m.status !== 'admin' ? `
                    <button class="icon-btn space-member-remove-btn" data-space-id="${space.id}" data-user-id="${m.userId}" style="color: #EF4444; padding: 4px; flex-shrink:0;" title="Remove Member">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5.5"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="23" y1="11" x2="17" y2="11"></line></svg>
                    </button>
                  ` : ''}
                </div>
              `).join('')}
            </div>
          </div>
          
          <div class="fab-modal-footer">
            <button class="fab-modal-cancel-btn" id="fab-modal-done" style="flex: 1; text-align: center;">Done</button>
          </div>
        </div>
      </div>
    `;
  }

  // New Space Post Sheet
  if (fabModalMode === 'new-space-post') {
    return `
      <div class="fab-modal-overlay" id="fab-modal-overlay">
        <div class="fab-modal-sheet" id="fab-modal-sheet">
          
          <!-- Header -->
          <div class="fab-modal-header">
            <h3 class="fab-modal-title">New Announcement</h3>
            <button class="icon-btn" id="fab-modal-close">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>

          <!-- Body -->
          <div class="fab-modal-body">
            <div class="fab-modal-field-group">
              <label class="fab-modal-label">Title *</label>
              <div class="fab-modal-input-wrap">
                <input type="text" class="fab-modal-input" id="space-post-title-input" placeholder="Give it a catchy title" value="${newSpacePostTitle}">
              </div>
            </div>
            <!-- Post Content -->
            <div class="fab-modal-field-group" style="margin-top: 12px;">
              <label class="fab-modal-label">Announcement Text *</label>
              <div class="fab-modal-input-wrap">
                <textarea class="fab-modal-input" id="space-post-content-input"
                          placeholder="What's happening in this community?"
                          rows="4"
                          style="resize: none; padding-top: 10px;"
                          maxlength="500">${newSpacePostContent}</textarea>
              </div>
            </div>
            <!-- Attachment -->
            <div style="margin-top: 12px; display: flex; align-items: center; gap: 8px;">
              <button class="icon-btn" id="space-post-attach-btn" title="Attach Image" style="color:var(--primary); background:var(--bg-card); padding:8px; border-radius:50%; border: 1px solid var(--border-light);">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
              </button>
              <input type="file" id="space-post-image-input" accept="image/*" style="display:none;">
              <span id="space-post-image-filename" style="font-size:0.8rem; color:var(--text-muted);">${newSpacePostImageBlob ? 'Image attached' : 'No image attached'}</span>
            </div>
          </div>

          <!-- CTA -->
          <div class="fab-modal-footer">
            <button class="fab-modal-cancel-btn" id="fab-modal-cancel">Cancel</button>
            <button class="btn-primary fab-modal-submit-btn" id="fab-create-post-submit"
                    style="background: var(--primary) !important; box-shadow: 0 4px 14px rgba(30,64,175,0.35) !important;"
                    ${!newSpacePostTitle.trim() || !newSpacePostContent.trim() ? 'disabled' : ''}>
              Post Announcement
            </button>
          </div>

        </div>
      </div>
    `;
  }

  //  Create Space / Edit Space Sheet 
  if (fabModalMode === 'create-space' || fabModalMode === 'edit-space') {
    const isEdit = fabModalMode === 'edit-space';
    const title = isEdit ? 'Edit Space' : 'Create New Space';
    const submitBtnId = isEdit ? 'fab-edit-space-submit' : 'fab-create-space-submit';
    const submitText = isEdit ? 'Save Changes' : 'Create Space';
    const nameVal = isEdit ? editSpaceName : newSpaceName;
    const tagVal = isEdit ? editSpaceTagline : newSpaceTagline;

    return `
      <div class="fab-modal-overlay" id="fab-modal-overlay">
        <div class="fab-modal-sheet" id="fab-modal-sheet">
          
          <!-- Header -->
          <div class="fab-modal-header">
            <h3 class="fab-modal-title">${title}</h3>
            <button class="icon-btn" id="fab-modal-close">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>

          <!-- Body -->
          <div class="fab-modal-body">
            <!-- Space Name -->
            <div class="fab-modal-field-group">
              <label class="fab-modal-label">Space Name *</label>
              <div class="fab-modal-input-wrap">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"><path d="M12 2L2 22h20L12 2z"></path></svg>
                <input type="text" class="fab-modal-input" id="space-name-input"
                       placeholder="e.g. Accra Tech Hub"
                       value="${nameVal}"
                       maxlength="40"
                       autocomplete="off">
              </div>
            </div>

            <!-- Tagline -->
            <div class="fab-modal-field-group">
              <label class="fab-modal-label">Tagline</label>
              <div class="fab-modal-input-wrap">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                <input type="text" class="fab-modal-input" id="space-tagline-input"
                       placeholder="Brief description of your space..."
                       value="${tagVal}"
                       maxlength="100"
                       autocomplete="off">
              </div>
            </div>
          </div>

          <!-- CTA -->
          <div class="fab-modal-footer">
            <button class="fab-modal-cancel-btn" id="fab-modal-cancel">Cancel</button>
            <button class="btn-primary fab-modal-submit-btn" id="${submitBtnId}"
                    style="background: var(--primary) !important; box-shadow: 0 4px 14px rgba(30,64,175,0.35) !important;"
                    ${!nameVal.trim() ? 'disabled' : ''}>
              ${submitText}
            </button>
          </div>

        </div>
      </div>
    `;
  }
  if (fabModalMode === 'add-member') {
    return `
      <div class="fab-modal-overlay" id="fab-modal-overlay">
        <div class="fab-modal-sheet" id="fab-modal-sheet">
          <!-- Drag handle -->
          <div class="fab-modal-handle"></div>
          <!-- Header -->
          <div class="fab-modal-header">
            <h3 class="fab-modal-title">Add Member</h3>
            <button class="icon-btn" id="fab-modal-close">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
          <!-- Body -->
          <div class="fab-modal-body" style="padding-top: 10px;">
            <p style="color: var(--text-muted); font-size: 0.85rem; margin-bottom: 20px;">Invite a new member to this group using their phone number or Omni Handle.</p>
            <div class="fab-input-group">
              <label>Phone Number or Handle</label>
              <input type="text" id="add-member-input" class="fab-input" placeholder="e.g. +1 234 567 8900" autofocus>
            </div>
            
            <div class="fab-modal-actions" style="margin-top: 30px;">
              <button class="fab-modal-cancel-btn" id="fab-modal-cancel">Cancel</button>
              <button class="btn-primary fab-modal-submit-btn" id="fab-add-member-submit" disabled>
                Add to Group
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (fabModalMode === 'bag-attachment') {
    const bagItems = state.myBag?.saved || [];
    return `
      <div class="fab-modal-overlay" id="fab-modal-overlay">
        <div class="fab-modal-sheet" id="fab-modal-sheet">
          <div class="fab-modal-handle"></div>
          <div class="fab-modal-header">
            <h3>Select from My Bag</h3>
          </div>
          <div class="fab-modal-body" style="max-height: 400px; overflow-y: auto;">
            ${bagItems.length === 0 ? `
              <div style="text-align:center; padding: 20px; color: var(--text-muted);">
                Your bag is empty.
              </div>
            ` : `
              <div class="bag-grid" style="display: grid; grid-template-columns: 1fr; gap: 10px; padding: 10px 0;">
                ${bagItems.map(item => `
                  <div class="bag-item" data-bag-id="${item.id}" style="display: flex; align-items: center; gap: 12px; padding: 12px; border: 1px solid var(--border-color); border-radius: 12px; cursor: pointer;">
                    <div style="width: 40px; height: 40px; background: rgba(0,0,0,0.05); border-radius: 8px; display: flex; align-items: center; justify-content: center;">
                      ${item.type === 'image' ? SVG.DiscoverTab('var(--primary)') : 
                        item.type === 'audio' ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path></svg>` :
                        item.type === 'pdf' ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path></svg>` :
                        `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path></svg>`}
                    </div>
                    <div style="flex-grow: 1;">
                      <div style="font-weight: 600; font-size: 0.9rem;">${item.name}</div>
                      <div style="font-size: 0.75rem; color: var(--text-muted);">${item.date} • ${item.size}</div>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
          <div class="fab-modal-footer">
            <button class="fab-modal-cancel-btn" id="fab-modal-cancel">Cancel</button>
          </div>
        </div>
      </div>
    `;
  }

  return '';
}

/* -------------------------------------------------------------
 * Status Row — horizontal scrollable bubble strip
 * ------------------------------------------------------------- */
function renderStatusRow(state) {
  const statuses = state.statuses;

  return `
    <div class="status-row" id="status-row">
      ${statuses.map(entry => {
        const hasItems = entry.items.length > 0;
        const allViewed = hasItems && entry.items.every(i => i.viewed);
        const hasUnviewed = hasItems && !allViewed;

        if (entry.isMe) {
          return `
            <div class="status-bubble-wrapper my-status-wrapper" data-status-id="me" id="status-bubble-me">
              ${hasItems ? `
                <div class="status-bubble-ring ${allViewed ? 'ring-viewed' : 'ring-unviewed'}">
                  <div class="status-bubble-inner">
                    <img src="${entry.avatar}" alt="Me" class="status-avatar">
                  </div>
                </div>
              ` : `
                <div class="status-add-btn-large-container">
                  <div class="status-add-btn-large">
                    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                  </div>
                </div>
              `}
              <span class="status-label">${hasItems ? 'My Status' : 'Add Status'}</span>
            </div>
          `;
        }

        if (!hasItems) return ''; // don't render contacts with no statuses

        return `
          <div class="status-bubble-wrapper" data-status-id="${entry.id}" id="status-bubble-${entry.id}">
            <div class="status-bubble-ring ${hasUnviewed ? 'ring-unviewed' : 'ring-viewed'}">
              <div class="status-bubble-inner">
                <img src="${entry.avatar}" alt="${entry.name}" class="status-avatar">
              </div>
            </div>
            <span class="status-label">${entry.name.split(' ')[0]}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

/* -------------------------------------------------------------
 * Full-Screen Status Viewer Overlay
 * ------------------------------------------------------------- */
function renderStatusViewer(state) {
  if (!state.activeStatusViewerId) return '';

  const entry = state.statuses.find(s => s.id === state.activeStatusViewerId);
  if (!entry || entry.items.length === 0) return '';

  const idx = Math.min(statusViewerSlideIndex, entry.items.length - 1);
  const item = entry.items[idx];
  const total = entry.items.length;

  // Progress segments
  const progressBars = entry.items.map((_, i) => `
    <div class="status-progress-segment">
      <div class="status-progress-fill ${i < idx ? 'done' : i === idx ? 'active' : ''}"></div>
    </div>
  `).join('');

  const mediaContent = item.type === 'image'
    ? `<img src="${item.src}" class="status-viewer-img" alt="Status">`
    : item.type === 'voice'
    ? `<div class="status-viewer-voice-card">
         <div class="status-voice-play-wrapper">
           <audio id="status-viewer-audio-player" src="${item.src}"></audio>
           <button class="voice-play-control-btn" id="status-viewer-voice-play-btn">
             <!-- Play icon -->
             <svg id="status-voice-play-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
             <!-- Pause icon (hidden by default) -->
             <svg id="status-voice-pause-icon" class="hidden" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
           </button>
           <div class="status-voice-duration-container">
             <span class="status-voice-duration-label">Voice Update</span>
             <div class="status-voice-waveform-visualizer">
               <span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span>
             </div>
           </div>
         </div>
       </div>`
    : `<div class="status-viewer-text-card" style="background: ${item.bg}">
         <p class="status-viewer-text-content">${item.text}</p>
       </div>`;

  return `
    <div class="status-viewer-overlay" id="status-viewer-overlay">
      <!-- Tap zones for prev / next -->
      <div class="status-tap-prev" id="status-tap-prev"></div>
      <div class="status-tap-next" id="status-tap-next"></div>

      <!-- Progress bars -->
      <div class="status-progress-bar-row">
        ${progressBars}
      </div>

      <!-- Header: avatar + name + time + close -->
      <div class="status-viewer-header">
        <img src="${entry.avatar}" class="status-viewer-avatar" alt="${entry.name}">
        <div class="status-viewer-meta">
          <span class="status-viewer-name">${entry.isMe ? state.user.privateProfile.name : entry.name}</span>
          <span class="status-viewer-time">${item.timestamp}</span>
        </div>
        <button class="icon-btn status-close-btn" id="status-close-btn">
          <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>

      <!-- Full-screen media -->
      <div class="status-media-area">
        ${mediaContent}
      </div>

      <!-- Caption -->
      ${item.caption ? `<div class="status-caption">${item.caption}</div>` : ''}

      <!-- Status Action Bar (Reactions & Reply) -->
      <div class="status-action-bar" style="bottom: 20px;">
        ${!entry.isMe ? `
          <div class="status-reply-bar" style="display:flex; align-items:center; gap: 12px; width: 100%; pointer-events: auto;">
            <input type="text" class="status-reply-input" id="status-reply-input" placeholder="Reply to ${entry.name}..." style="flex:1; background: rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.2); border-radius: 24px; padding: 12px 20px; color: white; outline: none; backdrop-filter: blur(10px); font-size: 0.95rem; font-family: inherit;">
            <button class="status-like-btn icon-btn" id="status-like-btn" title="Like Status" style="background: rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.2); border-radius: 50%; padding: 12px; display:flex; align-items:center; justify-content:center; backdrop-filter: blur(10px); cursor: pointer; transition: transform 0.2s, background 0.2s;">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="heart-icon" id="status-like-icon"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
            </button>
            <button class="status-reshare-btn icon-btn" title="Reshare this status" style="background: rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.2); border-radius: 50%; padding: 12px; display:flex; align-items:center; justify-content:center; backdrop-filter: blur(10px); cursor: pointer; color: white;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
            </button>
          </div>
        ` : `
          <div style="display:flex; justify-content: flex-end; width: 100%;">
            <button class="status-reshare-btn icon-btn" title="Reshare this status" style="background: rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.2); border-radius: 50%; padding: 12px; display:flex; align-items:center; justify-content:center; backdrop-filter: blur(10px); cursor: pointer; color: white;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
            </button>
          </div>
        `}
      </div>

      <!-- Slide counter -->
      ${total > 1 ? `<div class="status-slide-counter">${idx + 1} / ${total}</div>` : ''}

      <!-- Toast for feedback -->
      <div id="status-feedback-toast" class="status-feedback-toast"></div>
    </div>
  `;
}

/* -------------------------------------------------------------
 * Status Composer Bottom Sheet
 * ------------------------------------------------------------- */
function renderStatusComposer(state) {
  if (state.statusComposerMode === 'idle') return '';

  if (state.statusComposerMode === 'own_options') {
    return `
      <div class="share-bottom-sheet-overlay" id="status-composer-overlay">
        <div class="share-bottom-sheet status-composer-sheet">
          <div class="sheet-header">
            <span class="sheet-title">My Status</span>
            <button class="icon-btn" id="status-composer-close-btn">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>

          <div class="status-composer-options">
            <!-- View Status -->
            <button class="status-option-card" id="status-view-own-btn">
              <div class="status-option-icon text-icon" style="background: #EFF6FF;">
                <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1E40AF" stroke-width="2.5" stroke-linecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
              </div>
              <span class="status-option-label">View Updates</span>
            </button>

            <!-- Add Status -->
            <button class="status-option-card" id="status-add-own-btn">
              <div class="status-option-icon camera-icon" style="background: #F5F3FF;">
                <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#7C3AED" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              </div>
              <span class="status-option-label">Add New</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  if (state.statusComposerMode === 'camera_capture') {
    return `
      <div class="status-camera-capture-overlay" id="status-camera-capture-overlay">
        <video id="status-camera-video" autoplay playsinline></video>
        <div class="status-camera-controls">
          <button class="status-camera-close-btn" id="status-camera-close-btn">Cancel</button>
          <button class="status-camera-shutter-btn" id="status-camera-shutter-btn"></button>
          <div style="width: 72px;"></div>
        </div>
      </div>
    `;
  }

  if (state.statusComposerMode === 'picker') {
    return `
      <div class="share-bottom-sheet-overlay" id="status-composer-overlay">
        <div class="share-bottom-sheet status-composer-sheet">
          <div class="sheet-header">
            <span class="sheet-title">New Status</span>
            <button class="icon-btn" id="status-composer-close-btn">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>

          <p class="status-composer-hint">Share a moment with your close contacts only 🔒</p>

          <div class="status-composer-options">
            <!-- Camera (Direct) -->
            <button class="status-option-card" id="status-capture-btn">
              <div class="status-option-icon text-icon" style="background: #059669;">
                <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
              </div>
              <span class="status-option-label">Take Photo</span>
            </button>

            <!-- Gallery -->
            <button class="status-option-card" id="status-camera-btn">
              <div class="status-option-icon camera-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1E40AF" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
              </div>
              <span class="status-option-label">Gallery</span>
              <div class="status-option-add">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              </div>
            </button>
            <input type="file" id="status-image-input" accept="image/*" style="display:none;">

            <!-- Post Text -->
            <button class="status-option-card" id="status-text-btn">
              <div class="status-option-icon text-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#7C3AED" stroke-width="2" stroke-linecap="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
              </div>
              <span class="status-option-label">Post Text</span>
            </button>

            <!-- Voice Update -->
            <button class="status-option-card" id="status-voice-btn">
              <div class="status-option-icon voice-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2" stroke-linecap="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="22"></line></svg>
              </div>
              <span class="status-option-label">Voice Update</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  if (state.statusComposerMode === 'text') {
    const bgOptions = [
      { id: 'bg1', bg: 'linear-gradient(135deg, #1E40AF, #3B82F6)' },
      { id: 'bg2', bg: 'linear-gradient(135deg, #7C3AED, #A78BFA)' },
      { id: 'bg3', bg: 'linear-gradient(135deg, #059669, #34D399)' },
      { id: 'bg4', bg: 'linear-gradient(135deg, #DC2626, #F87171)' },
      { id: 'bg5', bg: 'linear-gradient(135deg, #D97706, #FCD34D)' },
      { id: 'bg6', bg: 'linear-gradient(135deg, #0F172A, #334155)' },
    ];

    return `
      <div class="status-text-composer-overlay" id="status-composer-overlay">
        <div class="status-expiration-picker" style="position: absolute; top: 20px; right: 20px; z-index: 50;">
          <select id="status-expiration-select" style="background: rgba(0,0,0,0.5); color: white; border: 1px solid rgba(255,255,255,0.3); border-radius: 20px; padding: 6px 12px; backdrop-filter: blur(10px); outline: none; font-size: 0.85rem; cursor: pointer; text-align: center;">
            <option value="1" ${state.statusExpirationHours == 1 ? 'selected' : ''} style="color: black;">1 Hour</option>
            <option value="12" ${state.statusExpirationHours == 12 ? 'selected' : ''} style="color: black;">12 Hours</option>
            <option value="24" ${state.statusExpirationHours == 24 ? 'selected' : ''} style="color: black;">24 Hours</option>
          </select>
        </div>
        <!-- Live preview card -->
        <div class="status-text-preview" style="background: ${statusTextBg}" id="status-text-preview">
          <p class="status-text-preview-text" id="status-preview-text">${statusTextInput || 'Type something...'}</p>
        </div>

        <!-- Background colour picker -->
        <div class="status-bg-picker" id="status-bg-picker">
          ${bgOptions.map(opt => `
            <button class="status-bg-swatch ${statusTextBg === opt.bg ? 'active' : ''}"
                    data-bg="${opt.bg}"
                    style="background: ${opt.bg}">
            </button>
          `).join('')}
        </div>

        <!-- Text input area -->
        <div class="status-text-input-area">
          <input type="text"
                 class="status-text-field"
                 id="status-text-field"
                 placeholder="What's on your mind?"
                 value="${statusTextInput}"
                 maxlength="120">
          <div class="status-text-actions">
            <button class="icon-btn" id="status-text-back-btn">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
            <button class="btn-primary status-post-btn" id="status-post-text-btn" ${!statusTextInput.trim() ? 'disabled' : ''}>
              Post Status
            </button>
          </div>
        </div>
      </div>
    `;
  }

  if (state.statusComposerMode === 'image_preview') {
    return `
      <div class="status-text-composer-overlay" id="status-composer-overlay">
        <div class="status-expiration-picker" style="position: absolute; top: 20px; right: 20px; z-index: 50;">
          <select id="status-expiration-select" style="background: rgba(0,0,0,0.5); color: white; border: 1px solid rgba(255,255,255,0.3); border-radius: 20px; padding: 6px 12px; backdrop-filter: blur(10px); outline: none; font-size: 0.85rem; cursor: pointer; text-align: center;">
            <option value="1" ${state.statusExpirationHours == 1 ? 'selected' : ''} style="color: black;">1 Hour</option>
            <option value="12" ${state.statusExpirationHours == 12 ? 'selected' : ''} style="color: black;">12 Hours</option>
            <option value="24" ${state.statusExpirationHours == 24 ? 'selected' : ''} style="color: black;">24 Hours</option>
          </select>
        </div>
        <!-- Live preview image with caption overlay -->
        <div class="status-image-preview-wrapper" id="status-image-preview-container">
          <img src="${statusImagePreviewUrl}" class="status-image-preview-img" alt="Preview">

          <!-- Caption overlay at bottom of image -->
          <div class="status-image-caption-overlay">
            <div class="status-image-caption-input-row">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="2" stroke-linecap="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
              <input type="text"
                     class="status-image-caption-input"
                     id="status-image-caption-field"
                     placeholder="Add a caption to your photo..."
                     value="${statusImageCaption}"
                     maxlength="120"
                     autocomplete="off">
            </div>
            ${statusImageCaption ? `<div class="status-image-caption-preview-text">${statusImageCaption}</div>` : ''}
          </div>
        </div>

        <!-- Action bar -->
        <div class="status-image-action-bar">
          <button class="status-image-back-btn-pill" id="status-image-back-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
            Back
          </button>
          <button class="btn-primary status-post-btn" id="status-post-image-btn" style="flex:1; max-width: 200px;">
            📤 Post Status
          </button>
        </div>
      </div>
    `;
  }

  if (state.statusComposerMode === 'voice') {
    let recordingStatusHTML = '';
    
    if (statusVoiceRecordingState === 'idle') {
      recordingStatusHTML = `
        <div class="status-voice-record-container">
          <button class="voice-record-btn idle" id="status-voice-record-start-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="22"></line></svg>
          </button>
          <span class="status-voice-hint">Tap to start recording voice status</span>
        </div>
      `;
    } else if (statusVoiceRecordingState === 'recording') {
      recordingStatusHTML = `
        <div class="status-voice-record-container">
          <button class="voice-record-btn recording" id="status-voice-record-stop-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect></svg>
          </button>
          <span class="status-voice-hint active">Recording... Tap to stop</span>
        </div>
      `;
    } else if (statusVoiceRecordingState === 'finished') {
      recordingStatusHTML = `
        <div class="status-voice-preview-container">
          <audio id="status-voice-audio-preview" src="${statusVoiceAudioUrl}" controls style="position: relative; z-index: 10; pointer-events: auto; width: 240px; margin-bottom: 12px;"></audio>
          <button class="btn-secondary" id="status-voice-retake-btn" style="border-radius: 20px; font-size: 0.85rem; padding: 6px 14px; background: rgba(255,255,255,0.2); border: 1.5px solid white; color: white; cursor: pointer;">
            Record Again
          </button>
        </div>
      `;
    }

    return `
      <div class="status-text-composer-overlay" id="status-composer-overlay">
        <div class="status-expiration-picker" style="position: absolute; top: 20px; right: 20px; z-index: 50;">
          <select id="status-expiration-select" style="background: rgba(0,0,0,0.5); color: white; border: 1px solid rgba(255,255,255,0.3); border-radius: 20px; padding: 6px 12px; backdrop-filter: blur(10px); outline: none; font-size: 0.85rem; cursor: pointer; text-align: center;">
            <option value="1" ${state.statusExpirationHours == 1 ? 'selected' : ''} style="color: black;">1 Hour</option>
            <option value="12" ${state.statusExpirationHours == 12 ? 'selected' : ''} style="color: black;">12 Hours</option>
            <option value="24" ${state.statusExpirationHours == 24 ? 'selected' : ''} style="color: black;">24 Hours</option>
          </select>
        </div>
        <!-- Voice recording area -->
        <div class="status-text-preview" style="background: linear-gradient(135deg, #F43F5E, #FB7185); display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative;" id="status-voice-preview-container-box">
          ${recordingStatusHTML}
        </div>

        <!-- Caption input area -->
        <div class="status-text-input-area">
          <input type="text"
                 class="status-text-field"
                 id="status-voice-caption-field"
                 placeholder="Add a caption... (optional)"
                 value="${statusVoiceCaption}"
                 maxlength="120">
          <div class="status-text-actions">
            <button class="icon-btn" id="status-voice-back-btn">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
            <button class="btn-primary status-post-btn" id="status-post-voice-btn" ${statusVoiceRecordingState !== 'finished' ? 'disabled' : ''}>
              Post Status
            </button>
          </div>
        </div>
      </div>
    `;
  }

  return '';
}



/* -------------------------------------------------------------
 * 2. Spaces Tab View (Community Space - Image 3)
 * ------------------------------------------------------------- */
function renderSpacesTab(state) {
  // If examining an active live audio stage
  if (state.activeHuddleId) {
    const huddle = state.liveHuddles.find(h => h.id === state.activeHuddleId);
    if (!huddle) return '';

    const youAreSpeaker = huddle.userStatus === 'speaker';
    const isPending = huddle.userStatus === 'pending';
    
    return `
      <div class="chat-detail-overlay huddle-overlay">
        <header class="chat-detail-header" style="background: transparent; border-bottom: none; z-index: 10;">
          <button class="icon-btn" id="huddle-leave-btn" style="color: white; background: rgba(0,0,0,0.5);">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path></svg>
          </button>
          <div class="chat-header-info" style="color: white;">
            <div class="chat-header-name" style="color: white;">${huddle.title}</div>
            <div class="chat-header-status" style="color: rgba(255,255,255,0.7); display: flex; align-items: center; gap: 4px;">
              <span style="display:inline-block; width:6px; height:6px; background:#EF4444; border-radius:50%; box-shadow: 0 0 4px #EF4444;"></span> Live Audio Stage
            </div>
          </div>
        </header>

        <!-- Stage Area (Host & Speakers) -->
        <div class="huddle-stage-area">
          <div class="huddle-speaker-card">
            <div class="huddle-avatar-wrapper is-speaking">
              <img src="${huddle.host.avatar}">
              <div class="huddle-mic-badge">${SVG.MicIcon || '🎙️'}</div>
            </div>
            <div class="huddle-speaker-name">${huddle.host.name}</div>
            <div class="huddle-speaker-role">Host</div>
          </div>
          ${huddle.speakers.map(s => `
            <div class="huddle-speaker-card">
              <div class="huddle-avatar-wrapper ${s.isSpeaking ? 'is-speaking' : ''}">
                <img src="${s.avatar}">
                <div class="huddle-mic-badge ${s.isMuted ? 'muted' : ''}">${s.isMuted ? '🔇' : '🎙️'}</div>
              </div>
              <div class="huddle-speaker-name">${s.name}</div>
              <div class="huddle-speaker-role">Speaker</div>
            </div>
          `).join('')}
        </div>

        <!-- Audience Area (Listeners) -->
        <div class="huddle-audience-area">
          <h4 style="color: rgba(255,255,255,0.6); font-size: 0.8rem; margin-bottom: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px;">Audience (${huddle.listeners.length})</h4>
          <div class="huddle-audience-grid">
            ${huddle.listeners.map(l => `
              <div class="huddle-listener-avatar">
                <img src="${l.avatar}">
                ${l.isYou ? '<div class="huddle-you-badge">You</div>' : ''}
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Interactive Chat Pipeline -->
        <div class="huddle-chat-pipeline">
          <div class="huddle-chat-messages" id="huddle-chat-messages">
            ${huddle.chatPipeline.map(msg => `
              <div class="huddle-chat-msg ${msg.sender === 'system' ? 'system' : ''}">
                ${msg.sender !== 'system' ? `<span class="huddle-chat-sender">${msg.sender}:</span>` : ''}
                <span class="huddle-chat-text">${msg.text}</span>
              </div>
            `).join('')}
          </div>
          <div class="huddle-chat-input-area">
            <input type="text" id="huddle-chat-input" placeholder="Chat with the room..." autocomplete="off">
            <button id="huddle-chat-send-btn" class="icon-btn" style="color: white;">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
            </button>
          </div>
        </div>

        <!-- Dock Controls -->
        <div class="huddle-dock-controls">
          <button class="huddle-leave-btn" id="huddle-leave-dock-btn">Leave</button>
          
          ${youAreSpeaker ? `
            <button class="huddle-primary-btn ${huddle.isMuted ? 'muted' : ''}" id="huddle-toggle-mute-btn">
              ${huddle.isMuted ? 'Unmute' : 'Mute'}
            </button>
          ` : `
            <button class="huddle-primary-btn ${isPending ? 'pending' : ''}" id="huddle-request-speak-btn" ${isPending ? 'disabled' : ''}>
              ${isPending ? 'Pending...' : 'Request to Speak'}
            </button>
          `}
        </div>
      </div>
    `;
  }

  // If examining dedicated Space hub details
  if (activeSpaceDetailId) {
    const space = state.spaces.find(s => s.id === activeSpaceDetailId);
    if (!space) return '';
    
    // The comments overlay is now a bottom sheet at the end of this render method.

    return `
      <div class="chat-detail-overlay">
        <!-- Space detail header with community themed banner color -->
        <div style="background: ${space.bannerColor}; padding: 32px 20px 20px 20px; color: white; position: relative;">
          <button class="icon-btn" id="space-back-btn" style="position: absolute; top: 12px; left: 12px; background: rgba(0,0,0,0.25); color: white;">
            ${SVG.Back('white')}
          </button>
          
          <div style="position: absolute; top: 12px; right: 12px; display: flex; gap: 8px;">
            ${(() => {
              if (AppState.clientId === space.adminId || space.myStatus === 'approved' || space.myStatus === 'admin') {
                return space.chatId ? `
                  <button class="btn-primary" id="space-join-chat-btn" data-space-id="${space.id}" style="background: rgba(255,255,255,0.2); color: white; padding: 6px 14px; font-size: 0.8rem; box-shadow: none;">
                    Join Space Chat
                  </button>
                ` : '';
              } else if (space.myStatus === 'pending') {
                return `
                  <button class="btn-primary" disabled style="background: rgba(255,255,255,0.2); color: white; padding: 6px 14px; font-size: 0.8rem; box-shadow: none; opacity: 0.7;">
                    Request Pending...
                  </button>
                `;
              } else {
                return `
                  <button class="btn-primary" id="space-request-join-btn" data-space-id="${space.id}" style="background: white; color: var(--primary); padding: 6px 14px; font-size: 0.8rem; box-shadow: none; font-weight: 700;">
                    Request to Join
                  </button>
                `;
              }
            })()}
            ${AppState.clientId === space.adminId ? `
              <button class="icon-btn" id="space-admin-menu-btn" data-space-id="${space.id}" style="background: rgba(0,0,0,0.25); color: white; padding: 6px; border-radius: 50%;" title="Space Settings">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
              </button>
            ` : ''}
          </div>
          
          <h2 style="font-family: var(--font-brand); font-size: 1.6rem; margin-top: 10px; font-weight: 800;">${space.name}</h2>
          <p style="font-size: 0.8rem; opacity: 0.9; margin-top: 4px; font-weight:500;">
            ${space.memberList ? space.memberList.filter(m => m.status === 'approved' || m.status === 'admin').length + ' members' : space.members}
          </p>
        </div>
        
        <div class="messages-body" style="background: var(--bg-card); padding: 20px;">
          <h3 style="font-family: var(--font-brand); font-size: 1rem; color: var(--text-main); margin-bottom: 8px;">About Community</h3>
          <p style="font-size: 0.88rem; color: var(--text-muted); line-height: 1.5; margin-bottom: 24px;">
            ${space.tagline} Connect, share listings, explore local resources, and discover updates.
          </p>
          
          <h3 style="font-family: var(--font-brand); font-size: 1rem; color: var(--text-main); margin-bottom: 12px; display:flex; align-items:center; gap:6px;">
            📌 Pinned Announcements
          </h3>
          <div style="display:flex; flex-direction:column; gap:16px;">
            ${(space.posts || []).map(post => `
              <div class="post-card" data-post-id="${post.id}" style="padding: 16px; border: 1px solid var(--border-light); border-radius:16px; background: var(--bg-card);">
                <div class="space-post-clickable" data-post-id="${post.id}" style="cursor:pointer;">
                  <div class="post-header">
                    <div class="post-author-group">
                      <img src="${post.authorAvatar || DEFAULT_AVATAR}" class="author-avatar">
                      <div class="author-names">
                        <span class="author-display">${post.author}</span>
                        <span class="author-handle">${post.date}</span>
                      </div>
                    </div>
                    ${state.clientId === space.adminId ? `
                      <button class="icon-btn delete-space-post-btn" data-post-id="${post.id}" style="color: #EF4444; padding: 6px; position: relative; z-index: 2;">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                      </button>
                    ` : ''}
                  </div>
                  <div>
                    <div style="font-size: 1rem; font-weight: 700; color: var(--text-main); margin-bottom: 6px;">${post.title}</div>
                    <div style="font-size: 0.88rem; color: var(--text-muted); line-height: 1.4; margin-bottom: 12px; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;">${post.content}</div>
                    ${post.mediaImages && post.mediaImages.length > 0 ? `
                      <div class="post-media-grid" style="grid-template-columns: ${post.mediaImages.length > 1 ? '1fr 1fr' : '1fr'}; gap: 8px; margin-bottom: 12px;">
                        ${post.mediaImages.map(img => `<img src="${img}" class="post-media-img" alt="Attachment">`).join('')}
                      </div>
                    ` : ''}
                  </div>
                </div>
                <div style="border-top: 1px solid var(--border-light); padding-top: 12px; display: flex; gap: 16px;">
                  <button class="post-stat-btn space-like-btn ${post.liked ? 'liked' : ''}" data-post-id="${post.id}" data-space-id="${space.id}">
                    ${SVG.Heart(post.liked ? '#EF4444' : '#64748B')}
                    <span style="color: ${post.liked ? '#EF4444' : 'inherit'}">${post.liked ? 'Liked' : 'Like'}</span>
                  </button>
                  <button class="post-stat-btn space-comment-btn" data-post-id="${post.id}" data-space-id="${space.id}">
                    ${SVG.Comment('#64748B')}
                    <span>${post.comments ? post.comments.length : 0} Comments</span>
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
          
          ${(AppState.clientId === space.adminId || space.myStatus === 'approved' || space.myStatus === 'admin') ? `
            <button id="btn-post-forum" data-space-id="${space.id}" class="btn-primary" style="margin-top: 30px; background: ${space.bannerColor}; box-shadow:none;">
              Post Announcement
            </button>
          ` : ''}
        </div>

        <!-- Space Admin Action Sheet -->
        <div id="space-admin-overlay" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:998; backdrop-filter:blur(2px); transition: opacity 0.3s;"></div>
        <div id="space-admin-sheet" style="position:fixed; bottom:0; left:0; width:100%; background:var(--bg-card); border-radius:20px 20px 0 0; padding-bottom:env(safe-area-inset-bottom); transform:translateY(100%); transition:transform 0.3s cubic-bezier(0.4, 0, 0.2, 1); z-index:999; display:flex; flex-direction:column; box-shadow: 0 -4px 20px rgba(0,0,0,0.1);">
          <div style="padding:16px; text-align:center; border-bottom:1px solid var(--border-light);">
            <div style="width:40px; height:4px; background:var(--border-light); border-radius:2px; margin:0 auto 12px auto;"></div>
            <h3 style="margin:0; font-family:var(--font-brand); font-size:1.1rem; color:var(--text-main);">Space Settings</h3>
          </div>
          <div style="display:flex; flex-direction:column; padding:8px 16px;">
            <button id="sheet-manage-members-btn" data-space-id="${space.id}" style="display:flex; align-items:center; gap:12px; padding:16px; background:none; border:none; width:100%; text-align:left; font-size:1rem; color:var(--text-main); font-weight: 500; cursor: pointer;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--primary);"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
              <span>Manage Members</span>
            </button>
            <button id="sheet-edit-space-btn" data-space-id="${space.id}" style="display:flex; align-items:center; gap:12px; padding:16px; background:none; border:none; width:100%; text-align:left; font-size:1rem; color:var(--text-main); font-weight: 500; cursor: pointer;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--text-main);"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
              <span>Edit Space</span>
            </button>
            <button id="sheet-delete-space-btn" data-space-id="${space.id}" style="display:flex; align-items:center; gap:12px; padding:16px; background:none; border:none; width:100%; text-align:left; font-size:1rem; color:#EF4444; font-weight: 500; cursor: pointer;">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:#EF4444;"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2 2v2"></path></svg>
              <span style="color:#EF4444;">Delete Space</span>
            </button>
            <button id="sheet-space-cancel-btn" style="margin-top:8px; margin-bottom:16px; padding:16px; background:var(--bg-main); border:none; border-radius:12px; font-size:1rem; font-weight:600; color:var(--text-main); cursor: pointer; width: 100%;">Cancel</button>
          </div>
        </div>
      </div>
      ${renderSpaceCommentsSheet(state, space)}
      ${renderSpacePostPreviewModal(state)}
    </div>
  `;
  }
  
  // Default Communities categories grid and feed list
  const filteredSpaces = state.spaces.filter(s => 
    s.name.toLowerCase().includes(spacesSearchQuery.toLowerCase())
  );
  
  const filteredGroups = state.chats.filter(c => 
    c.isGroup && c.name.toLowerCase().includes(spacesSearchQuery.toLowerCase())
  );
  
  return `
    <div class="spaces-view">
      <!-- Search input bar (Image 3 top) -->
      <div class="spaces-search-box" style="display:flex; gap: 10px; align-items:center;">
        <div class="search-input-wrapper" style="flex: 1;">
          ${SVG.Search('#64748B')}
          <input type="text" class="search-bar" id="spaces-search-field" placeholder="Search spaces and groups..." value="${spacesSearchQuery}">
        </div>
        <button class="icon-btn" id="create-space-btn" style="background: var(--primary); color: white; padding: 8px; border-radius: 50%;" title="Create New Space">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        </button>
      </div>
      
      <div class="live-stages-section" style="margin-bottom: 20px; padding-top: 16px;">
        <h3 style="font-family: var(--font-brand); font-size: 1rem; color: var(--text-main); margin-bottom: 12px; padding: 0 20px; display:flex; align-items:center; gap:6px;">
          🎙️ Live Audio Stages
        </h3>
        <div class="live-stages-slider" style="display: flex; gap: 12px; overflow-x: auto; padding: 0 20px 10px 20px; scrollbar-width: none;">
          <div class="live-stage-create-card" id="btn-create-stage" style="min-width: 140px; border: 2px dashed var(--border-light); border-radius: 16px; display:flex; flex-direction:column; align-items:center; justify-content:center; cursor:pointer; padding: 20px; color: var(--text-muted); transition: all 0.2s;">
            <div style="width:40px;height:40px;border-radius:50%;background:rgba(100,116,139,0.1);display:flex;align-items:center;justify-content:center;margin-bottom:8px; color:var(--text-main);">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            </div>
            <div style="font-weight:600;font-size:0.85rem; color: var(--text-main);">New Stage</div>
          </div>
          ${state.liveHuddles.map(huddle => `
            <div class="live-stage-card" data-huddle-id="${huddle.id}" style="min-width: 220px; background: linear-gradient(135deg, #1E3A8A 0%, #3B82F6 100%); border-radius: 16px; padding: 16px; color: white; cursor: pointer; position: relative; overflow: hidden; box-shadow: 0 4px 12px rgba(59,130,246,0.3);">
              <div style="position: absolute; top: -20px; right: -20px; width: 80px; height: 80px; background: rgba(255,255,255,0.1); border-radius: 50%;"></div>
              <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; position: relative; z-index: 1;">
                <span style="background: #EF4444; color: white; font-size: 0.65rem; font-weight: 800; padding: 2px 8px; border-radius: 12px; text-transform: uppercase; letter-spacing: 0.5px; animation: pulse 2s infinite;">Live</span>
                <div style="display: flex; align-items: center; gap: 4px; font-size: 0.75rem; font-weight: 600;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                  ${huddle.speakers.length + huddle.listeners.length + 1}
                </div>
              </div>
              <div style="font-weight: 700; font-size: 1rem; margin-bottom: 8px; line-height: 1.3; position: relative; z-index: 1;">${huddle.title}</div>
              <div style="display: flex; align-items: center; gap: 8px; position: relative; z-index: 1;">
                <img src="${huddle.host.avatar}" style="width: 24px; height: 24px; border-radius: 50%; border: 2px solid white;">
                <span style="font-size: 0.8rem; opacity: 0.9;">Host: ${huddle.host.name}</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Horizontal scrollable category circles -->
      <div class="spaces-categories-slider">
        ${filteredSpaces.map(space => `
          <div class="category-circle-item" data-space-id="${space.id}">
            <div class="circle-icon-wrapper" style="background: ${space.bannerColor || '#1E40AF'}; display:flex; justify-content:center; align-items:center; border:none; box-shadow: 0 4px 10px rgba(0,0,0,0.1);">
              <span style="color: white; font-weight: 800; font-size: 1.5rem; font-family: var(--font-brand);">${space.name.charAt(0).toUpperCase()}</span>
            </div>
            <span class="circle-label">${space.name}</span>
          </div>
        `).join('')}
      </div>
      
      <!-- My Groups / Community Threads feed -->
      <section class="groups-section">
        <div class="section-title-bar">My Groups</div>
        <div class="chat-list groups-list" style="padding-top: 0;">
          ${filteredGroups.length === 0 ? `
            <div style="padding: 20px; text-align: center; color: var(--text-muted); font-size: 0.9rem;">
              No groups joined yet.
            </div>
          ` : filteredGroups.map(chat => `
            <div class="chat-item" data-id="${chat.id}">
              <div class="avatar-wrapper">
                <img src="${chat.avatar}" alt="${chat.name}" class="user-avatar">
              </div>
              <div class="chat-info">
                <div class="chat-row">
                  <span class="chat-name">${chat.name}</span>
                  <span class="chat-time">${chat.time}</span>
                </div>
                <span class="chat-preview">${chat.lastMessage || 'Open private discussion'}</span>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    </div>
  `;
}

/* -------------------------------------------------------------
 * 3. Discover Tab View (Public Feed - Image 4)
 * ------------------------------------------------------------- */
function renderDiscoverTab(state) {
  const isFollowingFeed = state.discoverActiveFeed === 'following';
  
  // Extract unique users from posts
  const uniqueUsersMap = new Map();
  state.discoverPosts.forEach(p => {
    if (!uniqueUsersMap.has(p.authorHandle)) {
      uniqueUsersMap.set(p.authorHandle, {
        name: p.authorName,
        handle: p.authorHandle,
        avatar: p.authorAvatar
      });
    }
  });
  const uniqueUsers = Array.from(uniqueUsersMap.values());
  const searchFilteredUsers = discoverUserSearchQuery ? uniqueUsers.filter(u => 
    u.name.toLowerCase().includes(discoverUserSearchQuery.toLowerCase()) || 
    u.handle.toLowerCase().includes(discoverUserSearchQuery.toLowerCase())
  ) : [];

  // Filter posts based on active feed
  const displayPosts = isFollowingFeed 
    ? state.discoverPosts.filter(p => state.user.publicProfile.following && (state.user.publicProfile.following.includes(p.authorHandle) || p.authorHandle === state.user.publicProfile.handle))
    : state.discoverPosts;

  return `
    <div class="discover-view">
      <!-- User Search Bar -->
      <div class="spaces-search-box" style="display:flex; gap: 10px; align-items:center; margin: 16px 20px 0; position: relative; z-index: 50;">
        <div class="search-input-wrapper" style="flex: 1;">
          ${SVG.Search('#64748B')}
          <input type="text" class="search-bar" id="discover-user-search-field" placeholder="Search for users..." value="${discoverUserSearchQuery}" autocomplete="off">
        </div>
      </div>
      
      <!-- Search Results Dropdown -->
      ${discoverUserSearchQuery ? `
        <div class="discover-search-results" style="margin: 4px 20px 8px; background: var(--bg-card); border: 1px solid var(--border-light); border-radius: 12px; max-height: 250px; overflow-y: auto; box-shadow: 0 4px 12px rgba(0,0,0,0.1); position: relative; z-index: 49;">
          ${searchFilteredUsers.length === 0 ? `
            <div style="padding: 16px; text-align: center; color: var(--text-muted); font-size: 0.9rem;">No users found.</div>
          ` : searchFilteredUsers.map(u => {
            const isFollowing = state.user.publicProfile.following && state.user.publicProfile.following.includes(u.handle);
            return `
              <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--border-light);">
                <div style="display: flex; align-items: center; gap: 12px;">
                  <img src="${u.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'}" style="width: 40px; height: 40px; border-radius: 50%; object-fit: cover;">
                  <div>
                    <div style="font-weight: 600; font-size: 0.95rem; color: var(--text-main);">${u.name}</div>
                    <div style="font-size: 0.8rem; color: var(--text-muted);">${u.handle}</div>
                  </div>
                </div>
                ${u.handle !== state.user.publicProfile.handle ? `
                  <button class="follow-user-btn" data-handle="${u.handle}" style="background:${isFollowing ? 'transparent' : 'var(--primary)'}; color:${isFollowing ? 'var(--text-muted)' : 'white'}; border:${isFollowing ? '1px solid var(--border-light)' : 'none'}; padding:6px 14px; border-radius:100px; font-weight:600; font-family:var(--font-ui); font-size:0.8rem; cursor:pointer;">
                    ${isFollowing ? 'Following' : '+ Follow'}
                  </button>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}

      <!-- Dual Feed Toggle -->
      <div style="display: flex; background: var(--bg-card); padding: 4px; border-radius: 12px; margin: 16px 20px 8px; border: 1px solid var(--border-light);">
        <button class="discover-feed-tab-btn ${!isFollowingFeed ? 'active' : ''}" data-feed="for_you" style="flex: 1; padding: 10px; border: none; border-radius: 8px; font-weight: 600; font-size: 0.9rem; font-family: var(--font-ui); background: ${!isFollowingFeed ? 'var(--bg-main)' : 'transparent'}; color: ${!isFollowingFeed ? 'var(--text-dark)' : 'var(--text-muted)'}; box-shadow: ${!isFollowingFeed ? '0 2px 8px rgba(0,0,0,0.05)' : 'none'}; cursor: pointer; transition: all 0.2s;">
          For You
        </button>
        <button class="discover-feed-tab-btn ${isFollowingFeed ? 'active' : ''}" data-feed="following" style="flex: 1; padding: 10px; border: none; border-radius: 8px; font-weight: 600; font-size: 0.9rem; font-family: var(--font-ui); background: ${isFollowingFeed ? 'var(--bg-main)' : 'transparent'}; color: ${isFollowingFeed ? 'var(--text-dark)' : 'var(--text-muted)'}; box-shadow: ${isFollowingFeed ? '0 2px 8px rgba(0,0,0,0.05)' : 'none'}; cursor: pointer; transition: all 0.2s;">
          Following
        </button>
      </div>

      <!-- Public posts cards vertical feed -->
      <div class="discover-feed">
      <!-- Modern Post Composer Card -->
      <div style="padding: 0 20px; margin-bottom: 16px;">
        <div class="post-card discover-composer-card" style="padding: 16px 20px; background: var(--bg-card); border-radius: 24px; box-shadow: 0 4px 24px rgba(0,0,0,0.04); border: 1px solid var(--glass-border); transition: all 0.3s ease;">
          <div style="display:flex; gap:16px; align-items:flex-start;">
            <div class="setup-avatar-preview" style="width: 44px; height: 44px; flex-shrink:0; border-radius: 50%; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
              <img src="${state.user.privateProfile.avatar}" alt="Avatar" style="width: 100%; height: 100%; object-fit: cover;">
            </div>
            <div style="flex:1; min-width:0; display:flex; flex-direction:column;">
              <textarea id="discover-post-content" 
                        placeholder="What's happening?" 
                        rows="2" 
                        style="width:100%; border:none; outline:none; resize:none; font-family:var(--font-ui); font-size:1.05rem; line-height: 1.5; background:transparent; padding: 8px 0 12px 0; color:var(--text-main); margin-bottom:8px;"
                        maxlength="280"></textarea>
              
              <div style="display:flex; justify-content:space-between; align-items:center; border-top: 1px solid var(--border-light); padding-top: 12px;">
                <!-- Attachment selections -->
                <div style="position:relative; display:flex; align-items:center; gap: 8px;">
                  <!-- Plus Button (Toggle) -->
                  <button class="icon-btn" id="discover-attach-plus-btn" title="Add Attachment" style="color:var(--primary); background:rgba(30, 64, 175, 0.1); padding:8px; border-radius:50%; z-index:12; transition: all 0.2s;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                  </button>
                  
                  <!-- Expanded Options (Hidden initially) -->
                  <div id="discover-attach-options" style="display:none; position:absolute; left:48px; top:-4px; z-index:10; align-items:center; gap:4px; background:var(--bg-card); padding:4px 8px; border-radius:100px; border:1px solid var(--border-light); box-shadow: 0 4px 16px rgba(0,0,0,0.12);">
                    <button class="icon-btn discover-attach-opt" id="discover-attach-btn" title="Image" style="color:var(--primary); padding:8px;"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg></button>
                    <button class="icon-btn discover-attach-opt" id="discover-attach-video-btn" title="Video" style="color:#059669; padding:8px;"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg></button>
                    <button class="icon-btn discover-attach-opt" id="discover-attach-music-btn" title="Audio" style="color:#D97706; padding:8px;"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></button>
                    <button class="icon-btn discover-attach-opt" id="discover-attach-doc-btn" title="Document" style="color:#4F46E5; padding:8px;"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg></button>
                    <button class="icon-btn discover-attach-opt" id="discover-attach-poll-btn" title="Poll" style="color:#E11D48; padding:8px;"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg></button>
                  </div>

                  <input type="file" id="discover-image-input" accept="image/*" style="display:none;">
                  <input type="file" id="discover-video-input" accept="video/*" style="display:none;">
                  <input type="file" id="discover-music-input" accept="audio/*" style="display:none;">
                  <input type="file" id="discover-doc-input" accept=".pdf,.doc,.docx" style="display:none;">
                  
                  <span id="discover-image-filename" style="font-size:0.8rem; font-weight:500; color:var(--primary); margin-left:8px; max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: inline-block; vertical-align: middle;"></span>
                </div>
                
                <button class="btn-primary" id="discover-post-submit-btn" style="width:auto; padding:8px 24px; font-size:0.9rem; font-weight: 700; border-radius:100px; box-shadow: 0 4px 14px rgba(30,64,175,0.25); transition: transform 0.2s, box-shadow 0.2s;">
                  Post
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

        ${displayPosts.length === 0 ? `
          <div style="padding: 40px 20px; text-align: center; color: var(--text-muted); font-size: 0.9rem;">
            ${isFollowingFeed ? 'You are not following anyone yet, or they haven\'t posted anything!' : 'No public posts yet. Be the first to share something! 📣'}
          </div>
        ` : displayPosts.map(post => `
          <div class="post-card" id="post-card-${post.id}">
            <!-- Author Profile header -->
            <div class="post-header">
              <div class="post-author-group">
                <!-- Custom SVG Avatars to match Image 4 -->
                ${post.isAfricaIcon ? `
                  <div class="setup-avatar-preview" style="background:#E0F2FE; width:38px; height:38px;">
                    <svg viewBox="0 0 100 100" width="22" height="22" fill="#15803D">
                      <path d="M40,20 C30,30 20,40 25,60 C30,70 45,90 60,85 C75,80 85,60 80,45 C75,30 60,25 40,20 Z" />
                    </svg>
                  </div>
                ` : post.isTeamIcon ? `
                  <img src="https://images.unsplash.com/photo-1581579438747-1dc8d1e0ca96?auto=format&fit=crop&w=150&q=80" class="author-avatar">
                ` : `
                  <img src="${post.authorAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'}" class="author-avatar">
                `}
                
                <div class="author-names">
                  <span class="author-display">${post.authorName}</span>
                  <span class="author-handle">${post.authorHandle}</span>
                </div>
              </div>
              
              ${post.authorHandle === state.user.publicProfile.handle ? `
                <button class="icon-btn discover-post-menu-btn" data-id="${post.id}" data-content="${post.content.replace(/"/g, '&quot;')}" title="Post Options">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5"><circle cx="12" cy="12" r="1"></circle><circle cx="19" cy="12" r="1"></circle><circle cx="5" cy="12" r="1"></circle></svg>
                </button>
              ` : `
                <div style="display:flex; align-items:center; gap:8px;">
                  ${!(state.user.publicProfile.following && state.user.publicProfile.following.includes(post.authorHandle)) ? `
                    <button class="follow-user-btn" data-handle="${post.authorHandle}" style="background:var(--primary); color:white; border:none; padding:4px 12px; border-radius:100px; font-weight:600; font-family:var(--font-ui); font-size:0.75rem; cursor:pointer;">
                      + Follow
                    </button>
                  ` : `
                    <button class="follow-user-btn" data-handle="${post.authorHandle}" style="background:transparent; color:var(--text-muted); border:1px solid var(--border-light); padding:4px 12px; border-radius:100px; font-weight:600; font-family:var(--font-ui); font-size:0.75rem; cursor:pointer;">
                      Following
                    </button>
                  `}
                  <button class="icon-btn" title="More Actions">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.5"><circle cx="12" cy="12" r="1"></circle><circle cx="19" cy="12" r="1"></circle><circle cx="5" cy="12" r="1"></circle></svg>
                  </button>
                </div>
              `}
            </div>
            
            <!-- Short-form Text post content -->
            <div class="discover-post-clickable" data-post-id="${post.id}" style="cursor: pointer;">
              <div class="post-content">${post.content}</div>
              
              <!-- Grid images attachments (Matches Solar/Wind renewable card) -->
              ${post.mediaImages ? `
                <div class="post-media-grid" style="grid-template-columns: ${post.mediaImages.length > 1 ? '1fr 1fr' : '1fr'}; gap: 8px;">
                  ${post.mediaImages.map(img => {
                    if (img.startsWith('[VIDEO]')) {
                      return `<video src="${img.replace('[VIDEO]', '')}" class="post-media-video discover-media-item" controls style="width:100%; border-radius:12px; background:#000;"></video>`;
                    }
                    if (img.startsWith('[MUSIC]')) {
                      return `<div style="background:var(--bg-card); padding:12px; border-radius:12px; border:1px solid var(--border-light); display:flex; align-items:center; gap:12px; margin-top:8px;">
                        <div style="background:#FEF3C7; color:#D97706; padding:8px; border-radius:50%;"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></div>
                        <audio src="${img.replace('[MUSIC]', '')}" controls style="width:100%; height:32px;"></audio>
                      </div>`;
                    }
                    if (img.startsWith('[DOC]')) {
                      return `<div class="discover-doc-card" style="background:var(--bg-card); padding:12px; border-radius:12px; border:1px solid var(--border-light); display:flex; align-items:center; gap:12px; margin-top:8px;">
                        <div style="background:#E0E7FF; color:#4F46E5; padding:8px; border-radius:8px;"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg></div>
                        <div style="flex:1;">
                          <div style="font-weight:600; font-size:0.9rem; color:var(--text-main);">Document Attached</div>
                          <a href="${img.replace('[DOC]', '')}" target="_blank" style="font-size:0.8rem; color:var(--primary); text-decoration:none;">View / Download</a>
                        </div>
                      </div>`;
                    }
                    if (img.startsWith('[POLL]')) {
                      return `<div class="discover-poll-card" style="margin-top:12px; border:1px solid var(--border-light); border-radius:12px; padding:16px;">
                        <div class="poll-option" style="position:relative; padding:10px 14px; margin-bottom:8px; background:var(--bg-main); border:1px solid var(--border-light); border-radius:8px; overflow:hidden; cursor:pointer;">
                          <span style="position:relative; z-index:1; font-weight:500; font-size:0.85rem; color:var(--text-main);">JavaScript</span>
                          <div class="poll-bar" style="position:absolute; top:0; left:0; height:100%; width:70%; background:#DBEAFE; z-index:0;"></div>
                          <span style="position:absolute; right:14px; top:10px; z-index:1; font-size:0.8rem; color:var(--primary); font-weight:600;">70%</span>
                        </div>
                        <div class="poll-option" style="position:relative; padding:10px 14px; margin-bottom:8px; background:var(--bg-main); border:1px solid var(--border-light); border-radius:8px; overflow:hidden; cursor:pointer;">
                          <span style="position:relative; z-index:1; font-weight:500; font-size:0.85rem; color:var(--text-main);">Python</span>
                          <div class="poll-bar" style="position:absolute; top:0; left:0; height:100%; width:20%; background:#F3F4F6; z-index:0;"></div>
                          <span style="position:absolute; right:14px; top:10px; z-index:1; font-size:0.8rem; color:var(--text-muted);">20%</span>
                        </div>
                        <div class="poll-option" style="position:relative; padding:10px 14px; margin-bottom:8px; background:var(--bg-main); border:1px solid var(--border-light); border-radius:8px; overflow:hidden; cursor:pointer;">
                          <span style="position:relative; z-index:1; font-weight:500; font-size:0.85rem; color:var(--text-main);">Rust</span>
                          <div class="poll-bar" style="position:absolute; top:0; left:0; height:100%; width:10%; background:#F3F4F6; z-index:0;"></div>
                          <span style="position:absolute; right:14px; top:10px; z-index:1; font-size:0.8rem; color:var(--text-muted);">10%</span>
                        </div>
                        <div style="font-size:0.75rem; color:var(--text-muted); margin-top:8px;">42 votes • Final results</div>
                      </div>`;
                    }
                    // For standard images, we remove discover-media-item so it doesn't trigger the image-only preview when clicked
                    return `<img src="${img}" class="post-media-img" data-src="${img}" data-type="image" alt="Attachment" style="pointer-events: none;">`;
                  }).join('')}
                </div>
              ` : ''}
            </div>
            
            <!-- Cards Footer buttons -->
            <div class="post-actions">
              <button class="post-stat-btn like-btn ${post.liked ? 'liked' : ''}" data-post-id="${post.id}">
                ${SVG.Heart(post.liked ? '#EF4444' : '#64748B')}
                <span>${post.likes}</span>
              </button>
              
              <button class="post-stat-btn comment-btn" data-post-id="${post.id}">
                ${SVG.Comment('#64748B')}
                <span>${post.comments}</span>
              </button>
              
              <!-- Share arrow that triggers the Fluid Pipeline Bottom Sheet! -->
              <button class="post-stat-btn share-btn" data-post-id="${post.id}">
                ${SVG.Share('#64748B')}
                <span>Share</span>
              </button>
              
              ${post.authorHandle !== state.user.publicProfile.handle ? `
                <button class="post-stat-btn connect-btn" data-author-handle="${post.authorHandle}" style="margin-left: auto; color: var(--primary);">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="20" y1="8" x2="20" y2="14"></line><line x1="23" y1="11" x2="17" y2="11"></line></svg>
                  <span>Connect</span>
                </button>
              ` : ''}
            </div>
          </div>
        `).join('')}
      </div>
      
      <!-- Shared bottom sheet container -->
      ${renderShareSheet(state)}
      ${renderCommentsSheet(state)}
      ${renderMediaPreview(state)}
      ${renderDiscoverPostPreviewModal(state)}

      <!-- Post Actions Bottom Sheet Overlay -->
      <div class="share-bottom-sheet-overlay" id="post-action-sheet-overlay" style="display:none; z-index:10005; background:rgba(0,0,0,0.5); position:fixed; top:0; left:0; right:0; bottom:0; justify-content:center; align-items:flex-end;">
        <div class="share-bottom-sheet" id="post-action-sheet" style="width:100%; max-width:480px; background:var(--bg-main); border-top-left-radius:24px; border-top-right-radius:24px; transform:translateY(100%); transition:transform 0.3s cubic-bezier(0.4, 0, 0.2, 1); padding-bottom:max(env(safe-area-inset-bottom), 20px);">
          <div style="width: 40px; height: 5px; background: var(--border-light); border-radius: 10px; margin: 12px auto 20px;"></div>
          <div style="padding: 0 20px;">
            <button id="action-sheet-edit-btn" style="width:100%; padding:16px; background:var(--bg-card); border:1px solid var(--border-light); border-radius:16px; font-family:var(--font-ui); font-size:1.05rem; color:var(--text-main); display:flex; align-items:center; justify-content:center; gap:12px; margin-bottom:12px; font-weight:600; box-shadow:0 2px 8px rgba(0,0,0,0.05); cursor:pointer;">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="2.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
              Edit Post
            </button>
            <button id="action-sheet-delete-btn" style="width:100%; padding:16px; background:var(--bg-card); border:1px solid var(--border-light); border-radius:16px; font-family:var(--font-ui); font-size:1.05rem; color:#EF4444; display:flex; align-items:center; justify-content:center; gap:12px; margin-bottom:12px; font-weight:600; box-shadow:0 2px 8px rgba(0,0,0,0.05); cursor:pointer;">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              Delete Post
            </button>
            <button id="action-sheet-cancel-btn" style="width:100%; padding:16px; background:transparent; border:none; font-family:var(--font-ui); font-size:1.05rem; color:var(--text-muted); font-weight:600; cursor:pointer;">Cancel</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderSpacePostPreviewModal(state) {
  if (!state.activeSpacePostPreviewId) return '';
  const { spaceId, postId } = state.activeSpacePostPreviewId;
  const space = state.spaces.find(s => s.id === spaceId);
  if (!space) return '';
  const post = space.posts.find(p => String(p.id) === String(postId));
  if (!post) return '';

  return `
    <div class="fab-modal-overlay active" id="space-post-preview-overlay" style="z-index: 10000; display: flex; flex-direction: column; background: var(--bg-main);">
      <!-- Header -->
      <div style="padding: 16px 20px; border-bottom: 1px solid var(--border-light); display: flex; justify-content: space-between; align-items: center; background: var(--bg-card); z-index: 10;">
        <h2 style="margin: 0; font-size: 1.1rem; font-weight: 600; color: var(--text-main);">Announcement Preview</h2>
        <button class="icon-btn" id="close-space-post-preview-btn">
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>

      <!-- Preview Area -->
      <div style="flex: 1; overflow-y: auto; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background: var(--bg-card); padding: 20px; border-radius: 16px; box-shadow: 0 2px 10px rgba(0,0,0,0.05);">
          <div class="post-header" style="margin-bottom: 16px;">
            <div class="post-author-group">
              <img src="${post.authorAvatar || DEFAULT_AVATAR}" class="author-avatar" style="width: 48px; height: 48px;">
              <div class="author-names">
                <span class="author-display" style="font-size: 1.1rem;">${post.author}</span>
                <span class="author-handle" style="font-size: 0.9rem;">${post.date}</span>
              </div>
            </div>
          </div>
          
          <div style="font-size: 1.25rem; font-weight: 700; color: var(--text-main); margin-bottom: 12px;">${post.title}</div>
          <div style="font-size: 1rem; color: var(--text-muted); line-height: 1.6; margin-bottom: 20px; white-space: pre-wrap;">${post.content}</div>
          
          ${post.mediaImages && post.mediaImages.length > 0 ? `
            <div style="display: flex; flex-direction: column; gap: 12px; margin-bottom: 20px;">
              ${post.mediaImages.map(img => `<img src="${img}" style="width: 100%; border-radius: 12px; object-fit: contain; max-height: 60vh; background: #000;" alt="Attachment">`).join('')}
            </div>
          ` : ''}

          <div style="border-top: 1px solid var(--border-light); padding-top: 16px; display: flex; gap: 16px;">
            <button class="post-stat-btn space-like-btn ${post.liked ? 'liked' : ''}" data-post-id="${post.id}" data-space-id="${space.id}">
              ${SVG.Heart(post.liked ? '#EF4444' : '#64748B')}
              <span style="color: ${post.liked ? '#EF4444' : 'inherit'}">${post.liked ? 'Liked' : 'Like'}</span>
            </button>
            <button class="post-stat-btn space-preview-comment-btn" data-post-id="${post.id}" data-space-id="${space.id}">
              ${SVG.Comment('#64748B')}
              <span>${post.comments ? post.comments.length : 0} Comments</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}


function renderSpaceCommentsSheet(state, space) {
  if (!activeSpacePostDetailId) return '';
  
  const post = space.posts.find(p => String(p.id) === String(activeSpacePostDetailId));
  if (!post) return '';

  const comments = post.comments || [];

  return `
    <div class="share-bottom-sheet-overlay" id="space-comments-overlay-mask" style="z-index: 10000;">
      <div class="share-bottom-sheet comments-sheet" style="height: 75vh; display: flex; flex-direction: column;">
        <div class="sheet-header">
          <span class="sheet-title">Comments (${comments.length})</span>
          <button class="icon-btn" id="close-space-comments-sheet-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        
        <div class="comments-list" style="flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 16px;">
          ${comments.length === 0 ? `
            <div style="text-align: center; color: var(--text-muted); font-size: 0.9rem; margin-top: 40px;">
              No comments yet. Be the first to start the discussion!
            </div>
          ` : comments.map(c => `
            <div class="comment-item" style="display: flex; gap: 12px;">
              <img src="${c.authorAvatar || DEFAULT_AVATAR}" style="width: 32px; height: 32px; border-radius: 50%; object-fit: cover;">
              <div style="flex: 1; background: var(--bg-main); padding: 10px 14px; border-radius: 12px; border: 1px solid var(--border-light);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                  <span style="font-weight: 600; font-size: 0.85rem; color: var(--text-main);">${c.authorName}</span>
                  <span style="font-size: 0.7rem; color: var(--text-muted);">${c.time}</span>
                </div>
                <div style="font-size: 0.85rem; color: var(--text-main);">${c.text}</div>
              </div>
              ${AppState.clientId === space.adminId || state.user?.publicProfile?.handle === c.authorHandle ? `
                <button class="icon-btn delete-comment-btn" data-comment-id="${c.id}" style="align-self: center; color: #EF4444; padding: 6px;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
              ` : ''}
            </div>
          `).join('')}
        </div>
        
        <div class="comments-composer" style="padding: 16px; border-top: 1px solid var(--border-light); display: flex; gap: 12px; align-items: center; background: var(--bg-card);">
          ${(AppState.clientId === space.adminId || space.myStatus === 'approved' || space.myStatus === 'admin') ? `
            <img src="${state.user.privateProfile.avatar}" style="width: 32px; height: 32px; border-radius: 50%; object-fit: cover;">
            <input type="text" id="space-comment-input-field" placeholder="Add a comment..." style="flex: 1; background: var(--bg-main); border: 1px solid var(--border-light); border-radius: 100px; padding: 10px 16px; outline: none; font-size: 0.85rem; color: var(--text-main);">
            <button class="icon-btn" id="submit-space-comment-btn" style="color: white; background: var(--primary); padding: 8px; border-radius: 50%;">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
            </button>
          ` : `
            <div style="flex:1; text-align:center; padding: 10px; color: var(--text-muted); font-size: 0.9rem;">
              You must be a member to comment.
            </div>
          `}
        </div>
      </div>
    </div>
  `;
}

function renderDiscoverPostPreviewModal(state) {
  if (!state.activeDiscoverPostPreviewId) return '';
  const postId = state.activeDiscoverPostPreviewId;
  const post = state.discoverPosts.find(p => String(p.id) === String(postId));
  if (!post) return '';

  return `
    <div class="fab-modal-overlay active" id="discover-post-preview-overlay" style="z-index: 10000; display: flex; flex-direction: column; background: var(--bg-main);">
      <!-- Header -->
      <div style="padding: 16px 20px; border-bottom: 1px solid var(--border-light); display: flex; justify-content: space-between; align-items: center; background: var(--bg-card); z-index: 10;">
        <h2 style="margin: 0; font-size: 1.1rem; font-weight: 600; color: var(--text-main);">Post Preview</h2>
        <button class="icon-btn" id="close-discover-post-preview-btn">
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>

      <!-- Preview Area -->
      <div style="flex: 1; overflow-y: auto; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background: var(--bg-card); padding: 20px; border-radius: 16px; box-shadow: 0 2px 10px rgba(0,0,0,0.05);">
          <div class="post-header" style="margin-bottom: 16px;">
            <div class="post-author-group">
              <img src="${post.authorAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'}" class="author-avatar" style="width: 48px; height: 48px;">
              <div class="author-names">
                <span class="author-display" style="font-size: 1.1rem;">${post.authorName}</span>
                <span class="author-handle" style="font-size: 0.9rem;">${post.authorHandle}</span>
              </div>
            </div>
          </div>
          
          <div style="font-size: 1rem; color: var(--text-main); line-height: 1.6; margin-bottom: 20px; white-space: pre-wrap;">${post.content}</div>
          
          ${post.mediaImages && post.mediaImages.length > 0 ? `
            <div style="display: flex; flex-direction: column; gap: 12px; margin-bottom: 20px;">
              ${post.mediaImages.map(img => {
                if (img.startsWith('[VIDEO]') || img.startsWith('[MUSIC]') || img.startsWith('[DOC]') || img.startsWith('[POLL]')) return '';
                return `<img src="${img}" style="width: 100%; border-radius: 12px; object-fit: contain; max-height: 60vh; background: #000;" alt="Attachment">`;
              }).join('')}
            </div>
          ` : ''}

          <div style="border-top: 1px solid var(--border-light); padding-top: 16px; display: flex; gap: 16px;">
            <button class="post-stat-btn like-btn ${post.liked ? 'liked' : ''}" data-post-id="${post.id}">
              ${SVG.Heart(post.liked ? '#EF4444' : '#64748B')}
              <span style="color: ${post.liked ? '#EF4444' : 'inherit'}">${post.liked ? 'Liked' : 'Like'}</span>
            </button>
            <button class="post-stat-btn comment-btn" data-post-id="${post.id}">
              ${SVG.Comment('#64748B')}
              <span>${post.comments || 0} Comments</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderMediaPreview(state) {
  if (!state.activeMediaPreview) return '';
  const { type, src } = state.activeMediaPreview;
  
  return `
    <div class="media-preview-overlay" id="media-preview-overlay" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.95); z-index:9999; display:flex; justify-content:center; align-items:center; flex-direction:column;">
      <button class="icon-btn" id="close-media-preview-btn" style="position:absolute; top:20px; right:20px; color:white; background:rgba(255,255,255,0.1); border-radius:50%; padding:10px;">
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
      </button>
      ${type === 'video' 
        ? `<video src="${src}" controls autoplay style="max-width:100%; max-height:80%; border-radius:12px;"></video>` 
        : `<img src="${src}" style="max-width:100%; max-height:80%; object-fit:contain; border-radius:12px;">`
      }
    </div>
  `;
}

function renderCommentsSheet(state) {
  if (!state.activeCommentsPostId) return '';
  
  const postId = state.activeCommentsPostId;
  const comments = state.discoverComments[postId] || [];
  
  return `
    <div class="share-bottom-sheet-overlay" id="comments-overlay-mask" style="z-index: 10000;">
      <div class="share-bottom-sheet comments-sheet" style="height: 75vh; display: flex; flex-direction: column;">
        <div class="sheet-header">
          <span class="sheet-title">Comments (${comments.length})</span>
          <button class="icon-btn" id="close-comments-sheet-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        
        <div class="comments-list" style="flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 16px;">
          ${comments.length === 0 ? `
            <div style="text-align: center; color: var(--text-muted); font-size: 0.9rem; margin-top: 40px;">
              No comments yet. Be the first to comment!
            </div>
          ` : comments.map(c => `
            <div class="comment-item" style="display: flex; gap: 12px;">
              <img src="${c.avatar}" style="width: 32px; height: 32px; border-radius: 50%; object-fit: cover;">
              <div style="flex: 1; background: var(--bg-main); padding: 10px 14px; border-radius: 12px; border: 1px solid var(--border-light);">
                <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                  <span style="font-weight: 600; font-size: 0.85rem; color: var(--text-main);">${c.author}</span>
                  <span style="font-size: 0.7rem; color: var(--text-muted);">${c.time}</span>
                </div>
                <div style="font-size: 0.85rem; color: var(--text-main);">${c.text}</div>
              </div>
            </div>
          `).join('')}
        </div>
        
        <div class="comments-composer" style="padding: 16px; border-top: 1px solid var(--border-light); display: flex; gap: 12px; align-items: center; background: var(--bg-card);">
          <img src="${state.user.privateProfile.avatar}" style="width: 32px; height: 32px; border-radius: 50%; object-fit: cover;">
          <input type="text" id="comment-input-field" placeholder="Add a comment..." style="flex: 1; background: var(--bg-main); border: 1px solid var(--border-light); border-radius: 100px; padding: 10px 16px; outline: none; font-size: 0.85rem; color: var(--text-main);">
          <button class="icon-btn" id="submit-comment-btn" style="color: white; background: var(--primary); padding: 8px; border-radius: 50%;">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
          </button>
        </div>
      </div>
    </div>
  `;
}

// Render the glass share panel (bottom sheet)
function renderShareSheet(state) {
  if (!activeSharePostId) return '';
  
  const post = state.discoverPosts.find(p => p.id === activeSharePostId);
  if (!post) return '';
  
  return `
    <div class="share-bottom-sheet-overlay" id="share-overlay-mask">
      <div class="share-bottom-sheet">
        <div class="sheet-header">
          <span class="sheet-title">Recent</span>
          <button class="icon-btn" id="close-share-sheet-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F172A" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        
        <!-- List of targets chats/groups -->
        <div class="recent-targets-list">
          ${state.chats.map(chat => `
            <div class="target-item ${selectedShareChatId === chat.id ? 'selected' : ''}" data-chat-id="${chat.id}">
              <img src="${chat.avatar}" alt="${chat.name}" class="target-avatar">
              <div class="target-info">
                <div class="target-name">${chat.name}</div>
                <div class="target-preview">${chat.lastMessage || 'Open private discussion'}</div>
              </div>
              <div class="target-checkbox"></div>
            </div>
          `).join('')}
        </div>
        
        <!-- Execute Transfer Action button -->
        <button class="btn-primary" id="trigger-pipeline-share-btn" ${!selectedShareChatId ? 'disabled' : ''}>
          Share to Chat
        </button>
      </div>
    </div>
  `;
}

/* -------------------------------------------------------------
 * Event Binders & Controllers
 * ------------------------------------------------------------- */
function bindAppEvents(state) {
  // --- QR Scanner Bindings ---
  const qrTabs = document.querySelectorAll('.qr-tab');
  qrTabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
      AppState.setQrTab(e.currentTarget.dataset.tab);
    });
  });

  const closeQrBtn = document.getElementById('close-qr-scanner-btn');
  if (closeQrBtn) {
    closeQrBtn.addEventListener('click', () => {
      AppState.closeQrScanner();
    });
  }

  const shareQrBtns = document.querySelectorAll('.share-qr-btn');
  shareQrBtns.forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const url = e.currentTarget.dataset.url;
      try {
        if (navigator.share) {
          await navigator.share({
            title: 'My Omni QR',
            text: 'Scan to chat with me on Omni!',
            url: url
          });
        } else {
          alert('Web Share API not supported on this browser.');
        }
      } catch (err) {
        console.error('Error sharing:', err);
      }
    });
  });

  const qrReaderEl = document.getElementById('qr-reader');
  if (state.qrOverlay.isOpen && state.qrOverlay.activeTab === 'scan' && qrReaderEl && typeof Html5QrcodeScanner !== 'undefined') {
    if (!html5QrcodeScanner) {
      html5QrcodeScanner = new Html5QrcodeScanner(
        "qr-reader",
        { fps: 10, qrbox: {width: 250, height: 250} },
        /* verbose= */ false
      );
      html5QrcodeScanner.render((decodedText) => {
        html5QrcodeScanner.clear().then(() => {
          html5QrcodeScanner = null;
          AppState.processScannedCode(decodedText);
        });
      }, (error) => {
        // ignore ongoing parsing errors from library
      });
    }
  } else {
    if (html5QrcodeScanner) {
      html5QrcodeScanner.clear().then(() => {
        html5QrcodeScanner = null;
      }).catch(err => console.error(err));
    }
  }
  // --- End QR Scanner Bindings ---

    // Theme Toggle
    const themeToggleBtn = document.getElementById('theme-toggle-btn');
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', () => {
        AppState.toggleTheme();
      });
    }



  // 1. Navigation tabs switches
  const navTabs = document.querySelectorAll('.nav-tab');
  navTabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
      const selectedTab = e.currentTarget.dataset.tab;
      // Always cancel any running status timer when leaving the chats tab
      if (selectedTab !== 'chats') {
        clearStatusTimer();
        statusViewerSlideIndex = 0;
        statusTextInput = '';
        statusImageCaption = '';
        statusTextCaption = '';
        statusVoiceCaption = '';
        chatsSearchQuery = ''; // clear search when leaving chats
      }
      if (selectedTab !== 'discover') {
        discoverUserSearchQuery = '';
      }
      AppState.setActiveTab(selectedTab);
    });
  });
  
  // 2. Profile identity toggle to open settings
  const profileShortcut = document.getElementById('profile-header-shortcut');
  if (profileShortcut) {
    profileShortcut.addEventListener('click', () => {
      AppState.setProfileHubVisible(true);
    });
  }
  
  // 3. Tab Specific Event bindings
  if (state.activeTab === 'chats') {
    bindChatsEvents(state);
  } else if (state.activeTab === 'spaces') {
    bindSpacesEvents(state);
  } else if (state.activeTab === 'discover') {
    bindDiscoverEvents(state);
  }
  bindStatusEvents(state);
  bindFabModalEvents(state);
  bindAudioCallEvents(state);
}

// Private Chats Events
function bindChatsEvents(state) {
  // Pipeline Requests Events
  const pipelineBtn = document.getElementById('pipeline-requests-btn');
  if (pipelineBtn) {
    pipelineBtn.addEventListener('click', () => {
      state.showPipelineRequests = true;
      AppState.notify();
    });
  }

  const pipelineBackBtn = document.getElementById('pipeline-back-btn');
  if (pipelineBackBtn) {
    pipelineBackBtn.addEventListener('click', () => {
      state.showPipelineRequests = false;
      AppState.notify();
    });
  }

  const approvePipeBtns = document.querySelectorAll('.approve-pipe-btn');
  approvePipeBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const reqId = e.currentTarget.dataset.reqId;
      AppState.approvePipelineRequest(reqId);
      state.showPipelineRequests = false;
    });
  });

  const declinePipeBtns = document.querySelectorAll('.decline-pipe-btn');
  declinePipeBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const reqId = e.currentTarget.dataset.reqId;
      AppState.declinePipelineRequest(reqId);
    });
  });
  // ── S. Chat search bar ──────────────────────────────────────
  const chatsSearchField = document.getElementById('chats-search-field');
  const chatsClearBtn    = document.getElementById('chats-search-clear-btn');

  if (chatsSearchField) {
    // Restore caret position after re-render when query is active
    if (chatsSearchQuery) {
      chatsSearchField.focus();
      const len = chatsSearchField.value.length;
      chatsSearchField.setSelectionRange(len, len);
    }

    const runSearch = (query) => {
      chatsSearchQuery = query;
      const q = query.toLowerCase().trim();
      const filtered = q
        ? state.chats.filter(c => !c.isGroup && (
            c.name.toLowerCase().includes(q) ||
            (c.lastMessage || '').toLowerCase().includes(q)
          ))
        : state.chats.filter(c => !c.isGroup);

      const container = document.getElementById('chat-list-container');
      if (!container) return;

      if (filtered.length === 0) {
        container.innerHTML = q
          ? `<div class="chats-empty-state">
               <div class="chats-empty-icon">
                 <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" stroke-width="1.5" stroke-linecap="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
               </div>
               <p class="chats-empty-title">No results for "<strong>${query}</strong>"</p>
               <p class="chats-empty-sub">Try a different name or message</p>
             </div>`
          : `<div class="chats-empty-state">
               <div class="chats-empty-icon">
                 <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
               </div>
               <p class="chats-empty-title">No conversations yet</p>
               <p class="chats-empty-sub">Tap <strong>+</strong> to start your first chat</p>
             </div>`;
        return;
      }

      container.innerHTML = filtered.map(chat => {
        const statusEntry = state.statuses.find(s => s.id === chat.id);
        const hasUnviewedStatus = statusEntry && statusEntry.items.some(i => !i.viewed);
        
        return `
        <div class="chat-item" data-id="${chat.id}">
          <div class="avatar-wrapper">
            ${hasUnviewedStatus ? `
              <div class="chat-avatar-status-ring" data-status-id="${chat.id}" style="width: 52px; height: 52px; display: flex; align-items: center; justify-content: center;">
                <img src="${chat.avatar}" alt="${chat.name}" class="user-avatar" style="width: 44px; height: 44px; padding: 0;">
              </div>
            ` : `
              <img src="${chat.avatar}" alt="${chat.name}" class="user-avatar">
            `}
          </div>
          <div class="chat-info">
            <div class="chat-row">
              <span class="chat-name">${highlightMatch(chat.name, query)}</span>
              <span class="chat-time">${chat.time}</span>
            </div>
            <div class="chat-message-row">
              ${chat.lastMessage && chat.lastMessage.startsWith('📷') ? `
                <div class="chat-preview chat-preview-media">
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
                  <span>Photo</span>
                </div>
              ` : `
                <span class="chat-preview">${highlightMatch(chat.lastMessage || 'No messages yet', query)}</span>
              `}
              ${chat.unreadCount > 0 ? `<span class="chat-badge-count">${chat.unreadCount}</span>` : ''}
            </div>
          </div>
        </div>
      `}).join('');

      // Re-bind click handlers on the freshly rendered items
      container.querySelectorAll('.chat-item').forEach(item => {
        item.addEventListener('click', (e) => {
          chatsSearchQuery = ''; // clear search on chat open
          AppState.setActiveChat(e.currentTarget.dataset.id);
        });
      });

      // Toggle clear button visibility
      const wrapper = document.getElementById('chats-search-wrapper');
      if (wrapper) {
        let clearBtn = document.getElementById('chats-search-clear-btn');
        if (query && !clearBtn) {
          const inner = wrapper.querySelector('.chats-search-inner');
          const btn = document.createElement('button');
          btn.className = 'chats-search-clear-btn';
          btn.id = 'chats-search-clear-btn';
          btn.setAttribute('aria-label', 'Clear search');
          btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
          inner.appendChild(btn);
          btn.addEventListener('click', () => {
            chatsSearchQuery = '';
            chatsSearchField.value = '';
            chatsSearchField.focus();
            runSearch('');
          });
        } else if (!query && clearBtn) {
          clearBtn.remove();
        }
      }
    };

    chatsSearchField.addEventListener('input', (e) => runSearch(e.target.value));
    chatsSearchField.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        chatsSearchQuery = '';
        chatsSearchField.value = '';
        runSearch('');
      }
    });
  }

  if (chatsClearBtn) {
    chatsClearBtn.addEventListener('click', () => {
      chatsSearchQuery = '';
      if (chatsSearchField) {
        chatsSearchField.value = '';
        chatsSearchField.focus();
      }
      const container = document.getElementById('chat-list-container');
      if (container) {
        // Full reset — re-run with empty query
        const ev = new Event('input');
        if (chatsSearchField) chatsSearchField.dispatchEvent(ev);
      }
    });
  }

  // A. Click chat list item to slide into message detail threads
  const chatItems = document.querySelectorAll('.chat-item');
  chatItems.forEach(item => {
    let pressTimer;
    let isLongPress = false;
    
    const startPress = (e) => {
      isLongPress = false;
      pressTimer = setTimeout(() => {
        isLongPress = true;
        longPressedChatId = e.currentTarget.dataset.id;
        AppState.notify();
      }, 500);
    };

    const cancelPress = () => {
      clearTimeout(pressTimer);
    };

    item.addEventListener('mousedown', startPress);
    item.addEventListener('touchstart', startPress, {passive: true});
    item.addEventListener('mouseup', cancelPress);
    item.addEventListener('mouseleave', cancelPress);
    item.addEventListener('touchend', cancelPress);
    item.addEventListener('touchcancel', cancelPress);

    item.addEventListener('click', (e) => {
      if (isLongPress) {
        e.preventDefault();
        return;
      }
      if (item.dataset.longPressed === 'true') {
        item.dataset.longPressed = 'false';
        return;
      }
      const id = e.currentTarget.dataset.id;
      chatsSearchQuery = ''; // clear search when opening a chat
      AppState.setActiveChat(id);
    });
  });

  // Long Press Action Sheet Buttons
  const closeLongPressBtn = document.getElementById('close-long-press-btn');
  if (closeLongPressBtn) {
    closeLongPressBtn.addEventListener('click', () => {
      longPressedChatId = null;
      AppState.notify();
    });
  }

  const pinChatBtn = document.getElementById('pin-chat-btn');
  if (pinChatBtn) {
    pinChatBtn.addEventListener('click', () => {
      if (longPressedChatId) {
        AppState.pinChatList(longPressedChatId);
        longPressedChatId = null;
      }
    });
  }

  const deleteChatBtn = document.getElementById('delete-chat-btn');
  if (deleteChatBtn) {
    deleteChatBtn.addEventListener('click', () => {
      if (longPressedChatId) {
        AppState.deleteChatList(longPressedChatId);
        longPressedChatId = null;
      }
    });
  }
  
  // B. Floating Action button (+) toggles the Speed Dial Menu
  const fab = document.getElementById('fab-create-chat');
  if (fab) {

    fab.addEventListener('click', (e) => {
      e.stopPropagation();
      AppState.setChatsSpeedDialOpen(!state.chatsSpeedDialOpen);
    });
  }
  
  // Close speed dial when clicking backdrop
  const sdBackdrop = document.getElementById('speed-dial-backdrop');
  if (sdBackdrop) {
    sdBackdrop.addEventListener('click', (e) => {
      if (e.target === sdBackdrop) {
        AppState.setChatsSpeedDialOpen(false);
      }
    });
  }

  // Bind click handlers to Speed Dial items
  const sdItems = document.querySelectorAll('.speed-dial-item');
  sdItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const action = e.currentTarget.dataset.action;
      AppState.setChatsSpeedDialOpen(false);

      if (action === 'new-chat') {
        newChatName = '';
        newChatPhone = '';
        newChatColor = '#1E40AF';
        fabModalMode = 'new-chat';
        AppState.notify();
      } else if (action === 'new-post') {
        AppState.setActiveTab('discover');
        setTimeout(() => {
          const composer = document.getElementById('discover-post-content');
          if (composer) {
            composer.focus();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }, 100);
      } else if (action === 'new-call') {
        fabModalMode = 'new-call';
        AppState.notify();
      } else if (action === 'create-group') {
        groupChatName = '';
        groupChatIcon = '💬';
        groupChatMembers = new Set();
        fabModalMode = 'create-group';
        AppState.notify();
      } else if (action === 'scan-qr') {
        AppState.openQrScanner();
      } else if (action === 'open-my-bag') {
        AppState.toggleMyBag();
      }
    });
  });
  
  // C. Inside chat detail thread buttons
  const backBtn = document.getElementById('chat-back-btn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      AppState.setActiveChat(null);
    });
  }

  const addMemberBtn = document.getElementById('group-add-member-btn');
  if (addMemberBtn) {
    addMemberBtn.addEventListener('click', () => {
      fabModalMode = 'add-member';
      AppState.notify();
    });
  }
  
  const chatInput = document.getElementById('chat-message-input');
  const micOrSendBtn = document.getElementById('mic-or-send-btn');
  const micIcon = document.getElementById('mic-icon');
  const sendIcon = document.getElementById('send-icon');
  const mockRecordingUi = document.getElementById('mock-recording-ui');
  let isRecording = false;
  let recordingTimer = null;
  let recordingSeconds = 0;
  
  const handleSendMessage = () => {
    const txt = chatInput.value.trim();
    if (txt || state.chatAttachment) {
      let mediaItems = [];
      if (state.chatAttachment) {
        if (state.chatAttachment.type === 'image') mediaItems.push(state.chatAttachment.url);
        if (state.chatAttachment.type === 'video') mediaItems.push(`[VIDEO]${state.chatAttachment.url}`);
        if (state.chatAttachment.type === 'music') mediaItems.push(`[MUSIC]${state.chatAttachment.url}`);
        if (state.chatAttachment.type === 'doc') mediaItems.push(`[DOC]${state.chatAttachment.url}`);
      }
      AppState.sendMessage(state.activeChatId, txt, null, mediaItems);
      chatInput.value = '';
      updateMicSendToggle();
      
      // Auto-scroll messaging list
      setTimeout(() => {
        const body = document.getElementById('chat-messages-body');
        if (body) body.scrollTop = body.scrollHeight;
      }, 50);
    }
  };

  const updateMicSendToggle = () => {
    if (!micIcon || !sendIcon) return;
    const hasText = chatInput.value.trim().length > 0;
    const hasAttachment = state.chatAttachment !== null;
    if (hasText || hasAttachment) {
      micIcon.style.display = 'none';
      sendIcon.style.display = 'inline-block';
    } else {
      micIcon.style.display = 'inline-block';
      sendIcon.style.display = 'none';
    }
  };
  
  if (micOrSendBtn && chatInput) {
    // Initial toggle state
    updateMicSendToggle();
    chatInput.addEventListener('input', updateMicSendToggle);

    micOrSendBtn.addEventListener('click', () => {
      const hasText = chatInput.value.trim().length > 0;
      const hasAttachment = state.chatAttachment !== null;
      
      if (hasText || hasAttachment) {
        handleSendMessage();
      } else {
        if (!isRecording) {
          // Start Recording
          isRecording = true;
          recordingSeconds = 0;
          chatInput.style.display = 'none';
          if (mockRecordingUi) mockRecordingUi.style.display = 'flex';
          
          const timeSpan = mockRecordingUi ? mockRecordingUi.querySelector('span') : null;
          if (timeSpan) timeSpan.innerText = '0:00';
          
          recordingTimer = setInterval(() => {
            recordingSeconds++;
            const mins = Math.floor(recordingSeconds / 60);
            const secs = recordingSeconds % 60;
            if (timeSpan) timeSpan.innerText = `${mins}:${secs.toString().padStart(2, '0')}`;
          }, 1000);
        } else {
          // Stop Recording & Send Voice Note
          isRecording = false;
          clearInterval(recordingTimer);
          chatInput.style.display = 'block';
          if (mockRecordingUi) mockRecordingUi.style.display = 'none';
          
          // Send Voice Note
          AppState.sendMessage(state.activeChatId, '', 'voice');
          
          setTimeout(() => {
            const body = document.getElementById('chat-messages-body');
            if (body) body.scrollTop = body.scrollHeight;
          }, 50);
        }
      }
    });

    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleSendMessage();
    });
    
    // Auto-scroll on initial enter
    const body = document.getElementById('chat-messages-body');
    if (body) body.scrollTop = body.scrollHeight;
  }

  // Save to Bag Button Handler
  const saveToBagBtns = document.querySelectorAll('.save-to-bag-btn');
  saveToBagBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation(); // prevent message bubble click if any
      const type = btn.dataset.type;
      const url = btn.dataset.url;
      const name = btn.dataset.name;
      AppState.saveToBag({ type, url, name, sender: state.chats.find(c => c.id === state.activeChatId)?.name || 'Unknown' });
      
      // Visual feedback
      const originalHtml = btn.innerHTML;
      btn.innerHTML = 'Saved to Bag ✓';
      btn.style.color = '#10B981';
      setTimeout(() => {
        btn.innerHTML = originalHtml;
        btn.style.color = 'var(--primary)';
      }, 2000);
    });
  });

  // --- Chat Attachments ---
  const chatAttachmentToggleBtn = document.getElementById('chat-attachment-toggle-btn');
  const chatAttachmentMenu = document.getElementById('chat-attachment-menu');
  if (chatAttachmentToggleBtn && chatAttachmentMenu) {
    chatAttachmentToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      chatAttachmentMenu.style.display = chatAttachmentMenu.style.display === 'none' ? 'flex' : 'none';
    });
    // Hide when clicking outside
    document.addEventListener('click', (e) => {
      if (!chatAttachmentMenu.contains(e.target) && e.target !== chatAttachmentToggleBtn) {
        chatAttachmentMenu.style.display = 'none';
      }
    });
  }

  const chatAttachmentOptionBtns = document.querySelectorAll('.chat-attachment-option-btn');
  chatAttachmentOptionBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const type = e.currentTarget.dataset.type;
      chatAttachmentMenu.style.display = 'none';
      
      // Mock File Selection
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = type === 'image' ? 'image/*,video/*' : type === 'music' ? 'audio/*' : '.pdf,.doc,.docx,.txt';
      input.onchange = (e) => {
        const file = e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (ev) => {
            let actualType = type;
            if (type === 'image' && file.type.startsWith('video/')) actualType = 'video';
            state.chatAttachment = { type: actualType, url: ev.target.result };
            AppState.notify();
          };
          reader.readAsDataURL(file);
        }
      };
      input.click();
    });
  });

  const clearChatAttachmentBtn = document.getElementById('clear-chat-attachment-btn');
  if (clearChatAttachmentBtn) {
    clearChatAttachmentBtn.addEventListener('click', () => {
      state.chatAttachment = null;
      AppState.notify();
    });
  }

  // --- Message Long Press Actions ---
  const messageBubbles = document.querySelectorAll('.message-bubble');
  const chatMsgActionOverlay = document.getElementById('chat-message-action-overlay');
  const chatMsgActionSheet = document.getElementById('chat-message-action-sheet');
  let pressTimer;

  const openMsgActionSheet = (msgId) => {
    state.activeChatActionMessageId = msgId;
    if (chatMsgActionOverlay && chatMsgActionSheet) {
      chatMsgActionOverlay.style.display = 'block';
      setTimeout(() => {
        chatMsgActionSheet.style.transform = 'translateY(0)';
      }, 10);
    }
  };

  const closeMsgActionSheet = () => {
    state.activeChatActionMessageId = null;
    if (chatMsgActionSheet) {
      chatMsgActionSheet.style.transform = 'translateY(100%)';
    }
    setTimeout(() => {
      if (chatMsgActionOverlay) chatMsgActionOverlay.style.display = 'none';
    }, 300);
  };

  messageBubbles.forEach(bubble => {
    let startX = 0;
    
    const handlePressStart = (e) => {
      if (e.touches && e.touches.length > 0) {
        startX = e.touches[0].clientX;
      }
      pressTimer = window.setTimeout(() => {
        openMsgActionSheet(bubble.dataset.msgId);
      }, 600);
    };
    
    const handlePressEnd = (e) => {
      clearTimeout(pressTimer);
      if (e.changedTouches && e.changedTouches.length > 0) {
        const endX = e.changedTouches[0].clientX;
        // Swipe right to reply
        if (endX - startX > 60) {
          const msgId = bubble.dataset.msgId;
          const chat = state.chats.find(c => c.id === state.activeChatId);
          if (chat) {
            const msg = chat.messages.find(m => String(m.id) === String(msgId));
            if (msg) {
              state.chatReplyMessage = msg;
              AppState.notify();
            }
          }
        }
      }
    };

    bubble.addEventListener('mousedown', handlePressStart);
    bubble.addEventListener('mouseup', handlePressEnd);
    bubble.addEventListener('mouseleave', handlePressEnd);
    bubble.addEventListener('touchstart', handlePressStart, {passive: true});
    bubble.addEventListener('touchend', handlePressEnd);
    bubble.addEventListener('touchcancel', handlePressEnd);
  });

  if (chatMsgActionOverlay) chatMsgActionOverlay.addEventListener('click', closeMsgActionSheet);
  
  const msgActionCancelBtn = document.getElementById('msg-action-cancel-btn');
  if (msgActionCancelBtn) msgActionCancelBtn.addEventListener('click', closeMsgActionSheet);

  const msgActionEditBtn = document.getElementById('msg-action-edit-btn');
  const msgActionPinBtn = document.getElementById('msg-action-pin-btn');
  const msgActionDeleteBtn = document.getElementById('msg-action-delete-btn');

  if (msgActionEditBtn) {
    msgActionEditBtn.addEventListener('click', () => {
      if (state.activeChatActionMessageId) {
        const newText = prompt('Edit message:');
        if (newText !== null && newText.trim() !== '') {
          AppState.editMessage(state.activeChatId, state.activeChatActionMessageId, newText.trim());
        }
      }
      closeMsgActionSheet();
    });
  }

  if (msgActionPinBtn) {
    msgActionPinBtn.addEventListener('click', () => {
      if (state.activeChatActionMessageId) {
        AppState.pinMessage(state.activeChatId, state.activeChatActionMessageId);
      }
      closeMsgActionSheet();
    });
  }

  if (msgActionDeleteBtn) {
    msgActionDeleteBtn.addEventListener('click', () => {
      if (state.activeChatActionMessageId && confirm('Are you sure you want to delete this message?')) {
        AppState.deleteMessage(state.activeChatId, state.activeChatActionMessageId);
      }
      closeMsgActionSheet();
    });
  }

  const msgActionReplyBtn = document.getElementById('msg-action-reply-btn');
  if (msgActionReplyBtn) {
    msgActionReplyBtn.addEventListener('click', () => {
      if (state.activeChatActionMessageId) {
        const chat = state.chats.find(c => c.id === state.activeChatId);
        if (chat) {
          const msg = chat.messages.find(m => String(m.id) === String(state.activeChatActionMessageId));
          if (msg) {
            state.chatReplyMessage = msg;
            AppState.notify();
          }
        }
      }
      closeMsgActionSheet();
    });
  }

  const clearChatReplyBtn = document.getElementById('clear-chat-reply-btn');
  if (clearChatReplyBtn) {
    clearChatReplyBtn.addEventListener('click', () => {
      state.chatReplyMessage = null;
      AppState.notify();
    });
  }

  // --- Forward Message Actions ---
  const msgActionForwardBtn = document.getElementById('msg-action-forward-btn');
  if (msgActionForwardBtn) {
    msgActionForwardBtn.addEventListener('click', () => {
      if (state.activeChatActionMessageId) {
        const chat = state.chats.find(c => c.id === state.activeChatId);
        if (chat) {
          const msg = chat.messages.find(m => String(m.id) === String(state.activeChatActionMessageId));
          if (msg) {
            state.chatForwardMessage = msg;
            state.showForwardModal = true;
            AppState.notify();
          }
        }
      }
      closeMsgActionSheet();
    });
  }

  const forwardModalOverlay = document.getElementById('forward-modal-overlay');
  const forwardModalClose = document.getElementById('forward-modal-close');
  const closeForwardModal = () => {
    state.showForwardModal = false;
    state.chatForwardMessage = null;
    AppState.notify();
  };
  if (forwardModalOverlay) forwardModalOverlay.addEventListener('click', closeForwardModal);
  if (forwardModalClose) forwardModalClose.addEventListener('click', closeForwardModal);

  const forwardContactItems = document.querySelectorAll('.forward-contact-item');
  forwardContactItems.forEach(item => {
    item.addEventListener('click', (e) => {
      const targetChatId = e.currentTarget.dataset.chatId;
      if (state.chatForwardMessage && targetChatId) {
        AppState.forwardMessage(state.chatForwardMessage, targetChatId);
      }
    });
  });

  // --- Voice Note Playback ---
  const voicePlayBtns = document.querySelectorAll('.voice-play-btn[data-voice-id]');
  voicePlayBtns.forEach(btn => {
    const preventInterference = (e) => {
      e.stopPropagation();
    };
    btn.addEventListener('mousedown', preventInterference);
    btn.addEventListener('touchstart', preventInterference, {passive: true});
    btn.addEventListener('touchend', preventInterference);

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const isPlaying = btn.dataset.playing === 'true';
      const playIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;
      const pauseIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
      
      if (isPlaying) {
        btn.dataset.playing = 'false';
        btn.innerHTML = playIcon;
      } else {
        btn.dataset.playing = 'true';
        btn.innerHTML = pauseIcon;
        // Simulate playing for 3 seconds
        setTimeout(() => {
          if (btn.dataset.playing === 'true') {
            btn.dataset.playing = 'false';
            btn.innerHTML = playIcon;
          }
        }, 3000);
      }
    });
  });
}

/* -------------------------------------------------------------
 * FAB Modal Event Binders
 * ------------------------------------------------------------- */
function bindFabModalEvents(state) {
  const overlay = document.getElementById('fab-modal-overlay');
  const closeBtn = document.getElementById('fab-modal-close');
  const cancelBtn = document.getElementById('fab-modal-cancel');

  const closeModal = () => {
    const sheet = document.getElementById('fab-modal-sheet');
    if (sheet) {
      sheet.style.transform = 'translateY(100%)';
      sheet.style.transition = 'transform 0.28s cubic-bezier(0.32, 0, 0.67, 0)';
    }
    setTimeout(() => {
      fabModalMode = 'none';
      newChatName = '';
      newChatPhone = '';
      groupChatName = '';
      groupChatMembers = new Set();
      newSpaceName = '';
      newSpaceTagline = '';
      editSpaceId = null;
      editSpaceName = '';
      editSpaceTagline = '';
      newSpacePostTitle = '';
      newSpacePostSpaceId = null;
      AppState.notify();
    }, 260);
  };

  // Close on backdrop tap, close button, or cancel
  if (overlay) overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

  // ── NEW CALL events ──────────────────────────────────────────
  const callContactItems = document.querySelectorAll('.call-contact-item');
  callContactItems.forEach(item => {
    item.addEventListener('click', (e) => {
      const chatId = e.currentTarget.dataset.chatId;
      if (chatId) {
        closeModal();
        setTimeout(() => {
          state.activeCall = {
            chatId: chatId,
            status: 'ringing'
          };
          AppState.notify();
          
          // Simulate answer after 3 seconds
          setTimeout(() => {
            if (state.activeCall && state.activeCall.status === 'ringing') {
              state.activeCall.status = 'active';
              state.activeCall.startTime = Date.now();
              AppState.notify();
            }
          }, 3000);
        }, 300); // Wait for modal to slide down
      }
    });
  });

  // ── NEW CHAT events ──────────────────────────────────────────
  const nameInput  = document.getElementById('new-chat-name-input');
  const phoneInput = document.getElementById('new-chat-phone-input');
  const submitBtn  = document.getElementById('fab-new-chat-submit');

  if (nameInput) {
    setTimeout(() => nameInput.focus(), 180);
    nameInput.addEventListener('input', (e) => {
      newChatName = e.target.value;
      // Live avatar initials update
      const preview = document.getElementById('fab-avatar-preview');
      if (preview) {
        const initials = newChatName.trim()
          ? newChatName.trim().split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
          : '?';
        preview.querySelector('span').textContent = initials;
      }
      if (submitBtn) submitBtn.disabled = !newChatName.trim();
    });
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && newChatName.trim()) {
        phoneInput && phoneInput.focus();
      }
    });
  }

  if (phoneInput) {
    phoneInput.addEventListener('input', (e) => { newChatPhone = e.target.value; });
    phoneInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && submitBtn && !submitBtn.disabled) submitBtn.click();
    });
  }

  // Color swatch picker
  document.querySelectorAll('.fab-color-swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      newChatColor = swatch.dataset.color;
      // Live preview update (no full re-render)
      const preview = document.getElementById('fab-avatar-preview');
      if (preview) preview.style.background = newChatColor;
      document.querySelectorAll('.fab-color-swatch').forEach(s => s.classList.remove('active'));
      swatch.classList.add('active');
    });
  });

  if (submitBtn) {
    submitBtn.addEventListener('click', () => {
      const name = (nameInput ? nameInput.value : newChatName).trim();
      if (!name) return;
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"></path></svg> Starting...';

      const id = `chat_${Date.now()}`;
      // Generate a colorful text-avatar SVG using the selected color
      const avatarSvg = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" rx="50" fill="${encodeURIComponent(newChatColor)}"/><text x="50" y="64" font-family="Arial,sans-serif" font-size="38" font-weight="700" fill="white" text-anchor="middle">${name.trim().split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}</text></svg>`;

      AppState.state.chats.unshift({
        id,
        name,
        phone: newChatPhone.trim() || null,
        avatar: avatarSvg,
        time: 'Just now',
        unreadCount: 1,
        lastMessage: `Hey! I'm using Omni private spaces now. Let's chat. 👋`,
        messages: [
          { id: 1, sender: 'incoming', text: `Hey! I'm using Omni private spaces now. Let's chat. 👋`, time: 'Just now' }
        ]
      });

      fabModalMode = 'none';
      newChatName = '';
      newChatPhone = '';
      AppState.setActiveChat(id);
    });
  }

  // ── CREATE GROUP events ──────────────────────────────────────
  const groupNameInput  = document.getElementById('group-name-input');
  const groupSubmitBtn  = document.getElementById('fab-create-group-submit');

  if (groupNameInput) {
    setTimeout(() => groupNameInput.focus(), 180);
    groupNameInput.addEventListener('input', (e) => {
      groupChatName = e.target.value;
      // Update group avatar preview
      const preview = document.getElementById('fab-group-preview');
      if (preview) {
        const initials = groupChatName.trim()
          ? groupChatName.trim().split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
          : groupChatIcon;
        preview.querySelector('span').textContent = initials;
      }
      if (groupSubmitBtn) groupSubmitBtn.disabled = !groupChatName.trim();
    });
    groupNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && groupSubmitBtn && !groupSubmitBtn.disabled) groupSubmitBtn.click();
    });
  }

  // Group icon picker
  document.querySelectorAll('.group-icon-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      groupChatIcon = btn.dataset.icon;
      document.querySelectorAll('.group-icon-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      // If no custom name typed yet, show the icon in avatar preview
      const preview = document.getElementById('fab-group-preview');
      if (preview && !groupChatName.trim()) {
        preview.querySelector('span').textContent = groupChatIcon;
      }
    });
  });

  // Member selection toggle
  document.querySelectorAll('.fab-member-item').forEach(item => {
    item.addEventListener('click', () => {
      const mid = item.dataset.memberId;
      if (groupChatMembers.has(mid)) {
        groupChatMembers.delete(mid);
        item.classList.remove('selected');
        const cb = item.querySelector('.fab-member-checkbox');
        if (cb) { cb.classList.remove('checked'); cb.innerHTML = ''; }
      } else {
        groupChatMembers.add(mid);
        item.classList.add('selected');
        const cb = item.querySelector('.fab-member-checkbox');
        if (cb) {
          cb.classList.add('checked');
          cb.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
        }
      }
      // Update the "X selected" label inline
      const badge = document.querySelector('.fab-member-count-badge');
      const label = document.querySelector('.fab-modal-label');
      if (groupChatMembers.size > 0) {
        if (badge) {
          badge.textContent = `${groupChatMembers.size} selected`;
        } else if (label) {
          const b = document.createElement('span');
          b.className = 'fab-member-count-badge';
          b.textContent = `${groupChatMembers.size} selected`;
          label.appendChild(b);
        }
      } else if (badge) {
        badge.remove();
      }
    });
  });

  if (groupSubmitBtn) {
    groupSubmitBtn.addEventListener('click', () => {
      const name = (groupNameInput ? groupNameInput.value : groupChatName).trim();
      if (!name) return;
      groupSubmitBtn.disabled = true;
      groupSubmitBtn.innerHTML = '⏳ Creating...';

      const id = `group_${Date.now()}`;
      const memberNames = [...groupChatMembers]
        .map(mid => state.chats.find(c => c.id === mid)?.name?.split(' ')[0] || '')
        .filter(Boolean);

      const welcomeText = memberNames.length > 0
        ? `Welcome to "${name}"! ${memberNames.join(', ')} and you are now in this private group. 🎉`
        : `Welcome to "${name}"! This is your private group chat. 🎉`;

      // Group avatar — gradient circle with icon + initials
      const initials = name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
      const groupAvatarSvg = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#7C3AED"/><stop offset="100%" stop-color="#A78BFA"/></linearGradient></defs><rect width="100" height="100" rx="50" fill="url(#g)"/><text x="50" y="64" font-family="Arial,sans-serif" font-size="34" font-weight="700" fill="white" text-anchor="middle">${initials}</text></svg>`)}`;

      AppState.state.chats.unshift({
        id,
        name: `${groupChatIcon} ${name}`,
        isGroup: true,
        members: [...groupChatMembers],
        avatar: groupAvatarSvg,
        time: 'Just now',
        unreadCount: 1,
        lastMessage: welcomeText,
        messages: [
          { id: 1, sender: 'incoming', text: welcomeText, time: 'Just now' }
        ]
      });
      
      AppState._saveLocalGroups();

      fabModalMode = 'none';
      groupChatName = '';
      groupChatIcon = '💬';
      groupChatMembers = new Set();
      AppState.setActiveChat(id);
    });
  }

  // ── CREATE SPACE / EDIT SPACE events ──────────────────────────────────────
  const spaceNameInput = document.getElementById('space-name-input');
  const spaceTaglineInput = document.getElementById('space-tagline-input');
  const spaceSubmitBtn = document.getElementById('fab-create-space-submit');
  const spaceEditSubmitBtn = document.getElementById('fab-edit-space-submit');

  const updateSpaceVars = (e, field) => {
    if (fabModalMode === 'edit-space') {
      if (field === 'name') editSpaceName = e.target.value;
      if (field === 'tagline') editSpaceTagline = e.target.value;
    } else {
      if (field === 'name') newSpaceName = e.target.value;
      if (field === 'tagline') newSpaceTagline = e.target.value;
    }
    const val = fabModalMode === 'edit-space' ? editSpaceName : newSpaceName;
    if (spaceSubmitBtn) spaceSubmitBtn.disabled = !val.trim();
    if (spaceEditSubmitBtn) spaceEditSubmitBtn.disabled = !val.trim();
  };

  // Create Stage Binding
  if (fabModalMode === 'create-stage') {
    const titleInput = document.getElementById('create-stage-title');
    const submitBtn = document.getElementById('submit-create-stage');

    if (titleInput) {
      setTimeout(() => titleInput.focus(), 180);
      titleInput.addEventListener('input', (e) => {
        window.newStageTitle = e.target.value;
      });
      titleInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && submitBtn) submitBtn.click();
      });
    }

    if (submitBtn) {
      submitBtn.addEventListener('click', () => {
        const title = (window.newStageTitle || '').trim() || 'Live Audio Stage';
        const newHuddleId = 'huddle_' + Date.now();
        
        state.liveHuddles.push({
          id: newHuddleId,
          title: title,
          type: 'audio',
          host: state.user.publicProfile,
          speakers: [{...state.user.publicProfile, isSpeaking: false, isMuted: true, isYou: true}],
          listeners: [],
          chatPipeline: [{ sender: 'System', text: 'Welcome to the Live Audio Stage!', time: 'Now', system: true }],
          userStatus: 'speaker',
          isMuted: true
        });

        state.activeHuddleId = newHuddleId;
        closeModal();
        setTimeout(() => {
          AppState.notify();
        }, 300);
      });
    }
  }

  if (spaceNameInput) {
    setTimeout(() => spaceNameInput.focus(), 180);
    spaceNameInput.addEventListener('input', (e) => updateSpaceVars(e, 'name'));
    spaceNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        if (spaceSubmitBtn && !spaceSubmitBtn.disabled) spaceSubmitBtn.click();
        if (spaceEditSubmitBtn && !spaceEditSubmitBtn.disabled) spaceEditSubmitBtn.click();
      }
    });
  }

  if (spaceTaglineInput) {
    spaceTaglineInput.addEventListener('input', (e) => updateSpaceVars(e, 'tagline'));
    spaceTaglineInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        if (spaceSubmitBtn && !spaceSubmitBtn.disabled) spaceSubmitBtn.click();
        if (spaceEditSubmitBtn && !spaceEditSubmitBtn.disabled) spaceEditSubmitBtn.click();
      }
    });
  }

  if (spaceSubmitBtn) {
    spaceSubmitBtn.addEventListener('click', async () => {
      const name = newSpaceName.trim();
      const tagline = newSpaceTagline.trim() || 'A new community space.';
      if (!name) return;
      spaceSubmitBtn.disabled = true;
      spaceSubmitBtn.innerHTML = 'Creating...';
      
      const success = await AppState.createSpaceAction(name, tagline);
      
      if (success) {
        fabModalMode = 'none';
        newSpaceName = '';
        newSpaceTagline = '';
        // Note: AppState.notify() is already called inside createSpaceAction
      } else {
        spaceSubmitBtn.innerHTML = 'Create Space';
        spaceSubmitBtn.disabled = false;
        alert('Failed to create space. Please try again.');
      }
    });
  }

  if (spaceEditSubmitBtn) {
    spaceEditSubmitBtn.addEventListener('click', async () => {
      const name = editSpaceName.trim();
      const tagline = editSpaceTagline.trim() || 'A new community space.';
      if (!name) return;
      spaceEditSubmitBtn.disabled = true;
      spaceEditSubmitBtn.innerHTML = 'Saving...';
      
      const success = await AppState.updateSpaceAction(editSpaceId, name, tagline);
      
      if (success) {
        fabModalMode = 'none';
        editSpaceId = null;
        editSpaceName = '';
        editSpaceTagline = '';
        // Note: AppState.updateSpaceAction already calls notify() on success
      } else {
        spaceEditSubmitBtn.innerHTML = 'Save Changes';
        spaceEditSubmitBtn.disabled = false;
        alert('Failed to update space. Please try again.');
      }
    });
  }

  // New Space Post Events
  const spacePostTitleInput = document.getElementById('space-post-title-input');
  const spacePostContentInput = document.getElementById('space-post-content-input');
  const spacePostAttachBtn = document.getElementById('space-post-attach-btn');
  const spacePostImageInput = document.getElementById('space-post-image-input');
  const spacePostFilename = document.getElementById('space-post-image-filename');
  const spacePostSubmitBtn = document.getElementById('fab-create-post-submit');

  const updateSpacePostSubmitState = () => {
    if (spacePostSubmitBtn) {
      spacePostSubmitBtn.disabled = !newSpacePostTitle.trim() || !newSpacePostContent.trim();
    }
  };

  if (spacePostTitleInput) {
    spacePostTitleInput.addEventListener('input', (e) => {
      newSpacePostTitle = e.target.value;
      updateSpacePostSubmitState();
    });
  }

  if (spacePostContentInput) {
    spacePostContentInput.addEventListener('input', (e) => {
      newSpacePostContent = e.target.value;
      updateSpacePostSubmitState();
    });
  }

  if (spacePostAttachBtn && spacePostImageInput) {
    spacePostAttachBtn.addEventListener('click', () => {
      spacePostImageInput.click();
    });

    spacePostImageInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        newSpacePostImageBlob = file;
        if (spacePostFilename) spacePostFilename.textContent = file.name;
      }
    });
  }

  if (spacePostSubmitBtn) {
    spacePostSubmitBtn.addEventListener('click', async () => {
      const title = newSpacePostTitle.trim();
      const content = newSpacePostContent.trim();
      if (!title || !content || !newSpacePostSpaceId) return;
      
      spacePostSubmitBtn.disabled = true;
      spacePostSubmitBtn.innerHTML = 'Posting...';
      
      const success = await AppState.createSpacePostAction(newSpacePostSpaceId, title, content, newSpacePostImageBlob);
      
      if (success) {
        closeModal();
        newSpacePostTitle = '';
        newSpacePostContent = '';
        newSpacePostImageBlob = null;
      } else {
        spacePostSubmitBtn.innerHTML = 'Post Announcement';
        spacePostSubmitBtn.disabled = false;
        alert('Failed to post announcement. Please try again.');
      }
    });
  }

  // Add Member Events
  const addMemberInput = document.getElementById('add-member-input');
  const addMemberSubmitBtn = document.getElementById('fab-add-member-submit');

  if (addMemberInput) {
    setTimeout(() => addMemberInput.focus(), 180);
    addMemberInput.addEventListener('input', (e) => {
      if (addMemberSubmitBtn) {
        addMemberSubmitBtn.disabled = !e.target.value.trim();
      }
    });
    addMemberInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && addMemberSubmitBtn && !addMemberSubmitBtn.disabled) {
        addMemberSubmitBtn.click();
      }
    });
  }

  if (addMemberSubmitBtn) {
    addMemberSubmitBtn.addEventListener('click', () => {
      const newMember = addMemberInput.value.trim();
      if (!newMember) return;
      
      const chat = state.chats.find(c => c.id === state.activeChatId);
      if (chat && chat.isGroup) {
        if (!chat.members) chat.members = [];
        chat.members.push(newMember);
        
        chat.messages.push({
          id: Date.now(),
          sender: 'system',
          text: `You added ${newMember}`,
          time: 'Just now'
        });
        
        AppState._saveLocalGroups();
        
        closeModal(); // closes the modal and resets fabModalMode to 'none'
        // closeModal already calls setTimeout to reset vars, but we need to notify
        setTimeout(() => AppState.notify(), 300);
      }
    });
  }

  if (fabModalMode === 'bag-attachment') {
    const bagItems = document.querySelectorAll('.bag-item');
    bagItems.forEach(item => {
      item.addEventListener('click', (e) => {
        const bagId = e.currentTarget.dataset.bagId;
        const savedItem = state.myBag.saved.find(i => i.id == bagId);
        
        if (savedItem && state.activeChatId) {
          // Mock send the item as media
          AppState.sendMessage(state.activeChatId, `[Media: ${savedItem.name}]`);
          
          closeModal();
          setTimeout(() => {
            AppState.notify();
            setTimeout(() => {
              const body = document.getElementById('chat-messages-body');
              if (body) body.scrollTop = body.scrollHeight;
            }, 50);
          }, 300);
        }
      });
    });
  }
}

/* -------------------------------------------------------------
 * Status Event Binders
 * ------------------------------------------------------------- */
function bindStatusEvents(state) {

  // 1. Tap any status bubble
  const bubbles = document.querySelectorAll('.status-bubble-wrapper');
  bubbles.forEach(bubble => {
    bubble.addEventListener('click', () => {
      const sid = bubble.dataset.statusId;
      const entry = state.statuses.find(s => s.id === sid);

      if (!entry) return;

      if (entry.isMe) {
        // Own bubble — if no statuses, open composer; else open options sheet
        if (entry.items.length === 0) {
          statusTextInput = '';
          statusImageCaption = '';
          statusTextCaption = '';
          statusVoiceCaption = '';
          AppState.setStatusComposerMode('picker');
        } else {
          statusTextInput = '';
          statusImageCaption = '';
          statusTextCaption = '';
          statusVoiceCaption = '';
          AppState.setStatusComposerMode('own_options');
        }
      } else {
        // Contact bubble — open viewer
        statusViewerSlideIndex = 0;
        AppState.setActiveStatusViewer(sid);
        AppState.markStatusViewed(sid);
        startStatusTimer(state, sid);
      }
    });
  });

  // 1c. Own Status Sheet options click handlers
  const viewOwnBtn = document.getElementById('status-view-own-btn');
  if (viewOwnBtn) {
    viewOwnBtn.addEventListener('click', () => {
      AppState.setStatusComposerMode('idle');
      statusViewerSlideIndex = 0;
      AppState.setActiveStatusViewer('me');
      startStatusTimer(state, 'me');
    });
  }

  const addOwnBtn = document.getElementById('status-add-own-btn');
  if (addOwnBtn) {
    addOwnBtn.addEventListener('click', () => {
      statusTextInput = '';
      statusImageCaption = '';
      statusTextCaption = '';
      statusVoiceCaption = '';
      AppState.setStatusComposerMode('picker');
    });
  }

  // 2. Status viewer — close button
  const closeBtn = document.getElementById('status-close-btn');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      clearStatusTimer();
      AppState.setActiveStatusViewer(null);
    });
  }

  // 3. Status viewer — tap zones (prev / next)
  const tapPrev = document.getElementById('status-tap-prev');
  const tapNext = document.getElementById('status-tap-next');
  const viewerId = state.activeStatusViewerId;

  if (tapPrev && viewerId) {
    tapPrev.addEventListener('click', () => {
      const entry = state.statuses.find(s => s.id === viewerId);
      if (!entry) return;
      clearStatusTimer();
      if (statusViewerSlideIndex > 0) {
        statusViewerSlideIndex--;
        AppState.notify();
        startStatusTimer(state, viewerId);
      } else {
        // Close viewer at start
        AppState.setActiveStatusViewer(null);
      }
    });
  }

  if (tapNext && viewerId) {
    tapNext.addEventListener('click', () => {
      const entry = state.statuses.find(s => s.id === viewerId);
      if (!entry) return;
      clearStatusTimer();
      if (statusViewerSlideIndex < entry.items.length - 1) {
        statusViewerSlideIndex++;
        AppState.notify();
        startStatusTimer(state, viewerId);
      } else {
        // Finished all slides — close
        AppState.setActiveStatusViewer(null);
      }
    });
  }

  // Status viewer — like and reply
  const likeBtn = document.getElementById('status-like-btn');
  const likeIcon = document.getElementById('status-like-icon');
  const replyInput = document.getElementById('status-reply-input');
  const reshareBtn = document.querySelector('.status-reshare-btn');
  const feedbackToast = document.getElementById('status-feedback-toast');

  if (likeBtn && viewerId) {
    likeBtn.addEventListener('click', (e) => {
      e.stopPropagation(); // Prevent tapNext from firing
      
      const isLiked = likeIcon.getAttribute('fill') === '#EF4444';
      
      if (isLiked) {
        likeIcon.setAttribute('fill', 'none');
        likeIcon.setAttribute('stroke', 'white');
      } else {
        likeIcon.setAttribute('fill', '#EF4444');
        likeIcon.setAttribute('stroke', '#EF4444');
        
        // Add a nice pop animation
        likeBtn.style.transform = 'scale(1.2)';
        setTimeout(() => { likeBtn.style.transform = 'scale(1)'; }, 200);
        
        if (feedbackToast) {
          feedbackToast.textContent = 'Liked Status ❤️';
          feedbackToast.classList.add('show');
          setTimeout(() => {
            feedbackToast.classList.remove('show');
          }, 2000);
        }
      }
    });
  }

  if (replyInput) {
    replyInput.addEventListener('click', (e) => {
      e.stopPropagation(); // Prevent tapNext from firing
    });
    
    replyInput.addEventListener('keydown', (e) => {
      e.stopPropagation(); // Prevent tapNext/prev logic if any global keys were mapped
      if (e.key === 'Enter' && replyInput.value.trim() !== '') {
        const text = replyInput.value.trim();
        replyInput.value = '';
        replyInput.blur();
        
        if (feedbackToast) {
          feedbackToast.textContent = 'Reply Sent 🚀';
          feedbackToast.classList.add('show');
          setTimeout(() => {
            feedbackToast.classList.remove('show');
          }, 2000);
        }
      }
    });
  }

  if (reshareBtn && viewerId) {
    reshareBtn.addEventListener('click', (e) => {
      e.stopPropagation(); // Prevent tapNext from firing
      const entry = state.statuses.find(s => s.id === viewerId);
      if (!entry) return;
      const currentItem = entry.items[statusViewerSlideIndex];
      
      const myEntry = state.statuses.find(s => s.isMe);
      if (myEntry && currentItem) {
        // Clone the item and generate a new ID, set timestamp to now
        const now = new Date();
        const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const resharedItem = {
          ...currentItem,
          id: 'item_' + Date.now(),
          timestamp: timeString,
          viewed: false
        };
        myEntry.items.push(resharedItem);
        
        if (feedbackToast) {
          feedbackToast.textContent = `Reshared to My Status`;
          feedbackToast.classList.add('show');
          setTimeout(() => {
            feedbackToast.classList.remove('show');
          }, 2000);
        }
      }
    });
  }


  // 4. Status composer — close overlay
  const composerOverlay = document.getElementById('status-composer-overlay');
  const composerCloseBtn = document.getElementById('status-composer-close-btn');
  const cleanVoiceState = () => {
    if (statusVoiceRecorder && statusVoiceRecordingState === 'recording') {
      try {
        statusVoiceRecorder.stop();
      } catch(e) {}
    }
    statusVoiceRecordingState = 'idle';
    statusVoiceAudioUrl = '';
    statusVoiceAudioBlob = null;
    statusVoiceCaption = '';
    statusVoiceChunks = [];
    statusVoiceRecorder = null;
  };

  if (composerCloseBtn) {
    composerCloseBtn.addEventListener('click', () => {
      statusTextInput = '';
      statusImageCaption = '';
      statusTextCaption = '';
      cleanVoiceState();
      AppState.setStatusComposerMode('idle');
    });
  }
  if (composerOverlay) {
    composerOverlay.addEventListener('click', (e) => {
      if (e.target === composerOverlay) {
        statusTextInput = '';
        statusImageCaption = '';
        statusTextCaption = '';
        cleanVoiceState();
        AppState.setStatusComposerMode('idle');
      }
    });
  }

  // 5. Composer picker — Camera option (real file picker)
  const cameraBtn = document.getElementById('status-camera-btn');
  const statusImageInput = document.getElementById('status-image-input');
  
  const captureBtn = document.getElementById('status-capture-btn');
  const cameraVideo = document.getElementById('status-camera-video');
  const cameraShutterBtn = document.getElementById('status-camera-shutter-btn');
  const cameraCloseBtn = document.getElementById('status-camera-close-btn');

  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      statusSelectedFile = file;
      statusImagePreviewUrl = URL.createObjectURL(file);
      statusImageCaption = '';
      AppState.setStatusComposerMode('image_preview');
    }
  };

  if (cameraBtn && statusImageInput) {
    cameraBtn.addEventListener('click', () => statusImageInput.click());
    statusImageInput.addEventListener('change', handleImageSelect);
  }

  const stopCamera = () => {
    if (statusCameraStream) {
      statusCameraStream.getTracks().forEach(track => track.stop());
      statusCameraStream = null;
    }
  };

  if (captureBtn) {
    captureBtn.addEventListener('click', async () => {
      AppState.setStatusComposerMode('camera_capture');
      try {
        statusCameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        setTimeout(() => {
          const videoEl = document.getElementById('status-camera-video');
          if (videoEl) videoEl.srcObject = statusCameraStream;
        }, 100);
      } catch (err) {
        console.error("Camera access failed:", err);
        alert("Camera permission denied or unavailable.");
        AppState.setStatusComposerMode('picker');
      }
    });
  }

  if (cameraShutterBtn && cameraVideo) {
    cameraShutterBtn.addEventListener('click', () => {
      const canvas = document.createElement('canvas');
      canvas.width = cameraVideo.videoWidth || 640;
      canvas.height = cameraVideo.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(cameraVideo, 0, 0, canvas.width, canvas.height);
      
      canvas.toBlob(blob => {
        if (!blob) return;
        stopCamera();
        statusSelectedFile = new File([blob], "capture.jpg", { type: "image/jpeg" });
        statusImagePreviewUrl = URL.createObjectURL(statusSelectedFile);
        statusImageCaption = '';
        AppState.setStatusComposerMode('image_preview');
      }, 'image/jpeg', 0.8);
    });
  }

  if (cameraCloseBtn) {
    cameraCloseBtn.addEventListener('click', () => {
      stopCamera();
      AppState.setStatusComposerMode('picker');
    });
  }

  // 5b. Image preview composer actions
  const imageCaptionField = document.getElementById('status-image-caption-field');
  if (imageCaptionField) {
    // Update caption live as user types — also update the preview text overlay
    const updateCaption = (val) => {
      statusImageCaption = val;
      // Live update the caption preview text overlay if it exists
      let previewText = document.querySelector('.status-image-caption-preview-text');
      const overlay = document.querySelector('.status-image-caption-overlay');
      if (overlay) {
        if (val) {
          if (!previewText) {
            previewText = document.createElement('div');
            previewText.className = 'status-image-caption-preview-text';
            overlay.appendChild(previewText);
          }
          previewText.textContent = val;
        } else if (previewText) {
          previewText.remove();
        }
      }
    };
    imageCaptionField.addEventListener('input', (e) => updateCaption(e.target.value));
    imageCaptionField.addEventListener('change', (e) => updateCaption(e.target.value));
    // Focus after a short delay to avoid layout issues
    setTimeout(() => imageCaptionField.focus(), 120);
  }

  const imageBackBtn = document.getElementById('status-image-back-btn');
  if (imageBackBtn) {
    imageBackBtn.addEventListener('click', () => {
      statusSelectedFile = null;
      statusImagePreviewUrl = '';
      statusImageCaption = '';
      AppState.setStatusComposerMode('picker');
    });
  }

  const postImageBtn = document.getElementById('status-post-image-btn');
  const expirationSelect = document.getElementById('status-expiration-select');
  if (expirationSelect) {
    expirationSelect.addEventListener('change', (e) => {
      AppState.setStatusExpirationHours(parseInt(e.target.value));
    });
  }
  if (postImageBtn) {
    postImageBtn.addEventListener('click', async () => {
      if (statusSelectedFile) {
        postImageBtn.disabled = true;
        postImageBtn.innerHTML = '⏳ Posting...';
        // Read the latest caption value directly from the input field
        const captionInput = document.getElementById('status-image-caption-field');
        const finalCaption = captionInput ? captionInput.value.trim() : statusImageCaption;
        await AppState.addStatus({ type: 'image', file: statusSelectedFile, caption: finalCaption });
        statusSelectedFile = null;
        statusImagePreviewUrl = '';
        statusImageCaption = '';
      }
    });
  }

  // 6. Composer picker — Text option
  const textBtn = document.getElementById('status-text-btn');
  if (textBtn) {
    textBtn.addEventListener('click', () => {
      statusTextInput = '';
      statusTextCaption = '';
      AppState.setStatusComposerMode('text');
    });
  }

  // 7. Text composer — background picker swatches
  const swatches = document.querySelectorAll('.status-bg-swatch');
  swatches.forEach(swatch => {
    swatch.addEventListener('click', () => {
      statusTextBg = swatch.dataset.bg;
      // Live update preview without full re-render
      const preview = document.getElementById('status-text-preview');
      if (preview) preview.style.background = statusTextBg;
      // Update active state on swatches
      swatches.forEach(s => s.classList.remove('active'));
      swatch.classList.add('active');
    });
  });

  // 8. Text composer — live preview as user types
  const textField = document.getElementById('status-text-field');
  if (textField) {
    const syncTextState = () => {
      statusTextInput = textField.value;
      const preview = document.getElementById('status-preview-text');
      const postBtn = document.getElementById('status-post-text-btn');
      if (preview) preview.textContent = statusTextInput || 'Type something...';
      if (postBtn) postBtn.disabled = !statusTextInput.trim();
    };
    textField.addEventListener('input', syncTextState);
    textField.addEventListener('keyup', syncTextState);   // catch IME/paste events too
    textField.addEventListener('change', syncTextState);
    setTimeout(() => textField.focus(), 80);
  }

  // Allow clicking the live preview to focus the text input
  const previewCard = document.getElementById('status-text-preview');
  if (previewCard) {
    previewCard.addEventListener('click', () => {
      const field = document.getElementById('status-text-field');
      if (field) field.focus();
    });
  }

  // 9. Text composer — back to picker
  const textBackBtn = document.getElementById('status-text-back-btn');
  if (textBackBtn) {
    textBackBtn.addEventListener('click', () => {
      statusTextInput = '';
      statusTextCaption = '';
      AppState.setStatusComposerMode('picker');
    });
  }

  // 10. Text composer — post!
  const postTextBtn = document.getElementById('status-post-text-btn');
  if (postTextBtn) {
    postTextBtn.addEventListener('click', () => {
      // Read directly from DOM to get the most up-to-date value
      const textEl = document.getElementById('status-text-field');
      const txt = (textEl ? textEl.value : statusTextInput).trim();
      if (!txt) {
        // Re-focus the text field if somehow empty
        if (textEl) textEl.focus();
        return;
      }
      // Disable to prevent double-posting
      postTextBtn.disabled = true;
      postTextBtn.textContent = 'Posting...';
      AppState.addStatus({ type: 'text', bg: statusTextBg, text: txt });
      statusTextInput = '';
      statusTextCaption = '';
    });
  }

  // 11. Voice composer — Record and post actions
  const voiceBtn = document.getElementById('status-voice-btn');
  if (voiceBtn) {
    voiceBtn.addEventListener('click', () => {
      statusVoiceRecordingState = 'idle';
      statusVoiceAudioUrl = '';
      statusVoiceAudioBlob = null;
      statusVoiceCaption = '';
      statusVoiceChunks = [];
      AppState.setStatusComposerMode('voice');
    });
  }

  const voiceStartBtn = document.getElementById('status-voice-record-start-btn');
  if (voiceStartBtn) {
    voiceStartBtn.addEventListener('click', async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          alert('Microphone access is not supported in this browser or requires a secure context (HTTPS/localhost).');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        statusVoiceChunks = [];
        statusVoiceRecorder = new MediaRecorder(stream);
        
        statusVoiceRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            statusVoiceChunks.push(e.data);
          }
        };

        statusVoiceRecorder.onstop = () => {
          try {
            if (statusVoiceRecorder.stream) {
              statusVoiceRecorder.stream.getTracks().forEach(track => track.stop());
            }
          } catch (e) {}
          
          if (statusVoiceChunks.length > 0) {
            const mimeType = statusVoiceChunks[0].type || statusVoiceRecorder.mimeType || 'audio/webm';
            statusVoiceAudioBlob = new Blob(statusVoiceChunks, { type: mimeType });
            statusVoiceAudioUrl = URL.createObjectURL(statusVoiceAudioBlob);
            statusVoiceRecordingState = 'finished';
          } else {
            alert('Recording was too short or empty. Please try again.');
            statusVoiceRecordingState = 'idle';
          }
          AppState.notify();
        };

        statusVoiceRecorder.start();
        statusVoiceRecordingState = 'recording';
        AppState.notify();
      } catch (err) {
        console.error('Failed to start voice recording:', err);
        alert('Could not access microphone. Please check permissions.');
      }
    });
  }

  const voiceStopBtn = document.getElementById('status-voice-record-stop-btn');
  if (voiceStopBtn) {
    voiceStopBtn.addEventListener('click', () => {
      if (statusVoiceRecorder && statusVoiceRecordingState === 'recording') {
        try {
          statusVoiceRecorder.stop();
        } catch(e) {}
      }
    });
  }

  const voiceRetakeBtn = document.getElementById('status-voice-retake-btn');
  if (voiceRetakeBtn) {
    voiceRetakeBtn.addEventListener('click', () => {
      statusVoiceRecordingState = 'idle';
      statusVoiceAudioUrl = '';
      statusVoiceAudioBlob = null;
      statusVoiceChunks = [];
      statusVoiceRecorder = null;
      AppState.notify();
    });
  }

  const voiceCaptionField = document.getElementById('status-voice-caption-field');
  if (voiceCaptionField) {
    voiceCaptionField.addEventListener('input', (e) => {
      statusVoiceCaption = e.target.value;
    });
  }

  const voiceBackBtn = document.getElementById('status-voice-back-btn');
  if (voiceBackBtn) {
    voiceBackBtn.addEventListener('click', () => {
      if (statusVoiceRecorder && statusVoiceRecordingState === 'recording') {
        try {
          statusVoiceRecorder.stop();
        } catch(e) {}
      }
      statusVoiceRecordingState = 'idle';
      statusVoiceAudioUrl = '';
      statusVoiceAudioBlob = null;
      statusVoiceCaption = '';
      statusVoiceChunks = [];
      statusVoiceRecorder = null;
      AppState.setStatusComposerMode('picker');
    });
  }

  const postVoiceBtn = document.getElementById('status-post-voice-btn');
  if (postVoiceBtn) {
    postVoiceBtn.addEventListener('click', async () => {
      if (statusVoiceAudioBlob) {
        postVoiceBtn.disabled = true;
        postVoiceBtn.textContent = 'Posting...';
        await AppState.addStatus({
          type: 'voice',
          file: statusVoiceAudioBlob,
          caption: statusVoiceCaption.trim()
        });
        statusVoiceRecordingState = 'idle';
        statusVoiceAudioUrl = '';
        statusVoiceAudioBlob = null;
        statusVoiceCaption = '';
        statusVoiceChunks = [];
        statusVoiceRecorder = null;
      }
    });
  }

  // 12. Voice Status playback control
  const voicePlayBtn = document.getElementById('status-viewer-voice-play-btn');
  if (voicePlayBtn) {
    voicePlayBtn.addEventListener('click', () => {
      const audio = document.getElementById('status-viewer-audio-player');
      const playIcon = document.getElementById('status-voice-play-icon');
      const pauseIcon = document.getElementById('status-voice-pause-icon');
      const visualizer = document.querySelector('.status-voice-waveform-visualizer');
      if (audio) {
        if (audio.paused) {
          clearStatusTimer();
          audio.play().then(() => {
            if (playIcon) playIcon.classList.add('hidden');
            if (pauseIcon) pauseIcon.classList.remove('hidden');
            if (visualizer) visualizer.classList.add('animating');
          }).catch(err => {
            console.error('Audio play failed:', err);
          });
        } else {
          audio.pause();
          if (playIcon) playIcon.classList.remove('hidden');
          if (pauseIcon) pauseIcon.classList.add('hidden');
          if (visualizer) visualizer.classList.remove('animating');
          
          statusViewerTimer = setTimeout(() => {
            advanceStatusViewer(state, state.activeStatusViewerId);
          }, 5000);
        }
      }
    });
  }
}

/* Helper: start the auto-advance timer or audio play for viewer */
function startStatusTimer(state, statusId) {
  clearStatusTimer();
  
  const entry = state.statuses.find(s => s.id === statusId);
  if (!entry) return;
  const idx = Math.min(statusViewerSlideIndex, entry.items.length - 1);
  const item = entry.items[idx];

  if (item && item.type === 'voice') {
    // For voice, auto-play the audio and pause auto-advance timeout
    setTimeout(() => {
      const audio = document.getElementById('status-viewer-audio-player');
      const playIcon = document.getElementById('status-voice-play-icon');
      const pauseIcon = document.getElementById('status-voice-pause-icon');
      const visualizer = document.querySelector('.status-voice-waveform-visualizer');
      
      if (audio) {
        audio.play().then(() => {
          if (playIcon) playIcon.classList.add('hidden');
          if (pauseIcon) pauseIcon.classList.remove('hidden');
          if (visualizer) visualizer.classList.add('animating');
        }).catch(err => {
          console.warn('Auto-play blocked or audio load failed:', err);
          // Set a fallback 5s timer if blocked
          statusViewerTimer = setTimeout(() => {
            advanceStatusViewer(state, statusId);
          }, 5000);
        });

        audio.onended = () => {
          advanceStatusViewer(state, statusId);
        };
      }
    }, 100);
  } else {
    // Normal 5s timer for non-voice statuses
    statusViewerTimer = setTimeout(() => {
      advanceStatusViewer(state, statusId);
    }, 5000);
  }
}

function advanceStatusViewer(state, statusId) {
  const entry = state.statuses.find(s => s.id === statusId);
  if (!entry) return;
  if (statusViewerSlideIndex < entry.items.length - 1) {
    statusViewerSlideIndex++;
    AppState.markStatusViewed(statusId);
    AppState.notify();
    startStatusTimer(state, statusId);
  } else {
    AppState.setActiveStatusViewer(null);
  }
}

/* Helper: cancel running timer and stop any playing audio */
function clearStatusTimer() {
  if (statusViewerTimer) {
    clearTimeout(statusViewerTimer);
    statusViewerTimer = null;
  }
  stopStatusAudio();
}

/* Helper: stop status audio playback */
function stopStatusAudio() {
  const audio = document.getElementById('status-viewer-audio-player');
  if (audio) {
    try {
      audio.pause();
      audio.src = '';
    } catch(e) {}
  }
}



// Community Spaces Events
function bindSpacesEvents(state) {
  // 0. Create space button
  const createSpaceBtn = document.getElementById('create-space-btn');
  if (createSpaceBtn) {
    createSpaceBtn.addEventListener('click', () => {
      fabModalMode = 'create-space';
      newSpaceName = '';
      newSpaceTagline = '';
      AppState.notify();
    });
  }

  // 0.5 Live Audio Stages Events
  const btnCreateStage = document.getElementById('btn-create-stage');
  if (btnCreateStage) {
    btnCreateStage.addEventListener('click', () => {
      fabModalMode = 'create-stage';
      window.newStageTitle = '';
      AppState.notify();
    });
  }

  const liveStageCards = document.querySelectorAll('.live-stage-card');
  liveStageCards.forEach(card => {
    card.addEventListener('click', (e) => {
      const huddleId = e.currentTarget.dataset.huddleId;
      AppState.joinHuddle(huddleId);
    });
  });

  const huddleLeaveBtn = document.getElementById('huddle-leave-btn');
  const huddleLeaveDockBtn = document.getElementById('huddle-leave-dock-btn');
  const handleLeave = () => AppState.leaveHuddle();
  if (huddleLeaveBtn) huddleLeaveBtn.addEventListener('click', handleLeave);
  if (huddleLeaveDockBtn) huddleLeaveDockBtn.addEventListener('click', handleLeave);

  const huddleRequestSpeakBtn = document.getElementById('huddle-request-speak-btn');
  if (huddleRequestSpeakBtn) {
    huddleRequestSpeakBtn.addEventListener('click', () => {
      AppState.requestToSpeak();
    });
  }

  const huddleToggleMuteBtn = document.getElementById('huddle-toggle-mute-btn');
  if (huddleToggleMuteBtn) {
    huddleToggleMuteBtn.addEventListener('click', () => {
      AppState.toggleHuddleMute();
    });
  }

  const huddleChatInput = document.getElementById('huddle-chat-input');
  const huddleChatSendBtn = document.getElementById('huddle-chat-send-btn');
  const handleSendChat = () => {
    if (huddleChatInput && huddleChatInput.value.trim()) {
      AppState.sendHuddleChat(huddleChatInput.value.trim());
      huddleChatInput.value = '';
      // Scroll to bottom after sending
      setTimeout(() => {
        const msgs = document.getElementById('huddle-chat-messages');
        if (msgs) msgs.scrollTop = msgs.scrollHeight;
      }, 50);
    }
  };
  if (huddleChatSendBtn) huddleChatSendBtn.addEventListener('click', handleSendChat);
  if (huddleChatInput) {
    huddleChatInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') handleSendChat();
    });
  }

  // A. Categories circles triggers detailed communities hubs
  // Click to view a space detail
  const categoryItems = document.querySelectorAll('.category-circle-item');
  categoryItems.forEach(item => {
    item.addEventListener('click', (e) => {
      activeSpaceDetailId = e.currentTarget.dataset.spaceId;
      AppState.notify();
    });
  });
  
  // B. Space Detail Header Actions (Back, Action Sheet)
  const backBtn = document.getElementById('space-back-btn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      activeSpaceDetailId = null;
      AppState.notify();
    });
  }

  const spaceAdminMenuBtn = document.getElementById('space-admin-menu-btn');
  const spaceAdminSheet = document.getElementById('space-admin-sheet');
  const spaceAdminOverlay = document.getElementById('space-admin-overlay');

  const closeSpaceAdminSheet = () => {
    if (spaceAdminSheet && spaceAdminOverlay) {
      spaceAdminSheet.style.transform = 'translateY(100%)';
      setTimeout(() => {
        spaceAdminOverlay.style.display = 'none';
      }, 300);
    }
  };

  if (spaceAdminMenuBtn) {
    spaceAdminMenuBtn.addEventListener('click', () => {
      if (spaceAdminSheet && spaceAdminOverlay) {
        spaceAdminOverlay.style.display = 'block';
        void spaceAdminOverlay.offsetWidth;
        spaceAdminSheet.style.transform = 'translateY(0)';
      }
    });
  }

  if (spaceAdminOverlay) {
    spaceAdminOverlay.addEventListener('click', closeSpaceAdminSheet);
  }

  const sheetCancelBtn = document.getElementById('sheet-space-cancel-btn');
  if (sheetCancelBtn) {
    sheetCancelBtn.addEventListener('click', closeSpaceAdminSheet);
  }

  const sheetEditSpaceBtn = document.getElementById('sheet-edit-space-btn');
  if (sheetEditSpaceBtn) {
    sheetEditSpaceBtn.addEventListener('click', (e) => {
      closeSpaceAdminSheet();
      const spaceId = e.currentTarget.dataset.spaceId;
      const space = state.spaces.find(s => s.id === spaceId);
      if (space) {
        fabModalMode = 'edit-space';
        editSpaceId = spaceId;
        editSpaceName = space.name;
        editSpaceTagline = space.tagline;
        AppState.notify();
      }
    });
  }

  const sheetDeleteSpaceBtn = document.getElementById('sheet-delete-space-btn');
  if (sheetDeleteSpaceBtn) {
    sheetDeleteSpaceBtn.addEventListener('click', async (e) => {
      closeSpaceAdminSheet();
      const spaceId = e.currentTarget.dataset.spaceId;
      const confirmed = confirm('Are you sure you want to delete this space?');
      if (confirmed) {
        const success = await AppState.deleteSpaceAction(spaceId);
        if (success) {
          activeSpaceDetailId = null;
        } else {
          alert('Failed to delete space. Please try again.');
        }
      }
    });
  }

  const sheetManageMembersBtn = document.getElementById('sheet-manage-members-btn');
  if (sheetManageMembersBtn) {
    sheetManageMembersBtn.addEventListener('click', (e) => {
      closeSpaceAdminSheet();
      fabModalMode = 'manage-members';
      AppState.notify();
    });
  }
  
  // C. Live Search typing filter
  const searchBar = document.getElementById('spaces-search-field');
  if (searchBar) {
    searchBar.addEventListener('input', (e) => {
      spacesSearchQuery = e.target.value;
      
      // Trigger a direct lightweight DOM update for instant responsiveness
      const container = document.querySelector('.spaces-categories-slider');
      if (container) {
        const filtered = state.spaces.filter(s => 
          s.name.toLowerCase().includes(spacesSearchQuery.toLowerCase())
        );
        container.innerHTML = filtered.map(space => `
          <div class="category-circle-item" data-space-id="${space.id}">
            <div class="circle-icon-wrapper" style="background: ${space.bannerColor || '#1E40AF'}; display:flex; justify-content:center; align-items:center; border:none; box-shadow: 0 4px 10px rgba(0,0,0,0.1);">
              <span style="color: white; font-weight: 800; font-size: 1.5rem; font-family: var(--font-brand);">${space.name.charAt(0).toUpperCase()}</span>
            </div>
            <span class="circle-label">${space.name}</span>
          </div>
        `).join('');
        
        // Rebind clicks on filtered items
        const newCategories = container.querySelectorAll('.category-circle-item');
        newCategories.forEach(cat => {
          cat.addEventListener('click', (e) => {
            activeSpaceDetailId = e.currentTarget.dataset.spaceId;
            AppState.notify();
          });
        });
      }

      const groupsContainer = document.querySelector('.groups-list');
      if (groupsContainer) {
        const filteredGroups = state.chats.filter(c => 
          c.isGroup && c.name.toLowerCase().includes(spacesSearchQuery.toLowerCase())
        );
        groupsContainer.innerHTML = filteredGroups.length === 0 ? `
          <div style="padding: 20px; text-align: center; color: var(--text-muted); font-size: 0.9rem;">
            No groups joined yet.
          </div>
        ` : filteredGroups.map(chat => `
          <div class="chat-item" data-id="${chat.id}">
            <div class="avatar-wrapper">
              <img src="${chat.avatar}" alt="${chat.name}" class="user-avatar">
            </div>
            <div class="chat-info">
              <div class="chat-row">
                <span class="chat-name">${chat.name}</span>
                <span class="chat-time">${chat.time}</span>
              </div>
              <span class="chat-preview">${chat.lastMessage || 'Open private discussion'}</span>
            </div>
          </div>
        `).join('');
        
        // Rebind clicks
        const newGroups = groupsContainer.querySelectorAll('.chat-item');
        newGroups.forEach(chatNode => {
          chatNode.addEventListener('click', () => {
            AppState.setActiveChat(chatNode.dataset.id);
          });
        });
      }
    });
  }

  // D. My Groups list click
  const chatItems = document.querySelectorAll('.chat-item');
  chatItems.forEach(item => {
    let pressTimer;
    
    const handleLongPress = async () => {
      item.dataset.longPressed = 'true';
      const id = item.dataset.id;
      const confirmed = confirm('Are you sure you want to delete this group?');
      if (confirmed) {
        const success = await AppState.deleteChatAction(id);
        if (!success) alert('Failed to delete group.');
      }
    };

    item.addEventListener('touchstart', () => {
      pressTimer = setTimeout(handleLongPress, 600);
    });
    item.addEventListener('touchend', () => clearTimeout(pressTimer));
    item.addEventListener('touchmove', () => clearTimeout(pressTimer));

    item.addEventListener('mousedown', () => {
      pressTimer = setTimeout(handleLongPress, 600);
    });
    item.addEventListener('mouseup', () => clearTimeout(pressTimer));
    item.addEventListener('mouseleave', () => clearTimeout(pressTimer));

    item.addEventListener('click', (e) => {
      if (item.dataset.longPressed === 'true') {
        item.dataset.longPressed = 'false';
        return;
      }
      const id = e.currentTarget.dataset.id;
      AppState.setActiveTab('chats');
      AppState.setActiveChat(id);
    });
  });

  // Membership Actions
  const requestJoinBtn = document.getElementById('space-request-join-btn');
  if (requestJoinBtn) {
    requestJoinBtn.addEventListener('click', async (e) => {
      const spaceId = e.currentTarget.dataset.spaceId;
      await AppState.requestJoinSpaceAction(spaceId);
    });
  }

  const approveMemberBtns = document.querySelectorAll('.space-member-approve-btn');
  approveMemberBtns.forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const spaceId = e.currentTarget.dataset.spaceId;
      const userId = e.currentTarget.dataset.userId;
      await AppState.approveSpaceMemberAction(spaceId, userId);
    });
  });

  const removeMemberBtns = document.querySelectorAll('.space-member-remove-btn');
  removeMemberBtns.forEach(btn => {
    btn.addEventListener('click', async (e) => {
      if(confirm('Are you sure you want to remove this member?')) {
        const spaceId = e.currentTarget.dataset.spaceId;
        const userId = e.currentTarget.dataset.userId;
        await AppState.removeSpaceMemberAction(spaceId, userId);
      }
    });
  });

  // E. Post to Forum Button
  const postForumBtn = document.getElementById('btn-post-forum');
  if (postForumBtn) {
    postForumBtn.addEventListener('click', (e) => {
      const spaceId = e.currentTarget.dataset.spaceId;
      newSpacePostSpaceId = spaceId;
      newSpacePostTitle = '';
      newSpacePostContent = '';
      newSpacePostImageBlob = null;
      fabModalMode = 'new-space-post';
      AppState.notify();
    });
  }

  // F. Join Space Chat
  const joinChatBtn = document.getElementById('space-join-chat-btn');
  if (joinChatBtn) {
    joinChatBtn.addEventListener('click', (e) => {
      const spaceId = e.currentTarget.dataset.spaceId;
      AppState.joinSpaceChat(spaceId);
    });
  }

  // G. Space Post Actions (Delete Post, View Comments)
  const deletePostBtns = document.querySelectorAll('.delete-space-post-btn');
  deletePostBtns.forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const postId = e.currentTarget.dataset.postId;
      if (confirm('Delete this post?')) {
        await AppState.deleteSpacePostAction(activeSpaceDetailId, postId);
      }
    });
  });

  const spacePostClickables = document.querySelectorAll('.space-post-clickable');
  spacePostClickables.forEach(el => {
    el.addEventListener('click', (e) => {
      const postId = e.currentTarget.dataset.postId;
      AppState.openSpacePostPreview(activeSpaceDetailId, postId);
    });
  });

  const spaceLikeBtns = document.querySelectorAll('.space-like-btn');
  spaceLikeBtns.forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const postId = e.currentTarget.dataset.postId;
      const spaceId = e.currentTarget.dataset.spaceId;
      AppState.likeSpacePostAction(spaceId, postId);
    });
  });

  const spaceCommentBtns = document.querySelectorAll('.space-comment-btn, .space-preview-comment-btn');
  spaceCommentBtns.forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const postId = e.currentTarget.dataset.postId;
      activeSpacePostDetailId = postId;
      spacePostCommentText = '';
      if (e.currentTarget.classList.contains('space-preview-comment-btn')) {
        AppState.closeSpacePostPreview();
      } else {
        AppState.notify();
      }
    });
  });

  const closeSpacePreviewBtn = document.getElementById('close-space-post-preview-btn');
  if (closeSpacePreviewBtn) {
    closeSpacePreviewBtn.addEventListener('click', () => {
      AppState.closeSpacePostPreview();
    });
  }

  // H. Space Post Comments Bottom Sheet
  const closeSpaceCommentsBtn = document.getElementById('close-space-comments-sheet-btn');
  const spaceCommentsMask = document.getElementById('space-comments-overlay-mask');
  
  const closeSpaceComments = (e) => {
    if (e && e.target && e.target.id !== 'space-comments-overlay-mask' && e.currentTarget.id !== 'close-space-comments-sheet-btn') return;
    activeSpacePostDetailId = null;
    spacePostCommentText = '';
    AppState.notify();
  };

  if (closeSpaceCommentsBtn) closeSpaceCommentsBtn.addEventListener('click', closeSpaceComments);
  if (spaceCommentsMask) spaceCommentsMask.addEventListener('click', closeSpaceComments);

  const spaceCommentInput = document.getElementById('space-comment-input-field');
  const spaceCommentSendBtn = document.getElementById('submit-space-comment-btn');

  if (spaceCommentSendBtn && spaceCommentInput) {
    const submitSpaceComment = async () => {
      const text = spaceCommentInput.value.trim();
      if (!text) return;
      await AppState.addSpacePostCommentAction(activeSpaceDetailId, activeSpacePostDetailId, text);
      spaceCommentInput.value = '';
    };

    spaceCommentSendBtn.addEventListener('click', submitSpaceComment);
    spaceCommentInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') submitSpaceComment();
    });
  }

  const deleteCommentBtns = document.querySelectorAll('.delete-comment-btn');
  deleteCommentBtns.forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const commentId = e.currentTarget.dataset.commentId;
      if (confirm('Delete this comment?')) {
        await AppState.deleteSpacePostCommentAction(activeSpaceDetailId, activeSpacePostDetailId, commentId);
      }
    });
  });
}

// Discover Public Feed Events
function bindDiscoverEvents(state) {
  // User Search Logic
  const searchField = document.getElementById('discover-user-search-field');
  if (searchField) {
    searchField.addEventListener('input', (e) => {
      discoverUserSearchQuery = e.target.value;
      AppState.notify();
    });
    // Restore focus if searching
    if (discoverUserSearchQuery) {
      searchField.focus();
      const len = searchField.value.length;
      searchField.setSelectionRange(len, len);
    }
  }

  // Feed Toggle Tabs
  const feedTabBtns = document.querySelectorAll('.discover-feed-tab-btn');
  feedTabBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const feed = e.currentTarget.dataset.feed;
      AppState.setDiscoverActiveFeed(feed);
    });
  });

  // Follow User Buttons
  const followBtns = document.querySelectorAll('.follow-user-btn');
  followBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const handle = e.currentTarget.dataset.handle;
      AppState.toggleFollowAction(handle);
    });
  });

  // Mobile Action Sheet Logic
  let activePostId = null;
  let activePostContent = null;
  const actionOverlay = document.getElementById('post-action-sheet-overlay');
  const actionSheet = document.getElementById('post-action-sheet');

  function openActionSheet(id, content) {
    activePostId = id;
    activePostContent = content;
    if (actionOverlay && actionSheet) {
      actionOverlay.style.display = 'flex';
      // Trigger reflow
      void actionOverlay.offsetWidth;
      actionSheet.style.transform = 'translateY(0)';
    }
  }

  function closeActionSheet() {
    activePostId = null;
    activePostContent = null;
    if (actionOverlay && actionSheet) {
      actionSheet.style.transform = 'translateY(100%)';
      setTimeout(() => {
        actionOverlay.style.display = 'none';
      }, 300);
    }
  }

  const menuBtns = document.querySelectorAll('.discover-post-menu-btn');
  menuBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = e.currentTarget.dataset.id;
      const content = e.currentTarget.dataset.content;
      openActionSheet(id, content);
    });
  });

  if (actionOverlay) {
    actionOverlay.addEventListener('click', (e) => {
      if (e.target === actionOverlay) {
        closeActionSheet();
      }
    });
  }

  const cancelBtn = document.getElementById('action-sheet-cancel-btn');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', closeActionSheet);
  }

  const editBtn = document.getElementById('action-sheet-edit-btn');
  if (editBtn) {
    editBtn.addEventListener('click', async () => {
      if (!activePostId) return;
      const newContent = prompt('Edit your post:', activePostContent);
      if (newContent !== null && newContent.trim() !== '' && newContent !== activePostContent) {
        const success = await AppState.editDiscoverPostAction(activePostId, newContent.trim());
        if (!success) alert('Failed to edit post. Please try again.');
      }
      closeActionSheet();
    });
  }

  const deleteBtn = document.getElementById('action-sheet-delete-btn');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      if (!activePostId) return;
      if (confirm('Are you sure you want to delete this post?')) {
        const success = await AppState.deleteDiscoverPostAction(activePostId);
        if (!success) alert('Failed to delete post. Please try again.');
      }
      closeActionSheet();
    });
  }

  // A. Liking tweet interaction
  const mediaItems = document.querySelectorAll('.discover-media-item');
  mediaItems.forEach(item => {
    item.addEventListener('click', (e) => {
      const src = e.currentTarget.dataset.src || e.currentTarget.src || e.currentTarget.getAttribute('src');
      const type = e.currentTarget.tagName.toLowerCase() === 'video' ? 'video' : 'image';
      AppState.openMediaPreview(type, src);
    });
  });

  const closeMediaBtn = document.getElementById('close-media-preview-btn');
  if (closeMediaBtn) {
    closeMediaBtn.addEventListener('click', () => {
      AppState.closeMediaPreview();
    });
  }

  const discoverPostClickables = document.querySelectorAll('.discover-post-clickable');
  discoverPostClickables.forEach(el => {
    el.addEventListener('click', (e) => {
      const postId = e.currentTarget.dataset.postId;
      AppState.openDiscoverPostPreview(postId);
    });
  });

  const closeDiscoverPreviewBtn = document.getElementById('close-discover-post-preview-btn');
  if (closeDiscoverPreviewBtn) {
    closeDiscoverPreviewBtn.addEventListener('click', () => {
      AppState.closeDiscoverPostPreview();
    });
  }

  // A. Liking tweet interaction
  const likeBtns = document.querySelectorAll('.like-btn');
  likeBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = e.currentTarget.dataset.postId;
      AppState.likePost(id);
    });
  });
  
  // B. Share click opens overlay
  const shareBtns = document.querySelectorAll('.share-btn');
  shareBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      activeSharePostId = e.currentTarget.dataset.postId;
      selectedShareChatId = null; // Reset selection
      AppState.notify();
    });
  });

  // C. Comments click opens bottom sheet
  const commentBtns = document.querySelectorAll('.comment-btn');
  commentBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = e.currentTarget.dataset.postId;
      // Close preview if it's open so it doesn't block the comments sheet
      if (AppState.state.activeDiscoverPostPreviewId) {
        AppState.state.activeDiscoverPostPreviewId = null;
      }
      AppState.openCommentsSheet(id);
    });
  });

  // Connect button initiates Pipeline Request
  const connectBtns = document.querySelectorAll('.connect-btn');
  connectBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const handle = e.currentTarget.dataset.authorHandle;
      
      // Simulate toast notification
      const toast = document.createElement('div');
      toast.className = 'status-feedback-toast visible';
      toast.textContent = `Pipeline Request Sent to ${handle}!`;
      document.body.appendChild(toast);
      
      setTimeout(() => {
        toast.classList.remove('visible');
        setTimeout(() => toast.remove(), 300);
      }, 3000);
    });
  });
  
  // F. Discover Post Composer bindings
  const attachPlusBtn = document.getElementById('discover-attach-plus-btn');
  const attachOptions = document.getElementById('discover-attach-options');
  
  if (attachPlusBtn && attachOptions) {
    attachPlusBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const currentDisplay = attachOptions.style.display;
      if (currentDisplay === 'none' || currentDisplay === '') {
        attachOptions.style.display = 'flex';
        attachPlusBtn.style.transform = 'rotate(45deg)';
        attachPlusBtn.style.transition = 'transform 0.2s';
      } else {
        attachOptions.style.display = 'none';
        attachPlusBtn.style.transform = 'rotate(0deg)';
      }
    });
  }

  const attachBtn = document.getElementById('discover-attach-btn');
  const attachVideoBtn = document.getElementById('discover-attach-video-btn');
  const attachMusicBtn = document.getElementById('discover-attach-music-btn');
  const attachDocBtn = document.getElementById('discover-attach-doc-btn');
  const attachPollBtn = document.getElementById('discover-attach-poll-btn');

  const fileInput = document.getElementById('discover-image-input');
  const videoInput = document.getElementById('discover-video-input');
  const musicInput = document.getElementById('discover-music-input');
  const docInput = document.getElementById('discover-doc-input');

  const filenameLabel = document.getElementById('discover-image-filename');
  const submitBtn = document.getElementById('discover-post-submit-btn');
  const postContent = document.getElementById('discover-post-content');
  
  let attachedBlob = null;
  let attachedMediaType = 'image';
  
  const handleFileSelect = (file, type, btnElement) => {
    if (file) {
      attachedBlob = file;
      attachedMediaType = type;
      filenameLabel.textContent = file.name;
      
      // Reset colors
      const allBtns = document.querySelectorAll('.discover-attach-opt');
      allBtns.forEach(b => b.style.opacity = '0.5');
      if(btnElement) btnElement.style.opacity = '1';
    }
  };

  if (attachBtn && fileInput) attachBtn.addEventListener('click', () => fileInput.click());
  if (attachVideoBtn && videoInput) attachVideoBtn.addEventListener('click', () => videoInput.click());
  if (attachMusicBtn && musicInput) attachMusicBtn.addEventListener('click', () => musicInput.click());
  if (attachDocBtn && docInput) attachDocBtn.addEventListener('click', () => docInput.click());
  
  if (attachPollBtn) attachPollBtn.addEventListener('click', () => {
    // Mock poll creation
    attachedMediaType = 'poll';
    attachedBlob = new Blob(['[POLL]'], {type: 'text/plain'});
    filenameLabel.textContent = 'Poll Drafted';
    const allBtns = document.querySelectorAll('.discover-attach-opt');
    allBtns.forEach(b => b.style.opacity = '0.5');
    attachPollBtn.style.opacity = '1';
    postContent.value = "Poll: What's your favorite coding language? \n1. JavaScript\n2. Python\n3. Rust";
  });

  if (fileInput) fileInput.addEventListener('change', (e) => handleFileSelect(e.target.files[0], 'image', attachBtn));
  if (videoInput) videoInput.addEventListener('change', (e) => handleFileSelect(e.target.files[0], 'video', attachVideoBtn));
  if (musicInput) musicInput.addEventListener('change', (e) => handleFileSelect(e.target.files[0], 'music', attachMusicBtn));
  if (docInput) docInput.addEventListener('change', (e) => handleFileSelect(e.target.files[0], 'doc', attachDocBtn));

  if (submitBtn && postContent) {
    submitBtn.addEventListener('click', async () => {
      const content = postContent.value.trim();
      if (!content && !attachedBlob) return;
      
      const prevText = submitBtn.textContent;
      submitBtn.textContent = 'Posting...';
      submitBtn.disabled = true;
      
      const success = await AppState.createDiscoverPostAction(content, attachedBlob, attachedMediaType);
      if (success) {
        postContent.value = '';
        attachedBlob = null;
        attachedMediaType = 'image';
        if (filenameLabel) filenameLabel.textContent = '';
        const allBtns = document.querySelectorAll('.discover-attach-opt');
        allBtns.forEach(b => b.style.opacity = '1');
      }
      
      submitBtn.textContent = prevText;
      submitBtn.disabled = false;
    });
  }
  
  // C. Overlay mask clicks
  const mask = document.getElementById('share-overlay-mask');
  if (mask) {
    mask.addEventListener('click', (e) => {
      if (e.target.id === 'share-overlay-mask' || e.target.closest('#close-share-sheet-btn')) {
        activeSharePostId = null;
        AppState.notify();
      }
    });
  }
  
  // D. Target items selection inside sheet
  const targets = document.querySelectorAll('.target-item');
  targets.forEach(item => {
    item.addEventListener('click', (e) => {
      selectedShareChatId = e.currentTarget.dataset.chatId;
      AppState.notify();
    });
  });
  
  // E. Execute Pipeline click trigger
  const triggerBtn = document.getElementById('trigger-pipeline-share-btn');
  if (triggerBtn) {
    triggerBtn.addEventListener('click', () => {
      const postId = activeSharePostId;
      const chatId = selectedShareChatId;
      
      // Close overlay
      activeSharePostId = null;
      AppState.notify();
      
      // Fire visual Pipeline flight transition!
      triggerFluidPipeline(postId, chatId);
    });
  }

  // F. Comments Sheet Logic
  const closeCommentsBtn = document.getElementById('close-comments-sheet-btn');
  const commentsMask = document.getElementById('comments-overlay-mask');
  
  const closeComments = (e) => {
    if (e && e.target && e.target.id !== 'comments-overlay-mask' && e.currentTarget.id !== 'close-comments-sheet-btn') return;
    AppState.closeCommentsSheet();
  };

  if (closeCommentsBtn) closeCommentsBtn.addEventListener('click', closeComments);
  if (commentsMask) commentsMask.addEventListener('click', closeComments);

  const submitCommentBtn = document.getElementById('submit-comment-btn');
  const commentInput = document.getElementById('comment-input-field');
  
  if (submitCommentBtn && commentInput) {
    const submitComment = () => {
      const text = commentInput.value.trim();
      if (!text || !AppState.state.activeCommentsPostId) return;
      
      AppState.addDiscoverComment(AppState.state.activeCommentsPostId, text);
      commentInput.value = '';
    };

    submitCommentBtn.addEventListener('click', submitComment);
    commentInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') submitComment();
    });
  }
}

/* -------------------------------------------------------------
 * The Magic Feature: The "Fluid Pipeline" Animation Core
 * Physically animates the post card shrinking and flying
 * into the Chats tab indicator, triggering unread badges.
 * ------------------------------------------------------------- */
function triggerFluidPipeline(postId, chatId) {
  const sourceCard = document.getElementById(`post-card-${postId}`);
  const chatsTabBtn = document.getElementById('tab-btn-chats');
  
  if (!sourceCard || !chatsTabBtn) {
    // Fail-safe fall back if DOM is off-screen
    AppState.sharePostToChat(postId, chatId);
    AppState.setActiveTab('chats');
    AppState.setActiveChat(chatId);
    return;
  }
  
  // 1. Get exact start/end coordinates relative to smartphone bezel container
  const screenContainer = document.querySelector('.phone-screen');
  const screenRect = screenContainer.getBoundingClientRect();
  const cardRect = sourceCard.getBoundingClientRect();
  const tabRect = chatsTabBtn.getBoundingClientRect();
  
  // Relative offsets within phone-screen coordinates
  const startX = cardRect.left - screenRect.left + (cardRect.width / 2);
  const startY = cardRect.top - screenRect.top + (cardRect.height / 2);
  const endX = tabRect.left - screenRect.left + (tabRect.width / 2);
  const endY = tabRect.top - screenRect.top + (tabRect.height / 2) - 10; // slightly above tab center
  
  // 2. Build the flying clone card element
  const flyingCard = document.createElement('div');
  flyingCard.className = 'flying-share-card';
  flyingCard.style.left = `${startX - 80}px`; // center alignment
  flyingCard.style.top = `${startY - 40}px`;
  flyingCard.style.transform = `scale(1) rotate(0deg)`;
  flyingCard.style.opacity = '1';
  
  // Fill flying details
  const post = AppState.state.discoverPosts.find(p => p.id === postId);
  flyingCard.innerHTML = `
    <div style="font-size:0.6rem; font-weight:700; color:var(--primary); display:flex; align-items:center; gap:4px;">
      ${SVG.DiscoverTab('#1E40AF')}
      <span>Compressing Data...</span>
    </div>
    <div style="font-size:0.68rem; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
      ${post.authorName} Post
    </div>
  `;
  
  screenContainer.appendChild(flyingCard);
  
  // 3. Canvas Parabolic trail drawing setup
  const canvas = document.getElementById('animation-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = screenRect.width;
  canvas.height = screenRect.height;
  
  let progress = 0;
  const speed = 0.024; // Visual animation speed control
  const trailParticles = [];
  
  function drawTrail(x, y) {
    trailParticles.push({ x, y, r: 5, alpha: 1, color: '#3B82F6' });
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw animated gradient line path
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    
    // Parabolic control point to create gorgeous arching visual
    const cpX = (startX + endX) / 2 - 80;
    const cpY = (startY + endY) / 2 - 120; // Arch upward slightly
    
    ctx.quadraticCurveTo(cpX, cpY, endX, endY);
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.18)';
    ctx.lineWidth = 4;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    
    // Draw trail particles with organic fade
    for (let i = trailParticles.length - 1; i >= 0; i--) {
      const p = trailParticles[i];
      p.alpha -= 0.05;
      p.r -= 0.25;
      
      if (p.alpha <= 0 || p.r <= 0) {
        trailParticles.splice(i, 1);
        continue;
      }
      
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(37, 99, 235, ${p.alpha})`;
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#60A5FA';
      ctx.fill();
    }
  }
  
  // 4. Parabolic Spring physics loop
  function animate() {
    progress += speed;
    if (progress > 1) progress = 1;
    
    // Bezier math logic
    const t = progress;
    const cpX = (startX + endX) / 2 - 80;
    const cpY = (startY + endY) / 2 - 120;
    
    // Quadrant Bezier point
    const curX = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * cpX + t * t * endX;
    const curY = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * cpY + t * t * endY;
    
    // Scale down and rotate as it approaches bottom tab
    const scale = 1 - (t * 0.7);
    const rotation = t * 360 * 1.5;
    
    flyingCard.style.left = `${curX - 80 * scale}px`;
    flyingCard.style.top = `${curY - 40 * scale}px`;
    flyingCard.style.transform = `scale(${scale}) rotate(${rotation}deg)`;
    flyingCard.style.opacity = `${1 - t * 0.4}`;
    
    drawTrail(curX, curY);
    
    if (progress < 1) {
      requestAnimationFrame(animate);
    } else {
      // 5. Complete animation hook: Landing
      flyingCard.remove();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Spring Bounce landing reaction on target tab button
      chatsTabBtn.classList.add('pipeline-landing-bounce');
      
      // Inject actual state change inside model
      AppState.sharePostToChat(postId, chatId);
      
      // Retain spring indicator for 350ms, then slide view seamlessly to the new chat thread!
      setTimeout(() => {
        chatsTabBtn.classList.remove('pipeline-landing-bounce');
        
        // Dynamic view routing transition
        AppState.setActiveTab('chats');
        AppState.setActiveChat(chatId);
        
        // Show visual success notification inside header
        const header = document.querySelector('.app-header');
        const alertToast = document.createElement('div');
        alertToast.style.cssText = `
          position: absolute;
          top: 86px;
          left: 50%;
          transform: translateX(-50%);
          background: rgba(30, 41, 59, 0.95);
          color: white;
          padding: 8px 18px;
          border-radius: 100px;
          font-size: 0.78rem;
          font-weight: 600;
          box-shadow: var(--shadow-lg);
          z-index: 1000;
          border: 1px solid rgba(255,255,255,0.1);
          animation: fadeIn 0.3s ease-out;
          white-space: nowrap;
          pointer-events: none;
        `;
        alertToast.innerHTML = `🔗 Shared successfully to Private Chats!`;
        document.querySelector('.phone-screen').appendChild(alertToast);
        
        setTimeout(() => alertToast.remove(), 2500);
      }, 700);
    }
  }
  
  // Start spring loop
  requestAnimationFrame(animate);
}

/* -------------------------------------------------------------
 * Profile & Settings Hub View Renderer
 * ------------------------------------------------------------- */
function renderProfileHub(state) {
  const user = state.user;
  const settings = state.settings;
  const isEditing = settings.isEditingProfile;

  const shieldIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>`;
  const bellIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>`;
  const diskIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"></path></svg>`;
  const sunIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;
  const moonIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
  const pencilIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`;
  const checkIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
  const cloudIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"></path></svg>`;
  const monitorIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>`;
  const helpIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`;
  const trashIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;

  if (settings.activeSubView) {
    let title = '';
    let content = '';

    if (settings.activeSubView === 'privacy') {
      title = 'Privacy Controls';
      content = `
        <div class="profile-hub-card">
          <div class="setting-item-row privacy-option-row" data-type="lastSeenPrivacy" style="cursor: pointer;">
            <div class="setting-item-meta">
              <span class="setting-item-label">Last Seen & Online</span>
              <span class="setting-item-desc">Who can see when you're online.</span>
            </div>
            <div style="font-size: 0.85rem; color: var(--primary); font-weight: 600;">${settings.lastSeenPrivacy || 'Nobody'}</div>
          </div>
          <div class="setting-item-row privacy-option-row" data-type="profilePhotoPrivacy" style="cursor: pointer;">
            <div class="setting-item-meta">
              <span class="setting-item-label">Profile Photo</span>
              <span class="setting-item-desc">Who can view your private avatar.</span>
            </div>
            <div style="font-size: 0.85rem; color: var(--primary); font-weight: 600;">${settings.profilePhotoPrivacy || 'Contacts Only'}</div>
          </div>
          <div class="setting-item-row">
            <div class="setting-item-meta">
              <span class="setting-item-label">Read Receipts</span>
              <span class="setting-item-desc">Let others know when you've read their messages.</span>
            </div>
            <label class="switch-control">
              <input type="checkbox" checked>
              <span class="switch-slider"></span>
            </label>
          </div>
          <div class="setting-item-row" id="blocked-contacts-row" style="border-bottom: none; cursor: pointer;">
            <div class="setting-item-meta">
              <span class="setting-item-label">Blocked Contacts</span>
              <span class="setting-item-desc">Manage the contacts you've blocked.</span>
            </div>
            <div style="font-size: 0.85rem; color: var(--text-muted);">${(settings.blockedContacts || []).length} Contacts ➜</div>
          </div>
        </div>
      `;
    } else if (settings.activeSubView === 'blocked') {
      title = 'Blocked Contacts';
      const blockedList = settings.blockedContacts || [];
      content = `
        <div class="profile-hub-card" style="padding: 0; overflow: hidden;">
          ${blockedList.length === 0 ? `
            <div style="padding: 32px 20px; text-align: center; color: var(--text-muted);">
              You have no blocked contacts.
            </div>
          ` : blockedList.map(contact => `
            <div class="setting-item-row" style="display: flex; justify-content: space-between; align-items: center; padding: 16px;">
              <div style="display: flex; align-items: center; gap: 12px;">
                <img src="${contact.avatar}" style="width: 40px; height: 40px; border-radius: 50%; object-fit: cover;">
                <div>
                  <div style="font-weight: 600; font-size: 0.95rem;">${contact.name}</div>
                  ${contact.reason && contact.reason !== 'none' ? `<div style="font-size: 0.75rem; color: #DC2626;">Reported: ${contact.reason}</div>` : ''}
                </div>
              </div>
              <button class="btn-primary unblock-btn" data-id="${contact.id}" style="background: var(--bg-main); color: var(--primary); padding: 6px 12px; font-size: 0.8rem; height: auto;">Unblock</button>
            </div>
          `).join('')}
        </div>
      `;
    } else if (settings.activeSubView === 'backup') {
      title = 'Chat Backup';
      const isDriveConnected = state.drive && state.drive.connected;
      const driveEmail = state.drive ? state.drive.email : '';
      const lastTime = state.drive && state.drive.lastBackupTime ? new Date(state.drive.lastBackupTime).toLocaleString() : 'Never';
      const lastSize = state.drive && state.drive.lastBackupSize ? state.drive.lastBackupSize : '0 MB';
      
      content = `
        <div class="profile-hub-card" style="text-align: center; padding: 30px 20px;">
          <div style="margin: 0 auto 16px; width: 64px; height: 64px; border-radius: 50%; background: rgba(59, 130, 246, 0.1); display: flex; align-items: center; justify-content: center; color: var(--primary);">
            ${cloudIcon}
          </div>
          <h3 style="margin: 0 0 8px; font-size: 1.2rem;">Google Drive Backup</h3>
          <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 24px;">Your messages and media are backed up securely to your Google Drive hidden app folder.</p>
          
          <div style="background: var(--bg-main); border-radius: 12px; padding: 16px; text-align: left; margin-bottom: 24px;">
            <div style="display:flex; justify-content: space-between; margin-bottom: 8px;">
              <span style="font-size: 0.85rem; color: var(--text-muted);">Account</span>
              <span style="font-size: 0.85rem; font-weight: 600;">${isDriveConnected ? driveEmail : 'Not Connected'}</span>
            </div>
            <div style="display:flex; justify-content: space-between; margin-bottom: 8px;">
              <span style="font-size: 0.85rem; color: var(--text-muted);">Last Backup</span>
              <span style="font-size: 0.85rem; font-weight: 600;">${lastTime}</span>
            </div>
            <div style="display:flex; justify-content: space-between;">
              <span style="font-size: 0.85rem; color: var(--text-muted);">Size</span>
              <span style="font-size: 0.85rem; font-weight: 600;">${lastSize}</span>
            </div>
          </div>

          ${isDriveConnected ? `
            <button class="btn-primary" id="start-backup-btn" style="width: 100%; margin-bottom: 12px;">Back Up Now</button>
            ${state.drive.backups && state.drive.backups.length > 0 ? `
              <button class="btn-primary" id="restore-backup-btn" data-id="${state.drive.backups[0].id}" style="width: 100%; margin-bottom: 16px; background: var(--bg-card); color: var(--primary); border: 1px solid var(--primary);">Restore Chat Backup</button>
            ` : ''}
          ` : `
            <button class="btn-primary" id="connect-drive-btn" style="width: 100%; margin-bottom: 16px;">Connect Google Drive</button>
          `}
          
          <div class="setting-item-row" style="text-align: left; border-bottom: none; padding-bottom: 0;">
            <div class="setting-item-meta">
              <span class="setting-item-label">Auto Backup</span>
              <span class="setting-item-desc">Daily</span>
            </div>
            <div style="color: var(--primary); font-size: 0.85rem; font-weight: 600;">Edit</div>
          </div>
        </div>
      `;
    } else if (settings.activeSubView === 'storage') {
      title = 'Data & Storage';
      content = `
        <div class="profile-hub-card">
          <div style="padding-bottom: 20px; border-bottom: 1px solid var(--border-color); margin-bottom: 20px;">
            <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 12px;">
              <div>
                <div style="font-size: 1.5rem; font-weight: 700;">1.2 GB</div>
                <div style="font-size: 0.8rem; color: var(--text-muted);">Used of 10 GB Limit</div>
              </div>
            </div>
            <!-- Progress bar -->
            <div style="width: 100%; height: 8px; background: var(--bg-main); border-radius: 4px; overflow: hidden; display: flex;">
              <div style="width: 60%; background: #3B82F6;"></div>
              <div style="width: 25%; background: #10B981;"></div>
              <div style="width: 15%; background: #F59E0B;"></div>
            </div>
            <div style="display: flex; gap: 16px; margin-top: 12px; font-size: 0.75rem;">
              <div style="display:flex; align-items:center; gap: 4px;"><div style="width:8px; height:8px; border-radius:50%; background:#3B82F6;"></div> Media</div>
              <div style="display:flex; align-items:center; gap: 4px;"><div style="width:8px; height:8px; border-radius:50%; background:#10B981;"></div> Docs</div>
              <div style="display:flex; align-items:center; gap: 4px;"><div style="width:8px; height:8px; border-radius:50%; background:#F59E0B;"></div> Voice</div>
            </div>
          </div>
          
          <div class="setting-item-row" style="border-bottom: none; cursor: pointer;">
            <div class="setting-item-meta">
              <span class="setting-item-label" style="color: #EF4444;">Clear All Cache</span>
              <span class="setting-item-desc">Free up space by clearing temporary files.</span>
            </div>
            ${trashIcon}
          </div>
        </div>
      `;
    } else if (settings.activeSubView === 'help') {
      title = 'Help & Support';
      content = `
        <div class="profile-hub-card">
          <div class="setting-item-row" style="cursor: pointer;">
            <div class="setting-item-meta">
              <span class="setting-item-label">Help Center</span>
              <span class="setting-item-desc">Read FAQ and troubleshooting articles.</span>
            </div>
            <div style="font-size: 0.85rem; color: var(--text-muted);">➜</div>
          </div>
          <div class="setting-item-row" style="cursor: pointer;">
            <div class="setting-item-meta">
              <span class="setting-item-label">Contact Us</span>
              <span class="setting-item-desc">Questions? Need help? Chat with our team.</span>
            </div>
            <div style="font-size: 0.85rem; color: var(--text-muted);">➜</div>
          </div>
          <div class="setting-item-row" style="border-bottom: none;">
            <div class="setting-item-meta">
              <span class="setting-item-label">App Info</span>
              <span class="setting-item-desc">Omni Beta Version 1.0.4</span>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="profile-hub-overlay">
        <header class="profile-hub-header">
          <button class="icon-btn" id="subview-back-btn" title="Back">
            ${SVG.Back(state.theme === 'dark' ? '#F9FAFB' : '#0F172A')}
          </button>
          <span class="profile-hub-title">${title}</span>
          <div style="width: 40px;"></div> <!-- Spacer -->
        </header>
        <div class="profile-hub-content">
          ${content}
        </div>
      </div>
    `;
  }

  return `
    <div class="profile-hub-overlay">
      <!-- Sticky Header -->
      <header class="profile-hub-header">
        <button class="icon-btn" id="profile-hub-back-btn" title="Back">
          ${SVG.Back(state.theme === 'dark' ? '#F9FAFB' : '#0F172A')}
        </button>
        <span class="profile-hub-title">Profile & Settings</span>
        <button class="icon-btn" id="profile-hub-edit-toggle-btn" title="${isEditing ? 'Cancel Edit' : 'Edit Profile'}">
          ${isEditing ? SVG.Back(state.theme === 'dark' ? '#F9FAFB' : '#0F172A') : pencilIcon}
        </button>
      </header>

      <div class="profile-hub-content">
        <!-- Avatar & Identity Showcase Card -->
        <div class="profile-hub-card">
          <div class="profile-avatar-showcase">
            <div class="profile-large-avatar-wrapper" style="position: relative;">
              <img src="${user.privateProfile.avatar}" alt="Avatar" class="profile-large-avatar" id="profile-avatar-img">
              ${isEditing ? `
                <div class="avatar-edit-overlay" id="avatar-edit-trigger" style="position: absolute; bottom: 0; right: 0; background: var(--primary); color: white; width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 2px 5px rgba(0,0,0,0.2);">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
                </div>
                <input type="file" id="profile-avatar-upload" accept="image/*" style="display: none;">
              ` : ''}
            </div>
            ${isEditing ? `
              <div class="profile-edit-form-group" style="width: 100%; text-align: left; margin-top: 10px;">
                <label class="profile-edit-label">Display Name</label>
                <input type="text" class="profile-edit-input" id="edit-profile-name" value="${user.privateProfile.name}">
              </div>
            ` : `
              <div class="profile-hub-name">${user.privateProfile.name}</div>
              <div class="profile-hub-handle">${user.publicProfile.handle}</div>
              <div style="display:flex; justify-content:center; gap:16px; margin-top:12px;">
                <div style="text-align:center;">
                  <span style="font-family:var(--font-brand); font-weight:700; color:var(--text-dark); font-size:1.1rem;">${user.publicProfile.following ? user.publicProfile.following.length : 0}</span>
                  <span style="display:block; font-size:0.7rem; font-weight:600; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.5px;">Following</span>
                </div>
                <div style="text-align:center;">
                  <span style="font-family:var(--font-brand); font-weight:700; color:var(--text-dark); font-size:1.1rem;">${user.publicProfile.followers || 0}</span>
                  <span style="display:block; font-size:0.7rem; font-weight:600; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.5px;">Followers</span>
                </div>
              </div>
            `}
          </div>
        </div>

        <!-- 1. Private Profile Details Card -->
        <div class="profile-hub-card">
          <div class="profile-hub-card-title">
            <span>🔒 Private Profile</span>
            <span style="font-size: 0.65rem; color: var(--accent);">Direct Friends Only</span>
          </div>
          ${isEditing ? `
            <div class="profile-edit-form-group">
              <label class="profile-edit-label">Phone Number</label>
              <input type="tel" class="profile-edit-input" id="edit-profile-phone" value="${user.phone || ''}">
            </div>
          ` : `
            <div class="setting-item-row" style="border-bottom: none; padding: 4px 0;">
              <div class="setting-item-meta" style="max-width: 100%;">
                <div class="setting-item-desc" style="font-size: 0.78rem; font-weight: 500;">📞 Phone</div>
                <div class="setting-item-label" style="font-size: 0.95rem; margin-top: 2px;">${user.phone || 'Not set'}</div>
              </div>
            </div>
          `}
        </div>

        <!-- 2. Public Profile Details Card -->
        <div class="profile-hub-card">
          <div class="profile-hub-card-title">
            <span>📣 Public Profile</span>
            <span style="font-size: 0.65rem; color: #D97706;">Global Discover & Spaces</span>
          </div>
          ${isEditing ? `
            <div class="profile-edit-form-group" style="margin-bottom: 8px;">
              <label class="profile-edit-label">Username Handle</label>
              <input type="text" class="profile-edit-input" id="edit-profile-handle" value="${user.publicProfile.handle}">
            </div>
            <div class="profile-edit-form-group">
              <label class="profile-edit-label">Bio (Public Tagline)</label>
              <textarea class="profile-edit-input profile-edit-textarea" id="edit-profile-bio">${user.publicProfile.bio || ''}</textarea>
            </div>
            <button class="btn-primary" id="save-profile-edit-btn" style="margin-top: 10px; padding: 12px; font-size: 0.9rem;">
              ${checkIcon} Save Profile Changes
            </button>
          ` : `
            <div class="setting-item-row">
              <div class="setting-item-meta" style="max-width: 100%;">
                <div class="setting-item-desc" style="font-size: 0.78rem; font-weight: 500;">📝 Bio</div>
                <div class="setting-item-label" style="font-size: 0.88rem; font-weight: 500; line-height: 1.4; margin-top: 2px;">
                  ${user.publicProfile.bio || 'No bio provided yet.'}
                </div>
              </div>
            </div>
            <div class="setting-item-row" style="border-bottom: none;">
              <div class="setting-item-meta">
                <div class="setting-item-desc" style="font-size: 0.78rem; font-weight: 500;">Handle</div>
                <div class="setting-item-label" style="font-size: 0.9rem; font-weight: 700; color: var(--primary);">${user.publicProfile.handle}</div>
              </div>
            </div>
          `}
        </div>

        <!-- 3. Omni Pipeline Logic Control Card -->
        <div class="profile-hub-card">
          <div class="profile-hub-card-title">
            <span>🔗 Omni Pipeline Controls</span>
            <span style="font-size: 0.65rem; color: var(--primary); font-weight: 800;">Fluid Data flow</span>
          </div>

          <!-- Pipeline Graph visualization -->
          <div class="pipeline-visual-map">
            <div class="pipeline-map-node chat active">
              <div class="pipeline-node-icon">
                ${SVG.ChatTab('white')}
              </div>
              <span class="pipeline-node-label">Chat</span>
            </div>
            
            <div class="pipeline-map-node status active">
              <div class="pipeline-node-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
              </div>
              <span class="pipeline-node-label">Status</span>
            </div>

            <div class="pipeline-map-node discover active">
              <div class="pipeline-node-icon">
                ${SVG.DiscoverTab('white')}
              </div>
              <span class="pipeline-node-label">Discover</span>
            </div>
          </div>

          <!-- Settings list -->
          <div class="setting-item-row">
            <div class="setting-item-meta">
              <span class="setting-item-label">Pipeline Visibility</span>
              <span class="setting-item-desc">Allow public posts to be forwarded to private chats by strangers.</span>
            </div>
            <div class="mode-selector" id="pipeline-visibility-toggle">
              <button class="mode-selector-btn ${settings.pipelineVisibility === 'strangers' ? 'active' : ''}" data-val="strangers">Strangers</button>
              <button class="mode-selector-btn ${settings.pipelineVisibility === 'contacts' ? 'active' : ''}" data-val="contacts">Contacts Only</button>
            </div>
          </div>

          <div class="setting-item-row">
            <div class="setting-item-meta">
              <span class="setting-item-label">Handle Masking</span>
              <span class="setting-item-desc">Completely hide your phone number from users viewing your public @handle.</span>
            </div>
            <label class="switch-control">
              <input type="checkbox" id="handle-masking-checkbox" ${settings.handleMasking ? 'checked' : ''}>
              <span class="switch-slider"></span>
            </label>
          </div>

          <div class="setting-item-row">
            <div class="setting-item-meta">
              <span class="setting-item-label">Default Posting Mode</span>
              <span class="setting-item-desc">Initial space visibility for status compose updates.</span>
            </div>
            <div class="mode-selector" id="default-posting-toggle">
              <button class="mode-selector-btn ${settings.defaultPostingMode === 'private' ? 'active' : ''}" data-val="private">Private</button>
              <button class="mode-selector-btn ${settings.defaultPostingMode === 'public' ? 'active' : ''}" data-val="public">Public</button>
            </div>
          </div>
        </div>

        <!-- 4. System Settings Option Card -->
        <div class="profile-hub-card">
          <div class="profile-hub-card-title">
            <span>⚙️ System Settings</span>
          </div>
          
          <div class="settings-option-item" id="system-privacy-btn">
            <div class="settings-option-left">
              <div class="settings-option-icon-wrapper">${shieldIcon}</div>
              <span class="settings-option-label-text">Privacy Controls</span>
            </div>
            <div style="font-size:0.75rem; color:var(--text-muted);">Everyone ➜</div>
          </div>

          <div class="settings-option-item" id="system-notifications-btn">
            <div class="settings-option-left">
              <div class="settings-option-icon-wrapper">${bellIcon}</div>
              <span class="settings-option-label-text">Notifications Alert</span>
            </div>
            <div style="font-size:0.75rem; color:var(--text-muted);">Enabled ➜</div>
          </div>

          <div class="settings-option-item" id="system-storage-btn">
            <div class="settings-option-left">
              <div class="settings-option-icon-wrapper">${diskIcon}</div>
              <span class="settings-option-label-text">Data & Storage</span>
            </div>
            <div style="font-size:0.75rem; color:var(--text-muted);">10GB Limit ➜</div>
          </div>

          <div class="settings-option-item" id="system-chat-backup-btn">
            <div class="settings-option-left">
              <div class="settings-option-icon-wrapper">${cloudIcon}</div>
              <span class="settings-option-label-text">Chat Backup</span>
            </div>
            <div style="font-size:0.75rem; color:var(--text-muted);">Last Backup: Today ➜</div>
          </div>

          <div class="settings-option-item" id="system-linked-devices-btn">
            <div class="settings-option-left">
              <div class="settings-option-icon-wrapper">${monitorIcon}</div>
              <span class="settings-option-label-text">Linked Devices</span>
            </div>
            <div style="font-size:0.75rem; color:var(--text-muted);">1 Active ➜</div>
          </div>

          <div class="settings-option-item" id="system-help-btn">
            <div class="settings-option-left">
              <div class="settings-option-icon-wrapper">${helpIcon}</div>
              <span class="settings-option-label-text">Help & Support</span>
            </div>
            <div style="font-size:0.75rem; color:var(--text-muted);">Contact us ➜</div>
          </div>

          <div class="setting-item-row" style="padding-top: 12px;">
            <div class="settings-option-left">
              <div class="settings-option-icon-wrapper">
                ${settings.theme === 'dark' ? moonIcon : sunIcon}
              </div>
              <span class="settings-option-label-text">Appearance (Dark Mode)</span>
            </div>
            <label class="switch-control">
              <input type="checkbox" id="theme-appearance-checkbox" ${settings.theme === 'dark' ? 'checked' : ''}>
              <span class="switch-slider"></span>
            </label>
          </div>

          <div class="setting-item-row" id="system-delete-account-btn" style="padding-top: 12px; border-bottom: none; cursor: pointer;">
            <div class="settings-option-left">
              <div class="settings-option-icon-wrapper" style="background:#FEF2F2; color:#DC2626;">
                ${trashIcon}
              </div>
              <span class="settings-option-label-text" style="color:#DC2626; font-weight:700;">Delete My Account</span>
            </div>
            <div style="font-size:0.75rem; color:var(--text-muted);">➜</div>
          </div>
        </div>

        <div class="profile-hub-card" style="text-align: center; padding: 20px;">
          <h4 style="margin-bottom: 10px; color: var(--primary);">☕ Support Omni</h4>
          <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5; margin-bottom: 10px;">
            if you want to support the development of Omni buy us a coffee using the MTN Mobile Money number: <strong>0546920418</strong> .
          </p>
          <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5;">
            the name on the account is <strong>Mubarik Tahiru</strong><br>the same number is our whatsapp number
          </p>
        </div>
      </div>
    </div>
  `;
}

/* -------------------------------------------------------------
 * Profile & Settings Hub Event Binders
 * ------------------------------------------------------------- */
function bindProfileHubEvents(state) {
  // 1. Back button
  const backBtn = document.getElementById('profile-hub-back-btn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      AppState.setProfileHubVisible(false);
    });
  }

  // 2. Edit Profile toggle
  const editToggleBtn = document.getElementById('profile-hub-edit-toggle-btn');
  if (editToggleBtn) {
    editToggleBtn.addEventListener('click', () => {
      AppState.setEditingProfile(!state.settings.isEditingProfile);
    });
  }

  // 3. Save profile button
  const saveBtn = document.getElementById('save-profile-edit-btn');
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      const name = document.getElementById('edit-profile-name').value.trim();
      const phone = document.getElementById('edit-profile-phone') ? document.getElementById('edit-profile-phone').value.trim() : null;
      const handle = document.getElementById('edit-profile-handle').value.trim();
      const bio = document.getElementById('edit-profile-bio').value.trim();

      if (name && handle) {
        AppState.updateProfileData({ name, handle, bio, phone });
        AppState.setEditingProfile(false);
      } else {
        alert('Display Name and Username Handle cannot be empty!');
      }
    });
  }

  // 3.5 Avatar upload handler
  const avatarTrigger = document.getElementById('avatar-edit-trigger');
  const avatarUpload = document.getElementById('profile-avatar-upload');
  if (avatarTrigger && avatarUpload) {
    avatarTrigger.addEventListener('click', () => {
      avatarUpload.click();
    });
    avatarUpload.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (file) {
        // Show temporary local preview instantly
        const imgEl = document.getElementById('profile-avatar-img');
        const oldSrc = imgEl.src;
        imgEl.src = URL.createObjectURL(file);
        
        // Upload
        const url = await AppState.updateProfileAvatarAction(file);
        if (!url) {
          alert('Failed to upload profile picture. Make sure you are logged in and bucket policies are set.');
          imgEl.src = oldSrc; // revert
        }
      }
    });
  }

  // 4. Pipeline Visibility Selectors (Strangers / Contacts)
  const pipeVisToggle = document.getElementById('pipeline-visibility-toggle');
  if (pipeVisToggle) {
    const btns = pipeVisToggle.querySelectorAll('.mode-selector-btn');
    btns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const val = e.currentTarget.dataset.val;
        AppState.updateSettingValue('pipelineVisibility', val);
      });
    });
  }

  // 5. Handle Masking Switch
  const maskCheckbox = document.getElementById('handle-masking-checkbox');
  if (maskCheckbox) {
    maskCheckbox.addEventListener('change', () => {
      AppState.toggleSetting('handleMasking');
    });
  }

  // 6. Default Posting Mode Selectors (Private / Public)
  const defaultPostToggle = document.getElementById('default-posting-toggle');
  if (defaultPostToggle) {
    const btns = defaultPostToggle.querySelectorAll('.mode-selector-btn');
    btns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const val = e.currentTarget.dataset.val;
        AppState.updateSettingValue('defaultPostingMode', val);
      });
    });
  }

  // 7. System Setting items transitions
  const privBtn = document.getElementById('system-privacy-btn');
  if (privBtn) {
    privBtn.addEventListener('click', () => {
      AppState.updateSettingValue('activeSubView', 'privacy');
    });
  }
  const notifBtn = document.getElementById('system-notifications-btn');
  if (notifBtn) {
    notifBtn.addEventListener('click', () => {
      alert('Alert System Configured. Notifications are controlled through secure local device workers.');
    });
  }
  const storeBtn = document.getElementById('system-storage-btn');
  if (storeBtn) {
    storeBtn.addEventListener('click', () => {
      AppState.updateSettingValue('activeSubView', 'storage');
    });
  }
  const backupBtn = document.getElementById('system-chat-backup-btn');
  if (backupBtn) {
    backupBtn.addEventListener('click', () => {
      AppState.updateSettingValue('activeSubView', 'backup');
    });
  }
  const helpBtn = document.getElementById('system-help-btn');
  if (helpBtn) {
    helpBtn.addEventListener('click', () => {
      AppState.updateSettingValue('activeSubView', 'help');
    });
  }
  const linkedBtn = document.getElementById('system-linked-devices-btn');
  if (linkedBtn) {
    linkedBtn.addEventListener('click', () => {
      alert('This feature will be available in a future update.');
    });
  }

  // 8. Dark mode Toggle
  const themeCheckbox = document.getElementById('theme-appearance-checkbox');
  if (themeCheckbox) {
    themeCheckbox.addEventListener('change', () => {
      AppState.toggleSetting('theme');
    });
  }

  // 9. Logout Button
  const deleteBtn = document.getElementById('system-delete-account-btn');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      const confirmed = confirm('Are you sure you want to delete your Omni account? This action will erase your local data and disconnect your session.');
      if (confirmed) {
        // Mock account deletion by wiping local state and signing out
        await AppState.signOutUser();
        AppState.setProfileHubVisible(false);
      }
    });
  }

  // 10. Privacy Option Rows
  const privacyRows = document.querySelectorAll('.privacy-option-row');
  privacyRows.forEach(row => {
    row.addEventListener('click', (e) => {
      const type = e.currentTarget.dataset.type;
      const options = ['Everyone', 'Contacts Only', 'Nobody'];
      const currentVal = state.settings[type] || options[0];
      const nextIndex = (options.indexOf(currentVal) + 1) % options.length;
      const nextVal = options[nextIndex];
      
      AppState.updateSettings({ [type]: nextVal });
    });
  });

  // 10. Subview Back Button & Actions
  const subviewBackBtn = document.getElementById('subview-back-btn');
  if (subviewBackBtn) {
    subviewBackBtn.addEventListener('click', () => {
      AppState.updateSettingValue('activeSubView', null);
    });
  }
  
  const connectDriveBtn = document.getElementById('connect-drive-btn');
  if (connectDriveBtn) {
    connectDriveBtn.addEventListener('click', () => {
      AppState.connectDrive();
    });
  }
  
  const startBackupBtn = document.getElementById('start-backup-btn');
  if (startBackupBtn) {
    startBackupBtn.addEventListener('click', () => {
      startBackupBtn.innerText = 'Backing up...';
      startBackupBtn.style.opacity = '0.7';
      startBackupBtn.style.pointerEvents = 'none';
      AppState.backupToDrive().then(() => {
        startBackupBtn.innerText = 'Backup Complete ✅';
        startBackupBtn.style.background = '#10B981';
      });
    });
  }

  const restoreBackupBtn = document.getElementById('restore-backup-btn');
  if (restoreBackupBtn) {
    restoreBackupBtn.addEventListener('click', () => {
      const fileId = restoreBackupBtn.getAttribute('data-id');
      restoreBackupBtn.innerText = 'Restoring...';
      restoreBackupBtn.style.pointerEvents = 'none';
      AppState.restoreFromDrive(fileId).then(() => {
        restoreBackupBtn.innerText = 'Restore Complete ✅';
      });
    });
  }

  // 11. Blocked Contacts Menu
  const blockedContactsBtn = document.getElementById('blocked-contacts-row');
  if (blockedContactsBtn) {
    blockedContactsBtn.addEventListener('click', () => {
      AppState.updateSettingValue('activeSubView', 'blocked');
    });
  }

  const unblockBtns = document.querySelectorAll('.unblock-btn');
  unblockBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = e.currentTarget.dataset.id;
      AppState.unblockContact(id);
    });
  });
}

/* =============================================================
 * My Bag UI & Events
 * ============================================================= */

let bagSearchQuery = '';

function renderMyBag(state) {
  const isVault = state.myBag.activeTab === 'vault';
  const isLocked = isVault && state.myBag.vaultLocked;
  
  let contentHtml = '';
  
  if (isLocked) {
    const hasPin = !!state.myBag.vaultPin;
    contentHtml = `
      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 60vh;">
        <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom: 24px;"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
        <h2 style="font-family: var(--font-brand); color: var(--text-main); margin-bottom: 8px;">${hasPin ? 'Unlock Vault' : 'Setup Vault PIN'}</h2>
        <p style="color: var(--text-muted); font-size: 0.9rem; text-align: center; max-width: 250px; margin-bottom: 30px;">
          ${hasPin ? 'Enter your 4-digit secure PIN to access encrypted files.' : 'Create a 4-digit PIN to secure your sensitive documents.'}
        </p>
        
        <div style="display: flex; gap: 12px; margin-bottom: 40px;">
          <input type="password" maxlength="1" class="pin-digit" style="width: 50px; height: 60px; font-size: 24px; text-align: center; border: 2px solid var(--border-light); border-radius: 12px; background: var(--bg-card); color: var(--text-main);" />
          <input type="password" maxlength="1" class="pin-digit" style="width: 50px; height: 60px; font-size: 24px; text-align: center; border: 2px solid var(--border-light); border-radius: 12px; background: var(--bg-card); color: var(--text-main);" />
          <input type="password" maxlength="1" class="pin-digit" style="width: 50px; height: 60px; font-size: 24px; text-align: center; border: 2px solid var(--border-light); border-radius: 12px; background: var(--bg-card); color: var(--text-main);" />
          <input type="password" maxlength="1" class="pin-digit" style="width: 50px; height: 60px; font-size: 24px; text-align: center; border: 2px solid var(--border-light); border-radius: 12px; background: var(--bg-card); color: var(--text-main);" />
        </div>
        
        <button id="${hasPin ? 'unlock-vault-btn' : 'setup-vault-btn'}" class="btn-primary" style="width: 200px; box-shadow: 0 8px 20px rgba(16, 185, 129, 0.3); background: #10B981;">
          ${hasPin ? 'Unlock' : 'Set PIN'}
        </button>
      </div>
    `;
  } else {
    // Filter items
    let filtered = state.myBag.items.filter(item => item.isVault === isVault);
    if (bagSearchQuery) {
      const q = bagSearchQuery.toLowerCase();
      filtered = filtered.filter(item => 
        item.name.toLowerCase().includes(q) || 
        item.tags.some(t => t.toLowerCase().includes(q))
      );
    }
    
    if (filtered.length === 0) {
      contentHtml = `
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 50vh; color: var(--text-muted);">
          <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" style="margin-bottom: 16px; opacity: 0.5;"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
          <p>No files found ${isVault ? 'in Vault' : 'in General Bag'}.</p>
        </div>
      `;
    } else {
      contentHtml = `
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; padding: 10px 0;">
          ${filtered.map(item => `
            <div class="bag-item" data-id="${item.id}" style="background: var(--bg-card); border-radius: 16px; padding: 16px; box-shadow: 0 4px 15px rgba(0,0,0,0.03); display: flex; flex-direction: column; position: relative;">
              <div style="width: 100%; height: 100px; background: var(--bg-app); border-radius: 12px; margin-bottom: 12px; display: flex; align-items: center; justify-content: center; overflow: hidden;">
                ${item.type === 'image' && item.url 
                  ? `<img src="${item.url}" style="width: 100%; height: 100%; object-fit: cover;" />`
                  : `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`
                }
              </div>
              <div style="font-size: 0.9rem; font-weight: 700; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 4px;">${item.name}</div>
              <div style="font-size: 0.75rem; color: var(--text-muted); margin-bottom: 8px;">Saved on ${item.date}</div>
              <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                ${item.tags.map(tag => `<span style="background: rgba(16, 185, 129, 0.1); color: #10B981; font-size: 0.65rem; padding: 2px 6px; border-radius: 4px; font-weight: 600;">${tag}</span>`).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }
  }

  return `
    <div class="profile-hub-overlay" style="background: var(--bg-app);">
      <div style="padding: 32px 20px 20px 20px; background: var(--bg-card); border-bottom: 1px solid var(--border-light); display: flex; align-items: center; justify-content: space-between; position: sticky; top: 0; z-index: 10;">
        <h1 style="font-family: var(--font-brand); font-size: 1.5rem; color: var(--text-main); margin: 0; display: flex; align-items: center; gap: 8px;">
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
          My Bag
        </h1>
        <button id="close-bag-btn" class="icon-btn" style="background: rgba(0,0,0,0.05); color: var(--text-main);">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>

      <div style="padding: 20px;">
        <!-- Tabs -->
        <div style="display: flex; background: rgba(0,0,0,0.05); padding: 4px; border-radius: 12px; margin-bottom: 20px;">
          <button class="bag-tab-btn ${!isVault ? 'active' : ''}" data-tab="general" style="flex: 1; padding: 10px; border: none; border-radius: 8px; font-weight: 600; font-size: 0.9rem; font-family: var(--font-ui); background: ${!isVault ? 'var(--bg-card)' : 'transparent'}; color: ${!isVault ? 'var(--text-main)' : 'var(--text-muted)'}; box-shadow: ${!isVault ? '0 2px 8px rgba(0,0,0,0.05)' : 'none'}; cursor: pointer; transition: all 0.2s;">
            General
          </button>
          <button class="bag-tab-btn ${isVault ? 'active' : ''}" data-tab="vault" style="flex: 1; padding: 10px; border: none; border-radius: 8px; font-weight: 600; font-size: 0.9rem; font-family: var(--font-ui); background: ${isVault ? 'var(--bg-card)' : 'transparent'}; color: ${isVault ? 'var(--text-main)' : 'var(--text-muted)'}; box-shadow: ${isVault ? '0 2px 8px rgba(0,0,0,0.05)' : 'none'}; cursor: pointer; transition: all 0.2s; display: flex; justify-content: center; align-items: center; gap: 6px;">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
            The Vault
          </button>
        </div>

        <!-- Search Bar (hidden if locked vault) -->
        ${!isLocked ? `
          <div class="search-input-wrapper" style="margin-bottom: 20px;">
            ${SVG.Search('#64748B')}
            <input type="text" class="search-bar" id="bag-search-field" placeholder="Search Omni AI tags or names..." style="font-family: var(--font-ui);" value="${bagSearchQuery}">
          </div>
        ` : ''}

        <!-- Content Area -->
        ${contentHtml}
      </div>
    </div>
  `;
}

function bindMyBagEvents(state) {
  const closeBtn = document.getElementById('close-bag-btn');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      bagSearchQuery = '';
      AppState.toggleMyBag();
    });
  }

  const tabBtns = document.querySelectorAll('.bag-tab-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const tab = e.currentTarget.dataset.tab;
      bagSearchQuery = ''; // Reset search on tab switch
      AppState.setMyBagTab(tab);
    });
  });

  const searchField = document.getElementById('bag-search-field');
  if (searchField) {
    searchField.addEventListener('input', (e) => {
      bagSearchQuery = e.target.value;
      AppState.notify(); // Re-render to filter
    });
    // Restore focus if searching
    if (bagSearchQuery) {
      searchField.focus();
      const len = searchField.value.length;
      searchField.setSelectionRange(len, len);
    }
  }

  // PIN Pad Logic
  // PIN Pad Logic

  const pinInputs = document.querySelectorAll('.pin-digit');
  pinInputs.forEach((input, index) => {
    input.addEventListener('input', (e) => {
      if (e.target.value.length === 1 && index < pinInputs.length - 1) {
        pinInputs[index + 1].focus();
      }
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && e.target.value.length === 0 && index > 0) {
        pinInputs[index - 1].focus();
      }
    });
  });

  const getPin = () => Array.from(pinInputs).map(i => i.value).join('');

  const setupVaultBtn = document.getElementById('setup-vault-btn');
  if (setupVaultBtn) {
    setupVaultBtn.addEventListener('click', () => {
      const pin = getPin();
      if (pin.length === 4) {
        AppState.setupVault(pin);
      } else {
        alert('Please enter a 4-digit PIN');
      }
    });
  }

  const unlockVaultBtn = document.getElementById('unlock-vault-btn');
  if (unlockVaultBtn) {
    unlockVaultBtn.addEventListener('click', () => {
      const pin = getPin();
      if (pin.length === 4) {
        const success = AppState.unlockVault(pin);
        if (!success) {
          alert('Incorrect PIN');
          pinInputs.forEach(i => i.value = '');
          pinInputs[0].focus();
        }
      }
    });
  }
}


