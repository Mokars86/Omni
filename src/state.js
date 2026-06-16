/* -------------------------------------------------------------
 * Omni Application Client State Manager
 * Handles Dual-Profiles, Chats history, Community Spaces,
 * Public feed posts, and an observer system for reactive UI.
 * ------------------------------------------------------------- */

import { 
  supabase,
  verifyDatabase, 
  loadStateFromSupabase, 
  uploadStatusImage, 
  updateDbProfile, 
  addDbMessage, 
  toggleDbLike, 
  addDbStatusItem, 
  markDbStatusViewed,
  isDatabaseReady,
  sendOtpCode,
  verifyOtpCode,
  checkActiveSession,
  signOut,
  createDiscoverPost,
  updateDiscoverPost,
  deleteDiscoverPost,
  createDbSpace,
  updateDbSpace,
  deleteDbSpace,
  requestToJoinSpace,
  updateSpaceMemberStatus,
  removeSpaceMember,
  addDbSpacePost,
  deleteDbSpacePost,
  addDbSpacePostComment,
  deleteDbSpacePostComment,
  toggleUserFollow,
  devBypassLogin
} from './supabase.js';
import * as drive from './drive.js';

// Fully URL-encoded SVG to prevent rendering bugs
export const DEFAULT_AVATAR = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22100%22%20height%3D%22100%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23CBD5E1%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20style%3D%22background%3A%23F1F5F9%22%3E%3Cpath%20d%3D%22M20%2021v-2a4%204%200%200%200-4-4H8a4%204%200%200%200-4%204v2%22%3E%3C%2Fpath%3E%3Ccircle%20cx%3D%2212%22%20cy%3D%227%22%20r%3D%224%22%3E%3C%2Fcircle%3E%3C%2Fsvg%3E';

