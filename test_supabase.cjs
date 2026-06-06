const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://oapmwqskshjoxeonpvlk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9hcG13cXNrc2hqb3hlb25wdmxrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA1NDEwNTEsImV4cCI6MjA5NjExNzA1MX0.6V5uSWJrsomU1fGnfgatDj7jmBZ5x4MUgCdsC5hc9Nc';

const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  const userId = '123e4567-e89b-12d3-a456-426614174000'; // fake uuid
  
  const { error: err1 } = await supabase.from('statuses').upsert({
    id: userId,
    name: 'Test',
    avatar: 'Test',
    is_me: true,
    updated_at: new Date().toISOString()
  });
  console.log('Upsert Error:', err1);

  const { error: err2 } = await supabase.from('status_items').insert({
    id: 'my_12345',
    status_id: userId,
    type: 'text',
    text: 'Hello',
    timestamp: '12:00 PM',
  });
  console.log('Insert Error:', err2);
}

test();
