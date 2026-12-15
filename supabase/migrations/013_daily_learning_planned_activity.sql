-- Add a dedicated field for the planned learning activity.
-- Safe to run if the column already exists.
ALTER TABLE public.daily_learning_records
ADD COLUMN IF NOT EXISTS planned_activity TEXT;