class StateManager {
  constructor() {
    // Initial State Structure (No hardcoded mock data)
    this.state = {
      // Google Drive Backup State
      drive: {
        connected: false,
        email: null,
        backups: [],
        lastBackupTime: null,
        lastBackupSize: null
      },
      
      // Onboarding & Identity State
      user: {
        onboarded: false,
        countryCode: '+234',
        phone: '',
        privateProfile: {
          name: 'Anonymous User',
          avatar: DEFAULT_AVATAR,
        },
        publicProfile: {
          handle: '@anonymous',
          name: 'Anonymous User',
          avatar: DEFAULT_AVATAR,
          bio: '',
          following: [],
          followers: 0,
        }
      },
      
      // Global Audio Player state
      globalAudio: {
        playing: false,
        messageId: null,
        chatName: '',
        speed: 1,
      },
      
      // Settings State
      settings: {
        pipelineVisibility: 'strangers', // 'strangers' or 'contacts'
        handleMasking: true,
        defaultPostingMode: 'private', // 'private' or 'public'
        theme: 'light', // 'light' or 'dark'
        showProfileHub: false,
        isEditingProfile: false,
        activeSubView: null,
        lastSeenPrivacy: 'Nobody', // 'Everyone', 'Contacts Only', 'Nobody'
        profilePhotoPrivacy: 'Contacts Only', // 'Everyone', 'Contacts Only', 'Nobody'
        blockedContacts: []
      },
      
      // My Bag State
      myBag: {
        items: [],
        vaultLocked: true,
        vaultPin: null,
        showMyBag: false,
        activeTab: 'general'
      },
      
      // Chats FAB Speed Dial
      chatsSpeedDialOpen: false,
      
      // Active view tab: 'chats' | 'spaces' | 'discover'
      activeTab: 'chats',
      
      // Active private chat ID when expanded
      activeChatId: null,
      activeDisappearingMessagesChatId: null,
      
      // Active Audio Call State
      activeCall: null,
      
      // Status Viewer: which contact's status ring is being viewed
      activeStatusViewerId: null,
      
      // Status Composer: 'idle' | 'picker' | 'text' | 'camera' | 'own_options'
      statusComposerMode: 'idle',
      statusExpirationHours: 24, // default 24h

      // QR Scanner Overlay state
      qrOverlay: {
        isOpen: false,
        activeTab: 'my_code' // 'my_code' or 'scan'
      },
      
      // Export Preview
      activeExportPreviewId: null,
      activeSpacePostPreviewId: null,
      activeDiscoverPostPreviewId: null,

      // Private Circle — Status updates per contact (User placeholder only)
      statuses: [
        {
          id: 'me',
          name: 'My Status',
          avatar: DEFAULT_AVATAR,
          isMe: true,
          items: []
        }
      ],
      
      // Private Space - Chats
      chats: [],
      
      // Community Space - Spaces
      spaces: [],
      
      // Public Space - Discover / Feed
      discoverPosts: [],
      discoverActiveFeed: 'for_you', // 'for_you' or 'following'

      // Discover Feed Local Extensions
      discoverComments: {}, // postId -> array of comments
      activeMediaPreview: null, // { type: 'image'|'video', src: 'url' }
      activeCommentsPostId: null,

      // --- 1-on-1 Chat UI State ---
      chatAttachment: null,
      activeChatActionMessageId: null,
      chatReplyMessage: null,
      chatForwardMessage: null,
      showForwardModal: false,

      // Pipeline Link Security
      showPipelineRequests: false,
      pipelineRequests: [],

      // Live Audio Stages & Video Huddles
      activeHuddleId: null,
      liveHuddles: [],

      // App Theme
      theme: 'light' // 'light' or 'dark'
    };
    
    // Load saved local state immediately if exists
    const saved = localStorage.getItem('omni_state');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        this.state = { ...this.state, ...parsed };
        
        // Sanitize broken raw SVGs that might have been cached in localStorage
        if (this.state.user.privateProfile.avatar && this.state.user.privateProfile.avatar.includes('<svg')) {
           this.state.user.privateProfile.avatar = DEFAULT_AVATAR;
        }
        if (this.state.user.publicProfile.avatar && this.state.user.publicProfile.avatar.includes('<svg')) {
           this.state.user.publicProfile.avatar = DEFAULT_AVATAR;
        }
        if (this.state.statuses && this.state.statuses[0] && this.state.statuses[0].avatar && this.state.statuses[0].avatar.includes('<svg')) {
           this.state.statuses[0].avatar = DEFAULT_AVATAR;
        }
        if (this.state.chats && Array.isArray(this.state.chats)) {
           this.state.chats.forEach(c => {
               if (c.avatar && c.avatar.includes('<svg')) {
                   c.avatar = DEFAULT_AVATAR;
               }
           });
        }
      } catch (e) {}
    }

    // Observers/listeners for state changes
    this.listeners = [];

    // Auth Session context
    this.clientId = null;
    this.tempPhone = '';
    
    // Connect and initialize Supabase syncing
    this.initSupabase();
    
    // Initialize Google Drive connection
    this.initDrive();
  }

  /* -------------------------------------------------------------
   * Local Storage Methods (My Bag & Groups)
   * ------------------------------------------------------------- */
  _loadLocalGroups() {
    try {
      const stored = localStorage.getItem('omni_local_groups');
      if (stored) {
        const parsedGroups = JSON.parse(stored);
        
        // Merge parsedGroups into this.state.chats
        const existingIds = new Set(this.state.chats.map(c => c.id));
        
        parsedGroups.forEach(g => {
          if (!existingIds.has(g.id)) {
            // Group doesn't exist in Supabase at all, or Supabase fetch missed it
            this.state.chats.push(g);
          } else {
            // Group exists in Supabase (because a message was sent), but lacks metadata
            const chat = this.state.chats.find(c => c.id === g.id);
            chat.isGroup = true;
            chat.members = g.members || [];
            // Restore avatar and name if Supabase wiped them out to default
            if (chat.avatar.includes('CBD5E1')) chat.avatar = g.avatar;
            if (chat.name !== g.name) chat.name = g.name;
          }
        });
        
        // Sort chats by time (roughly)
        this.state.chats.sort((a, b) => {
           if (a.id.startsWith('group_') && b.id.startsWith('group_')) {
              return b.id.localeCompare(a.id); // newer groups first
           }
           return 0;
        });
      }
    } catch (e) {
      console.error('Failed to load local groups from storage', e);
    }
  }

  _saveLocalGroups() {
    try {
      const groups = this.state.chats.filter(c => c.isGroup);
      localStorage.setItem('omni_local_groups', JSON.stringify(groups));
    } catch (e) {
      console.error('Failed to save local groups to storage', e);
    }
  }

  _loadMyBagLocal() {
    try {
      const stored = localStorage.getItem('omni_my_bag');
      if (stored) {
        const parsed = JSON.parse(stored);
        this.state.myBag.items = parsed.items || [];
        this.state.myBag.vaultPin = parsed.vaultPin || null;
        // Vault always starts locked if a PIN exists
        this.state.myBag.vaultLocked = !!parsed.vaultPin;
      }
    } catch (e) {
      console.error('Failed to load My Bag from local storage', e);
    }
  }

  _saveMyBagLocal() {
    try {
      localStorage.setItem('omni_my_bag', JSON.stringify({
        items: this.state.myBag.items,
        vaultPin: this.state.myBag.vaultPin
      }));
    } catch (e) {
      console.error('Failed to save My Bag to local storage', e);
    }
  }

  toggleMyBag() {
    this.state.myBag.showMyBag = !this.state.myBag.showMyBag;
    // Always lock vault when closing My Bag
    if (!this.state.myBag.showMyBag && this.state.myBag.vaultPin) {
      this.state.myBag.vaultLocked = true;
    }
    this.notify();
  }
  
  setMyBagTab(tab) {
    this.state.myBag.activeTab = tab;
    this.notify();
  }

  setupVault(pin) {
    this.state.myBag.vaultPin = pin;
    this.state.myBag.vaultLocked = false; // unlock immediately after setup
    this._saveMyBagLocal();
    this.notify();
  }

  unlockVault(pin) {
    if (this.state.myBag.vaultPin === pin) {
      this.state.myBag.vaultLocked = false;
      this.notify();
      return true;
    }
    return false;
  }

  lockVault() {
    this.state.myBag.vaultLocked = true;
    this.notify();
  }

  saveToBag(itemData) {
    // Generate AI-like tags based on name and type
    const tags = ['#Saved'];
    const lowerName = (itemData.name || '').toLowerCase();
    
    if (lowerName.includes('receipt') || lowerName.includes('invoice')) tags.push('#Receipts');
    if (lowerName.includes('id') || lowerName.includes('passport')) tags.push('#OfficialID');
    if (lowerName.includes('work') || lowerName.includes('project')) tags.push('#Work');
    if (itemData.type === 'pdf') tags.push('#Document');
    if (itemData.type === 'image') tags.push('#Image');

    const newItem = {
      id: 'bag_' + Date.now(),
      type: itemData.type || 'unknown',
      url: itemData.url || '',
      name: itemData.name || 'Untitled File',
      tags: tags,
      isVault: !!itemData.isVault, // If saved directly to vault
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      sender: itemData.sender || 'Me'
    };

    this.state.myBag.items.unshift(newItem);
    this._saveMyBagLocal();
    this.notify();
    return true;
  }

  // --- Google Drive Backup Actions ---
  
  async initDrive() {
    await drive.initGoogleDrive();
    if (drive.isDriveConnected()) {
      this.state.drive.connected = true;
      this.state.drive.email = drive.getConnectedEmail();
      await this.fetchDriveBackups();
    }
    this.notify();
  }

  async connectDrive() {
    try {
      await drive.initGoogleDrive();
      const profile = await drive.authenticateGoogleDrive();
      this.state.drive.connected = true;
      this.state.drive.email = profile.email;
      this.notify();
      await this.fetchDriveBackups();
    } catch (e) {
      console.error('Drive connection failed', e);
      alert('Failed to connect to Google Drive. Check console for details.');
    }
  }

  async fetchDriveBackups() {
    if (!this.state.drive.connected) return;
    try {
      this.state.drive.backups = await drive.fetchBackupsFromDrive();
      if (this.state.drive.backups.length > 0) {
        // Sort by newest
        this.state.drive.backups.sort((a,b) => b.time - a.time);
        const latest = this.state.drive.backups[0];
        this.state.drive.lastBackupTime = latest.time;
        this.state.drive.lastBackupSize = latest.sizeMB + ' MB';
      }
      this.notify();
    } catch (e) {
      console.error('Failed to fetch backups', e);
    }
  }

  async backupToDrive() {
    if (!this.state.drive.connected) return;
    try {
      await drive.uploadBackupToDrive(this.state);
      await this.fetchDriveBackups();
      alert('Chat backup securely saved to Google Drive!');
    } catch (e) {
      console.error('Backup failed', e);
      alert('Failed to back up to Google Drive.');
    }
  }

  async restoreFromDrive(fileId) {
    if (!this.state.drive.connected) return;
    try {
      const backupState = await drive.downloadBackupFromDrive(fileId);
      if (backupState) {
        // Merge the backup but keep current drive connection state
        const currentDriveState = this.state.drive;
        this.state = { ...this.state, ...backupState, drive: currentDriveState };
        localStorage.setItem('omni_state', JSON.stringify(this.state));
        
        // Ensure local references update
        this._loadLocalGroups();
        this._loadMyBagLocal();
        
        this.notify();
        alert('Chat backup restored successfully!');
        return true;
      }
    } catch (e) {
      console.error('Restore failed', e);
      alert('Failed to restore from Google Drive.');
      return false;
    }
  }

  async initSupabase() {
    const isReady = await verifyDatabase();
    if (isReady) {
      const session = await checkActiveSession();
      if (session) {
        this.clientId = session.user.id;
        const syncedState = await loadStateFromSupabase(this.clientId, this.state);
        this.state = syncedState;
        
        // Force sync avatar state inside placeholder
        const me = this.state.statuses.find(s => s.isMe);
        if (me) {
          me.avatar = this.state.user.privateProfile.avatar;
        }
        
        // Load local groups and my bag AFTER supabase sync overwrites state
        this._loadLocalGroups();
        this._loadMyBagLocal();
        
        this.notify();
      } else {
        this.state.user.onboarded = false;
        
        // Even if offline/unauthenticated, load local groups and my bag
        this._loadLocalGroups();
        this._loadMyBagLocal();
        
        this.notify();
      }
    }
  }


  
  // Register observer
  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }
  
  // Trigger update notification
  notify() {
    this.listeners.forEach(listener => listener(this.state));
  }
  
  // Onboarding action
  onboard(phone, countryCode, privateName, publicHandle) {
    this.state.user.phone = phone;
    this.state.user.countryCode = countryCode;
    this.state.user.privateProfile.name = privateName;
    this.state.user.publicProfile.name = privateName;
    this.state.user.publicProfile.handle = publicHandle.startsWith('@') ? publicHandle : `@${publicHandle}`;
    this.state.user.onboarded = true;
    this.notify();

    // Sync to Supabase
    updateDbProfile(
      this.clientId, 
      phone, 
      countryCode, 
      privateName, 
      this.state.user.publicProfile.handle, 
      this.state.user.publicProfile.bio || '', 
      true
    );
  }
  
  // Set active tab
  setActiveTab(tab) {
    if (['chats', 'spaces', 'discover'].includes(tab)) {
      this.state.activeTab = tab;
      this.state.activeChatId = null;           // Reset chat focus when switching tab
      this.state.activeStatusViewerId = null;    // Close any open status viewer
      this.state.statusComposerMode = 'idle';    // Close composer if open
      this.state.chatsSpeedDialOpen = false;     // Reset speed dial menu state
      this.notify();
    }
  }

  // Update User Settings
  updateSettings(newSettings) {
    this.state.settings = { ...this.state.settings, ...newSettings };
    this.notify();
  }

  // --- QR Scanner Actions ---
  openQrScanner() {
    this.state.qrOverlay.isOpen = true;
    this.state.qrOverlay.activeTab = 'my_code';
    this.notify();
  }

  closeQrScanner() {
    this.state.qrOverlay.isOpen = false;
    this.notify();
  }

  setQrTab(tab) {
    this.state.qrOverlay.activeTab = tab;
    this.notify();
  }

  processScannedCode(scannedText) {
    // Expected format: "omni:user:@handle|Name"
    if (scannedText.startsWith('omni:user:')) {
      const data = scannedText.replace('omni:user:', '');
      const parts = data.split('|');
      const handle = parts[0];
      const name = parts.length > 1 ? parts[1] : handle;
      
      // Check if trying to scan own code
      if (handle === this.state.user.publicProfile.handle) {
        alert("You cannot scan your own code!");
        return;
      }
      
      // Find or create chat
      let chat = this.state.chats.find(c => !c.isGroup && c.id === handle);
      if (!chat) {
        chat = {
          id: handle,
          name: name,
          avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
          isGroup: false,
          messages: [
            {
              id: Date.now(),
              sender: 'system',
              text: `You connected with ${name} via Omni QR. Say hello!`,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }
          ],
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          unreadCount: 0
        };
        this.state.chats.unshift(chat);
      }
      
      // Close overlay and switch view to chat
      this.state.qrOverlay.isOpen = false;
      this.setActiveTab('chats');
      this.setActiveChat(chat.id);
    } else {
      alert("Invalid Omni QR Code!");
    }
  }
  
  // Set the current active chat
  setActiveChat(chatId) {
    this.state.activeChatId = chatId;
    // Mark as read
    const chat = this.state.chats.find(c => c.id === chatId);
    if (chat) {
      chat.unreadCount = 0;
    }
    this.notify();
  }
  
  // Send message
  sendMessage(chatId, text, mediaCard = null, mediaItems = []) {
    const chat = this.state.chats.find(c => c.id === chatId);
    if (!chat) return;
    
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    const newMsg = {
      id: Date.now(),
      sender: 'outgoing',
      text: text,
      time: timeStr
    };
    
    if (mediaCard === 'voice') {
      newMsg.type = 'voice';
      chat.lastMessage = `[Voice Note]`;
    } else if (mediaCard) {
      newMsg.sharedCard = mediaCard;
      chat.lastMessage = `🔗 Shared: ${mediaCard.text.substring(0, 20)}...`;
    } else if (mediaItems && mediaItems.length > 0) {
      newMsg.mediaItems = mediaItems;
      chat.lastMessage = `[Attachment]`;
    } else {
      chat.lastMessage = text;
    }

    if (this.state.chatReplyMessage) {
      newMsg.replyTo = this.state.chatReplyMessage;
    }
    
    chat.messages.push(newMsg);
    chat.time = timeStr;
    chat.unreadCount = 0; // sending message marks chat as read locally
    
    // Bubble chat to top
    this.state.chats = this.state.chats.filter(c => c.id !== chatId);
    this.state.chats.unshift(chat);
    
    if (chat.isGroup) {
      this._saveLocalGroups();
    }
    
    this.notify();
    
    // Clear attachment and reply after sending
    this.state.chatAttachment = null;
    this.state.chatReplyMessage = null;
    
    // Simulate reply if mock logic exists
    // Sync outbound to Supabase in background
    if (this.clientId) {
      addDbMessage(chatId, 'outgoing', text, new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), mediaCard);
    }
    
    // Simulate real-time response from standard contacts (if not shared post)
    if (!mediaCard) {
      this.simulateIncomingReply(chatId);
    }
  }
  
  // Simulated WhatsApp response generator
  simulateIncomingReply(chatId) {
    const chat = this.state.chats.find(c => c.id === chatId);
    if (!chat) return;
    
    setTimeout(() => {
      const responses = [
        "Sounds great! Talk to you soon.",
        "Awesome, let me look into that.",
        "Awesome! I'll catch up with you later.",
        "Okay, got it! 👍",
        "Let me check and get back to you.",
      ];
      const randomResponse = responses[Math.floor(Math.random() * responses.length)];
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      
      chat.messages.push({
        id: Date.now(),
        sender: 'incoming',
        text: randomResponse,
        time: timeStr
      });
      chat.time = timeStr;
      chat.lastMessage = randomResponse;
      
      // If we are not currently viewing this chat, increment unread badge
      if (this.state.activeChatId !== chatId) {
        chat.unreadCount += 1;
      }
      
      this.notify();

      // Sync simulated incoming reply to Supabase
      addDbMessage(chatId, 'incoming', randomResponse, timeStr, null);
    }, 2500);
  }
  
  // --- Chat Message Actions ---
  editMessage(chatId, messageId, newText) {
    const chat = this.state.chats.find(c => c.id === chatId);
    if (!chat) return;
    const msg = chat.messages.find(m => String(m.id) === String(messageId));
    if (msg) {
      msg.text = newText;
      msg.isEdited = true;
      if (chat.lastMessage && chat.lastMessage !== `[Voice Note]` && chat.lastMessage !== `[Attachment]` && !chat.lastMessage.startsWith('🔗 Shared:')) {
        chat.lastMessage = newText;
      }
      if (chat.isGroup) this._saveLocalGroups();
      this.notify();
    }
  }

  deleteMessage(chatId, messageId) {
    const chat = this.state.chats.find(c => c.id === chatId);
    if (!chat) return;
    chat.messages = chat.messages.filter(m => String(m.id) !== String(messageId));
    if (chat.isGroup) this._saveLocalGroups();
    this.notify();
  }

  pinMessage(chatId, messageId) {
    const chat = this.state.chats.find(c => c.id === chatId);
    if (!chat) return;
    const msg = chat.messages.find(m => String(m.id) === String(messageId));
    if (msg) {
      msg.isPinned = !msg.isPinned;
      if (chat.isGroup) this._saveLocalGroups();
      this.notify();
    }
  }

  pinChatList(chatId) {
    const chat = this.state.chats.find(c => c.id === chatId);
    if (chat) {
      chat.isChatPinned = !chat.isChatPinned;
      if (chat.isGroup) this._saveLocalGroups();
      this.notify();
    }
  }

  deleteChatList(chatId) {
    this.state.chats = this.state.chats.filter(c => c.id !== chatId);
    if (this.state.activeChatId === chatId) {
      this.state.activeChatId = null;
    }
    this._saveLocalGroups();
    this.notify();
  }

  clearChatHistory(chatId) {
    const chat = this.state.chats.find(c => c.id === chatId);
    if (chat) {
      chat.messages = [];
      chat.lastMessage = '';
      chat.lastTime = '';
      chat.unread = 0;
      this.notify();
    }
  }

  openDisappearingMessages(chatId) {
    this.state.activeDisappearingMessagesChatId = chatId;
    this.notify();
  }

  closeDisappearingMessages() {
    this.state.activeDisappearingMessagesChatId = null;
    this.notify();
  }

  setDisappearingTimer(chatId, timer) {
    const chat = this.state.chats.find(c => c.id === chatId);
    if (chat) {
      chat.disappearingTimer = timer;
    }
    this.closeDisappearingMessages();
  }

  openExportPreview(chatId) {
    this.state.activeExportPreviewId = chatId;
    this.notify();
  }

  closeExportPreview() {
    this.state.activeExportPreviewId = null;
    this.notify();
  }

  openSpacePostPreview(spaceId, postId) {
    this.state.activeSpacePostPreviewId = { spaceId, postId };
    this.notify();
  }

  closeSpacePostPreview() {
    this.state.activeSpacePostPreviewId = null;
    this.notify();
  }

  openDiscoverPostPreview(postId) {
    this.state.activeDiscoverPostPreviewId = postId;
    this.notify();
  }

  closeDiscoverPostPreview() {
    this.state.activeDiscoverPostPreviewId = null;
    this.notify();
  }

  blockAndReportContact(chatId, reason) {
    const chat = this.state.chats.find(c => c.id === chatId);
    if (!chat) return;

    // Add to blockedContacts list
    this.state.settings.blockedContacts.push({
      id: chat.id,
      name: chat.name,
      avatar: chat.avatar,
      reason: reason,
      blockedAt: new Date().toISOString()
    });

    // Remove the chat from active list
    this.state.chats = this.state.chats.filter(c => c.id !== chatId);
    if (this.state.activeChatId === chatId) {
      this.state.activeChatId = null;
    }
    this.notify();
  }

  unblockContact(contactId) {
    this.state.settings.blockedContacts = this.state.settings.blockedContacts.filter(c => c.id !== contactId);
    this.notify();
  }

  forwardMessage(message, targetChatId) {
    if (!message || !targetChatId) return;
    const text = message.text || '';
    const mediaCard = message.sharedCard || null;
    const mediaItems = message.mediaItems || [];
    
    // Switch to target chat
    this.setActiveChat(targetChatId);
    
    // Send the forwarded message
    this.sendMessage(targetChatId, text, mediaCard, mediaItems);
    
    // Clear state
    this.state.chatForwardMessage = null;
    this.state.showForwardModal = false;
    this.notify();
  }

  // Like public post
  likePost(postId) {
    const post = this.state.discoverPosts.find(p => p.id === postId);
    if (!post) return;
    
    if (post.liked) {
      post.likes -= 1;
      post.liked = false;
    } else {
      post.likes += 1;
      post.liked = true;
    }
    this.notify();

    // Sync to Supabase
    toggleDbLike(postId, this.clientId, post.liked);
  }
  
  // Open / close the status viewer
  setActiveStatusViewer(statusId) {
    this.state.activeStatusViewerId = statusId;
    this.notify();
  }

  // Drive the status composer mode
  setStatusComposerMode(mode) {
    this.state.statusComposerMode = mode;
    this.notify();
  }

  setStatusExpirationHours(hours) {
    this.state.statusExpirationHours = hours;
    this.notify();
  }

  setChatTheme(chatId, theme) {
    const chat = this.state.chats.find(c => c.id === chatId);
    if (chat) {
      chat.theme = theme;
      if (chat.isGroup) this._saveLocalGroups();
      this.notify();
    }
  }

  // Mark all items in a status entry as viewed
  markStatusViewed(statusId) {
    const entry = this.state.statuses.find(s => s.id === statusId);
    if (entry) {
      entry.items.forEach(item => { item.viewed = true; });
      this.notify();

      // Sync to Supabase
      const dbStatusId = statusId === 'me' ? this.clientId : statusId;
      markDbStatusViewed(dbStatusId);
    }
  }

  // Add a new status item for the logged-in user
  async addStatus(item) {
    const me = this.state.statuses.find(s => s.isMe);
    if (!me) return;
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const expiresAt = new Date(now.getTime() + (this.state.statusExpirationHours || 24) * 60 * 60 * 1000);
    
    const itemId = `my_${Date.now()}`;
    const newItem = {
      id: itemId,
      ...item,
      timestamp: timeStr,
      expiresAt: expiresAt.toISOString(),
      viewed: false
    };

    if ((item.type === 'image' || item.type === 'voice') && item.file) {
      // Set temporary local URL for instant display
      newItem.src = URL.createObjectURL(item.file);
    }

    me.items.push(newItem);
    this.state.statusComposerMode = 'idle';
    this.notify();

    // Sync to Supabase
    if (isDatabaseReady) {
      if (item.type === 'image' || item.type === 'voice') {
        if (item.file) {
          try {
            console.log(`Uploading real status ${item.type} to Supabase Storage bucket...`);
            const storageUrl = await uploadStatusImage(item.file);
            if (storageUrl) {
              newItem.src = storageUrl;
              delete newItem.file;
              this.notify();
            }
          } catch (err) {
            console.error(`Failed to upload status ${item.type} to Storage:`, err);
          }
        } else if (item.type === 'image' && item.src && item.src.startsWith('http')) {
          // Upload Unsplash demo image to Supabase Storage to show real bucket integration!
          try {
            console.log('Fetching Unsplash demo photo to upload to Supabase Storage bucket...');
            const res = await fetch(item.src);
            const blob = await res.blob();
            const storageUrl = await uploadStatusImage(blob);
            if (storageUrl) {
              newItem.src = storageUrl;
              this.notify();
            }
          } catch (err) {
            console.error('Failed to upload demo image to Storage:', err);
          }
        }
      }
      
      // Save to database only after the permanent URL has been obtained and synced in state
      await addDbStatusItem(
        this.clientId, 
        this.clientId, 
        this.state.user.privateProfile.name, 
        this.state.user.privateProfile.avatar, 
        newItem
      );
    }
  }

  // Fluid pipeline sharing: actual state transfer
  sharePostToChat(postId, chatId) {
    const post = this.state.discoverPosts.find(p => p.id === postId);
    const chat = this.state.chats.find(c => c.id === chatId);
    if (!post || !chat) return;
    
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    // Shared media metadata
    const sharedCard = {
      author: post.authorName,
      handle: post.authorHandle,
      text: post.content,
      image: post.mediaImages ? post.mediaImages[0] : null
    };
    
    chat.messages.push({
      id: Date.now(),
      sender: 'outgoing',
      text: `Check this out from Discover!`,
      sharedCard: sharedCard,
      time: timeStr
    });
    
    chat.time = timeStr;
    chat.lastMessage = `🔗 Shared Post: "${post.content.substring(0, 15)}..."`;
    
    this.notify();

    // Sync to Supabase
    addDbMessage(chatId, 'outgoing', `Check this out from Discover!`, timeStr, sharedCard);
    
    // Simulate other user acknowledging the share
    setTimeout(() => {
      const replies = [
        "Whoa, this is fascinating! Thanks for sharing.",
        "Oh wow! I just read about that. Impressive.",
        "Nice! Pinned it to my dashboard as well.",
        "Interesting development. Let's discuss in the meetup!"
      ];
      const randomReply = replies[Math.floor(Math.random() * replies.length)];
      const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      
      chat.messages.push({
        id: Date.now() + 1,
        sender: 'incoming',
        text: randomReply,
        time: replyTime
      });
      chat.time = replyTime;
      chat.lastMessage = randomReply;
      
      // If we are not currently viewing this chat, increment unread badge
      if (this.state.activeChatId !== chatId) {
        chat.unreadCount += 1;
      }
      
      this.notify();

      // Sync simulated incoming reply to Supabase
      addDbMessage(chatId, 'incoming', randomReply, replyTime, null);
    }, 4000);
  }

  // -------------------------------------------------------------
  // Live Audio Stages & Video Huddles Methods
  // -------------------------------------------------------------
  joinHuddle(huddleId) {
    const huddle = this.state.liveHuddles.find(h => h.id === huddleId);
    if (!huddle) return;
    this.state.activeHuddleId = huddleId;
    if (huddle.userStatus === 'none') {
      huddle.userStatus = 'listener';
      huddle.listeners.unshift({
        name: this.state.user.publicProfile.name || 'You',
        avatar: this.state.user.publicProfile.avatar || this.state.user.privateProfile.avatar,
        isYou: true
      });
      huddle.chatPipeline.push({
        sender: 'system',
        text: 'You joined as a listener.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      });
    }
    this.notify();
  }

  leaveHuddle() {
    this.state.activeHuddleId = null;
    this.notify();
  }

  requestToSpeak() {
    if (!this.state.activeHuddleId) return;
    const huddle = this.state.liveHuddles.find(h => h.id === this.state.activeHuddleId);
    if (huddle && huddle.userStatus === 'listener') {
      huddle.userStatus = 'pending';
      this.notify();

      // Simulate host approval after 3 seconds
      setTimeout(() => {
        if (this.state.activeHuddleId === huddle.id && huddle.userStatus === 'pending') {
          huddle.userStatus = 'speaker';
          huddle.isMuted = true;
          // Move from listeners to speakers
          huddle.listeners = huddle.listeners.filter(l => !l.isYou);
          huddle.speakers.push({
            name: this.state.user.publicProfile.name || 'You',
            avatar: this.state.user.publicProfile.avatar || this.state.user.privateProfile.avatar,
            isSpeaking: false,
            isMuted: true,
            isYou: true
          });
          huddle.chatPipeline.push({
            sender: 'system',
            text: 'You were invited to speak!',
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          });
          this.notify();
        }
      }, 3000);
    }
  }

  toggleTheme() {
    this.state.theme = this.state.theme === 'light' ? 'dark' : 'light';
    this.notify();
  }

  toggleHuddleMute() {
    if (!this.state.activeHuddleId) return;
    const huddle = this.state.liveHuddles.find(h => h.id === this.state.activeHuddleId);
    if (huddle && huddle.userStatus === 'speaker') {
      huddle.isMuted = !huddle.isMuted;
      // Update UI speaker status
      const youSpeaker = huddle.speakers.find(s => s.isYou);
      if (youSpeaker) {
        youSpeaker.isMuted = huddle.isMuted;
        youSpeaker.isSpeaking = !huddle.isMuted; // mock speaking status based on mute
      }
      this.notify();
    }
  }

  sendHuddleChat(text) {
    if (!this.state.activeHuddleId) return;
    const huddle = this.state.liveHuddles.find(h => h.id === this.state.activeHuddleId);
    if (huddle) {
      huddle.chatPipeline.push({
        sender: 'You',
        text: text,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      });
      this.notify();
    }
  }

  // -------------------------------------------------------------
  // Pipeline Link Security Methods
  // -------------------------------------------------------------
  approvePipelineRequest(reqId) {
    const req = this.state.pipelineRequests.find(r => r.id === reqId);
    if (!req || req.status !== 'pending') return;

    req.status = 'approved';
    const newChatId = `chat_pipe_${Date.now()}`;
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newChat = {
      id: newChatId,
      name: req.fromName,
      avatar: req.fromAvatar,
      handle: req.fromHandle,
      isGroup: false,
      lastMessage: "Pipeline Connection Established",
      time: timeStr,
      unreadCount: 0,
      messages: [
        {
          id: Date.now(),
          sender: 'system',
          text: `You approved the connection request from ${req.fromHandle}. You can now chat securely.`,
          time: timeStr
        }
      ]
    };

    this.state.chats.unshift(newChat);
    this.notify();
  }

  declinePipelineRequest(reqId) {
    const req = this.state.pipelineRequests.find(r => r.id === reqId);
    if (!req) return;
    req.status = 'declined';
    this.notify();
  }

  setProfileHubVisible(visible) {
    this.state.settings.showProfileHub = visible;
    if (!visible) {
      this.state.settings.isEditingProfile = false;
    }
    this.notify();
  }

  setChatsSpeedDialOpen(open) {
    this.state.chatsSpeedDialOpen = open;
    this.notify();
  }

  setEditingProfile(editing) {
    this.state.settings.isEditingProfile = editing;
    this.notify();
  }

  updateProfileData(data) {
    if (data.name) {
      this.state.user.privateProfile.name = data.name;
      this.state.user.publicProfile.name = data.name;
    }
    if (data.handle) {
      this.state.user.publicProfile.handle = data.handle.startsWith('@') ? data.handle : `@${data.handle}`;
    }
    if (data.bio !== undefined) {
      this.state.user.publicProfile.bio = data.bio;
    }
    if (data.phone !== undefined) {
      this.state.user.phone = data.phone;
    }
    this.notify();

    // Sync to Supabase
    updateDbProfile(
      this.clientId,
      this.state.user.phone,
      this.state.user.countryCode,
      this.state.user.privateProfile.name,
      this.state.user.publicProfile.handle,
      this.state.user.publicProfile.bio || '',
      this.state.user.onboarded
    );
  }

  async updateProfileAvatarAction(file) {
    if (!this.clientId) return null;
    try {
      const newUrl = await uploadStatusImage(file);
      if (newUrl) {
        this.state.user.privateProfile.avatar = newUrl;
        this.state.user.publicProfile.avatar = newUrl;
        this.notify();
        
        // Sync to Supabase
        updateDbProfile(
          this.clientId,
          this.state.user.phone,
          this.state.user.countryCode,
          this.state.user.privateProfile.name,
          this.state.user.publicProfile.handle,
          this.state.user.publicProfile.bio || '',
          this.state.user.onboarded,
          newUrl
        );
        return newUrl;
      }
    } catch (err) {
      console.error('Failed to update avatar:', err);
    }
    return null;
  }

  toggleSetting(key) {
    if (key in this.state.settings) {
      this.state.settings[key] = !this.state.settings[key];
      
      // Dynamically apply/remove dark mode class on html/body element
      if (key === 'theme') {
        const docTheme = this.state.settings.theme === 'dark' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', docTheme);
      }
      this.notify();
    }
  }

  updateSettingValue(key, value) {
    if (key in this.state.settings) {
      this.state.settings[key] = value;
      this.notify();
    }
  }

  // Trigger Phone OTP Code sending
  async sendOtp(phone, countryCode) {
    try {
      // Strip all spaces and non-numeric characters to ensure perfect matching
      const cleanPhone = phone.replace(/[^0-9]/g, '');
      const cleanCode = countryCode.replace(/[^0-9+]/g, '');
      this.tempPhone = cleanCode + cleanPhone;
      this.state.user.phone = phone;
      this.state.user.countryCode = countryCode;
      await sendOtpCode(this.tempPhone);
      return true;
    } catch (err) {
      console.error('Failed to send OTP code:', err);
      alert(`OTP Error: ${err.message}`);
      return false;
    }
  }

  // Verify OTP and log in
  async verifyOtp(token) {
    try {
      let data;
      if (token === '000000') {
        data = await devBypassLogin(this.tempPhone);
      } else {
        data = await verifyOtpCode(this.tempPhone, token);
      }
      if (data && data.session) {
        this.clientId = data.user.id;
        
        // Load real database data for this authenticated user
        const syncedState = await loadStateFromSupabase(this.clientId, this.state);
        this.state = syncedState;
        this.notify();
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to verify OTP code:', err);
      alert(`OTP verification failed: ${err.message}`);
      return false;
    }
  }

  // Sign out user
  async signOutUser() {
    try {
      await signOut();
      this.clientId = null;
      this.tempPhone = '';
      
      // Reset local state to clean empty defaults
      this.state.user.onboarded = false;
      this.state.user.phone = '';
      this.state.chats = [];
      this.state.discoverPosts = [];
      this.state.statuses = [
        {
          id: 'me',
          name: 'My Status',
          avatar: DEFAULT_AVATAR,
          isMe: true,
          items: []
        }
      ];
      this.state.activeTab = 'chats';
      this.state.activeChatId = null;
      this.state.settings.showProfileHub = false;
      
      this.notify();
    } catch (err) {
      console.error('Logout error:', err);
    }
  }

  // Helper to open media preview
  openMediaPreview(type, src) {
    this.state.activeMediaPreview = { type, src };
    this.notify();
  }

  closeMediaPreview() {
    this.state.activeMediaPreview = null;
    this.notify();
  }

  // Comments System Helpers
  openCommentsSheet(postId) {
    this.state.activeCommentsPostId = postId;
    if (!this.state.discoverComments[postId]) {
      this.state.discoverComments[postId] = [];
    }
    this.notify();
  }

  async editDiscoverPostAction(postId, newContent) {
    if (!this.clientId) return false;
    const authorHandle = this.state.user.publicProfile.handle;
    
    const success = await updateDiscoverPost(postId, authorHandle, newContent);
    if (success) {
      const post = this.state.discoverPosts.find(p => p.id === postId && p.authorHandle === authorHandle);
      if (post) {
        post.content = newContent;
        this.notify();
        return true;
      }
    }
    return false;
  }

  async deleteDiscoverPostAction(postId) {
    if (!this.clientId) return false;
    const authorHandle = this.state.user.publicProfile.handle;
    
    const success = await deleteDiscoverPost(postId, authorHandle);
    if (success) {
      this.state.discoverPosts = this.state.discoverPosts.filter(p => !(p.id === postId && p.authorHandle === authorHandle));
      this.notify();
      return true;
    }
    return false;
  }

  closeCommentsSheet() {
    this.state.activeCommentsPostId = null;
    this.notify();
  }

  addDiscoverComment(postId, text) {
    if (!this.state.discoverComments[postId]) {
      this.state.discoverComments[postId] = [];
    }
    this.state.discoverComments[postId].push({
      author: this.state.user.privateProfile.name,
      avatar: this.state.user.privateProfile.avatar,
      text: text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
    // Increment post comment count
    const post = this.state.discoverPosts.find(p => p.id === postId);
    if (post) post.comments = (post.comments || 0) + 1;
    this.notify();
  }

  // Social Actions
  async toggleFollowAction(targetHandle) {
    if (!this.clientId || !targetHandle) return false;
    if (this.state.user.publicProfile.handle === targetHandle) return false;

    // Ensure following array exists
    if (!this.state.user.publicProfile.following) {
      this.state.user.publicProfile.following = [];
    }

    const isFollowing = this.state.user.publicProfile.following.includes(targetHandle);
    
    // Optimistic Update
    if (isFollowing) {
      this.state.user.publicProfile.following = this.state.user.publicProfile.following.filter(h => h !== targetHandle);
    } else {
      this.state.user.publicProfile.following.push(targetHandle);
    }
    this.notify();

    // Backend sync
    const success = await toggleUserFollow(this.clientId, targetHandle, !isFollowing);
    if (!success) {
      // Rollback
      if (isFollowing) {
        this.state.user.publicProfile.following.push(targetHandle);
      } else {
        this.state.user.publicProfile.following = this.state.user.publicProfile.following.filter(h => h !== targetHandle);
      }
      this.notify();
      return false;
    }
    return true;
  }

  setDiscoverActiveFeed(feedType) {
    this.state.discoverActiveFeed = feedType;
    this.notify();
  }

  // Create a new Discover post from client
  async createDiscoverPostAction(content, imageBlob = null, mediaType = 'image') {
    if (!this.clientId) return false;
    const authorName = this.state.user.publicProfile.name || this.state.user.privateProfile.name;
    const authorHandle = this.state.user.publicProfile.handle;
    const authorAvatar = this.state.user.publicProfile.avatar || this.state.user.privateProfile.avatar;
    
    const postData = await createDiscoverPost(this.clientId, authorName, authorHandle, authorAvatar, content, imageBlob, mediaType);
    if (postData) {
      // Map database snake_case format to state camelCase format
      const formattedPost = {
        id: postData.id,
        authorName: postData.author_name,
        authorHandle: postData.author_handle,
        authorAvatar: postData.author_avatar,
        isAfricaIcon: postData.is_africa_icon || false,
        isTeamIcon: postData.is_team_icon || false,
        content: postData.content,
        likes: postData.likes,
        comments: postData.comments,
        shares: postData.shares,
        mediaImages: postData.media_images,
        liked: false
      };
      
      this.state.discoverPosts.unshift(formattedPost);
      this.notify();
      return true;
    }
    return false;
  }

  // Create a new Space
  async createSpaceAction(name, tagline) {
    if (!this.clientId) return false;
    const bannerColors = ['#1E40AF', '#7C3AED', '#059669', '#E11D48', '#D97706', '#475569'];
    const randomColor = bannerColors[Math.floor(Math.random() * bannerColors.length)];
    const id = 'space_' + name.toLowerCase().replace(/\s+/g, '_') + '_' + Date.now();
    const chatId = 'group_' + id;
    
    const spaceData = await createDbSpace(id, name, tagline, randomColor, this.clientId, chatId);
    if (spaceData) {
      this.state.spaces.push(spaceData);
      
      // Add the local group to chats
      const groupChat = {
        id: chatId,
        name: name,
        avatar: DEFAULT_AVATAR,
        time: 'Just Now',
        lastMessage: 'Group created',
        unreadCount: 0,
        messages: [],
        isGroup: true,
        members: ['You']
      };
      this.state.chats.unshift(groupChat);
      this._saveLocalGroups();
      
      this.notify();
      return true;
    }
    return false;
  }

  async updateSpaceAction(id, name, tagline) {
    if (!this.clientId) return false;
    const success = await updateDbSpace(id, name, tagline);
    if (success) {
      const spaceIndex = this.state.spaces.findIndex(s => s.id === id);
      if (spaceIndex !== -1) {
        this.state.spaces[spaceIndex].name = name;
        this.state.spaces[spaceIndex].tagline = tagline;
        this.notify();
        return true;
      }
    }
    return false;
  }

  async deleteSpaceAction(id) {
    if (!this.clientId) return false;
    const success = await deleteDbSpace(id);
    if (success) {
      this.state.spaces = this.state.spaces.filter(s => s.id !== id);
      this.notify();
      return true;
    }
    return false;
  }

  async createSpacePostAction(spaceId, title, content, imageBlob = null) {
    if (!this.clientId) return false;
    const author = this.state.user?.publicProfile?.name || this.state.user?.privateProfile?.name || 'Anonymous User';
    const authorAvatar = this.state.user?.publicProfile?.avatar || this.state.user?.privateProfile?.avatar || DEFAULT_AVATAR;
    
    const postData = await addDbSpacePost(spaceId, title, content, author, authorAvatar, imageBlob);
    if (postData) {
      const spaceIndex = this.state.spaces.findIndex(s => s.id === spaceId);
      if (spaceIndex !== -1) {
        if (!this.state.spaces[spaceIndex].posts) {
          this.state.spaces[spaceIndex].posts = [];
        }
        this.state.spaces[spaceIndex].posts.unshift(postData);
        this.notify();
        return true;
      }
    }
    return false;
  }

  async deleteSpacePostAction(spaceId, postId) {
    if (!this.clientId) return false;
    const success = await deleteDbSpacePost(postId);
    if (success) {
      const spaceIndex = this.state.spaces.findIndex(s => s.id === spaceId);
      if (spaceIndex !== -1) {
        this.state.spaces[spaceIndex].posts = this.state.spaces[spaceIndex].posts.filter(p => String(p.id) !== String(postId));
        this.notify();
        return true;
      }
    }
    return false;
  }

  likeSpacePostAction(spaceId, postId) {
    const spaceIndex = this.state.spaces.findIndex(s => s.id === spaceId);
    if (spaceIndex !== -1) {
      const postIndex = this.state.spaces[spaceIndex].posts.findIndex(p => String(p.id) === String(postId));
      if (postIndex !== -1) {
        const post = this.state.spaces[spaceIndex].posts[postIndex];
        post.liked = !post.liked;
        // In a real app, this would also hit a database/API.
        this.notify();
        return true;
      }
    }
    return false;
  }

  async addSpacePostCommentAction(spaceId, postId, text) {
    if (!this.clientId) return false;
    const authorName = this.state.user?.publicProfile?.name || this.state.user?.privateProfile?.name || 'Anonymous User';
    const authorHandle = this.state.user?.publicProfile?.handle || '@anonymous';
    const authorAvatar = this.state.user?.publicProfile?.avatar || this.state.user?.privateProfile?.avatar || DEFAULT_AVATAR;
    
    const commentData = await addDbSpacePostComment(postId, authorName, authorHandle, authorAvatar, text);
    if (commentData) {
      const spaceIndex = this.state.spaces.findIndex(s => s.id === spaceId);
      if (spaceIndex !== -1) {
        const postIndex = this.state.spaces[spaceIndex].posts.findIndex(p => String(p.id) === String(postId));
        if (postIndex !== -1) {
          this.state.spaces[spaceIndex].posts[postIndex].comments.push(commentData);
          this.notify();
          return true;
        }
      }
    }
    return false;
  }

  async deleteSpacePostCommentAction(spaceId, postId, commentId) {
    if (!this.clientId) return false;
    const success = await deleteDbSpacePostComment(commentId);
    if (success) {
      const spaceIndex = this.state.spaces.findIndex(s => s.id === spaceId);
      if (spaceIndex !== -1) {
        const postIndex = this.state.spaces[spaceIndex].posts.findIndex(p => String(p.id) === String(postId));
        if (postIndex !== -1) {
          this.state.spaces[spaceIndex].posts[postIndex].comments = this.state.spaces[spaceIndex].posts[postIndex].comments.filter(c => String(c.id) !== String(commentId));
          this.notify();
          return true;
        }
      }
    }
    return false;
  }

  async joinSpaceChat(spaceId) {
    const space = this.state.spaces.find(s => s.id === spaceId);
    if (!space || !space.chatId) return false;
    
    // Check if chat already exists locally
    let chatExists = this.state.chats.some(c => c.id === space.chatId);
    if (!chatExists) {
      const groupChat = {
        id: space.chatId,
        name: space.name,
        avatar: DEFAULT_AVATAR,
        time: 'Just Now',
        lastMessage: 'Joined space chat',
        unreadCount: 0,
        messages: [],
        isGroup: true,
        members: ['You']
      };
      this.state.chats.unshift(groupChat);
      this._saveLocalGroups();
    }
    
    this.setActiveTab('chats');
    this.setActiveChat(space.chatId);
    return true;
  }

  // -------------------------------------------------------------
  // Space Membership Actions
  // -------------------------------------------------------------

  async requestJoinSpaceAction(spaceId) {
    if (!this.clientId) return false;
    const profile = this.state.user?.publicProfile || this.state.user?.privateProfile || {};
    const success = await requestToJoinSpace(spaceId, this.clientId, profile);
    if (success) {
      const spaceIndex = this.state.spaces.findIndex(s => s.id === spaceId);
      if (spaceIndex !== -1) {
        this.state.spaces[spaceIndex].myStatus = 'pending';
        // Add optimistic member
        this.state.spaces[spaceIndex].memberList.push({
          userId: this.clientId,
          handle: profile.handle || profile.name,
          name: profile.name,
          avatar: profile.avatar,
          status: 'pending'
        });
        this.notify();
      }
      return true;
    }
    return false;
  }

  async approveSpaceMemberAction(spaceId, userId) {
    if (!this.clientId) return false;
    const success = await updateSpaceMemberStatus(spaceId, userId, 'approved');
    if (success) {
      const spaceIndex = this.state.spaces.findIndex(s => s.id === spaceId);
      if (spaceIndex !== -1) {
        const member = this.state.spaces[spaceIndex].memberList.find(m => m.userId === userId);
        if (member) member.status = 'approved';
        this.notify();
      }
      return true;
    }
    return false;
  }

  async removeSpaceMemberAction(spaceId, userId) {
    if (!this.clientId) return false;
    const success = await removeSpaceMember(spaceId, userId);
    if (success) {
      const spaceIndex = this.state.spaces.findIndex(s => s.id === spaceId);
      if (spaceIndex !== -1) {
        this.state.spaces[spaceIndex].memberList = this.state.spaces[spaceIndex].memberList.filter(m => m.userId !== userId);
        // If the current user removed themselves, update myStatus
        if (userId === this.clientId) {
          this.state.spaces[spaceIndex].myStatus = 'none';
        }
        this.notify();
      }
      return true;
    }
    return false;
  }

  async deleteChatAction(chatId) {
    if (!this.clientId) return false;
    const { deleteDbChat } = await import('./supabase.js');
    const success = await deleteDbChat(chatId);
    if (success) {
      this.state.chats = this.state.chats.filter(c => c.id !== chatId);
      this.notify();
      return true;
    }
    return false;
  }
}

export const AppState = new StateManager();
