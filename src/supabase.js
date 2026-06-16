/* -------------------------------------------------------------
 * Omni Supabase Client Adapter (Real Data & Auth Edition)
 * Configures the connection to Supabase and manages database
 * queries, Storage bucket uploads, and Supabase Phone Auth.
 * ------------------------------------------------------------- */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://oapmwqskshjoxeonpvlk.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9hcG13cXNrc2hqb3hlb25wdmxrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA1NDEwNTEsImV4cCI6MjA5NjExNzA1MX0.6V5uSWJrsomU1fGnfgatDj7jmBZ5x4MUgCdsC5hc9Nc';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const DEFAULT_AVATAR = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 24 24" fill="none" stroke="%23CBD5E1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="background:%23F1F5F9"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>';

// Flag to check if database tables are ready
export let isDatabaseReady = false;

// Check database connection and verify if the 'profiles' table exists
export async function verifyDatabase() {
  try {
    const { error } = await supabase.from('profiles').select('id').limit(1);
    if (error) {
      if (error.code === 'PGRST205' || error.message.includes('relation') || error.message.includes('does not exist')) {
        console.warn('⚠️ Supabase tables have not been created yet. Please execute the SQL script in "supabase_schema.sql" via the Supabase dashboard SQL editor.');
        isDatabaseReady = false;
      } else {
        console.error('Supabase connection error:', error);
        isDatabaseReady = false;
      }
    } else {
      console.log('✅ Supabase connected successfully and tables are verified!');
      isDatabaseReady = true;
    }
  } catch (err) {
    console.error('Failed to connect to Supabase:', err);
    isDatabaseReady = false;
  }
  return isDatabaseReady;
}

// -------------------------------------------------------------
// Supabase Authentication Operations
// -------------------------------------------------------------

// Trigger Phone OTP Code sending
export async function sendOtpCode(phone) {
  console.log('Sending OTP code via Supabase to:', phone);
  const { data, error } = await supabase.auth.signInWithOtp({
    phone: phone
  });
  if (error) throw error;
  return data;
}

// Verify OTP Token and establish auth session
export async function verifyOtpCode(phone, token) {
  console.log('Verifying OTP code via Supabase for:', phone);
  const { data, error } = await supabase.auth.verifyOtp({
    phone: phone,
    token: token,
    type: 'sms'
  });
  if (error) throw error;
  return data; // Contains data.session and data.user
}

// DEV BYPASS: Sign in with a dummy email mapped to the phone number to bypass Twilio
export async function devBypassLogin(phone) {
  console.log('Using DEV BYPASS login for:', phone);
  const email = `u${phone.replace(/[^0-9]/g, '')}@example.com`;
  const password = 'password12345';
  
  let { data, error } = await supabase.auth.signInWithPassword({ email, password });
  
  if (error && error.message.includes('Invalid login credentials')) {
    // Sign up if user doesn't exist
    const res = await supabase.auth.signUp({ email, password });
    data = res.data;
    if (res.error) throw res.error;
  } else if (error) {
    throw error;
  }
  
  return data;
}

// Check if a session already exists
export async function checkActiveSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}

// Sign out current authenticated user
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

// -------------------------------------------------------------
// Supabase Database Sync Operations
// -------------------------------------------------------------

