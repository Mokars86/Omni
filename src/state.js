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
  addDbSpacePost,
  toggleUserFollow
} from './supabase.js';

export const DEFAULT_AVATAR = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 24 24" fill="none" stroke="%23CBD5E1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="background:%23F1F5F9"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>';

class StateManager {
  constructor() {
    // Initial State Structure (No hardcoded mock data)
    this.state = {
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
        isEditingProfile: false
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
      
      // Status Viewer: which contact's status ring is being viewed
      activeStatusViewerId: null,
      
      // Status Composer: 'idle' | 'picker' | 'text' | 'camera' | 'own_options'
      statusComposerMode: 'idle',

      // QR Scanner Overlay state
      qrOverlay: {
        isOpen: false,
        activeTab: 'my_code' // 'my_code' or 'scan'
      },
      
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
      discoverPosts: [
        {
          id: 'mock-1',
          authorHandle: '@omniteam',
          authorName: 'Omni Team',
          authorAvatar: 'https://images.unsplash.com/photo-1581579438747-1dc8d1e0ca96?auto=format&fit=crop&w=150&q=80',
          isTeamIcon: true,
          content: 'Welcome to the Omni Discover feed! This is a public space where you can share thoughts, attach media, and connect with other users. Try clicking the "+ Follow" button on this post to see how the Dual Feed system works!',
          mediaType: null,
          mediaUrl: null,
          likes: 42,
          comments: 5,
          shares: 2,
          timestamp: new Date().toISOString()
        }
      ],
      discoverActiveFeed: 'for_you', // 'for_you' or 'following'

      // Discover Feed Local Extensions
      discoverComments: {}, // postId -> array of comments
      activeMediaPreview: null, // { type: 'image'|'video', src: 'url' }
      activeCommentsPostId: null,

      // Pipeline Link Security
      showPipelineRequests: false,
      pipelineRequests: [],

      // Live Audio Stages & Video Huddles
      activeHuddleId: null,
      liveHuddles: [],

      // App Theme
      theme: 'light' // 'light' or 'dark'
    };
    
    // Observers/listeners for state changes
    this.listeners = [];

    // Auth Session context
    this.clientId = null;
    this.tempPhone = '';
    
    // Connect and initialize Supabase syncing
    // Supabase will automatically call local storage methods after sync
    this.initSupabase();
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
  sendMessage(chatId, text, mediaCard = null) {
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
    } else {
      chat.lastMessage = text;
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
    
    const itemId = `my_${Date.now()}`;
    const newItem = {
      id: itemId,
      ...item,
      timestamp: timeStr,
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

  // Trigger Phone OTP Code sending
  async sendOtp(phone, countryCode) {
    try {
      this.tempPhone = countryCode + phone;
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
      const data = await verifyOtpCode(this.tempPhone, token);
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
    
    const spaceData = await createDbSpace(id, name, tagline, randomColor);
    if (spaceData) {
      this.state.spaces.push(spaceData);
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

  async createSpacePostAction(spaceId, title) {
    if (!this.clientId) return false;
    const author = this.state.user?.publicProfile?.name || this.state.user?.privateProfile?.name || 'Anonymous User';
    const postData = await addDbSpacePost(spaceId, title, author);
    if (postData) {
      const spaceIndex = this.state.spaces.findIndex(s => s.id === spaceId);
      if (spaceIndex !== -1) {
        if (!this.state.spaces[spaceIndex].pinnedPosts) {
          this.state.spaces[spaceIndex].pinnedPosts = [];
        }
        this.state.spaces[spaceIndex].pinnedPosts.unshift({
          id: postData.id,
          title: postData.title,
          author: postData.author,
          date: postData.date
        });
        this.notify();
        return true;
      }
    }
    return false;
  }
}

export const AppState = new StateManager();
