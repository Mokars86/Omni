const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

const supabaseUrl = 'https://oapmwqskshjoxeonpvlk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9hcG13cXNrc2hqb3hlb25wdmxrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA1NDEwNTEsImV4cCI6MjA5NjExNzA1MX0.6V5uSWJrsomU1fGnfgatDj7jmBZ5x4MUgCdsC5hc9Nc';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testUpload() {
  const dummyFile = Buffer.from('hello world', 'utf-8');
  const filename = `test_${Date.now()}.txt`;
  
  const { data, error } = await supabase.storage
    .from('Omni')
    .upload(filename, dummyFile, {
      contentType: 'text/plain',
      upsert: false
    });
    
  console.log('Upload Data:', data);
  console.log('Upload Error:', error);
}

testUpload();