// Load user profile and full database state from Supabase
export async function loadStateFromSupabase(userId, defaultState) {
  if (!isDatabaseReady) return defaultState;

  try {
    const nextState = JSON.parse(JSON.stringify(defaultState));

    // 1. Fetch User Profile
    const { data: profile, error: profileErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (!profileErr && profile) {
      // Fix broken raw SVGs from database
      let pAvatar = profile.private_avatar;
      let pubAvatar = profile.public_avatar;
      if (pAvatar && pAvatar.includes('<svg')) {
        pAvatar = 'https://ui-avatars.com/api/?name=' + encodeURIComponent(profile.private_name || 'User');
      }
      if (pubAvatar && pubAvatar.includes('<svg')) {
        pubAvatar = 'https://ui-avatars.com/api/?name=' + encodeURIComponent(profile.public_name || 'User');
      }

      nextState.user = {
        onboarded: profile.onboarded,
        countryCode: profile.country_code || '+234',
        phone: profile.phone || '',
        privateProfile: {
          name: profile.private_name || 'No Name Set',
          avatar: pAvatar,
        },
        publicProfile: {
          handle: profile.public_handle || '@no_handle',
          name: profile.public_name || 'No Name Set',
          avatar: pubAvatar,
          bio: profile.public_bio || ''
        }
      };
    } else if (profileErr && profileErr.code === 'PGRST116') {
      // Profile does not exist in profiles table yet (create empty row linked to Auth userId)
      console.log('Creating initial database profile entry for auth user:', userId);
      const { data: sessionData } = await supabase.auth.getSession();
      const phoneVal = sessionData?.session?.user?.phone || '';
      await supabase.from('profiles').insert({
        id: userId,
        phone: phoneVal,
        onboarded: false
      });
    }

    // 2. Fetch Chats and Messages
    const { data: dbChats } = await supabase.from('chats').select('*').order('updated_at', { ascending: false });
    if (dbChats && dbChats.length > 0) {
      const chatsList = [];
      for (const chat of dbChats) {
        const { data: dbMsgs } = await supabase
          .from('messages')
          .select('*')
          .eq('chat_id', chat.id)
          .order('id', { ascending: true });

        let cAvatar = chat.avatar;
        if (cAvatar && cAvatar.includes('<svg')) {
          cAvatar = 'https://ui-avatars.com/api/?name=' + encodeURIComponent(chat.name || 'Chat');
        }

        chatsList.push({
          id: chat.id,
          name: chat.name,
          avatar: cAvatar,
          time: chat.time || 'Just Now',
          lastMessage: chat.last_message || '',
          unreadCount: chat.unread_count || 0,
          messages: (dbMsgs || []).map(m => ({
            id: m.id,
            sender: m.sender,
            text: m.text,
            time: m.time,
            sharedCard: m.shared_card || null
          }))
        });
      }
      nextState.chats = chatsList.filter(c => c.id !== 'omni_ai' && !c.name.includes('Omni AI'));
    } else {
      nextState.chats = []; // Completely clean
    }

    // 3. Fetch Spaces and Posts
    const { data: dbSpaces } = await supabase.from('spaces').select('*');
    if (dbSpaces && dbSpaces.length > 0) {
      const spacesList = [];
      for (const space of dbSpaces) {
        const { data: dbPosts } = await supabase
          .from('space_posts')
          .select('*')
          .eq('space_id', space.id)
          .order('created_at', { ascending: false });

        const posts = [];
        for (const p of (dbPosts || [])) {
          const { data: dbComments } = await supabase
            .from('space_post_comments')
            .select('*')
            .eq('post_id', p.id)
            .order('created_at', { ascending: true });
            
          posts.push({
            id: p.id,
            title: p.title,
            content: p.content,
            author: p.author,
            authorAvatar: p.author_avatar,
            mediaImages: p.media_images,
            date: p.date,
            comments: (dbComments || []).map(c => ({
              id: c.id,
              authorName: c.author_name,
              authorHandle: c.author_handle,
              authorAvatar: c.author_avatar,
              text: c.text,
              time: c.time
            }))
          });
        }
        
        const { data: dbMembers } = await supabase
          .from('space_members')
          .select('*')
          .eq('space_id', space.id);
          
        const memberList = (dbMembers || []).map(m => ({
          id: m.id,
          userId: m.user_id,
          handle: m.user_handle,
          name: m.user_name,
          avatar: m.user_avatar,
          status: m.status
        }));
        
        // Find current user's status in this space
        const myMembership = memberList.find(m => m.userId === userId);
        const myStatus = myMembership ? myMembership.status : 'none';

        spacesList.push({
          id: space.id,
          name: space.name,
          iconClass: space.icon_class,
          members: space.members,
          tagline: space.tagline,
          bannerColor: space.banner_color,
          adminId: space.admin_id,
          chatId: space.chat_id,
          posts: posts,
          memberList: memberList,
          myStatus: myStatus
        });
      }
      nextState.spaces = spacesList;
    }

    // 4. Fetch Discover Posts & Likes
    const { data: dbPosts } = await supabase.from('discover_posts').select('*').order('created_at', { ascending: false });
    const { data: dbLikes } = await supabase.from('discover_likes').select('*').eq('client_id', userId);
    const likedPostIds = new Set((dbLikes || []).map(l => l.post_id));

    if (dbPosts && dbPosts.length > 0) {
      nextState.discoverPosts = dbPosts.map(post => ({
        id: post.id,
        authorName: post.author_name,
        authorHandle: post.author_handle,
        authorAvatar: post.author_avatar,
        isAfricaIcon: post.is_africa_icon,
        isTeamIcon: post.is_team_icon,
        content: post.content,
        likes: post.likes,
        comments: post.comments,
        shares: post.shares,
        mediaImages: post.media_images,
        liked: likedPostIds.has(post.id)
      }));
    } else {
      nextState.discoverPosts = []; // Completely clean
    }

    // 5. Fetch Statuses (Stories)
    // Order by updated_at descending so most recently updated statuses show first
    const { data: dbStatuses } = await supabase.from('statuses').select('*').order('updated_at', { ascending: false });
    const statusesList = [];
    
    // Maintain user's own status bubble placeholder at index 0 (Deep clone to prevent mutation of defaultState)
    const ownPlaceholder = JSON.parse(JSON.stringify(defaultState.statuses.find(s => s.isMe)));
    statusesList.push(ownPlaceholder);

    // Calculate 24 hours ago for status expiration filtering
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // Fetch items for our own status first (only last 24 hours)
    const { data: myItems } = await supabase
      .from('status_items')
      .select('*')
      .eq('status_id', userId)
      .gte('created_at', twentyFourHoursAgo)
      .order('created_at', { ascending: true });

    if (myItems && myItems.length > 0) {
      ownPlaceholder.items = myItems.map(item => ({
        id: item.id,
        type: item.type,
        src: item.src,
        bg: item.bg,
        text: item.text,
        caption: item.caption,
        timestamp: item.timestamp,
        viewed: item.viewed
      }));
    } else {
      ownPlaceholder.items = [];
    }

    // Fetch other people's statuses
    if (dbStatuses && dbStatuses.length > 0) {
      for (const entry of dbStatuses) {
        if (entry.id === userId) continue; // Skip since we processed it above as own status
        // Only fetch items from the last 24 hours
        const { data: items } = await supabase
          .from('status_items')
          .select('*')
          .eq('status_id', entry.id)
          .gte('created_at', twentyFourHoursAgo)
          .order('created_at', { ascending: true });

        // Only add if they have status items
        if (items && items.length > 0) {
          statusesList.push({
            id: entry.id,
            name: entry.name,
            avatar: entry.avatar,
            isMe: false,
            items: items.map(item => ({
              id: item.id,
              type: item.type,
              src: item.src,
              bg: item.bg,
              text: item.text,
              caption: item.caption,
              timestamp: item.timestamp,
              viewed: item.viewed
            }))
          });
        }
      }
    }
    nextState.statuses = statusesList;

    return nextState;
  } catch (err) {
    console.error('Failed to sync state from Supabase:', err);
    return defaultState;
  }
}

// Upload status or post picture/audio to Supabase Storage and obtain public URL
export async function uploadStatusImage(fileBlob) {
  if (!isDatabaseReady) return null;

  try {
    const isAudio = fileBlob.type && fileBlob.type.includes('audio');
    const ext = isAudio ? 'wav' : 'jpg';
    const contentType = isAudio ? (fileBlob.type || 'audio/wav') : 'image/jpeg';
    const label = isAudio ? 'Audio' : 'Image';

    const filename = `upload_${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
    
    // Upload binary into bucket 'Omni'
    const { data, error } = await supabase.storage
      .from('Omni')
      .upload(filename, fileBlob, {
        contentType: contentType,
        cacheControl: '3600'
      });

    if (error) {
      console.error('Storage Upload Error:', error);
      return null;
    }

    // Get Public URL
    const { data: { publicUrl } } = supabase.storage
      .from('Omni')
      .getPublicUrl(filename);

    console.log(`✅ ${label} uploaded successfully to Supabase Storage:`, publicUrl);
    return publicUrl;
  } catch (err) {
    console.error('Storage bucket upload failed:', err);
    return null;
  }
}

// Sync profile changes to Supabase
export async function updateDbProfile(userId, phone, countryCode, name, handle, bio, onboarded = true, avatarUrl = null) {
  if (!isDatabaseReady) return;
  try {
    const updatePayload = {
      id: userId,
      phone: phone,
      country_code: countryCode,
      private_name: name,
      public_name: name,
      public_handle: handle,
      public_bio: bio,
      onboarded: onboarded
    };
    if (avatarUrl) {
      updatePayload.private_avatar = avatarUrl;
      updatePayload.public_avatar = avatarUrl;
    }
    const { error } = await supabase.from('profiles').upsert(updatePayload);
    if (error) {
      console.error('Failed to sync profile changes:', error);
    }
  } catch (err) {
    console.error('Exception syncing profile changes:', err);
  }
}

// Add message to database
export async function addDbMessage(chatId, sender, text, time, sharedCard = null) {
  if (!isDatabaseReady) return;
  try {
    // 1. Ensure chat room container row exists in chats
    const { data: chatRoom } = await supabase.from('chats').select('id').eq('id', chatId).single();
    if (!chatRoom) {
      // Create chat dynamically
      await supabase.from('chats').insert({
        id: chatId,
        name: chatId.charAt(0).toUpperCase() + chatId.slice(1).replace(/_/g, ' '),
        avatar: DEFAULT_AVATAR,
        last_message: text,
        unread_count: 0,
        time: time
      });
    }

    // 2. Save message
    await supabase.from('messages').insert({
      chat_id: chatId,
      sender: sender,
      text: text,
      time: time,
      shared_card: sharedCard || null
    });

    // 3. Update chat metadata
    await supabase.from('chats').update({
      last_message: sharedCard ? `🔗 Shared: ${sharedCard.text.substring(0, 20)}...` : text,
      time: time,
      updated_at: new Date().toISOString()
    }).eq('id', chatId);
  } catch (err) {
    console.error('Failed to add message to database:', err);
  }
}

// Toggle like in database
export async function toggleFollow(userToFollow, isFollowing) {
  // Mock follow toggle for sandbox
  return true;
}

// -------------------------------------------------------------
// Space Membership Functions
// -------------------------------------------------------------

export async function requestToJoinSpace(spaceId, userId, userProfile) {
  if (!isDatabaseReady) return false;
  try {
    const { error } = await supabase.from('space_members').insert({
      space_id: spaceId,
      user_id: userId,
      user_handle: userProfile.handle || userProfile.name,
      user_name: userProfile.name,
      user_avatar: userProfile.avatar,
      status: 'pending'
    });
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to request to join space:', err);
    return false;
  }
}

export async function fetchSpaceMembers(spaceId) {
  if (!isDatabaseReady) return [];
  try {
    const { data, error } = await supabase
      .from('space_members')
      .select('*')
      .eq('space_id', spaceId);
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Failed to fetch space members:', err);
    return [];
  }
}

export async function updateSpaceMemberStatus(spaceId, userId, status) {
  if (!isDatabaseReady) return false;
  try {
    const { error } = await supabase
      .from('space_members')
      .update({ status: status })
      .eq('space_id', spaceId)
      .eq('user_id', userId);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to update space member status:', err);
    return false;
  }
}

export async function removeSpaceMember(spaceId, userId) {
  if (!isDatabaseReady) return false;
  try {
    const { error } = await supabase
      .from('space_members')
      .delete()
      .eq('space_id', spaceId)
      .eq('user_id', userId);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to remove space member:', err);
    return false;
  }
}

export async function toggleDbLike(postId, userId, isLiked) {
  if (!isDatabaseReady) return;
  try {
    if (isLiked) {
      await supabase.from('discover_likes').insert({
        post_id: postId,
        client_id: userId
      });
      const { data } = await supabase.from('discover_posts').select('likes').eq('id', postId).single();
      const currentLikes = data ? data.likes : 0;
      await supabase.from('discover_posts').update({ likes: currentLikes + 1 }).eq('id', postId);
    } else {
      await supabase.from('discover_likes').delete().eq('post_id', postId).eq('client_id', userId);
      const { data } = await supabase.from('discover_posts').select('likes').eq('id', postId).single();
      const currentLikes = data ? data.likes : 0;
      await supabase.from('discover_posts').update({ likes: Math.max(0, currentLikes - 1) }).eq('id', postId);
    }
  } catch (err) {
    console.error('Failed to toggle post like in database:', err);
  }
}

// Add status item to database
export async function addDbStatusItem(userId, statusId, userName, avatar, item) {
  if (!isDatabaseReady) return;
  try {
    // Ensure status container row exists
    const { error: err1 } = await supabase.from('statuses').upsert({
      id: statusId,
      name: userName,
      avatar: avatar,
      is_me: statusId === userId,
      updated_at: new Date().toISOString()
    });
    if (err1) console.error("Statuses upsert error:", err1);

    // Create status item
    const { error: err2 } = await supabase.from('status_items').insert({
      id: item.id,
      status_id: statusId,
      type: item.type,
      src: item.src || null,
      bg: item.bg || null,
      text: item.text || null,
      caption: item.caption || null,
      timestamp: item.timestamp,
      viewed: item.viewed || false
    });
    if (err2) console.error("Status items insert error:", err2);
  } catch (err) {
    console.error('Failed to save status item to database:', err);
  }
}

// Mark status items as viewed in database
export async function markDbStatusViewed(statusId) {
  if (!isDatabaseReady) return;
  try {
    await supabase.from('status_items').update({ viewed: true }).eq('status_id', statusId);
  } catch (err) {
    console.error('Failed to update status viewed state in database:', err);
  }
}

// Delete chat from database
export async function deleteDbChat(chatId) {
  if (!isDatabaseReady) return false;
  try {
    const { error } = await supabase.from('chats').delete().eq('id', chatId);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to delete chat in database:', err);
    return false;
  }
}

// Create new Discover post (image blob optional)
export async function createDiscoverPost(userId, authorName, authorHandle, authorAvatar, content, imageBlob = null, mediaType = 'image') {
  if (!isDatabaseReady) return null;
  try {
    let imageUrls = [];
    if (imageBlob) {
      const publicUrl = await uploadStatusImage(imageBlob);
      if (publicUrl) {
        if (mediaType === 'image') {
          imageUrls.push(publicUrl);
        } else {
          imageUrls.push(`[${mediaType.toUpperCase()}]${publicUrl}`);
        }
      }
    }
    
    const postId = 'post_' + Math.random().toString(36).substring(2, 15) + '_' + Date.now();
    
    const newPost = {
      id: postId,
      author_name: authorName,
      author_handle: authorHandle,
      author_avatar: authorAvatar || DEFAULT_AVATAR,
      content: content,
      likes: 0,
      comments: 0,
      shares: 0,
      media_images: imageUrls.length > 0 ? imageUrls : null,
      created_at: new Date().toISOString()
    };

    const { error } = await supabase.from('discover_posts').insert(newPost);
    if (error) throw error;
    
    return {
      id: newPost.id,
      authorName: newPost.author_name,
      authorHandle: newPost.author_handle,
      authorAvatar: newPost.author_avatar,
      content: newPost.content,
      likes: newPost.likes,
      comments: newPost.comments,
      shares: newPost.shares,
      mediaImages: newPost.media_images,
      liked: false
    };
  } catch (err) {
    console.error('Failed to create discover post in database:', err);
    return null;
  }
}

export async function updateDiscoverPost(postId, authorHandle, newContent) {
  if (!isDatabaseReady) return false;
  try {
    const { error } = await supabase
      .from('discover_posts')
      .update({ content: newContent })
      .eq('id', postId)
      .eq('author_handle', authorHandle);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to update discover post:', err);
    return false;
  }
}

export async function deleteDiscoverPost(postId, authorHandle) {
  if (!isDatabaseReady) return false;
  try {
    const { error } = await supabase
      .from('discover_posts')
      .delete()
      .eq('id', postId)
      .eq('author_handle', authorHandle);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to delete discover post:', err);
    return false;
  }
}

// Create new Space
export async function createDbSpace(id, name, tagline, bannerColor, adminId, chatId) {
  if (!isDatabaseReady) return null;
  try {
    const newSpace = {
      id: id,
      name: name,
      icon_class: 'default',
      members: '1 member',
      tagline: tagline,
      banner_color: bannerColor,
      admin_id: adminId,
      chat_id: chatId,
      created_at: new Date().toISOString()
    };
    
    const { error } = await supabase.from('spaces').insert(newSpace);
    if (error) throw error;
    
    // Automatically add the creator as an admin member
    const profile = await supabase.from('profiles').select('*').eq('id', adminId).single();
    let adminMember = null;
    if (profile.data) {
      adminMember = {
        userId: adminId,
        handle: profile.data.public_handle || profile.data.private_name,
        name: profile.data.public_name || profile.data.private_name,
        avatar: profile.data.public_avatar || profile.data.private_avatar,
        status: 'admin'
      };
      await supabase.from('space_members').insert({
        space_id: id,
        user_id: adminId,
        user_handle: adminMember.handle,
        user_name: adminMember.name,
        user_avatar: adminMember.avatar,
        status: 'admin'
      });
    }

    return {
      id: newSpace.id,
      name: newSpace.name,
      iconClass: newSpace.icon_class,
      members: newSpace.members,
      tagline: newSpace.tagline,
      bannerColor: newSpace.banner_color,
      adminId: newSpace.admin_id,
      chatId: newSpace.chat_id,
      posts: [],
      memberList: adminMember ? [adminMember] : [],
      myStatus: 'admin'
    };
  } catch (err) {
    console.error('Failed to create space in database:', err);
    return null;
  }
}

export async function updateDbSpace(id, name, tagline) {
  if (!isDatabaseReady) return false;
  try {
    const { error } = await supabase
      .from('spaces')
      .update({ name, tagline })
      .eq('id', id);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to update space in database:', err);
    return false;
  }
}

export async function deleteDbSpace(id) {
  if (!isDatabaseReady) return false;
  try {
    const { error } = await supabase
      .from('spaces')
      .delete()
      .eq('id', id);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to delete space in database:', err);
    return false;
  }
}

export async function addDbSpacePost(spaceId, title, content, author, authorAvatar, imageBlob = null) {
  if (!isDatabaseReady) return null;
  try {
    let mediaImages = null;
    if (imageBlob) {
      const publicUrl = await uploadStatusImage(imageBlob);
      if (publicUrl) mediaImages = [publicUrl];
    }
    
    const dateStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const newPost = {
      space_id: spaceId,
      title: title,
      content: content,
      author: author,
      author_avatar: authorAvatar,
      media_images: mediaImages,
      date: dateStr,
      created_at: new Date().toISOString()
    };
    
    const { data, error } = await supabase.from('space_posts').insert(newPost).select().single();
    if (error) throw error;
    
    return {
      id: data.id,
      title: data.title,
      content: data.content,
      author: data.author,
      authorAvatar: data.author_avatar,
      mediaImages: data.media_images,
      date: data.date,
      comments: []
    };
  } catch (err) {
    console.error('Failed to add space post to database:', err);
    return null;
  }
}

export async function deleteDbSpacePost(postId) {
  if (!isDatabaseReady) return false;
  try {
    const { error } = await supabase.from('space_posts').delete().eq('id', postId);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to delete space post:', err);
    return false;
  }
}

export async function addDbSpacePostComment(postId, authorName, authorHandle, authorAvatar, text) {
  if (!isDatabaseReady) return null;
  try {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newComment = {
      post_id: postId,
      author_name: authorName,
      author_handle: authorHandle,
      author_avatar: authorAvatar,
      text: text,
      time: timeStr,
      created_at: new Date().toISOString()
    };
    
    const { data, error } = await supabase.from('space_post_comments').insert(newComment).select().single();
    if (error) throw error;
    
    return {
      id: data.id,
      authorName: data.author_name,
      authorHandle: data.author_handle,
      authorAvatar: data.author_avatar,
      text: data.text,
      time: data.time
    };
  } catch (err) {
    console.error('Failed to add space post comment:', err);
    return null;
  }
}

export async function deleteDbSpacePostComment(commentId) {
  if (!isDatabaseReady) return false;
  try {
    const { error } = await supabase.from('space_post_comments').delete().eq('id', commentId);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to delete space post comment:', err);
    return false;
  }
}

// Mock user follow functionality for Discover
export async function toggleUserFollow(currentUserId, targetUserHandle, isFollowing) {
  if (!isDatabaseReady) return false;
  try {
    // In a real scenario, this would upsert a record into a 'user_follows' table
    // or update an array field on the user_profiles table.
    // For MVP purposes, we'll log it and pretend it succeeded.
    console.log(`User ${currentUserId} ${isFollowing ? 'followed' : 'unfollowed'} ${targetUserHandle}`);
    return true;
  } catch (err) {
    console.error('Failed to toggle follow:', err);
    return false;
  }
}
