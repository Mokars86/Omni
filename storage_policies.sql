-- 1. Create the Omni storage bucket if it doesn't exist
INSERT INTO storage.buckets (id, name, public)
VALUES ('Omni', 'Omni', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- 2. Allow ANYONE to view/read files (SELECT)
CREATE POLICY "Omni View All" ON storage.objects 
FOR SELECT USING (bucket_id = 'Omni');

-- 3. Allow ANYONE to upload/insert files (INSERT)
CREATE POLICY "Omni Insert All" ON storage.objects 
FOR INSERT WITH CHECK (bucket_id = 'Omni');

-- 4. Allow ANYONE to update files (UPDATE)
CREATE POLICY "Omni Update All" ON storage.objects 
FOR UPDATE WITH CHECK (bucket_id = 'Omni');

-- 5. Allow ANYONE to delete files (DELETE)
CREATE POLICY "Omni Delete All" ON storage.objects 
FOR DELETE USING (bucket_id = 'Omni');
