const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://oapmwqskshjoxeonpvlk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9hcG13cXNrc2hqb3hlb25wdmxrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA1NDEwNTEsImV4cCI6MjA5NjExNzA1MX0.6V5uSWJrsomU1fGnfgatDj7jmBZ5x4MUgCdsC5hc9Nc';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testDiscoverUpload() {
  const dummyFile = Buffer.from('hello world image', 'utf-8');
  const filename = `test_image_${Date.now()}.png`;

  // 1. Upload to bucket
  const { data: uploadData, error: uploadError } = await supabase.storage
    .from('Omni')
    .upload(filename, dummyFile, {
      contentType: 'image/png',
      upsert: false
    });
  
  console.log('Upload Error:', uploadError);
  if (uploadError) return;

  const publicUrl = supabase.storage.from('Omni').getPublicUrl(filename).data.publicUrl;
  console.log('Public URL:', publicUrl);

  // 2. Create post
  const newPost = {
    id: 'post_test_' + Date.now(),
    author_name: 'Test Author',
    author_handle: '@test',
    author_avatar: 'avatar',
    content: 'Test post with image',
    media_images: [publicUrl],
  };

  const { data: postData, error: postError } = await supabase.from('discover_posts').insert(newPost);
  console.log('Post Error:', postError);
}

testDiscoverUpload();
