-- SQL script for creating space_members table
CREATE TABLE IF NOT EXISTS public.space_members (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    space_id TEXT REFERENCES public.spaces(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    user_handle TEXT NOT NULL,
    user_name TEXT NOT NULL,
    user_avatar TEXT,
    status TEXT CHECK (status IN ('pending', 'approved', 'admin')) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(space_id, user_id)
);

ALTER TABLE public.space_members DISABLE ROW LEVEL SECURITY;
