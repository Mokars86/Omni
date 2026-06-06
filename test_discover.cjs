const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://oapmwqskshjoxeonpvlk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9hcG13cXNrc2hqb3hlb25wdmxrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA1NDEwNTEsImV4cCI6MjA5NjExNzA1MX0.6V5uSWJrsomU1fGnfgatDj7jmBZ5x4MUgCdsC5hc9Nc';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testDiscover() {
  const newPost = {
    id: 'post_12345',
    author_name: 'Test Author',
    author_handle: '@test',
    author_avatar: 'avatar',
    content: 'Hello World',
    likes: 0,
    comments: 0,
    shares: 0,
    media_images: null,
    created_at: new Date().toISOString()
  };

  const { data, error } = await supabase.from('discover_posts').insert(newPost);
  console.log('Discover Post Error:', error);
}

testDiscover();
